// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPostFile } from "../packages/blog-publisher/src/index.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockVerifySession = vi.hoisted(() => vi.fn());
const mockPrisma = vi.hoisted(() => ({
  $transaction: vi.fn(async fn => fn(mockPrisma)),
  postRevision: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  postDraftRevision: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  postContent: { update: vi.fn() },
  postDraft: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), updateMany: vi.fn() },
  post: {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
  },
}));
const mockRevalidateTag = vi.hoisted(() => vi.fn());

vi.mock("@/lib/dal", () => ({ verifySession: mockVerifySession }));
vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("next/cache", () => ({ revalidateTag: mockRevalidateTag }));

import {
  getManagedPost,
  listManagedPosts,
  saveDraft,
  updateManagedPost,
  setManagedPostStatus,
  restoreManagedPostRevision,
  listManagedPostRevisions,
} from "@/app/dashboard/actions";
import { buildMarkdownExport } from "@/components/dashboard/markdown-export";
import { collectLegacyDraft } from "@/components/dashboard/legacy-draft";
import { buildIndex, noFilters } from "@/components/dashboard/post-index";
import { GET as exportArticles } from "@/app/dashboard/posts/export/route";
import { strFromU8, unzipSync } from "fflate";

describe("dashboard article management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.postDraft.findUnique.mockResolvedValue(null);
    mockPrisma.postDraft.create.mockImplementation(({ data } = {}) => ({
      id: "post-1",
      ...(data ?? {}),
    }));
    mockPrisma.postDraft.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.postDraftRevision.create.mockResolvedValue({ id: "revision-1" });
  });

  it("requires an authenticated author before reading posts", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: false });

    const result = await listManagedPosts();

    expect(result).toEqual({ ok: false, message: "请先登录作者账号。" });
    expect(mockPrisma.post.findMany).not.toHaveBeenCalled();
  });

  it("lists only the current author's posts and filters by source and date", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findMany.mockResolvedValue([
      {
        id: "post-1",
        userId: "author-1",
        slug: "one",
        title: "One",
        description: "First post",
        cover: null,
        metadata: { tags: ["blog"], date: "2026-12-20" },
        provenance: { source: "mcp" },
        createdAt: new Date("2026-12-20T00:00:00.000Z"),
        updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      },
      {
        id: "post-2",
        userId: "author-1",
        slug: "two",
        title: "Two",
        description: "Second post",
        cover: null,
        metadata: { tags: [] },
        provenance: { source: "manual" },
        createdAt: new Date("2026-12-10T00:00:00.000Z"),
        updatedAt: new Date("2026-12-10T12:00:00.000Z"),
      },
    ]);

    mockPrisma.postDraft.findMany.mockResolvedValue([]);
    const result = await listManagedPosts();

    expect(mockPrisma.post.findMany).toHaveBeenCalledWith({
      where: { userId: "author-1" },
      select: expect.objectContaining({ status: true, title: true }),
    });
    expect(mockPrisma.postDraft.findMany).toHaveBeenCalledWith({
      where: { userId: "author-1" },
      select: expect.objectContaining({ title: true }),
    });
    expect(mockPrisma.post.findMany.mock.calls[0][0].select).not.toHaveProperty("postcontent");
    expect(mockPrisma.postDraft.findMany.mock.calls[0][0].select).not.toHaveProperty("markdown");
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const { entries } = buildIndex(
      result.posts,
      result.drafts,
      { ...noFilters, source: "mcp", from: "2026-12-30" },
      "all",
      false,
    );
    expect(entries).toHaveLength(1);
    expect(entries[0].current).toMatchObject({
      slug: "one",
      source: "mcp",
      tags: ["blog"],
    });
    expect(result.posts.map(post => post.source).sort()).toEqual(["manual", "mcp"]);
  });

  it("exports only the author's formal versions as a private ZIP and lists conversion warnings", async () => {
    mockVerifySession.mockResolvedValueOnce({ isAuth: false });
    expect((await exportArticles()).status).toBe(401);
    expect(mockPrisma.post.findMany).not.toHaveBeenCalled();
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    const article = {
      title: "A",
      description: "Summary",
      slug: "Article",
      metadata: { tags: [] },
      createdAt: new Date("2026-01-01"),
      updatedAt: new Date("2026-03-05"),
      postcontent: { format: "markdown", markdown: "Formal body" },
    };
    mockPrisma.post.findMany.mockResolvedValue([
      article,
      {
        ...article,
        slug: "article",
        status: "unpublished",
        postcontent: {
          content: {
            type: "doc",
            content: [
              { type: "paragraph", content: [{ type: "text", text: "Old body" }] },
              { type: "embed" },
            ],
          },
        },
      },
      { ...article, slug: "../path" },
    ]);
    const response = await exportArticles();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Post-Warnings")).toBe("1");
    expect(response.headers.get("X-Post-Count")).toBe("3");
    expect(mockPrisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: "author-1" } }),
    );
    expect(mockPrisma.postDraft.findMany).not.toHaveBeenCalled();
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    expect(Object.keys(files).sort()).toEqual([
      "README.md",
      "articles/Article.md",
      "articles/___path.md",
      "articles/article-2.md",
    ]);
    expect(strFromU8(files["articles/Article.md"])).toContain("Formal body");
    const legacy = strFromU8(files["articles/article-2.md"]);
    expect(legacy).toContain("Old body");
    expect(legacy).toContain("conversion_warnings:");
    expect(legacy).toContain('status: "unpublished"');
    expect(strFromU8(files["README.md"])).toContain("请核对转换提示");
  });

  it("requires explicit conversion and approval for a lossy unchanged legacy body, writing only a draft", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    const id = "a".repeat(24);
    const expectedUpdatedAt = "2026-12-01T00:00:00.000Z";
    const input = {
      id,
      expectedUpdatedAt,
      title: "Title",
      description: "Summary",
      slug: "Old-Path",
      tags: [],
      cover: "",
      markdown: "Body",
    };
    const content = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "Body" }] },
        { type: "embed" },
      ],
    };
    mockPrisma.post.findFirst.mockResolvedValue({
      ...input,
      metadata: { tags: [] },
      createdAt: new Date(expectedUpdatedAt),
      updatedAt: new Date(expectedUpdatedAt),
      postcontent: { format: "tiptap", content },
    });
    expect((await saveDraft(input)).ok).toBe(true);
    expect(mockPrisma.postDraft.create.mock.calls[0][0].data).toMatchObject({
      format: "tiptap",
      content,
    });
    const convert = { ...input, convertToMarkdown: true };
    expect(await saveDraft(convert)).toMatchObject({
      ok: false,
      message: "请先确认旧文转换风险。",
    });
    expect(mockPrisma.postDraft.create).toHaveBeenCalledTimes(1);
    expect((await saveDraft({ ...convert, allowLossy: true })).ok).toBe(true);
    expect(mockPrisma.postDraft.create.mock.calls[1][0].data).toMatchObject({
      format: "markdown",
      content: null,
      markdown: "Body",
    });
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
    expect(
      (await saveDraft({ ...convert, expectedUpdatedAt: "2026-11-01T00:00:00.000Z" })).conflict,
    ).toBe(true);
  });

  it("converts old JSON to Markdown and returns conversion warnings", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      userId: "author-1",
      slug: "legacy",
      title: "Legacy",
      description: "Old content",
      cover: null,
      metadata: { tags: [], date: "2026-12-01" },
      provenance: null,
      createdAt: new Date("2026-12-01T00:00:00.000Z"),
      updatedAt: new Date("2026-12-01T00:00:00.000Z"),
      postcontent: { content: { type: "doc", content: [{ type: "unsupported" }] } },
    });

    const result = await getManagedPost("legacy");

    expect(mockPrisma.post.findFirst).toHaveBeenCalledWith({
      where: { slug: "legacy", userId: "author-1" },
      include: { postcontent: true },
    });
    expect(result.ok).toBe(true);
    expect(result.post?.warnings).toContain("正文包含无法无损转换的节点：unsupported");
  });

  it("exports frontmatter metadata and legacy conversion warnings", () => {
    const markdown = buildMarkdownExport({
      id: "post-1",
      slug: "legacy",
      title: "Legacy title",
      description: "Legacy summary",
      cover: "https://example.com/cover.png",
      tags: ["old"],
      source: "archive",
      date: "2026-12-01",
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-02T00:00:00.000Z",
      status: "published",
      markdown: "Old paragraph",
      warnings: ["无法转换的旧节点已省略"],
      provenance: { source: "archive", agent: "migration", model: "legacy" },
    });

    expect(markdown).toContain('title: "Legacy title"');
    expect(markdown).toContain('source: "archive"');
    expect(markdown).toContain('  - "无法转换的旧节点已省略"');
    const dir = mkdtempSync(join(tmpdir(), "export-blog-"));
    try {
      const file = join(dir, "legacy.md");
      writeFileSync(file, markdown);
      const { payload } = readPostFile(file, { mode: "update" });
      expect(payload).toMatchObject({
        slug: "legacy",
        expectedUpdatedAt: "2026-12-02T00:00:00.000Z",
        content: "Old paragraph",
        source: "archive",
        agent: "migration",
        model: "legacy",
      });
      expect(payload).not.toHaveProperty("allowLossy");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("exports all legacy draft key shapes without changing local storage", () => {
    const values = new Map([
      ["ttcontent-json", '{"type":"doc"}'],
      ["ttmeta-json", '{"title":"Old"}'],
      ["draft:hello-world", '{"content":"Draft body"}'],
      ["unrelated", "leave alone"],
    ]);
    const storage = {
      get length() {
        return values.size;
      },
      key(index: number) {
        return [...values.keys()][index] ?? null;
      },
      getItem(key: string) {
        return values.get(key) ?? null;
      },
    };

    const draft = collectLegacyDraft(storage);

    expect(draft).toEqual({
      "ttcontent-json": { type: "doc" },
      "ttmeta-json": { title: "Old" },
      "draft:hello-world": { content: "Draft body" },
    });
    expect(values.size).toBe(4);
    expect(values.get("draft:hello-world")).toBe('{"content":"Draft body"}');
  });

  it("uses the expected update timestamp to create a private draft without refreshing the public cache", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      userId: "author-1",
      slug: "one",
      title: "One",
      description: "First post",
      cover: null,
      metadata: { author: "A", tags: ["old"] },
      provenance: null,
      updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      postcontent: { format: "markdown", markdown: "Old", content: null },
    });
    mockPrisma.postDraft.findUnique.mockResolvedValue(null);

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [" blog ", "blog"],
      cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/cover.png",
    });

    expect(mockPrisma.post.findFirst).toHaveBeenCalledWith({
      select: { id: true },
      where: {
        id: "post-1",
        userId: "author-1",
        updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      },
    });
    expect(mockPrisma.postDraft.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: "post-1",
        userId: "author-1",
        slug: "one",
        title: "Updated",
        description: "Updated summary",
        baseUpdatedAt: new Date("2026-12-30T12:00:00.000Z"),
        metadata: { author: "A", tags: ["blog"] },
        cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/cover.png",
        format: "markdown",
        markdown: "Old",
        content: null,
        updatedAt: expect.any(Date),
      }),
    });
    expect(result.ok).toBe(true);
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockPrisma.postRevision.create).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.postDraftRevision.create).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("returns a conflict when the post changed after the form loaded", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    const current = {
      id: "post-1",
      userId: "author-1",
      slug: "one",
      cover: "",
      metadata: { tags: [] },
      updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      postcontent: { format: "markdown", markdown: "Old", content: null },
    };
    mockPrisma.post.findFirst.mockImplementation(async ({ where } = {}) => {
      if (where && !where.slug && where.updatedAt) return null;
      return current;
    });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "",
    });

    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(mockPrisma.postDraft.create).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a changed cover outside the configured image hosts", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      userId: "author-1",
      slug: "one",
      metadata: { tags: [] },
      cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/old.png",
      updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      postcontent: { format: "markdown", markdown: "Old", content: null },
    });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "https://example.com/cover.png",
    });

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("封面") });
    expect(mockPrisma.postDraft.create).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("keeps an existing unsupported legacy cover when it is unchanged", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      userId: "author-1",
      slug: "one",
      title: "One",
      description: "First post",
      metadata: { tags: [] },
      cover: "https://old.example.net/legacy.png",
      updatedAt: new Date("2026-12-30T12:00:00.000Z"),
      postcontent: { format: "markdown", markdown: "Old", content: null },
    });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "https://old.example.net/legacy.png",
    });

    expect(result.ok).toBe(true);
    expect(mockPrisma.postDraft.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        cover: "https://old.example.net/legacy.png",
      }),
    });
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("does not update a post outside the current author's ownership", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue(null);

    const result = await updateManagedPost({
      slug: "other-author-post",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "",
    });

    expect(result).toMatchObject({ ok: false, message: expect.stringContaining("无权") });
    expect(mockPrisma.postDraft.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.create).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });
});

describe("publication and recovery", () => {
  const version = "2026-12-30T12:00:00.000Z";
  const revisionId = "507f1f77bcf86cd799439011";
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.postDraft.findUnique.mockResolvedValue(null);
    mockPrisma.postDraft.create.mockImplementation(({ data } = {}) => ({
      id: "post-1",
      ...(data ?? {}),
    }));
    mockPrisma.postDraft.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.postDraftRevision.create.mockResolvedValue({ id: "revision-1" });
  });

  it("sets publication status only on an owned post with the expected version", async () => {
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      userId: "author-1",
      slug: "one",
      updatedAt: new Date(version),
    });
    mockPrisma.post.updateMany.mockResolvedValue({ count: 1 });
    expect(
      (
        await setManagedPostStatus({
          slug: "one",
          status: "unpublished",
          expectedUpdatedAt: version,
        })
      ).ok,
    ).toBe(true);
    expect(mockPrisma.post.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ slug: "one", userId: "author-1" }),
      }),
    );
    expect(mockPrisma.post.updateMany).toHaveBeenCalledWith({
      where: { id: "post-1", userId: "author-1", updatedAt: new Date(version) },
      data: { status: "unpublished", updatedAt: expect.any(Date) },
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith("posts", { expire: 0 });
  });

  it("restores a legacy revision into a private draft without writing the public post", async () => {
    const current = {
      id: "post-1",
      userId: "author-1",
      slug: "one",
      contentId: "body-1",
      title: "Current",
      description: "Current",
      cover: "",
      metadata: { tags: [] },
      provenance: null,
      updatedAt: new Date(version),
      status: "unpublished",
      postcontent: { format: "markdown", markdown: "Current body", content: null },
    };
    const legacy = {
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "old" }] }],
    };
    mockPrisma.post.findFirst.mockResolvedValue(current);
    mockPrisma.postRevision.findFirst.mockResolvedValue({
      title: "Old",
      description: "Old summary",
      cover: "",
      metadata: { tags: ["old"] },
      provenance: null,
      format: "tiptap",
      markdown: null,
      content: legacy,
    });
    mockPrisma.postDraft.findUnique.mockResolvedValue(null);

    const result = await restoreManagedPostRevision({
      slug: "one",
      revisionId,
      expectedUpdatedAt: version,
    });

    expect(result.ok).toBe(true);
    expect(mockPrisma.postRevision.findFirst).toHaveBeenCalledWith({
      where: { id: revisionId, postId: "post-1" },
    });
    expect(mockPrisma.post.findFirst).toHaveBeenCalledWith({
      select: { id: true },
      where: { id: "post-1", userId: "author-1", updatedAt: new Date(version) },
    });
    expect(mockPrisma.postDraft.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        id: "post-1",
        userId: "author-1",
        slug: "one",
        title: "Old",
        description: "Old summary",
        baseUpdatedAt: new Date(version),
        metadata: { tags: ["old"] },
        provenance: null,
        cover: "",
        format: "tiptap",
        markdown: null,
        content: legacy,
        updatedAt: expect.any(Date),
      }),
    });
    expect(mockPrisma.postRevision.create).not.toHaveBeenCalled();
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.postDraft.updateMany).not.toHaveBeenCalled();
    expect(mockPrisma.postDraftRevision.create).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("does not read revisions of another author's article", async () => {
    mockPrisma.post.findFirst.mockResolvedValue(null);
    expect((await listManagedPostRevisions("other")).ok).toBe(false);
    expect(mockPrisma.postRevision.findMany).not.toHaveBeenCalled();
    expect(mockPrisma.postDraftRevision.findMany).not.toHaveBeenCalled();
  });
});

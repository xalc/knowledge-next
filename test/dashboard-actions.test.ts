import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readPostFile } from "../packages/blog-publisher/src/index.js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockVerifySession = vi.hoisted(() => vi.fn());
const mockPrisma = vi.hoisted(() => ({
  $transaction: vi.fn(async fn => fn(mockPrisma)),
  postRevision: { create: vi.fn(), findMany: vi.fn(), findFirst: vi.fn() },
  postContent: { update: vi.fn() },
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
  updateManagedPost,
  setManagedPostStatus,
  restoreManagedPostRevision,
  listManagedPostRevisions,
} from "@/app/dashboard/actions";
import { buildMarkdownExport } from "@/components/dashboard/markdown-export";
import { collectLegacyDraft } from "@/components/dashboard/legacy-draft";

describe("dashboard article management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

    const result = await listManagedPosts({ source: "mcp", from: "2026-12-30", page: 1 });

    expect(mockPrisma.post.findMany).toHaveBeenCalledWith({
      where: { userId: "author-1" },
      orderBy: { updatedAt: "desc" },
    });
    expect(result.ok).toBe(true);
    expect(result.total).toBe(1);
    expect(result.posts?.[0]).toMatchObject({
      slug: "one",
      source: "mcp",
      tags: ["blog"],
    });
    expect(result.sources).toEqual(["manual", "mcp"]);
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

  it("uses the expected update timestamp and refreshes post cache after saving", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      postcontent: { format: "markdown", markdown: "Old", content: null },
      metadata: { author: "A", tags: ["old"] },
    });
    mockPrisma.post.updateMany.mockResolvedValue({ count: 1 });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [" blog ", "blog"],
      cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/cover.png",
    });

    expect(mockPrisma.post.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: "post-1",
          userId: "author-1",
          updatedAt: new Date("2026-12-30T12:00:00.000Z"),
        },
        data: expect.objectContaining({
          title: "Updated",
          description: "Updated summary",
          cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/cover.png",
          metadata: { author: "A", tags: ["blog"] },
        }),
      }),
    );
    expect(result.ok).toBe(true);
    expect(mockRevalidateTag).toHaveBeenCalledWith("posts", { expire: 0 });
  });

  it("returns a conflict when the post changed after the form loaded", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({ id: "post-1", metadata: { tags: [] } });
    mockPrisma.post.updateMany.mockResolvedValue({ count: 0 });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "",
    });

    expect(result).toMatchObject({ ok: false, conflict: true });
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("rejects a changed cover outside the configured image hosts", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      postcontent: { format: "markdown", markdown: "Old", content: null },
      metadata: { tags: [] },
      cover: "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/old.png",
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
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("keeps an existing unsupported legacy cover when it is unchanged", async () => {
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
    mockPrisma.post.findFirst.mockResolvedValue({
      id: "post-1",
      postcontent: { format: "markdown", markdown: "Old", content: null },
      metadata: { tags: [] },
      cover: "https://old.example.net/legacy.png",
    });
    mockPrisma.post.updateMany.mockResolvedValue({ count: 1 });

    const result = await updateManagedPost({
      slug: "one",
      expectedUpdatedAt: "2026-12-30T12:00:00.000Z",
      title: "Updated",
      description: "Updated summary",
      tags: [],
      cover: "https://old.example.net/legacy.png",
    });

    expect(result.ok).toBe(true);
    expect(mockPrisma.post.updateMany).toHaveBeenCalled();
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
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
  });
});

describe("publication and recovery", () => {
  const version = "2026-12-30T12:00:00.000Z";
  const revisionId = "507f1f77bcf86cd799439011";
  beforeEach(() => {
    vi.clearAllMocks();
    mockVerifySession.mockResolvedValue({ isAuth: true, id: "author-1" });
  });

  it("sets publication status only on an owned post with the expected version", async () => {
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
    expect(mockPrisma.post.updateMany).toHaveBeenCalledWith({
      where: { slug: "one", userId: "author-1", updatedAt: new Date(version) },
      data: { status: "unpublished", updatedAt: expect.any(Date) },
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith("posts", { expire: 0 });
  });

  it("restores raw legacy body and metadata and snapshots the replaced version", async () => {
    const current = {
      id: "post-1",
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
    mockPrisma.post.updateMany.mockResolvedValue({ count: 1 });
    const result = await restoreManagedPostRevision({
      slug: "one",
      revisionId,
      expectedUpdatedAt: version,
    });
    expect(result.ok).toBe(true);
    expect(mockPrisma.postRevision.findFirst).toHaveBeenCalledWith({
      where: { id: revisionId, postId: "post-1" },
    });
    expect(mockPrisma.postRevision.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ title: "Current", markdown: "Current body" }),
    });
    expect(mockPrisma.postContent.update).toHaveBeenCalledWith({
      where: { id: "body-1" },
      data: { format: "tiptap", markdown: null, content: legacy },
    });
    expect(mockPrisma.post.updateMany.mock.calls[0][0].data).not.toHaveProperty("status");
    expect(mockPrisma.post.updateMany.mock.calls[0][0].data).not.toHaveProperty("slug");
  });

  it("does not read revisions of another author's article", async () => {
    mockPrisma.post.findFirst.mockResolvedValue(null);
    expect((await listManagedPostRevisions("other")).ok).toBe(false);
    expect(mockPrisma.postRevision.findMany).not.toHaveBeenCalled();
  });
});

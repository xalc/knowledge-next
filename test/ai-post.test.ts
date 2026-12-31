import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { createServer } from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createHash } from "node:crypto";

const mockPrisma = vi.hoisted(() => ({
  $transaction: vi.fn(async fn => fn(mockPrisma)),
  user: {
    findUnique: vi.fn(),
  },
  post: {
    findUnique: vi.fn(),
    findMany: vi.fn(),
    count: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
  },
  postRevision: { create: vi.fn() },
  postSlug: { findUnique: vi.fn(), create: vi.fn(), upsert: vi.fn() },
  blogUpload: {
    findFirst: vi.fn(),
    findUnique: vi.fn(),
    upsert: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn().mockResolvedValue({ count: 1 }),
  },
  postContent: {
    create: vi.fn(),
    update: vi.fn(),
  },
}));

const mockRevalidateTag = vi.hoisted(() => vi.fn());
const mockPut = vi.hoisted(() => vi.fn());

vi.mock("@/lib/prisma", () => ({ prisma: mockPrisma }));
vi.mock("next/cache", () => ({ revalidateTag: mockRevalidateTag }));
const mockDel = vi.hoisted(() => vi.fn());
vi.mock("@vercel/blob", () => ({ put: mockPut, del: mockDel }));

import { GET as listAiPosts, POST as postAiPost } from "@/app/api/ai-posts/route";
import { GET as getAiPost, PATCH as patchAiPost } from "@/app/api/ai-posts/[slug]/route";
import { DELETE as discardBatch, POST as postAiUpload } from "@/app/api/ai-upload/route";
import { legacyToMarkdown } from "@/lib/blogs/legacy-markdown";
import { resetAiPostRateLimitState } from "@/lib/ai-post-auth";

const BATCH = "d7535a31-c59d-4410-9eb8-66f4c687a984";
const TOKEN = "test-ai-post-token";
const OWNER_EMAIL = "owner@example.com";
const OWNER = { id: "user-1", name: "Owner", email: OWNER_EMAIL };
const EXPECTED_UPDATED_AT = "2026-12-30T12:00:00.000Z";

function ownedPost(overrides: Record<string, unknown> = {}) {
  return {
    id: "post-1",
    userId: OWNER.id,
    contentId: "content-1",
    slug: "hello-world",
    title: "Old Title",
    description: "Old Description",
    cover: "",
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    metadata: { author: "Owner", date: "2025-01-01", tags: ["old"] },
    updatedAt: new Date(EXPECTED_UPDATED_AT),
    postcontent: { id: "content-1", format: "markdown", markdown: "# Old", content: null },
    ...overrides,
  };
}

function validCreatePayload(overrides: Record<string, unknown> = {}) {
  return {
    title: "Hello World",
    slug: "hello-world",
    description: "A short description",
    tags: ["AI", " Next.js ", "AI", ""],
    content: "# Hello\n\nSome **bold** text.\n\n- item one\n- item two",
    ...overrides,
  };
}

function makeAiPostRequest(
  body: unknown,
  options: { token?: string | null; headers?: Record<string, string> } = {},
) {
  const headers = new Headers({ "content-type": "application/json", ...options.headers });
  if (options.token !== null) {
    headers.set("authorization", `Bearer ${options.token ?? TOKEN}`);
  }
  return new Request("http://localhost/api/ai-posts", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
}

function makeAiReadRequest(
  url: string,
  options: { token?: string | null; headers?: Record<string, string> } = {},
) {
  const headers = new Headers(options.headers);
  if (options.token !== null) headers.set("authorization", `Bearer ${options.token ?? TOKEN}`);
  return new Request(url, { headers });
}

function makeAiUploadRequest(
  body: BodyInit,
  options: {
    contentType?: string | null;
    token?: string | null;
    headers?: Record<string, string>;
  } = {},
) {
  const headers = new Headers(options.headers);
  if (options.contentType !== null) {
    headers.set("content-type", options.contentType ?? "image/png");
  }
  if (options.token !== null) {
    headers.set("authorization", `Bearer ${options.token ?? TOKEN}`);
  }
  return new Request("http://localhost/api/ai-upload", {
    method: "POST",
    headers,
    body,
  });
}

describe("POST /api/ai-posts", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiPostRateLimitState();
    process.env.AI_POST_TOKEN = TOKEN;
    process.env.AI_POST_USER_EMAIL = OWNER_EMAIL;

    mockPrisma.user.findUnique.mockResolvedValue(OWNER);
    mockPrisma.post.findUnique.mockResolvedValue(null);
    mockPrisma.post.findMany.mockResolvedValue([]);
    mockPrisma.post.count.mockResolvedValue(0);
    mockPrisma.postContent.create.mockResolvedValue({ id: "content-1" });
    mockPrisma.postContent.update.mockResolvedValue({ id: "content-1" });
    mockPrisma.post.create.mockResolvedValue({
      id: "post-1",
      slug: "hello-world",
      updatedAt: new Date(EXPECTED_UPDATED_AT),
    });
    mockPrisma.post.update.mockResolvedValue({ id: "post-1" });
    mockPrisma.post.updateMany.mockResolvedValue({ count: 1 });
    mockPrisma.blogUpload.updateMany.mockResolvedValue({ count: 1 });
  });

  afterEach(() => {
    delete process.env.AI_POST_TOKEN;
    delete process.env.AI_POST_USER_EMAIL;
  });

  it("publishes through the stdio MCP with local images and a real HTTP round trip", async () => {
    const dir = mkdtempSync(join(tmpdir(), "blog-mcp-"));
    const file = join(dir, "post.md");
    const url = "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/tt_images/ai/demo.png";
    mockPut.mockResolvedValue({ url });
    const api = createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk);
      const request = new Request("http://localhost" + req.url, {
        method: "POST",
        headers: req.headers as Record<string, string>,
        body: Buffer.concat(chunks),
      });
      const result =
        req.url === "/api/ai-upload" ? await postAiUpload(request) : await postAiPost(request);
      res.writeHead(result.status, { "Content-Type": "application/json" });
      res.end(await result.text());
    });
    const client = new Client({ name: "test", version: "1" });
    try {
      api.listen(0, "127.0.0.1");
      await once(api, "listening");
      const port = (api.address() as AddressInfo).port;
      await client.connect(
        new StdioClientTransport({
          command: process.execPath,
          args: [resolve("scripts/mcp-ai-post.mjs")],
          env: { AI_POST_TOKEN: TOKEN, AI_POST_URL: "http://127.0.0.1:" + port },
        }),
      );
      const send = (dryRun: boolean) =>
        client.callTool({ name: "publish_post", arguments: { file, dryRun } });
      writeFileSync(join(dir, "a b.png"), Buffer.from("89504e470d0a1a0a", "hex"));
      writeFileSync(
        file,
        [
          "---",
          "title: 测试文章",
          "slug: hello-world",
          "description: 摘要",
          "tags: [AI, 测试]",
          "cover: ./a b.png",
          "---",
          "## 标题",
          "",
          '![示例](<./a b.png> "标题")',
          "",
          "```md",
          "![代码](./missing.png)",
          "```",
          "",
          "结尾",
        ].join("\n"),
      );
      expect(await send(true)).toMatchObject({
        content: [{ text: expect.stringContaining("检查通过") }],
      });
      expect(mockPut).not.toHaveBeenCalled();
      expect(mockPrisma.post.create).not.toHaveBeenCalled();
      expect(await send(false)).toMatchObject({
        content: [{ text: "已发布：http://127.0.0.1:" + port + "/blogs/hello-world" }],
      });
      expect(mockPut).toHaveBeenCalledTimes(1);
      expect(mockPrisma.post.create.mock.calls[0][0].data.cover).toBe(url);
      const stored = mockPrisma.postContent.create.mock.calls[0][0].data;
      expect(stored).toMatchObject({ format: "markdown" });
      expect(stored.markdown).toContain(`![示例](${url} "标题")`);
      writeFileSync(
        file,
        `---\nmode: update\nslug: hello-world\nexpectedUpdatedAt: "${EXPECTED_UPDATED_AT}"\ndescription: 新摘要\n---\n`,
      );
      mockPrisma.post.findUnique.mockResolvedValue(ownedPost());
      expect(await send(false)).toMatchObject({
        content: [{ text: expect.stringContaining("已更新") }],
      });
      expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
      expect(mockPut).toHaveBeenCalledTimes(1);
    } finally {
      await client.close();
      api.close();
      rmSync(dir, { recursive: true, force: true });
    }
  }, 15000);

  it("returns 503 when AI Post is not configured", async () => {
    delete process.env.AI_POST_TOKEN;
    const res = await postAiPost(makeAiPostRequest(validCreatePayload()));
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body).toMatchObject({ ok: false, code: 503 });
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("returns 401 when token is missing or wrong", async () => {
    const missingRes = await postAiPost(makeAiPostRequest(validCreatePayload(), { token: null }));
    expect(missingRes.status).toBe(401);
    expect(await missingRes.json()).toMatchObject({ ok: false, code: 401 });

    const wrongRes = await postAiPost(
      makeAiPostRequest(validCreatePayload(), { token: "wrong-token" }),
    );
    expect(wrongRes.status).toBe(401);
    expect(await wrongRes.json()).toMatchObject({ ok: false, code: 401 });
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("rate limits repeated write requests", async () => {
    const headers = { "x-real-ip": "rate-limit-test" };
    for (let i = 0; i < 30; i += 1) {
      const response = await postAiPost(
        makeAiPostRequest(validCreatePayload(), { token: "wrong", headers }),
      );
      expect(response.status).toBe(401);
    }
    const limited = await postAiPost(
      makeAiPostRequest(validCreatePayload(), { token: "wrong", headers }),
    );
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toMatch(/^\d+$/);
  });

  it("returns 413 when request body exceeds 1MB", async () => {
    const hugeBody = JSON.stringify({ ...validCreatePayload(), padding: "x".repeat(1024 * 1024) });
    const res = await postAiPost(makeAiPostRequest(JSON.parse(hugeBody)));
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body).toMatchObject({ ok: false, code: 413 });
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("creates a post, stores Markdown directly, normalizes tags and revalidates", async () => {
    const res = await postAiPost(makeAiPostRequest(validCreatePayload()));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      code: 200,
      message: "发布成功",
      data: {
        id: "post-1",
        slug: "hello-world",
        url: "/blogs/hello-world",
        created: true,
      },
    });
    expect(Array.isArray(body.data.updatedFields)).toBe(true);
    expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
      where: { email: OWNER_EMAIL },
      select: { id: true, name: true },
    });
    expect(mockPrisma.post.findUnique).toHaveBeenCalledWith({
      where: { slug: "hello-world" },
      select: { id: true },
    });
    expect(mockPrisma.postContent.create).toHaveBeenCalledWith({
      data: {
        format: "markdown",
        markdown: validCreatePayload().content,
      },
    });
    expect(mockPrisma.post.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        userId: "user-1",
        contentId: "content-1",
        slug: "hello-world",
        title: "Hello World",
        description: "A short description",
        cover: "",
        metadata: {
          date: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
          tags: ["AI", "Next.js"],
          author: "Owner",
        },
        stats: { views: 0, likes: 0 },
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      }),
    });
    expect(mockRevalidateTag).toHaveBeenCalledWith("posts", { expire: 0 });
  });

  it("stores top-level source, agent and model as provenance", async () => {
    const res = await postAiPost(
      makeAiPostRequest(
        validCreatePayload({ source: "research", agent: "writer", model: "model-x" }),
      ),
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.post.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          provenance: { source: "research", agent: "writer", model: "model-x" },
        }),
      }),
    );
  });

  it("accepts comma separated tags string and deduplicates them", async () => {
    const res = await postAiPost(
      makeAiPostRequest(
        validCreatePayload({
          tags: "AI, Writing, AI, , Next.js ",
        }),
      ),
    );

    expect(res.status).toBe(200);
    expect(mockPrisma.post.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        metadata: expect.objectContaining({
          tags: ["AI", "Writing", "Next.js"],
        }),
      }),
    });
  });

  it("checks Markdown, permissions and slug without writing in dryRun", async () => {
    const check = (data: object) =>
      postAiPost(makeAiPostRequest(validCreatePayload({ dryRun: true, ...data })));
    expect((await check({})).status).toBe(200);
    expect((await check({ slug: "new" })).status).toBe(400);
    expect((await check({ cover: "file:///a.png" })).status).toBe(400);
    expect((await check({ content: "<div>oops</div>" })).status).toBe(400);
    mockPrisma.post.findUnique.mockResolvedValue({
      ...ownedPost({ userId: "other" }),
    });
    expect((await check({ mode: "update", expectedUpdatedAt: EXPECTED_UPDATED_AT })).status).toBe(
      403,
    );
    expect((await check({})).status).toBe(409);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid slug", async () => {
    const res = await postAiPost(makeAiPostRequest(validCreatePayload({ slug: "Invalid_Slug" })));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: 400 });
    expect(mockPrisma.postContent.create).not.toHaveBeenCalled();
  });

  it("returns 400 when required fields are missing", async () => {
    const res = await postAiPost(makeAiPostRequest({ title: "Only title" }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: 400 });
    expect(mockPrisma.post.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("returns 409 when slug already exists", async () => {
    mockPrisma.post.findUnique.mockResolvedValue({ id: "existing", slug: "hello-world" });

    const res = await postAiPost(makeAiPostRequest(validCreatePayload()));
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body).toMatchObject({ ok: false, code: 409 });
    expect(mockPrisma.postContent.create).not.toHaveBeenCalled();
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it.each([
    ["unsafe link", "[bad](javascript:alert)"],
    ["nested local image", "> ![nested](./photo.png)"],
    ["raw HTML", "<div>raw html</div>"],
    ["local image", "![local](./assets/local.png)"],
  ])("returns 400 for unsupported markdown: %s", async (_label, content) => {
    const res = await postAiPost(makeAiPostRequest(validCreatePayload({ content })));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: 400 });
    expect(typeof body.message).toBe("string");
    expect(body.message.length).toBeGreaterThan(0);
    expect(mockPrisma.postContent.create).not.toHaveBeenCalled();
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("stores GFM tables as original Markdown", async () => {
    const content = "| a | b |\n| --- | ---: |\n| 1 | **two** |";
    const res = await postAiPost(makeAiPostRequest(validCreatePayload({ content })));
    expect(res.status).toBe(200);
    expect(mockPrisma.postContent.create).toHaveBeenCalledWith({
      data: { format: "markdown", markdown: content },
    });
  });

  it("returns a paginated summary for the configured author without full content or provenance", async () => {
    mockPrisma.post.findMany.mockResolvedValue([
      {
        ...ownedPost(),
        metadata: { author: "Owner", date: "2025-01-01", tags: ["AI"] },
      },
    ]);
    mockPrisma.post.count.mockResolvedValue(1);

    const res = await listAiPosts(
      makeAiReadRequest("http://localhost/api/ai-posts?q=hello&tag=AI&page=2&limit=5"),
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({
      total: 1,
      page: 2,
      limit: 5,
      posts: [{ slug: "hello-world" }],
    });
    expect(body.data.posts[0]).not.toHaveProperty("postcontent");
    expect(body.data.posts[0]).not.toHaveProperty("provenance");
    expect(body.data.posts[0]).not.toHaveProperty("userId");
    expect(body.data.posts[0]).not.toHaveProperty("contentId");
    expect(mockPrisma.post.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        skip: 5,
        take: 5,
        select: expect.objectContaining({ title: true, description: true }),
        where: expect.objectContaining({ userId: OWNER.id }),
      }),
    );
  });

  it("converts legacy JSON for detail reads and reports losses without exposing sensitive fields", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(
      ownedPost({
        postcontent: {
          id: "content-1",
          format: null,
          markdown: null,
          content: {
            type: "doc",
            content: [
              { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Legacy" }] },
              { type: "customWidget", attrs: { private: "ignored" } },
            ],
          },
        },
        provenance: { source: "old-import", agent: null, model: null },
      }),
    );
    const res = await getAiPost(makeAiReadRequest("http://localhost/api/ai-posts/hello-world"), {
      params: Promise.resolve({ slug: "hello-world" }),
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.data).toMatchObject({
      slug: "hello-world",
      content: "## Legacy",
      format: "tiptap",
      provenance: { source: "old-import" },
    });
    expect(body.data.warnings).toEqual(["正文包含无法无损转换的节点：customWidget"]);
    expect(body.data).not.toHaveProperty("userId");
    expect(body.data).not.toHaveProperty("contentId");
    expect(mockPrisma.post.findUnique).toHaveBeenCalledWith({
      where: { slug: "hello-world", userId: OWNER.id },
      include: { postcontent: true },
    });
  });

  it("requires the bearer token on list and detail reads", async () => {
    const listUrl = "http://localhost/api/ai-posts";
    const detailUrl = "http://localhost/api/ai-posts/hello-world";
    expect((await listAiPosts(makeAiReadRequest(listUrl, { token: null }))).status).toBe(401);
    expect((await listAiPosts(makeAiReadRequest(listUrl, { token: "wrong" }))).status).toBe(401);
    const detail = await getAiPost(makeAiReadRequest(detailUrl, { token: null }), {
      params: Promise.resolve({ slug: "hello-world" }),
    });
    expect(detail.status).toBe(401);
  });

  it("reports legacy conversion losses and requires allowLossy before replacing that body", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(
      ownedPost({
        postcontent: {
          id: "content-1",
          format: null,
          markdown: null,
          content: { type: "doc", content: [{ type: "unknownBlock" }] },
        },
      }),
    );
    const request = (allowLossy?: boolean) =>
      postAiPost(
        makeAiPostRequest({
          mode: "update",
          slug: "hello-world",
          expectedUpdatedAt: EXPECTED_UPDATED_AT,
          content: "# Replaced",
          ...(allowLossy === undefined ? {} : { allowLossy }),
        }),
      );

    const rejected = await request();
    expect(rejected.status).toBe(409);
    expect(await rejected.json()).toMatchObject({
      ok: false,
      data: { warnings: expect.any(Array) },
    });
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();

    const accepted = await request(true);
    expect(accepted.status).toBe(200);
    expect(mockPrisma.postContent.update).toHaveBeenCalled();
  });

  it("rejects stale updates and atomically compares expectedUpdatedAt", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(
      ownedPost({ updatedAt: new Date("2026-12-31T00:00:00.000Z") }),
    );
    const stale = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        description: "stale write",
      }),
    );

    expect(stale.status).toBe(409);
    expect(mockPrisma.$transaction).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
  });

  it("rolls back body changes when the transactional compare-and-swap loses a race", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost());
    mockPrisma.post.updateMany.mockResolvedValue({ count: 0 });
    const response = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        content: "# New body",
      }),
    );

    expect(response.status).toBe(409);
    expect(mockPrisma.post.updateMany).toHaveBeenCalled();
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("maps Prisma transaction write conflicts to 409", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost());
    mockPrisma.$transaction.mockRejectedValueOnce({ code: "P2034" });
    const response = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        title: "Concurrent title",
      }),
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ ok: false, code: 409 });
  });

  it("PATCH updates by route slug and requires expectedUpdatedAt", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost());
    const res = await patchAiPost(
      makeAiPostRequest({ expectedUpdatedAt: EXPECTED_UPDATED_AT, title: "Patched" }),
      { params: Promise.resolve({ slug: "hello-world" }) },
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.post.updateMany).toHaveBeenCalled();

    const missing = await patchAiPost(makeAiPostRequest({ title: "No version" }), {
      params: Promise.resolve({ slug: "hello-world" }),
    });
    expect(missing.status).toBe(400);
  });

  it("converts common legacy formatting and GFM tables", () => {
    const converted = legacyToMarkdown({
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: "bold", marks: [{ type: "bold" }] }] },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableHeader",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "A" }] }],
                },
                {
                  type: "tableHeader",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "B" }] }],
                },
              ],
            },
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "1" }] }],
                },
                {
                  type: "tableCell",
                  content: [{ type: "paragraph", content: [{ type: "text", text: "2" }] }],
                },
              ],
            },
          ],
        },
      ],
    });
    expect(converted.markdown).toContain("**bold**");
    expect(converted.markdown).toContain("| A | B |\n| --- | --- |\n| 1 | 2 |");
    expect(converted.warnings).toEqual([]);
  });

  it("returns 503 when AI_POST_USER_EMAIL does not match a user", async () => {
    mockPrisma.user.findUnique.mockResolvedValue(null);

    const res = await postAiPost(makeAiPostRequest(validCreatePayload()));
    const body = await res.json();

    expect(res.status).toBe(503);
    expect(body).toMatchObject({ ok: false, code: 503 });
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("returns 404 when updating a non-existent post", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(null);

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "missing-post",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        description: "new",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(404);
    expect(body).toMatchObject({ ok: false, code: 404 });
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
  });

  it("returns 403 when updating another user's post", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost({ userId: "other-user" }));

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        description: "new",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(403);
    expect(body).toMatchObject({ ok: false, code: 403 });
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("partially updates only provided fields without touching content", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost({ contentId: "server-content-id" }));

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        description: "New Description",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toMatchObject({
      ok: true,
      code: 200,
      data: {
        id: "post-1",
        slug: "hello-world",
        url: "/blogs/hello-world",
        created: false,
        updatedFields: ["description"],
      },
    });
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).toHaveBeenCalledWith({
      where: { id: "post-1", userId: OWNER.id, updatedAt: new Date(EXPECTED_UPDATED_AT) },
      data: expect.objectContaining({
        description: "New Description",
        updatedAt: expect.any(Date),
      }),
    });
    expect(new Date(body.data.updatedAt).getTime()).toBeGreaterThan(
      new Date(EXPECTED_UPDATED_AT).getTime(),
    );
    expect(mockRevalidateTag).toHaveBeenCalledWith("posts", { expire: 0 });
  });

  it("updates legacy content while preserving its JSON backup and metadata", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(
      ownedPost({
        contentId: "server-content-id",
        postcontent: {
          id: "server-content-id",
          format: null,
          markdown: null,
          content: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Old JSON body" }] }],
          },
        },
        metadata: {
          author: "Owner",
          date: "2025-01-01",
          excerpt: "keep me",
          tags: ["old"],
        },
      }),
    );

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        content: "## New Section\n\nUpdated body",
        tags: "new, tags, new",
      }),
    );

    expect(res.status).toBe(200);
    expect(mockPrisma.postContent.update).toHaveBeenCalledWith({
      where: { id: "server-content-id" },
      data: {
        format: "markdown",
        markdown: "## New Section\n\nUpdated body",
      },
    });
    expect(mockPrisma.postContent.update.mock.calls[0][0].data).not.toHaveProperty("content");
    expect(mockPrisma.post.updateMany).toHaveBeenCalledWith({
      where: { id: "post-1", userId: OWNER.id, updatedAt: new Date(EXPECTED_UPDATED_AT) },
      data: expect.objectContaining({
        updatedAt: expect.any(Date),
        metadata: {
          author: "Owner",
          date: "2025-01-01",
          excerpt: "keep me",
          tags: ["new", "tags"],
        },
      }),
    });
  });

  it("returns 400 when update has no fields to change", async () => {
    const res = await postAiPost(makeAiPostRequest({ mode: "update", slug: "hello-world" }));
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: 400 });
    expect(mockPrisma.post.findUnique).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
  });

  it("reserves the old and new slugs together on rename", async () => {
    mockPrisma.post.findUnique.mockResolvedValueOnce(ownedPost());
    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        newSlug: "next-title",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
      }),
    );
    expect(res.status).toBe(200);
    expect(mockPrisma.postSlug.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ create: { slug: "hello-world", postId: "post-1" } }),
    );
    expect(mockPrisma.postSlug.create).toHaveBeenCalledWith({
      data: { slug: "next-title", postId: "post-1" },
    });
  });

  it("rejects a retired slug at preflight and cleans the pending batch on write conflict", async () => {
    mockPrisma.postSlug.findUnique
      .mockResolvedValueOnce({ postId: "other" })
      .mockResolvedValueOnce({ postId: "other" });
    mockPrisma.blogUpload.updateMany.mockResolvedValueOnce({ count: 1 });
    mockPrisma.blogUpload.findUnique.mockResolvedValueOnce({
      cleaning: true,
      urls: ["https://blob.example/new.png"],
    });
    for (const dryRun of [true, false]) {
      const res = await postAiPost(
        makeAiPostRequest(validCreatePayload({ dryRun, uploadBatch: BATCH })),
      );
      expect(res.status).toBe(409);
      expect(mockDel).toHaveBeenCalledTimes(dryRun ? 0 : 1);
    }
    expect(mockDel).toHaveBeenCalledWith(["https://blob.example/new.png"]);
    expect(mockPrisma.post.create).not.toHaveBeenCalled();
  });

  it("cannot discard published images after a lost success response", async () => {
    const res = await postAiPost(makeAiPostRequest(validCreatePayload({ uploadBatch: BATCH })));
    expect(res.ok).toBe(true);
    expect(mockPrisma.blogUpload.deleteMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ id: BATCH, cleaning: false }),
    });
    mockPrisma.blogUpload.updateMany.mockResolvedValueOnce({ count: 0 });
    expect(
      (
        await discardBatch(
          makeAiReadRequest("http://localhost/api/ai-upload", {
            headers: { "x-upload-batch": BATCH },
          }),
        )
      ).ok,
    ).toBe(true);
    expect(mockDel).not.toHaveBeenCalled();
  });

  it("keeps failed deletions retryable and rejects unauthorized cleanup", async () => {
    const headers = { "x-upload-batch": BATCH };
    const clean = (token: string) =>
      discardBatch(makeAiReadRequest("http://localhost/api/ai-upload", { token, headers }));
    expect((await clean("wrong")).status).toBe(401);
    expect(mockPrisma.blogUpload.updateMany).not.toHaveBeenCalled();
    mockPrisma.blogUpload.updateMany
      .mockResolvedValueOnce({ count: 1 })
      .mockResolvedValueOnce({ count: 1 });
    const pending = { cleaning: true, urls: ["https://blob.example/image.png"] };
    mockPrisma.blogUpload.findUnique.mockResolvedValueOnce(pending).mockResolvedValueOnce(pending);
    mockDel.mockRejectedValueOnce(new Error("offline"));
    expect((await clean(TOKEN)).status).toBe(500);
    expect(mockPrisma.blogUpload.deleteMany).not.toHaveBeenCalled();
    expect((await clean(TOKEN)).status).toBe(200);
    expect(mockPrisma.blogUpload.deleteMany).toHaveBeenCalledOnce();
  });

  it("returns 409 when newSlug is already occupied", async () => {
    const existingPost = ownedPost();
    mockPrisma.post.findUnique.mockImplementation(async ({ where }) => {
      if (where.slug === "hello-world") return existingPost;
      if (where.slug === "taken-slug") return { id: "post-2", slug: "taken-slug" };
      return null;
    });

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        newSlug: "taken-slug",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(409);
    expect(body).toMatchObject({ ok: false, code: 409 });
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
    expect(mockRevalidateTag).not.toHaveBeenCalled();
  });

  it("returns 400 for invalid markdown on update", async () => {
    mockPrisma.post.findUnique.mockResolvedValue(ownedPost());

    const res = await postAiPost(
      makeAiPostRequest({
        mode: "update",
        slug: "hello-world",
        expectedUpdatedAt: EXPECTED_UPDATED_AT,
        content: "![local](./tmp/image.png)",
      }),
    );
    const body = await res.json();

    expect(res.status).toBe(400);
    expect(body).toMatchObject({ ok: false, code: 400 });
    expect(mockPrisma.postContent.update).not.toHaveBeenCalled();
    expect(mockPrisma.post.updateMany).not.toHaveBeenCalled();
  });
});

describe("POST /api/ai-upload", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetAiPostRateLimitState();
    process.env.AI_POST_TOKEN = TOKEN;
    process.env.AI_POST_USER_EMAIL = OWNER_EMAIL;
  });

  afterEach(() => {
    delete process.env.AI_POST_TOKEN;
    delete process.env.AI_POST_USER_EMAIL;
  });

  it("returns 401 when token is wrong", async () => {
    const res = await postAiUpload(
      makeAiUploadRequest(new Uint8Array([1, 2, 3]), { token: "wrong" }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toMatchObject({ ok: false, code: 401 });
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("returns 415 for unsupported content type", async () => {
    const res = await postAiUpload(
      makeAiUploadRequest(new Uint8Array([1, 2, 3]), { contentType: "image/svg+xml" }),
    );
    const body = await res.json();

    expect(res.status).toBe(415);
    expect(body).toMatchObject({ ok: false, code: 415 });
    expect(mockPut).not.toHaveBeenCalled();

    const withCharset = await postAiUpload(
      makeAiUploadRequest(new Uint8Array([1, 2, 3]), {
        contentType: "image/png; charset=utf-8",
      }),
    );
    expect(withCharset.status).toBe(415);
  });

  it("returns 413 when upload exceeds 4MB", async () => {
    const tooLarge = new Uint8Array(4 * 1024 * 1024 + 1);
    const res = await postAiUpload(makeAiUploadRequest(tooLarge, { contentType: "image/png" }));
    const body = await res.json();

    expect(res.status).toBe(413);
    expect(body).toMatchObject({ ok: false, code: 413 });
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("rejects invalid image headers", async () => {
    expect((await postAiUpload(makeAiUploadRequest(new Uint8Array([1, 2, 3])))).status).toBe(415);
    expect(mockPut).not.toHaveBeenCalled();
  });

  it("uploads image bytes with sha256 pathname and returns url/pathname", async () => {
    const bytes = Buffer.from("89504e470d0a1a0a", "hex");
    const expectedHash = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
    const expectedPathname = `tt_images/ai/${expectedHash}.png`;
    const expectedUrl = `https://blob.example.com/${expectedPathname}`;
    mockPut.mockResolvedValue({ url: expectedUrl, pathname: expectedPathname });

    const res = await postAiUpload(makeAiUploadRequest(bytes, { contentType: "image/png" }));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body).toEqual({
      ok: true,
      url: expectedUrl,
      pathname: expectedPathname,
    });
    expect(mockPut).toHaveBeenCalledTimes(1);
    expect(mockPut).toHaveBeenCalledWith(expectedPathname, expect.any(Buffer), {
      access: "public",
      addRandomSuffix: false,
      contentType: "image/png",
    });
    const uploadedBuffer = mockPut.mock.calls[0][1] as Buffer;
    expect(uploadedBuffer.equals(Buffer.from(bytes))).toBe(true);
  });

  it("returns 500 when blob upload fails", async () => {
    mockPut.mockRejectedValue(new Error("blob down"));
    const res = await postAiUpload(
      makeAiUploadRequest(Buffer.from("89504e470d0a1a0a", "hex"), { contentType: "image/png" }),
    );
    const body = await res.json();

    expect(res.status).toBe(500);
    expect(body).toMatchObject({ ok: false, code: 500 });
    expect(body.message).not.toContain("blob down");
  });
});

it("defers cleanup while a Blob upload is pending and deletes the finished upload", async () => {
  process.env.AI_POST_TOKEN = TOKEN;
  process.env.AI_POST_USER_EMAIL = OWNER_EMAIL;
  const objects = new Set<string>();
  let pending: { cleaning: boolean; pending: number; urls: string[] } | null = null;
  mockPrisma.blogUpload.findFirst.mockResolvedValue(null);
  mockPrisma.blogUpload.upsert.mockImplementation(async ({ create }) => {
    pending = { cleaning: false, pending: 1, urls: create.urls };
    return pending;
  });
  mockPrisma.blogUpload.updateMany.mockImplementation(async ({ where, data }) => {
    if (!pending || (where.cleaning === false && pending.cleaning)) return { count: 0 };
    if (data.cleaning) pending.cleaning = true;
    if (data.pending?.decrement) pending.pending--;
    return { count: 1 };
  });
  mockPrisma.blogUpload.findUnique.mockImplementation(async () => pending);
  mockPrisma.blogUpload.deleteMany.mockImplementation(async () => {
    pending = null;
    return { count: 1 };
  });
  mockDel.mockImplementation(async (urls: string[]) => urls.forEach(url => objects.delete(url)));
  let begin = () => {};
  let finish = () => {};
  const begun = new Promise<void>(resolve => {
    begin = resolve;
  });
  const finished = new Promise<void>(resolve => {
    finish = resolve;
  });
  mockPut.mockImplementation(async (pathname: string) => {
    const url = "https://wdi971y1e0f2loaa.public.blob.vercel-storage.com/" + pathname;
    begin();
    await finished;
    objects.add(url);
    return { url, pathname };
  });
  try {
    const upload = postAiUpload(
      makeAiUploadRequest(Buffer.from("89504e470d0a1a0a", "hex"), {
        headers: { "x-upload-batch": BATCH },
      }),
    );
    await begun;
    const cancellation = await discardBatch(
      makeAiReadRequest("http://localhost/api/ai-upload", { headers: { "x-upload-batch": BATCH } }),
    );
    expect(cancellation.ok).toBe(true);
    expect(pending).toMatchObject({ cleaning: true, pending: 1 });
    expect(mockDel).not.toHaveBeenCalled();
    finish();
    expect((await upload).status).toBe(409);
    expect(objects.size).toBe(0);
    expect(pending).toBeNull();
  } finally {
    finish();
    delete process.env.AI_POST_TOKEN;
    delete process.env.AI_POST_USER_EMAIL;
  }
});

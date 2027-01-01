import { afterEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import { createServer } from "node:http";
import os from "node:os";
import path from "node:path";
import {
  createApiClient,
  findSensitiveContent,
  formatPublishResult,
  formatPublisherError,
  normalizeTags,
  publishFile,
  readConfig,
  readPostFile,
} from "../packages/blog-publisher/src/index.js";
import { runCli } from "../packages/blog-publisher/src/cli.js";

const tempDirs: string[] = [];
const checked = (slug: string) => ({ protocol: "draft-v1", dryRun: true, slug });
const saved = (slug: string) => ({
  protocol: "draft-v1",
  id: "draft1",
  draftId: "draft1",
  slug,
  status: "draft",
  updatedAt: "2026-12-30T10:20:31.000Z",
  reviewUrl: "/dashboard/posts?draft=draft1",
});

function createPostDir(markdown: string) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "blog-publisher-test-"));
  tempDirs.push(directory);
  fs.mkdirSync(path.join(directory, "assets"));
  fs.writeFileSync(path.join(directory, "assets", "image.png"), Buffer.from([137, 80, 78, 71]));
  const file = path.join(directory, "post.md");
  fs.writeFileSync(file, markdown);
  return file;
}

afterEach(() => {
  for (const directory of tempDirs.splice(0))
    fs.rmSync(directory, { recursive: true, force: true });
  vi.restoreAllMocks();
});

describe("blog publisher config and Markdown", () => {
  it("accepts HTTPS and localhost while rejecting remote plain HTTP", () => {
    expect(
      readConfig({ AI_POST_URL: "https://blog.example/", AI_POST_TOKEN: "test-token" }).baseUrl,
    ).toBe("https://blog.example");
    expect(
      readConfig({ AI_POST_URL: "http://127.0.0.1:3000", AI_POST_TOKEN: "test-token" }).baseUrl,
    ).toBe("http://127.0.0.1:3000");
    expect(() =>
      readConfig({ AI_POST_URL: "http://blog.example", AI_POST_TOKEN: "test-token" }),
    ).toThrow("HTTPS");
  });

  it("normalizes tags and finds likely credentials in article text", () => {
    expect(normalizeTags([" notes ", "", "notes", "tools"])).toEqual(["notes", "tools"]);
    expect(findSensitiveContent("password: this-is-a-long-secret-value")).toContain(
      "凭据字段及疑似值",
    );
    expect(findSensitiveContent("-----BEGIN PRIVATE KEY-----")).toContain("私钥块");
  });

  it("distinguishes FormData field access from a credential value", () => {
    const lookup = '  const password = formData.get("password");';
    expect(findSensitiveContent(lookup)).toEqual([]);
    expect(findSensitiveContent('const password = "formData.get";')).toContain("凭据字段及疑似值");
    expect(findSensitiveContent(lookup + "\npassword: still-not-public")).toContain(
      "凭据字段及疑似值",
    );
  });

  it("deduplicates local images and takes expectedUpdatedAt from YAML", () => {
    const file = createPostDir(
      `---\nmode: update\nslug: old-post\nexpectedUpdatedAt: "2026-12-30T10:20:30.000Z"\ntags: [notes, notes]\n---\n\n![one](./assets/image.png)\n\n![two](assets/../assets/image.png)\n`,
    );
    const post = readPostFile(file);
    expect(post.mode).toBe("update");
    expect(post.payload.expectedUpdatedAt).toBe("2026-12-30T10:20:30.000Z");
    expect(post.payload.tags).toEqual(["notes"]);
    expect(post.imagesByPath.size).toBe(1);
  });

  it("normalizes an unquoted YAML ISO timestamp that the YAML parser returns as Date", () => {
    const file = createPostDir(
      `---\nmode: update\nslug: old-post\nexpectedUpdatedAt: 2026-12-30T10:20:30.000Z\n---\n\nUpdated body.\n`,
    );
    expect(readPostFile(file).payload.expectedUpdatedAt).toBe("2026-12-30T10:20:30.000Z");
  });

  it("requires a YAML delimiter block and does not accept TOML frontmatter", () => {
    const noFrontmatter = createPostDir("+++\ntitle = 'post'\n+++\n\nbody\n");
    const yamlElsewhere = createPostDir("title: not frontmatter\n\nbody\n");
    expect(() => readPostFile(noFrontmatter)).toThrow("YAML frontmatter");
    expect(() => readPostFile(yamlElsewhere)).toThrow("YAML frontmatter");
  });

  it("rejects an image path outside the article directory", () => {
    const outside = path.join(os.tmpdir(), `outside-${Date.now()}.png`);
    fs.writeFileSync(outside, "png");
    const file = createPostDir(`---\ntitle: title\n---\n\n![x](../${path.basename(outside)})\n`);
    try {
      expect(() => readPostFile(file)).toThrow("图片必须位于文章目录内");
    } finally {
      fs.rmSync(outside, { force: true });
    }
  });

  it("rejects likely secrets before any request", () => {
    const file = createPostDir(`---\ntitle: title\n---\n\npassword: this-is-a-long-secret-value\n`);
    expect(() => readPostFile(file)).toThrow("疑似包含敏感凭据");
  });
});

describe("blog publisher writes and API client", () => {
  it.each([
    { dryRun: true, slug: "legacy" },
    { protocol: "draft-v1", dryRun: true },
    { protocol: "draft-v1", dryRun: false, slug: "legacy" },
  ])("rejects incomplete preflight %j before uploading or writing", async data => {
    const file = createPostDir("---\ntitle: Legacy\n---\n![local](./assets/image.png)");
    const create = vi.fn(async () => data);
    const uploadImage = vi.fn();
    await expect(publishFile({ create, uploadImage } as never, file)).rejects.toThrow("draft-v1");
    expect(create).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ dryRun: true, protocol: "draft-v1" }),
    );
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it.each(["POST", "PATCH"])("blocks direct %s writes to legacy servers", async method => {
    const fetchImpl = vi.fn(async (_url: string, options: RequestInit) => {
      expect(options.method).toBe(method);
      expect(JSON.parse(String(options.body))).toMatchObject({
        protocol: "draft-v1",
        dryRun: true,
      });
      return Response.json({ ok: true, data: { dryRun: true, slug: "legacy" } });
    });
    const client = createApiClient(
      { baseUrl: "https://blog.example", token: "test" },
      fetchImpl as never,
    );
    const body = {
      expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
      protocol: "legacy",
      content: "text",
    };
    await expect(
      method === "POST" ? client.create(body) : client.update("legacy", body),
    ).rejects.toThrow("draft-v1");
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it("preflights direct updates and rejects invalid save confirmations", async () => {
    const fetchImpl = vi.fn(async (_url: string, options: RequestInit) => {
      const body = JSON.parse(String(options.body));
      expect(body).toMatchObject({ protocol: "draft-v1", draftId: "draft1" });
      return Response.json({
        ok: true,
        data: body.dryRun ? checked("existing") : { ...saved("existing"), status: "published" },
      });
    });
    const client = createApiClient(
      { baseUrl: "https://blog.example", token: "test" },
      fetchImpl as never,
    );
    await expect(
      client.update("existing", {
        draftId: "draft1",
        expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
      }),
    ).rejects.toThrow("草稿确认");
    expect(
      fetchImpl.mock.calls.map(([, options]) => JSON.parse(String(options.body)).dryRun),
    ).toEqual([true, false]);
  });

  it("preflights a dry-run without uploading local images", async () => {
    const file = createPostDir(
      `---\ntitle: New post\nslug: new-post\ndescription: Example\ntags: [notes]\n---\n\n![local](./assets/image.png)\n`,
    );
    const create = vi.fn(async (payload: Record<string, unknown>) => ({
      ...checked(String(payload.slug)),
    }));
    const uploadImage = vi.fn();
    const client = { create, update: vi.fn(), uploadImage };

    const result = await publishFile(client as never, file, { dryRun: true });

    expect(result).toMatchObject({ dryRun: true, slug: "new-post", imageCount: 1 });
    expect(create).toHaveBeenCalledOnce();
    expect(create.mock.calls[0][0]).toMatchObject({ dryRun: true });
    expect(String(create.mock.calls[0][0].content)).toContain("example.invalid");
    expect(uploadImage).not.toHaveBeenCalled();
  });

  it("uses the supplied update timestamp and uploads duplicate image paths once", async () => {
    const file = createPostDir(
      `---\ntitle: Revised\ndraftId: draft1\nslug: existing\ndescription: New summary\ntags: [notes]\n---\n\n![one](./assets/image.png)\n\n![two](assets/../assets/image.png)\n`,
    );
    const update = vi.fn(async (...args: unknown[]) => {
      const payload = args[1] as Record<string, unknown>;
      return payload.dryRun === true ? checked("existing") : saved("existing");
    });
    const uploadImage = vi.fn(async () => "https://blob.example/image.png");
    const client = { create: vi.fn(), update, uploadImage };

    await publishFile(client as never, file, {
      update: true,
      expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
    });

    expect(update).toHaveBeenCalledTimes(2);
    const updateCalls = update.mock.calls as unknown as [string, Record<string, unknown>][];
    expect(updateCalls[0][1]).toMatchObject({
      dryRun: true,
      expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
    });
    for (const [, payload] of updateCalls)
      expect(payload).toMatchObject({
        protocol: "draft-v1",
        draftId: "draft1",
        expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
      });
    expect(uploadImage).toHaveBeenCalledOnce();
  });

  it("does not auto-fetch a timestamp to perform an update", async () => {
    const file = createPostDir(`---\nslug: existing\n---\n\nnew body\n`);
    const update = vi.fn();
    await expect(publishFile({ update } as never, file, { update: true })).rejects.toThrow(
      "expectedUpdatedAt",
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("surfaces a concurrent update conflict without retrying with a newer timestamp", async () => {
    const file = createPostDir(
      `---\nmode: update\nslug: existing\nexpectedUpdatedAt: "2026-12-30T10:20:30.000Z"\n---\n\n![local](./assets/image.png)\n`,
    );
    const update = vi.fn(async (...args: unknown[]) => {
      const payload = args[1] as Record<string, unknown>;
      if (payload.dryRun === true) return checked("existing");
      throw new Error("HTTP 409: expectedUpdatedAt conflict");
    });
    const uploadImage = vi.fn(async () => "https://blob.example/image.png");

    const discardUploads = vi.fn();
    await expect(
      publishFile({ update, uploadImage, discardUploads } as never, file),
    ).rejects.toThrow("HTTP 409");
    const batch = (update.mock.calls[1][1] as Record<string, string>).uploadBatch;
    expect(batch).toBeTruthy();
    expect(uploadImage).toHaveBeenCalledWith(expect.anything(), batch);
    expect(discardUploads).toHaveBeenCalledWith(batch);
    expect(update).toHaveBeenCalledTimes(2);
    const updateCalls = update.mock.calls as unknown as [string, Record<string, unknown>][];
    expect(updateCalls[0][1].expectedUpdatedAt).toBe("2026-12-30T10:20:30.000Z");
    expect(updateCalls[1][1].expectedUpdatedAt).toBe("2026-12-30T10:20:30.000Z");
    expect(uploadImage).toHaveBeenCalledOnce();
  });

  it("requires explicit allowLossy and preserves server conversion warnings", async () => {
    const file = createPostDir(
      `---\nmode: update\nslug: existing\nexpectedUpdatedAt: "2026-12-30T10:20:30.000Z"\n---\n\nUpdated body.\n`,
    );
    const blocked = new Error(
      "旧正文转换存在损失风险；确认后请显式传 allowLossy: true",
    ) as Error & {
      warnings: string[];
    };
    blocked.warnings = ["旧正文中的表格单元格格式无法完整还原"];
    const blockedUpdate = vi.fn(async () => {
      throw blocked;
    });
    await expect(publishFile({ update: blockedUpdate } as never, file)).rejects.toThrow(
      "allowLossy: true",
    );
    expect(blockedUpdate).toHaveBeenCalledOnce();
    expect(formatPublisherError(blocked)).toContain("旧正文中的表格单元格格式无法完整还原");

    const update = vi.fn(async (...args: unknown[]) => {
      const payload = args[1] as Record<string, unknown>;
      return payload.dryRun === true
        ? {
            ...checked("existing"),
            warnings: ["旧正文中的表格单元格格式无法完整还原"],
          }
        : saved("existing");
    });
    const result = await publishFile({ update } as never, file, { allowLossy: true });
    expect(update).toHaveBeenCalledTimes(2);
    const updateCalls = update.mock.calls as unknown as [string, Record<string, unknown>][];
    expect(updateCalls.every(([, payload]) => payload.allowLossy === true)).toBe(true);
    expect(result.warnings).toEqual(["旧正文中的表格单元格格式无法完整还原"]);
    expect(formatPublishResult("https://blog.example", result)).toContain(
      "旧正文中的表格单元格格式无法完整还原",
    );
  });

  it("passes CLI --allow-lossy only when explicitly present", async () => {
    const file = createPostDir(`---\nslug: existing\n---\n\nreplacement body\n`);
    const update = vi.fn(async (...args: unknown[]) => {
      const payload = args[1] as Record<string, unknown>;
      return payload.dryRun === true ? checked("existing") : saved("existing");
    });
    const write = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    const code = await runCli(
      ["update", file, "--expected-updated-at", "2026-12-30T10:20:30.000Z", "--allow-lossy"],
      {
        config: { baseUrl: "https://blog.example", token: "test" },
        client: { update } as never,
      },
    );
    expect(code).toBe(0);
    expect(update).toHaveBeenCalledTimes(2);
    const updateCalls = update.mock.calls as unknown as [string, Record<string, unknown>][];
    expect(updateCalls.every(([, payload]) => payload.allowLossy === true)).toBe(true);
    const output = write.mock.calls.map(([chunk]) => chunk).join("");
    expect(output).toContain(
      "已保存草稿，待审核：https://blog.example/dashboard/posts?draft=draft1",
    );
    expect(output).toContain("draftId: draft1");
    expect(output).toContain("expectedUpdatedAt: 2026-12-30T10:20:31.000Z");
    expect(output).not.toMatch(/已发布|已更新|\/blogs\//);
    write.mockRestore();
  });

  it("leaves an empty update body out of the payload for metadata-only updates", async () => {
    const file = createPostDir(
      `---\nslug: existing\nexpectedUpdatedAt: "2026-12-30T10:20:30.000Z"\ndescription: New description\n---\n`,
    );
    const update = vi.fn(async (...args: unknown[]) => {
      expect((args[1] as Record<string, unknown>).content).toBeUndefined();
      return checked("existing");
    });
    await publishFile({ update } as never, file, { update: true, dryRun: true });
    expect(update).toHaveBeenCalledOnce();
  });

  it("calls list and detail API routes with bearer auth and JSON envelope", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({ ok: true, data: { posts: [], total: 0, page: 1, limit: 20 } }),
          { status: 200 },
        ),
    );
    const client = createApiClient(
      { baseUrl: "https://blog.example", token: "secret" },
      fetchImpl as never,
    );
    await client.listPosts({ q: "two words", tag: "notes", page: 2, limit: 5 });
    await client.getPost("a slug");

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("q=two+words"),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: "Bearer secret" }),
      }),
    );
    expect(fetchImpl).toHaveBeenLastCalledWith(
      "https://blog.example/api/ai-posts/a%20slug",
      expect.any(Object),
    );
  });

  it("keeps warning details from an API conflict response", async () => {
    const fetchImpl = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ok: false,
            message: "旧正文转换存在损失风险；确认后请显式传 allowLossy: true",
            data: { warnings: ["旧正文中的表格单元格格式无法完整还原"] },
          }),
          { status: 409 },
        ),
    );
    const client = createApiClient(
      { baseUrl: "https://blog.example", token: "secret" },
      fetchImpl as never,
    );
    let caught: unknown;
    try {
      await client.update("existing", {
        expectedUpdatedAt: "2026-12-30T10:20:30.000Z",
        content: "replacement",
      });
    } catch (error) {
      caught = error;
    }
    expect(formatPublisherError(caught)).toContain("旧正文中的表格单元格格式无法完整还原");
  });

  it("saves a draft through a local HTTP API simulation after preflight and image upload", async () => {
    const file = createPostDir(
      `---\ntitle: Simulated post\nslug: simulated-post\ndescription: Local check\ntags: [notes]\n---\n\n![local](./assets/image.png)\n`,
    );
    const requests: Array<{ url: string; authorization?: string; body?: Record<string, unknown> }> =
      [];
    const server = createServer(async (request, response) => {
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(Buffer.from(chunk));
      const raw = Buffer.concat(chunks);
      const item: { url: string; authorization?: string; body?: Record<string, unknown> } = {
        url: request.url ?? "",
        authorization: request.headers.authorization,
      };
      if (request.headers["content-type"]?.includes("application/json"))
        item.body = JSON.parse(raw.toString("utf8"));
      requests.push(item);
      response.setHeader("Content-Type", "application/json");
      if (request.url === "/api/ai-upload") {
        response.end(JSON.stringify({ ok: true, url: "https://blob.local/image.png" }));
        return;
      }
      if (request.url === "/api/ai-posts" && request.method === "POST") {
        if (item.body?.dryRun)
          response.end(JSON.stringify({ ok: true, data: checked("simulated-post") }));
        else response.end(JSON.stringify({ ok: true, data: saved("simulated-post") }));
        return;
      }
      response.statusCode = 404;
      response.end(JSON.stringify({ ok: false, message: "not found" }));
    });
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string")
      throw new Error("Local test server did not bind a TCP port");
    try {
      const client = createApiClient({
        baseUrl: `http://127.0.0.1:${address.port}`,
        token: "local-test-token",
      });
      const result = await publishFile(client, file);
      expect(result).toMatchObject({
        mode: "create",
        dryRun: false,
        data: { slug: "simulated-post" },
      });
      expect(requests.map(request => request.url)).toEqual([
        "/api/ai-posts",
        "/api/ai-upload",
        "/api/ai-posts",
      ]);
      expect(requests.every(request => request.authorization === "Bearer local-test-token")).toBe(
        true,
      );
      expect(requests[0].body).toMatchObject({ dryRun: true, protocol: "draft-v1" });
      expect(requests[2].body).toMatchObject({
        dryRun: false,
        protocol: "draft-v1",
        mode: "draft-create",
      });
      expect(requests[2].body?.content).toContain("https://blob.local/image.png");
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close(error => (error ? reject(error) : resolve())),
      );
    }
  });
});

describe("Markdown export round trip", () => {
  it("preserves site-relative and remote images and an explicitly cleared cover", () => {
    const body = "![site](/images/cover.png)\n\n![remote](https://cdn.example/image.png)\n";
    const post = readPostFile(createPostDir(`---\ncover: ''\n---\n${body}`));
    expect(post.payload.cover).toBe("");
    expect(post.imagesByPath.size).toBe(0);
    expect(post.render(new Map())).toBe(body);
    expect(
      readPostFile(createPostDir("---\ncover: /images/cover.png\n---\nBody")).payload.cover,
    ).toBe("/images/cover.png");
  });
  it("keeps the alt and title of an uploaded photo", () => {
    const post = readPostFile(
      createPostDir('---\ntitle: title\n---\n![alt](./assets/image.png "title")'),
    );
    const image = [...post.imagesByPath.keys()][0];
    expect(post.render(new Map([[image, "https://blob.example/a.png"]]))).toContain(
      '![alt](https://blob.example/a.png "title")',
    );
  });
});

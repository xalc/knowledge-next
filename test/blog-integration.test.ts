// @vitest-environment node
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PrismaClient } from "@prisma/client";
import { BlobNotFoundError, del, head, put } from "@vercel/blob";

const auth = vi.hoisted(() => ({ userId: "" }));
const redirect = vi.hoisted(() => vi.fn());
vi.mock("@/lib/dal", () => ({ verifySession: async () => ({ isAuth: true, id: auth.userId }) }));
vi.mock("next/cache", () => ({ revalidateTag: vi.fn(), unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ permanentRedirect: redirect }));
vi.mock("@/lib/prisma", async () => {
  const { PrismaClient } = await import("@prisma/client");
  const url = process.env.BLOG_INTEGRATION_DATABASE_URL;
  if (
    !url ||
    !/^mongodb:\/\/127\.0\.0\.1:\d+\/knowledge_blog_test_[a-z0-9]+\?replicaSet=rs0&directConnection=true$/.test(
      url,
    )
  ) {
    throw new Error(
      "Integration tests require a fresh local knowledge_blog_test_ database on replica set rs0",
    );
  }
  return { prisma: new PrismaClient({ datasourceUrl: url }) };
});

const enabled = Boolean(process.env.BLOG_INTEGRATION_DATABASE_URL);
const blobEnabled = Boolean(
  process.env.BLOG_INTEGRATION_BLOB_TOKEN && process.env.BLOG_INTEGRATION_BLOB_HOST,
);
const email = "author@integration.invalid";
const apiToken = randomUUID();
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+XvXYAAAAASUVORK5CYII=",
  "base64",
);

let prisma: PrismaClient;
let api: typeof import("@/lib/blogs/ai-post");
let actions: typeof import("@/app/dashboard/actions");
let publicBlogs: typeof import("@/lib/blogs/blogs");
let uploads: typeof import("@/lib/blogs/uploads");
let uploadRoute: typeof import("@/app/api/ai-upload/route");
const ownBlobs = new Set<string>();
const ownBatches = new Set<string>();

function newBatch() {
  const batch = randomUUID();
  ownBatches.add(batch);
  return batch;
}

function request(body: Record<string, unknown>, method = "POST") {
  return new Request("http://localhost/api/ai-posts", {
    method,
    headers: { "content-type": "application/json", authorization: `Bearer ${apiToken}` },
    body: JSON.stringify({ protocol: "draft-v1", ...body }),
  });
}

async function createDraft(slug: string, extra: Record<string, unknown> = {}) {
  const result = await api.handleAiPostRequest(
    request({
      slug,
      title: "Integration fixture",
      description: "Synthetic post",
      tags: ["integration"],
      content: "Initial **Markdown**",
      ...extra,
    }),
  );
  return draftResponse(result);
}

async function draftResponse(result: Response) {
  expect(result.status).toBe(200);
  const { data } = await result.json();
  expect(data).toMatchObject({
    protocol: "draft-v1",
    status: "draft",
    id: expect.any(String),
    draftId: data.id,
    slug: expect.any(String),
    updatedAt: expect.any(String),
    reviewUrl: expect.stringContaining(data.id),
  });
  return data as { id: string; slug: string; updatedAt: string };
}

async function publish({ id, updatedAt }: { id: string; updatedAt: string }) {
  expect(await actions.publishDraft({ id, expectedUpdatedAt: updatedAt })).toMatchObject({
    ok: true,
  });
  expect(await prisma.postDraft.findUnique({ where: { id } })).toBeNull();
  const post = await prisma.post.findUniqueOrThrow({ where: { id } });
  return { id, slug: post.slug, updatedAt: post.updatedAt.toISOString() };
}

async function create(slug: string, extra: Record<string, unknown> = {}) {
  return publish(await createDraft(slug, extra));
}

function ownBlob(url: string) {
  const parsed = new URL(url);
  expect(parsed.hostname).toBe(process.env.BLOG_INTEGRATION_BLOB_HOST);
  expect(parsed.pathname).toMatch(/^\/tt_images\/ai\/[0-9a-f-]{36}\/[0-9a-f]{64}\.png$/);
  ownBlobs.add(url);
  return url;
}

async function upload(batch: string) {
  const result = await uploadRoute.POST(
    new Request("http://localhost/api/ai-upload", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiToken}`,
        "x-upload-batch": batch,
        "content-type": "image/png",
      },
      body: new Uint8Array(png),
    }),
  );
  expect(result.status).toBe(200);
  const { url } = await result.json();
  return ownBlob(url);
}

async function cancel(batch: string) {
  return uploadRoute.DELETE(
    new Request("http://localhost/api/ai-upload", {
      method: "DELETE",
      headers: { authorization: `Bearer ${apiToken}`, "x-upload-batch": batch },
    }),
  );
}

describe.skipIf(!enabled)("real MongoDB blog integration (isolated local replica set)", () => {
  beforeAll(async () => {
    ({ prisma } = await import("@/lib/prisma"));
    api = await import("@/lib/blogs/ai-post");
    actions = await import("@/app/dashboard/actions");
    publicBlogs = await import("@/lib/blogs/blogs");
    uploads = await import("@/lib/blogs/uploads");
    uploadRoute = await import("@/app/api/ai-upload/route");
    vi.stubEnv("AI_POST_TOKEN", apiToken);
    vi.stubEnv("AI_POST_USER_EMAIL", email);
    if (blobEnabled) {
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", process.env.BLOG_INTEGRATION_BLOB_TOKEN);
      vi.stubEnv("BLOG_BLOB_HOST", process.env.BLOG_INTEGRATION_BLOB_HOST);
    } else {
      vi.stubEnv("BLOB_READ_WRITE_TOKEN", undefined);
    }
    expect(await prisma.post.count()).toBe(0);
    expect(await prisma.postDraft.count()).toBe(0);
    expect(await prisma.postDraftRevision.count()).toBe(0);
    expect(await prisma.blogUpload.count()).toBe(0);
    const user = await prisma.user.create({
      data: { email, name: "Integration author", password: "synthetic-only" },
    });
    auth.userId = user.id;
  }, 20000);

  afterAll(async () => {
    try {
      if (blobEnabled && prisma) {
        // The database started empty, and only batches created by this suite are eligible for cleanup.
        for (const batch of ownBatches) {
          const record = await prisma.blogUpload.findUnique({ where: { id: batch } });
          if (record) for (const url of record.urls) ownBlob(url);
          if (record) await uploads.discardUploads(batch);
        }
        for (const url of ownBlobs) {
          try {
            await head(url);
            await del(url);
          } catch (error) {
            if (!(error instanceof BlobNotFoundError)) throw error;
          }
          await expect(head(url)).rejects.toBeInstanceOf(BlobNotFoundError);
        }
      }
    } finally {
      if (prisma) await prisma.$disconnect();
      vi.unstubAllEnvs();
    }
  }, 60000);

  it("applies the revision index and reads legacy documents with missing or null status", async () => {
    const indexes = await prisma.$runCommandRaw({ listIndexes: "PostRevision" });
    expect(indexes).toMatchObject({
      cursor: {
        firstBatch: expect.arrayContaining([
          expect.objectContaining({ key: { postId: 1, createdAt: 1 } }),
        ]),
      },
    });
    const now = new Date();
    for (const suffix of ["missing", "null"]) {
      const body = await prisma.postContent.create({
        data: {
          content: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Legacy" }] }],
          },
        },
      });
      await prisma.post.create({
        data: {
          slug: `legacy-${suffix}`,
          title: suffix,
          description: "Legacy",
          metadata: { author: "Integration", date: "2026-01-01", tags: ["legacy"] },
          stats: { views: 0, likes: 0 },
          userId: auth.userId,
          contentId: body.id,
          createdAt: now,
          updatedAt: now,
          ...(suffix === "null" ? { status: null } : {}),
        },
      });
    }
    const stored = await prisma.post.findMany({ where: { slug: { startsWith: "legacy-" } } });
    expect(stored).toHaveLength(2);
    const list = await publicBlogs.getPosts();
    expect(list.map(post => post.slug)).toEqual(
      expect.arrayContaining(["legacy-missing", "legacy-null"]),
    );
    expect(await publicBlogs.getPost("legacy-missing")).toMatchObject({ slug: "legacy-missing" });
  });

  it("rejects legacy API writes and validates dry runs without saving", async () => {
    const payload = {
      slug: "protocol-test",
      title: "New article",
      description: "Synthetic",
      tags: ["integration"],
      content: "Body",
      protocol: undefined,
    };
    for (const dryRun of [false, true]) {
      const result = await api.handleAiPostRequest(request({ ...payload, dryRun }));
      expect(result.status).toBeGreaterThanOrEqual(400);
    }
    expect(
      (await api.handleAiPostRequest(request({ ...payload, protocol: "draft-v1", dryRun: true })))
        .status,
    ).toBe(200);
    expect(await prisma.postDraft.count({ where: { slug: payload.slug } })).toBe(0);
    expect(await prisma.post.count({ where: { slug: payload.slug } })).toBe(0);
    for (const flag of [{ publish: true }, { status: "published" }, { approve: true }]) {
      expect(
        (await api.handleAiPostRequest(request({ ...payload, ...flag, protocol: "draft-v1" })))
          .status,
      ).toBe(400);
    }
    const live = await create(payload.slug);
    const update = { ...payload, mode: "update", expectedUpdatedAt: live.updatedAt };
    expect((await api.handleAiPostRequest(request(update))).status).toBeGreaterThanOrEqual(400);
    expect(
      (await api.handleAiPostPatchRequest(request(update, "PATCH"), live.slug)).status,
    ).toBeGreaterThanOrEqual(400);
    expect(await prisma.postDraft.findUnique({ where: { id: live.id } })).toBeNull();
    expect(await publicBlogs.getPost(live.slug)).toMatchObject({ title: "Integration fixture" });
  });

  it("keeps new drafts private, blocks stale approval and restores a draft version for review", async () => {
    const first = await createDraft("private-draft", {
      tags: ["draft-only"],
      title: "First version",
    });
    expect(await prisma.post.findUnique({ where: { id: first.id } })).toBeNull();
    expect(await publicBlogs.getPost(first.slug)).toBeNull();
    expect((await publicBlogs.getPosts()).map(post => post.slug)).not.toContain(first.slug);
    expect((await publicBlogs.getRecentPosts()).map(post => post.slug)).not.toContain(first.slug);
    expect((await publicBlogs.getAllTags()).map(tag => tag.tag)).not.toContain("draft-only");
    const second = await draftResponse(
      await api.handleAiPostPatchRequest(
        request(
          {
            expectedUpdatedAt: first.updatedAt,
            title: "Second version",
            content: "Second body",
          },
          "PATCH",
        ),
        first.slug,
      ),
    );
    expect(second.id).toBe(first.id);
    expect(
      await actions.publishDraft({ id: first.id, expectedUpdatedAt: first.updatedAt }),
    ).toMatchObject({ ok: false, conflict: true });
    expect(await publicBlogs.getPost(first.slug)).toBeNull();
    const { draft } = await actions.getDraft(first.id);
    expect(draft).toMatchObject({
      active: true,
      markdown: "Second body",
      updatedAt: second.updatedAt,
    });
    const previous = draft!.history.find(entry => entry.title === "First version");
    expect(previous).toBeDefined();
    const restore = await actions.restoreDraftRevision({
      id: first.id,
      expectedUpdatedAt: second.updatedAt,
      revisionId: previous!.id,
    });
    expect(restore.ok).toBe(true);
    expect(await publicBlogs.getPost(first.slug)).toBeNull();
    const restored = (await actions.getDraft(first.id)).draft!;
    expect(restored.markdown).toBe("Initial **Markdown**");
    await publish({ id: first.id, updatedAt: restored.updatedAt });
    expect(await publicBlogs.getPost(first.slug)).toMatchObject({ title: "First version" });
    expect(await prisma.postDraftRevision.count({ where: { draftId: first.id } })).toBeGreaterThan(
      0,
    );
  });

  it("atomically snapshots, renames, hides aliases and restores raw legacy content", async () => {
    const previous = await prisma.post.findUniqueOrThrow({
      where: { slug: "legacy-missing" },
      include: { postcontent: true },
    });
    const response = await api.handleAiPostPatchRequest(
      request(
        {
          expectedUpdatedAt: previous.updatedAt.toISOString(),
          newSlug: "legacy-renamed",
          title: "Changed title",
          content: "Changed Markdown",
        },
        "PATCH",
      ),
      previous.slug,
    );
    const draft = await draftResponse(response);
    expect(await publicBlogs.getPost(previous.slug)).toMatchObject({ title: previous.title });
    expect(await publicBlogs.getPost("legacy-renamed")).toBeNull();
    expect(await prisma.postSlug.findUnique({ where: { slug: "legacy-renamed" } })).toBeNull();
    await publish(draft);
    const updated = await prisma.post.findUniqueOrThrow({
      where: { slug: "legacy-renamed" },
      include: { postcontent: true },
    });
    expect(updated.postcontent.markdown).toBe("Changed Markdown");
    const snapshot = await prisma.postRevision.findFirstOrThrow({ where: { postId: previous.id } });
    expect(snapshot.content).toEqual(previous.postcontent.content);
    expect(snapshot.format).toBeNull();
    await publicBlogs.getPost(previous.slug);
    expect(redirect).toHaveBeenCalledWith("/blogs/legacy-renamed");

    const hidden = await actions.setManagedPostStatus({
      slug: updated.slug,
      expectedUpdatedAt: updated.updatedAt.toISOString(),
      status: "unpublished",
    });
    expect(hidden.ok).toBe(true);
    expect(await publicBlogs.getPost(previous.slug)).toBeNull();
    expect(await publicBlogs.getPost(updated.slug)).toBeNull();
    expect((await publicBlogs.getPosts()).some(post => post.slug === updated.slug)).toBe(false);

    const shown = await actions.setManagedPostStatus({
      slug: updated.slug,
      expectedUpdatedAt: hidden.updatedAt!,
      status: "published",
    });
    expect(shown.ok).toBe(true);
    const restored = await actions.restoreManagedPostRevision({
      slug: updated.slug,
      revisionId: snapshot.id,
      expectedUpdatedAt: shown.updatedAt!,
      expectedDraftUpdatedAt: null,
    });
    expect(restored.ok).toBe(true);
    expect(await publicBlogs.getPost(updated.slug)).toMatchObject({ title: updated.title });
    expect(await prisma.postRevision.count({ where: { postId: previous.id } })).toBe(1);
    await publish({ id: previous.id, updatedAt: restored.updatedAt! });
    const recovered = await prisma.post.findUniqueOrThrow({
      where: { id: previous.id },
      include: { postcontent: true },
    });
    expect(recovered.title).toBe(previous.title);
    expect(recovered.status).toBe("published");
    expect(recovered.slug).toBe("legacy-renamed");
    expect(recovered.postcontent.content).toEqual(previous.postcontent.content);
    expect(recovered.postcontent.markdown).toBeNull();
    expect(await prisma.postRevision.count({ where: { postId: previous.id } })).toBe(2);
    expect(await publicBlogs.getPost(recovered.slug)).toMatchObject({ slug: recovered.slug });
  });

  it("rolls back post, body, revision and alias on failed batch commit", async () => {
    const created = await create("rollback-test");
    const prior = await prisma.post.findUniqueOrThrow({
      where: { id: created.id },
      include: { postcontent: true },
    });
    const result = await api.processAiPostPayload(
      {
        expectedUpdatedAt: created.updatedAt,
        protocol: "draft-v1",
        title: "Should roll back",
        content: "Should roll back",
        newSlug: "never-committed",
        uploadBatch: newBatch(),
      },
      created.slug,
    );
    expect(result.status).not.toBe(200);
    const after = await prisma.post.findUniqueOrThrow({
      where: { id: created.id },
      include: { postcontent: true },
    });
    expect(after).toEqual(prior);
    expect(await prisma.postDraft.findUnique({ where: { id: created.id } })).toBeNull();
    expect(await prisma.postRevision.count({ where: { postId: created.id } })).toBe(0);
    expect(await prisma.postSlug.findUnique({ where: { slug: "never-committed" } })).toBeNull();
  });

  it("rejects one of two concurrent updates and records one prior revision", async () => {
    const created = await create("concurrent-test");
    const results = await Promise.all(
      ["one", "two"].map(title =>
        api.handleAiPostPatchRequest(
          request(
            {
              expectedUpdatedAt: created.updatedAt,
              title,
              content: title,
            },
            "PATCH",
          ),
          created.slug,
        ),
      ),
    );
    expect(results.map(response => response.status).sort()).toEqual([200, 409]);
    expect(await prisma.postRevision.count({ where: { postId: created.id } })).toBe(0);
    const draft = await draftResponse(results.find(result => result.ok)!);
    const submit = { id: draft.id, expectedUpdatedAt: draft.updatedAt };
    const published = await Promise.all([
      actions.publishDraft(submit),
      actions.publishDraft(submit),
    ]);
    expect(published.filter(result => result.ok)).toHaveLength(1);
    expect(await prisma.postRevision.count({ where: { postId: created.id } })).toBe(1);
    const post = await prisma.post.findUniqueOrThrow({
      where: { id: created.id },
      include: { postcontent: true },
    });
    expect(post.title).toBe(post.postcontent.markdown);
  });

  it("allows only one concurrent creation of a new slug", async () => {
    const payload = {
      slug: "concurrent-create",
      title: "Concurrent",
      description: "Synthetic",
      tags: ["integration"],
      content: "Body",
    };
    const results = await Promise.all([
      api.handleAiPostRequest(request(payload)),
      api.handleAiPostRequest(request(payload)),
    ]);
    expect(results.map(response => response.status).sort()).toEqual([200, 409]);
    const draft = await draftResponse(results.find(result => result.ok)!);
    expect(await prisma.postDraft.count({ where: { slug: payload.slug } })).toBe(1);
    expect(await prisma.post.count({ where: { slug: payload.slug } })).toBe(0);
    expect(await prisma.postSlug.count({ where: { slug: payload.slug } })).toBe(0);
    await publish(draft);
    expect(await prisma.post.count({ where: { slug: payload.slug } })).toBe(1);
    expect(await prisma.postSlug.count({ where: { slug: payload.slug } })).toBe(1);
  });

  it("checks dashboard author ownership and revision creation on metadata update", async () => {
    const created = await create("dashboard-test");
    const input = {
      slug: created.slug,
      expectedUpdatedAt: created.updatedAt,
      title: "Dashboard",
      description: "Changed",
      tags: ["dashboard"],
      cover: "/images/example.png",
    };
    const owner = auth.userId;
    const other = await prisma.user.create({
      data: { email: "other@integration.invalid", name: "Other", password: "synthetic-only" },
    });
    auth.userId = other.id;
    try {
      expect((await actions.updateManagedPost(input)).ok).toBe(false);
    } finally {
      auth.userId = owner;
    }
    const saved = await actions.updateManagedPost(input);
    expect(saved.ok).toBe(true);
    expect(await publicBlogs.getPost(created.slug)).toMatchObject({ title: "Integration fixture" });
    expect(await prisma.postRevision.count({ where: { postId: created.id } })).toBe(0);
    const review = { id: created.id, expectedUpdatedAt: saved.updatedAt! };
    auth.userId = other.id;
    try {
      expect((await actions.getDraft(created.id)).ok).toBe(false);
      expect((await actions.publishDraft(review)).ok).toBe(false);
      expect((await actions.discardDraft(review)).ok).toBe(false);
    } finally {
      auth.userId = owner;
    }
    expect((await actions.updateManagedPost(input)).conflict).toBe(true);
    await publish({ id: created.id, updatedAt: saved.updatedAt! });
    expect(await publicBlogs.getPost(created.slug)).toMatchObject({
      title: input.title,
      cover: input.cover,
    });
    expect(await prisma.postRevision.count({ where: { postId: created.id } })).toBe(1);
    expect((await actions.updateManagedPost(input)).conflict).toBe(true);
  });

  it("edits via the proposed slug and discards without changing public content or aliases", async () => {
    const live = await create("discard-live");
    const proposed = "discard-proposed";
    const edit = await draftResponse(
      await api.handleAiPostPatchRequest(
        request(
          {
            expectedUpdatedAt: live.updatedAt,
            newSlug: proposed,
            title: "Unapproved",
          },
          "PATCH",
        ),
        live.slug,
      ),
    );
    const latest = await draftResponse(
      await api.handleAiPostPatchRequest(
        request(
          {
            expectedUpdatedAt: edit.updatedAt,
            content: "Unapproved body",
          },
          "PATCH",
        ),
        proposed,
      ),
    );
    expect(latest.id).toBe(live.id);
    expect(
      (await actions.discardDraft({ id: live.id, expectedUpdatedAt: edit.updatedAt })).ok,
    ).toBe(false);
    expect(
      (await actions.discardDraft({ id: live.id, expectedUpdatedAt: latest.updatedAt })).ok,
    ).toBe(true);
    expect(
      (await actions.publishDraft({ id: live.id, expectedUpdatedAt: latest.updatedAt })).ok,
    ).toBe(false);
    expect(await publicBlogs.getPost(live.slug)).toMatchObject({
      title: "Integration fixture",
      postcontent: { markdown: "Initial **Markdown**" },
    });
    expect(await publicBlogs.getPost(proposed)).toBeNull();
    expect(await prisma.postRevision.count({ where: { postId: live.id } })).toBe(0);
  });

  it("protects current edits when a published revision is restored and blocks stale restores", async () => {
    const live = await create("editor-review");
    const { id, slug } = live;
    const input = {
      id,
      slug,
      title: "Published v2",
      markdown: "Changed by author",
      description: "Author edit",
      cover: "",
      tags: ["author"],
      expectedUpdatedAt: live.updatedAt,
    };
    const edit = await actions.saveDraft(input);
    expect(edit.ok).toBe(true);
    expect(await publicBlogs.getPost(slug)).toMatchObject({ title: "Integration fixture" });
    const second = await publish({ id, updatedAt: edit.updatedAt! });
    const revision = await prisma.postRevision.findFirstOrThrow({ where: { postId: id } });
    const pending = await actions.saveDraft({
      ...input,
      expectedUpdatedAt: second.updatedAt,
      title: "Keep this edit",
    });
    const restore = { slug, expectedUpdatedAt: second.updatedAt, revisionId: revision.id };
    expect(await actions.restoreManagedPostRevision(restore)).toMatchObject({
      ok: false,
      conflict: true,
    });
    expect(
      await actions.restoreManagedPostRevision({
        ...restore,
        expectedDraftUpdatedAt: pending.updatedAt,
      }),
    ).toMatchObject({ ok: true, draftId: id });
    const { draft } = await actions.getDraft(id);
    expect(draft?.title).toEqual("Integration fixture");
    const old = draft!.history.find(row => row.title === "Keep this edit")!;
    expect((await actions.getDraftRevision(id, old.id)).draft?.markdown).toEqual(input.markdown);
    expect(await publicBlogs.getPost(slug)).toMatchObject({ title: input.title });
    expect(
      (await actions.publishDraft({ id, expectedUpdatedAt: pending.updatedAt! })).conflict,
    ).toBe(true);
  });

  it("invalidates approval on visibility or baseline changes and rolls back the draft claim", async () => {
    const live = await create("visibility-review");
    const { id, slug } = live;
    const draft = await draftResponse(
      await api.handleAiPostPatchRequest(
        request({ title: "Proposed", expectedUpdatedAt: live.updatedAt }, "PATCH"),
        slug,
      ),
    );
    const hidden = await actions.setManagedPostStatus({
      slug,
      status: "unpublished",
      expectedUpdatedAt: live.updatedAt,
    });
    expect(hidden.ok).toBe(true);
    expect((await actions.publishDraft({ id, expectedUpdatedAt: draft.updatedAt })).conflict).toBe(
      true,
    );
    const current = (await actions.getDraft(id)).draft!;
    expect(current.liveStatus).toBe("unpublished");
    expect(current.outdated).toBe(false);
    await prisma.post.update({
      where: { id },
      data: { updatedAt: new Date(Date.parse(hidden.updatedAt!) + 100) },
    });
    expect(
      (await actions.publishDraft({ id, expectedUpdatedAt: current.updatedAt })).conflict,
    ).toBe(true);
    expect((await actions.getDraft(id)).draft).toMatchObject({
      active: true,
      outdated: true,
      title: "Proposed",
    });
    expect(await publicBlogs.getPost(slug)).toBeNull();
    expect(await prisma.postRevision.count({ where: { postId: id } })).toBe(0);
  });

  describe.skipIf(!blobEnabled)("actual Blob operations (only test-created paths)", () => {
    it("commits a batch and retains the published image after duplicate cancellation", async () => {
      const batch = newBatch();
      const url = await upload(batch);
      expect(await head(url)).toMatchObject({ url });
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toMatchObject({
        pending: 0,
        cleaning: false,
      });
      const missingBatch = await api.handleAiPostRequest(
        request({
          title: "Unclaimed",
          description: "Synthetic",
          tags: ["fixture"],
          slug: "blob-committed",
          content: `![fixture](${url})`,
        }),
      );
      expect(missingBatch.status).toBe(409);
      expect(await prisma.postDraft.findUnique({ where: { slug: "blob-committed" } })).toBeNull();
      const article = await createDraft("blob-committed", {
        content: `![fixture](${url})`,
        cover: url,
        uploadBatch: batch,
      });
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toBeNull();
      expect((await cancel(batch)).status).toBe(200);
      expect(await head(url)).toMatchObject({ url });
      expect(await prisma.post.findUnique({ where: { id: article.id } })).toBeNull();
      await publish(article);
      expect(await head(url)).toMatchObject({ url });
      expect(await prisma.post.findUnique({ where: { id: article.id } })).toMatchObject({
        cover: url,
      });
    }, 60000);

    it("deletes actual uploaded images after cancelling an unused batch", async () => {
      const batch = newBatch();
      const url = await upload(batch);
      expect(await head(url)).toMatchObject({ url });
      expect((await cancel(batch)).status).toBe(200);
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toBeNull();
      await expect(head(url)).rejects.toBeInstanceOf(BlobNotFoundError);
    }, 60000);

    it("tracks two simultaneous uploads to the same batch and cleans both", async () => {
      const batch = newBatch();
      const urls = await Promise.all([upload(batch), upload(batch)]);
      expect(new Set(urls).size).toBe(2);
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toMatchObject({
        pending: 0,
        urls: expect.arrayContaining(urls),
      });
      expect((await cancel(batch)).status).toBe(200);
      for (const url of urls) await expect(head(url)).rejects.toBeInstanceOf(BlobNotFoundError);
    }, 60000);

    it("reclaims a real uploaded image when the article request fails", async () => {
      const batch = newBatch();
      const url = await upload(batch);
      expect(await head(url)).toMatchObject({ url });
      await create("blob-duplicate");
      const result = await api.handleAiPostRequest(
        request({
          slug: "blob-duplicate",
          title: "Duplicate",
          description: "Synthetic",
          tags: ["integration"],
          content: `![fixture](${url})`,
          uploadBatch: batch,
        }),
      );
      expect(result.status).toBe(409);
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toBeNull();
      await expect(head(url)).rejects.toBeInstanceOf(BlobNotFoundError);
    }, 60000);

    it("sweeps a real expired upload batch without waiting 24 hours", async () => {
      const batch = newBatch();
      const url = await upload(batch);
      await prisma.blogUpload.update({
        where: { id: batch },
        data: { updatedAt: new Date(Date.now() - 25 * 60 * 60 * 1000) },
      });
      await uploads.sweepUploads();
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toBeNull();
      await expect(head(url)).rejects.toBeInstanceOf(BlobNotFoundError);
    }, 60000);

    it("defers cancellation during a real pending put, then reclaims the object", async () => {
      const batch = newBatch();
      const { createHash } = await import("node:crypto");
      const pathname = `tt_images/ai/${randomUUID()}/${createHash("sha256").update(png).digest("hex")}.png`;
      const expected = ownBlob(`https://${process.env.BLOG_INTEGRATION_BLOB_HOST}/${pathname}`);
      await uploads.beginUpload(batch, expected);
      expect((await cancel(batch)).status).toBe(200);
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toMatchObject({
        pending: 1,
        cleaning: true,
      });
      const result = await put(pathname, png, {
        access: "public",
        addRandomSuffix: false,
        contentType: "image/png",
      });
      const actual = ownBlob(result.url);
      expect(await head(actual)).toMatchObject({ url: actual });
      expect(await uploads.finishUpload(batch, expected, actual)).toBe(false);
      expect(await prisma.blogUpload.findUnique({ where: { id: batch } })).toBeNull();
      await expect(head(actual)).rejects.toBeInstanceOf(BlobNotFoundError);
    }, 60000);
  });
});

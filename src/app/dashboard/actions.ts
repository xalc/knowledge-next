"use server";

import { revalidateTag } from "next/cache";
import type { PostStatus } from "@prisma/client";
import { PendingImageError } from "@/lib/blogs/uploads";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { contentAsMarkdown } from "@/lib/blogs/content-markdown";
import { isSupportedCoverUrl } from "@/lib/blogs/cover";
import { publicationStatus } from "@/lib/blogs/publication";
import {
  finishDraft,
  fromPost,
  nextVersion,
  snapshot,
  storeDraft,
  type Snapshot,
} from "@/lib/blogs/drafts";
import { isValidSlug, validateMarkdown, AI_POST_MAX_BODY_BYTES } from "@/lib/blogs/validation";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

type Provenance = {
  source?: string;
  agent?: string;
  model?: string;
};

type ManagedPostRecord = {
  id: string;
  userId: string;
  slug: string;
  title: string;
  description: string;
  cover: string | null;
  createdAt: Date;
  updatedAt: Date;
  status?: PostStatus | null;
  metadata: { tags?: string[]; date?: string; author?: string };
  provenance?: Provenance | null;
  postcontent?: {
    format?: "markdown" | "tiptap" | null;
    markdown?: string | null;
    content?: unknown;
  } | null;
};

export type ManagedPostSummary = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover: string;
  tags: string[];
  source: string;
  date: string;
  createdAt: string;
  updatedAt: string;
  status: PostStatus;
};

export type ManagedPostDetail = ManagedPostSummary & {
  markdown: string;
  warnings: string[];
  provenance: Provenance;
};

export type ManagedPostListResult = {
  ok: boolean;
  message?: string;
  posts?: ManagedPostSummary[];
  total?: number;
  page?: number;
  limit?: number;
  sources?: string[];
};

export type ManagedPostRevision = {
  id: string;
  title: string;
  description: string;
  previousUpdatedAt: string;
  createdAt: string;
};

export type ManagedRevisionDetail = ManagedPostRevision & { markdown: string; warnings: string[] };

type ManagedMutationResult = {
  ok: boolean;
  draftId?: string;
  conflict?: boolean;
  message?: string;
  updatedAt?: string;
};

function readVersion(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value ? date : null;
}

function conflictResult(): ManagedMutationResult {
  return { ok: false, conflict: true, message: "文章在你编辑期间已被更新，请重新载入后再保存。" };
}

function transactionConflict(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error.code === "P2034" || error.code === "P2002")
  );
}

function revisionSummary(revision: {
  id: string;
  title: string;
  description: string;
  previousUpdatedAt: Date;
  createdAt: Date;
}): ManagedPostRevision {
  return {
    id: revision.id,
    title: revision.title,
    description: revision.description,
    previousUpdatedAt: revision.previousUpdatedAt.toISOString(),
    createdAt: revision.createdAt.toISOString(),
  };
}

function isAuthor(user: { id?: string; isAuth?: boolean } | null | undefined): user is {
  id: string;
  isAuth: true;
} {
  return Boolean(user?.isAuth && user.id);
}

function getProvenance(post: ManagedPostRecord): Provenance {
  const value = post.provenance;
  if (!value || typeof value !== "object") return {};
  return {
    source: typeof value.source === "string" ? value.source : undefined,
    agent: typeof value.agent === "string" ? value.agent : undefined,
    model: typeof value.model === "string" ? value.model : undefined,
  };
}

function toSummary(post: ManagedPostRecord): ManagedPostSummary {
  const provenance = getProvenance(post);
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    description: post.description,
    cover: post.cover ?? "",
    tags: Array.isArray(post.metadata?.tags) ? post.metadata.tags : [],
    source: provenance.source?.trim() || "未标记来源",
    date: post.metadata?.date || post.createdAt.toISOString().slice(0, 10),
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    status: publicationStatus(post.status),
  };
}

function matchesDate(value: Date, from?: string, to?: string): boolean {
  const timestamp = value.getTime();
  if (from) {
    const start = new Date(`${from}T00:00:00.000Z`).getTime();
    if (!Number.isFinite(start) || timestamp < start) return false;
  }
  if (to) {
    const end = new Date(`${to}T23:59:59.999Z`).getTime();
    if (!Number.isFinite(end) || timestamp > end) return false;
  }
  return true;
}

export async function listManagedPosts(
  input: {
    query?: string;
    source?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  } = {},
): Promise<ManagedPostListResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };

  const page = Number.isInteger(input.page) && (input.page ?? 0) > 0 ? (input.page as number) : 1;
  const limit =
    Number.isInteger(input.limit) && (input.limit ?? 0) > 0
      ? Math.min(input.limit as number, MAX_LIMIT)
      : DEFAULT_LIMIT;
  const query = input.query?.trim().toLocaleLowerCase() ?? "";
  const source = input.source?.trim() ?? "";

  try {
    const records = (await prisma.post.findMany({
      where: { userId: user.id },
      orderBy: { updatedAt: "desc" },
    })) as unknown as ManagedPostRecord[];

    const sources = Array.from(
      new Set(
        records
          .map(post => getProvenance(post).source?.trim())
          .filter((value): value is string => Boolean(value)),
      ),
    ).sort((a, b) => a.localeCompare(b));

    const filtered = records.filter(post => {
      const matchesQuery =
        !query ||
        [post.title, post.slug, post.description].some(value =>
          value.toLocaleLowerCase().includes(query),
        );
      const currentSource = getProvenance(post).source?.trim() || "未标记来源";
      return (
        matchesQuery &&
        (!source || currentSource === source) &&
        matchesDate(post.updatedAt, input.from, input.to)
      );
    });

    const start = (page - 1) * limit;
    return {
      ok: true,
      posts: filtered.slice(start, start + limit).map(toSummary),
      total: filtered.length,
      page,
      limit,
      sources,
    };
  } catch (error) {
    console.error("读取文章管理列表失败:", error);
    return { ok: false, message: "文章列表读取失败，请稍后重试。" };
  }
}

export async function getManagedPost(slug: string): Promise<{
  ok: boolean;
  message?: string;
  post?: ManagedPostDetail;
}> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };

  try {
    const post = (await prisma.post.findFirst({
      where: { slug, userId: user.id },
      include: { postcontent: true },
    })) as unknown as ManagedPostRecord | null;
    if (!post) return { ok: false, message: "文章不存在或无权查看。" };

    const { markdown, warnings } = contentAsMarkdown(post.postcontent);

    const provenance = getProvenance(post);
    return {
      ok: true,
      post: {
        ...toSummary(post),
        markdown,
        warnings,
        provenance,
      },
    };
  } catch (error) {
    console.error("读取文章详情失败:", error);
    return { ok: false, message: "文章详情读取失败，请稍后重试。" };
  }
}

export async function updateManagedPost(input: {
  slug: string;
  expectedUpdatedAt: string;
  title: string;
  description: string;
  tags: string[];
  cover: string;
}): Promise<ManagedMutationResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };

  const expectedUpdatedAt = readVersion(input.expectedUpdatedAt);
  if (typeof input.slug !== "string" || !input.slug.trim() || !expectedUpdatedAt) {
    return { ok: false, message: "文章版本信息无效，请刷新后重试。" };
  }
  if (typeof input.title !== "string" || !input.title.trim() || input.title.length > 200)
    return { ok: false, message: "标题不能为空且不能超过 200 个字符。" };
  if (
    typeof input.description !== "string" ||
    !input.description.trim() ||
    input.description.length > 2000
  )
    return { ok: false, message: "摘要不能为空且不能超过 2000 个字符。" };
  if (!Array.isArray(input.tags) || !input.tags.every(tag => typeof tag === "string")) {
    return { ok: false, message: "标签格式无效。" };
  }
  if (typeof input.cover !== "string") return { ok: false, message: "封面链接格式无效。" };

  try {
    const post = await prisma.post.findFirst({
      where: { slug: input.slug, userId: user.id },
      include: { postcontent: true },
    });
    if (!post) return { ok: false, message: "文章不存在或无权修改。" };

    const cover = input.cover.trim();
    if (cover !== (post.cover ?? "") && !isSupportedCoverUrl(cover)) {
      return {
        ok: false,
        message: "封面必须使用本站支持的 HTTPS 图片地址或站内图片路径。",
      };
    }

    const tags = Array.from(new Set(input.tags.map(tag => tag.trim()).filter(Boolean)));
    if (tags.length > 30 || tags.some(tag => tag.length > 80))
      return { ok: false, message: "最多 30 个标签，每个标签不能超过 80 个字符。" };
    const prior = await prisma.postDraft.findUnique({ where: { id: post.id, userId: user.id } });
    if (prior || post.updatedAt.getTime() !== expectedUpdatedAt.getTime()) return conflictResult();
    return saved(
      await storeDraft(
        user.id,
        {
          ...fromPost(post),
          title: input.title.trim(),
          description: input.description.trim(),
          cover,
          metadata: { ...post.metadata, tags },
        },
        null,
        post,
      ),
    );
  } catch (error) {
    if (transactionConflict(error)) return conflictResult();
    console.error("更新文章信息失败:", error);
    return { ok: false, message: "文章保存失败，请稍后重试。" };
  }
}

export async function setManagedPostStatus(input: {
  slug: string;
  expectedUpdatedAt: string;
  status: PostStatus;
}): Promise<ManagedMutationResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };
  const expectedUpdatedAt = readVersion(input.expectedUpdatedAt);
  if (
    typeof input.slug !== "string" ||
    !input.slug.trim() ||
    !expectedUpdatedAt ||
    !["published", "unpublished"].includes(input.status)
  ) {
    return { ok: false, message: "文章状态或版本信息无效。" };
  }

  try {
    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const result = await prisma.$transaction(async tx => {
      const post = await tx.post.findFirst({
        where: { slug: input.slug, userId: user.id, updatedAt: expectedUpdatedAt },
        select: { id: true },
      });
      if (!post) return false;
      const changed = await tx.post.updateMany({
        where: { id: post.id, userId: user.id, updatedAt: expectedUpdatedAt },
        data: { status: input.status, updatedAt },
      });
      if (changed.count !== 1) return false;
      // Visibility alone doesn't change the body. Invalidate any open approval.
      const draft = await tx.postDraft.findUnique({ where: { id: post.id, userId: user.id } });
      if (draft?.baseUpdatedAt?.getTime() === expectedUpdatedAt.getTime()) {
        await tx.postDraft.updateMany({
          where: { id: post.id, userId: user.id, updatedAt: draft.updatedAt },
          data: { baseUpdatedAt: updatedAt, updatedAt: nextVersion(draft.updatedAt) },
        });
      }
      return true;
    });
    if (!result) return conflictResult();
    revalidateTag("posts", { expire: 0 });
    return { ok: true, updatedAt: updatedAt.toISOString() };
  } catch (error) {
    if (transactionConflict(error)) return conflictResult();
    console.error("更新文章发布状态失败:", error);
    return { ok: false, message: "更新发布状态失败，请稍后重试。" };
  }
}

export async function listManagedPostRevisions(
  slug: string,
): Promise<{ ok: boolean; revisions?: ManagedPostRevision[]; message?: string }> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };
  try {
    const post = await prisma.post.findFirst({
      where: { slug, userId: user.id },
      select: { id: true },
    });
    if (!post) return { ok: false, message: "文章不存在或无权查看。" };
    const revisions = await prisma.postRevision.findMany({
      where: { postId: post.id },
      select: {
        id: true,
        title: true,
        description: true,
        previousUpdatedAt: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return { ok: true, revisions: revisions.map(revisionSummary) };
  } catch (error) {
    console.error("读取文章历史版本失败:", error);
    return { ok: false, message: "历史版本读取失败，请稍后重试。" };
  }
}

export async function getManagedPostRevision(
  slug: string,
  revisionId: string,
): Promise<{ ok: boolean; revision?: ManagedRevisionDetail; message?: string }> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };
  if (typeof revisionId !== "string" || !/^[a-f\d]{24}$/i.test(revisionId))
    return { ok: false, message: "版本信息无效。" };
  try {
    const post = await prisma.post.findFirst({
      where: { slug, userId: user.id },
      select: { id: true },
    });
    if (!post) return { ok: false, message: "文章不存在或无权查看。" };
    const revision = await prisma.postRevision.findFirst({
      where: { id: revisionId, postId: post.id },
    });
    if (!revision) return { ok: false, message: "版本不存在。" };
    const { markdown, warnings } = contentAsMarkdown(revision);
    return { ok: true, revision: { ...revisionSummary(revision), markdown, warnings } };
  } catch (error) {
    console.error("读取文章历史版本失败:", error);
    return { ok: false, message: "历史版本读取失败，请稍后重试。" };
  }
}

export async function restoreManagedPostRevision(input: {
  slug: string;
  revisionId: string;
  expectedDraftUpdatedAt?: string | null;
  expectedUpdatedAt: string;
}): Promise<ManagedMutationResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };
  const expectedUpdatedAt = readVersion(input.expectedUpdatedAt);
  if (
    !expectedUpdatedAt ||
    typeof input.slug !== "string" ||
    !input.slug.trim() ||
    typeof input.revisionId !== "string" ||
    !/^[a-f\d]{24}$/i.test(input.revisionId)
  ) {
    return { ok: false, message: "文章版本信息无效，请刷新后重试。" };
  }
  try {
    const post = await prisma.post.findFirst({
      where: { slug: input.slug, userId: user.id },
      include: { postcontent: true },
    });
    if (!post) return { ok: false, message: "文章不存在或无权修改。" };
    const revision = await prisma.postRevision.findFirst({
      where: { id: input.revisionId, postId: post.id },
    });
    if (!revision) return { ok: false, message: "版本不存在。" };
    const prior = await prisma.postDraft.findUnique({ where: { id: post.id, userId: user.id } });
    if (
      post.updatedAt.getTime() !== expectedUpdatedAt.getTime() ||
      (prior?.updatedAt.toISOString() ?? null) !== (input.expectedDraftUpdatedAt ?? null)
    )
      return conflictResult();
    return saved(
      await storeDraft(user.id, snapshot({ ...revision, slug: post.slug }), prior, post),
    );
  } catch (error) {
    if (transactionConflict(error)) return conflictResult();
    console.error("恢复文章历史版本失败:", error);
    return { ok: false, message: "恢复版本失败，请稍后重试。" };
  }
}

export type DraftDetail = Omit<ManagedPostDetail, "status"> & {
  status: "draft";
  draftId: string;
  active: boolean;
  legacyContent?: unknown;
  liveStatus?: PostStatus;
  outdated: boolean;
  history: { id: string; title: string; createdAt: string }[];
};
type DraftResult = { ok: boolean; message?: string; draft?: DraftDetail };
type Version = { id: string; expectedUpdatedAt: string };
const denied = { ok: false, message: "请先登录作者账号。" };
const missing = { ok: false, message: "文章或草稿不存在，或无权查看。" };
const validId = (v: unknown): v is string => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
function saved({ id, updatedAt }: { id: string; updatedAt: Date }): ManagedMutationResult {
  return { ok: true, draftId: id, updatedAt: updatedAt.toISOString() };
}

export async function listDrafts(): Promise<{
  ok: boolean;
  message?: string;
  drafts?: { id: string; title: string; slug: string; updatedAt: string }[];
}> {
  const user = await verifySession();
  if (!isAuthor(user)) return denied;
  const rows = await prisma.postDraft.findMany({
    where: { userId: user.id },
    select: { id: true, title: true, slug: true, updatedAt: true },
    orderBy: { updatedAt: "desc" },
  });
  return { ok: true, drafts: rows.map(d => ({ ...d, updatedAt: d.updatedAt.toISOString() })) };
}

async function current(userId: string, id: string) {
  const where = { id, userId };
  const draft = await prisma.postDraft.findUnique({ where });
  const post = await prisma.post.findFirst({ where, include: { postcontent: true } });
  return { draft, post };
}

async function detail(id: string, revisionId?: string): Promise<DraftResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return denied;
  if (!validId(id)) return missing;
  const { draft, post } = await current(user.id, id);
  const record = draft ?? post;
  if (!record) return missing;
  const where = { draftId: id, userId: user.id };
  const values = revisionId
    ? await prisma.postDraftRevision.findFirst({ where: { ...where, id: revisionId } })
    : (draft ?? fromPost(post!));
  if (!values) return missing;
  const rows = await prisma.postDraftRevision.findMany({
    where,
    select: { id: true, title: true, createdAt: true },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  const view = { ...record, ...snapshot(values) };
  const { markdown, warnings, format } = contentAsMarkdown(values);
  return {
    ok: true,
    draft: {
      ...toSummary(view),
      status: "draft",
      active: !!draft,
      ...(format === "tiptap" ? { legacyContent: values.content } : {}),
      liveStatus: post ? publicationStatus(post.status) : undefined,
      outdated: !!draft && draft.baseUpdatedAt?.getTime() !== post?.updatedAt.getTime(),
      draftId: id,
      markdown,
      warnings,
      provenance: getProvenance(view),
      history: rows.map(r => ({ ...r, createdAt: r.createdAt.toISOString() })),
    },
  };
}
export async function getDraft(id: string) {
  return detail(id);
}
export async function getDraftRevision(id: string, revisionId: string): Promise<DraftResult> {
  return validId(revisionId) ? detail(id, revisionId) : missing;
}

async function change(
  input: Version,
  operation: (userId: string, expected: Date) => Promise<ManagedMutationResult>,
): Promise<ManagedMutationResult> {
  const user = await verifySession();
  if (!isAuthor(user)) return denied;
  const expected = readVersion(input?.expectedUpdatedAt);
  if (!expected || !validId(input.id)) return missing;
  try {
    return await operation(user.id, expected);
  } catch (error) {
    if (transactionConflict(error)) return conflictResult();
    if (error instanceof PendingImageError) return { ok: false, message: error.message };
    console.error("草稿操作失败", error instanceof Error ? error.name : "unknown");
    return { ok: false, message: "草稿操作失败，请重新读取后再试。" };
  }
}

type Edit = Version & {
  title: string;
  slug: string;
  description: string;
  tags: string[];
  cover: string;
  markdown: string;
  allowLossy?: boolean;
};
export async function saveDraft(input: Edit) {
  return change(input, async (userId, expected) => {
    const { draft, post } = await current(userId, input.id);
    const record = draft ?? post;
    if (!record || record.updatedAt.getTime() !== expected.getTime()) return conflictResult();
    const values = draft ? snapshot(draft) : fromPost(post!);
    const { title, slug, description, cover, markdown } = input;
    if (
      typeof title !== "string" ||
      !title.trim() ||
      title.length > 200 ||
      typeof description !== "string" ||
      !description.trim() ||
      description.length > 2000 ||
      typeof slug !== "string" ||
      (!isValidSlug(slug) && slug !== record.slug) ||
      typeof cover !== "string" ||
      (cover !== (record.cover ?? "") && !isSupportedCoverUrl(cover)) ||
      !Array.isArray(input.tags) ||
      !input.tags.every(t => typeof t === "string" && t.length <= 80)
    )
      return { ok: false, message: "请检查标题、摘要、网址、标签和封面。" };
    const tags = Array.from(new Set(input.tags.map(t => t.trim()).filter(Boolean)));
    if (tags.length > 30) return { ok: false, message: "最多 30 个标签。" };
    if (
      slug !== record.slug &&
      slug !== post?.slug &&
      ((await prisma.post.findUnique({ where: { slug } })) ||
        (await prisma.postSlug.findUnique({ where: { slug } })) ||
        (await prisma.postDraft.findUnique({ where: { slug } })))
    )
      return { ok: false, message: "网址已被占用，请修改后再保存。" };
    const original = contentAsMarkdown(values);
    if (markdown !== original.markdown) {
      if (
        typeof markdown !== "string" ||
        Buffer.byteLength(markdown) > AI_POST_MAX_BODY_BYTES ||
        !markdown.trim()
      )
        return { ok: false, message: "请填写不超过 1 MB 的正文。" };
      const invalid = validateMarkdown(markdown);
      if (invalid) return { ok: false, message: invalid };
      if (original.warnings.length && input.allowLossy !== true)
        return { ok: false, message: "请先确认旧文转换风险。" };
      values.markdown = markdown;
      values.format = "markdown";
      values.content = null;
    }
    const next: Snapshot = {
      ...values,
      title: title.trim(),
      slug,
      description: description.trim(),
      cover,
      metadata: { ...values.metadata, tags },
    };
    return saved(await storeDraft(userId, next, draft, post));
  });
}

export async function restoreDraftRevision(input: Version & { revisionId: string }) {
  return change(input, async (userId, expected) => {
    if (!validId(input.revisionId)) return missing;
    const { draft, post } = await current(userId, input.id);
    if ((draft ?? post)?.updatedAt.getTime() !== expected.getTime()) return conflictResult();
    const revision = await prisma.postDraftRevision.findFirst({
      where: { userId, draftId: input.id, id: input.revisionId },
    });
    if (!revision) return missing;
    const restored = snapshot(revision);
    // A historic path may now be a permanent redirect or belong to someone else.
    if (
      post &&
      restored.slug !== post.slug &&
      ((await prisma.postSlug.findUnique({ where: { slug: restored.slug } })) ||
        (await prisma.post.findUnique({ where: { slug: restored.slug } })))
    )
      restored.slug = post.slug;
    return saved(await storeDraft(userId, restored, draft, post));
  });
}
export async function discardDraft(input: Version) {
  return change(input, async (userId, expected) => {
    await finishDraft(userId, input.id, expected, false);
    return { ok: true };
  });
}
export async function publishDraft(input: Version) {
  return change(input, async (userId, expected) => {
    const updatedAt = await finishDraft(userId, input.id, expected, true);
    revalidateTag("posts", { expire: 0 });
    return { ok: true, updatedAt: updatedAt?.toISOString() };
  });
}

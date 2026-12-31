"use server";

import { revalidateTag } from "next/cache";
import type { PostStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { contentAsMarkdown } from "@/lib/blogs/content-markdown";
import { isSupportedCoverUrl } from "@/lib/blogs/cover";
import { publicationStatus } from "@/lib/blogs/publication";
import { revisionContentData, revisionPostData, savePostRevision } from "@/lib/blogs/revisions";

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
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2034";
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

    const metadata = post.metadata as unknown as Record<string, unknown>;
    const tags = Array.from(new Set(input.tags.map(tag => tag.trim()).filter(Boolean)));
    if (tags.length > 30 || tags.some(tag => tag.length > 80))
      return { ok: false, message: "最多 30 个标签，每个标签不能超过 80 个字符。" };
    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const result = await prisma.$transaction(async tx => {
      const changed = await tx.post.updateMany({
        where: { id: post.id, userId: user.id, updatedAt: expectedUpdatedAt },
        data: {
          title: input.title.trim(),
          description: input.description.trim(),
          cover,
          metadata: { ...metadata, tags } as never,
          updatedAt,
        },
      });
      if (changed.count === 1) await savePostRevision(tx, post);
      return changed;
    });

    if (result.count !== 1) return conflictResult();

    revalidateTag("posts", { expire: 0 });
    return { ok: true, updatedAt: updatedAt.toISOString() };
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
    const result = await prisma.post.updateMany({
      where: { slug: input.slug, userId: user.id, updatedAt: expectedUpdatedAt },
      data: { status: input.status, updatedAt },
    });
    if (result.count !== 1) return conflictResult();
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
    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const restored = await prisma.$transaction(async tx => {
      const result = await tx.post.updateMany({
        where: { id: post.id, userId: user.id, updatedAt: expectedUpdatedAt },
        data: { ...revisionPostData(revision), updatedAt },
      });
      if (result.count !== 1) return false;
      await savePostRevision(tx, post);
      await tx.postContent.update({
        where: { id: post.contentId },
        data: revisionContentData(revision),
      });
      return true;
    });
    if (!restored) return conflictResult();
    revalidateTag("posts", { expire: 0 });
    return { ok: true, updatedAt: updatedAt.toISOString() };
  } catch (error) {
    if (transactionConflict(error)) return conflictResult();
    console.error("恢复文章历史版本失败:", error);
    return { ok: false, message: "恢复版本失败，请稍后重试。" };
  }
}

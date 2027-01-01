import { NextResponse } from "next/server";

import { Prisma, type Post } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  aiPostRateLimitRetryAfter,
  hasValidAiPostToken,
  isAiPostConfigured,
} from "@/lib/ai-post-auth";
import { contentAsMarkdown } from "./content-markdown";
import { isSupportedCoverUrl } from "./cover";
import { publicationStatus } from "./publication";
import { storeDraft, fromPost, snapshot } from "./drafts";
import { validBatch, discardUploads, PendingImageError } from "./uploads";

import { isValidSlug, validateMarkdown, AI_POST_MAX_BODY_BYTES } from "./validation";
export { AI_POST_MAX_BODY_BYTES };
const UPDATABLE_FIELDS = [
  "title",
  "description",
  "tags",
  "cover",
  "content",
  "newSlug",
  "source",
  "agent",
  "model",
] as const;

type JsonObject = Record<string, unknown>;
type Owner = { id: string; name: string };
type PostListRow = Pick<
  Post,
  | "id"
  | "title"
  | "slug"
  | "description"
  | "cover"
  | "metadata"
  | "stats"
  | "createdAt"
  | "updatedAt"
  | "status"
>;

function fail(status: number, message: string, data?: Record<string, unknown>): NextResponse {
  return NextResponse.json(
    { ok: false, code: status, message, ...(data ? { data } : {}) },
    { status },
  );
}

function success(data: Record<string, unknown>, message: string): NextResponse {
  return NextResponse.json(
    { ok: true, code: 200, message, data: { protocol: "draft-v1", ...data } },
    { status: 200, headers: { "Cache-Control": "private, no-store" } },
  );
}

function limitedResponse(
  request: Request,
  scope: "read" | "write" | "upload",
): NextResponse | null {
  const retryAfter = aiPostRateLimitRetryAfter(request, scope);
  if (retryAfter === null) return null;
  return NextResponse.json(
    { ok: false, code: 429, message: "请求过于频繁，请稍后重试" },
    { status: 429, headers: { "Retry-After": String(retryAfter) } },
  );
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeTagsInput(value: unknown): string[] | null {
  let raw: unknown[];

  if (typeof value === "string") {
    raw = value.split(",");
  } else if (Array.isArray(value)) {
    if (!value.every(item => typeof item === "string")) return null;
    raw = value;
  } else {
    return null;
  }

  const seen = new Set<string>();
  const tags: string[] = [];
  for (const item of raw) {
    const tag = (item as string).trim();
    if (!tag || seen.has(tag)) continue;
    if (tag.length > 80 || tags.length >= 30) return null;
    seen.add(tag);
    tags.push(tag);
  }
  return tags;
}

function validText(value: unknown, field: string, max: number): string | NextResponse {
  if (typeof value !== "string" || !value.trim()) return fail(400, `${field} 不能为空`);
  if (value.length > max) return fail(400, `${field} 长度不能超过 ${max} 个字符`);
  return value;
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function isTransactionConflictError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2034"
  );
}

function safeLog(label: string, error: unknown) {
  console.error(label, error instanceof Error ? error.name : "unknown error");
}

function validateCover(value: unknown, allowDryRunPlaceholder = false): string | NextResponse {
  if (typeof value !== "string") return fail(400, "cover 必须是字符串");
  if (!isSupportedCoverUrl(value, allowDryRunPlaceholder))
    return fail(400, "请使用本站支持的 HTTPS 图片地址、站内图片路径，或通过 MCP 上传本地封面");
  return value;
}

function readProvenance(
  payload: JsonObject,
  existing?: Post["provenance"],
): Prisma.PostProvenanceCreateInput | undefined | NextResponse {
  const supplied = ["source", "agent", "model"].some(key => payload[key] !== undefined);
  if (!supplied && !existing) return undefined;

  const result: Prisma.PostProvenanceCreateInput = {
    source: existing?.source ?? "ai-post",
    ...(existing?.agent ? { agent: existing.agent } : {}),
    ...(existing?.model ? { model: existing.model } : {}),
  };
  for (const key of ["source", "agent", "model"] as const) {
    if (payload[key] === undefined) continue;
    if (typeof payload[key] !== "string") return fail(400, `${key} 必须是字符串`);
    const value = (payload[key] as string).trim();
    if (!value || value.length > 120 || /\p{Cc}/u.test(value)) {
      return fail(400, `${key} 格式不合法`);
    }
    result[key] = value;
  }
  return result;
}

function postTags(post: Pick<Post, "metadata">): string[] {
  const tags = post.metadata?.tags;
  return Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === "string") : [];
}

function publicPostListItem(post: PostListRow) {
  const metadata = post.metadata;
  return {
    id: post.id,
    title: post.title,
    slug: post.slug,
    status: publicationStatus(post.status),
    description: post.description,
    cover: post.cover,
    metadata: {
      date: metadata.date,
      ...(metadata.author ? { author: metadata.author } : {}),
      ...(metadata.excerpt ? { excerpt: metadata.excerpt } : {}),
      tags: postTags(post),
    },
    stats: post.stats,
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
  };
}

async function getOwner(): Promise<Owner | NextResponse> {
  try {
    const owner = await prisma.user.findUnique({
      where: { email: process.env.AI_POST_USER_EMAIL as string },
      select: { id: true, name: true },
    });
    if (!owner) return fail(503, "AI_POST_USER_EMAIL 对应的用户不存在");
    return owner;
  } catch (error) {
    safeLog("AI Post 查询归属用户失败:", error);
    return fail(500, "查询文章归属用户失败，请稍后重试");
  }
}

function savedDraft({ id, updatedAt }: { id: string; updatedAt: Date }, slug: string) {
  return success(
    {
      id,
      draftId: id,
      slug,
      status: "draft",
      updatedAt: updatedAt.toISOString(),
      reviewUrl: `/dashboard/posts?draft=${id}`,
    },
    "已保存草稿，待审核",
  );
}

async function createPost(payload: JsonObject, owner: Owner): Promise<NextResponse> {
  const title = validText(payload.title, "title", 200);
  if (title instanceof NextResponse) return title;
  const slug = validText(payload.slug, "slug", 120);
  if (slug instanceof NextResponse) return slug;
  const description = validText(payload.description, "description", 2000);
  if (description instanceof NextResponse) return description;
  if (!isValidSlug(slug)) return fail(400, "slug 格式不合法：只允许小写字母、数字和中划线");

  const tags = normalizeTagsInput(payload.tags);
  if (tags === null)
    return fail(400, "tags 必须是长度不超过 80 的字符串数组或逗号分隔字符串（最多 30 个）");
  if (tags.length === 0) return fail(400, "tags 至少需要一个标签");
  const content = validText(payload.content, "content", AI_POST_MAX_BODY_BYTES);
  if (content instanceof NextResponse) return content;
  const contentError = validateMarkdown(content);
  if (contentError) return fail(400, contentError);

  let cover = "";
  if (payload.cover !== undefined) {
    const validatedCover = validateCover(payload.cover, payload.dryRun === true);
    if (validatedCover instanceof NextResponse) return validatedCover;
    cover = validatedCover;
  }

  const provenance = readProvenance(payload);
  if (provenance instanceof NextResponse) return provenance;

  try {
    if (
      (await prisma.post.findUnique({ where: { slug }, select: { id: true } })) ||
      (await prisma.postSlug.findUnique({ where: { slug } })) ||
      (await prisma.postDraft.findUnique({ where: { slug }, select: { id: true } }))
    ) {
      return fail(409, "slug 已存在，请使用其他 slug");
    }

    const now = new Date();
    if (payload.dryRun) return success({ slug, dryRun: true }, "新文章检查通过");

    const draft = await storeDraft(
      owner.id,
      {
        title,
        slug,
        description,
        cover,
        metadata: { date: now.toISOString().slice(0, 10), author: owner.name, tags, excerpt: null },
        provenance: provenance ? { agent: null, model: null, ...provenance } : null,
        format: "markdown",
        markdown: content,
        content: null,
      },
      null,
      null,
      payload.uploadBatch,
    );
    return savedDraft(draft, slug);
  } catch (error) {
    if (error instanceof PendingImageError) return fail(409, error.message);
    if (isUniqueConstraintError(error)) return fail(409, "slug 已存在，请使用其他 slug");
    if (isTransactionConflictError(error))
      return fail(409, "并发保存冲突，请重新检查 slug 和图片批次");
    safeLog("AI Post 创建失败:", error);
    return fail(500, "草稿保存失败，请稍后重试");
  }
}

function parseExpectedUpdatedAt(value: unknown): Date | NextResponse {
  if (typeof value !== "string") return fail(400, "更新必须提供 expectedUpdatedAt ISO 时间戳");
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString() !== value) {
    return fail(400, "expectedUpdatedAt 必须是有效的 ISO 时间戳");
  }
  return parsed;
}

async function updatePost(payload: JsonObject, owner: Owner): Promise<NextResponse> {
  const slug = validText(payload.slug, "slug", 120);
  if (slug instanceof NextResponse) return slug;
  // Older articles can have capital letters. Look up the exact path without
  // relaxing the lowercase requirement for creation or renames.
  if (!isValidSlug(slug.replace(/[A-Z]/g, letter => letter.toLowerCase())))
    return fail(400, "slug 格式不合法");
  if (payload.allowLossy !== undefined && typeof payload.allowLossy !== "boolean") {
    return fail(400, "allowLossy 必须是布尔值");
  }

  const expectedUpdatedAt = parseExpectedUpdatedAt(payload.expectedUpdatedAt);
  if (expectedUpdatedAt instanceof NextResponse) return expectedUpdatedAt;

  const providedFields = UPDATABLE_FIELDS.filter(field => payload[field] !== undefined);
  if (providedFields.length === 0) {
    return fail(
      400,
      "至少提供一个要更新的字段：title、description、tags、cover、content、newSlug 或 provenance",
    );
  }

  let title: string | undefined;
  if (payload.title !== undefined) {
    const value = validText(payload.title, "title", 200);
    if (value instanceof NextResponse) return value;
    title = value;
  }
  let description: string | undefined;
  if (payload.description !== undefined) {
    const value = validText(payload.description, "description", 2000);
    if (value instanceof NextResponse) return value;
    description = value;
  }
  let cover: string | undefined;
  if (payload.cover !== undefined) {
    if (typeof payload.cover !== "string") return fail(400, "cover 必须是字符串");
    cover = payload.cover;
  }
  let tags: string[] | undefined;
  if (payload.tags !== undefined) {
    const normalized = normalizeTagsInput(payload.tags);
    if (normalized === null)
      return fail(400, "tags 必须是长度不超过 80 的字符串数组或逗号分隔字符串（最多 30 个）");
    tags = normalized;
  }
  let content: string | undefined;
  if (payload.content !== undefined) {
    const value = validText(payload.content, "content", AI_POST_MAX_BODY_BYTES);
    if (value instanceof NextResponse) return value;
    const contentError = validateMarkdown(value);
    if (contentError) return fail(400, contentError);
    content = value;
  }
  let newSlug: string | undefined;
  if (payload.newSlug !== undefined) {
    const value = validText(payload.newSlug, "newSlug", 120);
    if (value instanceof NextResponse) return value;
    if (!isValidSlug(value)) return fail(400, "newSlug 格式不合法：只允许小写字母、数字和中划线");
    newSlug = value;
  }

  try {
    const live = await prisma.post.findUnique({
      where: { slug },
      include: { postcontent: true },
    });
    const draft = await prisma.postDraft.findUnique({ where: live ? { id: live.id } : { slug } });
    const post = draft ? { ...draft, postcontent: draft } : live;
    if (!post) return fail(404, "文章不存在");
    if (post.userId !== owner.id) return fail(403, "无权修改该文章");
    if (payload.draftId !== undefined && payload.draftId !== draft?.id)
      return fail(409, "草稿已变化，请重新读取");
    if (post.updatedAt.getTime() !== expectedUpdatedAt.getTime()) {
      return fail(409, "文章已被其他请求更新，请重新读取后再修改", {
        updatedAt: post.updatedAt.toISOString(),
      });
    }
    if (cover !== undefined && cover !== (post.cover ?? "")) {
      const value = validateCover(cover, payload.dryRun === true);
      if (value instanceof NextResponse) return value;
    }

    const currentSlug = post.slug;
    if (newSlug && newSlug !== currentSlug && newSlug !== live?.slug) {
      const conflict = await prisma.post.findUnique({
        where: { slug: newSlug },
        select: { id: true },
      });
      if (
        (conflict && conflict.id !== post.id) ||
        (await prisma.postDraft.findUnique({ where: { slug: newSlug }, select: { id: true } })) ||
        (await prisma.postSlug.findUnique({ where: { slug: newSlug } }))
      )
        return fail(409, "newSlug 已被占用，请使用其他 slug");
    }

    const convertedExisting = content !== undefined ? contentAsMarkdown(post.postcontent) : null;
    if (
      content !== undefined &&
      convertedExisting?.warnings.length &&
      payload.allowLossy !== true
    ) {
      return fail(409, "旧正文转换存在损失风险；确认后请显式传 allowLossy: true", {
        warnings: convertedExisting.warnings,
      });
    }

    const provenance = readProvenance(payload, post.provenance);
    if (provenance instanceof NextResponse) return provenance;
    if (payload.dryRun) {
      return success(
        {
          slug: newSlug ?? currentSlug,
          dryRun: true,
          updatedAt: post.updatedAt.toISOString(),
          warnings: convertedExisting?.warnings ?? [],
        },
        "文章更新检查通过",
      );
    }

    const values = draft ? snapshot(draft) : fromPost(live!);
    if (title !== undefined) values.title = title;
    if (description !== undefined) values.description = description;
    if (cover !== undefined) values.cover = cover;
    if (newSlug) values.slug = newSlug;
    if (tags) values.metadata = { ...values.metadata, tags };
    if (provenance) values.provenance = { agent: null, model: null, ...provenance };
    if (content !== undefined) {
      values.format = "markdown";
      values.markdown = content;
      values.content = null;
    }
    return savedDraft(
      await storeDraft(owner.id, values, draft, live, payload.uploadBatch),
      values.slug,
    );
  } catch (error) {
    if (error instanceof PendingImageError) return fail(409, error.message);
    if (isUniqueConstraintError(error)) return fail(409, "slug 已被占用，请使用其他 slug");
    if (isTransactionConflictError(error))
      return fail(409, "文章已被其他请求更新，请重新读取后再修改");
    safeLog("AI Post 更新失败:", error);
    return fail(500, "更新失败，请稍后重试");
  }
}

/** Handles a parsed write request; useful for testing the route contract independently. */
export async function processAiPostPayload(
  payload: unknown,
  forcedUpdateSlug?: string,
): Promise<NextResponse> {
  if (!isAiPostConfigured()) return fail(503, "AI Post 未配置");
  if (!isPlainObject(payload)) return fail(400, "请求体必须是 JSON 对象");

  if (payload.protocol !== "draft-v1") return fail(426, "请升级客户端并使用 draft-v1 草稿协议");
  if (["status", "publish", "published", "approve"].some(key => key in payload))
    return fail(400, "此接口仅可保存草稿");
  if (payload.uploadBatch !== undefined && !validBatch(payload.uploadBatch))
    return fail(400, "图片批次无效");
  if (payload.dryRun !== undefined && typeof payload.dryRun !== "boolean") {
    return fail(400, "dryRun 必须是布尔值");
  }
  if (payload.allowLossy !== undefined && typeof payload.allowLossy !== "boolean") {
    return fail(400, "allowLossy 必须是布尔值");
  }
  if (payload.slug === "new" || payload.newSlug === "new") return fail(400, "new 是写作页保留路径");

  const requested =
    payload.mode === "draft-create"
      ? "create"
      : payload.mode === "draft-update"
        ? "update"
        : payload.mode;
  let mode: unknown = requested === undefined ? "create" : requested;
  let effectivePayload = payload;
  if (forcedUpdateSlug !== undefined) {
    if (requested !== undefined && requested !== "update") return fail(400, "PATCH 只支持更新文章");
    if (payload.slug !== undefined && payload.slug !== forcedUpdateSlug) {
      return fail(400, "路径 slug 与请求体 slug 不一致");
    }
    mode = "update";
    effectivePayload = { ...payload, mode: "update", slug: forcedUpdateSlug };
  }
  if (mode !== "create" && mode !== "update") return fail(400, "mode 只能是 create 或 update");

  if (mode === "create" && payload.draftId !== undefined) return fail(400, "新稿无需 draftId");
  const owner = await getOwner();
  if (owner instanceof NextResponse) return owner;
  return mode === "create"
    ? createPost(effectivePayload, owner)
    : updatePost(effectivePayload, owner);
}

async function readJsonBody(request: Request): Promise<unknown | NextResponse> {
  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > AI_POST_MAX_BODY_BYTES) {
      return fail(413, "请求体过大，最大支持 1MB");
    }
  }

  let rawBody: ArrayBuffer;
  try {
    rawBody = await request.arrayBuffer();
  } catch {
    return fail(400, "读取请求体失败");
  }
  if (rawBody.byteLength > AI_POST_MAX_BODY_BYTES) return fail(413, "请求体过大，最大支持 1MB");
  try {
    return JSON.parse(new TextDecoder().decode(rawBody));
  } catch {
    return fail(400, "请求体不是合法的 JSON");
  }
}

async function handleWriteRequest(
  request: Request,
  forcedUpdateSlug?: string,
): Promise<NextResponse> {
  if (!isAiPostConfigured()) return fail(503, "AI Post 未配置");
  const rateLimited = limitedResponse(request, "write");
  if (rateLimited) return rateLimited;
  if (!hasValidAiPostToken(request)) return fail(401, "未授权：令牌缺失或错误");
  const payload = await readJsonBody(request);
  if (payload instanceof NextResponse) return payload;
  const result = await processAiPostPayload(payload, forcedUpdateSlug);
  if (!result.ok && isPlainObject(payload) && !payload.dryRun && validBatch(payload.uploadBatch)) {
    await discardUploads(payload.uploadBatch).catch(error => safeLog("图片清理失败", error));
  }
  return result;
}

/** POST /api/ai-posts; supports create and the original mode:update payload. */
export function handleAiPostRequest(request: Request): Promise<NextResponse> {
  return handleWriteRequest(request);
}

/** PATCH /api/ai-posts/[slug]. */
export function handleAiPostPatchRequest(request: Request, slug: string): Promise<NextResponse> {
  return handleWriteRequest(request, slug);
}

export async function handleAiPostListRequest(request: Request): Promise<NextResponse> {
  if (!isAiPostConfigured()) return fail(503, "AI Post 未配置");
  const rateLimited = limitedResponse(request, "read");
  if (rateLimited) return rateLimited;
  if (!hasValidAiPostToken(request)) return fail(401, "未授权：令牌缺失或错误");

  const url = new URL(request.url);
  const q = (url.searchParams.get("q") ?? "").trim();
  const tag = (url.searchParams.get("tag") ?? "").trim();
  const page = Number(url.searchParams.get("page") ?? "1");
  const limit = Number(url.searchParams.get("limit") ?? "20");
  if (q.length > 200 || tag.length > 80) return fail(400, "q 或 tag 超出允许长度");
  if (!Number.isSafeInteger(page) || page < 1 || page > 1_000_000)
    return fail(400, "page 必须是正整数");
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    return fail(400, "limit 必须介于 1 和 100 之间");

  const owner = await getOwner();
  if (owner instanceof NextResponse) return owner;

  const conditions: Prisma.PostWhereInput[] = [];
  if (q) {
    conditions.push({
      OR: [
        { title: { contains: q, mode: "insensitive" } },
        { slug: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
      ],
    });
  }
  if (tag) conditions.push({ metadata: { is: { tags: { has: tag } } } });
  const where: Prisma.PostWhereInput = {
    userId: owner.id,
    ...(conditions.length ? { AND: conditions } : {}),
  };

  try {
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        select: {
          id: true,
          title: true,
          slug: true,
          description: true,
          cover: true,
          metadata: true,
          stats: true,
          createdAt: true,
          updatedAt: true,
          status: true,
        },
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.post.count({ where }),
    ]);
    return success({ posts: posts.map(publicPostListItem), total, page, limit }, "查询成功");
  } catch (error) {
    safeLog("AI Post 列表查询失败:", error);
    return fail(500, "查询文章失败，请稍后重试");
  }
}

export async function handleAiPostDetailRequest(
  slug: string,
  request: Request,
): Promise<NextResponse> {
  if (!isAiPostConfigured()) return fail(503, "AI Post 未配置");
  const rateLimited = limitedResponse(request, "read");
  if (rateLimited) return rateLimited;
  if (!hasValidAiPostToken(request)) return fail(401, "未授权：令牌缺失或错误");
  if (!slug || slug.length > 120) return fail(404, "文章不存在");
  const owner = await getOwner();
  if (owner instanceof NextResponse) return owner;
  try {
    const live = await prisma.post.findUnique({
      where: { slug, userId: owner.id },
      include: { postcontent: true },
    });
    const draft = await prisma.postDraft.findUnique({ where: live ? { id: live.id } : { slug } });
    const post = draft ? { ...draft, postcontent: draft } : live;
    if (!post || post.userId !== owner.id) return fail(404, "文章不存在");
    const content = contentAsMarkdown(post.postcontent);
    return success(
      {
        id: post.id,
        title: post.title,
        slug: post.slug,
        ...(draft
          ? { status: "draft", draftId: draft.id }
          : { status: publicationStatus(live?.status) }),
        description: post.description,
        tags: postTags(post),
        cover: post.cover,
        content: content.markdown,
        format: content.format,
        updatedAt: post.updatedAt.toISOString(),
        provenance: post.provenance ?? null,
        warnings: content.warnings,
      },
      "查询成功",
    );
  } catch (error) {
    safeLog("AI Post 详情查询失败:", error);
    return fail(500, "查询文章失败，请稍后重试");
  }
}

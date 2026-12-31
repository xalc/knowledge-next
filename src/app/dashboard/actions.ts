"use server";

import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/dal";
import { legacyToMarkdown } from "@/lib/blogs/legacy-markdown";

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

function isSupportedCoverUrl(value: string): boolean {
  if (!value) return true;
  if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return true;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port) return false;

  const hostname = url.hostname.toLowerCase();
  const fixedHosts = new Set([
    "bing.biturl.top",
    "images.credly.com",
    "res.weread.qq.com",
    "cdn.weread.qq.com",
  ]);
  if (fixedHosts.has(hostname)) return true;
  if (hostname !== "image.myqcloud.com" && hostname.endsWith(".image.myqcloud.com")) return true;

  const blobHost = (
    process.env.BLOG_BLOB_HOST || "wdi971y1e0f2loaa.public.blob.vercel-storage.com"
  ).toLowerCase();
  return hostname === blobHost && url.pathname.startsWith("/tt_images/") && !url.search;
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

    const content = post.postcontent;
    let markdown = "";
    let warnings: string[] = [];
    if (content?.markdown && (content.format === "markdown" || !content.format)) {
      markdown = content.markdown;
    } else if (content?.content !== undefined) {
      const converted = legacyToMarkdown(content.content);
      markdown = converted.markdown;
      warnings = converted.warnings;
      if (content.format === "tiptap") {
        warnings = warnings.map(warning => `Tiptap 内容转换：${warning}`);
      }
    }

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
}): Promise<{
  ok: boolean;
  conflict?: boolean;
  message?: string;
  updatedAt?: string;
}> {
  const user = await verifySession();
  if (!isAuthor(user)) return { ok: false, message: "请先登录作者账号。" };

  const expectedUpdatedAt = new Date(input.expectedUpdatedAt);
  if (!input.slug.trim() || !Number.isFinite(expectedUpdatedAt.getTime())) {
    return { ok: false, message: "文章版本信息无效，请刷新后重试。" };
  }
  if (!input.title.trim()) return { ok: false, message: "标题不能为空。" };
  if (!input.description.trim()) return { ok: false, message: "摘要不能为空。" };
  if (!Array.isArray(input.tags) || !input.tags.every(tag => typeof tag === "string")) {
    return { ok: false, message: "标签格式无效。" };
  }
  if (typeof input.cover !== "string") return { ok: false, message: "封面链接格式无效。" };

  try {
    const post = await prisma.post.findFirst({
      where: { slug: input.slug, userId: user.id },
      select: { id: true, metadata: true, cover: true },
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
    const updatedAt = new Date(Math.max(Date.now(), expectedUpdatedAt.getTime() + 1));
    const result = await prisma.post.updateMany({
      where: {
        id: post.id,
        userId: user.id,
        updatedAt: expectedUpdatedAt,
      },
      data: {
        title: input.title.trim(),
        description: input.description.trim(),
        cover,
        metadata: { ...metadata, tags } as never,
        updatedAt,
      },
    });

    if (result.count !== 1) {
      return {
        ok: false,
        conflict: true,
        message: "文章在你编辑期间已被更新，请重新载入后再保存。",
      };
    }

    revalidateTag("posts", { expire: 0 });
    return { ok: true, updatedAt: updatedAt.toISOString() };
  } catch (error) {
    console.error("更新文章信息失败:", error);
    return { ok: false, message: "文章保存失败，请稍后重试。" };
  }
}

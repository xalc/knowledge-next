import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { marked } from "marked";

const DRAFT_PROTOCOL = "draft-v1";
const MAX_MARKDOWN_BYTES = 1024 * 1024;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_IMAGES_PER_POST = 20;
const IMAGE_TYPES = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".gif", "image/gif"],
]);

/** @param {Record<string, string | undefined>} [env] */
export function readConfig(env = process.env) {
  const rawUrl = env.AI_POST_URL;
  const token = env.AI_POST_TOKEN;
  const missing = [];
  if (!rawUrl?.trim()) missing.push("AI_POST_URL");
  if (!token?.trim()) missing.push("AI_POST_TOKEN");
  if (missing.length) throw new Error(`缺少环境变量：${missing.join("、")}`);

  let target;
  try {
    target = new URL(rawUrl.trim());
  } catch {
    throw new Error("AI_POST_URL 必须是有效的 HTTPS 站点根地址或本机测试地址");
  }
  const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);
  if (
    target.origin !== rawUrl.trim().replace(/\/+$/, "") ||
    (target.protocol !== "https:" &&
      !(target.protocol === "http:" && localHosts.has(target.hostname)))
  ) {
    throw new Error("AI_POST_URL 应为 HTTPS 站点根地址或本机测试地址");
  }
  return { baseUrl: target.origin, token: token.trim() };
}

export function normalizeTags(value) {
  if (value === undefined || value === null) return undefined;
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [value];
  const tags = [];
  const seen = new Set();
  for (const item of items) {
    if (item === undefined || item === null) continue;
    const tag = String(item).trim();
    if (tag && !seen.has(tag)) {
      seen.add(tag);
      tags.push(tag);
    }
  }
  return tags;
}

export function validateExpectedUpdatedAt(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(value)
  ) {
    throw new Error("更新必须提供 expectedUpdatedAt（带时区的 ISO 时间，可从文章详情复制）");
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString() !== value)
    throw new Error("expectedUpdatedAt 必须是标准 ISO 时间戳");
  return value;
}

function normalizeExpectedUpdatedAt(value) {
  if (value instanceof Date) {
    if (!Number.isFinite(value.getTime())) throw new Error("expectedUpdatedAt 不是有效的 ISO 时间");
    return value.toISOString();
  }
  return validateExpectedUpdatedAt(value);
}

export function formatPublisherError(error) {
  const message = error instanceof Error ? error.message : String(error);
  const warnings = Array.isArray(error?.warnings) ? error.warnings : [];
  if (!warnings.length) return message;
  return `${message}\n转换警告：\n${warnings.map(warning => `- ${warning}`).join("\n")}`;
}

export function findSensitiveContent(text) {
  // A FormData field lookup in a code sample contains a field name, not its value.
  // Only ignore a complete declaration. Quoted values and other lines still get scanned.
  const scanned = text.replace(
    /^[ \t]*(?:const|let|var) +password *= *formData\.get\((["'])password\1\);?[ \t]*$/gm,
    "",
  );
  const checks = [
    ["私钥块", /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/i],
    [
      "疑似密钥或访问令牌",
      /\b(?:sk-[A-Za-z0-9_-]{20,}|gh[pousr]_[A-Za-z0-9_]{25,}|AKIA[0-9A-Z]{16})\b/,
    ],
    [
      "凭据字段及疑似值",
      /\b(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd|private[_-]?key)\s*[:=]\s*["']?[A-Za-z0-9/+_.-]{12,}/im,
    ],
  ];
  return checks.filter(([, pattern]) => pattern.test(scanned)).map(([label]) => label);
}

function assertSafeContent(text) {
  const findings = findSensitiveContent(text);
  if (findings.length)
    throw new Error(`正文疑似包含敏感凭据（${findings.join("、")}），请移除后再发布`);
}

function isRemoteRef(ref) {
  const lower = ref.trim().toLowerCase();
  return (
    lower.startsWith("http://") ||
    lower.startsWith("https://") ||
    lower.startsWith("//") ||
    lower.startsWith("data:")
  );
}

function isSiteRelativeRef(ref) {
  if (ref.includes("\\") || /[\p{Cc}]/u.test(ref)) throw new Error("图片路径包含非法字符");
  return ref.startsWith("/") && !ref.startsWith("//");
}

function resolveLocalImage(rawRef, markdownDir) {
  let filePath;
  try {
    filePath = fs.realpathSync(path.resolve(markdownDir, rawRef));
  } catch {
    throw new Error(`本地图片不存在：${rawRef}`);
  }
  const relative = path.relative(markdownDir, filePath);
  if (relative.startsWith(`..${path.sep}`) || relative === ".." || path.isAbsolute(relative)) {
    throw new Error("图片必须位于文章目录内");
  }
  return filePath;
}

function inspectImage(rawRef, markdownDir) {
  const filePath = resolveLocalImage(rawRef, markdownDir);
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) throw new Error(`本地图片不是文件：${rawRef}`);
  const contentType = IMAGE_TYPES.get(path.extname(filePath).toLowerCase());
  if (!contentType) throw new Error(`不支持的图片格式：${rawRef}（仅支持 png/jpg/jpeg/webp/gif）`);
  if (stat.size > MAX_IMAGE_BYTES) throw new Error(`图片超过 4MB 上限：${rawRef}`);
  return { filePath, contentType, size: stat.size };
}

function prepareImages(markdown, localRefs) {
  const tokens = marked.lexer(markdown);
  for (const block of tokens) {
    if (block.type !== "paragraph") continue;
    const images = block.tokens.filter(
      token => token.type === "image" && !isRemoteRef(token.href) && !isSiteRelativeRef(token.href),
    );
    if (!images.length) continue;
    if (block.tokens.some(token => token.type !== "image" && token.raw.trim())) {
      throw new Error("本地正文图片需要独占一段");
    }
    for (const image of images) localRefs.set(image.href, image.href);
  }
  if (!localRefs.size) return () => markdown;
  return urls =>
    tokens
      .map(block => {
        if (
          block.type !== "paragraph" ||
          !block.tokens.some(token => token.type === "image" && localRefs.has(token.href))
        ) {
          return block.raw;
        }
        return (
          block.tokens
            .map(token => {
              if (token.type !== "image" || !localRefs.has(token.href)) return token.raw;
              const alt = token.text.replace(/[\\[\]]/g, "\\$&");
              const title = token.title ? ` "${token.title.replace(/[\\"]/g, "\\$&")}"` : "";
              return `![${alt}](${urls.get(localRefs.get(token.href))}${title})`;
            })
            .join("") + block.raw.slice(block.text.length)
        );
      })
      .join("");
}

export function readPostFile(file, options = {}) {
  const absolutePath = fs.realpathSync(path.resolve(options.cwd ?? process.cwd(), file));
  if (!/\.(?:md|markdown)$/i.test(absolutePath))
    throw new Error("请选择 Markdown 文件（.md 或 .markdown）");
  const stat = fs.statSync(absolutePath);
  if (!stat.isFile() || stat.size > MAX_MARKDOWN_BYTES)
    throw new Error("请选择不超过 1 MB 的 Markdown 文件");
  const raw = fs
    .readFileSync(absolutePath, "utf8")
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n");
  assertSafeContent(raw);
  const header = /^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(raw);
  if (!header) throw new Error("请在 Markdown 文件开头提供 YAML frontmatter（--- 分隔块）");
  let metadata;
  try {
    const parsedYaml = matter.engines.yaml.parse(header[1]);
    metadata =
      parsedYaml && typeof parsedYaml === "object" && !Array.isArray(parsedYaml) ? parsedYaml : {};
  } catch (error) {
    throw new Error(
      `YAML frontmatter 解析失败：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const markdown = raw.slice(header[0].length);
  const mode =
    options.mode ??
    (metadata.mode == null || metadata.mode === "" ? "create" : String(metadata.mode).trim());
  if (mode !== "create" && mode !== "update")
    throw new Error(`mode 只能是 create 或 update，当前为：${mode}`);
  const expectedUpdatedAt = options.expectedUpdatedAt ?? metadata.expectedUpdatedAt;
  if (mode === "update") normalizeExpectedUpdatedAt(expectedUpdatedAt);

  const originalCover = typeof metadata.cover === "string" ? metadata.cover.trim() : undefined;
  const coverIsLocal =
    Boolean(originalCover) && !isRemoteRef(originalCover) && !isSiteRelativeRef(originalCover);
  const markdownDir = path.dirname(absolutePath);
  const localRefs = new Map();
  const render = prepareImages(markdown, localRefs);
  if (coverIsLocal) localRefs.set(originalCover, originalCover);

  const imagesByPath = new Map();
  for (const rawRef of localRefs.keys()) {
    const image = inspectImage(rawRef, markdownDir);
    if (!imagesByPath.has(image.filePath)) imagesByPath.set(image.filePath, image);
    localRefs.set(rawRef, image.filePath);
  }
  if (imagesByPath.size > MAX_IMAGES_PER_POST)
    throw new Error(`本地图片数量超过上限：最多 ${MAX_IMAGES_PER_POST} 张`);

  const payload = { mode, protocol: DRAFT_PROTOCOL };
  if (metadata.draftId !== undefined) {
    if (typeof metadata.draftId !== "string" || !metadata.draftId.trim())
      throw new Error("draftId 必须是非空字符串");
    payload.draftId = metadata.draftId.trim();
  }
  for (const key of ["title", "slug", "description", "source", "agent", "model", "newSlug"]) {
    if (typeof metadata[key] === "string" && metadata[key].trim())
      payload[key] = metadata[key].trim();
  }
  if (options.slug) payload.slug = options.slug;
  if (options.source) payload.source = options.source;
  if (options.agent) payload.agent = options.agent;
  if (options.model) payload.model = options.model;
  const tags = normalizeTags(metadata.tags);
  if (tags !== undefined) payload.tags = tags;
  if (originalCover !== undefined) payload.cover = coverIsLocal ? "" : originalCover;
  if (mode === "create" || markdown.trim()) payload.content = markdown;
  if (mode === "update") payload.expectedUpdatedAt = normalizeExpectedUpdatedAt(expectedUpdatedAt);

  return {
    absolutePath,
    markdownDir,
    mode,
    markdown,
    metadata,
    payload,
    localRefs,
    imagesByPath,
    render,
    originalCover,
    coverIsLocal,
  };
}

async function request(config, fetchImpl, endpoint, options = {}) {
  const response = await fetchImpl(`${config.baseUrl}${endpoint}`, {
    ...options,
    redirect: "error",
    signal: options.signal ?? AbortSignal.timeout(45000),
    headers: {
      Authorization: `Bearer ${config.token}`,
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...options.headers,
    },
  });
  let body;
  try {
    body = await response.json();
  } catch {
    body = undefined;
  }
  if (!response.ok || body?.ok !== true) {
    const message = typeof body?.message === "string" ? body.message : `HTTP ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.warnings = Array.isArray(body?.data?.warnings) ? body.data.warnings : [];
    throw error;
  }
  return body.data;
}

function requirePreflight(data) {
  if (
    data?.protocol !== DRAFT_PROTOCOL ||
    data.dryRun !== true ||
    typeof data.slug !== "string" ||
    !data.slug.trim()
  )
    throw new Error("服务端未确认 draft-v1 预检，已停止图片上传和草稿写入");
  return data;
}

function requireSavedDraft(data) {
  if (
    data?.protocol !== DRAFT_PROTOCOL ||
    data.status !== "draft" ||
    ![data.id, data.draftId, data.slug, data.updatedAt].every(
      value => typeof value === "string" && value.trim(),
    ) ||
    data.reviewUrl !== `/dashboard/posts?draft=${encodeURIComponent(data.draftId)}`
  )
    throw new Error("服务端未返回有效的草稿确认，请到后台核对后再操作");
  validateExpectedUpdatedAt(data.updatedAt);
  return data;
}

export function createApiClient(config, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== "function") throw new Error("当前 Node.js 环境不支持 fetch");
  // Reuse a local image preflight once, only on the same client and route.
  const preflights = new WeakMap();
  async function write(endpoint, method, payload, proof) {
    // Legacy servers ignore protocol but reject unknown modes. A rollout
    // between preflight and submit must never turn a draft into a live post.
    const body = {
      ...payload,
      protocol: DRAFT_PROTOCOL,
      mode: method === "PATCH" ? "draft-update" : "draft-create",
    };
    const send = dryRun =>
      request(config, fetchImpl, endpoint, {
        method,
        body: JSON.stringify({ ...body, dryRun }),
      });
    if (body.dryRun === true) {
      const preview = requirePreflight(await send(true));
      preflights.set(preview, endpoint);
      return preview;
    }
    if (preflights.get(proof) === endpoint) preflights.delete(proof);
    else requirePreflight(await send(true));
    return requireSavedDraft(await send(false));
  }
  return {
    /** @param {{ q?: string, tag?: string, page?: number, limit?: number }} [filters] */
    async listPosts({ q, tag, page = 1, limit = 20 } = {}) {
      const params = new URLSearchParams();
      if (q) params.set("q", q);
      if (tag) params.set("tag", tag);
      params.set("page", String(page));
      params.set("limit", String(limit));
      return request(config, fetchImpl, `/api/ai-posts?${params}`);
    },
    async getPost(slug) {
      if (!slug?.trim()) throw new Error("get 需要文章 slug");
      return request(config, fetchImpl, `/api/ai-posts/${encodeURIComponent(slug)}`);
    },
    async create(payload, proof = undefined) {
      return write("/api/ai-posts", "POST", payload, proof);
    },
    async update(slug, payload, proof = undefined) {
      validateExpectedUpdatedAt(payload.expectedUpdatedAt);
      return write(`/api/ai-posts/${encodeURIComponent(slug)}`, "PATCH", payload, proof);
    },
    async discardUploads(batch) {
      return request(config, fetchImpl, "/api/ai-upload", {
        method: "DELETE",
        headers: { "x-upload-batch": batch },
      });
    },
    async uploadImage(image, batch) {
      const bytes = fs.readFileSync(image.filePath);
      const response = await fetchImpl(`${config.baseUrl}/api/ai-upload`, {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(45000),
        headers: {
          Authorization: `Bearer ${config.token}`,
          "Content-Type": image.contentType,
          ...(batch && { "x-upload-batch": batch }),
        },
        body: bytes,
      });
      let body;
      try {
        body = await response.json();
      } catch {
        body = undefined;
      }
      if (!response.ok || body?.ok !== true || typeof body.url !== "string" || !body.url) {
        throw new Error(
          `图片上传失败（${path.basename(image.filePath)}）：${body?.message ?? `HTTP ${response.status}`}`,
        );
      }
      return body.url;
    },
  };
}

export async function publishFile(client, file, options = {}) {
  const post = readPostFile(file, {
    ...options,
    mode: options.update ? "update" : options.mode,
  });
  if (options.update) {
    post.mode = "update";
    post.payload.mode = "update";
    post.payload.expectedUpdatedAt = normalizeExpectedUpdatedAt(
      options.expectedUpdatedAt ?? post.metadata.expectedUpdatedAt,
    );
  }
  if (post.mode === "update" && options.allowLossy === true) post.payload.allowLossy = true;
  const slug = post.payload.slug;
  if (post.mode === "update" && !slug)
    throw new Error("更新文章时必须在 frontmatter 或参数中提供目标 slug");

  const previewUrls = new Map();
  let previewIndex = 0;
  for (const filePath of post.imagesByPath.keys())
    previewUrls.set(
      filePath,
      `https://example.invalid/blog-publisher-preview/${++previewIndex}.png`,
    );
  const previewPayload = { ...post.payload };
  if (previewPayload.content !== undefined) previewPayload.content = post.render(previewUrls);
  if (post.coverIsLocal)
    previewPayload.cover = previewUrls.get(post.localRefs.get(post.originalCover));
  const previewData =
    post.mode === "update"
      ? await client.update(slug, { ...previewPayload, dryRun: true })
      : await client.create({ ...previewPayload, dryRun: true });
  requirePreflight(previewData);
  if (options.dryRun) {
    return {
      dryRun: true,
      mode: post.mode,
      slug: previewData.slug,
      imageCount: post.imagesByPath.size,
      warnings: Array.isArray(previewData.warnings) ? previewData.warnings : [],
    };
  }

  const batch = post.imagesByPath.size ? randomUUID() : undefined;
  try {
    const uploaded = new Map();
    for (const [filePath, image] of post.imagesByPath)
      uploaded.set(filePath, await client.uploadImage(image, batch));
    const payload = { ...post.payload, ...(batch && { uploadBatch: batch }) };
    if (payload.content !== undefined) payload.content = post.render(uploaded);
    if (post.coverIsLocal) payload.cover = uploaded.get(post.localRefs.get(post.originalCover));
    const data =
      post.mode === "update"
        ? await client.update(slug, payload, previewData)
        : await client.create(payload, previewData);
    requireSavedDraft(data);
    return {
      dryRun: false,
      mode: post.mode,
      data,
      imageCount: post.imagesByPath.size,
      warnings: Array.isArray(data?.warnings)
        ? data.warnings
        : Array.isArray(previewData.warnings)
          ? previewData.warnings
          : [],
    };
  } catch (error) {
    if (batch) {
      try {
        await client.discardUploads(batch);
      } catch {
        throw new Error(`${error.message}（图片清理未确认，批次 ${batch}）`, { cause: error });
      }
    }
    throw error;
  }
}

export function formatPublishResult(baseUrl, result) {
  const summary = result.dryRun
    ? `检查通过：${result.mode} ${result.slug}，${result.imageCount} 张本地图片，未上传或保存草稿`
    : `已保存草稿，待审核：${baseUrl}${result.data.reviewUrl}\ndraftId: ${result.data.draftId}\nexpectedUpdatedAt: ${result.data.updatedAt}`;
  return result.warnings?.length
    ? `${summary}\n转换警告：\n${result.warnings.map(warning => `- ${warning}`).join("\n")}`
    : summary;
}

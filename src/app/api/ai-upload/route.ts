import {
  validBatch,
  beginUpload,
  finishUpload,
  discardUploads,
  sweepUploads,
} from "@/lib/blogs/uploads";
import { blobHost } from "@/lib/blogs/cover";
import { createHash, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { put } from "@vercel/blob";
import {
  aiPostRateLimitRetryAfter,
  hasValidAiPostToken,
  isAiPostConfigured,
} from "@/lib/ai-post-auth";

export const runtime = "nodejs";

const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

const IMAGE_EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

function fail(status: number, message: string): NextResponse {
  return NextResponse.json({ ok: false, code: status, message }, { status });
}

export async function POST(request: Request): Promise<NextResponse> {
  if (!isAiPostConfigured()) {
    return fail(503, "AI Post 未配置");
  }

  const retryAfter = aiPostRateLimitRetryAfter(request, "upload");
  if (retryAfter !== null) {
    return NextResponse.json(
      { ok: false, code: 429, message: "请求过于频繁，请稍后重试" },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  if (!hasValidAiPostToken(request)) {
    return fail(401, "未授权：令牌缺失或错误");
  }

  const contentType = (request.headers.get("content-type") ?? "").trim();
  const extension = IMAGE_EXTENSIONS[contentType];
  if (!Object.hasOwn(IMAGE_EXTENSIONS, contentType)) {
    return fail(415, "仅支持 image/png、image/jpeg、image/webp、image/gif 类型的图片");
  }

  const contentLengthHeader = request.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredLength = Number(contentLengthHeader);
    if (Number.isFinite(declaredLength) && declaredLength > MAX_UPLOAD_BYTES) {
      return fail(413, "图片过大，最大支持 4MB");
    }
  }

  let rawBody: ArrayBuffer;
  try {
    rawBody = await request.arrayBuffer();
  } catch (error) {
    console.error("AI Upload 读取请求体失败:", error);
    return fail(400, "读取请求体失败");
  }

  const buffer = Buffer.from(rawBody);
  if (buffer.byteLength > MAX_UPLOAD_BYTES) {
    return fail(413, "图片过大，最大支持 4MB");
  }
  if (buffer.byteLength === 0) {
    return fail(400, "图片内容为空");
  }

  const header = buffer.subarray(0, 12);
  const valid =
    (extension === "png" && header.toString("hex").startsWith("89504e470d0a1a0a")) ||
    (extension === "jpg" && header.toString("hex").startsWith("ffd8ff")) ||
    (extension === "gif" && /^GIF8[79]a/.test(header.toString("latin1"))) ||
    (extension === "webp" && /^RIFF[\s\S]{4}WEBP/.test(header.toString("latin1")));
  if (!valid) return fail(415, "图片文件头与声明的类型不符");

  const hash = createHash("sha256").update(buffer).digest("hex");
  const batch = request.headers.get("x-upload-batch");
  if (batch !== null && !validBatch(batch)) return fail(400, "图片批次无效");
  const pathname = `tt_images/ai/${batch ? randomUUID() + "/" : ""}${hash}.${extension}`;
  const expectedUrl = `https://${blobHost()}/${pathname}`;

  if (batch) {
    try {
      await sweepUploads().catch(error => console.error("清理过期配图失败", error));
      await beginUpload(batch, expectedUrl);
    } catch {
      return fail(409, "图片批次已失效或无法登记");
    }
  }

  let result: Awaited<ReturnType<typeof put>>;
  try {
    result = await put(pathname, buffer, {
      access: "public",
      addRandomSuffix: false,
      contentType,
    });
  } catch (error) {
    if (batch)
      await finishUpload(batch, expectedUrl).catch(() => console.error("图片批次清理待重试"));
    console.error("AI Upload 上传失败:", error);
    return fail(500, "图片上传失败，请稍后重试");
  }

  if (batch) {
    try {
      if (!(await finishUpload(batch, expectedUrl, result.url))) {
        return fail(409, "图片批次已取消");
      }
    } catch {
      return fail(500, "图片批次登记失败，请稍后重试");
    }
  }
  return NextResponse.json({ ok: true, url: result.url, pathname: result.pathname ?? pathname });
}

export async function DELETE(request: Request) {
  if (!isAiPostConfigured()) return fail(503, "AI Post 未配置");
  if (!hasValidAiPostToken(request)) return fail(401, "未授权");
  const batch = request.headers.get("x-upload-batch");
  if (!validBatch(batch)) return fail(400, "图片批次无效");
  try {
    await discardUploads(batch);
    return NextResponse.json({ ok: true });
  } catch {
    return fail(500, "图片清理失败");
  }
}

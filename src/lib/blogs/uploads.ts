import { del } from "@vercel/blob";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function validBatch(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
}

const idle: Prisma.BlogUploadWhereInput = {
  OR: [{ pending: 0 }, { pending: null }, { pending: { isSet: false } }],
};

export async function beginUpload(id: string, url: string) {
  // Older pending batches did not have a counter. Initialize it before incrementing.
  await prisma.blogUpload.updateMany({
    where: { id, cleaning: false, OR: [{ pending: null }, { pending: { isSet: false } }] },
    data: { pending: 0 },
  });
  await prisma.blogUpload.upsert({
    where: { id, cleaning: false },
    create: { id, urls: [url], pending: 1 },
    update: { urls: { push: url }, pending: { increment: 1 } },
  });
}

/** Releases an upload only after the Blob operation has returned, even if it failed. */
export async function finishUpload(id: string, expectedUrl: string, actualUrl?: string) {
  const data = {
    pending: { decrement: 1 },
    ...(actualUrl && actualUrl !== expectedUrl ? { urls: { push: actualUrl } } : {}),
  };
  if (actualUrl) {
    const active = await prisma.blogUpload.updateMany({
      where: { id, cleaning: false, pending: { gt: 0 } },
      data,
    });
    if (active.count === 1) return true;
  }

  const released = await prisma.blogUpload.updateMany({
    where: { id, pending: { gt: 0 } },
    data: { ...data, cleaning: true },
  });
  if (released.count === 1) {
    await discardUploads(id);
  } else {
    // A stale batch may have been swept while its last request was still in flight.
    await del([actualUrl ?? expectedUrl]);
  }
  return false;
}

export class PendingImageError extends Error {
  constructor() {
    super("配图尚未提交，请随草稿提交对应的 uploadBatch。");
  }
}

// After committing the supplied batch, no referenced upload may still be
// eligible for the 24-hour sweep. This also covers pasted links in the editor.
export async function checkPendingImages(
  tx: Prisma.TransactionClient,
  markdown: string | null,
  cover: string | null,
) {
  const urls = (markdown ?? "")
    .concat("\n", cover ?? "")
    .match(
      /https:\/\/[a-z0-9.-]+\/tt_images\/ai\/[a-f0-9-]{36}\/[a-f0-9]{64}\.(?:png|webp|gif|jpg)/gi,
    );
  if (
    urls &&
    (await tx.blogUpload.findFirst({
      where: { urls: { hasSome: [...new Set(urls)] } },
      select: { id: true },
    }))
  )
    throw new PendingImageError();
}

// Commit ownership together with the draft. A lost HTTP response cannot undo it.
export async function commitUploads(tx: Prisma.TransactionClient, id: unknown) {
  if (!validBatch(id)) return;
  const result = await tx.blogUpload.deleteMany({ where: { id, cleaning: false, ...idle } });
  if (result.count !== 1) throw new Error("图片批次已失效");
}

export async function discardUploads(id: string, before?: Date) {
  // Claim before touching Blob. Keep the record if deletion fails so a retry is safe.
  const claimed = await prisma.blogUpload.updateMany({
    where: { id, ...(before && { updatedAt: { lt: before } }) },
    data: { cleaning: true },
  });
  if (!claimed.count) return;
  const batch = await prisma.blogUpload.findUnique({ where: { id } });
  if (!batch?.cleaning) return;
  // During an explicit cancellation, pending puts must finish before deleting the
  // registered URLs. An expired batch may be reclaimed even after a worker crash.
  if (!before && (batch.pending ?? 0) > 0) return;
  await del(batch.urls);
  await prisma.blogUpload.deleteMany({ where: { id, cleaning: true } });
}

export async function sweepUploads() {
  const before = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const stale = await prisma.blogUpload.findFirst({ where: { updatedAt: { lt: before } } });
  if (stale) await discardUploads(stale.id, before);
}

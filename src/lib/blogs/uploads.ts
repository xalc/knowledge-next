import { del } from "@vercel/blob";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function blobHost() {
  return process.env.BLOG_BLOB_HOST || "wdi971y1e0f2loaa.public.blob.vercel-storage.com";
}

export function validBatch(id: unknown): id is string {
  return typeof id === "string" && /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id);
}

// Commit ownership together with the article. A lost HTTP response cannot undo it.
export async function commitUploads(tx: Prisma.TransactionClient, id: unknown) {
  if (!validBatch(id)) return;
  const result = await tx.blogUpload.deleteMany({ where: { id, cleaning: false } });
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
  await del(batch.urls);
  await prisma.blogUpload.deleteMany({ where: { id, cleaning: true } });
}

export async function sweepUploads() {
  const before = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const stale = await prisma.blogUpload.findFirst({ where: { updatedAt: { lt: before } } });
  if (stale) await discardUploads(stale.id, before);
}

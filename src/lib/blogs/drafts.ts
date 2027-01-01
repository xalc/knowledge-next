import type { Post, PostContent, PostDraft, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { savePostRevision } from "./revisions";
import { commitUploads, checkPendingImages } from "./uploads";

export type Snapshot = Pick<
  PostDraft,
  | "title"
  | "slug"
  | "description"
  | "cover"
  | "metadata"
  | "provenance"
  | "format"
  | "markdown"
  | "content"
>;
type Base = Pick<Post, "id" | "updatedAt">;
export class DraftConflict extends Error {
  readonly code = "P2034";
}

export function snapshot({
  title,
  slug,
  description,
  cover,
  metadata,
  provenance,
  format,
  markdown,
  content,
}: Snapshot) {
  return { title, slug, description, cover, metadata, provenance, format, markdown, content };
}

export function fromPost(post: Post & { postcontent: PostContent }) {
  return snapshot({ ...post, ...post.postcontent });
}

export function nextVersion(previous?: Date) {
  return new Date(Math.max(Date.now(), (previous?.getTime() ?? 0) + 1));
}

async function archive(tx: Prisma.TransactionClient, draft: PostDraft) {
  await tx.postDraftRevision.create({
    data: {
      ...snapshot(draft),
      draftId: draft.id,
      userId: draft.userId,
      updatedAt: draft.updatedAt,
    },
  });
}

export async function storeDraft(
  userId: string,
  values: Snapshot,
  prior: PostDraft | null,
  base: Base | null,
  batch?: unknown,
) {
  const updatedAt = nextVersion(prior?.updatedAt ?? base?.updatedAt);
  return prisma.$transaction(async tx => {
    const data = { ...snapshot(values), updatedAt };
    let id: string;
    if (prior) {
      id = prior.id;
      const result = await tx.postDraft.updateMany({
        where: { id, userId, updatedAt: prior.updatedAt },
        data,
      });
      if (result.count !== 1) throw new DraftConflict();
      await archive(tx, prior);
    } else {
      if (
        base &&
        !(await tx.post.findFirst({
          where: { id: base.id, userId, updatedAt: base.updatedAt },
          select: { id: true },
        }))
      )
        throw new DraftConflict();
      const created = await tx.postDraft.create({
        data: { ...data, userId, id: base?.id, baseUpdatedAt: base?.updatedAt ?? null },
      });
      id = created.id;
    }
    await commitUploads(tx, batch);
    await checkPendingImages(tx, data.markdown, data.cover);
    return { id, updatedAt };
  });
}

// Claim the exact version being reviewed. Any subsequent failure rolls back
// the claim, the history entry, the public content and both slug reservations.
export async function finishDraft(userId: string, id: string, expected: Date, publish: boolean) {
  return prisma.$transaction(async tx => {
    const where = { id, userId, updatedAt: expected };
    const draft = await tx.postDraft.findUnique({ where });
    if (!draft || (await tx.postDraft.deleteMany({ where })).count !== 1) throw new DraftConflict();
    await archive(tx, draft);
    if (!publish) return;
    const { format, markdown, content, ...fields } = snapshot(draft);
    const body = { format, markdown, content };
    const updatedAt = nextVersion(expected);
    const { slug } = fields;
    if (!draft.baseUpdatedAt) {
      const created = await tx.postContent.create({ data: body });
      await tx.post.create({
        data: {
          ...fields,
          id,
          userId,
          contentId: created.id,
          status: "published",
          metadata: { ...fields.metadata, date: updatedAt.toISOString().slice(0, 10) },
          stats: { views: 0, likes: 0 },
          createdAt: updatedAt,
          updatedAt,
        },
      });
      await tx.postSlug.create({ data: { slug, postId: id } });
    } else {
      const filter = { id, userId, updatedAt: draft.baseUpdatedAt };
      const post = await tx.post.findFirst({ where: filter, include: { postcontent: true } });
      if (!post) throw new DraftConflict();
      const result = await tx.post.updateMany({
        where: filter,
        data: { ...fields, updatedAt, status: "published" },
      });
      if (result.count !== 1) throw new DraftConflict();
      await savePostRevision(tx, post);
      await tx.postContent.update({ where: { id: post.contentId }, data: body });
      if (slug !== post.slug) {
        await tx.postSlug.upsert({
          where: { slug: post.slug },
          create: { slug: post.slug, postId: id },
          update: {},
        });
        await tx.postSlug.create({ data: { slug, postId: id } });
      }
    }
    return updatedAt;
  });
}

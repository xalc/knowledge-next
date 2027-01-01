import type { Post, PostContent, Prisma } from "@prisma/client";

type EditablePost = Pick<
  Post,
  "id" | "title" | "description" | "cover" | "metadata" | "provenance" | "updatedAt"
> & {
  postcontent: Pick<PostContent, "format" | "markdown" | "content">;
};

/** Save inside the same transaction as a successful compare-and-swap edit. */
export async function savePostRevision(tx: Prisma.TransactionClient, post: EditablePost) {
  return tx.postRevision.create({
    data: {
      postId: post.id,
      previousUpdatedAt: post.updatedAt,
      title: post.title,
      description: post.description,
      cover: post.cover,
      metadata: post.metadata,
      provenance: post.provenance,
      format: post.postcontent.format,
      markdown: post.postcontent.markdown,
      content: post.postcontent.content as Prisma.InputJsonValue | null,
    },
  });
}

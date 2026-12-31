import type { Post, PostContent, PostRevision, Prisma } from "@prisma/client";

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

export function revisionPostData(revision: PostRevision): Prisma.PostUpdateManyMutationInput {
  return {
    title: revision.title,
    description: revision.description,
    cover: revision.cover,
    metadata: revision.metadata,
    provenance: revision.provenance,
  };
}

export function revisionContentData(revision: PostRevision): Prisma.PostContentUpdateInput {
  return {
    format: revision.format,
    markdown: revision.markdown,
    content: revision.content as Prisma.InputJsonValue | null,
  };
}

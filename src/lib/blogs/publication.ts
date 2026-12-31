import type { PostStatus, Prisma } from "@prisma/client";

// MongoDB distinguishes a missing field from an explicit null. Posts created
// before publication status existed must continue to appear publicly.
export const publishedPosts = {
  OR: [{ status: "published" }, { status: null }, { status: { isSet: false } }],
} satisfies Prisma.PostWhereInput;

export function publicationStatus(status?: PostStatus | null): PostStatus {
  return status === "unpublished" ? "unpublished" : "published";
}

/** Mutable blog pages and author responses should always reach the server. */
export function isBlogNetworkOnlyPath(pathname: string): boolean {
  return (
    pathname === "/" ||
    ["/blogs", "/dashboard/posts", "/api/ai-posts", "/api/ai-upload", "/api/tags"].some(
      path => pathname === path || pathname.startsWith(path + "/"),
    )
  );
}

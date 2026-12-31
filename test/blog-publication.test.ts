import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  post: { findMany: vi.fn(), findUnique: vi.fn() },
  postSlug: { findUnique: vi.fn() },
  redirect: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: mocks }));
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("next/navigation", () => ({ permanentRedirect: mocks.redirect }));

import { getAllTags, getPost, getPosts, getRecentPosts } from "@/lib/blogs/blogs";
import { publishedPosts, publicationStatus, isBlogNetworkOnlyPath } from "@/lib/blogs/publication";

describe("public blog visibility", () => {
  it("treats old missing or null status as published", () => {
    expect(publicationStatus()).toBe("published");
    expect(publicationStatus(null)).toBe("published");
    expect(publicationStatus("unpublished")).toBe("unpublished");
    expect(publishedPosts.OR).toEqual([
      { status: "published" },
      { status: null },
      { status: { isSet: false } },
    ]);
  });

  it("applies publication visibility to listings, homepage and tags", async () => {
    mocks.post.findMany.mockResolvedValue([]);
    await getPosts();
    await getRecentPosts();
    await getAllTags();
    expect(mocks.post.findMany).toHaveBeenCalledTimes(3);
    for (const [query] of mocks.post.findMany.mock.calls)
      expect(query.where).toEqual(publishedPosts);
  });

  it("filters both the current slug and a historical slug by visibility", async () => {
    mocks.post.findUnique.mockResolvedValue(null);
    mocks.postSlug.findUnique.mockResolvedValue({ postId: "post-1" });
    expect(await getPost("old-slug")).toBeNull();
    expect(mocks.post.findUnique).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ where: { slug: "old-slug", ...publishedPosts } }),
    );
    expect(mocks.post.findUnique).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ where: { id: "post-1", ...publishedPosts } }),
    );
    expect(mocks.redirect).not.toHaveBeenCalled();
  });
});

it("keeps mutable blog responses out of the service-worker cache", () => {
  for (const path of [
    "/",
    "/blogs",
    "/blogs/article",
    "/blogs/sitemap.xml",
    "/dashboard/posts",
    "/api/ai-posts/article",
    "/api/tags",
  ]) {
    expect(isBlogNetworkOnlyPath(path)).toBe(true);
  }
  for (const path of [
    "/docs",
    "/reading",
    "/images/example.png",
    "/blogspot",
    "/api/ai-posts-other",
  ]) {
    expect(isBlogNetworkOnlyPath(path)).toBe(false);
  }
});

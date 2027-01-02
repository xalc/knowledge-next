import { prisma } from "@/lib/prisma";
import { permanentRedirect } from "next/navigation";
import { unstable_cache } from "next/cache";
import { publishedPosts } from "./publication";
import { estimateReadingMinutes, getContentText } from "@/components/blogs/reading-content";

// Only send display fields to the public list and home page.
const publicSummary = {
  title: true,
  slug: true,
  description: true,
  cover: true,
  metadata: true,
  stats: true,
  createdAt: true,
  updatedAt: true,
  postcontent: { select: { format: true, markdown: true, content: true } },
} as const;

function withReadingMinutes<T extends { postcontent?: unknown }>(post: T) {
  const { postcontent, ...rest } = post;
  const readingMinutes = estimateReadingMinutes(getContentText(postcontent));
  return { ...rest, readingMinutes };
}

const getPosts = unstable_cache(
  async () => {
    try {
      const allPosts = await prisma.post.findMany({
        where: publishedPosts,
        select: publicSummary,
        orderBy: {
          createdAt: "desc",
        },
      });
      console.log("get posts from db without cache");
      return allPosts.map(withReadingMinutes);
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["posts"],
  { revalidate: 60, tags: ["posts"] },
);

const getRecentPosts = unstable_cache(
  async () => {
    try {
      const allPosts = await prisma.post.findMany({
        where: publishedPosts,
        select: publicSummary,
        orderBy: {
          createdAt: "desc",
        },
        take: 8,
      });
      console.log("get posts from db without cache");
      return allPosts.map(withReadingMinutes);
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["recent-posts"],
  { revalidate: 60, tags: ["posts"] },
);

const lookupPost = unstable_cache(
  async (slug: string) => {
    try {
      const post = await prisma.post.findUnique({
        where: {
          slug: slug,
          ...publishedPosts,
        },
        include: {
          postcontent: true,
        },
      });
      if (post) return post;
      const alias = await prisma.postSlug.findUnique({ where: { slug } });
      if (!alias) return null;
      return await prisma.post.findUnique({
        where: { id: alias.postId, ...publishedPosts },
        include: { postcontent: true },
      });
    } catch (e) {
      console.error(e);
      return null;
    }
  },
  ["post-by-slug"],
  { revalidate: 60, tags: ["posts"] },
);

async function getPost(slug: string) {
  const post = await lookupPost(slug);
  if (post && post.slug !== slug) permanentRedirect(`/blogs/${encodeURIComponent(post.slug)}`);
  return post;
}

const getAllTags = unstable_cache(
  async () => {
    try {
      const posts = await prisma.post.findMany({
        where: publishedPosts,
        select: {
          metadata: true,
        },
      });

      // 统计标签出现次数
      const tagCount = new Map<string, number>();
      posts.forEach(post => {
        const tags = post.metadata?.tags || [];
        tags.forEach(tag => {
          tagCount.set(tag, (tagCount.get(tag) || 0) + 1);
        });
      });

      // 转换为所需格式并按数量排序
      const tags = Array.from(tagCount.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count);

      return tags;
    } catch (e) {
      console.error(e);
      return [];
    }
  },
  ["post-tags"],
  { revalidate: 300, tags: ["posts"] },
);

async function getAdjacentPosts(slug: string) {
  const posts = await getPosts();
  const currentIndex = posts.findIndex(post => post.slug === slug);

  return {
    previousPost: currentIndex >= 0 ? (posts[currentIndex + 1] ?? null) : null,
    nextPost: currentIndex > 0 ? (posts[currentIndex - 1] ?? null) : null,
  };
}

export const revalidate = 60;
export { getPosts, getPost, getRecentPosts, getAllTags, getAdjacentPosts };

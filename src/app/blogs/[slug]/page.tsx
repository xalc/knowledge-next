import { Suspense } from "react";
import ArticleSkeleton from "@/components/blogs/article-skeleton";
import BlogEditor from "@/components/blogs/blog-editor";
import { getAdjacentPosts, getPost } from "@/lib/blogs/blogs";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

// The root layout reads session cookies. Cache article data, not the personalized HTML.
export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const slug = (await params).slug;
  const post = await getPost(slug);

  if (!post) {
    return { title: "文章未找到" };
  }

  const createdAt = post.createdAt instanceof Date ? post.createdAt : new Date(post.createdAt);
  const updatedAt = post.updatedAt instanceof Date ? post.updatedAt : new Date(post.updatedAt);
  const hasValidCreatedAt = !Number.isNaN(createdAt.getTime());
  const hasValidUpdatedAt = !Number.isNaN(updatedAt.getTime());

  const tags = Array.isArray(post.metadata?.tags)
    ? post.metadata.tags.filter((tag): tag is string => typeof tag === "string")
    : [];

  return {
    title: post.title,
    description: post.description,
    alternates: { canonical: `/blogs/${slug}` },
    keywords: tags,
    openGraph: {
      title: post.title,
      description: post.description,
      type: "article",
      url: `/blogs/${slug}`,
      ...(hasValidCreatedAt && { publishedTime: createdAt.toISOString() }),
      ...(hasValidUpdatedAt && { modifiedTime: updatedAt.toISOString() }),
      ...(tags.length > 0 && { tags }),
      ...(post.cover && { images: [{ url: post.cover }] }),
    },
    robots: { index: true, follow: true },
    twitter: {
      card: post.cover ? "summary_large_image" : "summary",
      title: post.title,
      description: post.description,
      ...(post.cover && { images: [post.cover] }),
    },
  };
}

export default async function BlogPage({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  const post = await getPost(slug);

  if (!post) {
    notFound();
  }

  return (
    <Suspense fallback={<ArticleSkeleton />}>
      <Article post={post} />
    </Suspense>
  );
}

async function Article({ post }: { post: NonNullable<Awaited<ReturnType<typeof getPost>>> }) {
  const adjacentPosts = await getAdjacentPosts(post.slug);
  return <BlogEditor post={post} {...adjacentPosts} />;
}

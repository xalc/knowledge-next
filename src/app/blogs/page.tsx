import { Suspense } from "react";
import ListSkeleton from "@/components/blogs/list-skeleton";
import { Metadata } from "next";
import { getPosts } from "@/lib/blogs/blogs";
import ClientTagFilter from "@/components/blogs/client-tag-filter";

export const metadata: Metadata = {
  title: "博客",
  description: "前端开发、AI 应用与工具实践，以及每周的生活记录。",
};

export const revalidate = 60;

type BlogListProps = {
  searchParams: Promise<{ q?: string | string[]; tag?: string | string[] }>;
};

export default function BlogsPage(props: BlogListProps) {
  return (
    <Suspense fallback={<ListSkeleton />}>
      <BlogList {...props} />
    </Suspense>
  );
}

async function BlogList({ searchParams }: BlogListProps) {
  const [posts, params] = await Promise.all([getPosts(), searchParams]);
  const query = typeof params.q === "string" ? params.q : "";
  const tag = typeof params.tag === "string" ? params.tag : null;

  return (
    <ClientTagFilter
      key={JSON.stringify([query, tag])}
      initialPosts={posts}
      initialQuery={query}
      initialTag={tag}
    />
  );
}

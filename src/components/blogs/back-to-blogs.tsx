"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";

export function BackToBlogs({ slug }: { slug: string }) {
  const params = useSearchParams();
  const query = new URLSearchParams();
  for (const key of ["q", "tag"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  return (
    <Link
      className="-ml-2 mb-6 inline-flex h-11 items-center gap-2 rounded-lg px-2 text-sm text-muted-foreground transition-colors hover:bg-muted/70 hover:text-brand focus-visible:-outline-offset-2"
      href={`/blogs${query.size ? "?" + query : ""}#post-${encodeURIComponent(slug)}`}
    >
      <ArrowLeft aria-hidden className="size-4" />
      {query.size ? "返回筛选结果" : "返回博客"}
    </Link>
  );
}

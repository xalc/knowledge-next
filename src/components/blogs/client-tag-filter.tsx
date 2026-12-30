"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { TagFilter } from "./tag-filter";
import BlogItem from "./blog-item";
import { Blog } from "@/types/blogs";
import { TagMerger } from "@/lib/utils/tag-merger";

interface ClientTagFilterProps {
  initialPosts: Blog[];
  initialQuery?: string;
  initialTag?: string | null;
}

export default function ClientTagFilter({
  initialPosts,
  initialQuery = "",
  initialTag = null,
}: ClientTagFilterProps) {
  const mergedTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of initialPosts) {
      const names = post.metadata?.tags?.map(tag => TagMerger.getNormalizedTagName(tag));
      for (const tag of new Set(names)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
    return Array.from(counts, ([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count);
  }, [initialPosts]);
  const [query, setQuery] = useState(initialQuery);
  const [selectedTag, setSelectedTag] = useState(initialTag);
  const keyword = query.trim().toLowerCase();
  const filteredPosts = initialPosts.filter(post => {
    const tags = post.metadata?.tags ?? [];
    return (
      (!selectedTag || tags.some(tag => TagMerger.getNormalizedTagName(tag) === selectedTag)) &&
      (!keyword ||
        [post.title, post.description, ...tags].some(text => text?.toLowerCase().includes(keyword)))
    );
  });

  // Preserve the current selection when returning from a post without fetching on each keystroke.
  function updateFilters(value: string, tag: string | null) {
    setQuery(value);
    setSelectedTag(tag);
    const url = new URL(window.location.href);
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    if (tag) url.searchParams.set("tag", tag);
    else url.searchParams.delete("tag");
    window.history.replaceState(null, "", url);
  }

  return (
    <section className="site-width pb-20 pt-10 md:pt-16">
      <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-4">
          <h1 className="page-title">博客</h1>
          <span role="status" className="text-sm tabular-nums text-muted-foreground">
            {filteredPosts.length} 篇文章
          </span>
        </div>
        {initialPosts.length > 0 && (
          <div className="relative sm:w-72">
            <Search aria-hidden className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              type="search"
              aria-label="搜索文章"
              placeholder="搜索标题、摘要或标签"
              value={query}
              onChange={event => updateFilters(event.target.value, selectedTag)}
              className="h-10 rounded-lg bg-card/50 pl-10 shadow-none"
            />
          </div>
        )}
      </div>
      {initialPosts.length > 0 && (
        <TagFilter
          tags={mergedTags}
          selectedTag={selectedTag}
          onTagSelect={tag => updateFilters(query, tag)}
        />
      )}
      {filteredPosts.length > 0 ? (
        <ul className="divide-y border-b">
          {filteredPosts.map(post => (
            <li key={post.slug}>
              <BlogItem blog={post} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="space-y-4 py-20 text-center">
          {initialPosts.length === 0 ? (
            <>
              <p>暂时没有可显示的文章</p>
              <Link href="/docs" className="inline-block text-sm underline underline-offset-4">
                浏览笔记
              </Link>
            </>
          ) : (
            <>
              <p>没有找到匹配的文章</p>
              <button
                type="button"
                className="h-10 text-sm underline underline-offset-4"
                onClick={() => updateFilters("", null)}
              >
                清除搜索与筛选
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

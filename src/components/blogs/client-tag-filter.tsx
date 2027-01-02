"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { TagFilter } from "./tag-filter";
import BlogItem from "./blog-item";
import { Blog } from "@/types/blogs";
import { TagMerger } from "@/lib/utils/tag-merger";
import { canClaimNavigationFocus, shouldFocusAfterNavigation } from "@/lib/utils/navigation-focus";

interface ClientTagFilterProps {
  initialPosts: Blog[];
  initialQuery?: string;
  initialTag?: string | null;
}

function readUrlFilters() {
  if (typeof window === "undefined") return null;
  const params = new URLSearchParams(window.location.search);
  const tag = params.get("tag");
  return {
    query: params.get("q") ?? "",
    tag: tag ? TagMerger.getNormalizedTagName(tag) : null,
  };
}

export default function ClientTagFilter({
  initialPosts,
  initialQuery = "",
  initialTag = null,
}: ClientTagFilterProps) {
  const searchInput = useRef<HTMLInputElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The browser URL is authoritative: popstate can restore a cached tree whose
  // server props predate replaceState filter changes.
  const [query, setQuery] = useState(() => {
    const urlFilters = readUrlFilters();
    return urlFilters ? urlFilters.query : initialQuery;
  });
  const [selectedTag, setSelectedTag] = useState(() => {
    const urlFilters = readUrlFilters();
    if (urlFilters) return urlFilters.tag;
    return initialTag ? TagMerger.getNormalizedTagName(initialTag) : null;
  });
  const keyword = query.trim().toLowerCase();
  const indexed = useMemo(
    () =>
      initialPosts.map(post => {
        const tags = post.metadata?.tags ?? [];
        const names = new Set(tags.filter(Boolean).map(tag => TagMerger.getNormalizedTagName(tag)));
        const text = [
          post.title,
          post.description,
          ...tags,
          ...names,
          ...Array.from(names, TagMerger.getDisplayName),
        ]
          .join("\n")
          .toLowerCase();
        return { post, names, text };
      }),
    [initialPosts],
  );
  const matches = indexed.filter(item => item.text.includes(keyword));
  const counts = new Map<string, number>();
  for (const { names } of matches) {
    for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  const mergedTags = Array.from(counts, ([tag, count]) => ({ tag, count })).sort(
    (a, b) => b.count - a.count,
  );
  const filteredPosts = matches.filter(item => !selectedTag || item.names.has(selectedTag));
  const filters = { ...(query && { q: query }), ...(selectedTag && { tag: selectedTag }) };

  // Give keyboard and screen-reader users a landing point when arriving from another page.
  useEffect(() => {
    if (shouldFocusAfterNavigation(window.location.pathname)) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, []);

  // Keep the input and results in sync with the current URL on browser history moves.
  useEffect(() => {
    const syncFromUrl = () => {
      const urlFilters = readUrlFilters();
      if (!urlFilters) return;
      setQuery(urlFilters.query);
      setSelectedTag(urlFilters.tag);
    };
    window.addEventListener("popstate", syncFromUrl);
    return () => window.removeEventListener("popstate", syncFromUrl);
  }, []);

  // The route loading placeholder can consume Next's initial fragment scroll.
  useEffect(() => {
    const hash = window.location.hash;
    if (!hash.startsWith("#post-")) return;
    const post = initialPosts.find(item => "#post-" + encodeURIComponent(item.slug) === hash);
    if (!post) return;
    const link = document.getElementById("post-" + post.slug);
    if (!link) return;
    link.scrollIntoView({ block: "center" });
    if (canClaimNavigationFocus()) link.focus({ preventScroll: true });
  }, [initialPosts]);

  // Preserve the current selection when returning from a post without fetching on each keystroke.
  function updateFilters(value: string, tag: string | null) {
    setQuery(value);
    setSelectedTag(tag);
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
    const url = new URL(window.location.href);
    url.hash = "";
    if (value) url.searchParams.set("q", value);
    else url.searchParams.delete("q");
    if (tag) url.searchParams.set("tag", tag);
    else url.searchParams.delete("tag");
    window.history.replaceState(null, "", url);
  }

  function clearFilters() {
    updateFilters("", null);
    searchInput.current?.focus({ preventScroll: true });
  }

  return (
    <section className="site-width pb-20 pt-10 md:pt-16">
      <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 lg:mb-9">
        <h1 ref={headingRef} className="page-title font-serif" tabIndex={-1}>
          博客
        </h1>
        <span role="status" className="text-sm tabular-nums text-muted-foreground">
          {filteredPosts.length} 篇文章
        </span>
        {selectedTag && (
          <button
            type="button"
            aria-label={`移除标签筛选：${TagMerger.getDisplayName(selectedTag)}`}
            className="inline-flex min-h-10 max-w-full items-center gap-1 rounded-lg bg-muted px-3 text-sm font-medium transition-colors hover:bg-accent"
            onClick={() => {
              updateFilters(query, null);
              searchInput.current?.focus({ preventScroll: true });
            }}
          >
            <span className="truncate">#{TagMerger.getDisplayName(selectedTag)}</span>
            <X aria-hidden className="size-4 shrink-0" />
          </button>
        )}
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,45rem)_14rem] lg:justify-between lg:gap-x-8">
        {initialPosts.length > 0 && (
          <div className="flex min-w-0 gap-3 lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1 lg:block">
            <div className="relative min-w-0 flex-1">
              <Search
                aria-hidden
                className="absolute left-3 top-3.5 size-4 text-muted-foreground"
              />
              <Input
                ref={searchInput}
                type="search"
                aria-label="搜索文章"
                placeholder="搜索文章或标签"
                value={query}
                onChange={event => updateFilters(event.target.value, selectedTag)}
                className="h-11 rounded-lg bg-card/50 pl-9 shadow-none"
              />
            </div>
            <TagFilter
              tags={mergedTags}
              total={matches.length}
              selectedTag={selectedTag}
              onTagSelect={tag => updateFilters(query, tag)}
            />
          </div>
        )}
        {filteredPosts.length > 0 ? (
          <ul className="min-w-0 divide-y border-b lg:col-start-1 lg:row-start-1 [&>li:first-child>a]:pt-0">
            {filteredPosts.map(({ post }, index) => (
              <li key={post.slug}>
                <BlogItem
                  blog={post}
                  filters={filters}
                  lead={index === 0 && !keyword && !selectedTag}
                />
              </li>
            ))}
          </ul>
        ) : (
          <div className="space-y-4 py-20 text-center lg:col-start-1 lg:row-start-1">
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
                  onClick={clearFilters}
                >
                  清除搜索与筛选
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

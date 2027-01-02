"use client";

import { ChevronDown } from "lucide-react";
import { TagMerger } from "@/lib/utils/tag-merger";
import { cn } from "@/lib/utils";

interface TagFilterProps {
  tags: { tag: string; count: number }[];
  total: number;
  selectedTag: string | null;
  onTagSelect: (tag: string | null) => void;
}

export function TagFilter({ tags, total, selectedTag, onTagSelect }: TagFilterProps) {
  const filters = [{ tag: null, count: total }, ...tags];
  if (selectedTag && !tags.some(item => item.tag === selectedTag)) {
    filters.push({ tag: selectedTag, count: 0 });
  }
  return (
    <>
      <label className="relative flex h-11 min-w-0 max-w-[42%] shrink-0 items-center gap-1 rounded-lg border border-input pl-3 pr-2 text-sm transition-colors focus-within:ring-2 focus-within:ring-ring lg:hidden">
        <span className="truncate">{selectedTag ? "换标签" : "全部标签"}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0" />
        <select
          aria-label="按标签筛选文章"
          className="absolute inset-0 w-full cursor-pointer opacity-0"
          value={selectedTag ?? ""}
          onChange={event => onTagSelect(event.target.value || null)}
        >
          {filters.map(({ tag, count }) => (
            <option key={tag ?? ""} value={tag ?? ""}>
              {tag ? TagMerger.getDisplayName(tag) : "全部标签"} ({count})
            </option>
          ))}
        </select>
      </label>
      <div className="mt-8 hidden lg:block" role="group" aria-label="按标签筛选文章">
        <h2 className="mb-3 font-serif text-[17px] font-bold tracking-tight">文章标签</h2>
        <div className="-mx-2 grid max-h-[max(10rem,calc(100dvh-16rem))] grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto">
          {filters.map(({ tag, count }) => (
            <button
              key={tag ?? ""}
              type="button"
              aria-label={`${tag ? TagMerger.getDisplayName(tag) : "全部文章"}，${count} 篇`}
              aria-pressed={selectedTag === tag}
              className={cn(
                "flex min-h-10 max-w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left text-[15px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:-outline-offset-2",
                selectedTag === tag &&
                  "bg-brand/5 font-semibold text-brand hover:bg-brand/5 hover:text-brand dark:bg-brand/10 dark:hover:bg-brand/10",
              )}
              onClick={() => onTagSelect(tag)}
            >
              <span className="[overflow-wrap:anywhere]">
                {tag ? TagMerger.getDisplayName(tag) : "全部文章"}
              </span>
              <span className="text-xs font-normal tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

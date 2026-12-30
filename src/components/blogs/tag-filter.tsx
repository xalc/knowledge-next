"use client";

import { cn } from "@/lib/utils";

interface TagFilterProps {
  tags: { tag: string; count: number }[];
  selectedTag: string | null;
  onTagSelect: (tag: string | null) => void;
}

export function TagFilter({ tags, selectedTag, onTagSelect }: TagFilterProps) {
  const filters = [
    { tag: null, count: 0 },
    ...tags.filter(({ tag, count }) => count > 1 || tag === selectedTag),
  ];
  return (
    <div
      role="group"
      aria-label="按标签筛选文章"
      className="mt-5 flex gap-6 overflow-x-auto border-b [scrollbar-width:none] md:mt-8 md:gap-8 [&::-webkit-scrollbar]:hidden"
    >
      {filters.map(({ tag, count }) => (
        <button
          key={tag ?? "all"}
          type="button"
          aria-pressed={selectedTag === tag}
          className={cn(
            "flex h-12 shrink-0 items-center gap-1.5 border-b-2 border-transparent text-[15px] text-muted-foreground transition-colors hover:text-foreground focus-visible:-outline-offset-2",
            selectedTag === tag && "border-current font-semibold text-brand",
          )}
          onClick={() => onTagSelect(tag)}
        >
          {tag ?? "全部"}
          {count > 0 && <span className="text-xs font-normal tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}

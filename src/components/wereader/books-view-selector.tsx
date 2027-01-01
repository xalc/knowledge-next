"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDownWideNarrow, Grid2X2, List, Search } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";

const filters = {
  all: "全部",
  reading: "在读",
  finished: "已读完",
};

export type Filter = keyof typeof filters;

type BooksSelectorProps = {
  counts: Record<Filter, number>;
  filter: Filter;
  setFilter: (value: Filter) => void;
  query: string;
  setQuery: (value: string) => void;
  sort: string;
  setSort: (value: string) => void;
  listView: boolean;
  setListView: (list: boolean) => void;
  categories: { name: string; count: number }[];
  category: string;
  setCategory: (value: string) => void;
};

export default function BooksSelector({
  counts,
  filter,
  setFilter,
  query,
  setQuery,
  sort,
  setSort,
  listView,
  setListView,
  categories,
  category,
  setCategory,
}: BooksSelectorProps) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [fades, setFades] = useState({ left: false, right: false });

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const update = () => {
      const max = scroller.scrollWidth - scroller.clientWidth;
      setFades({ left: scroller.scrollLeft > 1, right: max - scroller.scrollLeft > 1 });
    };
    update();
    scroller.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(scroller);
    return () => {
      scroller.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [categories]);

  const categoryTotal = categories.reduce((total, item) => total + item.count, 0);
  const categoryItemClass = (active: boolean) =>
    cn(
      "flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-[13px] transition-colors sm:text-sm",
      active ? "font-medium" : "text-muted-foreground hover:text-foreground",
    );
  const categoryCountClass = (active: boolean) =>
    cn(
      "text-[11px] tabular-nums sm:text-xs",
      active ? "text-muted-foreground" : "text-muted-foreground/70",
    );

  return (
    <>
      <div className="flex flex-col-reverse gap-3 border-b min-[880px]:flex-row min-[880px]:items-center min-[880px]:justify-between">
        <div className="flex gap-6 sm:gap-8" role="group" aria-label="阅读状态">
          {(Object.keys(filters) as Filter[]).map(key => (
            <button
              key={key}
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "-mb-px flex min-h-12 items-center gap-1.5 whitespace-nowrap border-b-2 text-sm transition-colors sm:gap-2 sm:text-base min-[880px]:min-h-16",
                filter === key
                  ? "border-current font-medium text-brand"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {filters[key]}
              <span className="text-xs tabular-nums sm:text-sm">{counts[key]}</span>
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 sm:gap-4">
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-lg border px-2 focus-within:ring-1 focus-within:ring-ring sm:px-3 min-[880px]:w-48 lg:w-56">
            <Search
              className="size-4 shrink-0 text-muted-foreground max-[355px]:hidden"
              aria-hidden
            />
            <input
              type="search"
              value={query}
              onChange={event => setQuery(event.target.value)}
              aria-label="搜索书名或作者"
              placeholder="书名或作者"
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground sm:text-sm"
            />
          </label>
          <Select value={sort} onValueChange={setSort}>
            <SelectTrigger
              aria-label="排序方式"
              className="h-10 w-auto shrink-0 gap-1 border-none px-0 shadow-none sm:gap-2"
            >
              <ArrowDownWideNarrow className="hidden size-4 sm:block" aria-hidden />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="recent">最近阅读</SelectItem>
              <SelectItem value="progress">阅读进度</SelectItem>
              <SelectItem value="duration">阅读时长</SelectItem>
            </SelectContent>
          </Select>
          <div className="flex shrink-0 items-center gap-0.5" role="group" aria-label="书架视图">
            {[Grid2X2, List].map((Icon, index) => {
              const label = index ? "列表视图" : "卡片视图";
              return (
                <button
                  key={label}
                  title={label}
                  aria-label={label}
                  aria-pressed={listView === Boolean(index)}
                  onClick={() => setListView(Boolean(index))}
                  className="grid size-10 place-items-center rounded-lg text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground"
                >
                  <Icon className="size-[18px]" aria-hidden />
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {categories.length > 0 && (
        <div className="relative mt-3">
          <div
            ref={scrollerRef}
            className="scrollbar-none -mx-1 -my-2 flex items-baseline gap-x-5 gap-y-2 overflow-x-auto px-1 py-2 sm:gap-x-6 min-[880px]:flex-wrap min-[880px]:overflow-x-visible"
            role="group"
            aria-label="按分类筛选"
          >
            <button
              type="button"
              aria-pressed={category === "all"}
              onClick={() => setCategory("all")}
              className={categoryItemClass(category === "all")}
            >
              全部分类
              <span className={categoryCountClass(category === "all")}>{categoryTotal}</span>
            </button>
            {categories.map(item => (
              <button
                key={item.name}
                type="button"
                aria-pressed={category === item.name}
                onClick={() => setCategory(category === item.name ? "all" : item.name)}
                className={cn(
                  categoryItemClass(category === item.name),
                  category === item.name && "text-brand",
                )}
              >
                {item.name}
                <span className={categoryCountClass(category === item.name)}>{item.count}</span>
              </button>
            ))}
          </div>
          {fades.left && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-background to-transparent"
            />
          )}
          {fades.right && (
            <span
              aria-hidden
              className="pointer-events-none absolute inset-y-0 right-0 w-10 bg-gradient-to-l from-background to-transparent"
            />
          )}
        </div>
      )}
    </>
  );
}

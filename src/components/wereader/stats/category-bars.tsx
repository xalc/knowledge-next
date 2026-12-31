"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import type { ReadingProfileCategory } from "@/lib/wereader/wr-db";
import { formatSecondsAsHours } from "./utils";

export default function CategoryBars({
  yearCategories,
  overallCategories,
  year,
}: {
  yearCategories: ReadingProfileCategory[];
  overallCategories: ReadingProfileCategory[];
  year: number;
}) {
  const [scope, setScope] = useState<"year" | "all">("year");
  const source = scope === "all" ? overallCategories : yearCategories;
  const items = source.slice(0, 8);
  const max = Math.max(...items.map(item => item.readingTime), 1);
  const hasYearData = yearCategories.length > 0;

  return (
    <section aria-label="阅读分类">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">读什么</h2>
        <div
          className="flex items-center gap-1 rounded-full bg-muted p-1 text-xs"
          role="group"
          aria-label="统计范围"
        >
          <button
            type="button"
            aria-pressed={scope === "year"}
            onClick={() => setScope("year")}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              scope === "year"
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {year} 年
          </button>
          <button
            type="button"
            aria-pressed={scope === "all"}
            onClick={() => setScope("all")}
            className={cn(
              "rounded-full px-3 py-1 transition-colors",
              scope === "all"
                ? "bg-background font-medium text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            十年
          </button>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">
          {scope === "year" && !hasYearData ? `${year} 年暂未同步到分类数据。` : "暂无分类数据。"}
        </p>
      ) : (
        <ol className="mt-7 space-y-5">
          {items.map(item => (
            <li key={item.title}>
              <div className="flex items-baseline justify-between gap-4 text-sm sm:text-[15px]">
                <span className="min-w-0 truncate font-medium">
                  {item.title}
                  {item.parentTitle && item.parentTitle !== item.title ? (
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      {item.parentTitle}
                    </span>
                  ) : null}
                </span>
                <span className="shrink-0 tabular-nums text-muted-foreground">
                  {formatSecondsAsHours(item.readingTime)} 小时，{item.readingCount} 本
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                <span
                  className="block h-full rounded-full bg-brand"
                  style={{ width: `${(item.readingTime / max) * 100}%` }}
                />
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

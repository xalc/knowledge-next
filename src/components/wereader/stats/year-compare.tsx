import { cn } from "@/lib/utils";
import type { YearTotal } from "@/lib/wereader/wr-db";

export default function YearCompare({
  totals,
  year,
  onSelect,
}: {
  totals: YearTotal[];
  year: number;
  onSelect: (year: number) => void;
}) {
  const max = Math.max(...totals.map(item => item.seconds), 1);

  return (
    <section aria-label="历年年阅读时长">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">每年读了多少</h2>
        <p className="text-xs text-muted-foreground sm:text-sm">单位：小时，点击柱子切换年份</p>
      </div>

      <div
        className="mt-7 grid items-end gap-3 sm:gap-6"
        style={{ gridTemplateColumns: `repeat(${totals.length}, minmax(0, 1fr))` }}
      >
        {totals.map(item => {
          const hours = Math.round(item.seconds / 3600);
          const height = Math.max(3, (item.seconds / max) * 100);
          const active = item.year === year;
          return (
            <button
              key={item.year}
              type="button"
              onClick={() => onSelect(item.year)}
              aria-pressed={active}
              aria-label={`${item.year} 年，${hours} 小时`}
              className="group flex flex-col items-center gap-2 rounded-md focus-visible:outline-offset-4"
            >
              <span
                className={cn(
                  "text-xs tabular-nums transition-colors sm:text-sm",
                  active ? "font-semibold text-brand" : "text-muted-foreground",
                )}
              >
                {hours}
              </span>
              <span className="flex h-28 w-full items-end sm:h-36">
                <span
                  className={cn(
                    "block w-full rounded-t-md transition-colors",
                    active ? "bg-brand" : "bg-brand/20 group-hover:bg-brand/40",
                  )}
                  style={{ height: `${height}%` }}
                />
              </span>
              <span
                className={cn(
                  "text-sm tabular-nums transition-colors",
                  active
                    ? "font-semibold text-foreground"
                    : "text-muted-foreground group-hover:text-foreground",
                )}
              >
                {item.year}
              </span>
              <span className="hidden text-[11px] tabular-nums text-muted-foreground sm:block">
                {item.finishedCount != null ? `读完 ${item.finishedCount} 本` : "\u00a0"}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

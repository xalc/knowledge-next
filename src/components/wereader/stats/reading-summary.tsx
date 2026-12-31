"use client";

import { useEffect, useState } from "react";
import { readingDate, readingPeriod } from "@/lib/wereader/calendar";
import { RefreshCw } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { readingSummaryAction } from "@/actions/wereader";
import { cn } from "@/lib/utils";
import ReadingStats from "./reading-stats";
import Heatmap from "./heatmap/heatmap";
import MonthHeatmap from "./heatmap/month-heatmap";
import { getGridCellClasses, getReadingText } from "./utils";

const START_YEAR = 2021;
const syncDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

type Summary = Awaited<ReturnType<typeof readingSummaryAction>>;

export default function ReadingSummary() {
  const currentYear = readingDate().year();
  const [year, setYear] = useState(currentYear);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Summary | "error" | null>(null);

  useEffect(() => {
    let cancelled = false;
    readingSummaryAction(year)
      .then(data => {
        if (!cancelled) setResult(data);
      })
      .catch(() => {
        if (!cancelled) setResult("error");
      });

    return () => {
      cancelled = true;
    };
  }, [year, retry]);

  const lastSyncTime = Number(result && result !== "error" && result.lastSyncTime);
  const { cutoff, days } = readingPeriod(year, lastSyncTime);
  const estimated = result && result !== "error" && result.estimated;
  const summary =
    result && result !== "error"
      ? result.yearSummary.filter(item => Number(item.id) <= cutoff)
      : [];
  const years = Array.from(
    { length: currentYear - START_YEAR + 1 },
    (_, index) => currentYear - index,
  );
  return (
    <section aria-label="年度阅读统计">
      <div className="flex flex-col-reverse gap-2 border-b md:flex-row md:items-center md:justify-between">
        <div
          className="flex justify-between gap-3 overflow-auto sm:justify-start sm:gap-8"
          role="group"
          aria-label="选择年份"
        >
          {years.map(option => (
            <button
              key={option}
              className={cn(
                "h-12 shrink-0 border-b-2 text-sm tabular-nums transition-colors sm:h-14 sm:text-base",
                option === year
                  ? "border-current font-medium text-brand"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
              onClick={() => {
                if (year === option) return;
                setResult(null);
                setYear(option);
              }}
              aria-label={`${option}年`}
              aria-pressed={option === year}
            >
              {option}
            </button>
          ))}
        </div>
        <p
          aria-live="polite"
          className="shrink-0 text-xs tabular-nums text-muted-foreground sm:text-sm"
        >
          {!result
            ? `正在读取 ${year} 年的记录…`
            : lastSyncTime > 0
              ? (estimated ? "最近阅读 " : "最近同步 ") +
                syncDateFormatter.format(new Date(lastSyncTime * 1000))
              : "暂无同步记录"}
        </p>
      </div>

      {!result ? (
        <div aria-hidden>
          <div className="grid grid-cols-2 gap-8 border-b py-10 md:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-24 w-full rounded" />
            ))}
          </div>
          <Skeleton className="mt-10 h-6 w-32 rounded" />
          <Skeleton className="mt-6 h-44 w-full rounded" />
        </div>
      ) : result === "error" ? (
        <div className="space-y-4 py-20 text-center" role="alert">
          <p>暂时无法加载 {year} 年的阅读记录</p>
          <button
            className="mx-auto flex h-10 items-center gap-2 rounded-lg border px-4 text-sm hover:bg-muted"
            onClick={() => {
              setResult(null);
              setRetry(value => value + 1);
            }}
          >
            <RefreshCw className="size-4" aria-hidden />
            重新加载
          </button>
        </div>
      ) : (
        <>
          {estimated && summary.length > 0 && (
            <p className="mt-5 text-sm text-muted-foreground">
              缺少逐日记录，时长按各书最近阅读日期汇总，仅供参考。
            </p>
          )}
          <ReadingStats summarys={summary} days={days} />
          <div className="mb-7 mt-10 flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">年度热力图</h2>
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <span className="mr-1">少</span>
              {[0, 1, 2, 3, 4, 5].map(level => (
                <span
                  key={level}
                  title={getReadingText(level)}
                  className={cn(getGridCellClasses(level), "size-3.5")}
                />
              ))}
              <span className="ml-1">多</span>
            </div>
          </div>
          {!summary.some(item => item.readingSeconds > 0) && (
            <p className="mb-6 text-sm text-muted-foreground">
              {year} 年暂无阅读记录，请尝试其他年份。
            </p>
          )}
          <div className="hidden lg:block">
            <Heatmap summarys={summary} year={year} lastSyncTime={cutoff} />
          </div>
          <Accordion type="single" defaultValue="summary" collapsible className="lg:hidden">
            <AccordionItem value="summary" className="border-none">
              <AccordionTrigger className="pt-0 text-left text-sm text-muted-foreground hover:no-underline">
                {year} 年逐月阅读时长
              </AccordionTrigger>
              <AccordionContent>
                <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3">
                  <MonthHeatmap summarys={summary} year={year} lastSyncTime={cutoff} />
                </div>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </>
      )}
    </section>
  );
}

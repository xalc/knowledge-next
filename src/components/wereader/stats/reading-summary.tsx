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
import { readingReportAction } from "@/actions/wereader";
import { cn } from "@/lib/utils";
import ReadingStats from "./reading-stats";
import Heatmap from "./heatmap/heatmap";
import MonthHeatmap from "./heatmap/month-heatmap";
import { getGridCellClasses, getLongestStreak, getReadingText } from "./utils";
import YearCompare from "./year-compare";
import CategoryBars from "./category-bars";
import AuthorPicks from "./author-picks";
import FinishedBooks from "./finished-books";
import DecadePanel from "./decade-panel";

const START_YEAR = 2021;
const syncDateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

type Report = Awaited<ReturnType<typeof readingReportAction>>;

function parseCount(text: string | undefined) {
  if (!text) return null;
  const parsed = Number.parseInt(text.replace(/[^\d]/g, ""), 10);
  return Number.isFinite(parsed) ? parsed : null;
}

export default function ReadingSummary() {
  const currentYear = readingDate().year();
  const [year, setYear] = useState(currentYear);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Report | "error" | null>(null);

  useEffect(() => {
    let cancelled = false;
    readingReportAction(year)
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

  const selectYear = (next: number) => {
    if (next === year) return;
    setResult(null);
    setYear(next);
  };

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
              onClick={() => selectYear(option)}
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
          <Skeleton className="mt-10 h-16 w-full max-w-2xl rounded" />
          <div className="mt-8 grid grid-cols-2 gap-8 border-b py-10 md:grid-cols-4">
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
        <ReportBody
          report={result}
          year={year}
          summary={summary}
          days={days}
          cutoff={cutoff}
          estimated={estimated}
          onSelectYear={selectYear}
        />
      )}
    </section>
  );
}

function ReportBody({
  report,
  year,
  summary,
  days,
  cutoff,
  estimated,
  onSelectYear,
}: {
  report: Report;
  year: number;
  summary: Report["yearSummary"];
  days: number;
  cutoff: number;
  estimated: boolean;
  onSelectYear: (year: number) => void;
}) {
  const profile = report.profile;
  const overall = report.overall;

  const totalSeconds = summary.reduce((sum, item) => sum + item.readingSeconds, 0);
  const totalHours = Math.round(totalSeconds / 3600);
  const readDaysCount = summary.filter(item => item.readingSeconds > 0).length;
  const finishedCount = profile?.finishedCount ?? report.finishedBooks.length;
  const topCategory = profile?.preferCategory?.[0]?.title ?? null;
  const avgMinutes = profile
    ? Math.round(profile.dayAverageReadTime / 60)
    : days > 0
      ? Math.round(totalSeconds / 60 / days)
      : 0;
  const compare = profile?.compare ?? null;
  const comparePercent = compare != null ? Math.round(Math.abs(compare) * 100) : 0;
  const longestStreak = getLongestStreak(summary);
  const noteCount = parseCount(profile?.readStat.find(item => item.stat === "笔记")?.counts);

  const facts = [
    profile?.readCount != null ? { label: "读过", value: `${profile.readCount} 本` } : null,
    finishedCount > 0 ? { label: "读完", value: `${finishedCount} 本` } : null,
    noteCount != null ? { label: "笔记", value: `${noteCount} 条` } : null,
    longestStreak > 0 ? { label: "最长连续", value: `${longestStreak} 天` } : null,
  ].filter((item): item is { label: string; value: string } => item !== null);

  return (
    <>
      {estimated && summary.length > 0 && (
        <p className="mt-5 text-sm text-muted-foreground">
          缺少逐日记录，时长按各书最近阅读日期汇总，仅供参考。
        </p>
      )}

      <header className="mt-9 max-w-3xl sm:mt-12">
        {totalSeconds > 0 ? (
          <p className="text-balance font-serif text-[1.55rem] leading-[1.75] tracking-[0.01em] sm:text-[2rem] sm:leading-[1.7]">
            {year} 年，你读了{" "}
            <span className="whitespace-nowrap">
              <span className="text-brand">{totalHours.toLocaleString("zh-CN")}</span> 小时
            </span>
            {finishedCount > 0 && (
              <>
                ，
                <span className="whitespace-nowrap">
                  读完 <span className="text-brand">{finishedCount}</span> 本
                </span>
              </>
            )}
            {topCategory && (
              <>
                ，
                <span className="whitespace-nowrap">
                  最爱读<span className="text-brand">{topCategory}</span>
                </span>
              </>
            )}
            。
          </p>
        ) : (
          <p className="text-balance font-serif text-[1.55rem] leading-[1.75] sm:text-[2rem]">
            {year} 年还没有留下阅读记录。
          </p>
        )}
        {totalSeconds > 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            {[
              `日均 ${avgMinutes} 分钟`,
              comparePercent > 0
                ? `较去年${compare != null && compare < 0 ? "少" : "多"}读 ${comparePercent}%`
                : null,
              `累计 ${readDaysCount} 天翻开书`,
            ]
              .filter(Boolean)
              .join("，")}
            。
          </p>
        )}
      </header>

      <ReadingStats summarys={summary} days={days} />

      <section className="mt-14" aria-label="年度热力图">
        <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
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

        {facts.length > 0 && (
          <dl className="mt-7 grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-4">
            {facts.map(fact => (
              <div key={fact.label} className="flex flex-col-reverse gap-1">
                <dt className="text-xs text-muted-foreground sm:text-sm">{fact.label}</dt>
                <dd className="text-lg font-semibold tabular-nums tracking-tight sm:text-xl">
                  {fact.value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {report.yearTotals.length > 1 && (
        <div className="mt-16 sm:mt-20">
          <YearCompare totals={report.yearTotals} year={year} onSelect={onSelectYear} />
        </div>
      )}

      {(report.finishedBooks.length > 0 || finishedCount > 0) && (
        <div className="mt-16 sm:mt-20">
          <FinishedBooks books={report.finishedBooks} totalCount={finishedCount} />
        </div>
      )}

      {profile && overall && (
        <>
          <div className="mt-16 sm:mt-20">
            <CategoryBars
              yearCategories={profile.preferCategory}
              overallCategories={overall.preferCategory}
              year={year}
            />
          </div>
          <div className="mt-16 sm:mt-20">
            <AuthorPicks authors={overall.preferAuthor} publishers={overall.preferPublisher} />
          </div>
          <DecadePanel overall={overall} />
        </>
      )}
    </>
  );
}

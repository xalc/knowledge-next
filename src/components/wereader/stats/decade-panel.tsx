import { readingDate } from "@/lib/wereader/calendar";
import type { ReadingProfile } from "@/lib/wereader/wr-db";
import { formatSecondsAsHours } from "./utils";
import ReadingClock from "./reading-clock";

export default function DecadePanel({ overall }: { overall: ReadingProfile }) {
  const register = overall.registTime > 0 ? readingDate(overall.registTime) : null;
  const registerLabel = register ? `${register.year()} 年 ${register.month() + 1} 月` : null;
  const noteCount = (() => {
    const entry = overall.readStat.find(item => item.stat === "笔记");
    const parsed = entry ? Number.parseInt(entry.counts.replace(/[^\d]/g, ""), 10) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : null;
  })();
  const hours = Math.round(overall.totalReadTime / 3600);
  const hasClock = overall.preferTime.length === 24 && overall.preferTime.some(value => value > 0);
  const readRate = overall.readRate;

  return (
    <section
      aria-label="十年阅读总览"
      className="mt-16 rounded-3xl bg-muted/60 p-6 sm:mt-20 sm:p-10 lg:p-12"
    >
      <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
        十年（{register ? `${register.year()}—${readingDate().year()}` : "全部"}）
      </h2>
      <p className="mt-4 max-w-3xl font-serif text-[1.35rem] leading-[1.8] sm:text-[1.6rem]">
        {registerLabel ? `从 ${registerLabel}起，` : ""}你在微信读书读过 {overall.readCount ?? "—"}{" "}
        本、读完 {overall.finishedCount ?? "—"} 本，累计 {hours.toLocaleString("zh-CN")} 小时、
        {overall.readDays.toLocaleString("zh-CN")} 天
        {noteCount != null ? `，留下 ${noteCount} 条笔记` : ""}。
      </p>

      <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:items-end lg:gap-16">
        {hasClock && (
          <ReadingClock
            preferTime={overall.preferTime}
            preferTimeWord={overall.preferTimeWord}
            tone="panel"
          />
        )}
        {readRate != null && (
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h3 className="text-sm font-medium">文字与听书</h3>
              <p className="text-xs tabular-nums text-muted-foreground">
                文字 {formatSecondsAsHours(overall.wrReadTime)} 小时，听书{" "}
                {formatSecondsAsHours(overall.wrListenTime)} 小时
              </p>
            </div>
            <div className="mt-4 flex h-2.5 overflow-hidden rounded-full bg-background" aria-hidden>
              <span className="h-full bg-brand" style={{ width: `${readRate}%` }} />
              <span className="h-full bg-brand/30" style={{ width: `${100 - readRate}%` }} />
            </div>
            <p className="mt-4 text-2xl font-semibold tabular-nums tracking-tight">
              {readRate}%
              <span className="ml-2 text-sm font-normal text-muted-foreground">
                是读文字，{100 - readRate}% 是听书
              </span>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

import { cn } from "@/lib/utils";
import { formatSecondsAsHours } from "./utils";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

// The gateway returns preferTime from 06:00 to next-day 05:00; reorder to 0–23.
function secondsAt(preferTime: number[], hour: number) {
  const index = (hour - 6 + 24) % 24;
  return Number(preferTime[index]) || 0;
}

export default function ReadingClock({
  preferTime,
  preferTimeWord,
  tone = "default",
}: {
  preferTime: number[];
  preferTimeWord?: string;
  tone?: "default" | "panel";
}) {
  const values = HOURS.map(hour => secondsAt(preferTime, hour));
  const max = Math.max(...values, 1);
  const peakHour = values.indexOf(Math.max(...values));
  const peakSeconds = values[peakHour] || 0;
  const mutedBar = tone === "panel" ? "bg-brand/30" : "bg-brand/25";

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium">阅读时钟</h3>
        <p className="text-xs tabular-nums text-muted-foreground sm:text-sm">
          {preferTimeWord ? `${preferTimeWord}，` : ""}峰值在 {peakHour} 点，累计{" "}
          {formatSecondsAsHours(peakSeconds)} 小时
        </p>
      </div>

      <div
        className="mt-5 flex h-24 items-end gap-[3px] sm:h-28 sm:gap-1.5"
        role="img"
        aria-label={`24 小时阅读分布，高峰在 ${peakHour} 点，约 ${formatSecondsAsHours(peakSeconds)} 小时`}
      >
        {values.map((seconds, hour) => (
          <span
            key={hour}
            className={cn(
              "flex-1 rounded-t-[3px] transition-colors",
              hour === peakHour ? "bg-brand" : mutedBar,
            )}
            style={{ height: `${Math.max(3, (seconds / max) * 100)}%` }}
          />
        ))}
      </div>
      <div
        className="mt-2 flex gap-[3px] text-[10px] tabular-nums text-muted-foreground sm:gap-1.5 sm:text-[11px]"
        aria-hidden
      >
        {HOURS.map(hour => (
          <span key={hour} className="flex-1 text-center">
            {hour % 6 === 0 ? hour : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

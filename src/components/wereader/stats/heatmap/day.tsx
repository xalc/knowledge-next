import { readingDate } from "@/lib/wereader/calendar";
import { useState } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { ReadingSummaryType } from "@/types/reading-summary";
import { cn } from "@/lib/utils";
import { getReadingLevel, getReadingText, getGridCellClasses } from "../utils";

export type HeatmapProps = {
  summarys: ReadingSummaryType[];
  year: number;
  lastSyncTime: number;
};

export const weekDayLabels = ["日", "一", "二", "三", "四", "五", "六"];

const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  month: "long",
  day: "numeric",
  weekday: "long",
});

export function Day({
  timestamp,
  seconds,
  maxSeconds,
  lastSyncTime,
  monthly = false,
}: {
  timestamp: number;
  seconds: number;
  maxSeconds: number;
  lastSyncTime: number;
  monthly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const date = new Date(timestamp * 1000);
  const level = getReadingLevel(seconds, maxSeconds);
  const label = dateFormatter.format(date) + " · " + Math.round(seconds / 60) + " 分钟";
  if (lastSyncTime > 0 && timestamp > lastSyncTime) {
    return <div className="aspect-square rounded-[3px] bg-muted/40" />;
  }

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          aria-label={label}
          tabIndex={readingDate(timestamp).date() === 1 ? 0 : -1}
          className={cn(
            "aspect-square hover:ring-1 hover:ring-foreground hover:ring-offset-1 hover:ring-offset-background",
            getGridCellClasses(level),
          )}
          onClick={event => {
            // Radix normally dismisses the tooltip on click, including touch taps.
            event.preventDefault();
            setOpen(true);
          }}
          onKeyDown={event => {
            const x = monthly ? 1 : 7;
            const y = monthly ? 7 : 1;
            const step = { ArrowLeft: -x, ArrowRight: x, ArrowUp: -y, ArrowDown: y }[event.key];
            if (!step) return;
            event.preventDefault();
            const days = Array.from(
              event.currentTarget.closest("[data-calendar]").querySelectorAll("button"),
            );
            days[days.indexOf(event.currentTarget) + step]?.focus();
          }}
        />
      </TooltipTrigger>
      <TooltipContent>
        <p>{label}</p>
        <p className="mt-1 opacity-80">{getReadingText(level)}</p>
      </TooltipContent>
    </Tooltip>
  );
}

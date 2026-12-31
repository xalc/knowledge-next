"use client";

import { readingDate } from "@/lib/wereader/calendar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { groupDataByMonth } from "../utils";
import { Day, type HeatmapProps, weekDayLabels } from "./day";
import { useFittedCellSize } from "./use-fitted-cell-size";

export default function MonthHeatmap({ summarys, year, lastSyncTime }: HeatmapProps) {
  const end = readingDate(lastSyncTime);
  const count = end.year() < year ? 12 : end.month() + 1;
  const months = groupDataByMonth(year).slice(0, count);
  const maxSeconds = summarys.reduce((max, item) => Math.max(max, item.readingSeconds), 0);
  const seconds = new Map(summarys.map(item => [Number(item.id), item.readingSeconds]));
  const [ref, cell] = useFittedCellSize<HTMLElement>(7, 0, 4, {
    min: 12,
    max: 22,
    initial: 19,
  });

  return (
    <TooltipProvider delayDuration={100}>
      {months.map((month, index) => (
        <section key={index} data-calendar ref={index === 0 ? ref : undefined}>
          <h3 className="mb-3 font-semibold">{index + 1} 月</h3>
          <div
            className="grid gap-1 text-center text-[11px] text-muted-foreground"
            style={{ gridTemplateColumns: `repeat(7, ${cell}px)` }}
          >
            {weekDayLabels.map(day => (
              <div key={day} className="mb-1">
                {day}
              </div>
            ))}
            {month.map((timestamp, dayIndex) => {
              if (!timestamp) return <div key={dayIndex} className="aspect-square" />;
              return (
                <Day
                  key={timestamp}
                  timestamp={timestamp}
                  seconds={seconds.get(timestamp) || 0}
                  maxSeconds={maxSeconds}
                  lastSyncTime={lastSyncTime}
                  monthly
                />
              );
            })}
          </div>
        </section>
      ))}
    </TooltipProvider>
  );
}

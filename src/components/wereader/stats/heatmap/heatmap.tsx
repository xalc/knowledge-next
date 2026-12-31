import { TooltipProvider } from "@/components/ui/tooltip";
import { getWeeksOfYear } from "../utils";
import { Day, type HeatmapProps, weekDayLabels } from "./day";

export default function Heatmap({ summarys, year, lastSyncTime }: HeatmapProps) {
  const maxSeconds = summarys.reduce((max, item) => Math.max(max, item.readingSeconds), 0);
  const seconds = new Map(summarys.map(item => [Number(item.id), item.readingSeconds]));
  const weeks = getWeeksOfYear(year);
  // Cap the grid so each 1fr track resolves to exactly 16px with 4px gaps (gap-1).
  // Fractional track widths make the cells snap to uneven pixel widths and read as blurry.
  const cellSize = 16;
  const gridWidth = 28 + weeks.length * (cellSize + 4);

  return (
    <TooltipProvider delayDuration={100}>
      <div
        className="grid items-end gap-1 text-xs text-muted-foreground"
        style={{
          gridTemplateColumns: `28px repeat(${weeks.length}, minmax(0, 1fr))`,
          maxWidth: gridWidth,
        }}
        data-calendar
      >
        <div className="grid grid-rows-[repeat(7,1fr)] gap-1 self-stretch pt-7">
          {weekDayLabels.map(day => (
            <div key={day} className="flex items-center leading-none">
              {day}
            </div>
          ))}
        </div>
        {weeks.map((week, index) => {
          const first = week.find(day => day?.date() === 1);
          return (
            <div key={index} className="grid grid-cols-1 gap-1">
              <div className="mb-2 h-4 whitespace-nowrap">{first && first.format("M月")}</div>
              {week.map((day, dayIndex) =>
                day ? (
                  <Day
                    key={day.unix()}
                    timestamp={day.unix()}
                    seconds={seconds.get(day.unix()) || 0}
                    maxSeconds={maxSeconds}
                    lastSyncTime={lastSyncTime}
                  />
                ) : (
                  <div key={dayIndex} className="aspect-square" />
                ),
              )}
            </div>
          );
        })}
      </div>
    </TooltipProvider>
  );
}

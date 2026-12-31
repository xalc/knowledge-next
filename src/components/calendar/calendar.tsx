"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

export type Holiday = {
  date: string;
  type: "holiday" | "adjusttowork";
  holidayname: string;
  highway_free: boolean;
};

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shortDate(key: string) {
  return Number(key.slice(5, 7)) + " 月 " + Number(key.slice(8)) + " 日";
}

function describe(record?: Holiday) {
  if (!record) return "未收录放假或调班安排";
  if (record.type === "adjusttowork") return record.holidayname + " · 上班";
  return record.holidayname + "放假" + (record.highway_free ? " · 高速免费" : "");
}

function holidayRanges(holidays: Holiday[]) {
  const ranges: { start: string; end: string; name: string }[] = [];
  for (const item of holidays
    .filter(h => h.type === "holiday")
    .sort((a, b) => a.date.localeCompare(b.date))) {
    const last = ranges.at(-1);
    if (
      last?.name === item.holidayname &&
      Date.parse(item.date) - Date.parse(last.end) === 86400000
    ) {
      last.end = item.date;
    } else {
      ranges.push({ start: item.date, end: item.date, name: item.holidayname });
    }
  }
  return ranges.map(({ start, end, name }) => {
    const label = (key: string) => Number(key.slice(5, 7)) + "/" + Number(key.slice(8));
    return {
      start,
      end,
      name,
      range: start === end ? label(start) : label(start) + " – " + label(end),
    };
  });
}

export function Calendar({
  holidays,
  year,
  today,
}: {
  holidays: Holiday[];
  year: number;
  today: string;
}) {
  const [selected, setSelected] = useState(year + "-01-01");
  const grid = useRef<HTMLDivElement>(null);
  const byDate = new Map(holidays.map(item => [item.date, item]));
  const ranges = holidayRanges(holidays);
  const currentYear = today.startsWith(year + "-");
  const weekday = weekdays[new Date(selected).getUTCDay()];

  function jump(key: string, block: ScrollLogicalPosition = "center") {
    const target = grid.current?.querySelector<HTMLButtonElement>(`button[data-date="${key}"]`);
    if (!target) return;
    setSelected(key);
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block });
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = steps[event.key as keyof typeof steps];
    if (!step) return;
    event.preventDefault();
    const next = new Date(day);
    next.setUTCDate(next.getUTCDate() + step);
    jump(dateKey(next), "nearest");
  }

  return (
    <div className="grid items-start lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-12 xl:gap-x-16">
      <aside className="sticky top-[72px] z-10 flex items-center justify-between gap-2 border-b bg-background py-4 lg:top-24 lg:mt-7 lg:block lg:border-0 lg:py-0">
        <div role="status" aria-atomic="true" className="lg:rounded-xl lg:bg-muted lg:p-5">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <time dateTime={selected} className="font-semibold tabular-nums lg:text-2xl">
              {shortDate(selected)}
            </time>
            <span className="text-sm text-muted-foreground">周{weekday}</span>
          </div>
          <p className="mt-1 text-sm leading-6 text-muted-foreground lg:mt-2">
            {describe(byDate.get(selected))}
          </p>
        </div>
        <label className="relative flex h-11 shrink-0 items-center gap-1 rounded-lg border px-3 text-sm focus-within:ring-2 focus-within:ring-ring lg:hidden">
          跳至
          <ChevronDown aria-hidden className="size-4" />
          <select
            aria-label="跳转到日期"
            className="absolute inset-0 w-full opacity-0"
            value=""
            onChange={event => jump(event.target.value)}
          >
            <option value="" disabled>
              跳转到日期
            </option>
            {currentYear && <option value={today}>今天</option>}
            <optgroup label="假期">
              {ranges.map(({ start, name, range }) => (
                <option key={start} value={start}>
                  {name} {range}
                </option>
              ))}
            </optgroup>
            <optgroup label="月份">
              {Array.from({ length: 12 }, (_, index) => (
                <option key={index} value={dateKey(new Date(Date.UTC(year, index, 1)))}>
                  {index + 1} 月
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <nav aria-label="假期速览" className="mt-6 hidden lg:block">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="font-semibold">假期速览</h2>
            {currentYear && (
              <button
                type="button"
                onClick={() => jump(today)}
                className="min-h-10 text-sm text-brand hover:underline"
              >
                回到今天
              </button>
            )}
          </div>
          {ranges.map(({ start, end, name, range }) => (
            <button
              type="button"
              key={start}
              className="flex min-h-11 w-full items-center justify-between gap-2 border-b py-2 text-left text-sm hover:text-brand aria-[current=date]:font-semibold aria-[current=date]:text-brand"
              aria-current={selected >= start && selected <= end ? "date" : undefined}
              onClick={() => jump(start)}
            >
              {name}
              <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                {range}
              </span>
            </button>
          ))}
        </nav>
      </aside>
      <div ref={grid} className="grid gap-x-8 gap-y-9 pt-7 sm:grid-cols-2 min-[1240px]:grid-cols-3">
        {Array.from({ length: 12 }, (_, month) => {
          const count = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
          const selectedMonth = Number(selected.slice(5, 7)) === month + 1;
          return (
            <section key={month} aria-label={month + 1 + " 月"}>
              <h2 className="mb-3 text-lg font-semibold">{month + 1} 月</h2>
              <div className="grid grid-cols-7 gap-y-1 text-center text-sm tabular-nums">
                {weekdays.map(day => (
                  <span key={day} aria-hidden className="mb-1 text-xs text-muted-foreground">
                    {day}
                  </span>
                ))}
                {Array.from({ length: count }, (_, index) => {
                  const day = new Date(Date.UTC(year, month, index + 1));
                  const key = dateKey(day);
                  const record = byDate.get(key);
                  const isRest = record?.type === "holiday";
                  const active = key === selected;
                  const dow = day.getUTCDay();
                  return (
                    <button
                      key={key}
                      type="button"
                      data-date={key}
                      style={index === 0 ? { gridColumnStart: dow + 1 } : undefined}
                      tabIndex={(selectedMonth ? active : index === 0) ? 0 : -1}
                      aria-label={`${shortDate(key)} 周${weekdays[dow]}${record ? " " + describe(record) : ""}`}
                      aria-current={key === today ? "date" : undefined}
                      title={record ? describe(record) : undefined}
                      aria-pressed={active}
                      className={cn(
                        "relative mx-px flex min-h-11 scroll-mt-28 flex-col items-center justify-center rounded-md font-medium hover:bg-accent focus-visible:-outline-offset-2 sm:min-h-10 lg:scroll-mt-4",
                        (dow === 0 || dow === 6) && "text-muted-foreground",
                        record &&
                          (isRest
                            ? "bg-brand/10 text-brand hover:bg-brand/20"
                            : "bg-blue-500/10 text-blue-700 hover:bg-blue-500/20 dark:text-blue-300"),
                        key === today && "font-bold underline underline-offset-2",
                        active && "ring-2 ring-inset ring-foreground",
                      )}
                      onClick={() => setSelected(key)}
                      onKeyDown={event => move(event, day)}
                    >
                      <time dateTime={key}>{index + 1}</time>
                      {record && (
                        <span className="flex gap-0.5 text-[11px] leading-3">
                          {isRest ? "休" : "班"}
                          {record.highway_free && (
                            <span className="text-emerald-700 dark:text-emerald-300">免</span>
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

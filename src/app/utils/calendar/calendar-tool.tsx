"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { getHolidayStats, type Holiday } from "@/lib/holidays";
import { ToolHeader } from "../tool-header";

export type CalendarView = "year" | "month";
export type YearHolidays = { year: number; holidays: Holiday[] };

const weekdays = ["日", "一", "二", "三", "四", "五", "六"];
const steps = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

type CalendarState = {
  year: number;
  view: CalendarView;
  selected: string;
};

function pad(value: number) {
  return String(value).padStart(2, "0");
}

function dateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function shortDate(key: string) {
  return Number(key.slice(5, 7)) + " 月 " + Number(key.slice(8)) + " 日";
}

const NO_RECORD = "未收录放假或调班安排";

function describe(record?: Holiday) {
  if (!record) return NO_RECORD;
  if (record.type === "adjusttowork") return record.holidayname + " · 上班";
  return record.holidayname + "放假" + (record.highway_free ? " · 高速免费" : "");
}

function calendarUrl({ year, view, selected }: CalendarState) {
  const search = new URLSearchParams();
  search.set("year", String(year));
  search.set("view", view);
  if (view === "month") search.set("month", String(Number(selected.slice(5, 7))));
  search.set("date", selected);
  return "/utils/calendar?" + search.toString();
}

function defaultSelection(year: number, view: CalendarView, month: number, today: string) {
  if (view === "month") {
    const prefix = `${year}-${pad(month)}`;
    return today.startsWith(`${prefix}-`) ? today : `${prefix}-01`;
  }
  return today.startsWith(`${year}-`) ? today : `${year}-01-01`;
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

function shiftDate(key: string, days: number) {
  return dateKey(new Date(Date.parse(key) + days * 86400000));
}

function shortMonthDay(key: string) {
  return Number(key.slice(5, 7)) + "/" + Number(key.slice(8));
}

function MonthStep({
  direction,
  disabled,
  onStep,
}: {
  direction: "prev" | "next";
  disabled: boolean;
  onStep: () => void;
}) {
  const label = direction === "prev" ? "上一月" : "下一月";
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      onClick={onStep}
      className="inline-flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-30"
    >
      {direction === "prev" ? (
        <ChevronLeft aria-hidden className="size-5" />
      ) : (
        <ChevronRight aria-hidden className="size-5" />
      )}
    </button>
  );
}

export function CalendarTool({
  years,
  today,
  initialYear,
  initialView = "year",
  initialMonth,
  initialDate,
}: {
  years: YearHolidays[];
  today: string;
  initialYear: number;
  initialView?: CalendarView;
  initialMonth?: number;
  initialDate?: string;
}) {
  const availableYears = years.map(item => item.year).sort((a, b) => a - b);
  const startYear = availableYears.includes(initialYear)
    ? initialYear
    : (availableYears[availableYears.length - 1] ?? initialYear);

  const [state, setState] = useState<CalendarState>(() => {
    const view = initialView;
    const month =
      initialMonth && initialMonth >= 1 && initialMonth <= 12
        ? initialMonth
        : today.startsWith(`${startYear}-`)
          ? Number(today.slice(5, 7))
          : 1;
    return {
      year: startYear,
      view,
      selected: initialDate ?? defaultSelection(startYear, view, month, today),
    };
  });

  const grid = useRef<HTMLDivElement>(null);
  const pendingFocus = useRef<{ key: string; block: ScrollLogicalPosition } | null>(null);
  const initialSelected = useRef(state.selected).current;
  const initialViewRef = useRef(state.view).current;

  const { year, view, selected } = state;
  const displayedMonth = view === "month" ? Number(selected.slice(5, 7)) : null;
  const monthNumber = displayedMonth ?? 1;
  const holidays = years.find(item => item.year === year)?.holidays ?? [];
  const byDate = new Map(holidays.map(item => [item.date, item]));
  const allByDate = new Map(years.flatMap(item => item.holidays).map(item => [item.date, item]));
  const ranges = holidayRanges(holidays);
  const monthPrefix = `${year}-${pad(monthNumber)}`;
  const monthDaysCount = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const monthFirstKey = `${monthPrefix}-01`;
  const monthLastKey = `${monthPrefix}-${pad(monthDaysCount)}`;
  const monthHolidays = holidays.filter(item => item.date.startsWith(monthPrefix));
  const monthHolidayDays = monthHolidays.filter(item => item.type === "holiday").length;
  const monthFreeDays = monthHolidays.filter(
    item => item.type === "holiday" && item.highway_free,
  ).length;
  const monthAdjustDays = monthHolidays.filter(item => item.type === "adjusttowork").length;
  const monthSummary = [
    monthHolidayDays > 0 && `放假 ${monthHolidayDays} 天`,
    monthFreeDays > 0 && `高速免费 ${monthFreeDays} 天`,
    monthAdjustDays > 0 && `调班 ${monthAdjustDays} 天`,
  ]
    .filter(Boolean)
    .join(" · ");
  const monthItems = [
    ...ranges
      .filter(range => range.end >= monthFirstKey && range.start <= monthLastKey)
      .map(range => {
        const start = range.start < monthFirstKey ? monthFirstKey : range.start;
        const end = range.end > monthLastKey ? monthLastKey : range.end;
        const days = Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
        const detail =
          days > 1
            ? `${shortMonthDay(start)} – ${shortMonthDay(end)} · ${days} 天`
            : `${shortMonthDay(start)} 周${weekdays[new Date(start).getUTCDay()]}`;
        return { key: start, start, end, name: range.name, detail };
      }),
    ...monthHolidays
      .filter(item => item.type === "adjusttowork")
      .map(item => {
        const detail = `${shortMonthDay(item.date)} 周${weekdays[new Date(item.date).getUTCDay()]}`;
        return { key: item.date, start: item.date, end: item.date, name: item.holidayname, detail };
      }),
  ].sort((a, b) => a.start.localeCompare(b.start));
  const monthMarks = Array.from({ length: 12 }, (_, index) => {
    const prefix = `${year}-${pad(index + 1)}`;
    const list = holidays.filter(item => item.date.startsWith(prefix));
    if (list.some(item => item.type === "holiday")) {
      return { month: index + 1, mark: "rest" as const };
    }
    if (list.some(item => item.type === "adjusttowork")) {
      return { month: index + 1, mark: "adjust" as const };
    }
    return { month: index + 1, mark: null };
  });
  const firstDow = new Date(Date.UTC(year, monthNumber - 1, 1)).getUTCDay();
  const monthRowCount = Math.ceil((firstDow + monthDaysCount) / 7);
  const monthCells = Array.from({ length: monthRowCount * 7 }, (_, index) => {
    const day = new Date(Date.UTC(year, monthNumber - 1, 1 - firstDow + index));
    const key = dateKey(day);
    return { day, key, inMonth: day.getUTCMonth() === monthNumber - 1 };
  });
  const todayYear = Number(today.slice(0, 4));
  const todayMonth = Number(today.slice(5, 7));
  const currentYear = today.startsWith(`${year}-`);
  const todayAvailable = availableYears.includes(todayYear);
  const todayVisible = currentYear && (displayedMonth === null || displayedMonth === todayMonth);
  const weekday = weekdays[new Date(selected).getUTCDay()];
  const { holidayDays, highwayFreeDays } = getHolidayStats(holidays);
  const selectedRecord = byDate.get(selected);
  const nextHoliday = (() => {
    let next: Holiday | null = null;
    for (const item of years) {
      for (const record of item.holidays) {
        if (record.type !== "holiday" || record.date <= selected) continue;
        if (!next || record.date < next.date) next = record;
      }
    }
    if (!next) return null;
    return {
      name: next.holidayname,
      days: Math.round((Date.parse(next.date) - Date.parse(selected)) / 86400000),
    };
  })();
  const detail = selectedRecord
    ? describe(selectedRecord)
    : nextHoliday
      ? `距${nextHoliday.name}还有 ${nextHoliday.days} 天`
      : NO_RECORD;

  function commit(next: CalendarState, focus?: { key: string; block: ScrollLogicalPosition }) {
    if (focus) pendingFocus.current = focus;
    setState(next);
    window.history.replaceState(null, "", calendarUrl(next));
  }

  useEffect(() => {
    if (initialSelected !== today) return;
    const target = grid.current?.querySelector<HTMLButtonElement>(`button[data-date="${today}"]`);
    target?.scrollIntoView({ block: initialViewRef === "year" ? "center" : "nearest" });
  }, [initialSelected, initialViewRef, today]);

  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending) return;
    pendingFocus.current = null;
    const target = grid.current?.querySelector<HTMLButtonElement>(
      `button[data-date="${pending.key}"]`,
    );
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: pending.block });
  }, [state]);

  function jump(key: string, block: ScrollLogicalPosition = "center") {
    const target = grid.current?.querySelector<HTMLButtonElement>(`button[data-date="${key}"]`);
    if (!target) return;
    commit({ ...state, selected: key }, { key, block });
  }

  function switchYear(nextYear: number) {
    if (nextYear === year) return;
    if (view === "month") {
      const month = displayedMonth ?? 1;
      const nextSelected =
        nextYear === todayYear && month === todayMonth ? today : `${nextYear}-${pad(month)}-01`;
      commit({ year: nextYear, view, selected: nextSelected });
      return;
    }
    commit({
      year: nextYear,
      view,
      selected: defaultSelection(nextYear, view, 1, today),
    });
  }

  function switchView(nextView: CalendarView) {
    if (nextView === view) return;
    commit({ ...state, view: nextView });
  }

  function canStepMonth(direction: -1 | 1) {
    if (displayedMonth === null) return false;
    let nextMonth = displayedMonth + direction;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    return availableYears.includes(nextYear);
  }

  function stepMonth(direction: -1 | 1) {
    if (displayedMonth === null) return;
    let nextMonth = displayedMonth + direction;
    let nextYear = year;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    if (!availableYears.includes(nextYear)) return;
    const nextSelected =
      nextYear === todayYear && nextMonth === todayMonth
        ? today
        : `${nextYear}-${pad(nextMonth)}-01`;
    commit({ year: nextYear, view: "month", selected: nextSelected });
  }

  function move(event: KeyboardEvent<HTMLButtonElement>, day: Date) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const step = steps[event.key as keyof typeof steps];
    if (!step) return;
    event.preventDefault();
    const next = new Date(day);
    next.setUTCDate(next.getUTCDate() + step);
    const nextKey = dateKey(next);
    const nextYear = Number(nextKey.slice(0, 4));
    const nextMonth = Number(nextKey.slice(5, 7));
    if (displayedMonth !== null && (nextYear !== year || nextMonth !== displayedMonth)) {
      if (!availableYears.includes(nextYear)) return;
      commit(
        { year: nextYear, view: "month", selected: nextKey },
        { key: nextKey, block: "nearest" },
      );
      return;
    }
    jump(nextKey, "nearest");
  }

  function selectMonth(target: number) {
    if (target === monthNumber) return;
    const nextSelected =
      year === todayYear && target === todayMonth ? today : `${year}-${pad(target)}-01`;
    commit({ year, view: "month", selected: nextSelected });
  }

  function selectCell(key: string) {
    const targetYear = Number(key.slice(0, 4));
    const targetMonth = Number(key.slice(5, 7));
    if (targetYear !== year || targetMonth !== monthNumber) {
      if (!availableYears.includes(targetYear)) return;
      commit({ year: targetYear, view: "month", selected: key });
      return;
    }
    commit({ ...state, selected: key });
  }

  function handleSelect(value: string) {
    if (!value) return;
    const targetYear = Number(value.slice(0, 4));
    const targetMonth = Number(value.slice(5, 7));
    if (targetYear !== year || (displayedMonth !== null && targetMonth !== displayedMonth)) {
      commit(
        {
          year: targetYear,
          view: displayedMonth === null ? "year" : "month",
          selected: value,
        },
        { key: value, block: "nearest" },
      );
      return;
    }
    jump(value);
  }

  function goToHoliday(start: string) {
    if (view === "month") {
      commit({
        year: Number(start.slice(0, 4)),
        view: "month",
        selected: start,
      });
      return;
    }
    jump(start);
  }

  function goToToday() {
    if (!todayAvailable) return;
    if (todayVisible) {
      jump(today);
      return;
    }
    const next: CalendarState =
      view === "month"
        ? { year: todayYear, view: "month", selected: today }
        : { year: todayYear, view: "year", selected: today };
    commit(next, { key: today, block: view === "year" ? "center" : "nearest" });
  }

  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <ToolHeader title={`${year} 年节假日日历`}>
        本站收录 {holidayDays} 天假期，其中 {highwayFreeDays} 天高速免费。
      </ToolHeader>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <nav
            aria-label="选择年份"
            className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1"
          >
            {availableYears.map(itemYear => (
              <button
                type="button"
                key={itemYear}
                aria-pressed={itemYear === year}
                onClick={() => switchYear(itemYear)}
                className={cn(
                  "rounded-md px-5 py-2.5 text-sm transition-colors",
                  itemYear === year
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {itemYear}
              </button>
            ))}
          </nav>
          <nav aria-label="切换视图" className="inline-flex gap-1 rounded-lg bg-muted p-1">
            <button
              type="button"
              aria-pressed={view === "year"}
              onClick={() => switchView("year")}
              className={cn(
                "rounded-md px-4 py-2.5 text-sm transition-colors",
                view === "year"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              年视图
            </button>
            <button
              type="button"
              aria-pressed={view === "month"}
              onClick={() => switchView("month")}
              className={cn(
                "rounded-md px-4 py-2.5 text-sm transition-colors",
                view === "month"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              月视图
            </button>
          </nav>
        </div>
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-muted-foreground sm:gap-x-6">
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-brand" />
            放假
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="size-2.5 rounded-full bg-foreground/35" />
            调班
          </li>
          <li className="flex items-center gap-1.5">
            <span aria-hidden className="font-semibold text-emerald-700 dark:text-emerald-300">
              免
            </span>
            高速免费
          </li>
        </ul>
      </div>
      <div className="grid items-start lg:grid-cols-[14rem_minmax(0,1fr)] lg:gap-x-12 xl:gap-x-16">
        <aside className="sticky top-[72px] z-10 flex items-center justify-between gap-2 border-b bg-background py-4 lg:top-24 lg:mt-7 lg:block lg:border-0 lg:py-0">
          <div role="status" aria-atomic="true" className="lg:rounded-xl lg:bg-muted lg:p-5">
            <div className="flex flex-wrap items-baseline gap-x-2">
              <time dateTime={selected} className="font-semibold tabular-nums lg:text-2xl">
                {shortDate(selected)}
              </time>
              <span className="text-sm text-muted-foreground">周{weekday}</span>
            </div>
            <p className="mt-1 text-sm leading-6 text-muted-foreground lg:mt-2">{detail}</p>
          </div>
          <label className="relative flex h-11 shrink-0 items-center gap-1 rounded-lg border px-3 text-sm focus-within:ring-2 focus-within:ring-ring lg:hidden">
            跳至
            <ChevronDown aria-hidden className="size-4" />
            <select
              aria-label="跳转到日期"
              className="absolute inset-0 w-full opacity-0"
              value=""
              onChange={event => handleSelect(event.target.value)}
            >
              <option value="" disabled>
                跳转到日期
              </option>
              {todayAvailable && <option value={today}>今天</option>}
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
              {todayVisible || todayAvailable ? (
                <button
                  type="button"
                  onClick={goToToday}
                  className="min-h-10 text-sm text-brand hover:underline"
                >
                  回到今天
                </button>
              ) : null}
            </div>
            {ranges.map(({ start, end, name, range }) => (
              <button
                type="button"
                key={start}
                className="flex min-h-11 w-full items-center justify-between gap-2 py-2.5 text-left text-sm transition-colors hover:text-brand aria-[current=date]:font-semibold aria-[current=date]:text-brand"
                aria-current={selected >= start && selected <= end ? "date" : undefined}
                onClick={() => goToHoliday(start)}
              >
                {name}
                <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                  {range}
                </span>
              </button>
            ))}
          </nav>
          {view === "month" && (
            <section aria-label="本月安排" className="mt-6 hidden lg:block">
              <h2 className="mb-2 font-semibold">本月安排</h2>
              {monthItems.length > 0 ? (
                monthItems.map(item => (
                  <button
                    type="button"
                    key={item.key}
                    onClick={() => jump(item.key, "nearest")}
                    aria-current={
                      selected >= item.start && selected <= item.end ? "date" : undefined
                    }
                    className="flex min-h-11 w-full items-center justify-between gap-2 py-2.5 text-left text-sm transition-colors hover:text-brand aria-[current=date]:font-semibold aria-[current=date]:text-brand"
                  >
                    {item.name}
                    <span className="shrink-0 text-[13px] tabular-nums text-muted-foreground">
                      {item.detail}
                    </span>
                  </button>
                ))
              ) : (
                <p className="py-2 text-sm text-muted-foreground">本月没有放假或调班安排</p>
              )}
            </section>
          )}
        </aside>
        <div ref={grid} className="pt-7">
          {view === "year" ? (
            <div className="grid gap-x-8 gap-y-9 sm:grid-cols-2 min-[1240px]:grid-cols-3">
              {Array.from({ length: 12 }, (_, monthIndex) => {
                const count = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
                const selectedMonth = Number(selected.slice(5, 7)) === monthIndex + 1;
                return (
                  <section key={monthIndex} aria-label={monthIndex + 1 + " 月"}>
                    <h2 className="mb-3 text-lg font-semibold">{monthIndex + 1} 月</h2>
                    <div className="grid grid-cols-7 gap-y-1 text-center text-sm tabular-nums">
                      {weekdays.map(day => (
                        <span key={day} aria-hidden className="mb-1 text-xs text-muted-foreground">
                          {day}
                        </span>
                      ))}
                      {Array.from({ length: count }, (_, index) => {
                        const day = new Date(Date.UTC(year, monthIndex, index + 1));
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
                                  : "bg-muted text-foreground/75 hover:bg-foreground/10"),
                            )}
                            onClick={() => commit({ ...state, selected: key })}
                            onKeyDown={event => move(event, day)}
                          >
                            <time
                              dateTime={key}
                              className={cn(
                                "inline-flex size-6 items-center justify-center rounded-full tabular-nums",
                                active
                                  ? "bg-foreground font-semibold text-background"
                                  : key === today && "font-semibold text-brand ring-2 ring-brand",
                                active &&
                                  key === today &&
                                  "ring-2 ring-brand ring-offset-2 ring-offset-background",
                              )}
                            >
                              {index + 1}
                            </time>
                            {record && (
                              <span className="flex gap-1 text-xs leading-3">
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
          ) : (
            <section aria-label={`${year} 年 ${monthNumber} 月`}>
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">
                    {year} 年 {monthNumber} 月
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {monthSummary || "本月没有放假或调班安排"}
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <MonthStep
                    direction="prev"
                    disabled={!canStepMonth(-1)}
                    onStep={() => stepMonth(-1)}
                  />
                  <MonthStep
                    direction="next"
                    disabled={!canStepMonth(1)}
                    onStep={() => stepMonth(1)}
                  />
                </div>
              </div>
              <div
                role="group"
                aria-label="选择月份"
                className="mt-4 grid grid-cols-6 gap-1 sm:grid-cols-12"
              >
                {monthMarks.map(mark => (
                  <button
                    key={mark.month}
                    type="button"
                    aria-pressed={mark.month === monthNumber}
                    aria-label={`${mark.month} 月`}
                    onClick={() => selectMonth(mark.month)}
                    className={cn(
                      "flex h-9 items-center justify-center gap-1 rounded-md text-sm tabular-nums transition-colors",
                      mark.month === monthNumber
                        ? "bg-primary font-semibold text-primary-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                  >
                    {mark.month} 月
                    {mark.mark && (
                      <span
                        aria-hidden
                        className={cn(
                          "size-1.5 rounded-full",
                          mark.month === monthNumber
                            ? "bg-primary-foreground/80"
                            : mark.mark === "rest"
                              ? "bg-brand"
                              : "bg-foreground/35",
                        )}
                      />
                    )}
                  </button>
                ))}
              </div>
              <div className="mt-5 grid grid-cols-7 text-xs font-medium tabular-nums text-muted-foreground">
                {weekdays.map(day => (
                  <span key={day} aria-hidden className="px-1.5 pb-2 sm:px-2">
                    {day}
                  </span>
                ))}
              </div>
              <div className="grid grid-cols-7 overflow-hidden rounded-xl text-sm tabular-nums">
                {monthCells.map(({ day, key, inMonth }) => {
                  const record = inMonth ? byDate.get(key) : undefined;
                  const isRest = record?.type === "holiday";
                  const active = key === selected;
                  const dow = day.getUTCDay();
                  const number = day.getUTCDate();
                  const previous = record ? allByDate.get(shiftDate(key, -1)) : undefined;
                  const following = record ? allByDate.get(shiftDate(key, 1)) : undefined;
                  const samePrev =
                    !!record &&
                    isRest &&
                    previous?.type === "holiday" &&
                    previous.holidayname === record.holidayname;
                  const sameNext =
                    !!record &&
                    isRest &&
                    following?.type === "holiday" &&
                    following.holidayname === record.holidayname;
                  const showName = !!record && (!isRest || !samePrev || number === 1);
                  const showFree =
                    !!record?.highway_free && (!isRest || !sameNext || number === monthDaysCount);
                  const rounding = !record
                    ? ""
                    : !isRest
                      ? "rounded-lg"
                      : samePrev && sameNext
                        ? ""
                        : samePrev
                          ? "rounded-r-lg"
                          : sameNext
                            ? "rounded-l-lg"
                            : "rounded-lg";
                  const disabled = !inMonth && !availableYears.includes(Number(key.slice(0, 4)));
                  return (
                    <button
                      key={key}
                      type="button"
                      data-date={key}
                      disabled={disabled}
                      tabIndex={active ? 0 : -1}
                      aria-label={`${shortDate(key)} 周${weekdays[dow]}${record ? " " + describe(record) : ""}`}
                      aria-current={key === today ? "date" : undefined}
                      title={record ? describe(record) : undefined}
                      aria-pressed={active}
                      className={cn(
                        "relative flex min-h-[4.25rem] scroll-mt-28 flex-col items-start p-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring sm:min-h-[5rem] sm:p-2 lg:min-h-[5.25rem] lg:scroll-mt-6",
                        (dow === 0 || dow === 6) && "bg-muted/40",
                        !inMonth &&
                          "text-muted-foreground/50 hover:bg-accent/60 disabled:pointer-events-none disabled:opacity-40",
                        inMonth && "hover:bg-accent",
                        record &&
                          (isRest
                            ? "bg-brand/10 text-brand hover:bg-brand/20"
                            : "bg-muted text-foreground/75 hover:bg-foreground/10"),
                        rounding,
                      )}
                      onClick={() => selectCell(key)}
                      onKeyDown={event => move(event, day)}
                    >
                      <time
                        dateTime={key}
                        className={cn(
                          "inline-flex size-8 items-center justify-center rounded-full text-base tabular-nums sm:text-lg",
                          active
                            ? "bg-foreground font-semibold text-background"
                            : key === today
                              ? "font-semibold text-brand ring-2 ring-brand"
                              : "font-medium",
                          active &&
                            key === today &&
                            "ring-2 ring-brand ring-offset-2 ring-offset-background",
                        )}
                      >
                        {number}
                      </time>
                      {record && (
                        <>
                          <span className="mt-auto hidden w-full items-center gap-1 text-[13px] leading-tight sm:flex">
                            {showName && (
                              <span
                                className={cn(
                                  "truncate",
                                  isRest ? "text-brand" : "text-muted-foreground",
                                )}
                              >
                                {record.holidayname}
                              </span>
                            )}
                            {showFree && (
                              <span className="shrink-0 text-emerald-700 dark:text-emerald-300">
                                免
                              </span>
                            )}
                          </span>
                          <span className="mt-auto flex items-center gap-1 text-xs leading-tight sm:hidden">
                            {showName && (
                              <span
                                className={cn(
                                  isRest ? "font-medium text-brand" : "text-muted-foreground",
                                )}
                              >
                                {isRest ? "休" : "班"}
                              </span>
                            )}
                            {showFree && (
                              <span className="text-emerald-700 dark:text-emerald-300">免</span>
                            )}
                          </span>
                        </>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

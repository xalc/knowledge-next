import clsx from "clsx";
import { readingYearStart } from "@/lib/wereader/calendar";

export function getWeeksOfYear(year: number) {
  const start = readingYearStart(year);
  const days = start.isLeapYear() ? 366 : 365;
  const offset = start.day();
  return Array.from({ length: Math.ceil((offset + days) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const index = week * 7 + weekday - offset;
      return index < 0 || index >= days ? null : start.clone().add(index, "days");
    }),
  );
}

export function groupDataByMonth(year: number) {
  return Array.from({ length: 12 }, (_, month) => {
    const start = readingYearStart(year).month(month);
    const offset = start.day();
    return Array.from({ length: offset + start.daysInMonth() }, (_, index) =>
      index < offset
        ? null
        : start
            .clone()
            .add(index - offset, "days")
            .unix(),
    );
  });
}

export const getReadingLevel = (value: number, maxValue: number) => {
  const percentage = (value / maxValue) * 100;
  if (percentage === 0) return 0;
  if (percentage <= 20) return 1;
  if (percentage <= 40) return 2;
  if (percentage <= 60) return 3;
  if (percentage <= 80) return 4;
  if (percentage <= 100) return 5;
  return 0;
};

export const getReadingText = (level: number) => {
  return ["未阅读", "短时阅读", "适度阅读", "良好阅读", "深度阅读", "专注阅读"][level];
};

export const getGridCellFillClasses = (level: number) =>
  clsx(
    [
      "fill-muted",
      "fill-brand/20",
      "fill-brand/40",
      "fill-brand/60",
      "fill-brand/80",
      "fill-brand",
    ][level],
  );

export function getLongestStreak(summarys: { id: string; readingSeconds: number }[]) {
  const days = summarys
    .filter(item => item.readingSeconds > 0)
    .map(item => Number(item.id))
    .filter(value => Number.isFinite(value))
    .sort((a, b) => a - b);

  let longest = 0;
  let current = 0;
  let previous: number | null = null;

  for (const day of days) {
    if (previous !== null && day - previous === 86400) {
      current += 1;
    } else {
      current = 1;
    }
    longest = Math.max(longest, current);
    previous = day;
  }

  return longest;
}

export function formatSecondsAsHours(seconds: number) {
  return Math.round(seconds / 3600).toLocaleString("zh-CN");
}

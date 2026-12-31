import { CalendarTool, type CalendarView, type YearHolidays } from "./calendar-tool";
import type { Holiday } from "@/lib/holidays";
import fs from "fs/promises";
import path from "path";

export const metadata = { title: "节假日日历" };

const HOLIDAY_DIR = path.join(process.cwd(), "public", "holidays");
const PUBLIC_DIR = path.join(process.cwd(), "public");

function parseYear(value: string | undefined): number | null {
  if (!value) return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  return year;
}

function parseMonth(value: string | undefined): number | null {
  if (!value) return null;
  const month = Number(value);
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  return month;
}

function parseDateParam(
  value: string | undefined,
  year: number,
  month?: number,
): string | undefined {
  if (!value) return undefined;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (y !== year) return undefined;
  if (month && m !== month) return undefined;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return undefined;
  return value;
}

async function getAvailableYears(): Promise<number[]> {
  const yearSet = new Set<number>();
  const scanDirs = [HOLIDAY_DIR, PUBLIC_DIR];

  for (const dir of scanDirs) {
    try {
      const files = await fs.readdir(dir);
      for (const file of files) {
        const match = file.match(/^(\d{4})\.json$/);
        if (!match) continue;
        yearSet.add(Number(match[1]));
      }
    } catch {
      // Ignore missing directories and continue scanning.
    }
  }

  return Array.from(yearSet).sort((a, b) => a - b);
}

async function readHolidayFileByYear(year: number): Promise<string> {
  const candidates = [
    path.join(HOLIDAY_DIR, `${year}.json`),
    path.join(PUBLIC_DIR, `${year}.json`),
  ];

  for (const filePath of candidates) {
    try {
      return await fs.readFile(filePath, "utf-8");
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
        throw error;
      }
    }
  }

  throw new Error(`Holiday file ${year}.json not found in /public or /public/holidays`);
}

async function getCalendarData() {
  const availableYears = await getAvailableYears();

  if (availableYears.length === 0) {
    throw new Error("No holiday JSON file found in public directory");
  }

  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Shanghai" }).format(new Date());
  const currentYear = Number(today.slice(0, 4));
  const defaultYear = availableYears.includes(currentYear)
    ? currentYear
    : availableYears[availableYears.length - 1];
  const years = await Promise.all(
    availableYears.map(async itemYear => ({
      year: itemYear,
      holidays: JSON.parse(await readHolidayFileByYear(itemYear)) as Holiday[],
    })),
  );
  return { years: years satisfies YearHolidays[], availableYears, defaultYear, today };
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; view?: string; month?: string; date?: string }>;
}) {
  const {
    year: yearParam,
    view: viewParam,
    month: monthParam,
    date: dateParam,
  } = await searchParams;
  const { years, availableYears, defaultYear, today } = await getCalendarData();
  const requestedYear = parseYear(yearParam);
  const year =
    requestedYear && availableYears.includes(requestedYear) ? requestedYear : defaultYear;
  const view: CalendarView = viewParam === "year" ? "year" : "month";
  const defaultMonth = today.startsWith(`${year}-`) ? Number(today.slice(5, 7)) : 1;
  const month = view === "month" ? (parseMonth(monthParam) ?? defaultMonth) : undefined;
  const date = parseDateParam(dateParam, year, month);

  return (
    <CalendarTool
      years={years}
      today={today}
      initialYear={year}
      initialView={view}
      initialMonth={month}
      initialDate={date}
    />
  );
}

import { Calendar } from "@/components/calendar/calendar";
import { ToolHeader } from "../tool-header";
import fs from "fs/promises";
import path from "path";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Holiday = {
  date: string;
  type: string;
  holidayname: string;
  highway_free: boolean;
};

const HOLIDAY_DIR = path.join(process.cwd(), "public", "holidays");
const PUBLIC_DIR = path.join(process.cwd(), "public");

function parseYear(value: string | undefined): number | null {
  if (!value) return null;
  const year = Number(value);
  if (!Number.isInteger(year) || year < 2000 || year > 2100) return null;
  return year;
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

async function getHolidays(yearParam?: string) {
  const availableYears = await getAvailableYears();

  if (availableYears.length === 0) {
    throw new Error("No holiday JSON file found in public directory");
  }

  const currentYear = new Date().getFullYear();
  const requestedYear = parseYear(yearParam);
  const defaultYear = availableYears.includes(currentYear)
    ? currentYear
    : availableYears[availableYears.length - 1];
  const year =
    requestedYear && availableYears.includes(requestedYear) ? requestedYear : defaultYear;

  const jsonData = await readHolidayFileByYear(year);
  const holidays = JSON.parse(jsonData) as Holiday[];
  return { holidays, year, availableYears };
}

export default async function CalendarPage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string }>;
}) {
  const { year: yearParam } = await searchParams;
  const { holidays, year, availableYears } = await getHolidays(yearParam);
  const highwayFreeDays = holidays.filter(
    item => item.type === "holiday" && item.highway_free,
  ).length;
  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <ToolHeader title={`${year} 年节假日日历`}>
        查看调休和放假安排，全年高速免费通行 {highwayFreeDays} 天。
      </ToolHeader>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-5">
        <nav aria-label="选择年份" className="inline-flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {availableYears.map(itemYear => (
            <Link
              key={itemYear}
              href={`/utils/calendar?year=${itemYear}`}
              aria-current={itemYear === year ? "page" : undefined}
              className={cn(
                "rounded-md px-5 py-2.5 text-sm transition-colors",
                itemYear === year
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {itemYear}
            </Link>
          ))}
        </nav>
        <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
          <li>
            <span className="mr-1 font-semibold text-red-500 dark:text-red-400">休</span>法定节假日
          </li>
          <li>
            <span className="mr-1 font-semibold text-blue-500 dark:text-blue-400">班</span>调整上班
          </li>
          <li>
            <span className="mr-1 font-semibold text-green-500 dark:text-green-400">免</span>
            高速免费
          </li>
        </ul>
      </div>
      <Calendar holidays={holidays} year={year} />
    </div>
  );
}

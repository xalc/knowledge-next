import { readdirSync, readFileSync } from "fs";
import path from "path";
import { describe, expect, it } from "vitest";
import { getHolidayStats, type Holiday } from "@/lib/holidays";

const HOLIDAY_DIR = path.join(process.cwd(), "public", "holidays");
const YEARS = readdirSync(HOLIDAY_DIR)
  .map(file => file.match(/^(\d{4})\.json$/)?.[1])
  .filter((year): year is string => Boolean(year))
  .map(Number)
  .sort((a, b) => a - b);

const DAY = 86400000;
const dayOf = (date: string) => Date.parse(date + "T00:00:00Z");
const FREE_FESTIVALS = ["春节", "清明节", "劳动节", "国庆节"];

function readYear(year: number): Holiday[] {
  return JSON.parse(readFileSync(path.join(HOLIDAY_DIR, `${year}.json`), "utf8")) as Holiday[];
}

function summarize(holidays: Holiday[]) {
  const ranges: {
    name: string;
    start: string;
    end: string;
    days: number;
    highway_free: boolean;
  }[] = [];
  const sorted = holidays
    .filter(item => item.type === "holiday")
    .sort((a, b) => a.date.localeCompare(b.date));
  for (const item of sorted) {
    const last = ranges.at(-1);
    if (last?.name === item.holidayname && dayOf(item.date) - dayOf(last.end) === DAY) {
      last.end = item.date;
      last.days += 1;
    } else {
      ranges.push({
        name: item.holidayname,
        start: item.date,
        end: item.date,
        days: 1,
        highway_free: item.highway_free,
      });
    }
  }
  return ranges;
}

describe("节假日数据", () => {
  it("至少收录 2025 至 2027 年", () => {
    expect(YEARS).toEqual(expect.arrayContaining([2025, 2026, 2027]));
  });

  it.each(YEARS)("%i 年数据字段、日期与调班规则合法", year => {
    const holidays = readYear(year);
    expect(holidays.length).toBeGreaterThan(0);
    const dates = new Set<string>();

    for (const item of holidays) {
      expect(item.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(item.date.slice(0, 4)).toBe(String(year));
      expect(new Date(item.date + "T00:00:00Z").toISOString().slice(0, 10)).toBe(item.date);
      expect(["holiday", "adjusttowork"]).toContain(item.type);
      expect(item.holidayname.trim()).not.toBe("");
      expect(typeof item.highway_free).toBe("boolean");
      expect(dates.has(item.date)).toBe(false);
      dates.add(item.date);
    }

    const groups = new Map<string, Holiday[]>();
    for (const item of holidays.filter(entry => entry.type === "holiday")) {
      groups.set(item.holidayname, [...(groups.get(item.holidayname) ?? []), item]);
    }

    // 同一节日的假期逐日连续，高速免费只发生在四个免费节日且标记一致
    for (const [name, group] of groups) {
      const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date));
      for (let i = 1; i < sorted.length; i++) {
        expect(dayOf(sorted[i].date) - dayOf(sorted[i - 1].date)).toBe(DAY);
      }
      const isFreeFestival = FREE_FESTIVALS.some(festival => name.includes(festival));
      expect(sorted[0].highway_free, `${name} 高速免费标记`).toBe(isFreeFestival);
      expect(sorted.every(item => item.highway_free === sorted[0].highway_free)).toBe(true);
    }

    // 调班日应落在周末，命名对应一个已有节日，且紧邻该节日的假期
    for (const item of holidays.filter(entry => entry.type === "adjusttowork")) {
      const dow = new Date(item.date + "T00:00:00Z").getUTCDay();
      expect([0, 6], `${item.date} 应为周末`).toContain(dow);
      expect(dates.has(item.date)).toBe(true);
      expect(item.holidayname.endsWith("调班")).toBe(true);
      expect(item.highway_free).toBe(false);
      const festival = item.holidayname.slice(0, -2);
      const festivalDays = groups.get(festival);
      expect(festivalDays, `${item.holidayname} 应对应已有节日`).toBeDefined();
      const gap = Math.min(
        ...(festivalDays ?? []).map(day => Math.abs(dayOf(day.date) - dayOf(item.date))),
      );
      expect(gap, `${item.date} 应靠近 ${festival}`).toBeLessThanOrEqual(7 * DAY);
    }
  });
});

describe("2027 年节假日安排", () => {
  const holidays = readYear(2027);

  it("与国务院办公厅 2027 年节假日通知一致", () => {
    expect(summarize(holidays)).toEqual([
      { name: "元旦", start: "2027-01-01", end: "2027-01-03", days: 3, highway_free: false },
      { name: "春节", start: "2027-02-05", end: "2027-02-13", days: 9, highway_free: true },
      { name: "清明节", start: "2027-04-03", end: "2027-04-05", days: 3, highway_free: true },
      { name: "劳动节", start: "2027-05-01", end: "2027-05-05", days: 5, highway_free: true },
      { name: "端午节", start: "2027-06-09", end: "2027-06-09", days: 1, highway_free: false },
      { name: "中秋节", start: "2027-09-15", end: "2027-09-15", days: 1, highway_free: false },
      { name: "国庆节", start: "2027-10-01", end: "2027-10-07", days: 7, highway_free: true },
    ]);
    expect(
      holidays
        .filter(item => item.type === "adjusttowork")
        .map(item => `${item.date} ${item.holidayname}`),
    ).toEqual([
      "2027-01-31 春节调班",
      "2027-02-14 春节调班",
      "2027-05-08 劳动节调班",
      "2027-09-26 国庆节调班",
      "2027-10-09 国庆节调班",
    ]);
  });

  it("页面统计为 29 天假期、24 天高速免费", () => {
    expect(getHolidayStats(holidays)).toEqual({ holidayDays: 29, highwayFreeDays: 24 });
  });
});

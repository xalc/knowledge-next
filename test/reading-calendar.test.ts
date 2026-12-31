import { describe, expect, it } from "vitest";
import { readingDate, readingPeriod, readingYearStart } from "@/lib/wereader/calendar";
import { getWeeksOfYear, groupDataByMonth } from "@/components/wereader/stats/utils";

const unix = (value: string) => Date.parse(value) / 1000;

describe("阅读统计的日期范围", () => {
  const now = unix("2026-12-30T09:00:00+08:00");
  it("日均阅读和活跃率只计算至最后同步当天", () => {
    const sync = unix("2026-07-05T16:32:00+08:00");
    expect(readingPeriod(2026, sync, now)).toEqual({ cutoff: sync, days: 186 });
    expect(readingPeriod(2024, sync, now).days).toBe(366);
    expect(readingPeriod(2025, sync, now).days).toBe(365);
    expect(readingPeriod(2026, 0, now).days).toBe(364);
    expect(readingPeriod(2026, now + 86400, now).days).toBe(364);
    expect(readingPeriod(2027, sync, now).days).toBe(0);
  });

  it("服务器与浏览器都按北京时间跨年", () => {
    const start = unix("2025-12-31T16:00:00Z");
    expect(readingYearStart(2026).unix()).toBe(start);
    expect(readingDate(start - 1).year()).toBe(2025);
    expect(readingPeriod(2026, start, now).days).toBe(1);
  });

  it.each([2024, 2025, 2026, 2027])("%i 年的月历和年度热力图逐日一致", year => {
    const weeks = getWeeksOfYear(year)
      .flat()
      .filter(Boolean)
      .map(day => day.unix());
    const months = groupDataByMonth(year).flat().filter(Boolean);
    expect(weeks).toEqual(months);
    expect(weeks).toHaveLength(year === 2024 ? 366 : 365);
    expect(weeks.at(-1)).toBe(readingYearStart(year + 1).unix() - 86400);
  });
});

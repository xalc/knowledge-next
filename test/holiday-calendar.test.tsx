import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { CalendarTool, type YearHolidays } from "@/app/utils/calendar/calendar-tool";
import type { Holiday } from "@/lib/holidays";

const holidays: Holiday[] = [
  { date: "2024-03-01", type: "holiday", holidayname: "示例节", highway_free: true },
  { date: "2024-02-29", type: "holiday", holidayname: "示例节", highway_free: true },
  { date: "2024-02-28", type: "adjusttowork", holidayname: "示例节调班", highway_free: false },
];
const years: YearHolidays[] = [
  { year: 2023, holidays: [] },
  { year: 2024, holidays },
  { year: 2025, holidays: [] },
];
const original = HTMLElement.prototype.scrollIntoView;

describe("节假日日历", () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => {
    HTMLElement.prototype.scrollIntoView = original;
  });

  it("按日期合并跨月连续假期，方向键可跨月查看调班及未收录日期", () => {
    const { container } = render(
      <CalendarTool years={years} today="2024-03-01" initialYear={2024} />,
    );
    const days = container.querySelectorAll("button[data-date]");
    expect(days).toHaveLength(366);
    expect(container.querySelectorAll('button[data-date][tabindex="0"]')).toHaveLength(12);
    fireEvent.click(screen.getByText("示例节", { selector: "button" }));
    expect(document.activeElement).toHaveAttribute("data-date", "2024-02-29");
    expect(screen.getByRole("status")).toHaveTextContent("示例节放假 · 高速免费");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowRight" });
    expect(document.activeElement).toHaveAttribute("aria-current", "date");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    fireEvent.keyDown(document.activeElement!, { key: "ArrowLeft" });
    expect(screen.getByRole("status")).toHaveTextContent("示例节调班");
    fireEvent.keyDown(document.activeElement!, { key: "ArrowDown" });
    expect(screen.getByRole("status")).toHaveTextContent("未收录放假或调班安排");
  });

  it("默认选中今天，跨年查看时回退到 1 月 1 日", () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
    const { unmount } = render(
      <CalendarTool years={years} today="2024-03-01" initialYear={2024} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("3 月 1 日");
    expect(screen.getByRole("status")).toHaveTextContent("周五");
    expect(
      document.querySelector('button[data-date="2024-03-01"][aria-pressed="true"]'),
    ).not.toBeNull();
    expect(scrollIntoView).toHaveBeenCalled();
    unmount();

    render(
      <CalendarTool years={[{ year: 2024, holidays }]} today="2025-03-01" initialYear={2024} />,
    );
    expect(screen.getByRole("status")).toHaveTextContent("1 月 1 日");
    expect(
      document.querySelector('button[data-date="2024-01-01"][aria-pressed="true"]'),
    ).not.toBeNull();
  });

  it("月视图展示单月大格，可切换上下月并选中日期", () => {
    const { container } = render(
      <CalendarTool
        years={years}
        today="2024-03-01"
        initialYear={2024}
        initialView="month"
        initialMonth={2}
      />,
    );
    expect(container.querySelectorAll("button[data-date]")).toHaveLength(35);
    expect(container.querySelector('[data-date="2024-01-28"]')).toBeEnabled();
    expect(screen.getByRole("status")).toHaveTextContent("2 月 1 日");
    expect(screen.getByText("放假 1 天 · 高速免费 1 天 · 调班 1 天")).toBeInTheDocument();
    expect(screen.getByText("2/29 周四")).toBeInTheDocument();
    expect(screen.getByText("2/28 周三")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "上一月" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "下一月" })).toBeEnabled();
    const holidayButtons = screen.getAllByRole("button", { name: /^示例节2\// });
    expect(holidayButtons.every(button => !button.hasAttribute("aria-current"))).toBe(true);
    expect(container.querySelector('[data-date="2024-02-29"]')).toHaveTextContent("示例节");
    expect(container.querySelector('[data-date="2024-02-29"] span.hidden')?.textContent).toBe(
      "示例节免",
    );

    fireEvent.click(container.querySelector('[data-date="2024-02-29"]')!);
    expect(screen.getByRole("status")).toHaveTextContent("示例节放假 · 高速免费");
    expect(
      screen
        .getAllByRole("button", { name: /^示例节2\// })
        .every(button => button.getAttribute("aria-current") === "date"),
    ).toBe(true);

    fireEvent.click(container.querySelector('[data-date="2024-02-28"]')!);
    expect(screen.getByRole("status")).toHaveTextContent("示例节调班");

    fireEvent.click(container.querySelector('[data-date="2024-02-25"]')!);
    expect(screen.getByRole("status")).toHaveTextContent("距示例节还有 4 天");

    fireEvent.click(screen.getByRole("button", { name: "3 月" }));
    expect(screen.getByRole("heading", { level: 2, name: "2024 年 3 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3 月 1 日");
    expect(container.querySelectorAll("button[data-date]")).toHaveLength(42);
    expect(container.querySelector('[data-date="2024-03-01"] span.hidden')?.textContent).toBe(
      "示例节免",
    );
    expect(window.location.search).toContain("view=month");
    expect(window.location.search).toContain("month=3");

    fireEvent.click(screen.getByRole("button", { name: "上一月" }));
    expect(screen.getByRole("heading", { level: 2, name: "2024 年 2 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("2 月 1 日");

    fireEvent.click(container.querySelector('[data-date="2024-03-01"]')!);
    expect(screen.getByRole("heading", { level: 2, name: "2024 年 3 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3 月 1 日");
    expect(
      container.querySelector('button[data-date="2024-03-01"][aria-pressed="true"]'),
    ).not.toBeNull();
  });

  it("月视图连续假期拼成色带，仅首日写名称、末日标免", () => {
    const bandYears: YearHolidays[] = [
      {
        year: 2024,
        holidays: [
          { date: "2024-04-01", type: "holiday", holidayname: "示例节", highway_free: true },
          { date: "2024-04-02", type: "holiday", holidayname: "示例节", highway_free: true },
          { date: "2024-04-03", type: "holiday", holidayname: "示例节", highway_free: true },
        ],
      },
    ];
    const { container } = render(
      <CalendarTool
        years={bandYears}
        today="2024-04-10"
        initialYear={2024}
        initialView="month"
        initialMonth={4}
      />,
    );
    const label = (key: string) =>
      container.querySelector(`[data-date="${key}"] span.hidden`)?.textContent ?? null;
    expect(label("2024-04-01")).toBe("示例节");
    expect(label("2024-04-02")).toBe("");
    expect(label("2024-04-03")).toBe("免");
    const first = container.querySelector('[data-date="2024-04-01"]');
    const middle = container.querySelector('[data-date="2024-04-02"]');
    const last = container.querySelector('[data-date="2024-04-03"]');
    expect(first).toHaveClass("rounded-l-lg");
    expect(middle?.className).not.toMatch(/rounded/);
    expect(last).toHaveClass("rounded-r-lg");
    expect(screen.getByText("放假 3 天 · 高速免费 3 天")).toBeInTheDocument();
  });

  it("月视图上下月按钮可跨年，数据缺失时置灰", () => {
    const { unmount } = render(
      <CalendarTool
        years={years}
        today="2024-03-01"
        initialYear={2024}
        initialView="month"
        initialMonth={12}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "下一月" }));
    expect(screen.getByRole("heading", { level: 2, name: "2025 年 1 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("1 月 1 日");
    unmount();

    render(
      <CalendarTool
        years={[
          { year: 2023, holidays: [] },
          { year: 2024, holidays },
        ]}
        today="2024-03-01"
        initialYear={2024}
        initialView="month"
        initialMonth={12}
      />,
    );
    expect(screen.getByRole("button", { name: "下一月" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "上一月" })).toBeEnabled();
  });

  it("切换年份与年/月视图即时生效且不触发滚动", () => {
    const scrollIntoView = vi.spyOn(HTMLElement.prototype, "scrollIntoView");
    render(
      <CalendarTool
        years={[
          { year: 2026, holidays: [] },
          { year: 2027, holidays: [] },
        ]}
        today="2026-12-31"
        initialYear={2027}
        initialView="year"
      />,
    );
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2027 年节假日日历");
    expect(scrollIntoView).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "2026" }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2026 年节假日日历");
    expect(screen.getByRole("status")).toHaveTextContent("12 月 31 日");
    expect(
      document.querySelector('button[data-date="2026-12-31"][aria-pressed="true"]'),
    ).not.toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "月视图" }));
    expect(screen.getByRole("heading", { level: 2, name: "2026 年 12 月" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "月视图" })).toHaveAttribute("aria-pressed", "true");
    expect(window.location.search).toContain("view=month");
    expect(window.location.search).toContain("date=2026-12-31");

    fireEvent.click(screen.getByRole("button", { name: "年视图" }));
    expect(screen.getByRole("heading", { level: 2, name: "12 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("12 月 31 日");
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("移动端直接定位月份，日期点击更新详情", () => {
    const { container } = render(
      <CalendarTool years={[{ year: 2024, holidays }]} today="2025-03-01" initialYear={2024} />,
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2024-02-01" } });
    expect(document.activeElement).toHaveAttribute("data-date", "2024-02-01");
    fireEvent.click(container.querySelector('[data-date="2024-02-28"]')!);
    expect(screen.getByRole("status")).toHaveTextContent("示例节调班");
    expect(screen.queryByText("回到今天")).not.toBeInTheDocument();
  });

  it("移动端下拉跨年选「今天」会同步切换年份，URL 可还原", () => {
    const { unmount } = render(
      <CalendarTool
        years={[
          { year: 2026, holidays: [] },
          { year: 2027, holidays: [] },
        ]}
        today="2026-12-31"
        initialYear={2027}
        initialView="month"
        initialMonth={2}
      />,
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2026-12-31" } });
    expect(screen.getByRole("heading", { level: 2, name: "2026 年 12 月" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("12 月 31 日");
    expect(
      document.querySelector('button[data-date="2026-12-31"][aria-pressed="true"]'),
    ).not.toBeNull();
    expect(screen.getByRole("button", { name: "2026" })).toHaveAttribute("aria-pressed", "true");
    expect(window.location.search).toContain("year=2026");
    expect(window.location.search).toContain("month=12");
    expect(window.location.search).toContain("date=2026-12-31");
    unmount();

    render(
      <CalendarTool
        years={[
          { year: 2026, holidays: [] },
          { year: 2027, holidays: [] },
        ]}
        today="2026-12-31"
        initialYear={2027}
        initialView="year"
      />,
    );
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2026-12-31" } });
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("2026 年节假日日历");
    expect(screen.getByRole("status")).toHaveTextContent("12 月 31 日");
    expect(
      document.querySelector('button[data-date="2026-12-31"][aria-pressed="true"]'),
    ).not.toBeNull();
  });
});

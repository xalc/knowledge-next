import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { Calendar, type Holiday } from "@/components/calendar/calendar";

const holidays: Holiday[] = [
  { date: "2024-03-01", type: "holiday", holidayname: "示例节", highway_free: true },
  { date: "2024-02-29", type: "holiday", holidayname: "示例节", highway_free: true },
  { date: "2024-02-28", type: "adjusttowork", holidayname: "示例节调班", highway_free: false },
];
const original = HTMLElement.prototype.scrollIntoView;

describe("节假日日历", () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  afterEach(() => {
    HTMLElement.prototype.scrollIntoView = original;
  });

  it("按日期合并跨月连续假期，方向键可跨月查看调班及未收录日期", () => {
    const { container } = render(<Calendar year={2024} holidays={holidays} today="2024-03-01" />);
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

  it("移动端直接定位月份，日期点击更新详情", () => {
    const { container } = render(<Calendar year={2024} holidays={holidays} today="2025-03-01" />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "2024-02-01" } });
    expect(document.activeElement).toHaveAttribute("data-date", "2024-02-01");
    fireEvent.click(container.querySelector('[data-date="2024-02-28"]')!);
    expect(screen.getByRole("status")).toHaveTextContent("示例节调班");
    expect(screen.queryByText("回到今天")).not.toBeInTheDocument();
  });
});

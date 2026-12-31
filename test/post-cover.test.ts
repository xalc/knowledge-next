import { describe, expect, it } from "vitest";
import { getPostCover } from "@/components/blogs/illustrations";

describe("文章封面优先级", () => {
  it("保存的自定义封面优先于内置插画", () => {
    expect(getPostCover("2025-4-20", "https://example.com/saved.jpg")).toBe(
      "https://example.com/saved.jpg",
    );
  });

  it("没有保存封面时回退到内置插画", () => {
    expect(getPostCover("2025-4-20", null)).toBe("/images/lake.webp");
    expect(getPostCover("2025-4-20", "")).toBe("/images/lake.webp");
  });

  it("无插画时返回保存的封面或 undefined", () => {
    expect(getPostCover("unknown", "https://example.com/a.jpg")).toBe("https://example.com/a.jpg");
    expect(getPostCover("unknown", null)).toBeUndefined();
  });
});

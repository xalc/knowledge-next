import { fireEvent, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlogCover, BlogCoverFallback } from "@/components/blogs/blog-cover";

function coverImage(container: HTMLElement) {
  return (
    Array.from(container.querySelectorAll("img")).find(
      img => !img.closest("[data-cover-fallback]"),
    ) ?? null
  );
}

describe("文章封面", () => {
  it("加载中或加载失败时显示纸面占位，不破坏列表对齐", () => {
    const { container } = render(
      <BlogCover
        src="/images/lake.webp"
        className="aspect-[2/1] w-40"
        sizes="160px"
        fallbackTitle="修心的一周"
      />,
    );
    expect(container.querySelector("[data-cover-fallback]")).not.toBeNull();
    const img = coverImage(container);
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(coverImage(container)).toBeNull();
    expect(container.querySelector("[data-cover-fallback]")).not.toBeNull();
  });

  it("没有封面文字时加载失败后卸载封面", () => {
    const { container } = render(
      <BlogCover src="/images/lake.webp" className="aspect-[2/1] w-40" sizes="160px" />,
    );
    fireEvent.error(coverImage(container)!);
    expect(container.firstChild).toBeNull();
  });

  it("无封面文章使用不含文字的纸面占位", () => {
    const { container } = render(<BlogCoverFallback title="测试文章" slug="paper-cover" />);
    const fallback = container.querySelector("[data-cover-fallback]");
    expect(fallback).not.toBeNull();
    expect(fallback).toHaveAttribute("aria-hidden", "true");
    const images = fallback?.querySelectorAll("img") ?? [];
    expect(images).toHaveLength(2);
    expect(images[0].getAttribute("src")).toContain("paper-cover-light");
    expect(images[1].getAttribute("src")).toContain("paper-cover-dark");
    expect(container.textContent).toBe("");
  });

  it("加载失败后更换有效 src 会重新加载并恢复封面", () => {
    const { container, rerender } = render(
      <BlogCover
        src="/images/missing.webp"
        className="aspect-[2/1] w-40"
        sizes="160px"
        fallbackTitle="修心的一周"
      />,
    );
    fireEvent.error(coverImage(container)!);
    expect(coverImage(container)).toBeNull();

    rerender(
      <BlogCover
        src="/images/lake.webp"
        className="aspect-[2/1] w-40"
        sizes="160px"
        fallbackTitle="修心的一周"
      />,
    );
    const img = coverImage(container);
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toContain("lake.webp");
  });
});

it("keeps site-relative covers outside /images/ compatible with Next image constraints", () => {
  const { container } = render(
    <BlogCover src="/cover.png" className="aspect-[2/1] w-40" sizes="160px" fallbackTitle="封面" />,
  );
  expect(new URL(coverImage(container)!.src).pathname).toBe("/cover.png");
});

it("renders an unchanged legacy remote cover without invoking the restricted image optimizer", () => {
  const { container } = render(
    <BlogCover
      src="https://legacy.example/cover.png"
      className="aspect-[2/1] w-40"
      sizes="160px"
      fallbackTitle="旧封面"
    />,
  );
  expect(coverImage(container)?.getAttribute("src")).toBe("https://legacy.example/cover.png");
});

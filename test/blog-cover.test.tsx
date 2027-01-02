import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BlogCover, BlogCoverFallback } from "@/components/blogs/blog-cover";

describe("文章封面", () => {
  it("加载中或加载失败时显示首字占位，不破坏列表对齐", () => {
    const { container } = render(
      <BlogCover
        src="/images/lake.webp"
        className="aspect-[2/1] w-40"
        sizes="160px"
        fallbackTitle="修心的一周"
      />,
    );
    expect(screen.getByText("修")).toBeInTheDocument();
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    fireEvent.error(img!);
    expect(container.querySelector("img")).toBeNull();
    expect(screen.getByText("修")).toBeInTheDocument();
  });

  it("没有封面文字时加载失败后卸载封面", () => {
    const { container } = render(
      <BlogCover src="/images/lake.webp" className="aspect-[2/1] w-40" sizes="160px" />,
    );
    fireEvent.error(container.querySelector("img")!);
    expect(container.firstChild).toBeNull();
  });

  it("无封面文章使用印章占位：英文取首字母，中文取首两字", () => {
    const { unmount } = render(<BlogCoverFallback title="Next.js 15 Cache 策略" />);
    expect(screen.getByText("N")).toBeInTheDocument();
    unmount();

    render(<BlogCoverFallback title="测试文章" slug="seal-cover" />);
    expect(screen.getByText("测")).toBeInTheDocument();
    expect(screen.getByText("试")).toBeInTheDocument();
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
    fireEvent.error(container.querySelector("img")!);
    expect(container.querySelector("img")).toBeNull();

    rerender(
      <BlogCover
        src="/images/lake.webp"
        className="aspect-[2/1] w-40"
        sizes="160px"
        fallbackTitle="修心的一周"
      />,
    );
    const img = container.querySelector("img");
    expect(img).not.toBeNull();
    expect(img?.getAttribute("src")).toContain("lake.webp");
  });
});

it("keeps site-relative covers outside /images/ compatible with Next image constraints", () => {
  const { container } = render(
    <BlogCover src="/cover.png" className="aspect-[2/1] w-40" sizes="160px" fallbackTitle="封面" />,
  );
  expect(new URL(container.querySelector("img")!.src).pathname).toBe("/cover.png");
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
  expect(container.querySelector("img")?.getAttribute("src")).toBe(
    "https://legacy.example/cover.png",
  );
});

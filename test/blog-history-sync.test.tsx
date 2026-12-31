import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClientTagFilter from "@/components/blogs/client-tag-filter";
import type { Blog } from "@/types/blogs";

function post(slug: string, title: string, tags: string[]): Blog {
  return {
    slug,
    title,
    description: "",
    metadata: { tags, author: "HunterX" },
    createdAt: 0,
    updatedAt: 0,
    stats: { likes: 0, views: 0 },
  };
}

const posts = [
  post("jwt-auth-in-nextjs", "Nextjs中基于JWT的身份权鉴", ["技术"]),
  post("css-grid", "CSS Grid 布局", ["技术", "布局"]),
  post("weekend", "周末随笔", ["生活"]),
];

describe("博客 URL 与筛选状态同步", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
  });

  it("挂载时以当前 URL 的 q/tag 为准，覆盖过期的服务端 props", () => {
    window.history.replaceState(null, "", "/blogs?q=JWT");
    render(<ClientTagFilter initialPosts={posts} initialQuery="" initialTag={null} />);

    expect(screen.getByRole("searchbox")).toHaveValue("JWT");
    expect(screen.getByRole("status")).toHaveTextContent("1 篇文章");
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveAttribute("href", "/blogs/jwt-auth-in-nextjs?q=JWT");
  });

  it("挂载时从 URL 恢复标签筛选", () => {
    window.history.replaceState(null, "", "/blogs?tag=%E7%94%9F%E6%B4%BB");
    render(<ClientTagFilter initialPosts={posts} initialQuery="JWT" initialTag={null} />);

    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("1 篇文章");
    expect(screen.getByRole("button", { name: "生活，1 篇" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getAllByRole("link")).toHaveLength(1);
  });

  it("popstate 恢复被 replaceState 修改的历史条目时同步输入、标签与结果", () => {
    window.history.replaceState(null, "", "/blogs");
    render(<ClientTagFilter initialPosts={posts} />);
    expect(screen.getByRole("status")).toHaveTextContent("3 篇文章");

    window.history.replaceState(null, "", "/blogs?q=JWT");
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(screen.getByRole("searchbox")).toHaveValue("JWT");
    expect(screen.getByRole("status")).toHaveTextContent("1 篇文章");
    expect(screen.getAllByRole("link")).toHaveLength(1);

    window.history.replaceState(null, "", "/blogs?tag=%E7%94%9F%E6%B4%BB");
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("1 篇文章");
    expect(screen.getByRole("button", { name: "生活，1 篇" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    window.history.replaceState(null, "", "/blogs");
    act(() => window.dispatchEvent(new PopStateEvent("popstate")));
    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("3 篇文章");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("清空后前进场景：URL 为空而 props 仍是旧查询时显示全部文章", () => {
    window.history.replaceState(null, "", "/blogs");
    render(<ClientTagFilter initialPosts={posts} initialQuery="JWT" initialTag="技术" />);

    expect(screen.getByRole("searchbox")).toHaveValue("");
    expect(screen.getByRole("status")).toHaveTextContent("3 篇文章");
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });

  it("按 URL 同步筛选后仍保留 #post 锚点滚动与焦点", () => {
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    window.history.replaceState(null, "", "/blogs?q=JWT#post-jwt-auth-in-nextjs");

    render(<ClientTagFilter initialPosts={posts} initialQuery="" initialTag={null} />);
    HTMLElement.prototype.scrollIntoView = original;

    expect(scroll).toHaveBeenCalled();
    expect(screen.getByRole("searchbox")).toHaveValue("JWT");
    expect(screen.getByRole("status")).toHaveTextContent("1 篇文章");
    expect(document.getElementById("post-jwt-auth-in-nextjs")).toHaveFocus();
  });
});

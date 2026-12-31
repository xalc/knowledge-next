import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClientTagFilter from "@/components/blogs/client-tag-filter";
import type { Blog } from "@/types/blogs";

function post(title: string, tags: string[]): Blog {
  return {
    slug: title,
    title,
    description: "",
    metadata: { tags, author: "HunterX" },
    createdAt: 0,
    updatedAt: 0,
    stats: { likes: 0, views: 0 },
  };
}

const posts = [post("hooks", ["React", "reactjs", "技术"]), post("css", ["技术"])];

describe("博客筛选", () => {
  afterEach(() => window.history.replaceState(null, "", "/"));

  it("按文章合并同义标签，搜索后更新计数并保留筛选链接", async () => {
    const user = userEvent.setup();
    render(<ClientTagFilter initialPosts={posts} />);
    expect(screen.getByRole("button", { name: "React，1 篇" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "全部文章，2 篇" })).toHaveClass(
      "bg-brand/5",
      "dark:bg-brand/10",
    );
    await user.type(screen.getByRole("searchbox"), "HOOK");
    expect(screen.getByRole("button", { name: "技术，1 篇" })).toBeInTheDocument();
    await user.selectOptions(screen.getByRole("combobox"), "React");
    expect(screen.getByRole("link")).toHaveAttribute("href", "/blogs/hooks?q=HOOK&tag=React");
    expect(window.location.search).toBe("?q=HOOK&tag=React");
  });

  it("无结果时仍显示已选标签，清空后恢复所有文章", async () => {
    const user = userEvent.setup();
    window.history.replaceState(null, "", "/blogs?q=css&tag=reactjs");
    render(<ClientTagFilter initialPosts={posts} initialTag="reactjs" initialQuery="css" />);
    expect(screen.getByRole("button", { name: "React，0 篇" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByText("清除搜索与筛选"));
    expect(screen.getAllByRole("link")).toHaveLength(2);
    expect(window.location.search).toBe("");
  });

  it("前端筛选保留旧链接，移除标签时保留关键词并恢复焦点", async () => {
    const user = userEvent.setup();
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    window.history.replaceState(null, "", "/blogs?tag=Frontend&q=css#post-css");
    render(
      <ClientTagFilter
        initialPosts={[post("css", ["前端"]), post("css-grid", ["布局"])]}
        initialQuery="css"
        initialTag="Frontend"
      />,
    );
    HTMLElement.prototype.scrollIntoView = original;
    expect(scroll).toHaveBeenCalled();
    expect(screen.getByRole("link")).toHaveFocus();
    expect(screen.getByRole("button", { name: "前端，1 篇" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("link")).toHaveAttribute("id", "post-css");
    await user.click(screen.getByRole("button", { name: "移除标签筛选：前端" }));
    expect(screen.getByRole("searchbox")).toHaveFocus();
    expect(window.location.search).toBe("?q=css");
    expect(window.location.hash).toBe("");
    expect(screen.getAllByRole("link")).toHaveLength(2);
  });
});

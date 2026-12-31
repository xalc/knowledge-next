import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClientTagFilter from "@/components/blogs/client-tag-filter";
import { markNavigationTarget } from "@/lib/utils/navigation-focus";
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

const posts = [post("css", ["技术"]), post("css-grid", ["布局"])];

describe("博客列表挂载时的焦点", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    document.querySelectorAll("[data-test-header]").forEach(el => el.remove());
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  it("用户已把焦点移到页头时，列表标题挂载后不抢焦点", () => {
    window.history.replaceState(null, "", "/blogs");
    markNavigationTarget("/blogs");
    const headerButton = document.createElement("button");
    headerButton.dataset.testHeader = "";
    document.body.appendChild(headerButton);
    headerButton.focus();

    render(<ClientTagFilter initialPosts={posts} />);
    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(headerButton).toHaveFocus();
  });

  it("焦点未被移走时，列表标题正常获得焦点", () => {
    window.history.replaceState(null, "", "/blogs");
    markNavigationTarget("/blogs");

    render(<ClientTagFilter initialPosts={posts} />);
    expect(screen.getByRole("heading", { level: 1, name: "博客" })).toHaveFocus();
  });

  it("用户已移到页头时，返回的 #post 锚点只滚动不抢焦点", () => {
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    window.history.replaceState(null, "", "/blogs?tag=%E6%8A%80%E6%9C%AF#post-css");
    const headerButton = document.createElement("button");
    headerButton.dataset.testHeader = "";
    document.body.appendChild(headerButton);
    headerButton.focus();

    render(<ClientTagFilter initialPosts={posts} initialTag="技术" />);
    HTMLElement.prototype.scrollIntoView = original;

    expect(scroll).toHaveBeenCalled();
    expect(headerButton).toHaveFocus();
    expect(document.getElementById("post-css")).not.toHaveFocus();
  });

  it("焦点未被移走时，返回的 #post 锚点正常获得焦点", () => {
    const scroll = vi.fn();
    const original = HTMLElement.prototype.scrollIntoView;
    HTMLElement.prototype.scrollIntoView = scroll;
    window.history.replaceState(null, "", "/blogs?tag=%E6%8A%80%E6%9C%AF#post-css");

    render(<ClientTagFilter initialPosts={posts} initialTag="技术" />);
    HTMLElement.prototype.scrollIntoView = original;

    expect(scroll).toHaveBeenCalled();
    expect(document.getElementById("post-css")).toHaveFocus();
  });
});

import { afterEach, describe, expect, it } from "vitest";
import {
  canClaimNavigationFocus,
  markNavigationTarget,
  noteNavigationClick,
  shouldFocusAfterNavigation,
} from "@/lib/utils/navigation-focus";

describe("路由切换后的焦点落点", () => {
  afterEach(() => {
    window.history.replaceState(null, "", "/");
    document.querySelectorAll("[data-test-header]").forEach(el => el.remove());
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

  it("只在标记过的目标路径上触发一次", () => {
    expect(shouldFocusAfterNavigation("/blogs")).toBe(false);
    markNavigationTarget("/blogs");
    expect(shouldFocusAfterNavigation("/blogs")).toBe(true);
    expect(shouldFocusAfterNavigation("/blogs")).toBe(false);
  });

  it("目标路径不匹配时不会聚焦并清空标记", () => {
    markNavigationTarget("/blogs/one");
    expect(shouldFocusAfterNavigation("/blogs/two")).toBe(false);
    expect(shouldFocusAfterNavigation("/blogs/one")).toBe(false);
  });

  it("带 fragment 的返回不抢列表项的焦点", () => {
    window.history.replaceState(null, "", "/blogs#post-hooks");
    markNavigationTarget("/blogs");
    expect(shouldFocusAfterNavigation("/blogs")).toBe(false);
  });

  it("用户已把焦点移到页头时，取消迟到的标题聚焦并清空标记", () => {
    const headerButton = document.createElement("button");
    headerButton.dataset.testHeader = "";
    document.body.appendChild(headerButton);
    headerButton.focus();

    expect(canClaimNavigationFocus()).toBe(false);
    markNavigationTarget("/blogs");
    expect(shouldFocusAfterNavigation("/blogs")).toBe(false);
    expect(shouldFocusAfterNavigation("/blogs")).toBe(false);
  });

  it("焦点仍在 body 或 main 时允许领取焦点", () => {
    expect(canClaimNavigationFocus()).toBe(true);

    const main = document.createElement("main");
    main.id = "main";
    main.tabIndex = -1;
    document.body.appendChild(main);
    main.focus();
    expect(canClaimNavigationFocus()).toBe(true);
    main.remove();
    document.body.focus();
  });

  it("从页头链接发起的正常导航仍可聚焦目标标题", () => {
    const headerLink = document.createElement("a");
    headerLink.href = "/blogs";
    headerLink.dataset.testHeader = "";
    document.body.appendChild(headerLink);
    headerLink.focus();
    noteNavigationClick(headerLink);
    markNavigationTarget("/blogs");

    expect(shouldFocusAfterNavigation("/blogs")).toBe(true);
  });

  it("触发链接的焦点被移到页头其他元素后，取消迟到聚焦", () => {
    const triggerLink = document.createElement("a");
    triggerLink.href = "/blogs/one";
    triggerLink.dataset.testHeader = "";
    const headerButton = document.createElement("button");
    headerButton.dataset.testHeader = "";
    document.body.append(triggerLink, headerButton);
    noteNavigationClick(triggerLink);
    headerButton.focus();
    markNavigationTarget("/blogs/one");

    expect(canClaimNavigationFocus()).toBe(false);
    expect(shouldFocusAfterNavigation("/blogs/one")).toBe(false);
  });

  it("同一路径重复标记（重复渲染）仍保留原触发链接", () => {
    const headerLink = document.createElement("a");
    headerLink.href = "/blogs";
    headerLink.dataset.testHeader = "";
    document.body.appendChild(headerLink);
    headerLink.focus();
    noteNavigationClick(headerLink);
    markNavigationTarget("/blogs");
    markNavigationTarget("/blogs");

    expect(canClaimNavigationFocus()).toBe(true);
    expect(shouldFocusAfterNavigation("/blogs")).toBe(true);
  });

  it("一次导航领取焦点后不会沿用上一个触发链接", () => {
    const headerLink = document.createElement("a");
    headerLink.href = "/blogs";
    headerLink.dataset.testHeader = "";
    document.body.appendChild(headerLink);
    headerLink.focus();
    noteNavigationClick(headerLink);
    markNavigationTarget("/blogs");
    expect(shouldFocusAfterNavigation("/blogs")).toBe(true);

    markNavigationTarget("/blogs/next");
    expect(shouldFocusAfterNavigation("/blogs/next")).toBe(false);
  });
});

import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  listManagedPosts: vi.fn(),
  getManagedPost: vi.fn(),
  getDraft: vi.fn(),
  saveDraft: vi.fn(),
  publishDraft: vi.fn(),
  setManagedPostStatus: vi.fn(),
  listManagedPostRevisions: vi.fn(),
  getManagedPostRevision: vi.fn(),
  restoreManagedPostRevision: vi.fn(),
}));
vi.mock("@/app/dashboard/actions", () => actions);
import PostsDashboardPage from "@/components/dashboard/posts";

import DraftEditor from "@/components/dashboard/draft-editor";
import * as downloads from "@/components/dashboard/markdown-export";

const post = {
  id: "1",
  slug: "hello",
  title: "Hello",
  description: "Summary",
  cover: "",
  tags: ["NextJS"],
  source: "mcp",
  date: "2026-12-30",
  createdAt: "2026-12-30T12:00:00.000Z",
  updatedAt: "2026-12-30T12:00:00.000Z",
  status: "published" as const,
};
const detail = { ...post, provenance: {}, warnings: [], markdown: "Original body" };
const index = { ok: true as const, posts: [post], drafts: [] };

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("article management UI", () => {
  it("keeps the original publication date when Markdown conversion updates the version", () => {
    const migrated = {
      ...post,
      createdAt: "2025-04-20T10:10:16.081Z",
      updatedAt: "2027-01-01T07:54:53.482Z",
    };
    render(<PostsDashboardPage initialIndex={{ ...index, posts: [migrated] }} />);

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("发布于 2025-04-20")).toBeInTheDocument();
  });

  it("shows the last edit date for draft rows", () => {
    const draft = {
      ...post,
      status: "draft" as const,
      createdAt: "2025-01-02T10:10:16.081Z",
      updatedAt: "2026-12-31T12:30:00.000Z",
    };
    render(<PostsDashboardPage initialIndex={{ posts: [], drafts: [draft], ok: true }} />);

    const row = screen.getByRole("listitem");
    expect(within(row).getByText("草稿更新于 2026-12-31")).toBeInTheDocument();
  });

  it("reads fresh preview and export content and confirms visibility changes", async () => {
    const save = vi.spyOn(downloads, "saveTextFile").mockImplementation(() => {});
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
    actions.getManagedPost
      .mockResolvedValueOnce({ ok: true, post: detail })
      .mockResolvedValue({ ok: true, post: { ...detail, markdown: "Updated body" } });
    actions.setManagedPostStatus.mockResolvedValue({ ok: true });
    actions.listManagedPosts.mockResolvedValue({
      ...index,
      posts: [{ ...post, status: "unpublished" }],
    });
    const user = userEvent.setup();
    render(<PostsDashboardPage initialIndex={index} />);
    expect(await screen.findByText("Original body")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Markdown" }));
    expect(await screen.findByText("Updated body")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "预览" }));
    expect(await screen.findByText("Updated body")).toBeInTheDocument();
    actions.getManagedPost.mockResolvedValue({
      ok: true,
      post: { ...detail, markdown: "For download" },
    });
    await user.click(screen.getByRole("button", { name: "导出 Markdown" }));
    expect(save).toHaveBeenCalledWith("hello.md", expect.stringContaining("For download"));
    const menu = () => user.click(screen.getByRole("button", { name: "更多文章操作" }));
    await menu();
    await user.click(screen.getByRole("menuitem", { name: "下架" }));
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(actions.setManagedPostStatus).not.toHaveBeenCalled();
    await menu();
    actions.getManagedPost.mockResolvedValue({
      ok: true,
      post: { ...detail, status: "unpublished" },
    });
    await user.click(screen.getByRole("menuitem", { name: "下架" }));
    await waitFor(() =>
      expect(actions.setManagedPostStatus).toHaveBeenCalledWith({
        slug: "hello",
        expectedUpdatedAt: post.updatedAt,
        status: "unpublished",
      }),
    );
    await menu();
    expect(screen.getByRole("menuitem", { name: "重新发布" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "打开文章" })).not.toBeInTheDocument();
  });

  it("groups a renamed draft with its formal article, searches tags and keeps the right version", async () => {
    const draft = { ...post, title: "Revised", slug: "renamed", status: "draft" as const };
    actions.getDraft.mockResolvedValue({
      ok: true,
      draft: { ...draft, active: true, markdown: "New draft", warnings: [] },
    });
    actions.getManagedPost.mockResolvedValue({ ok: true, post: detail });
    const user = userEvent.setup();
    render(<PostsDashboardPage initialIndex={{ ...index, drafts: [draft] }} />);
    expect(await screen.findByText("New draft")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    await user.click(screen.getByRole("button", { name: "正式版" }));
    expect(await screen.findByText("Original body")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /已发布 1/ }));
    const search = screen.getByRole("textbox", { name: "搜索文章" });
    await user.type(search, "nextjs");
    expect(screen.getByRole("listitem")).toHaveTextContent("Hello");
    await user.type(search, "xyz");
    expect(screen.getByText("没有符合条件的文章")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "清除筛选" }));
    expect(search).toHaveValue("");
    expect(actions.listManagedPosts).not.toHaveBeenCalled();
  });

  it("discards a stale detail response when selecting another post", async () => {
    const second = { ...post, id: "2", title: "Second", slug: "second" };
    let resolveFirst: (value: unknown) => void;
    actions.getManagedPost
      .mockReturnValueOnce(
        new Promise(resolve => {
          resolveFirst = resolve;
        }),
      )
      .mockResolvedValue({ ok: true, post: { ...detail, ...second, markdown: "Second body" } });
    const user = userEvent.setup();
    render(<PostsDashboardPage initialIndex={{ ...index, posts: [post, second] }} />);
    await user.click(within(screen.getByRole("region", { name: "文章列表" })).getByText("Second"));
    expect(await screen.findByText("Second body")).toBeInTheDocument();
    await act(async () => {
      resolveFirst({ ok: true, post: detail });
    });
    expect(screen.queryByText("Original body")).not.toBeInTheDocument();
    expect(screen.getByText("Second body")).toBeInTheDocument();
  });

  it("does not download a sign-in page as a ZIP", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response("<html></html>", { headers: { "content-type": "text/html" } }),
        ),
    );
    const save = vi.spyOn(downloads, "saveFile").mockImplementation(() => {});
    actions.getManagedPost.mockResolvedValue({ ok: true, post: detail });
    const user = userEvent.setup();
    render(<PostsDashboardPage initialIndex={index} />);
    await user.click(screen.getByRole("button", { name: /导出全部/ }));
    expect(await screen.findByText(/导出失败/)).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });

  it("can convert an unchanged legacy body but never publishes it on save", async () => {
    const draft = {
      ...detail,
      draftId: post.id,
      status: "draft",
      format: "tiptap",
      active: false,
      history: [],
      outdated: false,
    };
    actions.getDraft.mockResolvedValue({ ok: true, draft });
    actions.saveDraft.mockResolvedValue({ ok: false, message: "模拟失败" });
    const user = userEvent.setup();
    render(<DraftEditor id={post.id} onClose={vi.fn()} />);
    await user.click(await screen.findByRole("checkbox", { name: /将旧版正文转为 Markdown 草稿/ }));
    await user.click(screen.getByRole("button", { name: "保存草稿" }));
    expect(actions.saveDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        convertToMarkdown: true,
        markdown: detail.markdown,
        expectedUpdatedAt: post.updatedAt,
      }),
    );
    expect(actions.publishDraft).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Markdown 正文")).toHaveValue(detail.markdown);
  });
});

it("preserves edits on conflict and requires a new review before publishing", async () => {
  const draft = {
    id: "draft",
    draftId: "draft",
    active: true,
    slug: "test",
    status: "draft",
    title: "Title",
    description: "Test",
    cover: "",
    tags: [],
    markdown: "saved",
    warnings: [],
    history: [],
    updatedAt: "2026-12-30T12:00:00.000Z",
  };
  const latest = { ...draft, markdown: "latest", updatedAt: "2026-12-30T13:00:00.000Z" };
  actions.getDraft
    .mockResolvedValueOnce({ ok: true, draft })
    .mockResolvedValue({ ok: true, draft: latest });
  actions.saveDraft.mockResolvedValue({ ok: false, conflict: true });
  actions.publishDraft.mockResolvedValue({ ok: false, conflict: true });
  const user = userEvent.setup();
  const close = vi.fn();
  render(<DraftEditor id="draft" onClose={close} />);
  const editor = await screen.findByLabelText("Markdown 正文");
  await user.type(editor, " input");
  expect(screen.getByRole("button", { name: "预览发布" })).toBeDisabled();
  await user.click(screen.getByRole("button", { name: "保存草稿" }));
  expect(await screen.findByText(/已暂停发布/)).toBeInTheDocument();
  expect(editor).toHaveValue("saved input");
  expect(actions.publishDraft).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "保留输入并继续合并" }));
  expect(editor).toHaveValue("saved input");
  await user.clear(editor);
  await user.type(editor, "latest");
  window.scrollTo = vi.fn();
  await user.click(screen.getByRole("button", { name: "预览发布" }));
  await user.click(screen.getByRole("button", { name: "确认发布" }));
  expect(actions.publishDraft).toHaveBeenCalledWith({
    id: "draft",
    expectedUpdatedAt: latest.updatedAt,
  });
  expect(await screen.findByText(/已暂停发布/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "确认发布" })).toBeNull();
  expect(close).not.toHaveBeenCalled();
});

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  listManagedPosts: vi.fn(),
  getManagedPost: vi.fn(),
  updateManagedPost: vi.fn(),
  setManagedPostStatus: vi.fn(),
  listManagedPostRevisions: vi.fn(),
  getManagedPostRevision: vi.fn(),
  restoreManagedPostRevision: vi.fn(),
}));
vi.mock("@/app/dashboard/actions", () => actions);
import PostsDashboardPage from "@/components/dashboard/posts";

describe("article management UI", () => {
  it("reloads detail for a fresh preview and supports changing publication state", async () => {
    const post = {
      id: "1",
      slug: "hello",
      title: "Hello",
      description: "Summary",
      cover: "",
      tags: [],
      source: "mcp",
      date: "2026-12-30",
      createdAt: "2026-12-30T12:00:00.000Z",
      updatedAt: "2026-12-30T12:00:00.000Z",
      status: "published",
    };
    const detail = { ...post, provenance: {}, warnings: [], markdown: "Original body" };
    actions.listManagedPosts.mockResolvedValue({ ok: true, posts: [post], total: 1, sources: [] });
    actions.getManagedPost
      .mockResolvedValueOnce({ ok: true, post: detail })
      .mockResolvedValue({ ok: true, post: { ...detail, markdown: "Updated body" } });
    actions.setManagedPostStatus.mockResolvedValue({
      ok: true,
      updatedAt: "2026-12-30T12:00:01.000Z",
    });
    const user = userEvent.setup();
    render(<PostsDashboardPage />);
    await screen.findByText("Hello");
    await user.click(screen.getByRole("button", { name: "预览" }));
    expect(await screen.findByText("Original body")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "收起预览" }));
    await user.click(screen.getByRole("button", { name: "预览" }));
    expect(await screen.findByText("Updated body")).toBeInTheDocument();
    actions.listManagedPosts.mockResolvedValue({
      ok: true,
      posts: [{ ...post, status: "unpublished" }],
      total: 1,
      sources: [],
    });
    await user.click(screen.getByRole("button", { name: "下架" }));
    await waitFor(() =>
      expect(actions.setManagedPostStatus).toHaveBeenCalledWith({
        slug: "hello",
        expectedUpdatedAt: post.updatedAt,
        status: "unpublished",
      }),
    );
    expect(await screen.findByRole("button", { name: "重新发布" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "打开文章" })).not.toBeInTheDocument();
  });
});

import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BlogEditor from "@/components/blogs/blog-editor";
import {
  countReadingUnits,
  estimateReadingMinutes,
  getArticleHeadings,
} from "@/components/blogs/reading-content";

const basePost = {
  id: "post-1",
  slug: "read-only",
  title: "只读文章标题",
  description: "一段简短的文章说明。",
  cover: null,
  createdAt: new Date("2024-01-01T00:00:00.000Z"),
  updatedAt: new Date("2024-01-02T00:00:00.000Z"),
  metadata: { tags: ["阅读", "博客"], author: "HunterX" },
};

describe("Blog article reading view", () => {
  it("renders Markdown headings, GFM content, code and a reading outline", () => {
    const { container } = render(
      <BlogEditor
        post={{
          ...basePost,
          postcontent: {
            format: "markdown",
            markdown: [
              "## 阅读体验",
              "",
              "这是一段 **Markdown** 内容，带有 ~~删除线~~。",
              "",
              "- [x] 兼容 GFM 任务列表",
              "",
              "```ts",
              "const answer: number = 42;",
              "```",
              "",
              "<script>alert('unsafe')</script>",
            ].join("\n"),
          },
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 1, name: "只读文章标题" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "阅读体验" })).toHaveAttribute(
      "id",
      "阅读体验",
    );
    expect(screen.getByText("Markdown").tagName).toBe("STRONG");
    expect(screen.getByText("删除线").tagName).toBe("DEL");
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.getByRole("button", { name: "复制代码" })).toBeInTheDocument();
    expect(container.querySelector(".hljs-keyword")).not.toBeNull();
    expect(screen.getAllByRole("link", { name: "阅读体验" })).toHaveLength(2);
    expect(screen.queryByText("编辑")).not.toBeInTheDocument();
    expect(container.querySelector("script")).toBeNull();
    expect(screen.queryByText("unsafe")).not.toBeInTheDocument();
  });

  it("renders legacy JSON as read-only content", () => {
    const { container } = render(
      <BlogEditor
        post={{
          ...basePost,
          postcontent: {
            content: {
              type: "doc",
              content: [
                {
                  type: "heading",
                  attrs: { level: 2 },
                  content: [{ type: "text", text: "旧文目录" }],
                },
                {
                  type: "paragraph",
                  content: [
                    { type: "text", text: "保留 " },
                    { type: "text", text: "旧文粗体", marks: [{ type: "bold" }] },
                  ],
                },
                {
                  type: "codeBlock",
                  attrs: { language: "js" },
                  content: [{ type: "text", text: "const oldArticle = true;" }],
                },
                {
                  type: "taskList",
                  content: [
                    {
                      type: "taskItem",
                      attrs: { checked: true },
                      content: [
                        {
                          type: "paragraph",
                          content: [{ type: "text", text: "保留旧任务状态" }],
                        },
                      ],
                    },
                  ],
                },
              ],
            },
          },
        }}
      />,
    );

    expect(screen.getByRole("heading", { level: 2, name: "旧文目录" })).toHaveAttribute(
      "id",
      "旧文目录",
    );
    expect(screen.getByText("旧文粗体").tagName).toBe("STRONG");
    expect(container.querySelector(".blog-code-block code")?.textContent).toBe(
      "const oldArticle = true;",
    );
    expect(screen.getByRole("checkbox")).toBeChecked();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
  });

  it("opens an accessible lightbox for legacy article images", async () => {
    const user = userEvent.setup();
    render(
      <BlogEditor
        post={{
          ...basePost,
          postcontent: {
            content: {
              type: "doc",
              content: [
                {
                  type: "imageBlock",
                  attrs: { src: "javascript:alert(1)", alt: "危险图片" },
                },
                {
                  type: "imageBlock",
                  attrs: { src: "/images/diagram.png", alt: "系统结构图", width: "80%" },
                },
              ],
            },
          },
        }}
      />,
    );

    expect(screen.queryByRole("button", { name: "查看大图：危险图片" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "查看大图：系统结构图" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "系统结构图" })).toHaveAttribute(
      "src",
      "/images/diagram.png",
    );
  });

  it("keeps safe links and displays unsafe Markdown and legacy links as text", () => {
    const { rerender } = render(
      <BlogEditor
        post={{
          ...basePost,
          postcontent: {
            format: "markdown",
            markdown: "[官方文档](https://example.com/docs) [危险链接](javascript:alert%281%29)",
          },
        }}
      />,
    );

    expect(screen.getByRole("link", { name: "官方文档" })).toHaveAttribute(
      "href",
      "https://example.com/docs",
    );
    expect(screen.getByRole("link", { name: "官方文档" })).toHaveAttribute(
      "rel",
      "noreferrer noopener",
    );
    expect(screen.queryByRole("link", { name: "危险链接" })).not.toBeInTheDocument();
    expect(screen.getByText("危险链接")).toBeInTheDocument();

    rerender(
      <BlogEditor
        post={{
          ...basePost,
          postcontent: {
            content: {
              type: "doc",
              content: [
                {
                  type: "paragraph",
                  content: [
                    {
                      type: "text",
                      text: "不执行的旧链接",
                      marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
                    },
                  ],
                },
              ],
            },
          },
        }}
      />,
    );

    expect(screen.queryByRole("link", { name: "不执行的旧链接" })).not.toBeInTheDocument();
    expect(screen.getByText("不执行的旧链接")).toBeInTheDocument();
  });

  it("builds a matching outline and skips headings inside code fences", () => {
    const headings = getArticleHeadings(
      ["## 可见标题", "", "```md", "## 代码里的标题", "```", "", "下一个标题", "---"].join("\n"),
    );

    expect(headings).toEqual([
      { id: "可见标题", text: "可见标题", level: 2 },
      { id: "下一个标题", text: "下一个标题", level: 2 },
    ]);
  });

  it("counts Chinese characters and non-Chinese words for reading time", () => {
    expect(countReadingUnits("中文 Hello，世界 42")).toBe(6);
    expect(estimateReadingMinutes("短文")).toBe(1);
    expect(estimateReadingMinutes("中".repeat(301))).toBe(2);
  });
});

it("renders stored Markdown when legacy format metadata is missing", () => {
  render(
    <BlogEditor post={{ ...basePost, postcontent: { markdown: "Recovered **Markdown**" } }} />,
  );
  expect(screen.getByText("Markdown").tagName).toBe("STRONG");
});

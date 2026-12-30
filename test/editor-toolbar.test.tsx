import { describe, it, expect, vi, beforeAll } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Editor } from "@tiptap/core";
import Document from "@tiptap/extension-document";
import Paragraph from "@tiptap/extension-paragraph";
import Text from "@tiptap/extension-text";
import StarterKit from "@tiptap/starter-kit";
import EditorToolbar from "@/components/blogs/editor-toolbar";

// jsdom does not implement DOM measurement APIs used by prosemirror-view
// (singleRect / coordsAtPos / scrollToSelection). Provide minimal mocks.
beforeAll(() => {
  const rect = {
    width: 100,
    height: 20,
    top: 0,
    left: 0,
    bottom: 20,
    right: 100,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  };
  if (!Element.prototype.getClientRects) {
    Element.prototype.getClientRects = vi.fn(() => [rect] as unknown as DOMRectList);
  }
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = vi.fn(() => [rect] as unknown as DOMRectList);
  }
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = vi.fn(() => rect as DOMRect);
  }
});

function createEditor() {
  return new Editor({
    extensions: [Document, Paragraph, Text, StarterKit.configure({ document: false })],
    content: "<p>hello world</p>",
  });
}

describe("EditorToolbar", () => {
  it("renders nothing when editor is null", () => {
    const { container } = render(<EditorToolbar editor={null} />);
    expect(container.firstChild).toBeNull();
  });

  it("renders toolbar buttons when editor is provided", () => {
    const editor = createEditor();
    render(<EditorToolbar editor={editor} />);
    // The toolbar has buttons with tooltips
    expect(screen.getByText("撤销")).toBeInTheDocument();
    expect(screen.getByText("重做")).toBeInTheDocument();
    expect(screen.getByText("粗体")).toBeInTheDocument();
    editor.destroy();
  });

  it("toggles bold on click", async () => {
    const editor = createEditor();
    render(<EditorToolbar editor={editor} />);
    // Select all text first
    editor.commands.selectAll();
    const boldButton = screen.getByText("粗体").closest("button")!;
    await userEvent.click(boldButton);
    expect(editor.isActive("bold")).toBe(true);
    editor.destroy();
  });

  it("toggles heading level 1", async () => {
    const editor = createEditor();
    render(<EditorToolbar editor={editor} />);
    editor.commands.selectAll();
    const h1Button = screen.getByText("一级标题").closest("button")!;
    await userEvent.click(h1Button);
    expect(editor.isActive("heading", { level: 1 })).toBe(true);
    editor.destroy();
  });
});

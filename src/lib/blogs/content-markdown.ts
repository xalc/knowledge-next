import { legacyToMarkdown } from "./legacy-markdown";

type StoredContent = {
  format?: "markdown" | "tiptap" | null;
  markdown?: string | null;
  content?: unknown;
};

export function contentAsMarkdown(postcontent: StoredContent | null | undefined): {
  markdown: string;
  format: "markdown" | "tiptap";
  warnings: string[];
} {
  if (
    postcontent?.format === "markdown" ||
    (!postcontent?.format && typeof postcontent?.markdown === "string")
  ) {
    const markdown =
      postcontent.markdown ??
      (typeof postcontent.content === "string" ? postcontent.content : undefined);
    if (typeof markdown === "string") return { markdown, format: "markdown", warnings: [] };
    return { markdown: "", format: "markdown", warnings: ["Markdown 正文缺失或格式错误"] };
  }

  const converted = legacyToMarkdown(postcontent?.content);
  return { ...converted, format: "tiptap" };
}

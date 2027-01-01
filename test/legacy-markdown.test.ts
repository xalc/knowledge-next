import { describe, expect, it } from "vitest";
import { marked } from "marked";
import { legacyToMarkdown } from "@/lib/blogs/legacy-markdown";

const text = (value: string, ...marks: { type: string }[]) => ({
  type: "text",
  text: value,
  marks,
});
const paragraph = (...content: unknown[]) => ({ type: "paragraph", content });
const document = (...content: unknown[]) => ({ type: "doc", content });

describe("legacy Markdown conversion", () => {
  it("keeps a multiline heading together and does not turn indented prose into code", () => {
    const br = { type: "hardBreak" };
    const result = legacyToMarkdown(
      document(
        { type: "heading", attrs: { level: 3 }, content: [br, text("Part"), br, text("One")] },
        paragraph(text("    53*7 grid"), br, text("     second line")),
        paragraph(text("https://example.org/a-b#note")),
      ),
    );
    const html = marked.parse(result.markdown);
    expect(html).toContain("<h3>Part One</h3>");
    expect(html).toContain("53*7 grid");
    expect(html).not.toContain("<pre>");
    expect(html).toContain("https://example.org/a-b#note");
    expect(html).not.toContain("<a ");
  });

  it("preserves code span backticks, edge spaces and literal HTML and entities", () => {
    const converted = legacyToMarkdown(
      document(
        paragraph(text("a`b", { type: "code" })),
        paragraph(text(" ` padded ` ", { type: "code" })),
        paragraph(text("<b>literal</b> &amp;")),
      ),
    );
    const html = marked.parse(converted.markdown);
    expect(html).toContain("<code>a`b</code>");
    expect(html).toContain("<code> ` padded ` </code>");
    expect(html).toContain("&lt;b&gt;literal&lt;/b&gt; &amp;amp;");
    expect(converted.warnings).toEqual([]);
  });

  it("reads stringified Tiptap documents and warns on malformed data", () => {
    const source = document(paragraph(text("hello", { type: "bold" })));
    expect(legacyToMarkdown(JSON.stringify(source))).toEqual(legacyToMarkdown(source));
    expect(legacyToMarkdown("{bad JSON").warnings).toContain(
      "旧正文不是有效的 Tiptap 文档，无法转换",
    );
  });

  it("persists task state and nested list paragraph boundaries", () => {
    const converted = legacyToMarkdown(
      document(
        {
          type: "taskList",
          content: [
            { type: "taskItem", attrs: { checked: true }, content: [paragraph(text("done"))] },
          ],
        },
        {
          type: "bulletList",
          content: [
            {
              type: "listItem",
              content: [
                paragraph(text("first")),
                {
                  type: "bulletList",
                  content: [{ type: "listItem", content: [paragraph(text("nested"))] }],
                },
                paragraph(text("tail")),
              ],
            },
          ],
        },
      ),
    );
    const html = marked.parse(converted.markdown);
    expect(html).toContain('checked="" disabled="" type="checkbox"');
    expect(html).toMatch(/<li><p>first<\/p>\s*<ul>\s*<li>nested<\/li>\s*<\/ul>\s*<p>tail<\/p>/);
  });

  it("keeps table pipes, image alt and title", () => {
    const converted = legacyToMarkdown(
      document(
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [{ type: "tableHeader", content: [paragraph(text("A | B"))] }],
            },
            { type: "tableRow", content: [{ type: "tableCell", content: [paragraph(text("C"))] }] },
          ],
        },
        { type: "image", attrs: { src: "/images/a.png", alt: "image]", title: 'title "quote"' } },
      ),
    );
    const html = marked.parse(converted.markdown);
    expect(html).toContain("<th>A | B</th>");
    expect(html).toContain('src="/images/a.png" alt="image]" title="title &quot;quote&quot;"');
    expect(converted.warnings).toEqual([]);
  });

  it("warns about line breaks inside inline code and resized images", () => {
    const converted = legacyToMarkdown(
      document(paragraph(text("a\nb", { type: "code" })), {
        type: "image",
        attrs: { src: "/images/a.png", width: 600 },
      }),
    );
    expect(converted.warnings).toContain("行内代码的换行无法由 Markdown 无损表示");
    expect(converted.warnings).toContain("旧正文中的图片尺寸或对齐方式无法由 Markdown 无损表示");
  });
});

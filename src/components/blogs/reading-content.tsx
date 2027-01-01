import React, { Children, isValidElement, type ReactNode } from "react";
import ReactMarkdown, { type Components } from "react-markdown";
import { marked, type Token } from "marked";
import remarkGfm from "remark-gfm";
import styles from "./reading.module.css";
import { CodeBlock, getCodeText } from "./code-block";

export type ArticleHeading = { id: string; text: string; level: number };
export type BlogContentShape = {
  format?: unknown;
  markdown?: unknown;
  content?: unknown;
};

type JsonRecord = Record<string, unknown>;
type HeadingSlugger = { counts: Map<string, number> };

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getContent(value: unknown): unknown[] {
  return isRecord(value) && Array.isArray(value.content) ? value.content : [];
}

function plainHeadingText(value: string): string {
  return value
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/\\([\\`*_{}()#+.!>-]|\[|\])/g, "$1")
    .replace(/[*_~]/g, "")
    .trim();
}

function slugBase(text: string): string {
  const slug = text
    .toLocaleLowerCase("zh-CN")
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "");
  return slug || "section";
}

function makeHeadingId(text: string, slugger: HeadingSlugger): string {
  const base = slugBase(text);
  const count = slugger.counts.get(base) ?? 0;
  slugger.counts.set(base, count + 1);
  return count === 0 ? base : `${base}-${count + 1}`;
}

function markdownHeadingText(markdown: string): Array<{ level: number; text: string }> {
  const result: Array<{ level: number; text: string }> = [];
  const visit = (tokens: Token[]) => {
    for (const token of tokens) {
      if (token.type === "heading") {
        const text = plainHeadingText(token.text);
        if (text) result.push({ level: token.depth, text });
      }

      if ("tokens" in token && Array.isArray(token.tokens)) visit(token.tokens);
      if ("items" in token && Array.isArray(token.items)) {
        for (const item of token.items) {
          if ("tokens" in item && Array.isArray(item.tokens)) visit(item.tokens);
        }
      }
    }
  };
  visit(marked.lexer(markdown, { gfm: true }));
  return result;
}

function valueText(value: unknown): string {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return value.map(valueText).join("");
  if (!isRecord(value)) return "";
  if (value.type === "text" && typeof value.text === "string") return value.text;
  return getContent(value).map(valueText).join("");
}

function legacyHeadingText(content: unknown): Array<{ level: number; text: string }> {
  const result: Array<{ level: number; text: string }> = [];
  const visit = (value: unknown) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!isRecord(value)) return;
    if (value.type === "heading") {
      const attrs = isRecord(value.attrs) ? value.attrs : {};
      const level = typeof attrs.level === "number" ? Math.min(6, Math.max(1, attrs.level)) : 2;
      const text = valueText(value);
      if (text) result.push({ level, text });
    }
    getContent(value).forEach(visit);
  };
  visit(content);
  return result;
}

function withIds(headings: Array<{ level: number; text: string }>): ArticleHeading[] {
  const slugger: HeadingSlugger = { counts: new Map() };
  return headings.map(heading => ({ ...heading, id: makeHeadingId(heading.text, slugger) }));
}

export function getArticleHeadings(markdown: string): ArticleHeading[] {
  return withIds(markdownHeadingText(markdown));
}

export function getLegacyHeadings(content: unknown): ArticleHeading[] {
  return withIds(legacyHeadingText(content));
}

export function getContentHeadings(postcontent: unknown): ArticleHeading[] {
  const content = getBlogContent(postcontent);
  return content.kind === "markdown"
    ? getArticleHeadings(content.markdown)
    : getLegacyHeadings(content.content);
}

export function getContentText(postcontent: unknown): string {
  const content = getBlogContent(postcontent);
  return content.kind === "markdown" ? content.markdown : valueText(content.content);
}

export function getBlogContent(
  postcontent: unknown,
): { kind: "markdown"; markdown: string } | { kind: "legacy"; content: unknown } {
  const record = isRecord(postcontent) ? postcontent : {};
  if (
    (record.format === "markdown" || record.format == null) &&
    typeof record.markdown === "string"
  ) {
    return { kind: "markdown", markdown: record.markdown };
  }
  if (record.format === "markdown" && typeof record.content === "string") {
    return { kind: "markdown", markdown: record.content };
  }

  let content = record.content;
  if (typeof content === "string") {
    try {
      content = JSON.parse(content) as unknown;
    } catch {
      content = null;
    }
  }
  return { kind: "legacy", content };
}

export function countReadingUnits(value: string): number {
  const chineseCharacters = value.match(/[\u3400-\u9fff]/g)?.length ?? 0;
  const otherWords = value.replace(/[\u3400-\u9fff]/g, " ").match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  return chineseCharacters + otherWords;
}

export function estimateReadingMinutes(value: string): number {
  return Math.max(1, Math.ceil(countReadingUnits(value) / 300));
}

function safeUrl(value: unknown, allowMail = false): string | undefined {
  if (typeof value !== "string") return undefined;
  const url = value.trim();
  if (!url || url.startsWith("//")) return undefined;
  if (/^(https?:\/\/|\/|\.\/|\.\.\/|#)/i.test(url)) return url;
  if (allowMail && /^(mailto:|tel:)/i.test(url)) return url;
  return undefined;
}

export function BlogImage({
  src,
  alt = "",
  width,
}: {
  src: unknown;
  alt?: string;
  width?: unknown;
}) {
  const safeSrc = safeUrl(src);
  if (!safeSrc) return null;

  const style: React.CSSProperties = {};
  if (typeof width === "string" && /^(\d+(\.\d+)?%|\d+(\.\d+)?px|auto)$/.test(width)) {
    style.width = width;
  } else if (typeof width === "number" && Number.isFinite(width) && width > 0) {
    style.width = `${Math.min(width, 1600)}px`;
  }

  return (
    <button
      type="button"
      className="blog-image-trigger"
      data-blog-image
      data-src={safeSrc}
      data-alt={alt}
      aria-label={`查看大图：${alt || "文章图片"}`}
      style={style}
    >
      <img src={safeSrc} alt={alt} loading="lazy" />
    </button>
  );
}

function headingComponent(
  level: number,
  headingIds: ArticleHeading[] | undefined,
  index: { value: number },
) {
  function ArticleHeadingElement({ children }: { children?: ReactNode }) {
    const id = headingIds
      ? (headingIds[index.value++]?.id ?? slugBase(valueText(children)))
      : undefined;
    return React.createElement(`h${level}`, { id }, children);
  }
  ArticleHeadingElement.displayName = `ArticleHeading${level}`;
  return ArticleHeadingElement;
}

function markdownCodeBlock(children: ReactNode) {
  const child = Children.toArray(children)[0];
  if (!isValidElement(child)) return <pre>{children}</pre>;
  const props = child.props as { className?: string; children?: ReactNode };
  const language = props.className?.match(/(?:^|\s)language-([\w+-]+)/)?.[1];
  return <CodeBlock code={getCodeText(props.children)} language={language} />;
}

function MarkdownContent({
  markdown,
  headings,
}: {
  markdown: string;
  headings?: ArticleHeading[];
}) {
  const headingIndex = { value: 0 };
  const components: Components = {
    h1: headingComponent(1, headings, headingIndex),
    h2: headingComponent(2, headings, headingIndex),
    h3: headingComponent(3, headings, headingIndex),
    h4: headingComponent(4, headings, headingIndex),
    h5: headingComponent(5, headings, headingIndex),
    h6: headingComponent(6, headings, headingIndex),
    pre: ({ children }) => markdownCodeBlock(children),
    code: ({ children, className }) => {
      if (className) return <code className={className}>{children}</code>;
      return <code>{children}</code>;
    },
    img: ({ src, alt }) => <BlogImage src={src} alt={alt || ""} />,
    a: ({ href, children }) => {
      const safeHref = safeUrl(href, true);
      if (!safeHref) return <>{children}</>;
      const external = /^https?:\/\//i.test(safeHref);
      return (
        <a href={safeHref} {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}>
          {children}
        </a>
      );
    },
  };

  return (
    <div className={styles.prose}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} skipHtml components={components}>
        {markdown}
      </ReactMarkdown>
    </div>
  );
}

function markText(text: string, marks: unknown): ReactNode {
  if (!Array.isArray(marks)) return text;
  return marks.reduceRight<ReactNode>((content, mark) => {
    if (!isRecord(mark) || typeof mark.type !== "string") return content;
    const attrs = isRecord(mark.attrs) ? mark.attrs : {};
    switch (mark.type) {
      case "bold":
        return <strong>{content}</strong>;
      case "italic":
        return <em>{content}</em>;
      case "strike":
        return <del>{content}</del>;
      case "code":
        return <code>{content}</code>;
      case "link": {
        const href = safeUrl(attrs.href, true);
        if (!href) return content;
        const external = /^https?:\/\//i.test(href);
        return (
          <a href={href} {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}>
            {content}
          </a>
        );
      }
      default:
        return content;
    }
  }, text);
}

type LegacyRenderState = { headingIndex: number; headings?: ArticleHeading[] };

function renderLegacyNode(value: unknown, key: string, state: LegacyRenderState): ReactNode {
  if (Array.isArray(value)) {
    return value.map((child, index) => renderLegacyNode(child, `${key}-${index}`, state));
  }
  if (!isRecord(value)) return null;

  const type = typeof value.type === "string" ? value.type : "";
  const attrs = isRecord(value.attrs) ? value.attrs : {};
  const children = getContent(value).map((child, index) =>
    renderLegacyNode(child, `${key}-${index}`, state),
  );
  const text = typeof value.text === "string" ? markText(value.text, value.marks) : null;
  const level = typeof attrs.level === "number" ? Math.min(6, Math.max(1, attrs.level)) : 2;

  switch (type) {
    case "doc":
      return <React.Fragment key={key}>{children}</React.Fragment>;
    case "text":
      return <React.Fragment key={key}>{text}</React.Fragment>;
    case "paragraph":
      return <p key={key}>{children}</p>;
    case "heading": {
      const headings = state.headings;
      return React.createElement(
        `h${level}`,
        {
          key,
          id: headings
            ? (headings[state.headingIndex++]?.id ?? slugBase(valueText(value)))
            : undefined,
        },
        children,
      );
    }
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return (
        <ol key={key} start={typeof attrs.start === "number" ? attrs.start : undefined}>
          {children}
        </ol>
      );
    case "listItem":
      return <li key={key}>{children}</li>;
    case "taskList":
      return (
        <ul key={key} className="contains-task-list">
          {children}
        </ul>
      );
    case "taskItem":
      return (
        <li key={key} className="task-list-item">
          <input type="checkbox" checked={attrs.checked === true} readOnly aria-label="任务状态" />
          <span>{children}</span>
        </li>
      );
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "codeBlock": {
      const code = getContent(value).map(valueText).join("");
      const language = typeof attrs.language === "string" ? attrs.language : undefined;
      return <CodeBlock key={key} code={code} language={language} />;
    }
    case "horizontalRule":
      return <hr key={key} />;
    case "hardBreak":
      return <br key={key} />;
    case "image":
    case "imageBlock":
      return (
        <BlogImage
          key={key}
          src={attrs.src}
          alt={typeof attrs.alt === "string" ? attrs.alt : ""}
          width={attrs.width}
        />
      );
    case "details":
      return (
        <details key={key} open={attrs.open === true}>
          {children}
        </details>
      );
    case "detailsSummary":
      return <summary key={key}>{children}</summary>;
    case "detailsContent":
      return <div key={key}>{children}</div>;
    case "table":
      return (
        <table key={key}>
          <tbody>{children}</tbody>
        </table>
      );
    case "tableRow":
      return <tr key={key}>{children}</tr>;
    case "tableCell":
      return <td key={key}>{children}</td>;
    case "tableHeader":
      return (
        <th key={key} scope="col">
          {children}
        </th>
      );
    default:
      return children.length ? <React.Fragment key={key}>{children}</React.Fragment> : null;
  }
}

function LegacyContent({ content, headings }: { content: unknown; headings?: ArticleHeading[] }) {
  const state: LegacyRenderState = { headingIndex: 0, headings };
  const body = renderLegacyNode(content, "legacy-root", state);
  return <div className={styles.prose}>{body || <p>这篇文章暂无正文。</p>}</div>;
}

export default function ReadingContent({
  postcontent,
  preview = false,
}: {
  postcontent: BlogContentShape | unknown;
  /** Multiple draft previews can share a page. Only the public reader needs TOC anchors. */
  preview?: boolean;
}) {
  const content = getBlogContent(postcontent);
  if (content.kind === "markdown") {
    const headings = preview ? undefined : getArticleHeadings(content.markdown);
    return <MarkdownContent markdown={content.markdown} headings={headings} />;
  }

  const headings = preview ? undefined : getLegacyHeadings(content.content);
  return <LegacyContent content={content.content} headings={headings} />;
}

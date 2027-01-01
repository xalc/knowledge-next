type JsonObject = Record<string, unknown>;
type WarningCollector = { values: string[]; seen: Set<string> };

function isObject(value: unknown): value is JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function warn(collector: WarningCollector, message: string) {
  if (!collector.seen.has(message)) {
    collector.seen.add(message);
    collector.values.push(message);
  }
}

function escapeText(value: string): string {
  // Keep plain URLs as text. GFM would include literal backslashes in an autolink.
  return value
    .replace(/([\\`*_{}[\]()#+\-.!|<>&~])/g, "\\$1")
    .replace(/(https?):\/\//gi, "$1\\://");
}

function escapeTableCell(value: string, collector: WarningCollector): string {
  if (/\r?\n/.test(value)) warn(collector, "旧表格中的多行内容无法由 GFM Markdown 无损表示");
  // Inline text already escapes pipes. Only escape a pipe that is not escaped.
  return value
    .replace(
      /(\\*)\|/g,
      (_, slashes: string) => `${slashes}${slashes.length % 2 === 0 ? "\\" : ""}|`,
    )
    .replace(/\r?\n/g, " ");
}

function childrenOf(node: JsonObject): JsonObject[] {
  return Array.isArray(node.content) ? node.content.filter(isObject) : [];
}

function marksOf(node: JsonObject): JsonObject[] {
  return Array.isArray(node.marks) ? node.marks.filter(isObject) : [];
}

function warnOnUnsupportedAlignment(node: JsonObject, collector: WarningCollector) {
  const attrs = isObject(node.attrs) ? node.attrs : {};
  if (typeof attrs.textAlign === "string" && attrs.textAlign !== "left") {
    warn(collector, "旧正文中的对齐方式无法由 Markdown 无损表示");
  }
}

function codeSpan(text: string, collector: WarningCollector): string {
  if (/[\r\n]/.test(text)) warn(collector, "行内代码的换行无法由 Markdown 无损表示");
  const longestRun = Math.max(0, ...(text.match(/`+/g) ?? []).map(run => run.length));
  const fence = "`".repeat(Math.max(1, longestRun + 1));
  const pad =
    /^`|`$/.test(text) || (text.startsWith(" ") && text.endsWith(" ") && /[^ ]/.test(text))
      ? " "
      : "";
  return `${fence}${pad}${text}${pad}${fence}`;
}

function wrapMark(text: string, marker: string) {
  return text.replace(
    /^(\s*)(\S[\s\S]*?)(\s*)$/,
    (_, leading, body, trailing) => `${leading}${marker}${body}${marker}${trailing}`,
  );
}

function destination(value: string, collector: WarningCollector) {
  if (/[<>\r\n]/.test(value)) warn(collector, "正文中的图片或链接 URL 包含需要转换的字符");
  const escaped = value
    .replace(/[<>\r\n]/g, char => encodeURIComponent(char))
    .replace(/[\\&]/g, "\\$&");
  return `<${escaped}>`;
}

function imageOrLinkTitle(value: unknown, collector: WarningCollector) {
  if (typeof value !== "string" || !value) return "";
  if (/[\r\n]/.test(value)) warn(collector, "正文中的图片或链接标题包含换行");
  return ` "${value.replace(/[\r\n]/g, " ").replace(/[\\"]/g, "\\$&")}"`;
}

function inline(node: JsonObject, collector: WarningCollector): string {
  if (node.type === "hardBreak") return "  \n";
  if (node.type !== "text") {
    warn(collector, `正文包含无法无损转换的行内节点：${String(node.type ?? "未知")}`);
    return childrenOf(node)
      .map(child => inline(child, collector))
      .join("");
  }

  const marks = marksOf(node);
  const text = typeof node.text === "string" ? node.text : "";
  let result = marks.some(mark => mark.type === "code")
    ? codeSpan(text, collector)
    : escapeText(text);
  for (const mark of marks) {
    const attrs = isObject(mark.attrs) ? mark.attrs : {};
    switch (mark.type) {
      case "bold":
        result = wrapMark(result, "**");
        break;
      case "italic":
        result = wrapMark(result, "*");
        break;
      case "strike":
        result = wrapMark(result, "~~");
        break;
      case "code":
        break;
      case "link": {
        const href = typeof attrs.href === "string" ? attrs.href : "";
        if (!href) {
          warn(collector, "正文链接缺少 URL，已保留链接文字");
          break;
        }
        if (!/^(?:https?:|mailto:|tel:|\/(?!\/)|\.\.?\/|#)/i.test(href)) {
          warn(collector, "正文链接使用了不支持的协议，已保留链接文字");
          break;
        }
        result = `[${result}](${destination(href, collector)}${imageOrLinkTitle(attrs.title, collector)})`;
        break;
      }
      default:
        warn(collector, `正文包含无法无损转换的格式标记：${String(mark.type ?? "未知")}`);
        break;
    }
  }
  return result;
}

function renderBlocks(nodes: JsonObject[], collector: WarningCollector): string[] {
  const result: string[] = [];

  for (const node of nodes) {
    const children = childrenOf(node);
    switch (node.type) {
      case "paragraph": {
        warnOnUnsupportedAlignment(node, collector);
        // Leading spaces on a rich text paragraph must not start a code block.
        const paragraph = children.map(child => inline(child, collector)).join("");
        result.push(paragraph.trim().replace(/^[ \t]+(?=\S)/gm, ""));
        break;
      }
      case "heading": {
        warnOnUnsupportedAlignment(node, collector);
        const attrs = isObject(node.attrs) ? node.attrs : {};
        const level = typeof attrs.level === "number" ? Math.min(Math.max(attrs.level, 1), 6) : 1;
        // An ATX heading ends at the first newline. Keep its entire label together.
        const label = children
          .map(child => inline(child, collector))
          .join("")
          .replace(/[ \t]*[\r\n]+[ \t]*/g, " ")
          .trim();
        result.push(`${"#".repeat(level)} ${label}`);
        break;
      }
      case "bulletList":
      case "orderedList":
      case "taskList": {
        const ordered = node.type === "orderedList";
        const attrs = isObject(node.attrs) ? node.attrs : {};
        let index = typeof attrs.start === "number" ? attrs.start : 1;
        const items = children.map(item => {
          const itemChildren = childrenOf(item);
          const isTask = node.type === "taskList" || item.type === "taskItem";
          const itemAttrs = isObject(item.attrs) ? item.attrs : {};
          const marker = isTask
            ? `- [${itemAttrs.checked === true ? "x" : " "}] `
            : ordered
              ? `${index++}. `
              : "- ";
          const [first = "", ...rest] = renderBlocks(itemChildren, collector)
            .join("\n\n")
            .split("\n");
          const indentation = " ".repeat(isTask ? 2 : marker.length);
          const continuation = rest.map(line => (line ? `${indentation}${line}` : "")).join("\n");
          return `${marker}${first}${rest.length ? `\n${continuation}` : ""}`;
        });
        result.push(items.join("\n"));
        break;
      }
      case "listItem":
      case "taskItem":
        result.push(...renderBlocks(children, collector));
        break;
      case "blockquote": {
        const quoted = renderBlocks(children, collector)
          .join("\n\n")
          .split("\n")
          .map(line => (line ? `> ${line}` : ">"))
          .join("\n");
        result.push(quoted);
        break;
      }
      case "codeBlock": {
        const attrs = isObject(node.attrs) ? node.attrs : {};
        const language = typeof attrs.language === "string" ? attrs.language : "";
        const code = children
          .map(child => (typeof child.text === "string" ? child.text : ""))
          .join("");
        const longestRun = Math.max(0, ...(code.match(/`+/g) ?? []).map(run => run.length));
        const fence = "`".repeat(Math.max(3, longestRun + 1));
        result.push(`${fence}${language}\n${code}\n${fence}`);
        break;
      }
      case "horizontalRule":
        result.push("---");
        break;
      case "imageBlock":
      case "image": {
        const attrs = isObject(node.attrs) ? node.attrs : {};
        const src = typeof attrs.src === "string" ? attrs.src : "";
        if (!src) {
          warn(collector, "正文图片缺少 URL，已跳过");
          break;
        }
        if (
          (attrs.width != null && attrs.width !== "100%") ||
          (typeof attrs.align === "string" && attrs.align !== "center")
        ) {
          warn(collector, "旧正文中的图片尺寸或对齐方式无法由 Markdown 无损表示");
        }
        const alt = typeof attrs.alt === "string" ? attrs.alt : "";
        if (/[\r\n]/.test(alt)) warn(collector, "正文图片的替代文字包含换行");
        result.push(
          `![${escapeText(alt.replace(/[\r\n]/g, " "))}](${destination(src, collector)}${imageOrLinkTitle(attrs.title, collector)})`,
        );
        break;
      }
      case "table": {
        const rows = children.map(row => childrenOf(row));
        if (rows.length === 0) break;
        const renderCell = (cell: JsonObject) => {
          const blocks = renderBlocks(childrenOf(cell), collector);
          if (blocks.length > 1) warn(collector, "旧表格中的多段内容无法由 GFM Markdown 无损表示");
          return escapeTableCell(blocks.join(" "), collector);
        };
        const headerNodes = rows[0];
        const header = headerNodes.map(renderCell);
        const width = Math.max(header.length, ...rows.slice(1).map(row => row.length));
        const paddedHeader = Array.from({ length: width }, (_, i) => header[i] ?? "");
        for (const row of rows) {
          for (const cell of row) {
            const attrs = isObject(cell.attrs) ? cell.attrs : {};
            if (
              (attrs.colspan !== undefined && attrs.colspan !== 1) ||
              (attrs.rowspan !== undefined && attrs.rowspan !== 1)
            ) {
              warn(collector, "旧表格的合并单元格无法由 GFM Markdown 无损表示");
            }
          }
        }
        const separator = paddedHeader.map((_, i) => {
          const attrs = isObject(headerNodes[i]?.attrs) ? headerNodes[i].attrs : {};
          switch (attrs.align) {
            case "left":
              return ":---";
            case "center":
              return ":---:";
            case "right":
              return "---:";
            default:
              return "---";
          }
        });
        const lines = [
          `| ${paddedHeader.join(" | ")} |`,
          `| ${separator.join(" | ")} |`,
          ...rows.slice(1).map(row => {
            const cells = row.map(renderCell);
            return `| ${Array.from({ length: width }, (_, i) => cells[i] ?? "").join(" | ")} |`;
          }),
        ];
        result.push(lines.join("\n"));
        break;
      }
      case "tableRow":
      case "tableHeader":
      case "tableCell":
        result.push(children.map(child => inline(child, collector)).join(""));
        break;
      case "details":
      case "detailsContent":
      case "detailsSummary":
        warn(collector, "正文折叠块已展开为普通 Markdown 内容");
        result.push(...renderBlocks(children, collector));
        break;
      case "doc":
        result.push(...renderBlocks(children, collector));
        break;
      default:
        warn(collector, `正文包含无法无损转换的节点：${String(node.type ?? "未知")}`);
        if (children.length) result.push(...renderBlocks(children, collector));
        break;
    }
  }

  return result;
}

export function legacyToMarkdown(content: unknown): { markdown: string; warnings: string[] } {
  const collector: WarningCollector = { values: [], seen: new Set() };
  if (typeof content === "string") {
    try {
      content = JSON.parse(content);
    } catch {
      content = null;
    }
  }
  if (!isObject(content) || content.type !== "doc") {
    return {
      markdown: "",
      warnings: ["旧正文不是有效的 Tiptap 文档，无法转换"],
    };
  }

  const markdown = renderBlocks(childrenOf(content), collector).join("\n\n").trim();
  if (!markdown) warn(collector, "旧正文转换后为空，可能有内容无法转换");
  return { markdown, warnings: collector.values };
}

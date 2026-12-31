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
  return value.replace(/([\\`*_{}[\]()#+\-.!|>~])/g, "\\$1");
}

function escapeTableCell(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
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
    ? text.replace(/`/g, "\\`")
    : escapeText(text);
  for (const mark of marks) {
    const attrs = isObject(mark.attrs) ? mark.attrs : {};
    switch (mark.type) {
      case "bold":
        result = `**${result}**`;
        break;
      case "italic":
        result = `*${result}*`;
        break;
      case "strike":
        result = `~~${result}~~`;
        break;
      case "code":
        result = `\`${result.replace(/`/g, "\\`")}\``;
        break;
      case "link": {
        const href = typeof attrs.href === "string" ? attrs.href : "";
        if (!href) {
          warn(collector, "正文链接缺少 URL，已保留链接文字");
          break;
        }
        if (!/^(?:https?:|mailto:|\/|#)/i.test(href)) {
          warn(collector, "正文链接使用了不支持的协议，已保留链接文字");
          break;
        }
        result = `[${result}](<${href.replace(/[>\n\r]/g, "")}>`;
        if (typeof attrs.title === "string" && attrs.title) {
          result += ` "${attrs.title.replace(/["\n\r]/g, "")}"`;
        }
        result += ")";
        break;
      }
      default:
        warn(collector, `正文包含无法无损转换的格式标记：${String(mark.type ?? "未知")}`);
        break;
    }
  }
  return result;
}

function renderBlocks(nodes: JsonObject[], collector: WarningCollector, depth = 0): string[] {
  const result: string[] = [];

  for (const node of nodes) {
    const children = childrenOf(node);
    switch (node.type) {
      case "paragraph":
        warnOnUnsupportedAlignment(node, collector);
        result.push(children.map(child => inline(child, collector)).join(""));
        break;
      case "heading": {
        warnOnUnsupportedAlignment(node, collector);
        const attrs = isObject(node.attrs) ? node.attrs : {};
        const level = typeof attrs.level === "number" ? Math.min(Math.max(attrs.level, 1), 6) : 1;
        result.push(
          `${"#".repeat(level)} ${children.map(child => inline(child, collector)).join("")}`,
        );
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
            ? `[${itemAttrs.checked === true ? "x" : " "}] `
            : ordered
              ? `${index++}. `
              : "- ";
          const rendered = renderBlocks(itemChildren, collector, depth + 1);
          const first = rendered.shift() ?? "";
          const indent = "  ".repeat(depth);
          const continuation = rendered.map(line => `${indent}  ${line}`).join("\n");
          return `${indent}${marker}${first}${continuation ? `\n${continuation}` : ""}`;
        });
        result.push(items.join("\n"));
        break;
      }
      case "listItem":
      case "taskItem":
        result.push(...renderBlocks(children, collector, depth));
        break;
      case "blockquote": {
        const quoted = renderBlocks(children, collector, depth)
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
          (typeof attrs.width === "string" && attrs.width !== "100%") ||
          (typeof attrs.align === "string" && attrs.align !== "center")
        ) {
          warn(collector, "旧正文中的图片尺寸或对齐方式无法由 Markdown 无损表示");
        }
        const alt = typeof attrs.alt === "string" ? attrs.alt.replace(/[\]\n\r]/g, "") : "";
        result.push(`![${alt}](<${src.replace(/[>\n\r]/g, "")}>)`);
        break;
      }
      case "table": {
        const rows = children.map(row => childrenOf(row));
        if (rows.length === 0) break;
        const renderCell = (cell: JsonObject) =>
          escapeTableCell(renderBlocks(childrenOf(cell), collector).join(" "));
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
        result.push(...renderBlocks(children, collector, depth));
        break;
      case "doc":
        result.push(...renderBlocks(children, collector, depth));
        break;
      default:
        warn(collector, `正文包含无法无损转换的节点：${String(node.type ?? "未知")}`);
        if (children.length) result.push(...renderBlocks(children, collector, depth));
        break;
    }
  }

  return result;
}

export function legacyToMarkdown(content: unknown): { markdown: string; warnings: string[] } {
  const collector: WarningCollector = { values: [], seen: new Set() };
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

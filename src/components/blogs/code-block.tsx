import { createLowlight, common } from "lowlight";
import type { ReactNode } from "react";
import { CopyCodeButton } from "./copy-code-button";

const lowlight = createLowlight(common);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function renderHighlightedNode(node: unknown, key: string): ReactNode {
  if (!isRecord(node) || typeof node.type !== "string") return null;
  if (node.type === "text") return typeof node.value === "string" ? node.value : null;
  if (node.type !== "element") return null;

  const properties = isRecord(node.properties) ? node.properties : {};
  const rawClassName = properties.className;
  const className = Array.isArray(rawClassName)
    ? rawClassName.filter((value): value is string => typeof value === "string").join(" ")
    : typeof rawClassName === "string"
      ? rawClassName
      : undefined;
  const children = Array.isArray(node.children) ? node.children : [];
  return (
    <span key={key} className={className}>
      {children.map((child, index) => renderHighlightedNode(child, `${key}-${index}`))}
    </span>
  );
}

function highlight(code: string, language?: string): ReactNode {
  if (!language || !/^[a-zA-Z0-9_+-]+$/.test(language)) return code;

  try {
    const tree = lowlight.highlight(language, code);
    return tree.children.map((child, index) => renderHighlightedNode(child, `hl-${index}`));
  } catch {
    return code;
  }
}

export function CodeBlock({ code, language }: { code: string; language?: string }) {
  const highlighted = highlight(code, language);

  return (
    <div className="blog-code-block">
      <div className="blog-code-toolbar">
        <span>{language || "代码"}</span>
        <CopyCodeButton code={code} />
      </div>
      <pre>
        <code className={language ? `language-${language}` : undefined}>{highlighted}</code>
      </pre>
    </div>
  );
}

export function getCodeText(children: ReactNode): string {
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(getCodeText).join("");
  if (children && typeof children === "object" && "props" in children) {
    return getCodeText((children as { props: { children?: ReactNode } }).props.children);
  }
  return "";
}

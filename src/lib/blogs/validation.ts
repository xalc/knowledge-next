import { marked } from "marked";
import { isSiteImagePath } from "./cover";
export const AI_POST_MAX_BODY_BYTES = 1024 * 1024;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export function isValidSlug(value: string): boolean {
  return value !== "new" && value.length <= 120 && SLUG_PATTERN.test(value);
}

export function validateMarkdown(content: string): string | null {
  try {
    const tokens = marked.lexer(content, { gfm: true });
    if (!tokens.some(token => token.type !== "space" && token.type !== "def")) {
      return "正文为空";
    }
    let problem = "";
    marked.walkTokens(tokens, token => {
      if (token.type === "html") problem = "不支持原始 HTML";
      if (
        token.type === "image" &&
        !isSiteImagePath(token.href) &&
        !/^https?:\/\//i.test(token.href)
      ) {
        problem = "请先上传图片并使用 HTTP、HTTPS 或本站图片地址";
      }
      if (token.type === "link") {
        const href = token.href.replace(/[\p{Cc}\s]/gu, "");
        if (/^[a-z][a-z\d+.-]*:/i.test(href) && !/^(https?:|mailto:|tel:)/i.test(href)) {
          problem = "不支持该链接协议";
        }
      }
    });
    return problem ? `正文 Markdown 校验失败：${problem}` : null;
  } catch {
    return "正文 Markdown 校验失败，请检查正文内容";
  }
}

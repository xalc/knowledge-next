import { strToU8, zipSync } from "fflate";
import { buildMarkdownExport } from "@/components/dashboard/markdown-export";
import type { ManagedPostDetail } from "./managed-post";

export function buildMarkdownArchive(posts: ManagedPostDetail[]) {
  const files: Record<string, Uint8Array> = {};
  const names = new Set<string>();
  const index = [
    "# 文章目录",
    "",
    `共 ${posts.length} 篇正式文章，按创建时间排列。图片沿用原链接。`,
    "",
    "编辑后可用 Blog Publisher 更新草稿。请保留原网址和版本时间，核对转换提示后再提交。",
    "",
  ];
  let warnings = 0;
  for (const post of posts) {
    // A pre-existing slug can be mixed case. Never let it create a nested path
    // or silently replace another file on case-insensitive filesystems.
    const stem = post.slug.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120) || "article";
    let name = stem;
    for (let suffix = 2; names.has(name.toLowerCase()); suffix++) name = `${stem}-${suffix}`;
    names.add(name.toLowerCase());
    const path = `articles/${name}.md`;
    files[path] = strToU8(buildMarkdownExport(post));
    const title = post.title.replace(/[\r\n]+/g, " ").replace(/([\\[\]<>*`_])/g, "\\$1");
    const status = post.status === "unpublished" ? " · 已下架" : "";
    const warning = post.warnings.length ? " · 请核对转换提示" : "";
    if (warning) warnings++;
    index.push(`- ${post.createdAt.slice(0, 10)} [${title}](${path})${status}${warning}`);
  }
  files["README.md"] = strToU8(index.join("\n") + "\n");
  return { bytes: zipSync(files), warnings };
}

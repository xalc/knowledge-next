import type { ManagedPostDetail, DraftDetail } from "@/app/dashboard/actions";

function quoteYaml(value: string): string {
  return JSON.stringify(value);
}

export function buildMarkdownExport(post: ManagedPostDetail | DraftDetail): string {
  const metadata = [
    "mode: update",
    `status: ${quoteYaml(post.status)}`,
    ...(post.status === "draft" ? [`draftId: ${quoteYaml(post.draftId)}`] : []),
    `title: ${quoteYaml(post.title)}`,
    `slug: ${quoteYaml(post.slug)}`,
    `description: ${quoteYaml(post.description)}`,
    `cover: ${quoteYaml(post.cover)}`,
    `date: ${quoteYaml(post.date)}`,
    `createdAt: ${quoteYaml(post.createdAt)}`,
    ...(post.format ? [`originalFormat: ${quoteYaml(post.format)}`] : []),
    `expectedUpdatedAt: ${quoteYaml(post.updatedAt)}`,
    `tags: ${JSON.stringify(post.tags)}`,
    ...(post.provenance.source ? [`source: ${quoteYaml(post.provenance.source)}`] : []),
    ...(post.provenance.agent ? [`agent: ${quoteYaml(post.provenance.agent)}`] : []),
    ...(post.provenance.model ? [`model: ${quoteYaml(post.provenance.model)}`] : []),
    ...(post.warnings.length
      ? ["conversion_warnings:", ...post.warnings.map(warning => `  - ${quoteYaml(warning)}`)]
      : []),
  ];
  return `---\n${metadata.join("\n")}\n---\n${post.markdown}`;
}

export function saveTextFile(filename: string, value: string) {
  saveFile(filename, new Blob([value], { type: "text/markdown;charset=utf-8" }));
}

export function saveFile(filename: string, value: Blob) {
  const url = URL.createObjectURL(value);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

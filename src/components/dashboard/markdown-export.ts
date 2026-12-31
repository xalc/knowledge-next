import type { ManagedPostDetail } from "@/app/dashboard/actions";

function quoteYaml(value: string): string {
  return JSON.stringify(value);
}

export function buildMarkdownExport(post: ManagedPostDetail): string {
  const metadata = [
    `title: ${quoteYaml(post.title)}`,
    `slug: ${quoteYaml(post.slug)}`,
    `description: ${quoteYaml(post.description)}`,
    `cover: ${quoteYaml(post.cover)}`,
    `date: ${quoteYaml(post.date)}`,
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

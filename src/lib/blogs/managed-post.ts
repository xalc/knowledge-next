import type { PostStatus } from "@prisma/client";
import { publicationStatus } from "./publication";
import { contentAsMarkdown } from "./content-markdown";

// The index never needs article bodies, user records or draft history.
export const summaryFields = {
  id: true,
  slug: true,
  title: true,
  description: true,
  cover: true,
  metadata: true,
  provenance: true,
  createdAt: true,
  updatedAt: true,
} as const;

type Provenance = {
  source?: string;
  agent?: string;
  model?: string;
};

type ManagedPostRecord = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover: string | null;
  createdAt: Date;
  updatedAt: Date;
  status?: PostStatus | null;
  metadata: { tags?: string[]; date?: string; author?: string };
  provenance?: Provenance | null;
  postcontent?: {
    format?: "markdown" | "tiptap" | null;
    markdown?: string | null;
    content?: unknown;
  } | null;
};

export type ManagedPostSummary = {
  id: string;
  slug: string;
  title: string;
  description: string;
  cover: string;
  tags: string[];
  source: string;
  date: string;
  createdAt: string;
  updatedAt: string;
  status: PostStatus;
};

export type ManagedPostDetail = ManagedPostSummary & {
  format?: "markdown" | "tiptap";
  markdown: string;
  warnings: string[];
  provenance: Provenance;
};

export function getProvenance(post: ManagedPostRecord): Provenance {
  const value = post.provenance;
  if (!value || typeof value !== "object") return {};
  return {
    source: typeof value.source === "string" ? value.source : undefined,
    agent: typeof value.agent === "string" ? value.agent : undefined,
    model: typeof value.model === "string" ? value.model : undefined,
  };
}

export function toSummary(post: ManagedPostRecord): ManagedPostSummary {
  const provenance = getProvenance(post);
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    description: post.description,
    cover: post.cover ?? "",
    tags: Array.isArray(post.metadata?.tags) ? post.metadata.tags : [],
    source: provenance.source?.trim() || "未标记来源",
    date: post.metadata?.date || post.createdAt.toISOString().slice(0, 10),
    createdAt: post.createdAt.toISOString(),
    updatedAt: post.updatedAt.toISOString(),
    status: publicationStatus(post.status),
  };
}

export function toDetail(post: ManagedPostRecord): ManagedPostDetail {
  return {
    ...toSummary(post),
    ...contentAsMarkdown(post.postcontent),
    provenance: getProvenance(post),
  };
}

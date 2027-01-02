export type Meta = {
  tags: string[];
  author: string;
};
export type BlogStats = {
  likes: number;
  views: number;
};
export type PostContent = {
  format?: "markdown" | "tiptap" | string | null;
  markdown?: string | null;
  content?: unknown;
};
export type BlogProvenance = {
  source: string;
  agent?: string | null;
  model?: string | null;
};
export type Blog = {
  id?: string;
  title: string;
  description: string;
  slug: string;
  metadata: Meta;
  stats: BlogStats;
  createdAt: Date | string | number;
  updatedAt: Date | string | number;
  cover?: string;
  readingMinutes?: number;
  postcontent?: PostContent;
  provenance?: BlogProvenance | null;
};

export type BlogDetail = Omit<Blog, "postcontent"> & { id: string; postcontent: PostContent };

import { describe, expect, it } from "vitest";
import matter from "gray-matter";
import type { DraftDetail, ManagedPostDetail } from "@/app/dashboard/actions";
import { buildMarkdownExport } from "@/components/dashboard/markdown-export";

type PostFields = {
  id: string;
  createdAt: string;
  source: string;
  updatedAt: string;
  date: string;
  title: string;
  slug: string;
  description: string;
  cover: string;
  tags: string[];
  provenance: Record<string, string>;
  markdown: string;
  warnings: string[];
};

const common: PostFields = {
  id: "post-123",
  createdAt: "2024-02-03T04:05:06.000Z",
  source: "editor",
  updatedAt: "2024-02-04T05:06:07.000Z",
  date: "2024-02-03",
  title: 'A title with "quotes"\nand a newline',
  slug: "UPPER-Case-Slug",
  description: "Description with detail",
  cover: "https://example.test/cover.png",
  tags: ["one", "two"],
  provenance: { source: "editor", agent: "writer", model: "model-x" },
  markdown: "# Body\n\nKeep **all** content intact.\n",
  warnings: ['First warning: "careful"', "Second warning\ncontinued"],
};

function parseExport(value: string) {
  return matter(value);
}

describe("buildMarkdownExport", () => {
  it("exports published posts as update documents and preserves metadata and body", () => {
    const post: ManagedPostDetail = { ...common, status: "published" };
    const result = parseExport(buildMarkdownExport(post));

    expect(result.data).toMatchObject({
      mode: "update",
      status: "published",
      title: common.title,
      slug: common.slug,
      description: common.description,
      cover: common.cover,
      date: common.date,
      expectedUpdatedAt: common.updatedAt,
      tags: common.tags,
      source: "editor",
      agent: "writer",
      model: "model-x",
      conversion_warnings: common.warnings,
    });
    expect(result.data).not.toHaveProperty("draftId");
    expect(result.content).toBe(common.markdown);
  });

  it("exports unpublished posts as update documents without a draft id", () => {
    const post: ManagedPostDetail = { ...common, status: "unpublished" };
    const result = parseExport(buildMarkdownExport(post));

    expect(result.data).toMatchObject({
      mode: "update",
      status: "unpublished",
      title: common.title,
      slug: common.slug,
      date: common.date,
      expectedUpdatedAt: common.updatedAt,
      conversion_warnings: common.warnings,
    });
    expect(result.data).not.toHaveProperty("draftId");
    expect(result.content).toBe(common.markdown);
  });

  it("exports drafts with draftId and preserves metadata and body", () => {
    const post: DraftDetail = {
      ...common,
      status: "draft",
      draftId: "draft-456",
      active: true,
      outdated: false,
      history: [],
    };
    const result = parseExport(buildMarkdownExport(post));

    expect(result.data).toMatchObject({
      mode: "update",
      status: "draft",
      draftId: "draft-456",
      title: common.title,
      slug: common.slug,
      date: common.date,
      expectedUpdatedAt: common.updatedAt,
      conversion_warnings: common.warnings,
    });
    expect(result.content).toBe(common.markdown);
  });
});

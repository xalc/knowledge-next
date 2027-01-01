import { expect, it } from "vitest";
import { buildIndex, noFilters } from "@/components/dashboard/post-index";

function article(id: string, updatedAt = "2026-01-09T15:30:00.000Z") {
  return {
    id,
    slug: id,
    title: id,
    description: "",
    tags: ["Intro"],
    cover: "",
    source: "blog",
    date: updatedAt.slice(0, 10),
    createdAt: updatedAt,
    updatedAt,
    status: "published" as const,
  };
}

it("counts each article once and keeps new drafts separate from removed posts", () => {
  const posts = [article("a"), { ...article("b"), status: "unpublished" as const }];
  const drafts = [
    { ...article("a"), slug: "renamed", status: "draft" as const },
    { ...article("d"), status: "draft" as const },
  ];
  const lookup = (scope: Parameters<typeof buildIndex>[3]) =>
    buildIndex(posts, drafts, noFilters, scope, false);
  expect(lookup("all").counts).toEqual({ all: 3, published: 1, unpublished: 1, draft: 2 });
  expect(lookup("all").entries[0].current.slug).toBe("renamed");
  expect(lookup("published").entries[0].current.slug).toBe("a");
  expect(lookup("unpublished").entries.map(e => e.current.slug)).toEqual(["b"]);
  expect(lookup("draft").entries[1].post).toBeUndefined();
});

it("filters tags and sources on Shanghai calendar days", () => {
  const late = article("late", "2026-01-09T16:00:00.000Z");
  const filters = {
    ...noFilters,
    query: "iNtRo",
    source: "blog",
    from: "2026-01-10",
    to: "2026-01-10",
  };
  const { entries } = buildIndex(
    [article("early"), late, { ...late, id: "other", source: "notes" }],
    [],
    filters,
    "all",
    false,
  );
  expect(entries.map(e => e.current.id)).toEqual(["late"]);
});

it("keeps the last article reachable after sorting a 21-item library", () => {
  const posts = Array.from({ length: 21 }, (_, i) =>
    article(String(i), new Date(2026, 0, i + 1).toISOString()),
  );
  const secondPage = (ascending: boolean) =>
    buildIndex(posts, [], noFilters, "all", ascending)
      .entries.slice(20)
      .map(e => e.current.id);
  expect(secondPage(true)).toEqual(["20"]);
  expect(secondPage(false)).toEqual(["0"]);
});

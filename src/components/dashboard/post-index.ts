import type { DraftSummary, ManagedPostSummary } from "@/app/dashboard/actions";

export const scopes = {
  all: "全部",
  draft: "待审核",
  published: "已发布",
  unpublished: "已下架",
} as const;
export type Scope = keyof typeof scopes;
export type Summary = ManagedPostSummary | DraftSummary;
export type Entry = { current: Summary; post?: ManagedPostSummary; draft?: DraftSummary };

export const noFilters = { query: "", source: "", from: "", to: "" };
export type Filters = typeof noFilters;

// Use one civil date for the server-rendered list, client filters and detail pane.
export const timeZone = "Asia/Shanghai";
const calendar = new Intl.DateTimeFormat("sv-SE", { timeZone });
export const dateLabel = (iso: string) => calendar.format(new Date(iso));

export function buildIndex(
  posts: ManagedPostSummary[],
  drafts: DraftSummary[],
  filters: Filters,
  scope: Scope,
  oldestFirst: boolean,
) {
  const query = filters.query.trim().toLowerCase();
  function matches(row: Summary) {
    const date = dateLabel(row.updatedAt);
    return (
      (!filters.from || date >= filters.from) &&
      (!filters.to || date <= filters.to) &&
      (!filters.source || row.source === filters.source) &&
      (!query ||
        [row.title, row.slug, row.description, ...row.tags].some(value =>
          value.toLowerCase().includes(query),
        ))
    );
  }

  // A draft can rename the article. Its id, unlike its slug, stays the same.
  const live = new Map(posts.map(post => [post.id, post]));
  const pending = new Map(drafts.map(draft => [draft.id, draft]));
  const counts = { all: 0, draft: 0, published: 0, unpublished: 0 };
  const entries: Entry[] = [];
  for (const id of new Set([...live.keys(), ...pending.keys()])) {
    const post = live.get(id);
    const draft = pending.get(id);
    const matchedPost = post && matches(post) ? post : undefined;
    const matchedDraft = draft && matches(draft) ? draft : undefined;
    if (!matchedPost && !matchedDraft) continue;
    counts.all++;
    if (matchedPost) counts[matchedPost.status]++;
    if (matchedDraft) counts.draft++;
    const current =
      scope === "all"
        ? (matchedDraft ?? matchedPost)
        : scope === "draft"
          ? matchedDraft
          : matchedPost?.status === scope
            ? matchedPost
            : undefined;
    if (current) entries.push({ current, post, draft });
  }
  entries.sort((a, b) => {
    const diff = a.current.updatedAt.localeCompare(b.current.updatedAt);
    return (oldestFirst ? diff : -diff) || a.current.id.localeCompare(b.current.id);
  });
  return { counts, entries };
}

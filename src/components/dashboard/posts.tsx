"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  LayoutGrid,
  ChevronLeft,
  ChevronRight,
  Download,
  Ellipsis,
  FileArchive,
  FileText,
  ListFilter,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { listManagedPosts, type ManagedPostListResult } from "@/app/dashboard/actions";
import { BlogCover } from "@/components/blogs/blog-cover";
import { getPostCover } from "@/components/blogs/illustrations";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { saveFile } from "./markdown-export";
import { buildIndex, dateLabel, noFilters, scopes, type Filters, type Scope } from "./post-index";
import PostDetail from "./post-detail";

const DraftEditor = dynamic(() => import("./draft-editor"), {
  loading: () => <p role="status">正在打开编辑器…</p>,
});
const pageSize = 20;
type Props = { initialDraftId?: string | null; initialIndex?: ManagedPostListResult };

export default function PostsDashboardPage({ initialDraftId = null, initialIndex }: Props) {
  const [index, setIndex] = useState(initialIndex);
  const [draftId, setDraftId] = useState(initialDraftId);
  const [filters, setFilters] = useState(noFilters);
  const [scope, setScope] = useState<Scope>("all");
  const [oldest, setOldest] = useState(false);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<string>();
  const [mobileDetail, setMobileDetail] = useState(false);
  const [wide, setWide] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const listScroll = useRef(0);
  const pageScroll = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const media = window.matchMedia?.("(min-width: 1024px)");
    const sync = () => setWide(media?.matches ?? true);
    sync();
    media?.addEventListener("change", sync);
    return () => media?.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (draftId || (initialIndex && refresh === 0)) return;
    let active = true;
    void listManagedPosts()
      .catch(() => ({ ok: false as const, message: "文章列表读取失败，请检查网络。" }))
      .then(result => {
        if (!active) return;
        setIndex(result);
        setBusy(false);
      });
    return () => {
      active = false;
    };
  }, [refresh, draftId, initialIndex]);

  function reload(notice = "") {
    setBusy(true);
    setMessage(notice);
    setRefresh(n => n + 1);
  }

  function resetPage(nextPage = 1) {
    setPage(nextPage);
    setSelected(undefined);
    setMobileDetail(false);
    if (listRef.current) listRef.current.scrollTop = 0;
  }

  function changePage(nextPage: number) {
    resetPage(nextPage);
    if (wide) return;
    // On narrow screens the window scrolls, not the list pane.
    requestAnimationFrame(() => {
      const list = listRef.current;
      list?.scrollIntoView?.({ block: "start" });
      list?.querySelector("button")?.focus({ preventScroll: true });
    });
  }

  function filter(next: Partial<Filters>) {
    resetPage();
    setFilters(previous => ({ ...previous, ...next }));
  }

  function backToList() {
    setMobileDetail(false);
    requestAnimationFrame(() => {
      window.scrollTo(0, pageScroll.current);
      const current = listRef.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
      (current ?? searchRef.current)?.focus({ preventScroll: true });
    });
  }

  function openEditor(id: string | null, notice = "") {
    const url = new URL(window.location.href);
    if (id) {
      url.searchParams.set("draft", id);
      listScroll.current = listRef.current?.scrollTop ?? 0;
      setSelected(id);
    } else {
      url.searchParams.delete("draft");
      reload(notice);
      requestAnimationFrame(() => {
        if (listRef.current) listRef.current.scrollTop = listScroll.current;
        document.getElementById("article-title")?.focus({ preventScroll: true });
      });
    }
    window.history.replaceState(null, "", url.href);
    setDraftId(id);
    window.scrollTo(0, 0);
  }

  async function exportAll() {
    setExporting(true);
    setMessage("");
    try {
      const response = await fetch("/dashboard/posts/export", { cache: "no-store" });
      if (!response.ok || !response.headers.get("content-type")?.startsWith("application/zip")) {
        setMessage(response.status === 401 ? "请重新登录后导出。" : "导出失败，请刷新列表后重试。");
        return;
      }
      saveFile("posts-markdown.zip", await response.blob());
      const warnings = Number(response.headers.get("X-Post-Warnings"));
      setMessage(
        `已导出 ${response.headers.get("X-Post-Count")} 篇正式文章，不含草稿。${warnings ? `其中 ${warnings} 篇有转换提示，请查看压缩包中的目录。` : ""}`,
      );
    } catch {
      setMessage("导出失败，请检查网络后重试。");
    } finally {
      setExporting(false);
    }
  }

  if (draftId)
    return <DraftEditor key={draftId} id={draftId} onClose={notice => openEditor(null, notice)} />;

  const posts = index?.ok ? index.posts : [];
  const drafts = index?.ok ? index.drafts : [];
  const { counts, entries } = buildIndex(posts, drafts, filters, scope, oldest);
  const pages = Math.max(1, Math.ceil(entries.length / pageSize));
  const currentPage = Math.min(page, pages);
  const rows = entries.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const selectedRow = rows.find(row => row.current.id === selected);
  const active = selectedRow ?? rows[0];
  const focusDetail = mobileDetail && !!selectedRow;
  const sources = [...new Set([...posts, ...drafts].map(item => item.source))].sort();
  const advanced = !!(filters.from || filters.to || filters.source);
  const filtered = !!(filters.query || advanced);

  return (
    <div className="min-w-0">
      <div
        className={cn(
          "mb-6 flex flex-wrap items-center justify-between gap-2",
          focusDetail && "hidden lg:flex",
        )}
      >
        <h1 className="shrink-0 text-2xl font-semibold tracking-tight sm:text-3xl">文章管理</h1>
        <div className="flex items-center gap-2">
          <Button
            disabled={exporting || !posts.length}
            onClick={exportAll}
            title="打包全部已发布和已下架文章，不含草稿"
            className="px-3 shadow-none"
          >
            {exporting ? <Loader2 className="animate-spin" /> : <Download />}
            <span>
              {exporting ? (
                "正在导出"
              ) : (
                <>
                  导出全部<span className="hidden sm:inline"> Markdown</span>
                </>
              )}
            </span>
          </Button>
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="管理工具">
                <Ellipsis />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem asChild>
                <Link href="/blogs/new">
                  <FileArchive />
                  旧草稿导出
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/dashboard/nav">
                  <LayoutGrid />
                  导航总览
                </Link>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {message && (
        <div
          role="status"
          className="mb-4 flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-sm"
        >
          {message}
          <button aria-label="关闭提示" onClick={() => setMessage("")} className="p-1">
            <X size={16} />
          </button>
        </div>
      )}
      {!index ? (
        <p role="status" className="py-12 text-center text-muted-foreground">
          正在读取文章…
        </p>
      ) : index.ok === false ? (
        <div role="alert" className="space-y-3 py-12 text-center">
          <p>{index.message}</p>
          <Button variant="outline" disabled={busy} onClick={() => reload()}>
            重试
          </Button>
        </div>
      ) : (
        <>
          <div
            className={cn(
              "mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between",
              focusDetail && "hidden lg:flex",
            )}
          >
            <div
              role="group"
              aria-label="文章状态"
              className="flex flex-wrap justify-between gap-1 text-sm sm:justify-start sm:gap-6"
            >
              {(Object.keys(scopes) as Scope[]).map(key => (
                <button
                  key={key}
                  aria-pressed={scope === key}
                  className="inline-flex min-h-10 items-center gap-1 whitespace-nowrap border-b-2 border-transparent text-muted-foreground hover:text-foreground aria-pressed:border-brand aria-pressed:font-semibold aria-pressed:text-foreground sm:gap-2"
                  onClick={() => {
                    resetPage();
                    setScope(key);
                  }}
                >
                  {scopes[key]}{" "}
                  <span className="text-xs font-normal tabular-nums text-muted-foreground">
                    {counts[key]}
                  </span>
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <div className="relative min-w-0 flex-1 lg:w-72">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={searchRef}
                  aria-label="搜索文章"
                  placeholder="搜索标题、摘要、标签…"
                  className="bg-card pl-9 pr-8 shadow-none"
                  value={filters.query}
                  onChange={event => filter({ query: event.target.value })}
                />
                {filters.query && (
                  <button
                    aria-label="清空搜索"
                    className="absolute right-1 top-1 p-1.5"
                    onClick={() => {
                      filter({ query: "" });
                      searchRef.current?.focus();
                    }}
                  >
                    <X size={16} />
                  </button>
                )}
              </div>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className={cn("px-3 shadow-none", advanced && "border-brand text-brand")}
                  >
                    <ListFilter />
                    筛选{advanced && "中"}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  align="end"
                  className="max-h-[var(--radix-popover-content-available-height)] max-w-[calc(100vw-2rem)] space-y-4 overflow-y-auto text-sm"
                  aria-label="文章筛选"
                >
                  <label className="block space-y-1.5">
                    来源
                    <select
                      className="h-9 w-full rounded-md border bg-background px-2"
                      value={filters.source}
                      onChange={e => filter({ source: e.target.value })}
                    >
                      <option value="">所有来源</option>
                      {sources.map(source => (
                        <option key={source}>{source}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block space-y-1.5">
                    更新日期起
                    <Input
                      type="date"
                      max={filters.to}
                      value={filters.from}
                      onChange={e => filter({ from: e.target.value })}
                    />
                  </label>
                  <label className="block space-y-1.5">
                    更新日期止
                    <Input
                      type="date"
                      min={filters.from}
                      value={filters.to}
                      onChange={e => filter({ to: e.target.value })}
                    />
                  </label>
                  <Button variant="outline" className="w-full" onClick={() => filter(noFilters)}>
                    清除筛选
                  </Button>
                </PopoverContent>
              </Popover>
            </div>
          </div>
          {active ? (
            <div
              aria-busy={busy}
              className="min-w-0 overflow-hidden rounded-xl border bg-card lg:grid lg:h-[max(540px,calc(100dvh-268px))] lg:grid-cols-[34%_minmax(0,1fr)]"
            >
              <section
                aria-label="文章列表"
                className={cn(
                  "min-h-0 min-w-0 flex-col lg:flex lg:border-r",
                  focusDetail ? "hidden" : "flex",
                )}
              >
                <div className="flex min-h-[53px] shrink-0 flex-wrap items-center justify-between border-b px-4 text-xs text-muted-foreground">
                  <span aria-live="polite">{entries.length} 篇文章</span>
                  <button
                    className="inline-flex h-9 items-center gap-1.5 hover:text-foreground"
                    onClick={() => {
                      resetPage();
                      setOldest(!oldest);
                    }}
                  >
                    {oldest ? <ArrowUpNarrowWide size={15} /> : <ArrowDownWideNarrow size={15} />}
                    {oldest ? "最早更新" : "最近更新"}
                  </button>
                </div>
                <ul ref={listRef} className="min-h-0 flex-1 divide-y lg:overflow-y-auto">
                  {rows.map(({ current: item, draft }) => {
                    const cover = getPostCover(item.slug, item.cover);
                    const chosen = item.id === (wide ? active.current.id : selected);
                    const listedAt = item.status === "draft" ? item.updatedAt : item.createdAt;
                    return (
                      <li key={item.id}>
                        <button
                          aria-current={chosen}
                          disabled={busy}
                          className="group relative flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-muted/60 focus-visible:outline-offset-[-3px] aria-[current=true]:bg-brand/[.065] aria-[current=true]:before:absolute aria-[current=true]:before:inset-y-0 aria-[current=true]:before:left-0 aria-[current=true]:before:w-[3px] aria-[current=true]:before:bg-brand"
                          onClick={() => {
                            setSelected(item.id);
                            setMobileDetail(!wide);
                            setMessage("");
                            if (!wide) {
                              pageScroll.current = window.scrollY;
                              window.scrollTo(0, 0);
                              requestAnimationFrame(() =>
                                backRef.current?.focus({ preventScroll: true }),
                              );
                            }
                          }}
                        >
                          {cover && /^(?:https?:\/\/|\/(?!\/))/i.test(cover) ? (
                            <BlogCover
                              src={cover}
                              fallbackTitle={item.title}
                              className="h-[52px] w-[60px] shrink-0"
                              sizes="60px"
                            />
                          ) : (
                            <span className="grid h-[52px] w-[60px] shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                              <FileText size={20} strokeWidth={1.5} />
                            </span>
                          )}
                          <span className="min-w-0 flex-1">
                            <span className="line-clamp-2 text-[15px] font-medium leading-[1.45] [overflow-wrap:anywhere] group-aria-[current=true]:font-semibold">
                              {item.title}
                            </span>
                            <span className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1.5",
                                  item.status === "draft" && "text-brand",
                                )}
                              >
                                <span
                                  className={cn(
                                    "size-1.5 rounded-full",
                                    item.status === "draft"
                                      ? "bg-brand"
                                      : item.status === "published"
                                        ? "bg-emerald-600"
                                        : "bg-muted-foreground",
                                  )}
                                />
                                {scopes[item.status]}
                              </span>
                              {draft && item.status !== "draft" && (
                                <span className="text-brand">有草稿</span>
                              )}
                              <time dateTime={listedAt} className="tabular-nums">
                                {item.status === "draft" ? "草稿更新于 " : "发布于 "}
                                {dateLabel(listedAt)}
                              </time>
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {pages > 1 && (
                  <div className="flex items-center justify-between border-t px-3 py-2 text-xs text-muted-foreground">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="上一页"
                      disabled={currentPage <= 1}
                      onClick={() => changePage(currentPage - 1)}
                    >
                      <ChevronLeft />
                    </Button>
                    第 {currentPage} / {pages} 页
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="下一页"
                      disabled={currentPage >= pages}
                      onClick={() => changePage(currentPage + 1)}
                    >
                      <ChevronRight />
                    </Button>
                  </div>
                )}
              </section>
              {(wide || focusDetail) && (
                <div className="min-h-0 min-w-0">
                  <Button
                    ref={backRef}
                    className="ml-2 mt-2 lg:hidden"
                    variant="ghost"
                    onClick={backToList}
                  >
                    <ChevronLeft />
                    返回目录
                  </Button>
                  <PostDetail
                    key={`${active.current.id}-${active.current.status}-${active.current.updatedAt}-${active.post?.updatedAt}`}
                    entry={active}
                    onEdit={openEditor}
                    onRefresh={reload}
                    onBusy={setBusy}
                    disabled={busy}
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex min-h-64 flex-col items-center justify-center gap-4 rounded-xl border bg-card px-4 text-center">
              <FileText size={30} strokeWidth={1.4} className="text-muted-foreground" />
              <p>
                {filtered
                  ? "没有符合条件的文章"
                  : scope === "draft"
                    ? "暂无待审核草稿"
                    : "这里还没有文章"}
              </p>
              {filtered && (
                <Button variant="outline" onClick={() => filter(noFilters)}>
                  清除筛选
                </Button>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowUpRight,
  Copy,
  Download,
  Eye,
  FileText,
  Loader2,
  Pencil,
  Search,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { buildMarkdownExport } from "@/components/dashboard/markdown-export";
import {
  getManagedPost,
  listManagedPosts,
  updateManagedPost,
  setManagedPostStatus,
  listManagedPostRevisions,
  getManagedPostRevision,
  restoreManagedPostRevision,
  type ManagedPostRevision,
  type ManagedRevisionDetail,
  type ManagedPostDetail,
  type ManagedPostSummary,
} from "@/app/dashboard/actions";

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function saveTextFile(filename: string, value: string) {
  const url = URL.createObjectURL(new Blob([value], { type: "text/markdown;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function PostsDashboardPage() {
  const [posts, setPosts] = useState<ManagedPostSummary[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [query, setQuery] = useState("");
  const [source, setSource] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [expandedSlug, setExpandedSlug] = useState<string | null>(null);
  const [details, setDetails] = useState<Record<string, ManagedPostDetail>>({});
  const [busySlug, setBusySlug] = useState<string | null>(null);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [draft, setDraft] = useState({ title: "", description: "", tags: "", cover: "" });
  const [saving, setSaving] = useState(false);
  const [historySlug, setHistorySlug] = useState<string | null>(null);
  const [revisions, setRevisions] = useState<ManagedPostRevision[]>([]);
  const [revisionDetail, setRevisionDetail] = useState<ManagedRevisionDetail | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);
  const historyRequest = useRef(0);
  const detailRequestSeq = useRef<Record<string, number>>({});

  const pageCount = useMemo(() => Math.max(1, Math.ceil(total / 20)), [total]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setMessage("");
    void listManagedPosts({ query, source, from, to, page }).then(result => {
      if (!active) return;
      if (!result.ok) {
        setMessage(result.message ?? "文章列表读取失败。");
        setPosts([]);
        setTotal(0);
      } else {
        setPosts(result.posts ?? []);
        setSources(result.sources ?? []);
        setTotal(result.total ?? 0);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [query, source, from, to, page]);

  const loadDetail = async (slug: string) => {
    const requestId = (detailRequestSeq.current[slug] ?? 0) + 1;
    detailRequestSeq.current[slug] = requestId;
    setBusySlug(slug);
    const result = await getManagedPost(slug);
    if (detailRequestSeq.current[slug] !== requestId) {
      return null;
    }
    setBusySlug(current => (current === slug ? null : current));
    if (!result.ok || !result.post) {
      setMessage(result.message ?? "文章详情读取失败。");
      return null;
    }
    setDetails(current => ({ ...current, [slug]: result.post as ManagedPostDetail }));
    return result.post;
  };

  const invalidateDetail = async (slug: string) => {
    detailRequestSeq.current[slug] = (detailRequestSeq.current[slug] ?? 0) + 1;
    setDetails(current => {
      const next = { ...current };
      delete next[slug];
      return next;
    });
    if (expandedSlug === slug) {
      await loadDetail(slug);
    }
  };

  const togglePreview = async (slug: string) => {
    if (expandedSlug === slug) {
      setExpandedSlug(null);
      return;
    }
    const detail = await loadDetail(slug);
    if (detail) setExpandedSlug(slug);
  };

  const startEdit = (post: ManagedPostSummary) => {
    setEditingSlug(post.slug);
    setDraft({
      title: post.title,
      description: post.description,
      tags: post.tags.join(", "),
      cover: post.cover,
    });
  };

  const saveEdit = async (post: ManagedPostSummary) => {
    setSaving(true);
    setMessage("");
    const result = await updateManagedPost({
      slug: post.slug,
      expectedUpdatedAt: post.updatedAt,
      title: draft.title,
      description: draft.description,
      tags: draft.tags.split(","),
      cover: draft.cover,
    });
    setSaving(false);
    if (!result.ok) {
      setMessage(result.message ?? "文章保存失败。");
      if (result.conflict) {
        setEditingSlug(null);
        const refreshed = await listManagedPosts({ query, source, from, to, page });
        if (refreshed.ok) setPosts(refreshed.posts ?? []);
        await invalidateDetail(post.slug);
      }
      return;
    }
    setPosts(current =>
      current.map(item =>
        item.slug === post.slug
          ? {
              ...item,
              title: draft.title.trim(),
              description: draft.description.trim(),
              tags: draft.tags
                .split(",")
                .map(tag => tag.trim())
                .filter(Boolean),
              cover: draft.cover.trim(),
              updatedAt: result.updatedAt ?? item.updatedAt,
            }
          : item,
      ),
    );
    setEditingSlug(null);
    setMessage("文章信息已保存，公开页面缓存已刷新。");
    await invalidateDetail(post.slug);
  };

  const refreshList = async () => {
    const result = await listManagedPosts({ query, source, from, to, page });
    if (result.ok) {
      setPosts(result.posts ?? []);
      setTotal(result.total ?? 0);
      setSources(result.sources ?? []);
    }
  };

  const openHistory = async (slug: string) => {
    const request = ++historyRequest.current;
    setHistorySlug(slug);
    setRevisionDetail(null);
    setRevisions([]);
    const result = await listManagedPostRevisions(slug);
    if (historyRequest.current !== request) return;
    if (result.ok) setRevisions(result.revisions ?? []);
    else setMessage(result.message ?? "历史版本读取失败。");
  };

  const previewRevision = async (slug: string, revisionId: string) => {
    const request = ++historyRequest.current;
    const result = await getManagedPostRevision(slug, revisionId);
    if (historyRequest.current !== request) return;
    if (result.ok && result.revision) setRevisionDetail(result.revision);
    else setMessage(result.message ?? "版本读取失败。");
  };

  const changeStatus = async (post: ManagedPostSummary) => {
    setLifecycleBusy(true);
    try {
      const status = post.status === "unpublished" ? "published" : "unpublished";
      const result = await setManagedPostStatus({
        slug: post.slug,
        expectedUpdatedAt: post.updatedAt,
        status,
      });
      setMessage(
        result.ok
          ? status === "published"
            ? "文章已重新发布。"
            : "文章已下架。"
          : (result.message ?? "状态更新失败。"),
      );
      await refreshList();
      await invalidateDetail(post.slug);
    } finally {
      setLifecycleBusy(false);
    }
  };

  const restoreRevision = async (post: ManagedPostSummary, revisionId: string) => {
    if (!window.confirm("恢复此版本的标题、摘要、封面、标签和正文？当前版本会保留。")) return;
    setLifecycleBusy(true);
    try {
      const result = await restoreManagedPostRevision({
        slug: post.slug,
        revisionId,
        expectedUpdatedAt: post.updatedAt,
      });
      setMessage(result.ok ? "历史版本已恢复。" : (result.message ?? "恢复失败。"));
      await refreshList();
      await invalidateDetail(post.slug);
      await openHistory(post.slug);
    } finally {
      setLifecycleBusy(false);
    }
  };

  const copyLink = async (slug: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/blogs/${slug}`);
      setMessage("文章链接已复制。");
    } catch {
      setMessage("复制失败，请从预览链接手动复制。");
    }
  };

  const exportMarkdown = async (slug: string) => {
    const detail = await loadDetail(slug);
    if (!detail) return;
    saveTextFile(`${slug}.md`, buildMarkdownExport(detail));
    setMessage("Markdown 已下载；文件包含来源元数据和旧文转换警告。");
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="mb-2 text-sm font-medium uppercase tracking-[0.14em] text-primary">
            Blog 2.0
          </p>
          <h1 className="text-3xl font-semibold tracking-tight">文章管理</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            搜索、预览和导出文章，维护文章信息、发布状态及历史版本。
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/dashboard" className="gap-2">
            <ArrowLeft className="h-4 w-4" />
            微信读书同步
          </Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/blogs/new" className="gap-2">
            <FileText className="h-4 w-4" />
            旧草稿导出
          </Link>
        </Button>
      </header>

      <section className="mb-6 rounded-xl border bg-card p-4 shadow-sm" aria-label="文章筛选">
        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_180px_160px_160px]">
          <label className="relative block">
            <span className="sr-only">搜索文章</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              value={query}
              onChange={event => {
                setPage(1);
                setQuery(event.target.value);
              }}
              placeholder="搜索标题、摘要或 slug"
            />
          </label>
          <label className="block">
            <span className="sr-only">按来源筛选</span>
            <select
              className="h-10 w-full rounded-md border bg-background px-3 text-sm"
              value={source}
              onChange={event => {
                setPage(1);
                setSource(event.target.value);
              }}
            >
              <option value="">所有来源</option>
              {sources.map(value => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
              {!sources.includes("未标记来源") && <option value="未标记来源">未标记来源</option>}
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">更新日期起</span>
            <Input
              type="date"
              value={from}
              onChange={event => {
                setPage(1);
                setFrom(event.target.value);
              }}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-xs text-muted-foreground">更新日期止</span>
            <Input
              type="date"
              value={to}
              onChange={event => {
                setPage(1);
                setTo(event.target.value);
              }}
            />
          </label>
        </div>
        <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
          <span>{total} 篇文章</span>
          {(query || source || from || to) && (
            <button
              className="inline-flex items-center gap-1 hover:text-foreground"
              onClick={() => {
                setQuery("");
                setSource("");
                setFrom("");
                setTo("");
                setPage(1);
              }}
            >
              <X className="h-3.5 w-3.5" /> 清除筛选
            </button>
          )}
        </div>
      </section>

      {message && (
        <div className="mb-4 rounded-lg border bg-muted/40 px-4 py-3 text-sm" role="status">
          {message}
        </div>
      )}

      {loading ? (
        <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> 正在读取文章…
        </div>
      ) : posts.length === 0 ? (
        <div className="rounded-xl border border-dashed px-6 py-12 text-center text-sm text-muted-foreground">
          没有符合条件的文章。
        </div>
      ) : (
        <div className="space-y-3">
          {posts.map(post => (
            <article key={post.id} className="rounded-xl border bg-card p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold leading-snug">{post.title}</h2>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground">
                      {post.source}
                    </span>
                    <span className="rounded-full bg-muted px-2.5 py-1 text-xs">
                      {post.status === "unpublished" ? "已下架" : "已发布"}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{post.description}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground">
                    <code>/{post.slug}</code>
                    <span>更新于 {formatDate(post.updatedAt)}</span>
                    {post.tags.map(tag => (
                      <span key={tag} className="rounded-full border px-2 py-0.5">
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" size="sm" onClick={() => void togglePreview(post.slug)}>
                    {busySlug === post.slug ? (
                      <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Eye className="mr-1.5 h-3.5 w-3.5" />
                    )}
                    {expandedSlug === post.slug ? "收起预览" : "预览"}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => void copyLink(post.slug)}>
                    <Copy className="mr-1.5 h-3.5 w-3.5" /> 复制链接
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void exportMarkdown(post.slug)}
                  >
                    <Download className="mr-1.5 h-3.5 w-3.5" /> 导出 Markdown
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => startEdit(post)}>
                    <Pencil className="mr-1.5 h-3.5 w-3.5" /> 编辑信息
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={lifecycleBusy || saving}
                    onClick={() => void changeStatus(post)}
                  >
                    {post.status === "unpublished" ? "重新发布" : "下架"}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (historySlug === post.slug) {
                        historyRequest.current++;
                        setHistorySlug(null);
                      } else void openHistory(post.slug);
                    }}
                  >
                    历史版本
                  </Button>
                  {post.status !== "unpublished" && (
                    <Button variant="ghost" size="sm" asChild>
                      <Link href={`/blogs/${post.slug}`} target="_blank" rel="noreferrer">
                        <ArrowUpRight className="mr-1.5 h-3.5 w-3.5" /> 打开文章
                      </Link>
                    </Button>
                  )}
                </div>
              </div>

              {historySlug === post.slug && (
                <section className="mt-5 space-y-3 border-t pt-4" aria-label="历史版本">
                  <h3 className="font-medium">历史版本</h3>
                  {revisions.length === 0 && (
                    <p className="text-sm text-muted-foreground">暂无历史版本。</p>
                  )}
                  {revisions.map(revision => (
                    <div key={revision.id} className="flex flex-wrap items-center gap-3 text-sm">
                      <span className="flex-1">
                        {revision.title} · {formatDate(revision.previousUpdatedAt)}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => void previewRevision(post.slug, revision.id)}
                      >
                        查看版本
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={lifecycleBusy || saving}
                        onClick={() => void restoreRevision(post, revision.id)}
                      >
                        恢复版本
                      </Button>
                    </div>
                  ))}
                  {revisionDetail && (
                    <div className="space-y-2 rounded-lg bg-muted p-3">
                      <p className="font-medium">{revisionDetail.title}</p>
                      <p className="text-sm">{revisionDetail.description}</p>
                      {revisionDetail.warnings.map(warning => (
                        <p key={warning} className="text-sm text-amber-700">
                          {warning}
                        </p>
                      ))}
                      <pre className="max-h-80 overflow-auto whitespace-pre-wrap text-sm">
                        {revisionDetail.markdown}
                      </pre>
                    </div>
                  )}
                </section>
              )}

              {editingSlug === post.slug && (
                <div className="mt-5 grid gap-3 border-t pt-4 md:grid-cols-2">
                  <label className="space-y-1 text-sm">
                    <span>标题</span>
                    <Input
                      value={draft.title}
                      onChange={event => setDraft({ ...draft, title: event.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-sm">
                    <span>标签（逗号分隔）</span>
                    <Input
                      value={draft.tags}
                      onChange={event => setDraft({ ...draft, tags: event.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-sm md:col-span-2">
                    <span>摘要</span>
                    <Textarea
                      rows={3}
                      value={draft.description}
                      onChange={event => setDraft({ ...draft, description: event.target.value })}
                    />
                  </label>
                  <label className="space-y-1 text-sm md:col-span-2">
                    <span>封面 URL</span>
                    <Input
                      value={draft.cover}
                      onChange={event => setDraft({ ...draft, cover: event.target.value })}
                    />
                  </label>
                  <div className="flex gap-2 md:col-span-2">
                    <Button onClick={() => void saveEdit(post)} disabled={saving}>
                      {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      保存信息
                    </Button>
                    <Button variant="ghost" onClick={() => setEditingSlug(null)} disabled={saving}>
                      取消
                    </Button>
                  </div>
                </div>
              )}

              {expandedSlug === post.slug && details[post.slug] && (
                <div className="mt-5 border-t pt-4">
                  {details[post.slug].warnings.length > 0 && (
                    <div className="mb-3 rounded-lg border border-amber-300/60 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                      <p className="font-medium">旧文转换提示</p>
                      <ul className="mt-1 list-inside list-disc">
                        {details[post.slug].warnings.map((warning, index) => (
                          <li key={`${index}-${warning}`}>{warning}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/50 p-4 text-sm leading-6">
                    {details[post.slug].markdown || "（正文为空）"}
                  </pre>
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      <footer className="mt-5 flex items-center justify-between text-sm text-muted-foreground">
        <span>
          第 {page} / {pageCount} 页
        </span>
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(current => current - 1)}
            disabled={page <= 1 || loading}
          >
            上一页
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setPage(current => current + 1)}
            disabled={page >= pageCount || loading}
          >
            下一页
          </Button>
        </div>
      </footer>
    </main>
  );
}

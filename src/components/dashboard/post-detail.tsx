"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Code2,
  Copy,
  Download,
  Ellipsis,
  Eye,
  EyeOff,
  History,
  Pencil,
  RefreshCw,
} from "lucide-react";
import {
  getDraft,
  getManagedPost,
  getManagedPostRevision,
  listManagedPostRevisions,
  restoreManagedPostRevision,
  setManagedPostStatus,
  type DraftDetail,
  type ManagedPostDetail,
  type ManagedPostRevision,
  type ManagedRevisionDetail,
} from "@/app/dashboard/actions";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ImageLightbox } from "@/components/blogs/image-lightbox";
import { cn } from "@/lib/utils";
import { buildMarkdownExport, saveTextFile } from "./markdown-export";
import { scopes, timeZone, type Entry, type Summary } from "./post-index";

const ReadingContent = dynamic(() => import("@/components/blogs/reading-content"), {
  loading: () => <p role="status">正在排版…</p>,
});

type Props = {
  entry: Entry;
  onEdit: (id: string) => void;
  onRefresh: (notice: string) => void;
  onBusy: (busy: boolean) => void;
  disabled: boolean;
};

type Detail = DraftDetail | ManagedPostDetail;
const timestamp = new Intl.DateTimeFormat("zh-CN", {
  timeZone,
  year: "numeric",
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

async function readDetail(item: Summary): Promise<Detail> {
  if (item.status === "draft") {
    const { draft } = await getDraft(item.id);
    if (draft?.active && draft.id === item.id) return draft;
  } else {
    const { post } = await getManagedPost(item.slug);
    if (post?.id === item.id) return post;
  }
  throw new Error("文章已变化或无法读取。");
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="mb-4 space-y-1 rounded-lg bg-amber-100/70 p-3 text-sm text-amber-950 dark:bg-amber-950/40 dark:text-amber-100">
      <p className="font-medium">旧文转换提示</p>
      {items.map(warning => (
        <p key={warning}>{warning}</p>
      ))}
    </div>
  );
}

export default function PostDetail(props: Props) {
  const { current, post, draft } = props.entry;
  const [viewDraft, setViewDraft] = useState(current.status === "draft");
  const item = viewDraft && draft ? draft : (post ?? current);
  return (
    <section aria-label="文章详情" className="flex min-h-0 flex-col lg:h-full">
      {post && draft && (
        <div className="flex items-center gap-4 border-b bg-muted/40 px-5 py-2 text-sm">
          <span className="text-muted-foreground">查看版本</span>
          {["正式版", "待审核草稿"].map((label, i) => (
            <button
              key={label}
              className="py-1 font-medium text-muted-foreground aria-pressed:text-brand"
              aria-pressed={viewDraft === !!i}
              disabled={props.disabled}
              onClick={() => setViewDraft(!!i)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      <Document key={item.status} {...props} item={item} />
    </section>
  );
}

function Document({ entry, onEdit, onRefresh, onBusy, disabled, item }: Props & { item: Summary }) {
  const [detail, setDetail] = useState<Detail>();
  const [failed, setFailed] = useState(false);
  const [tab, setTab] = useState<"preview" | "markdown" | "history">("preview");
  const [notice, setNotice] = useState("");
  const [exporting, setExporting] = useState(false);
  const scroll = useRef<HTMLDivElement>(null);
  const { post, draft } = entry;
  const live = item.status !== "draft" ? post : undefined;
  const link = live ? `/blogs/${encodeURIComponent(live.slug)}` : null;
  const row = detail ?? item;

  useEffect(() => {
    if (tab === "history") return;
    let active = true;
    void readDetail(item)
      .then(value => {
        if (active) {
          setDetail(value);
          setFailed(false);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [item, tab]);

  async function download() {
    setExporting(true);
    setNotice("");
    try {
      const latest = await readDetail(item);
      saveTextFile(latest.slug + ".md", buildMarkdownExport(latest));
      setNotice(latest.warnings.length ? "文件已包含旧文转换提示，请核对。" : "Markdown 已导出。");
    } catch {
      setNotice("导出失败，请刷新目录后重试。");
    } finally {
      setExporting(false);
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.origin + link);
      setNotice("文章链接已复制。");
    } catch {
      setNotice("复制失败，请手动复制文章网址。");
    }
  }

  async function changeStatus() {
    if (!live || disabled) return;
    const publish = live.status === "unpublished";
    const label = publish ? "重新发布" : "下架";
    if (
      !window.confirm(
        `确定${label}《${live.title}》？${publish ? "正式版将对读者公开。" : "读者将无法访问这篇文章。"}草稿不受影响。`,
      )
    )
      return;
    onBusy(true);
    try {
      const result = await setManagedPostStatus({
        slug: live.slug,
        expectedUpdatedAt: live.updatedAt,
        status: publish ? "published" : "unpublished",
      });
      onRefresh(result.ok ? `文章已${label}。` : (result.message ?? "状态更新失败。"));
    } catch {
      onRefresh("请求失败，请核对最新发布状态。");
    }
  }

  async function restore(revisionId: string) {
    if (
      !live ||
      disabled ||
      !window.confirm(
        draft
          ? "用该版本替换现有草稿？原稿会保留在草稿历史中，线上文章不变。"
          : "将该版本恢复到草稿？审核发布前不会影响线上文章。",
      )
    )
      return;
    onBusy(true);
    try {
      const result = await restoreManagedPostRevision({
        slug: live.slug,
        expectedUpdatedAt: live.updatedAt,
        revisionId,
        expectedDraftUpdatedAt: draft?.updatedAt ?? null,
      });
      if (result.ok) {
        onBusy(false);
        onEdit(result.draftId ?? live.id);
      } else onRefresh(result.message ?? "恢复失败，请核对最新版本后重试。");
    } catch {
      onRefresh("请求失败，请核对最新草稿。");
    }
  }

  return (
    <>
      <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-1 border-b px-2 py-2 min-[360px]:px-4 sm:px-6">
        <div className="flex items-center gap-3 text-sm">
          <span
            className={cn(
              "inline-flex items-center gap-2 font-medium",
              item.status === "draft" && "text-brand",
            )}
          >
            <span
              className={cn(
                "size-2 rounded-full",
                row.status === "draft"
                  ? "bg-brand"
                  : row.status === "published"
                    ? "bg-emerald-600"
                    : "bg-muted-foreground",
              )}
            />
            {scopes[row.status]}
          </span>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {timestamp.format(new Date(row.updatedAt))} 更新
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            disabled={exporting}
            onClick={download}
            title="导出 Markdown"
            aria-label="导出 Markdown"
          >
            <Download />
          </Button>
          {live && (
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="更多文章操作" disabled={disabled}>
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {live.status === "published" && (
                  <>
                    <DropdownMenuItem asChild>
                      <Link href={link} target="_blank" rel="noreferrer">
                        <ArrowUpRight />
                        打开文章
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem onSelect={copyLink}>
                      <Copy />
                      复制链接
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onSelect={changeStatus}
                  className={live.status === "published" ? "text-destructive" : ""}
                >
                  {live.status === "published" ? (
                    <>
                      <EyeOff />
                      下架
                    </>
                  ) : (
                    <>
                      <Eye />
                      重新发布
                    </>
                  )}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            variant="outline"
            className="h-8 px-2 shadow-none sm:ml-1 sm:px-3"
            disabled={disabled}
            onClick={() => onEdit(item.id)}
          >
            {draft ? (
              <>
                <Check />
                审核草稿
              </>
            ) : (
              <>
                <Pencil />
                编辑草稿
              </>
            )}
          </Button>
        </div>
      </div>
      <div
        ref={scroll}
        className="min-h-0 min-w-0 flex-1 [overflow-wrap:anywhere] lg:overflow-y-auto"
      >
        {notice && (
          <p role="status" className="bg-muted px-5 py-2 text-sm">
            {notice}
          </p>
        )}
        <header className="space-y-3 px-5 pb-4 pt-6 sm:px-8">
          <h2
            id="article-title"
            tabIndex={-1}
            className="text-[22px] font-semibold leading-snug tracking-tight outline-none sm:text-[26px]"
          >
            {row.title}
          </h2>
          <p className="text-sm leading-6 text-muted-foreground">{row.description}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
            {link && live.status === "published" ? (
              <Link
                href={link}
                target="_blank"
                rel="noreferrer"
                className="inline-flex min-w-0 items-center gap-1 hover:text-brand"
              >
                <code className="min-w-0">/blogs/{row.slug}</code>
                <ArrowUpRight className="size-3.5 shrink-0" />
              </Link>
            ) : (
              <code>/blogs/{row.slug}</code>
            )}
            {row.source !== "未标记来源" && <span>{row.source}</span>}
            {detail?.format === "tiptap" && (
              <span title="导出与预览使用转换后的 Markdown">旧版正文</span>
            )}
            <time className="sm:hidden" dateTime={row.updatedAt}>
              {timestamp.format(new Date(row.updatedAt))} 更新
            </time>
          </div>
          {row.tags.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted-foreground">
              {row.tags.map(tag => (
                <span key={tag}>#{tag}</span>
              ))}
            </div>
          )}
        </header>
        <div
          className="sticky top-0 z-10 mx-5 flex flex-wrap gap-x-4 border-b bg-card text-sm sm:mx-8 sm:gap-x-6"
          role="group"
          aria-label="正文视图"
        >
          {(
            [
              ["preview", "预览", Eye],
              ["markdown", "Markdown", Code2],
              ["history", "历史版本", History],
            ] as const
          ).map(
            ([key, label, Icon]) =>
              (live || key !== "history") && (
                <button
                  key={key}
                  aria-pressed={tab === key}
                  onClick={() => {
                    if (key !== tab) {
                      setDetail(undefined);
                      setFailed(false);
                      setTab(key);
                    }
                    setNotice("");
                    if (scroll.current) scroll.current.scrollTop = 0;
                  }}
                  className="inline-flex h-11 items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent text-muted-foreground hover:text-foreground aria-pressed:border-brand aria-pressed:font-medium aria-pressed:text-foreground"
                >
                  <Icon size={15} className="hidden sm:block" />
                  {label}
                </button>
              ),
          )}
        </div>
        <div className="min-w-0 px-5 pb-10 pt-5 sm:px-8">
          {tab === "history" && live ? (
            <PostHistory slug={live.slug} onRestore={restore} disabled={disabled} />
          ) : failed ? (
            <div role="alert" className="space-y-3 text-sm">
              <p>无法读取该版本，请刷新目录。</p>
              <Button variant="outline" onClick={() => onRefresh("")}>
                <RefreshCw />
                刷新目录
              </Button>
            </div>
          ) : !detail ? (
            <p role="status" className="text-sm text-muted-foreground">
              正在读取正文…
            </p>
          ) : (
            <>
              <Warnings items={detail.warnings} />
              {tab === "markdown" ? (
                <pre className="whitespace-pre-wrap font-mono text-sm leading-7">
                  {detail.markdown || "（正文为空）"}
                </pre>
              ) : (
                <ImageLightbox>
                  <ReadingContent
                    preview
                    postcontent={{ format: "markdown", markdown: detail.markdown }}
                  />
                </ImageLightbox>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}

function PostHistory({
  slug,
  onRestore,
  disabled,
}: {
  slug: string;
  onRestore: (id: string) => void;
  disabled: boolean;
}) {
  const [history, setHistory] = useState<ManagedPostRevision[]>();
  const [detail, setDetail] = useState<ManagedRevisionDetail>();
  const [loading, setLoading] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void listManagedPostRevisions(slug)
      .then(result => {
        if (!active) return;
        if (result.ok) setHistory(result.revisions ?? []);
        else setError(result.message ?? "历史版本读取失败。");
      })
      .catch(() => {
        if (active) setError("历史版本读取失败。");
      });
    return () => {
      active = false;
    };
  }, [slug]);

  async function preview(id: string) {
    setDetail(undefined);
    setLoading(id);
    setError("");
    try {
      const result = await getManagedPostRevision(slug, id);
      if (result.ok && result.revision) setDetail(result.revision);
      else setError(result.message ?? "版本读取失败。");
    } catch {
      setError("版本读取失败。");
    } finally {
      setLoading("");
    }
  }

  return (
    <div className="space-y-4 text-sm">
      {error && <p role="alert">{error}</p>}
      {!history && !error && <p role="status">正在读取历史版本…</p>}
      {history?.length === 0 && <p className="text-muted-foreground">暂无历史版本。</p>}
      {history?.map(revision => (
        <div key={revision.id} className="space-y-3 border-b pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-medium">{revision.title}</p>
              <time className="text-xs text-muted-foreground" dateTime={revision.previousUpdatedAt}>
                {timestamp.format(new Date(revision.previousUpdatedAt))}
              </time>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={!!loading}
              onClick={() =>
                detail?.id === revision.id ? setDetail(undefined) : preview(revision.id)
              }
            >
              {loading === revision.id
                ? "读取中…"
                : detail?.id === revision.id
                  ? "收起版本"
                  : "查看版本"}
            </Button>
          </div>
          {detail?.id === revision.id && (
            <div className="space-y-4">
              <p>{detail.description}</p>
              <Warnings items={detail.warnings} />
              <pre className="max-h-80 overflow-auto whitespace-pre-wrap rounded-lg bg-muted p-4 leading-6">
                {detail.markdown}
              </pre>
              <Button disabled={disabled} onClick={() => onRestore(revision.id)}>
                恢复到草稿
              </Button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { ArrowLeft, Eye, Save } from "lucide-react";
import ReadingContent, { BlogImage } from "@/components/blogs/reading-content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  getDraft,
  getDraftRevision,
  saveDraft,
  publishDraft,
  discardDraft,
  restoreDraftRevision,
  type DraftDetail,
} from "@/app/dashboard/actions";
import { buildMarkdownExport, saveTextFile } from "./markdown-export";

type Props = { id: string; onClose: (message?: string) => void };
function fields({ title, slug, cover, description, tags, markdown }: DraftDetail) {
  return { title, slug, cover, description, tags: tags.join(", "), markdown };
}
type Fields = ReturnType<typeof fields>;

function Preview({
  value,
  source,
  convert = false,
}: {
  value: Fields;
  source: DraftDetail;
  convert?: boolean;
}) {
  return (
    <article className="min-w-0 space-y-3 break-words rounded-lg border bg-card p-5 [overflow-wrap:anywhere]">
      <code className="text-xs text-muted-foreground">/blogs/{value.slug}</code>
      <h2 className="text-2xl font-semibold">{value.title}</h2>
      <p className="text-sm text-muted-foreground">{value.description}</p>
      {value.tags && <p className="text-sm">{value.tags}</p>}
      {value.cover && (
        <>
          <BlogImage src={value.cover} alt="文章封面" />
          <code className="block text-xs text-muted-foreground">{value.cover}</code>
        </>
      )}
      <ReadingContent
        preview
        postcontent={
          !convert && source.legacyContent && value.markdown === source.markdown
            ? { content: source.legacyContent }
            : { format: "markdown", markdown: value.markdown }
        }
      />
    </article>
  );
}

export default function DraftEditor({ id, onClose }: Props) {
  const [initial, setInitial] = useState<DraftDetail>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void getDraft(id)
      .then(result => {
        if (!active) return;
        if (result.ok && result.draft) setInitial(result.draft);
        else setError(result.message ?? "找不到该草稿。");
      })
      .catch(() => {
        if (active) setError("读取草稿失败，请稍后重试。");
      });
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <div className="min-w-0">
      {initial ? (
        <Editor initial={initial} onClose={onClose} />
      ) : (
        <>
          <Button variant="ghost" onClick={() => onClose()}>
            返回列表
          </Button>
          <p role="status">{error || "正在读取草稿…"}</p>
        </>
      )}
    </div>
  );
}

function Editor({ initial, onClose }: { initial: DraftDetail; onClose: Props["onClose"] }) {
  const [base, setBase] = useState(initial);
  const [value, setValue] = useState(() => fields(initial));
  const [latest, setLatest] = useState<DraftDetail>();
  const [conflict, setConflict] = useState(false);
  const [history, setHistory] = useState<{ revisionId: string; content: DraftDetail }>();
  const [review, setReview] = useState(false);
  const [convert, setConvert] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const saved = fields(base);
  const converting = base.format === "tiptap" && (convert || value.markdown !== base.markdown);
  const dirty =
    converting || (Object.keys(saved) as (keyof Fields)[]).some(key => value[key] !== saved[key]);
  const version = { id: base.id, expectedUpdatedAt: base.updatedAt };
  const blocked = busy || conflict;

  useEffect(() => {
    if (!dirty) return;
    const guard = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);

  const adopt = (next: DraftDetail, keepInput = false) => {
    setBase(next);
    setConvert(false);
    if (!keepInput) setValue(fields(next));
    setHistory(undefined);
    setLatest(undefined);
    setConflict(false);
    setReview(false);
    setMessage("");
  };

  async function run(operation: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await operation();
    } catch {
      setReview(false);
      setMessage("请求失败，请检查网络并核对最新草稿。");
    } finally {
      setBusy(false);
    }
  }

  async function refresh(expected?: string) {
    setReview(false);
    setConflict(true);
    const result = await getDraft(base.id);
    if (!result.ok || !result.draft) {
      setMessage(result.message ?? "未能读取最新版本。");
      return;
    }
    if (expected && result.draft.updatedAt === expected) {
      adopt(result.draft);
      setMessage("草稿已保存，请预览后确认发布。");
    } else {
      setLatest(result.draft);
    }
  }

  async function mutate(kind: "save" | "publish" | "discard" | "restore") {
    if (kind === "discard" && !window.confirm("确定放弃这份草稿？线上文章不受影响。")) return;
    if (
      kind === "restore" &&
      (!history || !window.confirm("将这份历史版本恢复到草稿？当前草稿将保留在历史中。"))
    )
      return;
    const lossy =
      kind === "save" &&
      (converting || value.markdown !== base.markdown) &&
      base.warnings.length > 0;
    if (lossy && !window.confirm("旧文转换可能丢失内容。已核对转换提示并接受这些改动？")) return;
    await run(async () => {
      const result =
        kind === "save"
          ? await saveDraft({
              ...version,
              ...value,
              ...(converting ? { convertToMarkdown: true } : {}),
              tags: value.tags
                .split(/[,，]/)
                .map(t => t.trim())
                .filter(Boolean),
              ...(lossy ? { allowLossy: true } : {}),
            })
          : kind === "publish"
            ? await publishDraft(version)
            : kind === "discard"
              ? await discardDraft(version)
              : await restoreDraftRevision({ ...version, revisionId: history!.revisionId });
      if (!result.ok) {
        setReview(false);
        setMessage(result.message ?? "操作失败，请重试。");
        if (result.conflict) await refresh();
        return;
      }
      if (kind === "publish" || kind === "discard")
        onClose(kind === "publish" ? "文章已发布。" : "草稿已放弃。");
      else await refresh(result.updatedAt);
    });
  }

  function bind(key: keyof Fields) {
    return {
      value: value[key],
      onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setValue({ ...value, [key]: event.target.value }),
    };
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Button
          variant="ghost"
          disabled={busy}
          onClick={() => {
            if (!dirty || window.confirm("离开将丢失未保存的修改，确定返回？")) onClose();
          }}
        >
          <ArrowLeft className="mr-2 size-4" />
          返回列表
        </Button>
        <span className="text-sm text-muted-foreground">
          {dirty ? "有修改未保存" : base.active ? "草稿 · " : "基于正式文章 · "}
          {!dirty && new Date(base.updatedAt).toLocaleString("zh-CN")}
        </span>
        {base.active && (
          <Button
            variant="outline"
            disabled={busy || dirty}
            onClick={() => saveTextFile(base.slug + ".md", buildMarkdownExport(base))}
          >
            导出草稿
          </Button>
        )}
      </header>
      <h1 className="text-2xl font-semibold">{review ? "发布前审核" : "编辑草稿"}</h1>
      {!review && base.format === "tiptap" && (
        <label className="flex items-start gap-3 rounded-lg border bg-card p-4 text-sm">
          <input
            type="checkbox"
            className="mt-0.5 size-4 shrink-0 accent-[hsl(var(--brand))]"
            checked={converting}
            disabled={busy || value.markdown !== base.markdown}
            onChange={event => setConvert(event.target.checked)}
          />
          <span className="space-y-1">
            <span className="block font-medium">将旧版正文转为 Markdown 草稿</span>
            <span className="block text-muted-foreground">
              {converting
                ? "预览已按 Markdown 排版。保存后仍需审核发布。"
                : "只改文章信息会保留原格式，修改正文时自动转换。"}
            </span>
          </span>
        </label>
      )}
      {base.liveStatus === "unpublished" && (
        <p role="status">这篇文章已下架。确认发布后将重新公开。</p>
      )}
      {base.outdated && (
        <p role="alert">
          正式版本已变化，发布已暂停。请先导出草稿，放弃旧稿后从最新正式版本重新编辑。旧稿也可从草稿历史恢复。
        </p>
      )}
      {base.warnings.map((warning, i) => (
        <p className="text-sm text-amber-700 dark:text-amber-300" key={i}>
          {warning}
        </p>
      ))}
      {conflict && (
        <section role="alert" className="space-y-3 rounded-xl border border-amber-500/50 p-4">
          <h2 className="font-medium">
            版本发生变化，已暂停发布。你的输入仍保留在下方，请重新审核。
          </h2>
          {latest ? (
            <>
              <h3>
                {latest.active ? "最新草稿" : "当前正式文章"} ·{" "}
                {new Date(latest.updatedAt).toLocaleString("zh-CN")}
              </h3>
              <div className="max-h-80 overflow-auto">
                <Preview source={latest} value={fields(latest)} />
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  disabled={busy}
                  onClick={() => {
                    if (!dirty || window.confirm("放弃本地输入并载入最新版本？")) adopt(latest);
                  }}
                >
                  载入最新版本
                </Button>
                {dirty && (
                  <Button disabled={busy} variant="outline" onClick={() => adopt(latest, true)}>
                    保留输入并继续合并
                  </Button>
                )}
              </div>
            </>
          ) : (
            <Button disabled={busy} onClick={() => void run(() => refresh())}>
              重新读取最新版本
            </Button>
          )}
        </section>
      )}
      {review ? (
        <Preview source={base} value={value} />
      ) : (
        <>
          <fieldset
            className="grid min-w-0 gap-4 rounded-xl border p-4 text-sm sm:grid-cols-2 [&_label]:space-y-1.5"
            disabled={busy}
          >
            <label>
              标题
              <Input {...bind("title")} />
            </label>
            <label>
              拟用网址（/blogs/ 后的部分）
              <Input {...bind("slug")} />
            </label>
            <label>
              标签（逗号分隔）
              <Input {...bind("tags")} />
            </label>
            <label>
              封面 URL
              <Input {...bind("cover")} />
            </label>
            <label className="sm:col-span-2">
              摘要
              <Textarea rows={2} {...bind("description")} />
            </label>
          </fieldset>
          <div className="grid min-w-0 gap-4 lg:grid-cols-2">
            <label className="min-w-0 space-y-2 text-sm font-medium">
              Markdown 正文
              <Textarea
                disabled={busy}
                className="h-[55vh] font-mono font-normal leading-6"
                {...bind("markdown")}
              />
            </label>
            <section aria-label="实时预览" className="min-w-0 space-y-2">
              <h2 className="text-sm font-medium">实时预览</h2>
              <div className="max-h-[55vh] overflow-auto">
                <Preview source={base} value={value} convert={converting} />
              </div>
            </section>
          </div>
        </>
      )}
      <div className="sticky bottom-0 z-10 space-y-2 border-t bg-background py-3">
        {message && (
          <p role="status" className="text-sm">
            {message}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {review ? (
            <>
              <Button variant="outline" disabled={busy} onClick={() => setReview(false)}>
                返回编辑
              </Button>
              <Button disabled={blocked} onClick={() => void mutate("publish")}>
                确认发布
              </Button>
            </>
          ) : (
            <>
              {base.active && (
                <Button
                  className="mr-auto text-destructive"
                  variant="ghost"
                  disabled={blocked || dirty}
                  onClick={() => void mutate("discard")}
                >
                  放弃草稿
                </Button>
              )}
              <Button
                variant="outline"
                disabled={blocked || (base.active && !dirty)}
                onClick={() => void mutate("save")}
              >
                <Save className="mr-2 size-4" />
                保存草稿
              </Button>
              <Button
                disabled={blocked || dirty || !base.active || base.outdated}
                onClick={() => {
                  setReview(true);
                  setMessage("");
                  window.scrollTo(0, 0);
                }}
              >
                <Eye className="mr-2 size-4" />
                预览发布
              </Button>
            </>
          )}
        </div>
      </div>
      {!review && base.history.length > 0 && (
        <section className="space-y-3 border-t pt-5">
          <h2 className="font-semibold">草稿历史</h2>
          {base.history.map(rev => (
            <div className="flex items-center justify-between gap-3 text-sm" key={rev.id}>
              <span className="min-w-0 break-words">
                {rev.title} · {new Date(rev.createdAt).toLocaleString("zh-CN")}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={blocked}
                onClick={() =>
                  void run(async () => {
                    setHistory(undefined);
                    const result = await getDraftRevision(base.id, rev.id);
                    if (result.ok && result.draft)
                      setHistory({ revisionId: rev.id, content: result.draft });
                    else setMessage(result.message ?? "历史草稿读取失败。");
                  })
                }
              >
                查看历史草稿
              </Button>
            </div>
          ))}
          {history && (
            <div className="space-y-3">
              <Preview source={history.content} value={fields(history.content)} />
              <Button disabled={blocked || dirty} onClick={() => void mutate("restore")}>
                恢复到草稿
              </Button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

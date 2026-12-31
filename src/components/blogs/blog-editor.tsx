"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import { extensions } from "@/components/tiptap/extension";
import { BlogCover } from "./blog-cover";
import { getPostCover } from "./illustrations";
import { Button } from "@/components/ui/button";
import { useContext, useRef, useState, useLayoutEffect } from "react";
import { UserContext } from "@/context/UserContext";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import Link from "next/link";
import { TagMerger } from "@/lib/utils/tag-merger";
import { shouldFocusAfterNavigation } from "@/lib/utils/navigation-focus";
import { BlogMetaForm } from "./blog-meta-form";
import BlogMetaPopup from "./blog-meta-popup";
import { clsx } from "clsx";
import { getHierarchicalIndexes, TableOfContents } from "@tiptap-pro/extension-table-of-contents";
import { Pencil, PencilOff, Trash2 } from "lucide-react";
import { ToC } from "./toc";
import EditorToolbar from "./editor-toolbar";
import { EditorBubbleMenu } from "./editor-menus";
import { ImageBlockMenu } from "./image-block-menu";
import { deleteArticleAction } from "@/actions/article";
import { useRouter } from "next/navigation";
import { useToast } from "@/hooks/use-toast";
import { useDebouncedCallback } from "use-debounce";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";

const BlogEditor = ({ post }) => {
  const user = useContext(UserContext);
  const [items, setItems] = useState([]);
  const [expanded, setExpanded] = useState(false);
  const [editable, setEditable] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);
  const [showDraftRestore, setShowDraftRestore] = useState(false);
  const [pendingDraft, setPendingDraft] = useState<object | null>(null);
  const router = useRouter();
  const { toast } = useToast();
  const draftKey = `draft:${post.slug}`;
  const savedContentRef = useRef(post.postcontent.content);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cover = getPostCover(post.slug, post.cover);
  const createdAt = post.createdAt instanceof Date ? post.createdAt : new Date(post.createdAt);
  const updatedAt = post.updatedAt instanceof Date ? post.updatedAt : new Date(post.updatedAt);
  const createdDateLabel = Number.isNaN(createdAt.getTime())
    ? "—"
    : createdAt.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });
  const updatedDateLabel = Number.isNaN(updatedAt.getTime())
    ? "—"
    : updatedAt.toLocaleDateString("zh-CN", { timeZone: "Asia/Shanghai" });

  // 防抖保存草稿到 localStorage
  const saveDraft = useDebouncedCallback((json: object) => {
    localStorage.setItem(draftKey, JSON.stringify({ content: json, timestamp: Date.now() }));
  }, 1000);

  const handleEditorUpdate = ({ editor }) => {
    // Tiptap also updates heading IDs while generating a read-only table of contents.
    if (!editor.isEditable) return;
    const json = editor.getJSON();
    const dirty = JSON.stringify(json) !== JSON.stringify(savedContentRef.current);
    setIsDirty(dirty);
    if (dirty) {
      saveDraft(json);
    }
  };

  // 离开提示（有未保存草稿时）
  useLeaveGuard(isDirty);

  const editor = useEditor({
    editable: editable,
    immediatelyRender: false,
    extensions: [
      ...extensions,
      TableOfContents.configure({
        getIndex: getHierarchicalIndexes,
        onUpdate(content) {
          setItems(content);
        },
      }),
    ],
    editorProps: {
      attributes: {
        class: clsx("focus:outline-none py-4", editable && "border-2 rounded-lg p-4"),
      },
    },
    content: post.postcontent.content,
    onUpdate: handleEditorUpdate,
  });

  const editContent = () => {
    if (!editable) {
      if (!isDirty) savedContentRef.current = editor.getJSON();
      const draftRaw = localStorage.getItem(draftKey);
      if (draftRaw) {
        try {
          const { content } = JSON.parse(draftRaw);
          setPendingDraft(content);
          setShowDraftRestore(true);
        } catch {
          // Ignore malformed local drafts.
        }
      }
    } else {
      saveDraft.flush();
    }
    editor.setEditable(!editable, false);
    setEditable(!editable);
  };

  const restoreDraft = () => {
    if (pendingDraft && editor) {
      editor.commands.setContent(pendingDraft);
    }
    setShowDraftRestore(false);
    setPendingDraft(null);
  };

  const discardDraft = () => {
    localStorage.removeItem(draftKey);
    setShowDraftRestore(false);
    setPendingDraft(null);
  };

  const handleSaved = () => {
    saveDraft.cancel();
    localStorage.removeItem(draftKey);
    if (editor) {
      savedContentRef.current = editor.getJSON();
    }
    setIsDirty(false);
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const resp = await deleteArticleAction(post.id);
      toast({
        title: resp.code === 200 ? "成功" : "失败",
        description: resp.message,
      });
      if (resp.code === 200) {
        router.push("/blogs");
      }
    } catch {
      toast({ title: "错误", description: "删除失败" });
    } finally {
      setIsDeleting(false);
    }
  };

  // A list and its detail share the same layout. Avoid inheriting the list offset.
  useLayoutEffect(() => {
    if (!window.location.hash && window.scrollY > 0) window.scrollTo({ top: 0 });
    if (shouldFocusAfterNavigation(window.location.pathname)) {
      headingRef.current?.focus({ preventScroll: true });
    }
  }, [post.slug]);

  const words = editor?.storage.characterCount.words();
  return (
    <div className="grid grid-cols-1 gap-12 xl:gap-20 lg:[&:has(aside)]:grid-cols-[minmax(0,1fr)_14rem]">
      <article className="min-w-0 max-w-[48rem] space-y-4 [overflow-wrap:anywhere]">
        <header className="mb-6 space-y-4 border-b pb-7">
          <h1 ref={headingRef} className="page-title text-balance" tabIndex={-1}>
            {post.title}
          </h1>
          {post.description && (
            <div className="text-base leading-relaxed text-muted-foreground sm:text-lg">
              <p
                id="article-description"
                className={clsx(post.description.length > 180 && !expanded && "line-clamp-4")}
              >
                {post.description}
              </p>
              {post.description.length > 180 && (
                <button
                  type="button"
                  className="mt-1 min-h-10 text-sm text-brand hover:underline"
                  aria-controls="article-description"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(value => !value)}
                >
                  {expanded ? "收起摘要" : "展开摘要"}
                </button>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px] tabular-nums text-muted-foreground sm:text-sm">
            <span>发布于 {createdDateLabel}</span>
            {createdDateLabel !== updatedDateLabel && <span>更新于 {updatedDateLabel}</span>}
            {editor && (
              <>
                <span>{words} 字</span>
                <span>约 {Math.max(1, Math.round(words / 200))} 分钟阅读</span>
              </>
            )}
            {post.metadata?.tags?.map((tag: string) => (
              <Link
                key={tag}
                href={{ pathname: "/blogs", query: { tag: TagMerger.getNormalizedTagName(tag) } }}
                className="-mx-2 -my-1 inline-flex min-h-8 items-center rounded-md px-2 py-1 text-brand transition-colors hover:bg-brand/10 focus-visible:-outline-offset-2"
              >
                #{tag}
              </Link>
            ))}
          </div>
        </header>
        {editor && user && (
          <div className="flex flex-wrap items-center gap-2">
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button variant="outline" size="sm" onClick={editContent} disabled={!user.isAuth}>
                    {editable ? (
                      <PencilOff className="mr-1 h-4 w-4" />
                    ) : (
                      <Pencil className="mr-1 h-4 w-4" />
                    )}
                    {editable ? "退出编辑" : "编辑"}
                  </Button>
                </TooltipTrigger>
                <TooltipContent>{editable ? "切换到只读模式" : "切换到编辑模式"}</TooltipContent>
              </Tooltip>
            </TooltipProvider>
            {editable && (
              <BlogMetaPopup editor={editor}>
                <BlogMetaForm
                  content={JSON.stringify(editor.getJSON())}
                  meta={post}
                  onSaved={handleSaved}
                />
              </BlogMetaPopup>
            )}
            {user.isAuth && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                  >
                    <Trash2 className="mr-1 h-4 w-4" />
                    删除
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>确认删除文章？</AlertDialogTitle>
                    <AlertDialogDescription>
                      将永久删除「{post.title}」，此操作无法撤销。
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction
                      onClick={handleDelete}
                      disabled={isDeleting}
                      className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                    >
                      {isDeleting ? "删除中..." : "确认删除"}
                    </AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
          </div>
        )}

        {editable && (
          <>
            <EditorBubbleMenu editor={editor} />
            <ImageBlockMenu editor={editor} />
            <div className="sticky top-[76px] z-30">
              <EditorToolbar editor={editor} />
            </div>
          </>
        )}

        {items.length > 0 && !editable && (
          <details className="rounded-lg bg-muted px-4 lg:hidden">
            <summary className="cursor-pointer rounded-lg py-3 text-sm font-medium focus-visible:-outline-offset-2">
              文章目录
            </summary>
            <ToC editor={editor} items={items} compact />
          </details>
        )}

        {cover && (
          <BlogCover
            src={cover}
            className="aspect-[2/1]"
            sizes="(max-width: 860px) 90vw, 768px"
            priority
            fallbackTitle={post.title}
            fallbackLarge
          />
        )}
        {!editor && (
          <div role="status" className="py-8 text-sm text-muted-foreground">
            正在加载正文…
          </div>
        )}
        <EditorContent
          editor={editor}
          className="leading-[1.9] text-foreground/90 [&_blockquote]:border-brand [&_blockquote]:not-italic [&_h1]:text-3xl [&_h2]:text-2xl [&_h3]:text-xl [&_li]:leading-[1.9] [&_pre]:text-sm [&_pre]:leading-relaxed"
        />
      </article>
      {items.length > 0 && (
        <aside className="hidden lg:block">
          <div className="sticky top-28 max-h-[calc(100dvh-8rem)] overflow-y-auto border-l pl-5">
            <ToC editor={editor} items={items} />
          </div>
        </aside>
      )}

      {/* 草稿恢复对话框 */}
      <AlertDialog open={showDraftRestore} onOpenChange={setShowDraftRestore}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>检测到未保存的草稿</AlertDialogTitle>
            <AlertDialogDescription>
              此文章有上次编辑未保存的草稿，是否恢复？
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={discardDraft}>丢弃草稿</AlertDialogCancel>
            <AlertDialogAction onClick={restoreDraft}>恢复草稿</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};
export default BlogEditor;

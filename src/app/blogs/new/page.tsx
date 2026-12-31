"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, FileText, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { collectLegacyDraft } from "@/components/dashboard/legacy-draft";

export default function NewBlogPage() {
  const [message, setMessage] = useState("");

  const exportLegacyDraft = () => {
    const draft = collectLegacyDraft(localStorage);
    if (Object.keys(draft).length === 0) {
      setMessage("当前浏览器没有找到旧的本地草稿。");
      return;
    }

    const blob = new Blob([JSON.stringify(draft, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `legacy-blog-draft-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setMessage("旧草稿已导出到本地文件；浏览器中的草稿键值仍然保留。");
  };

  return (
    <main className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
      <div className="rounded-2xl border bg-card p-6 shadow-sm sm:p-10">
        <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <FileText className="h-6 w-6" />
        </div>
        <p className="text-sm font-medium uppercase tracking-[0.14em] text-primary">Blog 2.0</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">文章管理已迁移</h1>
        <p className="mt-4 max-w-2xl leading-7 text-muted-foreground">
          文章列表、预览、Markdown
          导出，以及标题、摘要、标签和封面维护都在管理后台完成。旧写作页保存在浏览器里的草稿不会自动上传或清除。
        </p>

        <div className="mt-7 flex flex-wrap gap-3">
          <Button asChild>
            <Link href="/dashboard/posts" className="gap-2">
              打开文章管理 <ArrowRight className="h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" onClick={exportLegacyDraft} className="gap-2">
            <Download className="h-4 w-4" /> 导出旧本地草稿
          </Button>
        </div>
        {message && (
          <p className="mt-4 text-sm text-muted-foreground" role="status">
            {message}
          </p>
        )}

        <div className="mt-8 flex gap-3 rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <p>
            导出会读取 <code>draft:slug</code> 格式的草稿键，以及 <code>ttcontent-json</code> 和{" "}
            <code>ttmeta-json</code> 两个旧键，不会上传文章，也不会从浏览器移除草稿。
          </p>
        </div>
      </div>
    </main>
  );
}

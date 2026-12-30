"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";

export default function SearchDialog() {
  const [open, setOpen] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !event.isComposing
      ) {
        if ((event.target as HTMLElement).closest("input, textarea, [contenteditable]")) return;
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label="搜索博客"
        aria-keyshortcuts="Meta+k Control+k"
        className="flex size-9 items-center justify-center gap-3 rounded-md transition-colors hover:bg-accent lg:w-auto lg:px-2"
      >
        <Search size={19} />
        <kbd className="hidden rounded border px-1.5 font-sans text-xs leading-5 text-muted-foreground lg:block">
          ⌘ K
        </kbd>
      </DialogTrigger>
      <DialogContent className="w-[min(92%,32rem)] rounded-xl">
        <DialogTitle>搜索博客</DialogTitle>
        <DialogDescription>按文章标题、摘要或标签查找</DialogDescription>
        <form
          className="flex items-center gap-3"
          onSubmit={event => {
            event.preventDefault();
            const value = String(new FormData(event.currentTarget).get("q")).trim();
            router.push(value ? "/blogs?q=" + encodeURIComponent(value) : "/blogs");
            setOpen(false);
          }}
        >
          <input
            aria-label="关键词"
            name="q"
            type="search"
            placeholder="输入关键词"
            className="h-11 min-w-0 flex-1 rounded-md border bg-card px-3"
          />
          <button className="flex h-11 items-center gap-2 rounded-md bg-primary px-4 text-sm text-primary-foreground hover:bg-primary/90">
            搜索 <ArrowRight size={16} />
          </button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

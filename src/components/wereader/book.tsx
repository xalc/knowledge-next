"use client";

import { useState } from "react";
import { BookOpen, Check } from "lucide-react";
import Image from "next/image";
import { cn } from "@/lib/utils";

import type { ShelfBook } from "@/lib/wereader/shelf-book";
export type { ShelfBook } from "@/lib/wereader/shelf-book";

export function formatDuration(seconds: number) {
  if (seconds < 1) return "暂无记录";
  if (seconds < 60) return "不足 1 分钟";
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [hours && hours + " 小时", minutes && minutes + " 分钟"].filter(Boolean).join(" ");
}

const finishedMonthFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "long",
});

export function formatFinishedMonth(seconds: number) {
  return finishedMonthFormatter.format(new Date(seconds * 1000));
}

export function BookCover({ book, className }: { book: ShelfBook; className?: string }) {
  const large = book.cover?.replace(/\/s_([^/]+)$/, "/t6_$1");
  const [src, setSrc] = useState(large);

  return (
    <span
      aria-hidden
      className={cn(
        "relative flex aspect-[5/7] items-center justify-center overflow-hidden rounded-[3px] bg-muted shadow-[0_3px_8px_-3px_rgba(30,25,15,0.22)] ring-1 ring-foreground/10 motion-safe:transition-transform motion-safe:group-hover:-translate-y-1",
        className,
      )}
    >
      {src ? (
        <Image
          src={src}
          alt=""
          unoptimized
          fill
          className="object-fill"
          onError={() => setSrc(src === book.cover ? "" : book.cover)}
        />
      ) : (
        <BookOpen className="size-1/4 text-muted-foreground" />
      )}
    </span>
  );
}

export function BookProgress({ book }: { book: ShelfBook }) {
  if (book.finished) {
    return (
      <span className="flex h-5 items-center gap-1 text-xs text-muted-foreground">
        <Check className="size-4 shrink-0 text-brand" aria-hidden />
        <span className="truncate">
          {book.finishedAt ? `读完于 ${formatFinishedMonth(book.finishedAt)}` : "已读完"}
        </span>
      </span>
    );
  }

  return (
    <span className="flex h-5 items-center gap-3 text-xs tabular-nums text-muted-foreground">
      <span className="h-1 flex-1 overflow-hidden rounded-full bg-border" aria-hidden>
        <span
          className="block h-full rounded-full bg-current text-brand"
          style={{ width: book.progress + "%" }}
        />
      </span>
      <span className="whitespace-nowrap">在读 {book.progress}%</span>
    </span>
  );
}

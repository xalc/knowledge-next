"use client";

import { Suspense, useRef, useState, type RefObject } from "react";
import { useSearchParams } from "next/navigation";
import { BookOpen } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { formatDate } from "@/lib/utils";
import BookListItem from "./book-list-item";
import BookGridItem from "./book-grid-item";
import BooksSelector, { type Filter } from "./books-view-selector";
import { BookCover, BookProgress, formatDuration, type ShelfBook } from "./book";

export default function BooksView({ books }: { books: ShelfBook[] }) {
  const [listView, setListView] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState("recent");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const trigger = useRef<HTMLButtonElement>(null);

  if (!books.length) {
    return (
      <div className="space-y-3 border-t py-20 text-center">
        <BookOpen aria-hidden className="mx-auto mb-5 size-8 text-brand" />
        <h2 className="text-xl font-semibold">暂时没有书籍</h2>
        <p className="text-sm text-muted-foreground">微信读书同步完成后，书籍会出现在这里。</p>
      </div>
    );
  }

  const keyword = query.trim().toLowerCase();
  const categoryOf = (book: ShelfBook) => book.category?.split("-")[0]?.trim() || "未分类";
  const matches = books.filter(
    book =>
      !keyword || [book.title, book.author].some(value => value.toLowerCase().includes(keyword)),
  );
  const searched = matches.filter(book => category === "all" || categoryOf(book) === category);
  const finished = searched.filter(book => book.finished).length;
  const counts = { all: searched.length, reading: searched.length - finished, finished };

  const categoryCounts = new Map<string, number>();
  matches
    .filter(book => filter === "all" || book.finished === (filter === "finished"))
    .forEach(book => {
      const name = categoryOf(book);
      categoryCounts.set(name, (categoryCounts.get(name) ?? 0) + 1);
    });
  const categories = Array.from(categoryCounts.entries())
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "zh-Hans-CN"));

  const visible = searched
    .filter(book => filter === "all" || book.finished === (filter === "finished"))
    .sort((a, b) => {
      if (sort === "progress") return b.progress - a.progress;
      if (sort === "duration") return b.seconds - a.seconds;
      return b.updatedAt - a.updatedAt;
    });
  const Item = listView ? BookListItem : BookGridItem;

  return (
    <>
      <BooksSelector
        {...{
          counts,
          filter,
          setFilter,
          query,
          setQuery,
          sort,
          setSort,
          listView,
          setListView,
          categories,
          category,
          setCategory,
        }}
      />
      <p className="sr-only" aria-live="polite">
        共 {visible.length} 本书
      </p>
      {visible.length ? (
        <ul
          className={
            listView
              ? "divide-y"
              : "grid grid-cols-2 gap-x-5 gap-y-10 pt-7 sm:grid-cols-3 sm:gap-x-8 sm:pt-9 md:grid-cols-4 lg:grid-cols-5 lg:gap-x-10"
          }
        >
          {visible.map(book => (
            <li key={book.id} className="min-w-0">
              <button
                className="group block w-full text-left"
                aria-haspopup="dialog"
                onClick={event => {
                  trigger.current = event.currentTarget;
                  selectBook(book.id);
                }}
              >
                <Item book={book} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="py-20 text-center">
          <p className="mb-4 text-muted-foreground">没有符合条件的书籍</p>
          <button
            className="min-h-10 text-sm font-medium text-brand hover:underline"
            onClick={() => {
              setFilter("all");
              setQuery("");
              setCategory("all");
            }}
          >
            查看全部书籍
          </button>
        </div>
      )}
      <Suspense fallback={null}>
        <BookDetails books={books} trigger={trigger} />
      </Suspense>
    </>
  );
}

function selectBook(id?: string) {
  const url = new URL(window.location.href);
  if (id) url.searchParams.set("book", id);
  else url.searchParams.delete("book");
  window.history.replaceState(null, "", url);
}

function BookDetails({
  books,
  trigger,
}: {
  books: ShelfBook[];
  trigger: RefObject<HTMLButtonElement | null>;
}) {
  const id = useSearchParams().get("book");
  const selected = books.find(book => book.id === id);
  return (
    <Dialog open={Boolean(selected)} onOpenChange={open => !open && selectBook()}>
      <DialogContent
        className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto rounded-xl sm:rounded-xl"
        onCloseAutoFocus={event => {
          event.preventDefault();
          trigger.current?.focus();
        }}
      >
        {selected && (
          <>
            <div className="flex items-center gap-5 pr-4">
              <BookCover book={selected} className="w-20 shrink-0 sm:w-28" />
              <div className="min-w-0 space-y-2">
                <DialogTitle className="break-words leading-snug">{selected.title}</DialogTitle>
                <DialogDescription className="break-words">{selected.author}</DialogDescription>
                <p className="text-sm text-muted-foreground">{selected.category}</p>
              </div>
            </div>
            <dl className="mt-2 space-y-4 border-t pt-5 text-sm">
              <div className="flex justify-between">
                <dt className="text-muted-foreground">最近阅读</dt>
                <dd>{selected.updatedAt ? formatDate(selected.updatedAt) : "暂无记录"}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-muted-foreground">已读时长</dt>
                <dd>{formatDuration(selected.seconds)}</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-muted-foreground">阅读进度</dt>
                <dd className="w-2/3">
                  <BookProgress book={selected} />
                </dd>
              </div>
            </dl>
            {selected.readInfo && selected.readInfo.totalReadDay > 0 && (
              <section aria-label="这本书的阅读史" className="mt-2 border-t pt-5">
                <h3 className="text-sm font-medium">这本书的阅读史</h3>
                <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
                  <div>
                    <dt className="text-muted-foreground">读了</dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {selected.readInfo.totalReadDay} 天
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">最长连续</dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {selected.readInfo.continueReadDays} 天
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">最长的一天</dt>
                    <dd className="mt-1 font-medium tabular-nums">
                      {formatDuration(selected.readInfo.longestReadingTime)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">笔记</dt>
                    <dd className="mt-1 font-medium tabular-nums">{selected.noteCount} 条</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">开始阅读</dt>
                    <dd className="mt-1 tabular-nums">
                      {selected.readInfo.beginReadingDate
                        ? formatDate(selected.readInfo.beginReadingDate)
                        : "—"}
                    </dd>
                  </div>
                  {selected.finishedAt ? (
                    <div>
                      <dt className="text-muted-foreground">读完于</dt>
                      <dd className="mt-1 tabular-nums">{formatDate(selected.finishedAt)}</dd>
                    </div>
                  ) : null}
                </dl>
              </section>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

import { formatDate } from "@/lib/utils";
import { BookCover, BookProgress, formatDuration, type ShelfBook } from "./book";

export default function BookListItem({ book }: { book: ShelfBook }) {
  return (
    <span className="flex items-center gap-4 py-5 sm:gap-6">
      <BookCover book={book} className="w-16 shrink-0 sm:w-20" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 font-semibold transition-colors group-hover:text-brand">
          {book.title}
        </span>
        <span className="mt-1 block truncate text-sm text-muted-foreground">
          {[book.author, book.category].filter(Boolean).join(" · ")}
        </span>
        <span className="mt-2 block text-xs tabular-nums text-muted-foreground sm:hidden">
          {[
            book.updatedAt && formatDate(book.updatedAt),
            book.seconds && formatDuration(book.seconds),
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
        <span className="mt-2 block sm:hidden">
          <BookProgress book={book} />
        </span>
      </span>
      <span className="hidden w-36 text-sm tabular-nums sm:block">
        {formatDuration(book.seconds)}
        <span className="mt-1 block text-xs text-muted-foreground">
          {book.updatedAt ? "最近阅读 " + formatDate(book.updatedAt) : "暂无记录"}
        </span>
      </span>
      <span className="hidden w-36 sm:block lg:w-48">
        <BookProgress book={book} />
      </span>
    </span>
  );
}

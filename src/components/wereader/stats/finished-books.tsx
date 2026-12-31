import Link from "next/link";
import { BookCover, type ShelfBook } from "../book";

export default function FinishedBooks({
  books,
  totalCount,
}: {
  books: ShelfBook[];
  totalCount: number | null;
}) {
  const count = totalCount ?? books.length;

  return (
    <section aria-label="这一年读完的书">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">读完的 {count} 本</h2>
        {totalCount != null && totalCount > books.length && (
          <p className="text-xs text-muted-foreground sm:text-sm">
            这里展示书架内的 {books.length} 本，其余 {totalCount - books.length} 本已不在书架
          </p>
        )}
      </div>

      {books.length === 0 ? (
        <p className="mt-6 text-sm text-muted-foreground">这一年还没有读完的书。</p>
      ) : (
        <ul className="mt-6 grid grid-cols-4 gap-x-4 gap-y-6 sm:grid-cols-6 md:grid-cols-8 lg:grid-cols-9 lg:gap-x-5">
          {books.map(book => (
            <li key={book.id}>
              <Link
                href={`/reading?book=${book.id}`}
                className="group block"
                title={book.title}
                aria-label={`${book.title} · ${book.author}`}
              >
                <BookCover book={book} />
                <span className="mt-2 block truncate text-xs text-muted-foreground transition-colors group-hover:text-foreground">
                  {book.title}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

import { BookCover, BookProgress, type ShelfBook } from "./book";

export default function BookGridItem({ book }: { book: ShelfBook }) {
  return (
    <>
      <BookCover book={book} />
      <span className="mt-4 line-clamp-2 min-h-12 break-words font-semibold leading-6 transition-colors group-hover:text-brand">
        {book.title}
      </span>
      <span className="mb-2 mt-1 block truncate text-sm text-muted-foreground">{book.author}</span>
      <BookProgress book={book} />
    </>
  );
}

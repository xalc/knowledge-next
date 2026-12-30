import type { WRBookShelt } from "@prisma/client";
import type { ReadingProgressType } from "@/types/bookshelf";

export type ShelfBook = {
  id: string;
  title: string;
  author: string;
  cover: string;
  category: string | null;
  finished: boolean;
  progress: number;
  seconds: number;
  updatedAt: number;
};

export function toShelfBook(book: WRBookShelt): ShelfBook {
  const read = book.readProgress as unknown as ReadingProgressType | null;
  return {
    id: book.id,
    title: book.title,
    author: book.author,
    cover: book.cover,
    category: book.category,
    finished: book.finishReading === 1,
    progress:
      book.finishReading === 1 ? 100 : Math.min(100, Math.max(0, Number(read?.progress) || 0)),
    seconds: Number(read?.readingTime) || 0,
    updatedAt: book.readUpdateTime || Number(read?.updateTime) || 0,
  };
}

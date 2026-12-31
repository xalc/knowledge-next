import type { WRBookReadInfo, WRBookShelt, WRNotebook } from "@prisma/client";
import type { ReadingProgressType } from "@/types/bookshelf";

export type ShelfBookReadInfo = {
  totalReadDay: number;
  continueReadDays: number;
  beginReadingDate: number;
  lastReadingDate: number;
  longestReadingTime: number;
  longestReadingDate: number;
};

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
  finishedAt: number | null;
  noteCount: number;
  readInfo: ShelfBookReadInfo | null;
};

export function toShelfBook(
  book: WRBookShelt,
  readInfo?: WRBookReadInfo | null,
  notebook?: WRNotebook | null,
): ShelfBook {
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
    finishedAt: readInfo?.finishedDate ?? null,
    noteCount:
      readInfo?.noteCount ??
      (notebook ? notebook.reviewCount + notebook.noteCount + notebook.bookmarkCount : 0),
    readInfo: readInfo
      ? {
          totalReadDay: readInfo.totalReadDay,
          continueReadDays: readInfo.continueReadDays,
          beginReadingDate: readInfo.beginReadingDate,
          lastReadingDate: readInfo.lastReadingDate,
          longestReadingTime: readInfo.longestReadingTime,
          longestReadingDate: readInfo.longestReadingDate,
        }
      : null,
  };
}

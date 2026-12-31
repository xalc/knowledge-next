import type { Metadata } from "next";
import Link from "next/link";
import { ChartNoAxesColumn } from "lucide-react";
import { getAllBooks, getBookReadInfos, getNotebooks } from "@/lib/wereader/wr-db";
import BooksView from "@/components/wereader/books-view";
import { toShelfBook } from "@/lib/wereader/shelf-book";

export const metadata: Metadata = {
  title: "我的书架",
  description: "记录读过的每一本书，微信读书同步",
};

export const revalidate = 300;

export default async function ReadingPage() {
  const [books, readInfos, notebooks] = await Promise.all([
    getAllBooks(),
    getBookReadInfos(),
    getNotebooks(),
  ]);
  const readInfoByBookId = new Map(readInfos.map(info => [info.bookId, info]));
  const notebookByBookId = new Map(notebooks.map(notebook => [notebook.bookId, notebook]));
  const shelfBooks = books.map(book =>
    toShelfBook(book, readInfoByBookId.get(book.bookId), notebookByBookId.get(book.bookId)),
  );

  return (
    <>
      <div className="mb-8 flex items-center justify-between gap-3 sm:mb-10">
        <h1 className="page-title">我的书架</h1>
        <Link
          href="/reading/stats"
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted sm:px-4"
        >
          <ChartNoAxesColumn className="size-4 text-brand" aria-hidden />
          阅读统计
        </Link>
      </div>
      <BooksView books={shelfBooks} />
    </>
  );
}

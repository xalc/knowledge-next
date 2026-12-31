import { BookOpen, ChartNoAxesColumn } from "lucide-react";
import Link from "next/link";
import { getRecentBooks } from "@/lib/wereader/wr-db";
import { toShelfBook } from "@/lib/wereader/shelf-book";
import { BookCover, BookProgress } from "./book";
import { SectionHeading } from "../about/section-heading";

export default async function RecentReadingBooks() {
  const books = (await getRecentBooks()).slice(0, 3).map(book => toShelfBook(book));
  return (
    <section>
      <SectionHeading icon={BookOpen} title="最近在读" href="/reading" label="我的书架" />
      <ul className="divide-y">
        {books.map(book => (
          <li key={book.id}>
            <Link
              href={"/reading?book=" + encodeURIComponent(book.id)}
              className="group flex items-center gap-5 py-5"
            >
              <BookCover book={book} className="w-[66px] shrink-0" />
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-2 font-semibold leading-snug transition-colors group-hover:text-brand">
                  {book.title}
                </h3>
                <p className="mb-2 mt-1 truncate text-sm text-muted-foreground">{book.author}</p>
                <BookProgress book={book} />
              </div>
            </Link>
          </li>
        ))}
      </ul>
      {!books.length && <p className="py-6 text-sm text-muted-foreground">暂时没有阅读记录。</p>}
      <Link
        href="/reading/stats"
        className="mt-2 flex h-11 items-center justify-center gap-2 rounded-lg bg-muted text-sm font-medium transition-colors hover:bg-accent hover:text-brand"
      >
        <ChartNoAxesColumn size={17} />
        阅读统计
      </Link>
    </section>
  );
}

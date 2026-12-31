import Link from "next/link";
import { BookOpen } from "lucide-react";
import ReadingSummary from "@/components/wereader/stats/reading-summary";

export const metadata = { title: "阅读统计" };

export default function ReadingStatsPage() {
  return (
    <>
      <div className="mb-8 flex items-center justify-between gap-3 sm:mb-10">
        <h1 className="page-title">阅读统计</h1>
        <Link
          href="/reading"
          className="inline-flex h-10 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors hover:bg-muted sm:px-4"
        >
          <BookOpen className="size-4 text-brand" aria-hidden />
          返回书架
        </Link>
      </div>
      <ReadingSummary />
    </>
  );
}

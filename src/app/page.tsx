import { Suspense } from "react";
import { HeroSection } from "@/components/about/hero-section";
import ContentCard from "@/components/about/content-card";
import TopBadge from "@/components/badge/top-badge";
import RecentPosts from "@/components/blogs/recent-blogs";
import RecentReadingBooks from "@/components/wereader/recent-reading";

function LoadingList() {
  return (
    <div role="status" className="space-y-6 motion-safe:animate-pulse">
      <span className="sr-only">正在加载</span>
      <div className="h-8 w-28 rounded bg-muted" />
      {[0, 1, 2].map(item => (
        <div key={item} className="h-28 rounded bg-muted" />
      ))}
    </div>
  );
}

export default function RootPage() {
  return (
    <>
      <HeroSection />
      <div className="site-width space-y-14 pb-20 pt-10 sm:pt-12">
        <div className="grid gap-y-12 md:grid-cols-[minmax(0,1.9fr)_minmax(270px,1fr)] md:gap-x-10 lg:gap-x-20">
          <Suspense fallback={<LoadingList />}>
            <RecentPosts />
          </Suspense>
          <Suspense fallback={<LoadingList />}>
            <RecentReadingBooks />
          </Suspense>
        </div>
        <ContentCard />
        <Suspense>
          <TopBadge />
        </Suspense>
      </div>
    </>
  );
}

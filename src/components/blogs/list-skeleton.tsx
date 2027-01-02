import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="正在加载博客" className="site-width pb-20 pt-10 md:pt-16">
      <h1 className="page-title font-serif">博客</h1>
      <div className="mt-8 divide-y border-y">
        {[1, 2, 3, 4].map(i => (
          <div key={i} className="space-y-4 py-8">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        ))}
      </div>
    </div>
  );
}

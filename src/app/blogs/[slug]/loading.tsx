import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="正在加载文章" className="site-width pb-20 pt-8 md:pt-12">
      <Skeleton className="mb-10 h-6 w-24" />
      <div className="max-w-[48rem] space-y-6">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="aspect-[2/1] w-full" />
      </div>
    </div>
  );
}

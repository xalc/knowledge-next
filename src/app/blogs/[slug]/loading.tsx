import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="正在加载文章" className="site-width pb-20 pt-5 md:pt-10">
      <Skeleton className="-ml-2 mb-6 h-11 w-28" />
      <div className="max-w-[48rem] space-y-4 border-b pb-7">
        <Skeleton className="h-11 w-2/3" />
        <Skeleton className="h-6 w-1/2" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <div className="mt-4 max-w-[48rem]">
        <Skeleton className="aspect-[2/1] w-full" />
      </div>
    </div>
  );
}

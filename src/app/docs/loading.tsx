import { Skeleton } from "@/components/ui/skeleton";

export default function Loading() {
  return (
    <div role="status" aria-label="正在加载笔记" className="space-y-5">
      <Skeleton className="mb-8 h-10 w-2/3" />
      {[1, 2, 3].map(index => (
        <div key={index} className="space-y-4 py-4">
          <Skeleton className="h-6 w-2/5" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      ))}
    </div>
  );
}

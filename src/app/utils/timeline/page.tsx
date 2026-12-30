import TimelineCanvas from "@/components/threejs/timeline-canvas";
import { getTimelines } from "@/lib/timeline";
import { Suspense } from "react";
import { ToolHeader } from "../tool-header";

export default async function TimelinePage() {
  // 从数据库获取时间轴数据
  const timelineEvents = await getTimelines();

  if (!timelineEvents.length) {
    return (
      <div className="site-width pb-16 pt-6 sm:pt-10">
        <ToolHeader title="3D 时间轴">暂时没有可展示的时间轴记录。</ToolHeader>
      </div>
    );
  }

  return (
    <div className="flex h-[calc(100vh-100px)] w-full overflow-hidden">
      <Suspense
        fallback={
          <div className="flex h-full w-full items-center justify-center">加载时间轴数据中...</div>
        }
      >
        <TimelineCanvas timelineEvents={timelineEvents} />
      </Suspense>
    </div>
  );
}

import TimelineCanvas from "@/components/threejs/timeline-canvas";
import { getTimelines } from "@/lib/timeline";
import { ToolHeader } from "../tool-header";

export const metadata = { title: "3D 时间轴" };

export default async function TimelinePage() {
  const events = await getTimelines();
  return (
    <div className="site-width pb-16 pt-6 sm:pt-10">
      <ToolHeader title="3D 时间轴" />
      {events.length ? (
        <TimelineCanvas timelineEvents={events} />
      ) : (
        <p className="text-muted-foreground">暂时没有可展示的时间轴记录。</p>
      )}
    </div>
  );
}

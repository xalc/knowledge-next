"use client";

import dynamic from "next/dynamic";
import { useRef, useState, type KeyboardEvent } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const TimelineScene = dynamic(() => import("./timeline-scene"), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      className="grid h-[330px] place-items-center rounded-xl bg-muted text-muted-foreground sm:h-[380px]"
    >
      正在加载 3D 视图…
    </div>
  ),
});

export interface TimelineEvent {
  id: string | number;
  time: string;
  title: string;
  description: string;
  size: number;
}

export default function TimelineCanvas({
  timelineEvents: events,
}: {
  timelineEvents: TimelineEvent[];
}) {
  const [index, setIndex] = useState(0);
  const current = events[index];
  const detail = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLOListElement>(null);

  function select(next: number, focus = false) {
    if (next < 0 || next >= events.length) return;
    setIndex(next);
    const parent = list.current;
    const button = parent?.querySelectorAll("button")[next];
    if (!parent || !button) return;
    if (focus) button.focus();
    // Only move the independently scrollable desktop list, never the page.
    if (parent.clientHeight < parent.scrollHeight) {
      const offset = button.getBoundingClientRect().top - parent.getBoundingClientRect().top;
      if (offset < 0) parent.scrollTop += offset;
      else if (offset + button.offsetHeight > parent.clientHeight)
        parent.scrollTop += offset + button.offsetHeight - parent.clientHeight;
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLOListElement>) {
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const focused = Array.from(event.currentTarget.querySelectorAll("button")).indexOf(
      event.target as HTMLButtonElement,
    );
    const next = { ArrowDown: focused + 1, ArrowUp: focused - 1, Home: 0, End: events.length - 1 }[
      event.key
    ];
    if (next === undefined) return;
    event.preventDefault();
    select(next, true);
  }

  return (
    <div className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_20rem] xl:gap-16">
      <div className="min-w-0">
        <TimelineScene events={events} selected={index} onSelect={select} />
        <div ref={detail} className="mt-5 flex items-center justify-between gap-4">
          <time dateTime={current.time} className="font-medium tabular-nums text-brand">
            {current.time.replaceAll("-", ".")}
          </time>
          <div className="flex items-center gap-1">
            <span className="mr-2 text-sm tabular-nums text-muted-foreground">
              {index + 1} / {events.length}
            </span>
            <Button
              variant="outline"
              className="size-10 shadow-none"
              size="icon"
              aria-label="上一条记录"
              disabled={index === 0}
              onClick={() => select(index - 1)}
            >
              <ChevronLeft />
            </Button>
            <Button
              variant="outline"
              className="size-10 shadow-none"
              size="icon"
              aria-label="下一条记录"
              disabled={index === events.length - 1}
              onClick={() => select(index + 1)}
            >
              <ChevronRight />
            </Button>
          </div>
        </div>
        <article aria-live="polite" aria-atomic="true" className="mt-2 [overflow-wrap:anywhere]">
          <h2 className="text-balance text-xl font-semibold tracking-tight sm:text-2xl">
            {current.title}
          </h2>
          <p className="mt-3 whitespace-pre-line leading-8 text-foreground/80">
            {current.description}
          </p>
        </article>
      </div>
      <section className="min-w-0">
        <h2 className="mb-4 text-lg font-semibold">建站历程</h2>
        <ol
          ref={list}
          onKeyDown={onKeyDown}
          className="divide-y border-y lg:max-h-[38rem] lg:overflow-auto"
        >
          {events.map((item, i) => (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => {
                  select(i);
                  if (window.matchMedia("(max-width: 1023px)").matches) {
                    detail.current?.scrollIntoView({ block: "center" });
                  }
                }}
                aria-current={index === i ? "step" : undefined}
                className={cn(
                  "flex w-full items-baseline gap-3 py-3.5 pr-1 text-left text-[15px] leading-6 hover:text-brand focus-visible:-outline-offset-2",
                  index === i && "font-semibold text-brand",
                )}
              >
                <time
                  dateTime={item.time}
                  className={cn(
                    "shrink-0 text-xs tabular-nums",
                    index !== i && "text-muted-foreground",
                  )}
                >
                  {item.time.replaceAll("-", ".")}
                </time>
                <span className="text-balance [overflow-wrap:anywhere]">{item.title}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

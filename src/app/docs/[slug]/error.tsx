"use client";

import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="space-y-5 py-20">
      <h2 className="text-2xl font-semibold">暂时无法加载这篇笔记</h2>
      <div className="flex gap-3">
        <Button onClick={reset}>重试</Button>
        <Button asChild variant="outline">
          <Link href="/docs">返回笔记首页</Link>
        </Button>
      </div>
    </div>
  );
}

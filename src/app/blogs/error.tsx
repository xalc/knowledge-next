"use client";

import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function Error({ reset }: { reset: () => void }) {
  return (
    <div className="site-width space-y-6 py-20 text-center">
      <h2 className="text-2xl font-semibold">暂时无法加载文章</h2>
      <div className="flex justify-center gap-3">
        <Button onClick={reset}>重试</Button>
        <Button asChild variant="outline">
          <Link href="/blogs">返回博客</Link>
        </Button>
      </div>
    </div>
  );
}

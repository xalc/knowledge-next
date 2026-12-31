import { Button } from "@/components/ui/button";
import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-5 py-20">
      <h2 className="text-2xl font-semibold">找不到这篇笔记</h2>
      <p className="text-muted-foreground">可以在笔记目录中搜索标题，或从首页重新浏览。</p>
      <Button asChild>
        <Link href="/docs">返回笔记首页</Link>
      </Button>
    </div>
  );
}

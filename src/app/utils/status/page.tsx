import { Button } from "@/components/ui/button";
import Link from "next/link";
import { LockKeyhole } from "lucide-react";

export const metadata = { title: "需要登录" };

export default function UnauthorizedPage() {
  return (
    <section className="mx-auto max-w-md px-6 py-20 text-center">
      <LockKeyhole aria-hidden className="mx-auto mb-6 size-8 text-brand" />
      <h1 className="page-title">需要登录</h1>
      <p className="mt-4 text-muted-foreground">请先登录有访问权限的账号。</p>
      <div className="mt-8 flex justify-center gap-3">
        <Button asChild size="lg" className="shadow-none">
          <Link href="/auth/signin">登录</Link>
        </Button>
        <Button asChild variant="outline" size="lg" className="shadow-none">
          <Link href="/utils">返回工具箱</Link>
        </Button>
      </div>
    </section>
  );
}

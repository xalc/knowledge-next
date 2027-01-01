import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { NavDirectory } from "@/components/dashboard/nav-directory";
import { verifySession } from "@/lib/dal";

export const metadata = { title: "导航总览" };

export default async function NavOverviewPage() {
  const user = await verifySession();

  if (!user || !user.isAuth) {
    redirect("/auth/signin");
  }

  return (
    <>
      <Link
        href="/dashboard/posts"
        className="mb-5 inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft aria-hidden className="size-4" />
        文章管理
      </Link>
      <header className="mb-10 sm:mb-12">
        <h1 className="font-literary text-[clamp(2.5rem,5vw,3.5rem)] font-bold leading-[1.1] tracking-[-0.03em]">
          导航总览
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] leading-7 text-muted-foreground sm:text-base">
          全站入口按来源分成三层：统一管理的改一个文件即生效，散落的要进对应组件，自动生成的不用管。每一条都可以点开。
        </p>
      </header>
      <NavDirectory />
    </>
  );
}

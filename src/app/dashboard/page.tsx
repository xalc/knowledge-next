import Link from "next/link";
import DashboardPage from "@/components/dashboard/board";
import { verifySession } from "@/lib/dal";
import { redirect } from "next/navigation";
import { ToolHeader } from "../utils/tool-header";

export default async function BoardPage() {
  const user = await verifySession();

  if (!user || !user.isAuth) {
    redirect("/auth/signin");
  }

  // Match the API's opt-in values. Only send the effective boolean to the client.
  const enabled = ["1", "true", "yes", "on"].includes(
    (process.env.WEREAD_DASHBOARD_SYNC_ENABLED ?? "").trim().toLowerCase(),
  );

  return (
    <>
      <ToolHeader title="同步微信读书" backHref="/" backLabel="首页">
        通过微信读书技能网关更新书架、阅读进度和每日阅读时长。
        <Link href="/dashboard/posts" className="underline">
          管理博客文章
        </Link>
        <span aria-hidden> · </span>
        <Link href="/utils/skills-reading" className="underline">
          阅读工具调试
        </Link>
        <span aria-hidden> · </span>
        <Link href="/dashboard/nav" className="underline">
          导航总览
        </Link>
      </ToolHeader>
      <DashboardPage enabled={enabled} />
    </>
  );
}

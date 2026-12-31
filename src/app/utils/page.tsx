import Link from "next/link";
import {
  ArrowUpRight,
  ChevronRight,
  LockKeyhole,
  Palette,
  SquarePen,
  Terminal,
} from "lucide-react";

import { ToolIllustration } from "./tool-illustration";

const tools = [
  {
    title: "节假日日历",
    description: "查询放假、调休和高速免费日期",
    art: "calendar",
    href: "/utils/calendar",
  },
  {
    title: "阅读统计",
    description: "查看阅读时长和年度热力图",
    art: "reading",
    href: "/reading/stats",
  },
  {
    title: "文章管理",
    description: "管理文章信息，导出 Markdown 正文",
    art: "assistant",
    href: "/dashboard/posts",
  },
  {
    title: "3D 时间轴",
    description: "回顾网站从构思到上线的过程",
    art: "timeline",
    href: "/utils/timeline",
  },
] as const;
const management = [
  {
    title: "旧草稿导出",
    description: "下载此浏览器中保留的历史草稿",
    icon: SquarePen,
    href: "/blogs/new",
  },
  {
    title: "主题预览",
    description: "切换配色，预览文字和组件样式",
    icon: Palette,
    href: "/utils/theme",
  },
  {
    title: "阅读工具调试",
    description: "查看工具清单，测试阅读数据查询",
    icon: Terminal,
    href: "/utils/skills-reading",
  },
  {
    title: "管理后台",
    description: "登录后同步微信读书数据",
    icon: LockKeyhole,
    href: "/dashboard",
  },
];

const directory = [
  ["首页", "/"],
  ["博客", "/blogs"],
  ["笔记", "/docs"],
  ["书架", "/reading"],
  ["技能认证", "/badges"],
  ["关于我", "/about"],
];

export default function NavigationPage() {
  return (
    <div className="site-width pb-16 pt-10 md:pt-16">
      <h1 className="page-title">工具箱</h1>
      <nav
        aria-label="常用工具"
        className="mt-6 grid gap-x-8 sm:mt-9 sm:grid-cols-2 lg:grid-cols-4"
      >
        {tools.map(item => (
          <Link
            key={item.href}
            href={item.href}
            className="group flex items-center gap-4 border-b py-5 sm:flex-col sm:items-start sm:gap-3 sm:border-none sm:py-3"
          >
            <ToolIllustration name={item.art} />
            <span className="min-w-0">
              <span className="block text-lg font-semibold tracking-tight group-hover:text-brand sm:text-xl">
                {item.title}
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground sm:mt-2">
                {item.description}
              </span>
            </span>
          </Link>
        ))}
      </nav>
      <section className="mt-12 sm:mt-16">
        <h2 className="text-xl font-semibold">创作与管理</h2>
        <ul className="mt-5 grid border-t md:grid-cols-2 md:gap-x-16">
          {management.map(item => (
            <li key={item.href} className="border-b">
              <Link href={item.href} className="group flex items-center gap-4 py-5">
                <item.icon aria-hidden className="size-5 shrink-0 text-brand" />
                <span className="flex-1">
                  <span className="block font-semibold group-hover:text-brand">{item.title}</span>
                  <span className="mt-1 block text-sm text-muted-foreground">
                    {item.description}
                  </span>
                </span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <nav
        aria-label="站点导航"
        className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-1 text-sm text-muted-foreground"
      >
        {directory.map(([name, href]) => (
          <Link key={href} href={href} className="py-3 hover:text-foreground">
            {name}
          </Link>
        ))}
        <a
          className="inline-flex items-center gap-1 py-3 hover:text-foreground md:ml-auto"
          href="https://note.huntx.cn"
          target="_blank"
          rel="noopener noreferrer"
        >
          网站历史版本 <ArrowUpRight aria-hidden className="size-4" />
        </a>
      </nav>
    </div>
  );
}

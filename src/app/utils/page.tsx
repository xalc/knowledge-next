import Link from "next/link";
import {
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  ChevronRight,
  Cuboid,
  LockKeyhole,
  MessagesSquare,
  Palette,
  SquarePen,
  Terminal,
} from "lucide-react";

const groups = [
  {
    title: "常用工具",
    items: [
      {
        title: "节假日日历",
        description: "查询放假、调休和高速免费日期",
        icon: CalendarDays,
        href: "/utils/calendar",
      },
      {
        title: "阅读统计",
        description: "查看阅读时长、年度热力图和读书进度",
        icon: BarChart3,
        href: "/reading/stats",
      },
      {
        title: "AI 助手",
        description: "聊聊阅读计划、分析徽章或更新博客",
        icon: MessagesSquare,
        href: "/utils/skills",
      },
      {
        title: "3D 时间轴",
        description: "沿时间轴浏览个人经历",
        icon: Cuboid,
        href: "/utils/timeline",
      },
    ],
  },
  {
    title: "创作与管理",
    items: [
      {
        title: "写博客",
        description: "打开编辑器，开始写一篇新文章",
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
    ],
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
      <div className="mt-10 grid gap-10 md:grid-cols-2 md:gap-14 lg:gap-24">
        {groups.map(group => (
          <section key={group.title}>
            <h2 className="mb-4 text-xl font-semibold">{group.title}</h2>
            <ul className="divide-y border-y">
              {group.items.map(item => (
                <li key={item.href}>
                  <Link href={item.href} className="group flex items-center gap-4 py-5 sm:gap-5">
                    <item.icon
                      aria-hidden
                      className="size-6 shrink-0 text-brand"
                      strokeWidth={1.65}
                    />
                    <span className="flex-1">
                      <span className="block text-[17px] font-semibold transition-colors group-hover:text-brand">
                        {item.title}
                      </span>
                      <span className="mt-1 block text-sm leading-relaxed text-muted-foreground">
                        {item.description}
                      </span>
                    </span>
                    <ChevronRight
                      aria-hidden
                      className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-foreground"
                    />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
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

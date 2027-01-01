export type SiteLink = {
  href: string;
  label: string;
};

// 全站主导航：页头桌面导航与移动菜单共用，避免多处各写一份。
export const primaryNav: SiteLink[] = [
  { href: "/", label: "首页" },
  { href: "/blogs", label: "博客" },
  { href: "/docs", label: "笔记" },
  { href: "/reading", label: "读书" },
  { href: "/utils", label: "工具箱" },
  { href: "/about", label: "关于" },
];

export type PublicTool = {
  title: string;
  description: string;
  href: string;
  art: "calendar" | "reading" | "timeline";
};

// 公开工具箱：只放访客可直接使用的工具。站长自用入口见 adminNav。
export const publicTools: PublicTool[] = [
  {
    title: "节假日日历",
    description: "查询放假、调休和高速免费日期",
    href: "/utils/calendar",
    art: "calendar",
  },
  {
    title: "阅读统计",
    description: "查看阅读时长和年度热力图",
    href: "/reading/stats",
    art: "reading",
  },
  {
    title: "3D 时间轴",
    description: "回顾网站从构思到上线的过程",
    href: "/utils/timeline",
    art: "timeline",
  },
];

// 站长后台入口：只出现在登录后的头像菜单与后台页面中，不放公开工具箱。
export const adminNav: SiteLink[] = [
  { href: "/dashboard", label: "管理后台" },
  { href: "/dashboard/posts", label: "文章管理" },
  { href: "/dashboard/nav", label: "导航总览" },
];

export type DirectoryLink = {
  label: string;
  href: string;
  external?: boolean;
};

export type ScatteredGroup = {
  area: string;
  file: string;
  links: DirectoryLink[];
};

export type AutoGroup = {
  area: string;
  source: string;
  links: DirectoryLink[];
};

// 尚未收进 site-nav 的入口：改这些地方时要改对应组件。
export const scatteredEntries: ScatteredGroup[] = [
  {
    area: "页脚",
    file: "src/components/uiLayout.tsx",
    links: [
      { label: "技能认证", href: "/badges" },
      { label: "关于我", href: "/about" },
      { label: "邮箱", href: "mailto:huntxalc@gmail.com", external: true },
      { label: "备案", href: "https://beian.miit.gov.cn/", external: true },
    ],
  },
  {
    area: "首页 hero",
    file: "src/components/about/hero-section.tsx",
    links: [
      { label: "阅读博客", href: "/blogs" },
      { label: "GitHub", href: "https://github.com/xalc", external: true },
      { label: "邮箱", href: "mailto:huntxalc@gmail.com", external: true },
    ],
  },
  {
    area: "首页知识笔记",
    file: "src/components/about/content-card.tsx",
    links: [
      { label: "软件技术", href: "/docs/软件技术" },
      { label: "写作", href: "/docs/写作" },
      { label: "PMP", href: "/docs/PMP" },
      { label: "全部笔记", href: "/docs" },
    ],
  },
  {
    area: "页头工具",
    file: "src/components/header/theme-selector.tsx、search-dialog.tsx",
    links: [
      { label: "主题预览", href: "/utils/theme" },
      { label: "搜索", href: "/blogs" },
    ],
  },
  {
    area: "阅读",
    file: "src/app/reading/page.tsx、src/app/reading/stats/page.tsx",
    links: [
      { label: "阅读统计", href: "/reading/stats" },
      { label: "我的书架", href: "/reading" },
    ],
  },
  {
    area: "工具箱外链",
    file: "src/app/utils/page.tsx",
    links: [{ label: "网站历史版本", href: "https://note.huntx.cn", external: true }],
  },
  {
    area: "工具子页返回",
    file: "src/app/utils/tool-header.tsx",
    links: [
      { label: "工具箱", href: "/utils" },
      { label: "管理后台", href: "/dashboard" },
    ],
  },
  {
    area: "后台页头",
    file: "src/app/dashboard/page.tsx",
    links: [
      { label: "管理博客文章", href: "/dashboard/posts" },
      { label: "阅读工具调试", href: "/utils/skills-reading" },
    ],
  },
  {
    area: "文章管理",
    file: "src/components/dashboard/posts.tsx",
    links: [
      { label: "返回后台", href: "/dashboard" },
      { label: "旧草稿导出", href: "/blogs/new" },
      { label: "文章列表（预览入口）", href: "/blogs" },
    ],
  },
];

export const autoEntries: AutoGroup[] = [
  {
    area: "笔记目录树、面包屑",
    source: "src/lib/docs 扫描 src/notes/** 自动生成",
    links: [{ label: "笔记首页", href: "/docs" }],
  },
  {
    area: "文章列表、首页最新文章、上下篇、标签筛选",
    source: "数据库中的文章数据",
    links: [
      { label: "文章列表", href: "/blogs" },
      { label: "首页", href: "/" },
    ],
  },
  {
    area: "sitemap",
    source: "src/app/blogs/sitemap.ts、src/app/docs/sitemap.ts",
    links: [{ label: "sitemap.xml", href: "/sitemap.xml", external: true }],
  },
];

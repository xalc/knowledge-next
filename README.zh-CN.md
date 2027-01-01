# knowledge-next

一个基于 Next.js（App Router）的个人知识站点：包含博客、文档/笔记，以及微信读书（WeRead）书架与阅读统计。

[English](./README.md)

## 功能

- 通过 MCP 或 CLI 提交 Markdown 草稿，兼容旧 Tiptap 文章，在 `/dashboard/posts` 编辑、预览、恢复和审核发布
- 文档/笔记：Markdown/MDX 渲染
- 微信读书：书架与阅读统计（年度热力图 + KPI 卡片）
- Dashboard 页面（需登录）：文章管理与导航总览
- PWA 支持（`next-pwa`）

## 技术栈

- Next.js（App Router）+ React
- Tailwind CSS + shadcn/ui
- Prisma + MongoDB

## 快速开始

### 依赖

- Node.js 22+
- pnpm
- MongoDB（发布需要支持事务的副本集）

### 环境变量

在项目根目录创建 `.env`，至少包含：

- `DATABASE_URL`：Prisma 使用的 MongoDB 连接串
- `SESSION_SECRET`：用于签发会话 cookie
- `PRODUCT_DOMAIN`：用于生成 sitemap 的站点域名（例如 `https://example.com`）

可选：

- `AI_POST_TOKEN`：AI Post 草稿接口与本地 MCP server 使用的 Bearer 令牌
- `AI_POST_USER_EMAIL`：AI Post 发布文章归属的现有用户邮箱

AI Post 用法与 MCP 配置见 [docs/ai-post.md](./docs/ai-post.md)。

独立 Blog Publisher 包位于 [`packages/blog-publisher`](./packages/blog-publisher/README.md)，提供 `blog` CLI 与 `blog-publisher-mcp` stdio server；已有 MCP 配置仍可使用 `scripts/mcp-ai-post.mjs`。博客写作 Skill 统一维护在 [AI Portfolio](https://github.com/xalc/hunter-ai-portfolio/tree/main/skills/blog-publisher)，支持 Codex 与 WorkBuddy 安装使用。

### 安装与运行

```bash
pnpm install
pnpm dev
```

然后访问 `http://localhost:3000`。

## 常用命令

```bash
pnpm dev
pnpm build
pnpm start
pnpm lint
pnpm format
```

## 关于微信读书

微信读书数据由 WeRead skills 在站外完成同步。站点只通过 `/api/reading/insights` 读取 MongoDB 中已写入的 `WRBookShelt`、`WRReadingSummary`、`WRMeta`，并通过 `/api/skills/reading` 以工具形式暴露。站内不再提供同步触发、Dashboard 同步页面，也不依赖 `WEREAD_API_KEY`。

## License

ISC（见 `package.json`）。

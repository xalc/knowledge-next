# knowledge-next

一个基于 Next.js（App Router）的个人知识站点：包含博客、文档/笔记，以及微信读书（WeRead）书架与阅读统计。

[English](./README.md)

## 功能

- 通过 MCP 或 CLI 提交 Markdown 草稿，兼容旧 Tiptap 文章，在 `/dashboard/posts` 编辑、预览、恢复和审核发布
- 文档/笔记：Markdown/MDX 渲染
- 微信读书：书架同步与阅读统计（年度热力图 + KPI 卡片）
- Dashboard 工具页（需登录）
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

- `DASHSCOPE_API_KEY`：`/api/greeting`（Qwen）接口需要
- `WEREAD_API_KEY`：WeRead skill gateway 同步脚本需要
- `WEREAD_DASHBOARD_SYNC_ENABLED`：Dashboard 触发微信读书写库的开关，默认关闭，仅 `true`、`1`、`yes` 或 `on` 时启用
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

## 关于微信读书同步

本项目定位为个人使用，微信读书写库通过 WeRead skill gateway 完成，需要配置 `WEREAD_API_KEY`。请不要把 token 提交到仓库里。

Dashboard 触发的微信读书写库默认关闭，避免 Vercel Hobby 的 Serverless Function 超时；仅在部署环境能安全完成同步时设置 `WEREAD_DASHBOARD_SYNC_ENABLED=true`。

## License

ISC（见 `package.json`）。

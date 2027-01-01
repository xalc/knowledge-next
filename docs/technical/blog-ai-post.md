# Blog 3.0 发布与阅读架构

当前用法见 [Blog Publisher 指南](../ai-post.md)。本地 CLI 与 MCP 共用 [发布客户端](../../packages/blog-publisher/src/index.js)，支持查询、读取、新建和更新。写作与配图留在外部工具中。站点不需要模型密钥来发布文章。

## 内容兼容与更新

- [数据模型](../../prisma/schema.prisma)中，旧文章继续读取 PostContent.content，新文章按 format=markdown 读取 markdown。发布前直接检查 Markdown 语法。阅读页用 React Markdown 和 GFM 渲染，禁用原始 HTML。
- 状态为 `published` / `unpublished`；旧记录无 `status` 时按 `published` 处理，无需回填。AI 只能写 PostDraft，作者审核发布前正文、元数据、旧地址及公开缓存均不变。下架与重新发布由 Dashboard 作者操作，状态更新同样依赖 `expectedUpdatedAt`。下架文在公开列表、详情、历史 slug 跳转和站点地图中均隐藏；`get` / `list` 接口返回 `status`。
- [API](../../src/lib/blogs/ai-post.ts) 按令牌绑定作者。旧文读取时才转换为 Markdown，转换警告跟随结果返回。只改元数据会保留正文。保存草稿时旧稿进入 `PostDraftRevision`，恢复历史只写草稿，作者确认发布时才把旧正式版本写入 `PostRevision`；Dashboard 作者可查看历次版本并恢复正文和元数据，canonical slug 与发布状态独立管理，不随恢复回滚。
- 发布使用支持事务的 MongoDB 副本集。更新时先在事务内用作者、文章 ID 和 expectedUpdatedAt 条件更新文章，匹配后再写正文。冲突返回 409。遇到冲突请先比较修改，再决定如何提交。PostSlug 在同一事务中登记历史地址，读取时通过文章 ID 跳转至当前 slug。
- 图片独立上传到公开 Blob。预检不会上传图片。批次首次上传时登记 `pending` 计数，所有 `put()` 完成后才能保存草稿或执行回收；取消时先标记 `cleaning`，仍有上传在途时延后清理，异常中断后由后续带批次的上传触发超过 24 小时的过期回收。频率限制按服务进程计数，多实例不共享计数。
- 配图 URL 支持本站 `/` 路径；封面兼容 Dashboard 允许的 HTTPS 主机，旧封面原样保留，`cover: ''` 表示明确清除。
- 作者可从 `/dashboard/posts` 编辑 Markdown 和元数据、管理上下架与版本历史，或导出 Markdown。导出文件带 expectedUpdatedAt，可用于 `blog update`。历史转换警告保存在 YAML 中，不自动授权有损更新。旧浏览器草稿从 `/blogs/new` 下载为 JSON，原值保留在本地。

## 隔离集成验证

`test/blog-integration.test.ts` 使用真实 Prisma 和本机 MongoDB 副本集。常规 `pnpm test` 在未设置测试连接串时跳过该套件。先准备独立的 `rs0` 副本集及全新数据库，测试只接受本机 `127.0.0.1` 下以 `knowledge_blog_test_` 开头的数据库名。

```sh
export BLOG_INTEGRATION_DATABASE_URL='mongodb://127.0.0.1:27028/knowledge_blog_test_run1?replicaSet=rs0&directConnection=true'
DATABASE_URL="$BLOG_INTEGRATION_DATABASE_URL" pnpm exec prisma db push --skip-generate
pnpm exec vitest run test/blog-integration.test.ts
```

实际 Blob 验证需通过测试进程环境变量提供 `BLOG_INTEGRATION_BLOB_TOKEN` 和对应的 `BLOG_INTEGRATION_BLOB_HOST`。仅使用随机生成的测试批次和图片路径，测试结束时验证这些对象均已删除。该套件覆盖正常提交、取消、并发上传、失败发布和过期批次回收。禁止将连接串、存储令牌或业务样本写入仓库。

Next.js 16 下，公开博客、首页近期文章、文章管理和 AI Post 读取路径的 Service Worker 使用 NetworkOnly，避免浏览器缓存继续返回下架文章或作者数据。

## 上线检查

1. 暂停旧客户端和旧版写入口，备份 MongoDB 并在隔离副本演练恢复。核对 Post、PostContent、PostSlug、PostRevision、PostDraft、PostDraftRevision、BlogUpload 及作者数据。JSON 导出含敏感内容，只用于辅助核对，不代替一致性备份。
2. 在支持事务的数据库审查并应用 Prisma schema，核对草稿 slug 唯一索引、作者和两个历史索引。生成 Prisma Client。无需回填旧状态。图片节点迁移脚本只生成待审核稿，跳过已有草稿。
3. 先切换所有服务端实例，再启用新版 CLI、MCP 和直接请求。核对旧请求返回 426，新客户端预检确认 draft-v1。用隔离账号走完新稿、改稿、冲突、确认发布、旧链接跳转和历史恢复。
4. 回滚时先关闭写入口并撤销旧令牌，保留新增集合和已提交图片。旧版本只能用于只读访问，避免恢复直发。核对正式版本和待审草稿后再开放写入。不要对已有内容执行破坏性 schema 回退。

---

## 历史提案（2026-12-30）

下面记录早期讨论。与上方实现有差异的地方以当前指南为准，包括工具参数、图片传输和可选的模型调用。

**一句话：在 Codex、Claude Code、OpenCode 里配置一个本地 stdio MCP server，让 AI 直接用工具发布或修改完整的图文文章。** 写作、配图、改写都在 harness 里完成；MCP server 负责读本地图片、整理参数，站点只负责校验、上传图片和写入 `Post` / `PostContent`。不做站内人机共写、不做联网研究、不引入私有草稿模型。

只有 DeepSeek API 也不影响这个方案：MCP 和发布接口本身不调用任何模型。DeepSeek 仅作为可选的「补全摘要/标签/slug」助手，由服务端在字段缺失时调用一次；联网检索和引用核验不在范围内。

## 为什么是本地 stdio MCP

- 目标宿主都支持 MCP，工具描述和参数 schema 直接进模型上下文，AI 不需要先学命令行参数或手写 curl。
- 文章配图通常是本地文件。stdio MCP 运行在 harness 所在机器，可以直接按路径读图并转 base64；远程 MCP 只能让模型把 base64 塞进工具参数，既费上下文也容易截断。
- 令牌放在 harness 的 MCP 配置 env 里，不经过模型上下文、不进请求 URL；站点无需暴露公开 MCP 端点或处理 MCP 传输协议。
- 站点侧仍保留一个带令牌的 `POST /api/ai-posts`：MCP 调它，CLI、CI 或以后远程 MCP 也调它，写入校验只有一处。

以后若需要「不开本地 repo 也能用」，再把同一组工具包一层 Streamable HTTP MCP，复用现有令牌和接口即可；首版不做。

## 使用方式

在 Codex 的 `config.toml`（或其它 harness 的 MCP 配置）中加入：

```toml
[mcp_servers.ai-post]
command = "node"
args = ["/abs/path/to/knowledge-next/scripts/mcp-ai-post.mjs"]
env = { AI_POST_URL = "https://example.com", AI_POST_TOKEN = "xxx" }
```

然后在会话里直接说「把这篇发到博客」，AI 调用工具完成。工具集保持最小：

| 工具           | 作用                                                                                                                                                                             |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `publish_post` | 新建文章。参数：`title`、`slug`、`description`、`tags[]`、`markdown`、`cover?`（本地路径或 URL）、`images?`（本地路径数组，也可直接从 markdown 里的相对路径自动收集）、`dryRun?` |
| `update_post`  | 修改已有文章（按 `slug`）。只传要改的字段；正文可整体替换 `markdown` 或追加 `append`；可改 `title` / `description` / `tags` / `cover`，`newSlug` 可改别名；`dryRun?`             |
| `get_post`     | 读取已有文章的元数据和正文，供 AI 在改写前了解现状                                                                                                                               |
| `list_posts`   | 按关键字或最近更新时间列出文章，帮助确认 slug 是否存在                                                                                                                           |

工具返回文本摘要和文章链接，例如 `已发布：https://example.com/blogs/ai-assisted-blog-publishing（3 张图片）`。

示例工作流：

1. AI 在仓库里写好 `post.md` 和 `assets/*.png`，在会话里说「发布这篇」。
2. AI 调 `publish_post`，markdown 中以相对路径引用的图片由 MCP 自动收集，无需 AI 逐个传 `images`。
3. 想改旧文时，AI 先 `get_post`，再 `update_post({ slug, description: "新的描述" })` 或传改写后的 `markdown` / `append`。

`dryRun` 只做校验和转换，返回将写入的节点数、图片数和最终元数据，不写库、不上传，适合让 AI 发布前自查。

## 站点接口

MCP 之下是一层普通 HTTP 接口，供 MCP、CLI 和调试使用。

`POST /api/ai-posts`，`Authorization: Bearer <AI_POST_TOKEN>`，`Content-Type: application/json`。

```jsonc
// 新建
{
  "mode": "create",
  "title": "我如何用 AI 整理个人博客",
  "slug": "ai-assisted-blog-publishing",
  "description": "把写作留在 harness 里，站点只保留发布入口。",
  "tags": ["AI", "写作", "Next.js"],
  "cover": { "ref": "./assets/cover.png", "data": "data:image/png;base64,..." },
  "content": "正文 Markdown...",
  "images": {
    "./assets/editor.png": "data:image/png;base64,..."
  }
}

// 修改
{
  "mode": "update",
  "slug": "ai-assisted-blog-publishing",
  "description": "新的描述",
  "append": "\n\n## 补充\n\n后来补充的一段。"
}
```

响应统一为 `{ "ok": true|false, "code": 200, "message": "...", "data": { "id", "slug", "url", "created", "updatedFields" } }`。

规则：

- `content` 接受 Markdown 字符串或 Tiptap JSON；MCP 和 CLI 只发 Markdown。正文中的 `![](./x.png)` 逐张替换为上传后的 Blob URL。
- 图片以 `ref -> data URL` 映射传入，服务端解码后经 `put()` 上传到 `tt_images/ai/<contentHash>.<ext>`，按内容哈希命名，重复发布不产生重复文件。只接受 `image/png|jpeg|webp|gif`，单张 ≤ 8MB，每篇 ≤ 20 张。远程 URL 原样写入，不抓取，避免 SSRF。封面走同一流程。
- `create` 时 slug 已存在返回 409 和已有文章链接，不覆盖。
- `update` 按 slug 找文章；`append` 时读取现有正文末尾追加，不清空。未传的字段一律不动。
- 校验必填项（标题、描述、至少一个标签、正文非空）、slug 格式和唯一性、允许的节点与 mark 白名单；不支持的 HTML 直接拒绝或剥离，不让未知节点进库。
- 写入成功后 `revalidateTag("posts")`，公开页面立即更新。
- 正文上限 100k 字符（与编辑器 `CharacterCount` 的 100000 限制一致），请求体上限 25MB。

CLI 作为没有 MCP 的 harness 或调试兜底：`pnpm post:ai ./post.md`（frontmatter 写元数据，`mode: create|update`，本地图片用相对路径），复用同一接口。

## 认证与归属

- 新增环境变量 `AI_POST_TOKEN`（32 字节随机串）和 `AI_POST_USER_EMAIL`（文章归属到哪个现有用户）。令牌只在请求头里出现，不进 URL、不进日志、不提交仓库；比较用恒定时间比较。
- 请求只认令牌，不读 session cookie，避免和浏览器登录态混用。
- 归属用户按邮箱查库；查不到或环境变量缺失时返回 503，不做匿名写入。
- 现有 [saveArticleAction](../../src/actions/article.ts#L13) 的修改和删除只查登录，未校验作者归属；[skills-agent 的 update_blog](../../src/app/api/skills-agent/route.ts#L148) 还能直接改线上标题、描述、标签和封面。实施时先补归属校验，并移除 `update_blog`，只保留「浏览器表单」和「AI Post 令牌」两条写路径。
- 图片仍是公开 Blob，拿到链接即可访问；和现有上传行为一致，不承诺私有。

## 需要改动的地方

| 模块                                   | 改动                                                                                                                                                        |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `scripts/mcp-ai-post.mjs`（新）        | stdio MCP server，使用 `@modelcontextprotocol/sdk`。`publish_post` / `update_post` / `get_post` / `list_posts`；读取本地图片并转 base64，调用站点接口       |
| `src/lib/blogs/ai-post.ts`（新）       | 令牌校验、请求体解析、slug/字段校验、Markdown → Tiptap JSON、图片解码上传、create/update 落库、`revalidateTag`                                              |
| `src/lib/blogs/article-write.ts`（新） | 从 `saveArticleAction` 抽出的共享写入函数：按 userId 校验归属、create/update、更新 `metadata`、处理 slug 冲突。表单 action 和 AI 入口共用，避免两套写入逻辑 |
| `src/actions/article.ts`               | 改为调用共享写入函数；`deleteArticleAction` 补作者校验                                                                                                      |
| `src/app/api/ai-posts/route.ts`（新）  | 路由层，只做鉴权、限流和调用，`maxDuration` 可按需配置                                                                                                      |
| `src/app/api/skills-agent/route.ts`    | 移除 `update_blog` 工具及其参数定义                                                                                                                         |
| `scripts/ai-post.mjs`（可选）          | 兜底 CLI，复用同一接口                                                                                                                                      |
| `package.json`                         | 增加 `post:ai` 脚本；依赖增加 `@modelcontextprotocol/sdk` 和一个 Markdown 解析器（`marked` 或 `markdown-it`）                                               |
| `README.zh-CN.md` / `README.md`        | 记录 `AI_POST_TOKEN`、`AI_POST_USER_EMAIL`、MCP 配置示例和工具列表                                                                                          |
| `docs/ai-post.md`（可选）              | 给 AI 的使用说明/提示词，也可以加一个 Codex skill                                                                                                           |

Markdown → Tiptap 映射沿用 [现有扩展](../../src/components/tiptap/extension.ts)：标题、段落、粗体/斜体/删除线、行内代码、链接、有序/无序列表、任务列表、引用、代码块（带语言）、分割线、硬换行、图片节点 `imageBlock`（`src` / `alt` / `width: "100%"` / `align: "center"`）。未映射的语法在 `dryRun` 时报告，不静默丢内容。

`get_post` 首版返回元数据 + 正文 Tiptap JSON（或按节点提取的纯文本），不额外做 Tiptap → Markdown 序列化；AI 改写时用 `append` 或整篇替换即可。

## DeepSeek 的位置

主流程不需要模型。可选的 `suggestMeta` 开关：当 `description` 或 `tags` 缺失时，服务端用 `@ai-sdk/deepseek` 调一次 DeepSeek，根据标题和正文生成候选，调用失败不影响发布（明确报错，不编造）。模型名用 `DEEPSEEK_MODEL` 配置；现有 [skills-agent 写死的 deepseek-chat 已在官方变更记录中标为将停用](https://api-docs.deepseek.com/updates/)，复用时先确认可用模型名。不在服务端做联网搜索。

## 实施顺序与验收

1. **抽共享写入 + 补权限**：表单发布行为不变，非作者无法修改/删除，移除 `update_blog`；现有测试修到通过并补归属用例。
2. **Markdown → Tiptap + 图片上传**：给定样例 Markdown 和 3 张本地图片，输出中图片节点全部指向 Blob URL；未知 HTML 被拒绝；`dryRun` 不产生写入。
3. **`/api/ai-posts`**：无令牌 401，错令牌 401，slug 冲突 409 且原文章不变；`update` 只改传入字段；`append` 保留旧正文；发布后 `/blogs/<slug>` 能看到新内容，首页、标签、站点地图同步出现。
4. **stdio MCP server + 配置文档**：在 Codex 里配置后，用自然语言完成「新建含 3 张本地图片的文章」和「只改旧文描述」两个任务；MCP server 不把令牌或图片 base64 打印到日志。
5. **（可选）DeepSeek 补全元数据、兜底 CLI、Codex skill**。

验收在另一个仓库的 Codex 里执行：写一篇含 3 张本地图片的 Markdown，通过 MCP 工具发布；再用 `update_post` 只改描述，确认正文和图片未变。不验证线上 Vercel 配置，除非部署时实际配置了令牌和域名。

## 本次不改

- 私有草稿模型 `BlogDraft`、本地草稿迁移、发布预览和版本快照。
- 编辑器内选区查证、改稿、访谈提纲等共写交互。
- Qwen/DashScope、联网检索、引用卡片。
- 远程 Streamable HTTP MCP 端点；需要多设备或不开本地 repo 时再加。

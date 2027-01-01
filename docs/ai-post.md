# AI Post：Blog 3.0 草稿工具使用指南

Blog Publisher 是面向 Knowledge Next AI Post 接口的独立 Node.js CLI 和 stdio MCP server。它读取本地 Markdown 与图片，调用站点接口进行预检，再按用户明确指令新建或更新待审核草稿；工具本身不调用模型。

## 快速开始

1. 在站点运行环境配置服务端变量，确保 `/api/ai-posts` 和 `/api/ai-upload` 可用。上线前先备份，并在测试环境验证 `PostDraft`、`PostDraftRevision` 和 `PostRevision` 索引；旧文章无需回填 `status`。
2. 在终端或 MCP 宿主的环境密钥设置中配置 `AI_POST_URL` 与 `AI_POST_TOKEN`。不要把令牌写入仓库、Markdown、Skill、命令参数或 MCP 配置文件。
3. 在文章目录准备 `post.md` 和 `assets/`，按下方 frontmatter 模板填写字段。
4. 先运行 `blog publish ./post.md --dry-run` 或 MCP `publish_post` 且 `dryRun: true`。预检会把正文发给本站校验，但不会上传图片或写入文章。
5. 只有在用户明确要求保存到后台后，才运行不带 `--dry-run` 的 `blog publish` 或调用 MCP `publish_post`。

MCP server 只负责读取本地 Markdown、上传图片和调用站点接口，不调用模型，也不需要配置模型 API key。

## 安装与跨仓库使用

开发期间可以从 Knowledge Next 本地 checkout 安装：

```sh
npm install --global /absolute/path/to/knowledge-next/packages/blog-publisher
```

包发布到 npm registry 后，其他机器或仓库可以直接安装：

```sh
npm install --global @knowledge-next/blog-publisher
```

从本仓库使用时，旧 MCP 配置仍可运行 `node scripts/mcp-ai-post.mjs`；独立包位于 `packages/blog-publisher/`，提供 `blog` 和 `blog-publisher-mcp` 命令。运行环境需要 Node.js 20 或更新版本。

## 环境变量

### 站点服务端

- `AI_POST_TOKEN`：AI Post 接口使用的 Bearer 令牌。
- `AI_POST_USER_EMAIL`：文章归属的现有用户邮箱。
- `BLOB_READ_WRITE_TOKEN`：沿用现有 Vercel Blob 配置，供图片上传使用。
- `BLOG_BLOB_HOST`：可选，本站 Blob 主机名，不包含协议。

文章与正文在一个 MongoDB 事务中写入，数据库需要支持事务的副本集。`AI_POST_TOKEN` 可以代表指定作者保存私有草稿，也可以上传图片，只能交给可信宿主使用。

### 本地 CLI / MCP 进程

- `AI_POST_URL`：站点根地址，例如 `https://example.com` 或本机开发地址 `http://localhost:3000`。线上只接受 HTTPS，HTTP 仅允许 localhost。
- `AI_POST_TOKEN`：与站点服务端配置相同的 Bearer 令牌。

程序在启动时读取变量，不会打印令牌。不要在 YAML、截图、终端参数或提交记录中放入令牌。

## CLI 命令

```sh
blog list --q "关键词" --tag notes --page 1 --limit 20
blog get article-slug
blog publish ./posts/new-post.md --dry-run
blog publish ./posts/new-post.md
blog update ./posts/revised.md --dry-run
blog update ./posts/revised.md --expected-updated-at "2026-12-30T10:20:30.000Z"
blog update ./posts/revised.md --expected-updated-at "2026-12-30T10:20:30.000Z" --allow-lossy
```

`list` 返回 `{ posts, total, page, limit }`，每条摘要含 `status`。`get` 返回 Markdown 正文、`updatedAt`、`status`、provenance 和转换 warnings。更新时必须使用从 `blog get` 或调用方提供的原始 ISO `updatedAt`；可写在 YAML 的 `expectedUpdatedAt` 字段或传入 `--expected-updated-at`。工具不会自动读取新版本时间或在冲突后重试。

`--allow-lossy` 只用于旧正文转换返回 warnings 的更新。先展示并阅读警告，取得用户明确接受转换损失的确认后，再由用户或操作者手动加上此参数重新发起更新。程序不会自动追加参数或重试。

## MCP 配置与工具

独立安装后，将 MCP stdio command 配置为 `blog-publisher-mcp`，并由宿主的环境密钥设置提供 `AI_POST_URL` 和 `AI_POST_TOKEN`。本仓库旧入口配置仍可用：

```toml
[mcp_servers.ai-post]
command = "node"
args = ["/absolute/path/to/knowledge-next/scripts/mcp-ai-post.mjs"]
env = { AI_POST_URL = "https://example.com" }
env_vars = ["AI_POST_TOKEN"]
```

不要将令牌字面值放入被提交的 MCP 配置。Claude Code、OpenCode 等 stdio MCP 宿主可用相同命令与环境变量方式设置。

Claude Code 可以添加本地 MCP server（令牌请继续放在宿主环境密钥中）：

```sh
claude mcp add ai-post \
  --env AI_POST_URL=https://example.com \
  -- node /absolute/path/to/knowledge-next/scripts/mcp-ai-post.mjs
```

OpenCode 配置使用 `type: "local"`、`command: ["node", "/absolute/path/to/knowledge-next/scripts/mcp-ai-post.mjs"]`，并从环境读取相同变量。

| 工具           | 参数                                                        | 用途                                           |
| -------------- | ----------------------------------------------------------- | ---------------------------------------------- |
| `list_posts`   | `q`、`tag`、`page`、`limit`                                 | 列文章（含 `status`），可按关键词或标签筛选            |
| `get_post`     | `slug`                                                      | 读取正文、版本时间、`status`、provenance 和转换 warnings |
| `publish_post` | `file`、`dryRun`、`expectedUpdatedAt`、`allowLossy`         | 新建草稿；兼容 YAML `mode: update`             |
| `update_post`  | `file`、`slug`、`expectedUpdatedAt`、`allowLossy`、`dryRun` | 更新草稿                                       |

MCP `publish_post` 的 YAML `mode: update` 兼容旧用法。正文为空时只更新元数据；正文非空时会整体替换正文。

## Markdown 与 YAML 模板

文件必须以 `---` 分隔的 YAML frontmatter 开头。只解析该 YAML 块，不会将正文自动猜测为其他 frontmatter 格式。

```markdown
---
title: 一篇文章
slug: example-post
description: 一句话摘要
tags:
  - 写作
  - 工具
cover: ./assets/cover.png
mode: create
source: personal-notes
agent: codex
model: optional-model-name
---

在这里写完整 Markdown 正文。

![本地配图](./assets/example.png)

远程 HTTPS 图片保持原样：

![远程配图](https://example.com/remote.png)
```

新建文章必填 `title`、`slug`、`description` 和至少一个 `tags`。`cover`、`source`、`agent`、`model` 可选；后三者记录为文章 provenance。标签支持 YAML 数组或逗号分隔字符串，空白项与重复项会被移除。

封面可以是文章目录内的本地图片、本站 Blob 的 HTTPS `tt_images` 链接，或 Dashboard 允许的 HTTPS 主机；旧封面原样保留，省略 `cover` 不改动，`cover: ''` 明确清除封面。正文配图可用本地相对路径、远程 HTTPS URL 或本站 `/` 路径（如 `/images/demo.png`）；本地图片可用 `![说明](./assets/demo.png)`，路径含空格时用 `![说明](<./assets/my image.png>)`。代码块内的图片语法保持原文，不会上传。

`mode` 可为 `create`（默认）或 `update`。更新时可用 `newSlug` 修改别名。历史地址永久跳转至最新文章，旧 slug 保留且不能再分配。slug 只允许小写英文字母、数字和单个连字符，保留值 `new` 不可用。正文支持 GFM 表格、代码块和任务列表。本地配图请独占一段。原始 HTML 会被拒绝。

## 管理与导出文章

在 `/dashboard/posts` 按标题、摘要、网址或标签搜索，或按来源和北京时间的更新日期筛选。“全部”按文章 ID 去重，优先显示待审核草稿。有草稿的文章可以在详情中切换正式版与草稿。

- “导出全部 Markdown”下载当前作者的全部正式版本，包含已下架文章，排除草稿，不受筛选影响。ZIP 内的 `README.md` 链接到 `articles/` 下的文档，图片保留原链接。下架内容请妥善保管。
- 单篇下载以当前选择的版本为准。导出的文件使用 `mode: update`，保留原网址、版本时间和转换提示。旧网址含大写字母时按原样更新，新建或改名仍使用小写。已有草稿时，请先读取最新草稿再编辑。
- 旧版正文可以在编辑器里勾选“将旧版正文转为 Markdown 草稿”，核对预览再保存。只修改文章信息会保留原正文格式。保存草稿后仍需作者确认发布。

## 更新旧文、版本冲突与转换警告

```markdown
---
mode: update
slug: existing-post
expectedUpdatedAt: 2026-12-30T10:20:30.000Z
description: 修改后的摘要
tags:
  - 写作
---

填写非空 Markdown 时会整体替换旧正文；frontmatter 后留空时只更新元数据。
```

`expectedUpdatedAt` 可使用带引号或不带引号的 ISO 时间。更新必须带调用方读取到的时间戳；如果文章被并发修改，接口返回冲突，工具不会自动改用新时间重试。

旧 Tiptap / JSON 正文在详情接口转换为 Markdown 时可能返回 `warnings`。`get_post`、`blog get` 会保留并显示这些警告。若更新正文而旧正文转换有损，服务器会拒绝请求并返回 warnings。读完警告并明确接受后，再手动传 `allowLossy: true`（MCP `update_post` 或兼容 `publish_post`）或 CLI `--allow-lossy`。不确认就不要更新正文；工具不会自动重试。

草稿保留版本历史。保存前核对 slug、expectedUpdatedAt、正文与图片。

## 审核、下架与版本历史

- `publish` 和 `update` 保留原命令名。成功后把审核链接、`draftId` 和 `updatedAt` 交给作者，文章仍待审核。草稿正文仅限作者和受信任的令牌持有者读取，**上传图片仍然公开**。
- `list` 列出正式文章，包含下架文章。按现用或拟用 slug 执行 `get` 优先读取当前草稿。更新已有草稿可将返回的 `draftId` 写入 YAML，版本时间必须使用本次读取的值。
- 在 `/dashboard/posts` 选择待审核草稿或编辑正式文章。修改标题、摘要、封面、标签、网址或 Markdown 正文后保存草稿。检查实时预览，点击「预览发布」，再点「确认发布」。若版本已变化，先比较最新内容和保留的输入，合并保存后重新审核。
- 每篇文章只有一份当前草稿。保存新版会归档上一稿。恢复草稿历史或正式历史都只生成待审核稿，保留被替换的草稿。恢复正式版本沿用当前正式网址。放弃草稿不影响线上文章。未曾发布的新稿放弃后将从列表移除，请先导出需要留存的内容。
- 下架和重新发布只切换正式版本的可见性。下架后公开列表、详情、历史跳转和站点地图均隐藏。对下架文章确认发布草稿，会公开新版本。

旧式 `publish_post` 更新模板也可写成：

```markdown
---
mode: update
slug: existing-post
expectedUpdatedAt: "2026-12-30T10:20:30.000Z"
description: 修改后的摘要
newSlug: renamed-post
---

可选的新正文；留空则只改元数据。
```

## 图片限制、去重与预检

- 支持 `.png`、`.jpg`、`.jpeg`、`.webp`、`.gif`；单张最大 4 MB，每篇最多 20 个不同文件（包含封面）。
- 本地图片必须位于 Markdown 文件所在目录或子目录。正文图片独占一段；远程图片 URL 保持不变。
- 不同相对路径解析到同一文件时只上传一次。
- 每次实际写入前都会先请求 API dry-run 校验。显式 dry-run 不上传图片、不写文章。
- CLI 和 MCP 为每次保存草稿生成独立批次。批次首次上传时登记 `pending` 计数，所有图片的 `put()` 完成并扣减计数后才能保存草稿或执行回收；取消时先标记 `cleaning`，仍有上传在途时延后清理。
- 上传中断或文章写入失败时，客户端请求清理该批次的公开图片。草稿保存和批次移除在同一个数据库事务中完成，保存草稿后即使响应丢失也不会误删图片。
- 直接调用 HTTP 时，用同一个 UUID 设置每张图的 `X-Upload-Batch` 请求头和文章的 `uploadBatch` 字段。中止时带原请求头及令牌调用 `DELETE /api/ai-upload`。不带批次的独立上传不参与回收。
- 如果客户端崩溃或清理失败，后续带批次的上传会触发回收超过 24 小时未提交的批次图片。回收前图片仍可公开访问。

## 从对话准备文章与发布前审核

配套 [Blog Publisher Skill](https://github.com/xalc/hunter-ai-portfolio/tree/main/skills/blog-publisher) 覆盖从主题、读者问题、作者语气到 Markdown、封面、预检和草稿回读的完整流程。默认采用技术随笔的写法，依据用户提供的事实表达观察与思考；篇幅由主题决定。每篇新文章默认准备封面，正文按需要配图。Skill 的唯一维护与安装来源是 [AI Portfolio](https://github.com/xalc/hunter-ai-portfolio)，本项目继续维护 MCP/CLI、协议和服务端接口。已有文章或隐私素材须在授权范围内使用，上传前检查图片，因为 Blob 图片会公开。

新建前搜索相近正式文章，并按拟用 slug 检查现有草稿；列表接口不包含全部未发布草稿，后台可用时再核对草稿列表。更新只需修改封面或摘要时，使用正文留空的元数据更新。保存前预检，保存后通过详情接口核对草稿 ID、状态、正文与封面，确认后将审核链接交给作者。

## 直接调用 HTTP API

所有请求都需要 Bearer 令牌。用 `GET /api/ai-posts` 查询作者的文章摘要（含 `status`），用 `GET /api/ai-posts/:slug` 查询正文和 `status`。

每次写入包括预检都带 `protocol: "draft-v1"`。创建和更新分别使用 `mode: "draft-create"` 和 `mode: "draft-update"`，让旧服务拒绝请求。CLI 和 MCP 自动添加这些字段。先发送 `dryRun: true`，仅在 `data.protocol` 为 `draft-v1` 且 `data.dryRun` 为真时继续。成功保存返回 `data.status = "draft"`、`draftId`、`reviewUrl` 和 `updatedAt`。

创建草稿使用 `POST /api/ai-posts`，更新使用 `PATCH /api/ai-posts/:slug`。更新 JSON 必须带 `expectedUpdatedAt`；dry-run 传 `dryRun: true`。含旧正文转换 warnings 的更新还必须经用户确认后传 `allowLossy: true`。

```sh
curl -X POST "$AI_POST_URL/api/ai-posts" \
  -H "Authorization: Bearer $AI_POST_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"protocol":"draft-v1","mode":"draft-create","title":"Hello","slug":"hello","description":"示例摘要","tags":["写作"],"content":"正文 Markdown","source":"personal-notes"}'
```

若使用批次上传，请用同一 UUID 设置上传请求头 `X-Upload-Batch` 和保存草稿时的 `uploadBatch` 字段。漏传时保存将被拒绝，避免未提交的配图被过期回收。

图片上传使用 `POST /api/ai-upload`，请求体为图片原始字节，`Content-Type` 为 `image/png`、`image/jpeg`、`image/webp` 或 `image/gif`：

```sh
curl -X POST "$AI_POST_URL/api/ai-upload" \
  -H "Authorization: Bearer $AI_POST_TOKEN" \
  -H "Content-Type: image/png" \
  --data-binary @./assets/example.png
```

文章接口成功返回 `{ "ok": true, "data": ... }`。图片上传返回 `{ "ok": true, "url": "...", "pathname": "..." }`。

直接调用更新接口时，正文替换、改摘要、标签或别名都放在 PATCH 的 JSON body；至少提供一个更新字段和精确的 `expectedUpdatedAt`。`dryRun: true` 只校验。对转换 warning 有损的旧正文，先读警告并取得用户确认，再显式传 `allowLossy: true`；接口错误时不要自动重试。

错误采用 `{ "ok": false, "code": ..., "message": "..." }`，转换风险可能额外带 `{ "data": { "warnings": [...] } }`：

- `400`：缺少字段、frontmatter/Markdown 参数或正文校验失败。
- `401`：Bearer 令牌缺失或错误。
- `403`：更新目标不属于 `AI_POST_USER_EMAIL` 对应用户。
- `404`：更新目标不存在。
- `409`：slug 冲突、版本时间冲突，或旧正文转换有损且尚未确认。
- `413`：请求体或图片超过大小限制；`415`：图片类型不支持。
- `426`：缺少 draft-v1 协议，请升级客户端。
- `429`：请求频率限制；`500`：服务端写入或上传失败；`503`：站点缺少必要配置或归属用户。

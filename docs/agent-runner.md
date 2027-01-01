# 本地多 Agent 调度手册

使用 Node 24、Git、pnpm 和已配置的 opencode 或 codebuddy。调度器依赖内置 node:sqlite，不改变应用运行要求。使用 macOS 或 Linux。运行 `pnpm agents --help` 查看入口。脚本调用可使用 `node scripts/agents.mjs` 获取纯 JSON。

## 从计划到验收

以下示例仅供临时 Git 仓库演练。plan 只登记，dispatch 会调用已登录的服务并可能计费。每个任务的 files 是精确可写路径，context 是可读文件。check 是给执行者和审核者的验收说明，调度器不会将其作为 shell 命令执行。

```sh
pnpm agents plan - <<'JSON'
{
  "concurrency": 2,
  "timeoutSeconds": 1800,
  "retries": 1,
  "tasks": [
    {"id":"demo-a","goal":"创建导出 add(a,b) 的 ES 模块","files":["demo/add.mjs"],"check":"正负数相加正确","tool":"auto"},
    {"id":"demo-b","goal":"写一个最小示例说明两个数字相加","files":["demo/README.md"],"check":"示例参数和结果一致"},
    {"id":"demo-c","goal":"用 node:test 覆盖加法的负数场景","files":["demo/add.test.mjs"],"context":["demo/add.mjs"],"deps":["demo-a"],"check":"node --test demo/add.test.mjs 通过"}
  ]
}
JSON
pnpm agents dispatch
pnpm agents status
pnpm agents diff demo-a
```

在 status 中找到本次 attempts 的 dir。先核对 diff，再在该目录验证实现。例如用 Node 导入模块并断言 add(3,-2) 等于 1。用实际摘要和验证记录替换下面的参数。

```sh
pnpm agents review demo-a "$DIGEST" "已核对 diff，add(3,-2) 返回 1"
pnpm agents clean demo-a
pnpm agents dispatch demo-c
pnpm agents events demo-c
pnpm agents usage
```

任务显式指定 `"tool":"codebuddy"` 时，可以增加 `model` 选择模型，例如 `"model":"deepseek-v4.1-flash"`。模型 ID 必须由本机 CodeBuddy CLI 支持。带有 `model` 的任务重试时需显式指定 `codebuddy`，避免把模型参数误用于其他执行器。用 `status` 核对每次尝试的请求模型 `model` 和 CLI 返回的 `reportedModel`。如果 CLI 未提供模型名称，后者会省略。

review 只应用与原始摘要一致的差异，保留为未暂存改动。后续工作树从计划登记时的 HEAD 创建，再按依赖顺序应用已验收的补丁。不要在一个计划中途切换 HEAD。若主工作区的输入与基线不同，先检查是否漏列依赖或存在用户改动。保留原任务并用新 ID 重做受影响部分。任务 ID 在同一仓库中须唯一，依赖必须在同一次 plan 中声明。

## 重复任务优先交给 Luna

由 Codex 判断任务是否属于低风险、重复且有明确样例的工作。登记时可使用以下任务对象。

```json
{
  "id": "copy-01",
  "routine": true,
  "goal": "将两份说明中的旧按钮名称“保存草稿”统一为“存为草稿”，保留代码块",
  "files": ["docs/start.md", "docs/edit.md"],
  "check": "逐处核对名称，代码块无变化"
}
```

`auto` 加 `routine: true` 在首次派发时优先通过本机 codex exec 调用 `gpt-6-luna`，使用低推理强度、临时会话与只读沙箱。未安装 codex 时沿用普通调度。也可用 `"tool":"luna"` 固定执行器。普通任务不会自动分给 Luna。Luna 只返回编辑建议，同样经过路径校验、独立工作树和 Codex 验收。用量在 `pnpm agents usage` 单独统计，无法确认的费用保持未知。

## 调度与故障

- plan 校验依赖图和文件名单。dispatch 通过 SQLite 事务领取就绪任务。默认并发 2，可设 1 到 8。正在运行、待验收和状态不明的任务占用名额。auto 按 PATH 中可用的 CLI、最近五次记录和上次尝试选择，Codex 可根据任务特点指定 opencode 或 codebuddy。
- 每个独立进程只处理一次尝试。活跃会话由 Codex 调用 dispatch 补位。退出后没有后台队列消费者。resume 在下一次 Codex 继续工作时核对进程并显示队列，不会自行调用模型。操作系统或宿主强制清理进程时不能保证继续执行。
- running 表示执行中，review 表示等待人工或 Codex 验收，accepted 表示已应用。遇到不合格结果用 `review ID reject`。queued 可能是暂时性失败后的重排，默认最多自动重排一次。超时默认 1800 秒，限制单次模型调用。cancel 请求停止当前调用，随后检查 status。
- interrupted 保留现场，uncertain 表示原执行器可能仍在运行。先检查进程、工作树和主目录差异。确认原任务已停止且无重复应用风险后，用 `retry ID codebuddy` 或 `retry ID opencode` 重新排队，再 dispatch。重新尝试创建新工作树和模型请求，恢复粒度为任务，不保证恢复模型对话。
- quota 表示额度不足，先检查任务再改派。permission 表示授权受阻，不能改派绕过。blocked 可能是基线变化、无有效编辑或越界。核查后由 Codex 在授权内接手或调整计划。clean 仅清理本任务的工作树，无法确认安全时保留现场。
- usage 可选 ID。knownTotal 只合计有记录的项，unknown 是缺失次数。费用按 CLI 报告的美元数值记录，不根据项目汇总推算。状态、任务输入说明、验收补丁和事件保存在 `~/.local/state/knowledge-next/<仓库路径摘要>/queue.sqlite`，不上传日志，不保存完整 CLI 输出。模型服务及 CLI 自身可能保留历史。

多次尝试后，`clean` 会保留先前尝试中带有差异或无法确认安全的工作树，在 `retained` 中列出路径。即使最新结果已清理，也应检查这份列表。验收期间保持工作树的分支、HEAD 和暂存区不变，依赖补丁已由调度器暂存。

## 执行与验证边界

模型在单独请求目录收到目标、验收条件及显式列出的文件，返回精确替换或完整文本。CodeBuddy 禁用内置工具、额外 MCP 和本地会话持久化，OpenCode 使用独立服务和默认拒绝工具策略。执行器校验每个编辑，在 worktree 写入并检查差异，对 JavaScript 运行 node --check。工作树和工具策略不提供操作系统级隔离，使用可信本机 CLI 和配置。拒绝隐藏路径、`src/notes/`、常见备份和凭据路径、符号链接、二进制和超过 256 KiB 的文本，输入文件序列化合计上限 300000 字符。派发前仍需核对文件实际内容和任务说明。

测试依赖由 Codex 在独立工作树中按需准备。先审查依赖变更，在可信基线上执行 `pnpm install --frozen-lockfile --ignore-scripts`，需要类型时用 `pnpm exec prisma generate`，不复制 .env。不要用生产凭据运行测试。验证后只移除本次生成且已确认可丢弃的产物，clean 会拒绝包含忽略文件或意外改动的工作树。调度器自身的测试为 `pnpm test test/agent-runner`，使用临时仓库、模拟 CLI 和隔离的 HOME。

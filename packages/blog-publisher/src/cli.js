import {
  createApiClient,
  formatPublisherError,
  formatPublishResult,
  readConfig,
  publishFile,
} from "./index.js";

const USAGE = `用法：
  blog list [--q 关键词] [--tag 标签] [--page 1] [--limit 20]
  blog get <slug>
  blog publish <file.md> [--dry-run] [--expected-updated-at ISO] [--allow-lossy]
  blog update <file.md> [--slug slug] [--expected-updated-at ISO] [--allow-lossy] [--dry-run]

publish 和 update 只保存草稿，需在后台审核发布。更新已有草稿时请保留 YAML 中的 draftId。
更新时 expectedUpdatedAt 可写入 YAML frontmatter，或通过命令参数传入。遇到旧正文转换警告，须在用户确认后显式传 --allow-lossy。`;

function parseArgs(args) {
  const positionals = [];
  const options = {};
  for (let i = 0; i < args.length; i += 1) {
    const value = args[i];
    if (value === "--dry-run" || value === "--dryRun") {
      options.dryRun = true;
      continue;
    }
    if (value === "--allow-lossy") {
      options.allowLossy = true;
      continue;
    }
    if (!value.startsWith("--")) {
      positionals.push(value);
      continue;
    }
    const [name, inlineValue] = value.slice(2).split("=", 2);
    const optionValue = inlineValue ?? args[++i];
    if (!optionValue || optionValue.startsWith("--")) throw new Error(`选项 --${name} 缺少值`);
    const key =
      {
        "expected-updated-at": "expectedUpdatedAt",
        expectedUpdatedAt: "expectedUpdatedAt",
      }[name] ?? name;
    if (
      ![
        "q",
        "tag",
        "page",
        "limit",
        "slug",
        "expectedUpdatedAt",
        "source",
        "agent",
        "model",
      ].includes(key)
    ) {
      throw new Error(`未知选项：--${name}`);
    }
    options[key] = ["page", "limit"].includes(key) ? Number(optionValue) : optionValue;
  }
  return { positionals, options };
}

export async function runCli(args, dependencies = {}) {
  try {
    if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
      process.stdout.write(`${USAGE}\n`);
      return 0;
    }
    const [root, action, ...rest] = args[0] === "blog" ? args : ["blog", args[0], ...args.slice(1)];
    if (root !== "blog") throw new Error(USAGE);
    const config = dependencies.config ?? readConfig(dependencies.env);
    const client = dependencies.client ?? createApiClient(config, dependencies.fetchImpl);
    const { positionals, options } = parseArgs(rest);
    if (action === "list") {
      if (positionals.length) throw new Error(USAGE);
      const data = await client.listPosts(options);
      process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
      return 0;
    }
    if (action === "get") {
      if (positionals.length !== 1) throw new Error("用法：blog get <slug>");
      process.stdout.write(`${JSON.stringify(await client.getPost(positionals[0]), null, 2)}\n`);
      return 0;
    }
    if (action === "publish" || action === "update") {
      if (positionals.length !== 1) throw new Error(`用法：blog ${action} <file.md> [选项]`);
      const result = await publishFile(client, positionals[0], {
        ...options,
        update: action === "update",
      });
      process.stdout.write(`${formatPublishResult(config.baseUrl, result)}\n`);
      return 0;
    }
    throw new Error(USAGE);
  } catch (error) {
    process.stderr.write(`${formatPublisherError(error)}\n`);
    return 1;
  }
}

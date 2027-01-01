import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  createApiClient,
  formatPublisherError,
  formatPublishResult,
  readConfig,
  publishFile,
} from "./index.js";

function errorResult(error) {
  return {
    content: [
      {
        type: "text",
        text: `Blog 操作失败：${formatPublisherError(error)}`,
      },
    ],
    isError: true,
  };
}

function dataResult(data) {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

export function createMcpServer(config = readConfig(), fetchImpl) {
  const client = createApiClient(config, fetchImpl);
  const server = new McpServer({ name: "blog-publisher", version: "1.0.0" });

  server.registerTool(
    "list_posts",
    {
      title: "列出博客文章",
      description: "查询 AI Post 列表。支持关键词、标签和分页。",
      inputSchema: {
        q: z.string().optional(),
        tag: z.string().optional(),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      },
    },
    async args => {
      try {
        return dataResult(await client.listPosts(args));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "get_post",
    {
      title: "读取博客文章",
      description:
        "按 slug 优先读取待审核草稿，否则读取公开文章。更新时保留返回的 draftId 和版本时间。",
      inputSchema: { slug: z.string().min(1) },
    },
    async ({ slug }) => {
      try {
        return dataResult(await client.getPost(slug));
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  const publishDescription =
    "读取本地 Markdown 并保存草稿，由用户在后台审核发布。只有用户明确要求提交草稿时才调用；dryRun=true 仅运行服务端预检，不上传图片或写入。Frontmatter mode:update 兼容旧工作流，更新必须提供 expectedUpdatedAt。旧正文转换有 warnings 时，只有用户确认接受损失后才可手动传 allowLossy=true；不得自动重试。";

  server.registerTool(
    "publish_post",
    {
      title: "提交博客草稿",
      description: `${publishDescription} 本地图片必须在文章目录内并独占段落。`,
      inputSchema: {
        file: z.string().min(1).describe("本地 Markdown 文件路径"),
        dryRun: z.boolean().default(false),
        allowLossy: z
          .boolean()
          .default(false)
          .describe("只有用户确认接受旧正文转换损失后才传 true"),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("更新时的版本时间；可覆盖 frontmatter 同名字段"),
      },
    },
    async ({ file, dryRun, expectedUpdatedAt, allowLossy }) => {
      try {
        const result = await publishFile(client, file, { dryRun, expectedUpdatedAt, allowLossy });
        return { content: [{ type: "text", text: formatPublishResult(config.baseUrl, result) }] };
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  server.registerTool(
    "update_post",
    {
      title: "更新博客草稿",
      description:
        "按目标 slug 更新草稿元数据或完整替换 Markdown 正文，由用户在后台审核发布。请在 YAML 中保留已有草稿的 draftId。只有用户明确要求更新时才调用；必须提供读取文章时获得的 expectedUpdatedAt，不会自动改用最新版本时间。旧正文转换有 warnings 时，先展示警告并等待用户确认，再手动传 allowLossy=true；不得自动重试。可先 dryRun 预检。",
      inputSchema: {
        file: z.string().min(1),
        slug: z.string().min(1).optional(),
        expectedUpdatedAt: z
          .string()
          .optional()
          .describe("ISO 更新时间，可从 get_post 返回值复制；也可写在 YAML frontmatter"),
        allowLossy: z
          .boolean()
          .default(false)
          .describe("只有用户确认接受旧正文转换损失后才传 true"),
        dryRun: z.boolean().default(false),
      },
    },
    async ({ file, slug, expectedUpdatedAt, allowLossy, dryRun }) => {
      try {
        const result = await publishFile(client, file, {
          update: true,
          slug,
          expectedUpdatedAt,
          allowLossy,
          dryRun,
        });
        return { content: [{ type: "text", text: formatPublishResult(config.baseUrl, result) }] };
      } catch (error) {
        return errorResult(error);
      }
    },
  );

  return server;
}

export async function runMcpServer(config = readConfig()) {
  const server = createMcpServer(config);
  await server.connect(new StdioServerTransport());
}

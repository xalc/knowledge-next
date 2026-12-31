#!/usr/bin/env node
// Compatibility entry point for existing MCP configurations.
import { runMcpServer } from "../packages/blog-publisher/src/mcp-server.js";

try {
  await runMcpServer();
} catch (error) {
  process.stderr.write(
    `[mcp-ai-post] 启动失败：${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}

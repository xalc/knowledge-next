#!/usr/bin/env node
import { runMcpServer } from "../src/mcp-server.js";

try {
  await runMcpServer();
} catch (error) {
  process.stderr.write(
    `[blog-publisher-mcp] 启动失败：${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
}

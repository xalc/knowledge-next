# 微信读书数据读取指南

站内不再提供微信读书同步功能。数据同步由 WeRead skills 在站外完成，站点只读取已写入 MongoDB 的数据并提供只读接口。

---

## 1. 相关文件

- API

  - `src/app/api/reading/insights/route.ts`：阅读页/统计页数据读取入口
  - `src/app/api/skills/reading/route.ts`：reading skills 工具接口

- WeRead 逻辑

  - `src/lib/wereader/wr-db.ts`：从数据库读取书架和统计数据
  - `src/lib/wereader/reading-insights.ts`：overview/trend/books/plan 聚合逻辑

- 脚本

  - `scripts/backup-database.js`：导出全库原始备份到 `.db-backups/`

---

## 2. 环境变量

```bash
DATABASE_URL=<mongodb connection string>
```

站点读取微信读书数据不再需要 `WEREAD_API_KEY`，也没有 Dashboard 写库开关。

---

## 3. 数据读取

页面和 API 读取同一套数据库表：

- `/reading`
- `/reading/stats`
- `/api/reading/insights`
- `/api/skills/reading`

这些读取路径只读取已同步到 MongoDB 的 `WRBookShelt`、`WRReadingSummary` 和 `WRMeta`，不调用 WeRead gateway，也不写库。

---

## 4. 已移除的能力

- Dashboard 同步页面与 `GET /api/dashboard`
- 服务端写库逻辑（`src/lib/wereader/wr-writer.ts`、`src/lib/wereader/weread-gateway.ts`）
- 命令行同步脚本 `pnpm sync:weread:gateway`
- 环境变量 `WEREAD_DASHBOARD_SYNC_ENABLED`、`WEREAD_API_KEY`
- 阅读工具调试页 `/utils/skills-reading`

---

## 5. 安全约束

1. 不要提交 `.env` 或 `.db-backups/`。
2. `.db-backups/` 是原始数据库备份，可能包含敏感数据，必须保持 untracked。

# ESMORANG 知识宝库真实阅读量统计 Worker（Cloudflare Workers + SQLite Durable Object）

为 `https://esmorang.dev/kb/` 提供零成本、强一致、防刷防机器人灌水的阅读量统计与热门榜 API（绑定域名 `https://kb-api.esmorang.dev`）。

## 防刷与真实性机制

1. **白名单校验**：仅接收 `src/valid-slugs.js`（由 `kb-studio/build_kb.py` 自动同步）登记的已发布教程 slug。
2. **仅 POST 计次 + 严控来源**：必须 `POST /api/views/:slug`，校验 `Origin` 白名单、`Referer`（兼容全站 `strict-origin-when-cross-origin` 跨源发送的纯源站 `https://esmorang.dev/` 或精确文章路径，拒绝外站与错页路径）、`X-KB-View: 1` 自定义头与 `dwellMs`（2500ms～24h，客户端真实可见停留 >= 3 秒）。
3. **机器人与预加载过滤**：服务端拦截常见爬虫/无头浏览器/脚本 UA、`Sec-Purpose: prefetch`、非 `cors` 模式与 `Sec-Fetch-Site: cross-site` 请求。
4. **持久化去重**：SQLite Durable Object 事务内对 `(slug, SHA-256(IP/64 + UA族群))` 执行 6 小时去重窗口，且同 IP/64 对单篇文章 6 小时最多计 2 次，防止刷新或换 UA 刷单篇。
5. **IP 级限流**：单 IP（IPv6 归并 `/64`）10 分钟内最多 30 次 POST、1 小时内最多计入 15 次有效阅读，防止换 UA 刷全站。

## 历史阅读量幂等补记（仅管理员）

- 端点：`POST /api/admin/backfill`（默认 fail-closed，未配置 `ADMIN_BACKFILL_TOKEN` 时返回 `403`，不放行 CORS）。
- 幂等性：DO SQLite 表 `view_backfills(batch_id PRIMARY KEY)` 记录已执行批次；同 `batchId` 重复调用直接返回 `alreadyApplied: true` 且绝不二次叠加，且首次执行仅在现有计数基础上累加（`views = views + delta`），不覆盖线上新计数。
- 脚本：`node worker/kb-views/scripts/backfill-views.mjs --dry-run`（预演）或 `--apply`（需环境变量 `KB_ADMIN_BACKFILL_TOKEN`）；补记完毕后建议 `wrangler secret delete ADMIN_BACKFILL_TOKEN` 关闭写入口。

## 部署命令

```bash
cd worker/kb-views
npx wrangler deploy
```

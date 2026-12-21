# ESMORANG 知识宝库真实阅读量统计 Worker（Cloudflare Workers + SQLite Durable Object）

为 `https://esmorang.dev/kb/` 提供零成本、强一致、防刷防机器人灌水的阅读量统计与热门榜 API（绑定域名 `https://kb-api.esmorang.dev`）。

## 防刷与真实性机制

1. **白名单校验**：仅接收 `src/valid-slugs.js`（由 `kb-studio/build_kb.py` 自动同步）登记的已发布教程 slug。
2. **仅 POST 计次 + 严控来源**：必须 `POST /api/views/:slug`，校验 `Origin` 白名单、`Referer` 路径、`X-KB-View: 1` 自定义头与 `dwellMs >= 2500`（客户端真实可见停留 >= 3 秒）。
3. **机器人与预加载过滤**：服务端拦截常见爬虫/无头浏览器/脚本 UA、`Sec-Purpose: prefetch` 与非 `cors` 模式请求。
4. **持久化去重**：SQLite Durable Object 对 `(slug, SHA-256(IP/64 + UA族群 + 语言))` 执行 6 小时去重窗口，同一读者刷新不重复加数。
5. **IP 级限流**：单 IP（IPv6 归并 `/64`）10 分钟内最多 30 次 POST、1 小时内最多计入 15 次有效阅读，防止换 UA 刷全站。

## 部署命令

```bash
cd worker/kb-views
npx wrangler deploy
```

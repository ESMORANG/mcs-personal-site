# `admin.esmorang.dev` 个人站务总览后台

单 Cloudflare Worker 托管纸感+钴蓝+古铜金 Bento 仪表盘、聚合 BFF 接口与 `AdminLedgerDO`（SQLite Durable Object，用于 LinLin 手工/CSV 账本）。

## 安全边界
- `workers_dev = false`、`preview_urls = false`，仅通过自定义域 `admin.esmorang.dev` 提供服务。
- 全部页面（`/`、`/app.css`、`/app.js`）与 `/api/*` 默认 **fail-closed** 鉴权拦截（未授权一律返回 `401` + `Cache-Control: no-store` + `X-Robots-Tag: noindex, nofollow`）。
- 主鉴权为 **Cloudflare Zero Trust Access**（边缘拦截 + Worker 内 RS256 JWKS 验签 + `iss`/`aud`/`exp`/`email` 校验）。
- 全部密钥仅通过 `wrangler secret put` 写入，严禁入库：
  - `CF_ACCESS_TEAM_DOMAIN`（如 `esmorang.cloudflareaccess.com`）
  - `CF_ACCESS_AUD`（Zero Trust Access Application Audience Tag）
  - `CF_ACCESS_ALLOWED_EMAILS`（管理员邮箱白名单）
  - `CF_ACCOUNT_ID`（Cloudflare Account ID）
  - `CF_ANALYTICS_SITE_TAG`（Web Analytics siteTag）
  - `CF_ANALYTICS_TOKEN`（最小权限 `Account -> Account Analytics -> Read` API Token）
  - `HUB_READONLY_TOKEN`（与 `hub.esmorang.dev` 同步的只读令牌，仅能 GET 概览）
  - `ADMIN_VERIFY_TOKEN`（可选，供 CLI 验活；Access 启用后可随时 `wrangler secret delete ADMIN_VERIFY_TOKEN` 移除）

## 部署命令

```bash
cd worker/admin
/Users/esmorang/Documents/Codex/esmorang-agent-hub/hub/node_modules/.bin/wrangler deploy
```

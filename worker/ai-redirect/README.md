# `ai.esmorang.dev` 入口跳转 Worker

将独立子域名 `https://ai.esmorang.dev` 无损 `302` 跳转至目标站点 `https://linlinai.com/r/E08B8B`，完整保留原站的前端路由、Turnstile 人机校验与下单支付逻辑。

## 部署与更新目标地址

修改 `wrangler.toml` 中的 `TARGET_URL` 后执行：

```bash
cd worker/ai-redirect
npx wrangler deploy
```

因为采用 `302` + `Cache-Control: no-store`，目标地址更新后即刻生效，不会被浏览器永久缓存。

## 后续若上游支持自定义域名直连

如对方后续支持直接绑定 `ai.esmorang.dev`（提供 CNAME / A 记录并放行该域名的 Turnstile 与 HTTPS），只需在 Cloudflare Workers 中移除该自定义域绑定，再按对方要求配置 Cloudflare DNS 即可。

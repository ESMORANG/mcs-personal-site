# `redeem.esmorang.dev` 三个月卡密自助核销 Worker（原 `esmorang-ai-redirect`）

本 Worker（脚本名保留 `esmorang-ai-redirect`）已改绑自定义域名 `https://redeem.esmorang.dev`；原 `ai.esmorang.dev` 已解除 Worker 绑定并通过 Cloudflare DNS（灰云 CNAME `shops.linlinai.com` + `_gptibo-verify.ai` TXT）直连 LinLin 个人店铺。

## 路由与能力

1. **Gemini Advanced 三个月卡密自助核销中心（纯净自品牌版）**
   - `GET/HEAD https://redeem.esmorang.dev/` 与 `https://redeem.esmorang.dev/sub3`（均直接返回 `200`，兼容旧 `/sub3` 路径；`/redeem` 及未匹配路径 `302` 跳回 `/`）：完整三个月代开前端（实时通道通过率与 88 格状态矩阵、动态公告、6 项兑换前核对清单、卡密有效性预检、单个/批量提交、32 位 2FA 密钥与 8 位备用码切换、每 8 秒进度轮询、按邮箱/卡密/单号查询、排队中自助取消并退回卡密额度、深浅色模式）。
   - `GET/HEAD https://redeem.esmorang.dev/sub3-guide`（`/guide` `302` 跳转至此）：自托管 4 步图文教程与常见报错排查页。
   - 页内「购买卡密 / 前往购买」入口统一指向 `SHOP_URL`（默认 `https://esmorang.dev/workshop/gemini-3m/`）。
   - 同源反代 API（解决上游无 CORS 问题，严格白名单校验，不落库密码与 2FA）：
     - `GET /api/orders?realtimeStats=1&channel=sub3`
     - `GET /api/orders?checkCard={cardCode}&channel=sub3`
     - `GET /api/geminipro?mode=config|stats` / `?q={keyword}` / `?orderIds={ids}`
     - `POST /api/geminipro`（`action`: `submit_sub3` | `cancel_sub3`）

## 部署与更新

```bash
cd worker/ai-redirect
npx wrangler deploy
```

## 回滚方式

如需将 `ai.esmorang.dev` 切回原跳转 Worker：在 Cloudflare DNS 删除 `ai` 的 CNAME（必要时保留或删除 `_gptibo-verify.ai` TXT），在 `wrangler.toml` 重新加入 `{ pattern = "ai.esmorang.dev", custom_domain = true }` 并运行 `npx wrangler deploy`。

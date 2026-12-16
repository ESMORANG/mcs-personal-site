# `ai.esmorang.dev` 发卡入口跳转 + 三个月卡密兑换 Worker

本 Worker 绑定自定义域名 `https://ai.esmorang.dev`，同时承担两项职责且互不冲突：

1. **发卡站入口跳转（保留根路径）**
   - `GET/HEAD https://ai.esmorang.dev/` 及其他未匹配路径继续无损 `302` 跳转至 `TARGET_URL`（默认 `https://linlinai.com/r/E08B8B`），附带 `Cache-Control: no-store` 与 query 透传。
2. **Gemini Advanced 三个月卡密兑换网（纯净自品牌版）**
   - `GET https://ai.esmorang.dev/sub3`（兼容 `/redeem` 与 `/?tab=sub3` 跳转至 `/sub3`）：完整三个月代开前端（实时通道通过率与 88 格状态矩阵、动态公告、6 项兑换前核对清单、卡密有效性预检、单个/批量提交、32 位 2FA 密钥与 8 位备用码切换、每 8 秒进度轮询、按邮箱/卡密/单号查询、排队中自助取消并退回卡密额度、深浅色模式）。
   - `GET https://ai.esmorang.dev/sub3-guide`：自托管 4 步图文教程与常见报错排查页。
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

如需回退为纯发卡站跳转，只需将 `worker/ai-redirect` 切回上一个稳定提交并重新运行 `npx wrangler deploy`。

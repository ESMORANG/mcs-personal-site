# 个人圣诞祝福树后端（Cloudflare Workers + Durable Objects）

该目录提供 `https://esmorang.dev/workshop/christmas-tree/` 配套的多人联机后端 API。

## 为什么推荐部署后端？

前端在不部署后端时会自动降级为「本地演示模式」供单机体验；部署此 Worker 后，可立即获得：

1. **真正跨设备多人联机**：好友在微信里扫码或点链接即可往你的圣诞树挂祝福，实时同步。
2. **服务端真封存（防 F12 偷看）**：解锁时间到达前，服务端接口直接剥离 `message` 正文字段，浏览器抓包也看不到未拆开的祝福。
3. **树主管理权校验**：创建树时生成 `TREE-XXXX-XXXX` 管理口令，后端仅存 SHA-256 哈希；支持回复、删除恶意留言、调整解锁时间与暂停收件。

## 部署步骤（约 2 分钟）

```bash
cd worker/blessing-tree
npx wrangler login
npx wrangler deploy
```

部署完成后，在 Cloudflare Dashboard → **Workers & Pages** → `esmorang-blessing-tree-api` → **Settings → Domains & Routes** 添加自定义域名：

- `tree-api.esmorang.dev`

绑定生效后，前端页面会自动探测 `https://tree-api.esmorang.dev/api/health` 并从「本地演示模式」无缝切换为「多人联机模式」。

# 个人圣诞祝福树后端（Cloudflare Workers + Durable Objects）

该目录提供 `https://esmorang.dev/workshop/christmas-tree/` 配套的多人联机与验证码交付后端 API。

## 核心能力

1. **验证码交付门禁（`InviteRegistryDO`）**：
   - 种树（创建专属圣诞树）需先通过验证码校验，支持**通用验证码**（可多次种树）与**一次性认证码**（一码一树，核销后再次输入自动找回该码种出的圣诞树链接）。
   - 好友扫码给已有圣诞树挂祝福**免注册、免验证码**。
   - 后端仅存储验证码的 SHA-256 哈希，绝不在公开仓库保存明文台账。
2. **服务端真封存（`TreeRoomDO`）**：解锁时间到达前服务端直接剥离 `message` 正文字段，防 F12 偷看；树主通过管理口令（同样只存哈希）可回复、删除挂件或调整设置。

## 部署与导入验证码步骤

### 1. 部署 Worker 并配置两个私密环境变量

```bash
cd worker/blessing-tree
npx wrangler login
npx wrangler secret put INVITE_HMAC_SECRET   # 任意 32+ 位随机字符串
npx wrangler secret put ADMIN_SECRET         # 管理员导入/查询台账密钥
npx wrangler deploy
```

在 Cloudflare Dashboard → **Workers & Pages** → `esmorang-blessing-tree-api` → **Settings → Domains & Routes** 绑定自定义域名：

- `tree-api.esmorang.dev`

### 2. 本机生成并向 Worker 导入哈希台账（明文仅留在本机）

```bash
# 生成私密台账（默认写入 ~/.config/esmorang/tree_invites_registry.json，禁止写入仓库）
node worker/blessing-tree/scripts/manage-invites.mjs generate --universal "<你的通用码>" --count 25

# 将 SHA-256 哈希一键导入已部署的 Worker
TREE_ADMIN_SECRET="<你的 ADMIN_SECRET>" \
  node worker/blessing-tree/scripts/manage-invites.mjs seed --api https://tree-api.esmorang.dev

# 查看剩余一次性认证码数量
TREE_ADMIN_SECRET="<你的 ADMIN_SECRET>" \
  node worker/blessing-tree/scripts/manage-invites.mjs stats --api https://tree-api.esmorang.dev
```

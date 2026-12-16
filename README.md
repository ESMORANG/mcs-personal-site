# MCS 个人网站与 3D 互动电子贺卡工坊

本仓库包含两部分：
1. `site/`：MCS 个人品牌网站（静态网页，零后端依赖，可直接部署到 GitHub Pages / Cloudflare Pages / Netlify）。
2. `card-studio/`：基于主知识库权威 Skill（`skills/interactive-greeting-card`，MIT 协议可商用）的 3D 互动贺卡自动化构建流水线。

## 日常最常用：30 秒生成一张新贺卡

### 方式 A：批量更新网站展厅样品
1. 把新封面图放进 `card-studio/artworks/`；
2. 在 `card-studio/cards.json` 追加一项卡片配置（标题、祝福语、烫金色系、特效等）；
3. 运行构建脚本：
   ```powershell
   python card-studio/build_cards.py
   ```
   脚本会自动校验配置、生成单卡 HTML 到 `site/cards/<slug>.html`、更新多卡展厅 `site/cards/showcase.html`，并同步 `site/cards/manifest.json`（网站首页会自动读取展示，无需手改 HTML）。

### 方式 B：客户下单，快速出一张独立交付链接
```powershell
python card-studio/build_cards.py --quick `
  --slug order-20261224-alice `
  --title "圣诞快乐 · Alice" `
  --image "card-studio/artworks/christmas-vintage-gold.jpg" `
  --message "亲爱的 Alice，\n愿这个冬天所有温暖都奔你而来。\n圣诞快乐！\n—— 你的名字" `
  --sender "MCS" `
  --finish paint --foil gold --snow --sparkle
```
生成的单个自包含 HTML 会保存在 `site/cards/orders/order-20261224-alice.html`，推送上线后把对应 URL 发给买家即可。

## 替换成你自己的收款 / 联系二维码

把你的真实二维码图片保存为以下路径，网站会自动替换占位框：
- 微信二维码：`site/assets/wechat-qr.png`
- 小红书二维码：`site/assets/xhs-qr.png`

## 本地预览

```powershell
python -m http.server 8080 --directory site
```
浏览器打开 `http://localhost:8080` 即可预览完整网站与 3D 互动贺卡。

## 线上托管、缓存策略与回滚方案（Cloudflare Pages + GitHub Pages 热备）

- **正式访问地址**：`https://esmorang.dev/`（`www.esmorang.dev` 通过 Cloudflare Redirect Rule `301` 跳转至主域）
- **主托管方式（Cloudflare Pages）**：通过 Cloudflare Pages 原生 Git 集成绑定本仓库 `main` 分支（构建命令留空，输出目录 `site`），推送 `main` 后自动全球边缘发布，分支/PR 自动生成预览域 `*.pages.dev`（已通过 `site/_headers` 加 `X-Robots-Tag: noindex` 防重复收录）。
- **分层缓存策略（`site/_headers`）**：
  - HTML 页面 / Pretty URLs：`max-age=0, must-revalidate`（发版即生效）；
  - 重型不可变/内容哈希资产（`vendor/*`、`assets/fonts/*`、`cards/assets/fonts/*`、`cards/assets/greeting-card.js`）：`max-age=31536000, immutable`（1 年）；
  - 图片与 SVG 图标（`cards/assets/artworks/*`、`assets/thumbs/*`、`kb/assets/*`、`logo.svg`、`favicon.svg`）：`max-age=2592000, stale-while-revalidate=604800`（30 天）；
  - 带 `?v=` 版本参数的核心 CSS/JS：`max-age=604800, stale-while-revalidate=2592000`（7 天）；未带 `?v=` 的轻量 JS：`max-age=3600, stale-while-revalidate=86400`（1 小时）；
  - 动态清单 JSON（`fonts.json`、`cards/manifest.json`、`kb/manifest.json`）：`max-age=300, stale-while-revalidate=86400`（5 分钟）。
- **迁移前后一键验收脚本**：
  - 预览域全量验收：`node scripts/verify-pages-migration.mjs --base https://<project>.pages.dev`
  - 线上切换后全量验收（含 `www` 301 与 `card`/`tree`/`tree-api`/`card-api` 子域不受影响）：`node scripts/verify-pages-migration.mjs --base https://esmorang.dev --production`
- **DNS 最小改动与独立子域边界（Cloudflare DNS，Name.com 无需改动）**：仅切换 `@`（`esmorang.dev`）与 `www`（`www.esmorang.dev`）两条记录；`card.esmorang.dev`（独立贺卡 GitHub Pages）、`card-api.esmorang.dev`、`cards.esmorang.dev`、`tree.esmorang.dev`、`tree-api.esmorang.dev`、`hub.esmorang.dev`、`ai.esmorang.dev`（LinLin 店铺独立域 CNAME，DNS only）、`redeem.esmorang.dev`（独立卡密核销 Worker）保持各自独立。
- **快速回滚路径（GitHub Pages 热备）**：`.github/workflows/deploy-pages.yml` 继续保持与 `main` 同步部署 `site/` 至 GitHub Pages 且保留自定义域配置；如需回滚，只需在 Cloudflare Pages 移除自定义域并将 Cloudflare DNS 恢复为 `@` 指向 4 条 GitHub Pages `A` 记录（`185.199.108.153`~`185.199.111.153`，DNS only）与 `www` `CNAME -> esmorang.github.io`（DNS only），数分钟内即可切回。

## 自动化测试、CI 门禁与维护规矩

- **本地运行测试**：`node --test tests/*.test.mjs`
- **提交前密钥防泄漏（本地 + CI 双保险）**：macOS 运行 `bash scripts/setup-git-hooks.sh`（需 `brew install gitleaks`）；Windows 运行 `pwsh scripts/setup-git-hooks.ps1 -AllRepos`。误报可通过行末 `gitleaks:allow`、`.gitleaks.toml` `[allowlist]`、`.gitleaksignore` 或单次 `SKIP_SECRET_SCAN=1` 处理（禁止 `--no-verify`）。
- **提交与部署门禁**：推送/PR 自动触发 `.github/workflows/ci.yml` 与 `deploy-pages.yml`（先跑全量测试、`Secret Scan (Gitleaks)` 密钥扫描与 `https://esmorang.dev` / `/shop/` 冒烟检查，红灯自动阻断 Pages 部署）。
- **硬规矩**：修 Bug 必附回归测试；大改动写/审分离机器或驱动，审查结论落盘主知识库 `03.项目档案/AI维护系统审查记录/`；严禁强推、`reset --hard` 与凭据入库。

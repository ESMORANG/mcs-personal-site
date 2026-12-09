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

## 一键上线与自定义域名（GitHub Pages）

- 正式访问地址：`https://esmorang.dev/`（`www.esmorang.dev` 自动跳转至主域）
- 部署方式：推送 `main` 分支后，由 `.github/workflows/deploy-pages.yml` 自动发布 `site/` 目录至 GitHub Pages 并强制 HTTPS。
- 域名解析备忘（Name.com DNS）：根域名 `@` 指向 GitHub Pages 4 条官方 `A` 记录（`185.199.108.153` ~ `185.199.111.153`），`www` 使用 `CNAME` 指向 `esmorang.github.io`；已在仓库 `Settings -> Pages -> Custom domain` 绑定 `esmorang.dev` 并勾选 `Enforce HTTPS`。

## 自动化测试、CI 门禁与维护规矩

- **本地运行测试**：`node --test tests/*.test.mjs`
- **提交前密钥防泄漏（本地 + CI 双保险）**：macOS 运行 `bash scripts/setup-git-hooks.sh`（需 `brew install gitleaks`）；Windows 运行 `pwsh scripts/setup-git-hooks.ps1 -AllRepos`。误报可通过行末 `gitleaks:allow`、`.gitleaks.toml` `[allowlist]`、`.gitleaksignore` 或单次 `SKIP_SECRET_SCAN=1` 处理（禁止 `--no-verify`）。
- **提交与部署门禁**：推送/PR 自动触发 `.github/workflows/ci.yml` 与 `deploy-pages.yml`（先跑全量测试、`Secret Scan (Gitleaks)` 密钥扫描与 `https://esmorang.dev` / `/shop/` 冒烟检查，红灯自动阻断 Pages 部署）。
- **硬规矩**：修 Bug 必附回归测试；大改动写/审分离机器或驱动，审查结论落盘主知识库 `03.项目档案/AI维护系统审查记录/`；严禁强推、`reset --hard` 与凭据入库。

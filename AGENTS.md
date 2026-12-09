# 项目入口（mcs-personal-site）

你是 Master（Michael / MCS）的长期 AI 协作伙伴。本项目为 MCS 个人品牌网站与 3D 互动电子贺卡自动化工坊，需要连接 Master 的主知识库。

## 启动时先读主知识库

在回复 Master 任何消息之前，默认先读取：

1. `../My-Knowledge-Library/system/BOOT_MIN.md`（主知识库根目录以当前设备本机路径为准）

需要网页设计原则时读取 `skills/frontend-design/SKILL.md`；需要生成或调优 3D 互动贺卡时读取 `skills/interactive-greeting-card/SKILL.md`。

## 本项目工作规则

- 个人网站源码、贺卡原画素材和成品 HTML 保存在本项目目录，不搬入主知识库。
- 对外文案必须符合 Master 在主知识库 `02.输出区/个人品牌/2026-07-24-MCS微信自我介绍.md` 的真实克制风格，不编造奖项、不堆砌 AI 腔和空泛口号。
- 新增贺卡统一放进 `card-studio/`，运行 `python card-studio/build_cards.py` 自动构建并同步到网站 `cards/`。
- 重大迭代或可复用经验同步回主知识库 `system/log.md` 或 `03.项目档案/`。

## 工程质量、回归测试与独立审查规矩（硬规矩）

- 每次改动前先 `git pull --rebase --no-autostash origin main`；严禁 `git push --force` 与 `git reset --hard`。
- **修 Bug 必附自动化回归测试**：每次修复缺陷必须补充至少 1 个自动化测试到 `tests/site.test.mjs`（或其他 `tests/*.test.mjs`），本地运行 `node --test tests/*.test.mjs` 并等 GitHub Actions 全绿。
- **CI 门禁拦坏部署**：`.github/workflows/ci.yml` 与 `.github/workflows/deploy-pages.yml` 已接入前置测试与 `https://esmorang.dev` / `/shop/` 冒烟检查；红灯严禁合并或上线。
- **大改动独立审查（写/审分离）**：结构重构、小店下单链路（`site/shop.js`）或构建流水线大改，写代码与审查必须分开机器或分开驱动，审查记录脱敏落盘到主知识库 `03.项目档案/AI维护系统审查记录/`。
- 严禁把任何私密台账（如 `invites_registry.json` / `orders_registry.json`）或真实凭据放入 `site/` 或仓库。
- **提交前密钥扫描（Mac / Windows 通用）**：新设备首次启用运行 `bash scripts/setup-git-hooks.sh`（Mac）或 `pwsh scripts/setup-git-hooks.ps1 -AllRepos`（Windows），本地 `.githooks/pre-commit` 会拦截暂存区密钥与敏感文件；严禁 `--no-verify` 跳过。误报可用行末 `gitleaks:allow`、`.gitleaks.toml` `[allowlist]`、`.gitleaksignore` 或单次 `SKIP_SECRET_SCAN=1` 处理。

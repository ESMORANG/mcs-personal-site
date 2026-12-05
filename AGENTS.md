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

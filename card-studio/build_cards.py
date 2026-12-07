#!/usr/bin/env python3
"""
MCS 3D 互动电子贺卡自动化构建流水线
=====================================
基于主知识库权威 Skill（skills/interactive-greeting-card，MIT 协议）构建：
1. 批量模式（默认）：读取 card-studio/cards.json
   - 为每张贺卡独立生成单文件 HTML -> site/cards/<slug>.html（客户独立交付链接形态）
   - 将所有 featured=true 的贺卡打包生成多卡切换展厅 -> site/cards/showcase.html（网站内嵌展台）
   - 自动更新 site/cards/manifest.json（网站前端自动读取展示，无需手改 HTML）
2. 快速接单模式（--quick）：
   python card-studio/build_cards.py --quick --slug order-101 --image path/to/pic.jpg --message "生日快乐！" --finish foil --foil gold --snow
   一键输出到 site/cards/orders/order-101.html
"""

from __future__ import annotations

import argparse
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
STUDIO_DIR = ROOT / "card-studio"
SITE_CARDS_DIR = ROOT / "site" / "cards"
DEFAULT_CATALOG = STUDIO_DIR / "cards.json"


def resolve_skill_script() -> Path:
    env_override = os.environ.get("IGC_MAKE_CARD_PY")
    candidates = [
        Path(env_override) if env_override else None,
        ROOT.parent / "My-Knowledge-Library" / "skills" / "interactive-greeting-card" / "scripts" / "make_card.py",
        Path.home() / ".codex" / "skills" / "interactive-greeting-card" / "scripts" / "make_card.py",
        Path.home() / ".gemini" / "config" / "skills" / "interactive-greeting-card" / "scripts" / "make_card.py",
    ]
    for path in candidates:
        if path and path.is_file():
            return path
    raise FileNotFoundError(
        "未找到 interactive-greeting-card/scripts/make_card.py；请检查主知识库 skills/ 或设置环境变量 IGC_MAKE_CARD_PY。"
    )


def run_make_card(make_card_py: Path, spec: dict, output_html: Path, base_dir: Path) -> None:
    output_html.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".json", prefix="card_spec_", dir=str(base_dir), delete=False, encoding="utf-8"
    ) as tmp:
        json.dump(spec, tmp, ensure_ascii=False, indent=2)
        tmp_path = Path(tmp.name)

    try:
        check_cmd = [sys.executable, str(make_card_py), str(tmp_path), "--check"]
        res_check = subprocess.run(check_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res_check.returncode != 0:
            raise RuntimeError(f"卡片校验失败 ({output_html.name}):\n{res_check.stdout}\n{res_check.stderr}")

        build_cmd = [sys.executable, str(make_card_py), str(tmp_path), "-o", str(output_html)]
        res_build = subprocess.run(build_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res_build.returncode != 0:
            raise RuntimeError(f"卡片编译失败 ({output_html.name}):\n{res_build.stdout}\n{res_build.stderr}")
        size_kb = output_html.stat().st_size / 1024
        print(f"[OK] {output_html.relative_to(ROOT)} ({size_kb:.1f} KB)")
        if res_build.stdout.strip():
            print("     " + res_build.stdout.strip().replace("\n", "\n     "))
    finally:
        if tmp_path.exists():
            tmp_path.unlink()


def build_from_catalog(catalog_path: Path) -> None:
    make_card_py = resolve_skill_script()
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    items = data.get("items", [])
    if not items:
        raise ValueError(f"{catalog_path} 中没有 items。")

    manifest_items = []
    showcase_cards = []

    for item in items:
        slug = item["slug"]
        card_cfg = dict(item["card"])
        page_cfg = dict(item.get("page", {}))
        single_spec = {
            "title": item.get("title", card_cfg.get("name", slug)),
            "description": item.get("summary", "ESMORANG 3D 互动电子贺卡"),
            "lang": "zh-CN",
            "page": {
                "hint": True,
                "hintText": page_cfg.get("hintText", "轻点卡片翻开内页 · 左右拖动翻看背面 · 移动光标感受烫金反光"),
                "turnOver": True,
                **{k: v for k, v in page_cfg.items() if k != "hintText"},
            },
            **card_cfg,
        }
        out_html = SITE_CARDS_DIR / f"{slug}.html"
        run_make_card(make_card_py, single_spec, out_html, catalog_path.parent)

        if item.get("featured", True):
            showcase_cards.append(card_cfg)

        manifest_items.append(
            {
                "slug": slug,
                "name": item.get("displayName", card_cfg.get("name", slug)),
                "occasion": item.get("occasion", ""),
                "finishLabel": item.get("finishLabel", ""),
                "summary": item.get("summary", ""),
                "tierHint": item.get("tierHint", ""),
                "standaloneUrl": f"cards/{slug}.html",
                "featured": bool(item.get("featured", True)),
            }
        )

    if showcase_cards:
        showcase_spec = {
            "title": data.get("showcaseTitle", "ESMORANG 3D 互动电子贺卡展厅"),
            "description": "滑动感受烫金反光，轻点翻开手写祝福，点击底部切换不同主题。",
            "lang": "zh-CN",
            "page": {
                "hint": True,
                "hintText": "晃动或移动光标看烫金反光 · 点卡片翻开内页 · 拖动翻背面",
                "turnOver": True,
                "autoplay": False,
            },
            "cards": showcase_cards,
        }
        run_make_card(make_card_py, showcase_spec, SITE_CARDS_DIR / "showcase.html", catalog_path.parent)

    manifest = {
        "showcaseUrl": "cards/showcase.html",
        "count": len(manifest_items),
        "items": manifest_items,
    }
    manifest_path = SITE_CARDS_DIR / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] {manifest_path.relative_to(ROOT)} ({len(manifest_items)} cards)")


def build_quick_order(args: argparse.Namespace) -> None:
    make_card_py = resolve_skill_script()
    img_path = Path(args.image).resolve()
    if not img_path.is_file():
        raise FileNotFoundError(f"找不到封面图片：{img_path}")

    effects = {}
    if args.snow:
        effects["snow"] = True
    if args.hearts:
        effects["hearts"] = True
    if args.fireflies:
        effects["fireflies"] = True
    if args.stars:
        effects["shootingStars"] = True
    if args.sparkle:
        effects["sparkle"] = True

    spec = {
        "title": args.title or f"专属 3D 贺卡 · {args.slug}",
        "lang": "zh-CN",
        "image": str(img_path),
        "alt": args.title or "定制 3D 互动贺卡封面",
        "name": args.title or args.slug,
        "finish": args.finish,
        "foil": {"colour": args.foil, "on": "details" if args.finish == "foil" else "none", "border": True},
        "paper": args.paper,
        "message": args.message.replace("\\n", "\n"),
        "signature": ["Made with care by", args.sender or "ESMORANG"],
        "page": {
            "hint": True,
            "hintText": "轻点翻开专属祝福 · 左右拖动看背面",
            "turnOver": True,
        },
    }
    if effects:
        spec["effects"] = effects

    out_html = Path(args.output) if args.output else (SITE_CARDS_DIR / "orders" / f"{args.slug}.html")
    run_make_card(make_card_py, spec, out_html, ROOT)


def main() -> None:
    parser = argparse.ArgumentParser(description="MCS 3D 互动电子贺卡自动化构建工具")
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG, help="批量构建清单 JSON 路径")
    parser.add_argument("--quick", action="store_true", help="快速单卡接单模式")
    parser.add_argument("--slug", default="custom-card", help="快速模式输出文件名标识")
    parser.add_argument("--title", default="", help="页面标题")
    parser.add_argument("--image", default="", help="封面图片路径")
    parser.add_argument("--message", default="", help="贺卡内页祝福语（支持 \\n 换行）")
    parser.add_argument("--sender", default="ESMORANG", help="背面烫金署名")
    parser.add_argument("--finish", choices=["foil", "paint", "print"], default="foil", help="表面工艺")
    parser.add_argument("--foil", choices=["gold", "silver", "rose", "copper", "pink", "holo"], default="gold", help="烫金色系")
    parser.add_argument("--paper", default="cream", help="纸张底色")
    parser.add_argument("--snow", action="store_true", help="开启飘雪特效")
    parser.add_argument("--hearts", action="store_true", help="开启飘心特效")
    parser.add_argument("--fireflies", action="store_true", help="开启萤火虫特效")
    parser.add_argument("--stars", action="store_true", help="开启流星特效")
    parser.add_argument("--sparkle", action="store_true", help="开启烫金星芒闪烁")
    parser.add_argument("--output", default="", help="自定义输出 HTML 路径")
    args = parser.parse_args()

    if args.quick:
        if not args.image or not args.message:
            parser.error("快速模式需要同时提供 --image 和 --message")
        build_quick_order(args)
    else:
        build_from_catalog(args.catalog)


if __name__ == "__main__":
    main()

#!/usr/bin/env python3
"""
ESMORANG 3D 互动电子贺卡自动化构建流水线
==========================================
基于主知识库权威 Skill（skills/interactive-greeting-card，MIT 协议）构建：
1. 批量模式（默认）：读取 card-studio/cards.json
   - 为每张贺卡独立生成单文件 HTML -> site/cards/<slug>.html
   - 将所有 featured=true 的贺卡打包生成多卡切换展厅 -> site/cards/showcase.html
   - 生成缩略图 -> site/assets/thumbs/<slug>.jpg
   - 生成 5 款 SIL OFL 1.1 字体的轻量示例与预览 WOFF2 -> site/assets/fonts/
   - 自动更新 site/cards/manifest.json 与 site/assets/fonts/fonts.json
2. 快速交付模式（--quick）：
   python3 card-studio/build_cards.py --quick --slug <short8> --image path/to/pic.jpg --font lxgw-wenkai --message "生日快乐！"
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import html as html_lib
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parent.parent
STUDIO_DIR = ROOT / "card-studio"
FONTS_DIR = STUDIO_DIR / "fonts"
SITE_DIR = ROOT / "site"
SITE_CARDS_DIR = SITE_DIR / "cards"
SITE_CARD_ASSETS_DIR = SITE_CARDS_DIR / "assets"
SITE_CARD_ARTWORKS_DIR = SITE_CARD_ASSETS_DIR / "artworks"
SITE_CARD_FONTS_DIR = SITE_CARD_ASSETS_DIR / "fonts"
SITE_THUMBS_DIR = SITE_DIR / "assets" / "thumbs"
SITE_FONTS_DIR = SITE_DIR / "assets" / "fonts"
DEFAULT_CATALOG = STUDIO_DIR / "cards.json"
VENV_PYFTSUBSET = ROOT / ".venv-fonts" / "bin" / "pyftsubset"

CARD_MAX_LONG_SIDE = 1280
ARTWORK_WEBP_QUALITY = 88
THUMB_WEBP_QUALITY = 82

FONT_REGISTRY: dict[str, dict[str, object]] = {
    "lxgw-wenkai": {
        "id": "lxgw-wenkai",
        "name": "霞鹜文楷",
        "family": "LXGW WenKai",
        "styleDesc": "温润手写楷韵",
        "sampleText": "生日快乐",
        "file": FONTS_DIR / "LXGWWenKai-Regular.ttf",
        "fallback": "'Caveat', 'Kaiti SC', 'STKaiti', 'KaiTi', 'Songti SC', serif",
        "license": "SIL OFL 1.1",
        "weight": "400",
        "lineHeight": 1.54,
        "letterSpacing": 0.05,
        "maxPreviewChars": 1800,
    },
    "noto-serif-sc": {
        "id": "noto-serif-sc",
        "name": "思源宋体",
        "family": "Noto Serif SC",
        "styleDesc": "典雅书卷衬线",
        "sampleText": "生日快乐",
        "file": FONTS_DIR / "NotoSerifSC-Regular.otf",
        "fallback": "'Caveat', 'Songti SC', 'SimSun', Georgia, serif",
        "license": "SIL OFL 1.1",
        "weight": "400",
        "lineHeight": 1.58,
        "letterSpacing": 0.04,
        "maxPreviewChars": 1600,
    },
    "noto-sans-sc": {
        "id": "noto-sans-sc",
        "name": "思源黑体",
        "family": "Noto Sans SC",
        "styleDesc": "现代极简无衬线",
        "sampleText": "生日快乐",
        "file": FONTS_DIR / "NotoSansSC-Regular.otf",
        "fallback": "'Caveat', 'PingFang SC', 'Microsoft YaHei', sans-serif",
        "license": "SIL OFL 1.1",
        "weight": "400",
        "lineHeight": 1.56,
        "letterSpacing": 0.03,
        "maxPreviewChars": 1800,
    },
    "ma-shan-zheng": {
        "id": "ma-shan-zheng",
        "name": "马善政楷书",
        "family": "Ma Shan Zheng",
        "styleDesc": "潇洒毛笔手书",
        "sampleText": "生日快乐",
        "file": FONTS_DIR / "MaShanZheng-Regular.ttf",
        "fallback": "'Caveat', 'Kaiti SC', 'STKaiti', cursive",
        "license": "SIL OFL 1.1",
        "weight": "400",
        "lineHeight": 1.54,
        "letterSpacing": 0.06,
        "maxPreviewChars": 1150,
    },
    "zcool-huangyou": {
        "id": "zcool-huangyou",
        "name": "站酷庆科黄油体",
        "family": "ZCOOL QingKe HuangYou",
        "styleDesc": "圆润可爱俏皮",
        "sampleText": "生日快乐",
        "file": FONTS_DIR / "ZCOOLQingKeHuangYou-Regular.ttf",
        "fallback": "'Caveat', 'PingFang SC', 'Microsoft YaHei', sans-serif",
        "license": "SIL OFL 1.1",
        "weight": "400",
        "lineHeight": 1.56,
        "letterSpacing": 0.05,
        "maxPreviewChars": 1700,
    },
}

GREETING_CORE_CHARS = (
    "生日快乐圣诞元旦春节新年平安喜乐万事胜意顺遂安康见字如晤见信开心幸福温暖温柔"
    "星河许愿灯花落樱海边落日山川湖海风吹微风阳光月光冬雪梅花灯笼烟花礼物浪漫惊喜"
    "亲爱朋友挚友家人爸爸妈妈老师同学恋人对象宝宝哥哥姐姐弟弟妹妹自己我们你们他们她"
    "谢谢感谢辛苦加油祝愿希望期待珍惜陪伴一直都在永远长久慢慢变好岁岁常欢愉年年有今日"
    "山高水长来日方长此致敬礼署名来自送给写给专属定制卡片贺卡链接打开点击轻点翻开背面"
    "春风有信暮色温柔极简信笺雪夜复古烫金红金一二三四五六七八九十百千万零廿卅"
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"
    " .,!?-_:;()/~'\"，。、！？：；“”‘’（）《》——……·"
)


def extract_cjk_chars(spec: dict) -> str:
    """Collect unique non-ASCII characters (CJK + fullwidth punctuation) for tight WOFF2 subsetting."""
    chunks: list[str] = []

    def walk(node: object) -> None:
        if isinstance(node, str):
            chunks.append(node)
        elif isinstance(node, list):
            for item in node:
                walk(item)
        elif isinstance(node, dict):
            for k, v in node.items():
                if k in ("message", "signature", "title", "name", "hintText"):
                    walk(v)
                elif k in ("cards", "page"):
                    walk(v)

    walk(spec)
    raw = "".join(chunks) + "，。、！？：；“”‘’（）《》——……~·"
    chars = sorted({ch for ch in raw if ord(ch) > 127 or ch in "~!?,.:;-"})
    return "".join(chars)


def subset_font_to_woff2(font_path: Path, chars: str, out_woff2: Path) -> bytes:
    if not chars or not font_path.is_file():
        raise FileNotFoundError(f"找不到字体文件或字符集为空：{font_path}")
    pyft = str(VENV_PYFTSUBSET) if VENV_PYFTSUBSET.is_file() else "pyftsubset"
    out_woff2.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        pyft,
        str(font_path),
        f"--text={chars}",
        "--flavor=woff2",
        "--layout-features=*",
        f"--output-file={out_woff2}",
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0 or not out_woff2.is_file():
        raise RuntimeError(f"pyftsubset 失败 ({font_path.name}): {res.stderr.strip()}")
    return out_woff2.read_bytes()


def build_cjk_woff2_b64(chars: str, font_id: str = "lxgw-wenkai") -> str | None:
    meta = FONT_REGISTRY.get(font_id, FONT_REGISTRY["lxgw-wenkai"])
    font_path = Path(meta["file"])  # type: ignore[arg-type]
    if not chars or not font_path.is_file():
        return None
    with tempfile.NamedTemporaryFile(suffix=".woff2", delete=False) as tmp:
        out_woff2 = Path(tmp.name)
    try:
        raw_bytes = subset_font_to_woff2(font_path, chars, out_woff2)
        print(f"     [Font: {meta['name']}] Embedded subset ({len(chars)} glyphs, {len(raw_bytes) / 1024:.1f} KB woff2)")
        return base64.b64encode(raw_bytes).decode("ascii")
    except Exception as exc:
        print(f"[WARN] Font subset failed ({font_id}): {exc}")
        return None
    finally:
        out_woff2.unlink(missing_ok=True)


def enhance_cjk_typography(output_html: Path, spec: dict, font_id: str = "lxgw-wenkai") -> None:
    """Upgrade generated card HTML with embedded OFL font WOFF2 + refined Chinese stationery typography."""
    meta = FONT_REGISTRY.get(font_id, FONT_REGISTRY["lxgw-wenkai"])
    family = str(meta["family"])
    fallback = str(meta["fallback"])
    line_height = float(meta["lineHeight"])  # type: ignore[arg-type]
    letter_spacing = float(meta["letterSpacing"])  # type: ignore[arg-type]

    chars = extract_cjk_chars(spec)
    cjk_only = [ch for ch in chars if ord(ch) >= 0x4E00]
    if not cjk_only:
        return

    html = output_html.read_text(encoding="utf-8")
    sample_char = cjk_only[0]
    woff2_b64 = build_cjk_woff2_b64(chars, font_id=font_id)

    if woff2_b64 and f"font-family: '{family}'" not in html:
        cjk_face = (
            f"@font-face {{ font-family: '{family}'; font-style: normal; font-weight: 400 700; "
            f"font-display: block; src: url(data:font/woff2;base64,{woff2_b64}) format('woff2'); }}\n"
        )
        html = html.replace("@font-face {", cjk_face + "@font-face {", 1)

    font_stack = f"'{family}', {fallback}"
    html = html.replace(
        "var tf=\"'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive\"",
        f"var tf=\"{font_stack}\"",
    )
    html = html.replace(
        "font-family: 'Caveat', cursive;",
        f"font-family: {font_stack};",
    )

    preload_target = "try{await document.fonts.load(`500 48px ${tf}`)}catch{}"
    preload_repl = (
        f"try{{await Promise.all([document.fonts.load(`500 48px 'Caveat'`),"
        f"document.fonts.load(`400 48px '{family}'`,{json.dumps(sample_char, ensure_ascii=False)}),"
        f"document.fonts.ready])}}catch{{}}"
    )
    html = html.replace(preload_target, preload_repl)

    preload_inner = "try{await document.fonts.load(`500 ${r.w*.088}px ${n.hand}`)}catch{}"
    preload_inner_repl = (
        f"try{{await Promise.all([document.fonts.load(`500 ${{r.w*.056}}px 'Caveat'`),"
        f"document.fonts.load(`400 ${{r.w*.056}}px '{family}'`,{json.dumps(sample_char, ensure_ascii=False)}),"
        f"document.fonts.ready])}}catch{{}}"
    )
    html = html.replace(preload_inner, preload_inner_repl)

    html = html.replace('lx="rgba(22, 20, 26, 0.92)"', 'lx="rgba(52, 43, 36, 0.90)"')

    old_dx = (
        "function dx(i,t,{font:e,size:n,middle:s}){let r=n*1.18,a=i.h*s-(t.length-1)*r/2,o=i.pg;"
        "o.save(),o.font=e,o.textAlign=\"center\",o.textBaseline=\"middle\",o.fillStyle=lx,"
        "t.forEach((l,c)=>{o.save(),o.translate(i.w/2+Math.sin(c*1.7+.6)*n*.12,a+c*r),"
        "o.rotate(Math.sin(c*2.3+i.w)*.018),o.fillText(l,0,0),o.restore()}),o.restore()}"
    )
    new_dx = (
        f"function dx(i,t,{{font:e,size:n,middle:s}}){{let r=n*{line_height},a=i.h*s-(t.length-1)*r/2,o=i.pg;"
        "o.save(),o.font=e,o.textAlign=\"center\",o.textBaseline=\"middle\",o.fillStyle=lx,"
        f"o.letterSpacing=`${{(n*{letter_spacing}).toFixed(1)}}px`,"
        "t.forEach((l,c)=>{o.save(),o.translate(i.w/2,a+c*r),o.fillText(l,0,0),o.restore()}),o.restore()}"
    )
    if old_dx in html:
        html = html.replace(old_dx, new_dx, 1)

    old_px_head = "let f=n*.088,d;for(;s.font=`500 ${f}px ${e}`,d=c(),!(d.length*f*1.18<=a||f<=o);)f=Math.max(o,f*.94);s.restore();let u=Math.max(1,Math.floor(a/(f*1.18)));"
    new_px_head = f"let f=n*.056,d;for(;s.font=`400 ${{f}}px ${{e}}`,s.letterSpacing=`${{(f*{letter_spacing}).toFixed(1)}}px`,d=c(),!(d.length*f*{line_height}<=a||f<=o);)f=Math.max(o,f*.94);s.restore();let u=Math.max(1,Math.floor(a/(f*{line_height})));"
    if old_px_head in html:
        html = html.replace(old_px_head, new_px_head, 1)

    html = html.replace(
        "dx(d,u,{font:`500 ${p}px ${n.hand}`,size:p,middle:r.insert.messageAt})",
        "dx(d,u,{font:`400 ${p}px ${n.hand}`,size:p,middle:r.insert.messageAt})",
    )
    # Center card slightly lower so top edge keeps generous breathing room inside embedded iframes
    html = html.replace("lift:.05,", "lift:.025,", 1)
    # Fix paint-finish inside motif cutout: fx.g stores paint gloss (128..255 everywhere), not pearl
    html = html.replace(
        "function fx(i,t,e,{from:[n,s,r,a],largest:o,use:l},c){",
        "function fx(i,t,e,{from:[n,s,r,a],largest:o,use:l},c,k){",
        1,
    )
    html = html.replace(
        'else if(g[b]=Math.max(_.data[M],_.data[M+1]),l==="art")',
        'else if(g[b]=k?_.data[M]:Math.max(_.data[M],_.data[M+1]),l==="art")',
        1,
    )
    html = html.replace(
        "for(let b=0;b<g.length;b++){let M=w&&!w[b]?0:g[b];x.data[b*4+3]=M,_.data[b*4+3]=M}",
        'for(let b=0;b<g.length;b++){let M=w&&!w[b]?0:g[b];x.data[b*4+3]=M,k&&l!=="art"&&l!=="lift"&&(_.data[b*4+1]=0),_.data[b*4+3]=M}',
        1,
    )
    html = html.replace(
        "for(let g of Object.values(a))for(let w of g)l.has(gc(w))||l.set(gc(w),fx(t,e,o,w,s));",
        "for(let g of Object.values(a))for(let w of g)l.has(gc(w))||l.set(gc(w),fx(t,e,o,w,s,!!r.paint));",
        1,
    )

    output_html.write_text(html, encoding="utf-8")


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


def run_make_card(make_card_py: Path, spec: dict, output_html: Path, base_dir: Path, font_id: str = "lxgw-wenkai") -> None:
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
        enhance_cjk_typography(output_html, spec, font_id=font_id)
        size_kb = output_html.stat().st_size / 1024
        print(f"[OK] {output_html.relative_to(ROOT)} ({size_kb:.1f} KB)")
        if res_build.stdout.strip():
            print("     " + res_build.stdout.strip().replace("\n", "\n     "))
    finally:
        if tmp_path.exists():
            tmp_path.unlink()


def generate_thumbnail(src_image: Path, dst_thumb: Path, w: int = 360, h: int = 504) -> None:
    im = ImageOps.exif_transpose(Image.open(src_image)).convert("RGB")
    sw, sh = im.size
    target_ratio = w / h
    cur_ratio = sw / sh
    if cur_ratio > target_ratio:
        nw = int(round(sh * target_ratio))
        left = (sw - nw) // 2
        im = im.crop((left, 0, left + nw, sh))
    elif cur_ratio < target_ratio:
        nh = int(round(sw / target_ratio))
        top = (sh - nh) // 2
        im = im.crop((0, top, sw, top + nh))
    im = im.resize((w, h), Image.Resampling.LANCZOS)
    dst_thumb.parent.mkdir(parents=True, exist_ok=True)
    if dst_thumb.suffix.lower() == ".webp":
        im.save(dst_thumb, format="WEBP", quality=THUMB_WEBP_QUALITY, method=6)
    else:
        im.save(dst_thumb, format="JPEG", quality=84, optimize=True)
    print(f"[OK] {dst_thumb.relative_to(ROOT)} ({dst_thumb.stat().st_size / 1024:.1f} KB)")


def generate_card_artwork_webp(src_image: Path, dst_webp: Path, max_long_side: int = CARD_MAX_LONG_SIDE) -> tuple[int, int]:
    """Compress card cover artwork into high-quality WebP while keeping originals untouched."""
    im = ImageOps.exif_transpose(Image.open(src_image))
    if im.mode in ("RGBA", "LA", "P"):
        im = im.convert("RGBA")
        white = Image.new("RGBA", im.size, (255, 255, 255, 255))
        im = Image.alpha_composite(white, im)
    im = im.convert("RGB")
    w, h = im.size
    if max(w, h) > max_long_side:
        scale = max_long_side / max(w, h)
        im = im.resize((max(1, round(w * scale)), max(1, round(h * scale))), Image.Resampling.LANCZOS)
    dst_webp.parent.mkdir(parents=True, exist_ok=True)
    im.save(dst_webp, format="WEBP", quality=ARTWORK_WEBP_QUALITY, method=6)
    print(f"[OK] {dst_webp.relative_to(ROOT)} ({im.size[0]}x{im.size[1]}, {dst_webp.stat().st_size / 1024:.1f} KB)")
    return im.size


def build_typography_meta(spec: dict, font_id: str, font_url: str | None = None) -> dict[str, object]:
    meta = FONT_REGISTRY.get(font_id, FONT_REGISTRY["lxgw-wenkai"])
    family = str(meta["family"])
    fallback = str(meta["fallback"])
    chars = extract_cjk_chars(spec)
    cjk_only = [ch for ch in chars if ord(ch) >= 0x4E00]
    sample_char = cjk_only[0] if cjk_only else "生"
    out: dict[str, object] = {
        "fontId": font_id,
        "family": family,
        "stack": f"'{family}', {fallback}",
        "sampleChar": sample_char,
        "lineHeight": float(meta["lineHeight"]),  # type: ignore[arg-type]
        "letterSpacing": float(meta["letterSpacing"]),  # type: ignore[arg-type]
    }
    if font_url:
        out["fontUrl"] = font_url
    return out


def build_shared_renderer(skill_assets_dir: Path) -> str:
    """Build external cacheable greeting-card.js with CORS-safe loading, dynamic typography & lazy showcase."""
    src_js = (skill_assets_dir / "greeting-card.js").read_text(encoding="utf-8")
    js = src_js

    replacements = [
        ('lx="rgba(22, 20, 26, 0.92)"', 'lx="rgba(52, 43, 36, 0.90)"'),
        (
            "function dx(i,t,{font:e,size:n,middle:s}){let r=n*1.18,a=i.h*s-(t.length-1)*r/2,o=i.pg;"
            'o.save(),o.font=e,o.textAlign="center",o.textBaseline="middle",o.fillStyle=lx,'
            "t.forEach((l,c)=>{o.save(),o.translate(i.w/2+Math.sin(c*1.7+.6)*n*.12,a+c*r),"
            "o.rotate(Math.sin(c*2.3+i.w)*.018),o.fillText(l,0,0),o.restore()}),o.restore()}",
            "function dx(i,t,{font:e,size:n,middle:s}){let _t=window.__gcTypo||{},lh=_t.lineHeight||1.54,ls=_t.letterSpacing||.05,"
            "r=n*lh,a=i.h*s-(t.length-1)*r/2,o=i.pg;o.save(),o.font=e,o.textAlign=\"center\",o.textBaseline=\"middle\",o.fillStyle=lx,"
            "o.letterSpacing=`${(n*ls).toFixed(1)}px`,t.forEach((l,c)=>{o.save(),o.translate(i.w/2,a+c*r),o.fillText(l,0,0),o.restore()}),o.restore()}",
        ),
        (
            "let f=n*.088,d;for(;s.font=`500 ${f}px ${e}`,d=c(),!(d.length*f*1.18<=a||f<=o);)f=Math.max(o,f*.94);s.restore();let u=Math.max(1,Math.floor(a/(f*1.18)));",
            "let _t=window.__gcTypo||{},lh=_t.lineHeight||1.54,ls=_t.letterSpacing||.05,f=n*.056,d;for(;s.font=`400 ${f}px ${e}`,s.letterSpacing=`${(f*ls).toFixed(1)}px`,d=c(),!(d.length*f*lh<=a||f<=o);)f=Math.max(o,f*.94);s.restore();let u=Math.max(1,Math.floor(a/(f*lh)));",
        ),
        (
            "dx(d,u,{font:`500 ${p}px ${n.hand}`,size:p,middle:r.insert.messageAt})",
            "dx(d,u,{font:`400 ${p}px ${n.hand}`,size:p,middle:r.insert.messageAt})",
        ),
        (
            "try{await document.fonts.load(`500 ${r.w*.088}px ${n.hand}`)}catch{}",
            "try{let _t=window.__gcTypo||{family:\"LXGW WenKai\",sampleChar:\"生\"};await Promise.all([document.fonts.load(`500 ${r.w*.056}px 'Caveat'`),document.fonts.load(`400 ${r.w*.056}px '${_t.family}'`,_t.sampleChar),document.fonts.ready])}catch{}",
        ),
        (
            'function Vx(i){return new Promise((t,e)=>{let n=new Image;n.onload=()=>t(n),n.onerror=()=>e(new Error("The picture could not be read")),n.src=i})}',
            'function Vx(i){return new Promise((t,e)=>{let n=new Image;if(!/^data:|^blob:/i.test(i))n.crossOrigin="anonymous";n.onload=()=>t(n),n.onerror=()=>e(new Error("The picture could not be read")),n.src=i})}',
        ),
        (
            "function fx(i,t,e,{from:[n,s,r,a],largest:o,use:l},c){",
            "function fx(i,t,e,{from:[n,s,r,a],largest:o,use:l},c,k){",
        ),
        (
            'else if(g[b]=Math.max(_.data[M],_.data[M+1]),l==="art")',
            'else if(g[b]=k?_.data[M]:Math.max(_.data[M],_.data[M+1]),l==="art")',
        ),
        (
            "for(let b=0;b<g.length;b++){let M=w&&!w[b]?0:g[b];x.data[b*4+3]=M,_.data[b*4+3]=M}",
            'for(let b=0;b<g.length;b++){let M=w&&!w[b]?0:g[b];x.data[b*4+3]=M,k&&l!=="art"&&l!=="lift"&&(_.data[b*4+1]=0),_.data[b*4+3]=M}',
        ),
        (
            "for(let g of Object.values(a))for(let w of g)l.has(gc(w))||l.set(gc(w),fx(t,e,o,w,s));",
            "for(let g of Object.values(a))for(let w of g)l.has(gc(w))||l.set(gc(w),fx(t,e,o,w,s,!!r.paint));",
        ),
        (
            "function ae(){let U=i.clientWidth||1,j=i.clientHeight||1;M.setSize(U,j,!1),v.setSize(U,j),",
            "function ae(){let _r=i.getBoundingClientRect(),U=Math.max(1,Math.round(_r.width||i.clientWidth||window.innerWidth||1)),j=Math.max(1,Math.round(_r.height||i.clientHeight||window.innerHeight||1)),_pr=n?1:Math.min(window.devicePixelRatio||1,2);M.getPixelRatio()!==_pr&&(M.setPixelRatio(_pr),v.setPixelRatio(_pr)),M.setSize(U,j,!1),v.setSize(U,j),",
        ),
        (
            "xe=new ResizeObserver(()=>xt.length&&ae());xe.observe(i);",
            "_rz=()=>xt.length&&ae(),xe=new ResizeObserver(_rz);xe.observe(i),window.addEventListener(\"resize\",_rz),window.addEventListener(\"orientationchange\",_rz),window.visualViewport&&window.visualViewport.addEventListener(\"resize\",_rz);",
        ),
        (
            "Ct=!0,cancelAnimationFrame(at),xe.disconnect(),",
            "Ct=!0,cancelAnimationFrame(at),xe.disconnect(),window.removeEventListener(\"resize\",_rz),window.removeEventListener(\"orientationchange\",_rz),window.visualViewport&&window.visualViewport.removeEventListener(\"resize\",_rz),",
        ),
    ]
    for old, new in replacements:
        if old not in js:
            raise RuntimeError(f"无法在 greeting-card.js 中找到预期片段：{old[:80]}")
        js = js.replace(old, new, 1)

    ef_marker = "async function ef(i,t){"
    ef_idx = js.find(ef_marker)
    if ef_idx < 0:
        raise RuntimeError("无法在 greeting-card.js 中找到 ef() 入口")

    new_tail = r'''const __gcLoadedFonts=new Set;
function __gcApplyTypo(ty){
  const def={family:"LXGW WenKai",stack:"'LXGW WenKai', 'Caveat', 'Kaiti SC', 'STKaiti', 'KaiTi', 'Songti SC', serif",sampleChar:"生",lineHeight:1.54,letterSpacing:.05};
  const next=Object.assign({},def,ty||{});
  window.__gcTypo=next;
  tf=next.stack;
  if(next.fontUrl&&!__gcLoadedFonts.has(next.fontUrl)&&/^[A-Za-z0-9 _-]+$/.test(String(next.family||""))&&/^\/(?:cards\/assets\/fonts|assets\/fonts\/preview)\/[a-zA-Z0-9._-]+\.woff2$/.test(String(next.fontUrl))){
    __gcLoadedFonts.add(next.fontUrl);
    const st=document.createElement("style");
    st.textContent=`@font-face { font-family: '${next.family}'; font-style: normal; font-weight: 400 700; font-display: block; src: url('${next.fontUrl}') format('woff2'); }`;
    document.head.appendChild(st);
  }
  return next;
}
function __gcNotifyReady(){
  try{window.parent&&window.parent!==window&&window.parent.postMessage({type:"gc-ready"},"*")}catch{}
}
window.addEventListener("message",ev=>{
  if(ev.data&&ev.data.type==="gc-ping"){
    const root=document.querySelector(".gc");
    if(root&&root.hasAttribute("data-ready"))__gcNotifyReady();
  }
});
async function ef(i,t){
  let e=t.cards||[],n=t.page||{},s=new URLSearchParams(location.search).has("record");
  s&&(i.dataset.record="");
  let r=b=>i.querySelector(b),a=r(".gc-canvas"),o=r(".gc-sr"),l=r(".gc-hint"),c=r('[data-act="open"]'),f=r('[data-act="turn"]'),d=r(".gc-rail"),posterImg=r(".gc-poster img");
  (n.heading||n.subheading)&&(r(".gc-head").hidden=!1,r(".gc-heading").textContent=n.heading??"",r(".gc-sub").textContent=n.subheading??"");
  let u=!1,p=()=>{if(u)return;u=!0,i.dataset.failed="";let b=e[0]||{},M=r(".gc-fallback");M.hidden=!1,M.querySelector("img").src=b.image||"",M.querySelector("img").alt=b.alt||"",M.querySelector(".gc-letter").textContent=b.message||""};
  let _={index:0,open:!1,side:"front",touched:!1};
  let g=()=>{_.touched||(_.touched=!0,l.dataset.gone="")};
  if(n.turnOver===!1)f.hidden=!0;

  if(e.length>1&&n.lazy){
    d.hidden=!1;
    r(".gc-divider").hidden=!1;
    e.forEach((b,M)=>{
      let E=document.createElement("button");
      E.type="button",E.className="gc-thumb",E.setAttribute("aria-label",b.name||`Card ${M+1}`);
      let T=document.createElement("img");
      T.alt="",T.draggable=!1,T.loading="lazy",T.src=b.thumb||b.image;
      E.append(T);
      E.addEventListener("click",()=>mountCard(M));
      d.append(E);
    });
    let w=null,seq=0;
    const syncRail=idx=>{
      d.querySelectorAll(".gc-thumb").forEach((M,E)=>{
        M.toggleAttribute("data-active",E===idx);
        M.setAttribute("aria-current",E===idx?"true":"false");
      });
    };
    const announce=cardObj=>{
      cardObj&&(o.textContent=_.open?`${cardObj.name}, open. Inside: ${cardObj.page.message}`:_.side==="back"?`${cardObj.name}, turned over to its back.`:`${cardObj.name}. ${cardObj.page.alt}`);
    };
    async function mountCard(idx){
      const targetIdx=((idx%e.length)+e.length)%e.length;
      const mySeq=++seq;
      const rawCard=e[targetIdx];
      _.index=targetIdx;_.open=!1;_.side="front";
      c.setAttribute("aria-pressed","false");c.toggleAttribute("data-on",!1);f.toggleAttribute("data-on",!1);
      syncRail(targetIdx);
      if(posterImg&&(rawCard.thumb||rawCard.image))posterImg.src=rawCard.thumb||rawCard.image;
      delete i.dataset.ready;
      if(w){try{w.dispose()}catch{}w=null;}
      const ty=__gcApplyTypo(rawCard.typography||n.typography);
      let prepared;
      try{
        const img=await Vx(rawCard.image);
        if(mySeq!==seq)return;
        try{await Promise.all([document.fonts.load(`500 48px 'Caveat'`),document.fonts.load(`400 48px '${ty.family}'`,ty.sampleChar),document.fonts.ready])}catch{}
        if(mySeq!==seq)return;
        prepared=[$x(rawCard,targetIdx,img)];
      }catch(err){
        if(mySeq===seq){console.error(err);p();}
        return;
      }
      w=ju(a,{cards:prepared,fonts:{hand:tf},record:s,autoplay:!!n.autoplay,lift:.025,spin:n.turnOver!==!1,holdFront:n.holdFront??6.5,holdOpen:n.holdOpen??6,getPaused:()=>!1,
        onIndex:()=>{syncRail(targetIdx);announce(prepared[0])},
        onOpen:b=>{_.open=b,c.setAttribute("aria-pressed",String(b)),c.toggleAttribute("data-on",b),b&&g(),announce(prepared[0])},
        onSide:b=>{_.side=b,f.toggleAttribute("data-on",b==="back"),g(),announce(prepared[0])},
        onReady:()=>{if(mySeq!==seq)return;i.dataset.ready="",n.hint===!1&&(l.dataset.gone=""),announce(prepared[0]),__gcNotifyReady()},
        onProgress:()=>{},onFail:p});
    }
    c.addEventListener("click",()=>w&&w.toggleOpen());
    f.addEventListener("click",()=>{if(!w)return;w.setOpen(!1);w.turnTo(_.side==="back"?"front":"back")});
    a.addEventListener("pointerdown",g,{once:!0});
    window.addEventListener("keydown",b=>{
      b.target.closest?.("button, a, input, textarea")&&(b.key===" "||b.key==="Enter")||b.metaKey||b.ctrlKey||b.altKey||(
        b.key==="ArrowRight"?mountCard(_.index+1):
        b.key==="ArrowLeft"?mountCard(_.index-1):
        b.key==="o"||b.key==="O"||b.key==="Enter"||b.key===" "?(b.preventDefault(),w&&w.toggleOpen()):
        (b.key==="t"||b.key==="T")&&n.turnOver!==!1&&w&&w.turnTo(_.side==="back"?"front":"back")
      );
    });
    await mountCard(0);
    return {go:delta=>mountCard(_.index+delta),goTo:mountCard,dispose:()=>w&&w.dispose()};
  }

  const ty=__gcApplyTypo((e[0]&&e[0].typography)||n.typography);
  let x;
  try{
    let b=await Promise.all(e.map(M=>Vx(M.image)));
    try{await Promise.all([document.fonts.load(`500 48px 'Caveat'`),document.fonts.load(`400 48px '${ty.family}'`,ty.sampleChar),document.fonts.ready])}catch{}
    x=e.map((M,E)=>$x(M,E,b[E]));
  }catch(b){return console.error(b),p(),null}
  let m=()=>{let b=x[_.index];b&&(o.textContent=_.open?`${b.name}, open. Inside: ${b.page.message}`:_.side==="back"?`${b.name}, turned over to its back.`:`${b.name}. ${b.page.alt}`)};
  x.length>1&&(d.hidden=!1,r(".gc-divider").hidden=!1,x.forEach((b,M)=>{let E=document.createElement("button");E.type="button",E.className="gc-thumb",E.setAttribute("aria-label",b.name);let T=document.createElement("img");T.alt="",T.draggable=!1,T.src=e[M].thumb||Kx(b.src.front),E.append(T),E.addEventListener("click",()=>w.goTo(M)),d.append(E)}));
  let w=ju(a,{cards:x,fonts:{hand:tf},record:s,autoplay:!!n.autoplay,lift:.025,spin:n.turnOver!==!1,holdFront:n.holdFront??6.5,holdOpen:n.holdOpen??6,getPaused:()=>!1,
    onIndex:b=>{_.index=b,_.open=!1,d.querySelectorAll(".gc-thumb").forEach((M,E)=>{M.toggleAttribute("data-active",E===b),M.setAttribute("aria-current",E===b?"true":"false")}),m()},
    onOpen:b=>{_.open=b,c.setAttribute("aria-pressed",String(b)),c.toggleAttribute("data-on",b),b&&g(),m()},
    onSide:b=>{_.side=b,f.toggleAttribute("data-on",b==="back"),g(),m()},
    onReady:()=>{i.dataset.ready="",n.hint===!1&&(l.dataset.gone=""),m(),__gcNotifyReady()},
    onProgress:()=>{},onFail:p});
  return c.addEventListener("click",()=>w.toggleOpen()),f.addEventListener("click",()=>{w.setOpen(!1),w.turnTo(_.side==="back"?"front":"back")}),a.addEventListener("pointerdown",g,{once:!0}),window.addEventListener("keydown",b=>{b.target.closest?.("button, a, input, textarea")&&(b.key===" "||b.key==="Enter")||b.metaKey||b.ctrlKey||b.altKey||(b.key==="ArrowRight"?w.go(1):b.key==="ArrowLeft"?w.go(-1):b.key==="o"||b.key==="O"||b.key==="Enter"||b.key===" "?(b.preventDefault(),w.toggleOpen()):(b.key==="t"||b.key==="T")&&n.turnOver!==!1&&w.turnTo(_.side==="back"?"front":"back"))}),w
}
function nf(){let i=JSON.parse(document.getElementById("card-data").textContent);ef(document.querySelector(".gc"),i)}
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",nf):nf();
})();
'''
    js = js[:ef_idx] + new_tail
    SITE_CARD_ASSETS_DIR.mkdir(parents=True, exist_ok=True)
    out_js = SITE_CARD_ASSETS_DIR / "greeting-card.js"
    out_js.write_text(js, encoding="utf-8")
    digest = hashlib.sha256(js.encode("utf-8")).hexdigest()[:8]
    print(f"[OK] {out_js.relative_to(ROOT)} ({out_js.stat().st_size / 1024:.1f} KB, v={digest})")
    return digest


def build_external_card_html(
    skill_assets_dir: Path,
    output_html: Path,
    *,
    title: str,
    description: str,
    hint: str,
    cards_data: list[dict],
    page_cfg: dict,
    initial_font_family: str,
    initial_font_url: str,
    initial_font_stack: str,
    poster_url: str,
    renderer_version: str,
    canonical_url: str = "",
    schema_type: str = "CreativeWork",
) -> None:
    """Emit a lightweight externalized card HTML referencing shared cached JS/WebP/WOFF2 assets."""
    template = (skill_assets_dir / "template.html").read_text(encoding="utf-8")
    caveat_json = json.loads((skill_assets_dir / "fonts" / "caveat.json").read_text(encoding="utf-8"))
    latin_face = next(f for f in caveat_json["faces"] if f["file"] == "caveat-latin.woff2")
    font_css = (
        f"@font-face {{ font-family: '{initial_font_family}'; font-style: normal; font-weight: 400 700; "
        f"font-display: block; src: url('{initial_font_url}') format('woff2'); }}\n"
        f"@font-face {{ font-family: 'Caveat'; font-style: normal; font-weight: {caveat_json['weight']}; "
        f"font-display: block; src: url('/cards/assets/fonts/caveat-latin.woff2') format('woff2'); "
        f"unicode-range: {latin_face['unicodeRange']}; }}"
    )
    poster_css = """
.gc-loading { display: none; }
.gc-poster {
  position: absolute;
  inset: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 24px 16px 86px;
  background: #ffffff;
  pointer-events: none;
  transition: opacity 0.45s ease, visibility 0.45s ease;
}
.gc-poster img {
  display: block;
  width: auto;
  height: min(68vh, 520px);
  max-width: min(76vw, 372px);
  aspect-ratio: 5 / 7;
  object-fit: cover;
  border-radius: 3px;
  box-shadow: 0 22px 48px -18px rgba(23, 21, 26, 0.28);
}
.gc-poster-badge {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.9);
  border: 1px solid var(--faint);
  box-shadow: 0 6px 18px -8px rgba(23, 21, 26, 0.16);
  font-size: 12px;
  color: rgba(23, 21, 26, 0.62);
}
.gc[data-ready] .gc-poster, .gc[data-failed] .gc-poster {
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
}
"""
    turn = page_cfg.get("turnOver", True) is not False
    label = (
        "A greeting card in 3D. Tap it, or press O, to open it and read inside"
        + ("; drag it sideways, or press T, to turn it over" if turn else "")
        + ("; the arrow keys go between the cards." if len(cards_data) > 1 else ".")
    )
    data = {"page": page_cfg, "cards": cards_data}
    json_payload = json.dumps(data, ensure_ascii=False).replace("<", "\\u003c")

    card_csp = (
        "default-src 'self' https://esmorang.dev; "
        "base-uri 'self' https://esmorang.dev; "
        "form-action 'none'; "
        "object-src 'none'; "
        "img-src 'self' https://esmorang.dev data: blob:; "
        "style-src 'self' 'unsafe-inline' https://esmorang.dev; "
        "font-src 'self' https://esmorang.dev data:; "
        "script-src 'self' https://esmorang.dev https://static.cloudflareinsights.com; "
        "connect-src 'self' https://esmorang.dev data: blob:;"
    )
    security_metas = (
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<meta name="referrer" content="strict-origin-when-cross-origin">\n'
        f'<meta http-equiv="Content-Security-Policy" content="{card_csp}">'
    )
    seo_extra = ""
    if canonical_url:
        og_img = "https://esmorang.dev/assets/og-default.png"
        og_alt = "ESMORANG · 3D 互动电子贺卡"
        ld_obj = {
            "@context": "https://schema.org",
            "@type": schema_type,
            "name": title,
            "description": description,
            "url": canonical_url,
            "image": og_img,
            "inLanguage": "zh-CN",
            "creator": {"@type": "Person", "name": "ESMORANG", "url": "https://esmorang.dev/"},
        }
        ld_json = json.dumps(ld_obj, ensure_ascii=False, separators=(",", ":")).replace("</", "<\\/")
        seo_extra = (
            f'\n<meta name="author" content="ESMORANG">'
            f'\n<link rel="canonical" href="{html_lib.escape(canonical_url)}">'
            f'\n<meta property="og:site_name" content="ESMORANG">'
            f'\n<meta property="og:locale" content="zh_CN">'
            f'\n<meta property="og:url" content="{html_lib.escape(canonical_url)}">'
            f'\n<meta property="og:image" content="{og_img}">'
            f'\n<meta property="og:image:width" content="1200">'
            f'\n<meta property="og:image:height" content="630">'
            f'\n<meta property="og:image:alt" content="{og_alt}">'
            f'\n<meta name="twitter:card" content="summary_large_image">'
            f'\n<meta name="twitter:title" content="{html_lib.escape(title)}">'
            f'\n<meta name="twitter:description" content="{html_lib.escape(description)}">'
            f'\n<meta name="twitter:image" content="{og_img}">'
            f'\n<meta name="twitter:image:alt" content="{og_alt}">'
            f'\n<script type="application/ld+json">{ld_json}</script>'
        )

    out = (
        template.replace("__LANG__", "zh-CN")
        .replace(
            '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">',
            security_metas,
            1,
        )
        .replace("__TITLE__", html_lib.escape(title))
        .replace("__DESCRIPTION__", html_lib.escape(description))
        .replace(
            '<meta name="theme-color" content="#ffffff">',
            f'<meta name="theme-color" content="#ffffff">{seo_extra}',
            1,
        )
        .replace("__HINT__", html_lib.escape(hint))
        .replace("__CANVAS_LABEL__", html_lib.escape(label))
        .replace("/*__FONTS__*/", font_css + poster_css)
        .replace("font-family: 'Caveat', cursive;", f"font-family: {initial_font_stack};")
        .replace(
            '<p class="gc-loading">Opening the envelope…</p>',
            '<p class="gc-loading">Opening the envelope…</p>\n'
            f'  <div class="gc-poster" aria-hidden="true"><img src="{html_lib.escape(poster_url)}" alt="" decoding="async" fetchpriority="high"><span class="gc-poster-badge">正在展开 3D 贺卡…</span></div>',
        )
        .replace(
            "html, body {\n  margin: 0;\n  height: 100%;\n  background: #ffffff;\n  color: var(--ink);\n}\n.gc {\n  position: fixed;\n  inset: 0;\n  overflow: hidden;",
            "html, body {\n  margin: 0;\n  width: 100%;\n  height: 100%;\n  overflow: hidden;\n  background: #ffffff;\n  color: var(--ink);\n}\nbody {\n  position: relative;\n}\n.gc {\n  position: absolute;\n  inset: 0;\n  width: 100%;\n  height: 100%;\n  overflow: hidden;",
            1,
        )
        .replace(
            "@media (max-width: 720px) {\n  .gc-dock { padding: 5px; gap: 2px; bottom: max(16px, env(safe-area-inset-bottom)); }\n  .gc-hint { bottom: calc(max(16px, env(safe-area-inset-bottom)) + 62px); }",
            "@media (max-width: 720px) {\n  .gc-dock { padding: 5px; gap: 2px; bottom: max(14px, env(safe-area-inset-bottom)); }\n  .gc-hint { bottom: calc(max(14px, env(safe-area-inset-bottom)) + 56px); width: max-content; font-size: 12px; line-height: 1.35; }",
            1,
        )
        .replace("__CARD_DATA__", json_payload)
        .replace("<script>__RENDERER__</script>", f'<script defer src="/cards/assets/greeting-card.js?v={renderer_version}"></script>')
    )
    output_html.parent.mkdir(parents=True, exist_ok=True)
    output_html.write_text(out, encoding="utf-8")
    print(f"[OK] {output_html.relative_to(ROOT)} ({output_html.stat().st_size / 1024:.1f} KB)")


def build_gb2312_common_chars() -> list[str]:
    """GB2312 Level-1 characters ordered roughly by GB2312 frequency/code order."""
    chars: list[str] = []
    for area in range(16, 56):
        for pos in range(1, 95):
            if area == 55 and pos > 89:
                continue
            try:
                chars.append(bytes([0xA0 + area, 0xA0 + pos]).decode("gb2312"))
            except Exception:
                pass
    return chars


def build_web_font_assets(catalog_items: list[dict]) -> None:
    """Build lightweight sample WOFF2 + compact preview WOFF2 + fonts.json for the shop customizer."""
    samples_dir = SITE_FONTS_DIR / "samples"
    preview_dir = SITE_FONTS_DIR / "preview"
    samples_dir.mkdir(parents=True, exist_ok=True)
    preview_dir.mkdir(parents=True, exist_ok=True)

    catalog_text = "".join(
        f"{it.get('displayName', '')}{it.get('title', '')}{it.get('card', {}).get('message', '')}"
        for it in catalog_items
    )
    sample_base = (
        "生日快乐 平安喜乐 见字如晤 岁岁常欢愉 "
        + "".join(f"{m['name']} {m['styleDesc']} {m['sampleText']} " for m in FONT_REGISTRY.values())
        + "ESMORANG 0123456789，。！？、"
    )
    sample_chars = "".join(sorted(set(sample_base)))

    gb_chars = build_gb2312_common_chars()
    priority_chars = list(dict.fromkeys(list(GREETING_CORE_CHARS) + list(catalog_text)))

    fonts_manifest = []
    for font_id, meta in FONT_REGISTRY.items():
        font_path = Path(meta["file"])  # type: ignore[arg-type]
        if not font_path.is_file():
            raise FileNotFoundError(f"缺少字体源文件：{font_path}")

        sample_out = samples_dir / f"{font_id}.woff2"
        sample_bytes = subset_font_to_woff2(font_path, sample_chars, sample_out)

        max_chars = int(meta["maxPreviewChars"])  # type: ignore[arg-type]
        merged = list(priority_chars)
        seen = set(merged)
        for ch in gb_chars:
            if len(merged) >= max_chars:
                break
            if ch not in seen:
                seen.add(ch)
                merged.append(ch)
        preview_chars = "".join(sorted(merged))

        preview_out = preview_dir / f"{font_id}.woff2"
        preview_bytes = subset_font_to_woff2(font_path, preview_chars, preview_out)

        print(
            f"[OK] {meta['name']} ({font_id}): "
            f"sample={len(sample_bytes) / 1024:.1f} KB, "
            f"preview={len(preview_bytes) / 1024:.1f} KB ({len(preview_chars)} glyphs)"
        )

        fonts_manifest.append(
            {
                "id": font_id,
                "name": meta["name"],
                "family": meta["family"],
                "styleDesc": meta["styleDesc"],
                "sampleText": meta["sampleText"],
                "sampleUrl": f"/assets/fonts/samples/{font_id}.woff2",
                "previewUrl": f"/assets/fonts/preview/{font_id}.woff2",
                "fallback": meta["fallback"],
                "license": meta["license"],
                "lineHeight": meta["lineHeight"],
                "letterSpacing": meta["letterSpacing"],
            }
        )

    fonts_json = SITE_FONTS_DIR / "fonts.json"
    fonts_json.write_text(json.dumps({"fonts": fonts_manifest}, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[OK] {fonts_json.relative_to(ROOT)} ({len(fonts_manifest)} fonts)")


def validate_card_spec(make_card_py: Path, spec: dict, label: str, base_dir: Path) -> None:
    with tempfile.NamedTemporaryFile(
        mode="w", suffix=".json", prefix="card_check_", dir=str(base_dir), delete=False, encoding="utf-8"
    ) as tmp:
        json.dump(spec, tmp, ensure_ascii=False, indent=2)
        tmp_path = Path(tmp.name)
    try:
        check_cmd = [sys.executable, str(make_card_py), str(tmp_path), "--check"]
        res_check = subprocess.run(check_cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
        if res_check.returncode != 0:
            raise RuntimeError(f"卡片校验失败 ({label}):\n{res_check.stdout}\n{res_check.stderr}")
    finally:
        tmp_path.unlink(missing_ok=True)


def build_from_catalog(catalog_path: Path) -> None:
    make_card_py = resolve_skill_script()
    skill_assets_dir = make_card_py.parent.parent / "assets"
    data = json.loads(catalog_path.read_text(encoding="utf-8"))
    items = data.get("items", [])
    if not items:
        raise ValueError(f"{catalog_path} 中没有 items。")

    # 1. Build shared external renderer & copy Caveat Latin WOFF2 once
    renderer_version = build_shared_renderer(skill_assets_dir)
    SITE_CARD_FONTS_DIR.mkdir(parents=True, exist_ok=True)
    caveat_src = skill_assets_dir / "fonts" / "caveat-latin.woff2"
    caveat_dst = SITE_CARD_FONTS_DIR / "caveat-latin.woff2"
    shutil.copy2(caveat_src, caveat_dst)
    print(f"[OK] {caveat_dst.relative_to(ROOT)} ({caveat_dst.stat().st_size / 1024:.1f} KB)")

    manifest_items = []
    showcase_cards = []
    first_showcase_font: tuple[str, str, str] | None = None
    first_showcase_poster = ""

    for item in items:
        slug = item["slug"]
        font_id = item.get("defaultFont", "lxgw-wenkai")
        if font_id not in FONT_REGISTRY:
            font_id = "lxgw-wenkai"
        card_cfg = dict(item["card"])
        page_cfg = dict(item.get("page", {}))
        hint_text = page_cfg.get("hintText", "轻点卡片翻开内页 · 左右拖动翻看背面 · 移动光标感受烫金反光")
        single_spec = {
            "title": item.get("title", card_cfg.get("name", slug)),
            "description": item.get("summary", "ESMORANG 3D 互动电子贺卡"),
            "lang": "zh-CN",
            "page": {
                "hint": True,
                "hintText": hint_text,
                "turnOver": True,
                **{k: v for k, v in page_cfg.items() if k != "hintText"},
            },
            **card_cfg,
        }
        validate_card_spec(make_card_py, single_spec, f"{slug}.html", catalog_path.parent)

        src_img = STUDIO_DIR / card_cfg["image"]
        artwork_dst = SITE_CARD_ARTWORKS_DIR / f"{slug}.webp"
        generate_card_artwork_webp(src_img, artwork_dst)
        artwork_url = f"/cards/assets/artworks/{slug}.webp"

        thumb_webp = SITE_THUMBS_DIR / f"{slug}.webp"
        generate_thumbnail(src_img, thumb_webp)
        thumb_url = f"/assets/thumbs/{slug}.webp"

        # Subset per-card CJK font into external cacheable WOFF2
        font_meta = FONT_REGISTRY[font_id]
        font_chars = extract_cjk_chars(single_spec)
        card_font_dst = SITE_CARD_FONTS_DIR / f"{slug}.woff2"
        font_bytes = subset_font_to_woff2(Path(font_meta["file"]), font_chars, card_font_dst)  # type: ignore[arg-type]
        card_font_url = f"/cards/assets/fonts/{slug}.woff2"
        print(f"[OK] {card_font_dst.relative_to(ROOT)} ({len(font_chars)} glyphs, {len(font_bytes) / 1024:.1f} KB)")

        typo_meta = build_typography_meta(single_spec, font_id, font_url=card_font_url)
        ext_card = {
            **card_cfg,
            "image": artwork_url,
            "thumb": thumb_url,
            "typography": typo_meta,
        }
        ext_page = {
            "hint": True,
            "hintText": hint_text,
            "turnOver": True,
            "typography": typo_meta,
            **{k: v for k, v in page_cfg.items() if k != "hintText"},
        }
        out_html = SITE_CARDS_DIR / f"{slug}.html"
        build_external_card_html(
            skill_assets_dir,
            out_html,
            title=str(single_spec["title"]),
            description=str(single_spec["description"]),
            hint=hint_text,
            cards_data=[ext_card],
            page_cfg=ext_page,
            initial_font_family=str(typo_meta["family"]),
            initial_font_url=card_font_url,
            initial_font_stack=str(typo_meta["stack"]),
            poster_url=thumb_url,
            renderer_version=renderer_version,
            canonical_url=f"https://esmorang.dev/cards/{slug}",
            schema_type="CreativeWork",
        )

        if item.get("featured", True):
            showcase_cards.append(ext_card)
            if first_showcase_font is None:
                first_showcase_font = (str(typo_meta["family"]), card_font_url, str(typo_meta["stack"]))
                first_showcase_poster = thumb_url

        manifest_items.append(
            {
                "slug": slug,
                "name": item.get("displayName", card_cfg.get("name", slug)),
                "occasion": item.get("occasion", ""),
                "finishLabel": item.get("finishLabel", ""),
                "summary": item.get("summary", ""),
                "defaultFont": font_id,
                "defaultFoil": (card_cfg.get("foil") or {}).get("colour", "gold"),
                "defaultPaper": card_cfg.get("paper", "cream"),
                "defaultEffects": card_cfg.get("effects", {}),
                "defaultMessage": card_cfg.get("message", ""),
                "defaultSignature": (card_cfg.get("signature") or ["Made with care by", "ESMORANG"])[-1],
                "standaloneUrl": f"/cards/{slug}.html",
                "artworkUrl": artwork_url,
                "thumbnailUrl": thumb_url,
                "featured": bool(item.get("featured", True)),
            }
        )

    if showcase_cards and first_showcase_font:
        showcase_hint = "晃动或移动光标看烫金反光 · 点卡片翻开内页 · 拖动翻背面"
        showcase_page = {
            "hint": True,
            "hintText": showcase_hint,
            "turnOver": True,
            "autoplay": False,
            "lazy": True,
            "typography": showcase_cards[0]["typography"],
        }
        build_external_card_html(
            skill_assets_dir,
            SITE_CARDS_DIR / "showcase.html",
            title=data.get("showcaseTitle", "ESMORANG 3D 互动电子贺卡展厅"),
            description="滑动感受烫金反光，轻点翻开手写祝福，点击底部切换不同主题。",
            hint=showcase_hint,
            cards_data=showcase_cards,
            page_cfg=showcase_page,
            initial_font_family=first_showcase_font[0],
            initial_font_url=first_showcase_font[1],
            initial_font_stack=first_showcase_font[2],
            poster_url=first_showcase_poster,
            renderer_version=renderer_version,
            canonical_url="https://esmorang.dev/cards/showcase",
            schema_type="CollectionPage",
        )

    build_web_font_assets(items)

    manifest = {
        "showcaseUrl": "/cards/showcase.html",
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
    run_make_card(make_card_py, spec, out_html, ROOT, font_id=args.font)


def main() -> None:
    parser = argparse.ArgumentParser(description="ESMORANG 3D 互动电子贺卡自动化构建工具")
    parser.add_argument("--catalog", type=Path, default=DEFAULT_CATALOG, help="批量构建清单 JSON 路径")
    parser.add_argument("--quick", action="store_true", help="快速单卡交付模式")
    parser.add_argument("--slug", default="custom-card", help="快速模式输出文件名标识")
    parser.add_argument("--title", default="", help="页面标题")
    parser.add_argument("--image", default="", help="封面图片路径")
    parser.add_argument("--message", default="", help="贺卡内页祝福语（支持 \\n 换行）")
    parser.add_argument("--sender", default="ESMORANG", help="背面烫金署名")
    parser.add_argument("--font", choices=list(FONT_REGISTRY.keys()), default="lxgw-wenkai", help="贺卡中文字体")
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

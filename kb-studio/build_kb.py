#!/usr/bin/env python3
"""
Build script for ESMORANG 知识宝库 (/kb/).
Zero third-party dependencies — converts kb-studio/posts/*.md into:
  - site/kb/index.html
  - site/kb/<slug>.html
  - site/kb/manifest.json
  - site/kb/search-index.json
  - site/kb/feed.xml
  - syncs /kb/ entries in site/sitemap.xml
"""

from __future__ import annotations

from datetime import datetime, timezone
from email.utils import format_datetime
import html
import json
import re
import shutil
import struct
from pathlib import Path
from xml.sax.saxutils import escape as xml_escape

ROOT = Path(__file__).resolve().parent.parent
POSTS_DIR = ROOT / "kb-studio" / "posts"
ASSETS_SRC_DIR = ROOT / "kb-studio" / "assets"
SITE_DIR = ROOT / "site"
OUT_DIR = SITE_DIR / "kb"
ASSETS_OUT_DIR = OUT_DIR / "assets"
SITEMAP_PATH = SITE_DIR / "sitemap.xml"
RSS_FEED_PATH = OUT_DIR / "feed.xml"
WORKER_SLUGS_PATH = ROOT / "worker" / "kb-views" / "src" / "valid-slugs.js"

SITE_ORIGIN = "https://esmorang.dev"
DEFAULT_OG_IMAGE = "/assets/og-default.png"
DEFAULT_OG_ALT = "ESMORANG · 实践教程、AI 工作流与个人工坊"
RSS_FEED_URL = f"{SITE_ORIGIN}/kb/feed.xml"

STYLE_VERSION = "20261221a"
SCRIPT_VERSION = "20261221a"
KB_VIEWS_API = "https://kb-api.esmorang.dev"
GISCUS_REPO = "ESMORANG/mcs-personal-site"
GISCUS_REPO_ID = "R_kgDOWH6f_A"
GISCUS_CATEGORY = "Announcements"
GISCUS_CATEGORY_ID = "DIC_kwDOWH6f_M4DOBol"
GISCUS_DISCUSSIONS_URL = "https://github.com/ESMORANG/mcs-personal-site/discussions/categories/announcements"
GISCUS_THEME_URL = "https://esmorang.dev/kb/giscus-theme.css"


def parse_frontmatter(raw: str) -> tuple[dict[str, str], str]:
    text = raw.lstrip("\ufeff")
    if not text.startswith("---"):
        return {}, text
    lines = text.splitlines()
    end_idx = None
    for idx in range(1, len(lines)):
        if lines[idx].strip() == "---":
            end_idx = idx
            break
    if end_idx is None:
        return {}, text
    meta: dict[str, str] = {}
    for line in lines[1:end_idx]:
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        meta[k.strip()] = v.strip().strip('"').strip("'")
    body = "\n".join(lines[end_idx + 1 :]).strip()
    return meta, body


def is_safe_url(raw: str, *, allow_http: bool = False, allow_hash: bool = False) -> bool:
    url = raw.strip()
    if not url:
        return False
    # Reject control chars, whitespace, quotes, angle brackets, or protocol-relative //evil.com
    if any(ord(ch) < 32 or ch in ' \t\r\n"\'<>`' for ch in url):
        return False
    if url.startswith("//"):
        return False
    if url.startswith("/"):
        return True
    if allow_hash and url.startswith("#"):
        return True
    if url.startswith("https://"):
        return len(url) > len("https://")
    if allow_http and url.startswith("http://"):
        return len(url) > len("http://")
    return False


def render_inline(text: str) -> str:
    # Strip NUL bytes to avoid sentinel collisions, then extract inline code first
    cleaned = text.replace("\x00", "")
    code_tokens: list[str] = []

    def stash_code(m: re.Match[str]) -> str:
        code_tokens.append(f"<code>{html.escape(m.group(1))}</code>")
        return f"\x00CODE{len(code_tokens) - 1}\x00"

    safe = re.sub(r"`([^`]+)`", stash_code, cleaned)
    safe = html.escape(safe)

    # Images ![alt](url) or ![alt](url "optional caption") — allow only safe relative/https paths
    def replace_image(m: re.Match[str]) -> str:
        alt = m.group(1)
        src = html.unescape(m.group(2).strip())
        title = (m.group(3) or "").strip()
        if is_safe_url(src, allow_http=False, allow_hash=False):
            safe_src = html.escape(src, quote=True)
            caption = f"<figcaption>{title}</figcaption>" if title else ""
            is_icon = bool(re.search(r"-icon\.(?:png|webp|svg|jpe?g)$", src, re.I))
            fig_class = "kb-figure kb-figure-icon" if is_icon else "kb-figure"
            if is_icon:
                img_tag = f'<img src="{safe_src}" alt="{alt}" loading="lazy" />'
            else:
                img_tag = f'<img class="kb-zoomable" src="{safe_src}" alt="{alt}" loading="lazy" tabindex="0" role="button" aria-label="点击放大查看：{alt or "教程截图"}" />'
            return f'<figure class="{fig_class}">{img_tag}{caption}</figure>'
        return alt

    safe = re.sub(r'!\[([^\]]*)\]\(([^\s)]+)(?:\s+&quot;((?:(?!&quot;).)*)&quot;)?\)', replace_image, safe)

    # Links [label](url) — allow only safe schemes/paths (reject protocol-relative //...)
    def replace_link(m: re.Match[str]) -> str:
        label = m.group(1)
        href = html.unescape(m.group(2).strip())
        if is_safe_url(href, allow_http=True, allow_hash=True):
            safe_href = html.escape(href, quote=True)
            attrs = ' target="_blank" rel="noopener noreferrer"' if href.startswith(("https://", "http://")) else ""
            return f'<a href="{safe_href}"{attrs}>{label}</a>'
        return label

    safe = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", replace_link, safe)
    safe = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", safe)
    safe = re.sub(r"\*([^*]+)\*", r"<em>\1</em>", safe)

    for idx, token in enumerate(code_tokens):
        safe = safe.replace(f"\x00CODE{idx}\x00", token)
    return safe


def slugify_heading(text: str, used: set[str]) -> str:
    base = re.sub(r"[^\w\u4e00-\u9fff-]+", "-", text.strip().lower()).strip("-")
    if not base:
        base = "section"
    candidate = base
    n = 2
    while candidate in used:
        candidate = f"{base}-{n}"
        n += 1
    used.add(candidate)
    return candidate


def markdown_to_html(md: str) -> tuple[str, list[dict[str, object]]]:
    lines = md.splitlines()
    out: list[str] = []
    toc: list[dict[str, object]] = []
    used_ids: set[str] = set()
    i = 0
    n = len(lines)

    while i < n:
        line = lines[i]
        stripped = line.strip()

        if not stripped:
            i += 1
            continue

        # Fenced code block
        if stripped.startswith("```"):
            lang = stripped[3:].strip()
            code_lines: list[str] = []
            i += 1
            while i < n and not lines[i].strip().startswith("```"):
                code_lines.append(lines[i])
                i += 1
            if i < n:
                i += 1
            code_escaped = html.escape("\n".join(code_lines))
            lang_label = html.escape(lang or "text")
            out.append(
                f'<div class="code-block-wrap">'
                f'<div class="code-block-head"><span>{lang_label}</span>'
                f'<button type="button" class="btn-copy-code">复制代码</button></div>'
                f'<pre><code>{code_escaped}</code></pre></div>'
            )
            continue

        # Headings
        hm = re.match(r"^(#{2,4})\s+(.+)$", stripped)
        if hm:
            level = len(hm.group(1))
            raw_title = hm.group(2).strip()
            hid = slugify_heading(raw_title, used_ids)
            if level in (2, 3):
                toc.append({"level": level, "id": hid, "text": raw_title})
            out.append(f'<h{level} id="{html.escape(hid, quote=True)}">{render_inline(raw_title)}</h{level}>')
            i += 1
            continue

        # Horizontal rule
        if re.match(r"^[-*_]{3,}$", stripped):
            out.append("<hr />")
            i += 1
            continue

        # Blockquote
        if stripped.startswith(">"):
            quote_lines: list[str] = []
            while i < n and lines[i].strip().startswith(">"):
                quote_lines.append(lines[i].strip().lstrip(">").strip())
                i += 1
            out.append(f"<blockquote><p>{'<br />'.join(render_inline(q) for q in quote_lines)}</p></blockquote>")
            continue

        # Unordered list
        if re.match(r"^[-*]\s+", stripped):
            items: list[str] = []
            while i < n and re.match(r"^\s*[-*]\s+", lines[i]):
                item_text = re.sub(r"^\s*[-*]\s+", "", lines[i]).strip()
                items.append(f"<li>{render_inline(item_text)}</li>")
                i += 1
            out.append("<ul>" + "".join(items) + "</ul>")
            continue

        # Ordered list (supports indented bullet sub-items nicely)
        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and (re.match(r"^\d+\.\s+", lines[i].strip()) or re.match(r"^\s{2,}[-*]\s+", lines[i])):
                if re.match(r"^\d+\.\s+", lines[i].strip()):
                    item_text = re.sub(r"^\d+\.\s+", "", lines[i].strip())
                    items.append(f"<li>{render_inline(item_text)}")
                    i += 1
                    sub_items: list[str] = []
                    while i < n and re.match(r"^\s{2,}[-*]\s+", lines[i]):
                        sub_txt = re.sub(r"^\s*[-*]\s+", "", lines[i]).strip()
                        sub_items.append(f"<li>{render_inline(sub_txt)}</li>")
                        i += 1
                    if sub_items:
                        items[-1] += "<ul>" + "".join(sub_items) + "</ul>"
                    items[-1] += "</li>"
                else:
                    i += 1
            out.append("<ol>" + "".join(items) + "</ol>")
            continue

        # Markdown table (header | separator | rows)
        if "|" in stripped and i + 1 < n and re.match(r"^\s*\|?[\s:-]+\|[\s|:-]*$", lines[i + 1].strip()):
            def split_cells(row_line: str) -> list[str]:
                row = row_line.strip().strip("|")
                return [c.strip() for c in row.split("|")]

            headers = split_cells(lines[i])
            header_labels = [re.sub(r"[`*_]", "", h).strip() for h in headers]
            i += 2
            body_rows: list[list[str]] = []
            while i < n and lines[i].strip() and "|" in lines[i]:
                body_rows.append(split_cells(lines[i]))
                i += 1
            thead = "<thead><tr>" + "".join(f"<th>{render_inline(h)}</th>" for h in headers) + "</tr></thead>"
            tbody_rows = []
            for r in body_rows:
                cells = []
                for col_idx, c in enumerate(r):
                    label = header_labels[col_idx] if col_idx < len(header_labels) else ""
                    label_attr = f' data-label="{html.escape(label, quote=True)}"' if label else ""
                    cells.append(f"<td{label_attr}>{render_inline(c)}</td>")
                tbody_rows.append("<tr>" + "".join(cells) + "</tr>")
            out.append(f'<div class="kb-table-wrap"><table data-cols="{len(headers)}">{thead}<tbody>{"".join(tbody_rows)}</tbody></table></div>')
            continue

        # Standalone image line
        img_m = re.fullmatch(r"!\[([^\]]*)\]\(([^)]+)\)", stripped)
        if img_m:
            out.append(render_inline(stripped))
            i += 1
            continue

        # Paragraph
        para_lines: list[str] = []
        while i < n and lines[i].strip() and not re.match(r"^(#{2,4}\s+|```|>|[-*]\s+|\d+\.\s+|[-*_]{3,}$)", lines[i].strip()):
            para_lines.append(lines[i].strip())
            i += 1
        out.append(f"<p>{render_inline(' '.join(para_lines))}</p>")

    return "\n".join(out), toc


def extract_plain_text(md: str) -> str:
    """Extract clean searchable body text from Markdown (titles, prose, tables, key commands)."""
    lines: list[str] = []
    for raw_line in md.splitlines():
        s = raw_line.strip()
        if not s:
            continue
        if s.startswith("```"):
            continue
        if re.match(r"^[-*_]{3,}$", s):
            continue
        if re.match(r"^\|?[\s:-]+\|[\s|:-]*$", s):
            continue
        # Image: keep alt text and optional caption, drop URL
        s = re.sub(r'!\[([^\]]*)\]\([^\s)]+(?:\s+"([^"]*)")?\)', r" \1 \2 ", s)
        # Link: keep label, drop URL
        s = re.sub(r"\[([^\]]+)\]\([^)]+\)", r" \1 ", s)
        # Strip heading / blockquote / list / table / emphasis markers
        s = re.sub(r"^#{1,6}\s+", "", s)
        s = re.sub(r"^>\s*", "", s)
        s = re.sub(r"^(?:[-*]|\d+\.)\s+", "", s)
        s = s.replace("|", " ")
        s = re.sub(r"[`*_~]+", "", s)
        s = re.sub(r"<[^>]+>", " ", s)
        s = re.sub(r"\s+", " ", s).strip()
        if s:
            lines.append(s)
    return " ".join(lines)


def get_raster_image_size(path: Path) -> tuple[int, int] | None:
    """Read width/height for PNG or JPEG without third-party libraries."""
    if not path.is_file():
        return None
    data = path.read_bytes()
    if data[:8] == b"\x89PNG\r\n\x1a\n" and len(data) >= 24:
        w, h = struct.unpack(">II", data[16:24])
        return (w, h) if w > 0 and h > 0 else None
    if data[:2] == b"\xff\xd8":
        i = 2
        n = len(data)
        while i + 9 < n:
            if data[i] != 0xFF:
                i += 1
                continue
            while i < n and data[i] == 0xFF:
                i += 1
            if i >= n:
                break
            marker = data[i]
            i += 1
            if marker in (0xD8, 0xD9):
                continue
            if i + 2 > n:
                break
            seg_len = struct.unpack(">H", data[i : i + 2])[0]
            if seg_len < 2 or i + seg_len > n:
                break
            if marker in (0xC0, 0xC1, 0xC2, 0xC3, 0xC5, 0xC6, 0xC7, 0xC9, 0xCA, 0xCB, 0xCD, 0xCE, 0xCF):
                if i + 7 <= n:
                    h, w = struct.unpack(">HH", data[i + 3 : i + 7])
                    return (w, h) if w > 0 and h > 0 else None
            i += seg_len
    return None


def pick_cover_image(body: str, fallback_alt: str) -> tuple[str, str, tuple[int, int] | None]:
    """Select the first local raster image from a Markdown post for og:image / TechArticle.image."""
    for m in re.finditer(r'!\[([^\]]*)\]\(([^\s)]+)(?:\s+"[^"]*")?\)', body):
        alt = m.group(1).strip()
        src = m.group(2).strip()
        if not src.startswith("/") or src.startswith("//"):
            continue
        if not re.search(r"\.(?:png|jpe?g)$", src, re.I):
            continue
        if re.search(r"-icon\.(?:png|jpe?g)$", src, re.I):
            continue
        asset_path = SITE_DIR / src.lstrip("/")
        if asset_path.is_file():
            return src, (alt or fallback_alt), get_raster_image_size(asset_path)
    default_path = SITE_DIR / DEFAULT_OG_IMAGE.lstrip("/")
    return DEFAULT_OG_IMAGE, DEFAULT_OG_ALT, get_raster_image_size(default_path)


def safe_json_ld(payload: dict[str, object]) -> str:
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    return raw.replace("</", "<\\/")


def format_rfc2822_date(date_str: str) -> str:
    try:
        dt = datetime.strptime(date_str.strip(), "%Y-%m-%d").replace(tzinfo=timezone.utc)
    except ValueError:
        dt = datetime(2026, 12, 14, tzinfo=timezone.utc)
    return format_datetime(dt, usegmt=True)


def write_rss_feed(posts: list[dict[str, object]]) -> None:
    latest_updated = max((str(p["updated"]) for p in posts), default="2026-12-21")
    items_xml: list[str] = []
    for p in posts:
        link = f"{SITE_ORIGIN}{p['url']}"
        items_xml.append(
            "    <item>\n"
            f"      <title>{xml_escape(str(p['title']))}</title>\n"
            f"      <link>{xml_escape(link)}</link>\n"
            f"      <guid isPermaLink=\"true\">{xml_escape(link)}</guid>\n"
            f"      <pubDate>{format_rfc2822_date(str(p['date']))}</pubDate>\n"
            f"      <category>{xml_escape(str(p['category']))}</category>\n"
            f"      <description>{xml_escape(str(p['summary'] or p['title']))}</description>\n"
            "    </item>"
        )
    rss = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">\n'
        "  <channel>\n"
        "    <title>ESMORANG 知识宝库</title>\n"
        f"    <link>{SITE_ORIGIN}/kb/</link>\n"
        "    <description>ESMORANG 亲手跑通的实践教程与踩坑笔记，涵盖 AI 工作流、开源工具与机器人工程。</description>\n"
        "    <language>zh-CN</language>\n"
        f"    <lastBuildDate>{format_rfc2822_date(latest_updated)}</lastBuildDate>\n"
        f'    <atom:link href="{RSS_FEED_URL}" rel="self" type="application/rss+xml" />\n'
        + "\n".join(items_xml)
        + "\n  </channel>\n</rss>\n"
    )
    RSS_FEED_PATH.write_text(rss, encoding="utf-8")


def sync_sitemap_kb_entries(posts: list[dict[str, object]]) -> None:
    if not SITEMAP_PATH.is_file():
        return
    raw = SITEMAP_PATH.read_text(encoding="utf-8")
    url_blocks = re.findall(r"  <url>\s*.*?\s*</url>", raw, flags=re.S)
    if not url_blocks:
        return
    latest_updated = max((str(p["updated"]) for p in posts), default="2026-12-21")
    kb_blocks = [
        "  <url>\n"
        f"    <loc>{SITE_ORIGIN}/kb/</loc>\n"
        f"    <lastmod>{latest_updated}</lastmod>\n"
        "    <priority>0.9</priority>\n"
        "  </url>"
    ]
    for p in posts:
        prio = "0.8" if p["slug"] == "welcome-and-roadmap" else "0.9"
        kb_blocks.append(
            "  <url>\n"
            f"    <loc>{SITE_ORIGIN}{p['url']}</loc>\n"
            f"    <lastmod>{p['updated']}</lastmod>\n"
            f"    <priority>{prio}</priority>\n"
            "  </url>"
        )

    merged: list[str] = []
    inserted = False
    for block in url_blocks:
        loc_m = re.search(r"<loc>(.*?)</loc>", block)
        loc = loc_m.group(1).strip() if loc_m else ""
        if loc.startswith(f"{SITE_ORIGIN}/kb/"):
            if not inserted:
                merged.extend(kb_blocks)
                inserted = True
            continue
        merged.append(block)
    if not inserted:
        merged.extend(kb_blocks)

    out = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        + "\n".join(merged)
        + "\n</urlset>\n"
    )
    SITEMAP_PATH.write_text(out, encoding="utf-8")


def render_shell(
    title: str,
    description: str,
    canonical: str,
    body_html: str,
    *,
    page_kind: str = "index",
    og_image: str = f"{SITE_ORIGIN}{DEFAULT_OG_IMAGE}",
    og_image_alt: str = DEFAULT_OG_ALT,
    og_image_size: tuple[int, int] | None = None,
    keywords: list[str] | None = None,
    article_meta: dict[str, object] | None = None,
    json_ld: dict[str, object] | None = None,
) -> str:
    if page_kind == "article":
        csp = (
            "default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; "
            "img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline' https://giscus.app; "
            "font-src 'self' data:; "
            "script-src 'self' https://static.cloudflareinsights.com https://giscus.app; "
            "frame-src https://giscus.app; "
            f"connect-src 'self' {KB_VIEWS_API};"
        )
    else:
        csp = (
            "default-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'; "
            "img-src 'self' data: blob:; "
            "style-src 'self' 'unsafe-inline'; "
            "font-src 'self' data:; "
            "script-src 'self' https://static.cloudflareinsights.com; "
            f"connect-src 'self' {KB_VIEWS_API};"
        )
    og_type = "article" if page_kind == "article" else "website"
    extra_meta: list[str] = [
        '  <meta name="author" content="ESMORANG" />',
        '  <meta name="applicable-device" content="pc,mobile" />',
    ]
    if keywords:
        extra_meta.append(f'  <meta name="keywords" content="{html.escape(", ".join(keywords))}" />')
    og_extra: list[str] = [
        '  <meta property="og:site_name" content="ESMORANG" />',
        '  <meta property="og:locale" content="zh_CN" />',
        f'  <meta property="og:image" content="{html.escape(og_image)}" />',
        f'  <meta property="og:image:alt" content="{html.escape(og_image_alt)}" />',
    ]
    if og_image_size:
        og_extra.append(f'  <meta property="og:image:width" content="{og_image_size[0]}" />')
        og_extra.append(f'  <meta property="og:image:height" content="{og_image_size[1]}" />')
    if page_kind == "article" and article_meta:
        og_extra.append(f'  <meta property="article:published_time" content="{html.escape(str(article_meta["date"]))}" />')
        og_extra.append(f'  <meta property="article:modified_time" content="{html.escape(str(article_meta["updated"]))}" />')
        og_extra.append(f'  <meta property="article:section" content="{html.escape(str(article_meta["category"]))}" />')
        for tag in article_meta.get("tags", []):
            og_extra.append(f'  <meta property="article:tag" content="{html.escape(str(tag))}" />')
    tw_meta = "\n".join([
        '  <meta name="twitter:card" content="summary_large_image" />',
        f'  <meta name="twitter:title" content="{html.escape(title)}" />',
        f'  <meta name="twitter:description" content="{html.escape(description)}" />',
        f'  <meta name="twitter:image" content="{html.escape(og_image)}" />',
        f'  <meta name="twitter:image:alt" content="{html.escape(og_image_alt)}" />',
    ])
    ld_block = f'\n  <script type="application/ld+json">{safe_json_ld(json_ld)}</script>' if json_ld else ""
    extra_meta_str = "\n".join(extra_meta)
    og_extra_str = "\n".join(og_extra)
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta http-equiv="Content-Security-Policy" content="{csp}" />
  <title>{html.escape(title)}</title>
  <meta name="description" content="{html.escape(description)}" />
{extra_meta_str}
  <link rel="canonical" href="{html.escape(canonical)}" />
  <link rel="alternate" type="application/rss+xml" title="ESMORANG 知识宝库" href="{RSS_FEED_URL}" />
  <meta property="og:type" content="{og_type}" />
  <meta property="og:url" content="{html.escape(canonical)}" />
  <meta property="og:title" content="{html.escape(title)}" />
  <meta property="og:description" content="{html.escape(description)}" />
{og_extra_str}
{tw_meta}{ld_block}
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/styles.css?v={STYLE_VERSION}" />
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="/" aria-label="ESMORANG 首页">
        <img class="brand-logo" src="/assets/logo.svg" alt="" width="32" height="32" />
        <span class="brand-mark">ESMORANG</span>
      </a>
      <nav class="site-nav" aria-label="主导航">
        <a href="/">首页</a>
        <a href="/kb/" class="is-current" aria-current="page">知识宝库</a>
        <a href="/workshop/">个人工坊</a>
        <a href="/profile/">个人资料</a>
      </nav>
      <button type="button" class="site-search-trigger" data-site-search-open aria-label="站内搜索教程">
        <svg class="site-search-icon" viewBox="0 0 20 20" width="15" height="15" fill="none" aria-hidden="true">
          <circle cx="9" cy="9" r="6" stroke="currentColor" stroke-width="1.8" />
          <path d="M13.6 13.6L17.5 17.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </svg>
        <span class="site-search-label">搜索</span>
        <kbd class="site-search-kbd">/</kbd>
      </button>
    </div>
  </header>

  {body_html}

  <footer class="site-footer">
    <div class="container footer-inner">
      <p>ESMORANG · 机器人工程、AI 工作流与个人工坊</p>
    </div>
  </footer>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script src="/app.js?v={SCRIPT_VERSION}"></script>
  <script src="/kb/kb.js?v={SCRIPT_VERSION}"></script>
</body>
</html>
"""


def build() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if ASSETS_SRC_DIR.exists():
        ASSETS_OUT_DIR.mkdir(parents=True, exist_ok=True)
        for asset in ASSETS_SRC_DIR.rglob("*"):
            if asset.is_file():
                rel = asset.relative_to(ASSETS_SRC_DIR)
                dest = ASSETS_OUT_DIR / rel
                dest.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(asset, dest)
    md_files = sorted(POSTS_DIR.glob("*.md"))
    posts: list[dict[str, object]] = []

    for md_path in md_files:
        raw = md_path.read_text(encoding="utf-8")
        meta, body = parse_frontmatter(raw)
        slug = meta.get("slug") or re.sub(r"^\d+-", "", md_path.stem)
        if not re.fullmatch(r"[a-z0-9-]+", slug):
            raise ValueError(f"Invalid slug '{slug}' in {md_path.name}; use lowercase letters, digits, hyphens")
        title = meta.get("title") or slug
        category = meta.get("category") or "实践教程"
        tags = [t.strip() for t in meta.get("tags", "").split(",") if t.strip()]
        date = meta.get("date") or "2026-12-14"
        updated = meta.get("updated") or date
        summary = meta.get("summary") or ""
        status = meta.get("status") or "已发布"
        body_html, toc = markdown_to_html(body)
        plain_body = extract_plain_text(body)
        cover_path, cover_alt, cover_size = pick_cover_image(body, title)

        posts.append(
            {
                "slug": slug,
                "title": title,
                "category": category,
                "tags": tags,
                "date": date,
                "updated": updated,
                "summary": summary,
                "status": status,
                "url": f"/kb/{slug}",
                "coverPath": cover_path,
                "coverAlt": cover_alt,
                "coverSize": cover_size,
                "bodyHtml": body_html,
                "plainBody": plain_body,
                "toc": toc,
            }
        )

    # Sort newest first
    posts.sort(key=lambda p: (str(p["date"]), str(p["slug"])), reverse=True)

    # Render individual post pages
    for idx, post in enumerate(posts):
        toc_items = post["toc"]
        toc_html = ""
        if toc_items:
            links = "".join(
                f'<li class="toc-l{it["level"]}"><a href="#{it["id"]}">{html.escape(str(it["text"]))}</a></li>'
                for it in toc_items
            )
            toc_html = f'<aside class="kb-toc" aria-label="文章目录"><h3>本篇目录</h3><ul>{links}</ul></aside>'

        tags_html = "".join(f'<span class="kb-tag">#{html.escape(t)}</span>' for t in post["tags"])
        prev_link = (
            f'<a class="btn btn-secondary btn-sm" href="{posts[idx + 1]["url"]}">← 上一篇：{html.escape(str(posts[idx + 1]["title"]))}</a>'
            if idx + 1 < len(posts)
            else ""
        )
        next_link = (
            f'<a class="btn btn-secondary btn-sm" href="{posts[idx - 1]["url"]}">下一篇：{html.escape(str(posts[idx - 1]["title"]))} →</a>'
            if idx - 1 >= 0
            else ""
        )

        article_body = f"""<main data-kb-article-slug="{html.escape(str(post["slug"]))}">
    <section class="page-intro">
      <div class="container">
        <p class="kb-breadcrumb"><a href="/kb/">← 返回知识宝库</a> / <span>{html.escape(str(post["category"]))}</span></p>
        <h1>{html.escape(str(post["title"]))}</h1>
        <p class="page-lead">{html.escape(str(post["summary"]))}</p>
        <div class="kb-meta-bar">
          <span>发布：{html.escape(str(post["date"]))}</span>
          <span>更新：{html.escape(str(post["updated"]))}</span>
          <span>状态：{html.escape(str(post["status"]))}</span>
          <span class="kb-meta-views" data-kb-article-views="{html.escape(str(post["slug"]))}" hidden></span>
          <div class="kb-tag-list">{tags_html}</div>
        </div>
      </div>
    </section>

    <section class="section kb-article-section">
      <div class="container kb-article-layout">
        <div class="kb-article-main">
          <article class="kb-prose">
            {post["bodyHtml"]}
            <nav class="kb-pager" aria-label="文章翻页">
              {prev_link}
              <a class="btn btn-secondary btn-sm" href="/kb/">全部教程</a>
              {next_link}
            </nav>
          </article>

          <section
            id="kb-comments"
            class="kb-comments"
            aria-labelledby="kb-comments-title"
            data-giscus-repo="{GISCUS_REPO}"
            data-giscus-repo-id="{GISCUS_REPO_ID}"
            data-giscus-category="{GISCUS_CATEGORY}"
            data-giscus-category-id="{GISCUS_CATEGORY_ID}"
            data-giscus-mapping="specific"
            data-giscus-term="kb/{html.escape(str(post["slug"]))}"
            data-giscus-theme="{GISCUS_THEME_URL}"
            data-giscus-lang="zh-CN"
            data-discussions-url="{GISCUS_DISCUSSIONS_URL}"
          >
            <div class="kb-comments-head">
              <h2 id="kb-comments-title">评论区</h2>
              <a class="text-link kb-comments-ext" href="{GISCUS_DISCUSSIONS_URL}" target="_blank" rel="noopener noreferrer">GitHub Discussions →</a>
            </div>
            <div id="kb-giscus-mount" class="giscus"></div>
            <div id="kb-comments-fallback" class="kb-comments-fallback" hidden>
              <a class="btn btn-secondary btn-sm" href="{GISCUS_DISCUSSIONS_URL}" target="_blank" rel="noopener noreferrer">前往 GitHub Discussions 参与讨论</a>
            </div>
          </section>
        </div>
        {toc_html}
      </div>
    </section>
  </main>"""

        canonical_url = f"{SITE_ORIGIN}{post['url']}"
        og_image_url = f"{SITE_ORIGIN}{post['coverPath']}"
        article_ld: dict[str, object] = {
            "@context": "https://schema.org",
            "@graph": [
                {
                    "@type": "TechArticle",
                    "@id": f"{canonical_url}#article",
                    "headline": str(post["title"]),
                    "description": str(post["summary"] or post["title"]),
                    "url": canonical_url,
                    "mainEntityOfPage": {"@type": "WebPage", "@id": canonical_url},
                    "image": og_image_url,
                    "datePublished": str(post["date"]),
                    "dateModified": str(post["updated"]),
                    "inLanguage": "zh-CN",
                    "articleSection": str(post["category"]),
                    "keywords": ", ".join(post["tags"]),
                    "author": {
                        "@type": "Person",
                        "name": "ESMORANG",
                        "alternateName": "莫让",
                        "url": f"{SITE_ORIGIN}/profile/",
                    },
                    "publisher": {
                        "@type": "Organization",
                        "name": "ESMORANG",
                        "url": f"{SITE_ORIGIN}/",
                        "logo": {
                            "@type": "ImageObject",
                            "url": f"{SITE_ORIGIN}{DEFAULT_OG_IMAGE}",
                        },
                    },
                    "isPartOf": {
                        "@type": "WebSite",
                        "name": "ESMORANG",
                        "url": f"{SITE_ORIGIN}/",
                    },
                },
                {
                    "@type": "BreadcrumbList",
                    "itemListElement": [
                        {"@type": "ListItem", "position": 1, "name": "首页", "item": f"{SITE_ORIGIN}/"},
                        {"@type": "ListItem", "position": 2, "name": "知识宝库", "item": f"{SITE_ORIGIN}/kb/"},
                        {"@type": "ListItem", "position": 3, "name": str(post["title"]), "item": canonical_url},
                    ],
                },
            ],
        }
        page_html = render_shell(
            title=f"{post['title']} · 知识宝库 · ESMORANG",
            description=str(post["summary"] or post["title"]),
            canonical=canonical_url,
            body_html=article_body,
            page_kind="article",
            og_image=og_image_url,
            og_image_alt=str(post["coverAlt"]),
            og_image_size=post["coverSize"],  # type: ignore[arg-type]
            keywords=list(post["tags"]),  # type: ignore[arg-type]
            article_meta={
                "date": post["date"],
                "updated": post["updated"],
                "category": post["category"],
                "tags": post["tags"],
            },
            json_ld=article_ld,
        )
        (OUT_DIR / f"{post['slug']}.html").write_text(page_html, encoding="utf-8")

    # Build category filter buttons + popular list + cards for index page
    categories = sorted({str(p["category"]) for p in posts})
    cat_buttons = '<button type="button" class="tab-btn is-active" data-kb-cat="all">全部专题</button>' + "".join(
        f'<button type="button" class="tab-btn" data-kb-cat="{html.escape(c)}">{html.escape(c)}</button>'
        for c in categories
    )

    popular_items_html = []
    for rank_idx, p in enumerate(posts[:5], start=1):
        popular_items_html.append(
            f"""<li class="kb-popular-item" data-kb-pop-slug="{html.escape(str(p['slug']))}">
              <span class="kb-popular-rank">{rank_idx:02d}</span>
              <a class="kb-popular-link" href="{p['url']}">{html.escape(str(p['title']))}</a>
              <span class="kb-popular-views" data-kb-pop-views="{html.escape(str(p['slug']))}"></span>
            </li>"""
        )

    cards_html = []
    for p in posts:
        tags_str = " ".join(p["tags"])
        tags_badges = "".join(f'<span class="kb-tag">#{html.escape(t)}</span>' for t in p["tags"])
        search_hay = f"{p['title']} {p['summary']} {p['category']} {tags_str}".lower()
        cards_html.append(
            f"""<article class="kb-card" data-kb-slug="{html.escape(str(p['slug']))}" data-kb-category="{html.escape(str(p['category']))}" data-kb-search="{html.escape(search_hay)}">
            <div class="kb-card-top">
              <span class="kb-cat-badge">{html.escape(str(p['category']))}</span>
              <div class="kb-card-meta">
                <span class="kb-views-badge" data-kb-views="{html.escape(str(p['slug']))}" hidden></span>
                <span class="kb-date">{html.escape(str(p['date']))}</span>
              </div>
            </div>
            <h2><a href="{p['url']}">{html.escape(str(p['title']))}</a></h2>
            <p>{html.escape(str(p['summary']))}</p>
            <p class="kb-match-snippet" hidden></p>
            <div class="kb-card-footer">
              <div class="kb-tag-list">{tags_badges}</div>
              <a class="text-link" href="{p['url']}">阅读全文 →</a>
            </div>
          </article>"""
        )

    index_body = f"""<main>
    <section class="page-intro">
      <div class="container">
        <h1>ESMORANG 知识宝库</h1>
        <p class="page-lead">
          亲手跑通的实操教程与踩坑笔记。
        </p>
      </div>
    </section>

    <section class="section kb-list-section">
      <div class="container">
        <section id="kb-popular" class="kb-popular-panel" aria-labelledby="kb-popular-heading">
          <div class="kb-popular-head">
            <h2 id="kb-popular-heading">热门文章</h2>
          </div>
          <ol id="kb-popular-list" class="kb-popular-list">
            {''.join(popular_items_html)}
          </ol>
        </section>

        <div class="kb-toolbar">
          <div class="kb-filter-bar" id="kb-filter-bar" role="group" aria-label="按分类筛选教程">
            {cat_buttons}
          </div>
          <label class="kb-search-box">
            <span class="sr-only-select">搜索教程</span>
            <input id="kb-search-input" type="search" placeholder="搜索教程标题或正文（如：Gitleaks、Clash、降AIGC）" aria-label="搜索知识宝库教程标题和正文" />
          </label>
        </div>

        <div id="kb-grid" class="kb-grid" aria-live="polite">
          {''.join(cards_html)}
        </div>
        <p id="kb-empty-state" class="kb-empty-state" hidden>没有匹配到相关教程，换个关键词试试。</p>
      </div>
    </section>
  </main>"""

    default_og_size = get_raster_image_size(SITE_DIR / DEFAULT_OG_IMAGE.lstrip("/"))
    index_ld: dict[str, object] = {
        "@context": "https://schema.org",
        "@graph": [
            {
                "@type": "CollectionPage",
                "@id": f"{SITE_ORIGIN}/kb/#collection",
                "url": f"{SITE_ORIGIN}/kb/",
                "name": "ESMORANG 知识宝库",
                "description": "ESMORANG 知识宝库：分享亲手验证过的实践教程，涵盖 AI 工作流、开源工具与机器人工程笔记。",
                "inLanguage": "zh-CN",
                "isPartOf": {"@type": "WebSite", "name": "ESMORANG", "url": f"{SITE_ORIGIN}/"},
                "mainEntity": {
                    "@type": "ItemList",
                    "itemListElement": [
                        {
                            "@type": "ListItem",
                            "position": i,
                            "name": str(p["title"]),
                            "url": f"{SITE_ORIGIN}{p['url']}",
                        }
                        for i, p in enumerate(posts, start=1)
                    ],
                },
            },
            {
                "@type": "BreadcrumbList",
                "itemListElement": [
                    {"@type": "ListItem", "position": 1, "name": "首页", "item": f"{SITE_ORIGIN}/"},
                    {"@type": "ListItem", "position": 2, "name": "知识宝库", "item": f"{SITE_ORIGIN}/kb/"},
                ],
            },
        ],
    }
    index_html = render_shell(
        title="知识宝库 · 实践教程与折腾记录 · ESMORANG",
        description="ESMORANG 知识宝库：分享亲手验证过的实践教程，涵盖 AI 工作流、开源工具与机器人工程笔记。",
        canonical=f"{SITE_ORIGIN}/kb/",
        body_html=index_body,
        page_kind="index",
        og_image=f"{SITE_ORIGIN}{DEFAULT_OG_IMAGE}",
        og_image_alt=DEFAULT_OG_ALT,
        og_image_size=default_og_size,
        json_ld=index_ld,
    )
    (OUT_DIR / "index.html").write_text(index_html, encoding="utf-8")

    # Manifest JSON
    manifest = {
        "count": len(posts),
        "categories": categories,
        "posts": [
            {
                "slug": p["slug"],
                "title": p["title"],
                "category": p["category"],
                "tags": p["tags"],
                "date": p["date"],
                "updated": p["updated"],
                "summary": p["summary"],
                "status": p["status"],
                "url": p["url"],
            }
            for p in posts
        ],
    }
    (OUT_DIR / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    # Full-text Search Index JSON (titles, headings, tags, summary, and full body text)
    search_index = {
        "count": len(posts),
        "posts": [
            {
                "slug": p["slug"],
                "title": p["title"],
                "category": p["category"],
                "tags": p["tags"],
                "date": p["date"],
                "summary": p["summary"],
                "url": p["url"],
                "headings": [str(h["text"]) for h in p["toc"]],
                "body": p["plainBody"],
            }
            for p in posts
        ],
    }
    (OUT_DIR / "search-index.json").write_text(
        json.dumps(search_index, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )

    # Keep Cloudflare Worker slug whitelist, RSS feed, and sitemap.xml synchronized automatically
    if WORKER_SLUGS_PATH.parent.exists():
        slug_lines = ",\n".join(f'  "{p["slug"]}"' for p in posts)
        WORKER_SLUGS_PATH.write_text(
            "// Auto-synced by kb-studio/build_kb.py from kb-studio/posts/*.md\n"
            f"export const VALID_SLUGS = [\n{slug_lines},\n];\n",
            encoding="utf-8",
        )
    write_rss_feed(posts)
    sync_sitemap_kb_entries(posts)

    print(f"Built {len(posts)} Knowledge Vault post(s) -> {OUT_DIR}")


if __name__ == "__main__":
    build()

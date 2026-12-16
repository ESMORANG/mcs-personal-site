#!/usr/bin/env node
/**
 * Cloudflare Pages 迁移前后全站验收脚本（零第三方依赖）
 *
 * 切换前（预览域验收）：
 *   node scripts/verify-pages-migration.mjs --base https://<project>.pages.dev
 *
 * 切换后（线上正式域 + www 重定向 + 子域完整性验收）：
 *   node scripts/verify-pages-migration.mjs --base https://esmorang.dev --production
 */

import { pathToFileURL } from "node:url";

export const PAGE_CHECKS = [
  { path: "/", expectText: "ESMORANG" },
  { path: "/kb/", expectText: "知识宝库" },
  { path: "/kb/welcome-and-roadmap.html", expectText: "知识宝库" },
  { path: "/kb/static-residential-ip-guide.html", expectText: "静态住宅" },
  { path: "/kb/xuelian-pro-guide.html", expectText: "雪莲Pro" },
  { path: "/workshop/", expectText: "个人工坊" },
  { path: "/workshop/gemini-3m/", expectText: "2864096130" },
  { path: "/workshop/christmas-tree/", expectText: "圣诞" },
  { path: "/profile/", expectText: "个人资料" },
  { path: "/shop/", expectText: "个人工坊" },
  { path: "/tree.html", expectText: "圣诞树" },
  { path: "/cards/showcase.html", expectText: "greeting-card.js" },
  { path: "/cards/christmas-vintage.html", expectText: "greeting-card.js" },
  { path: "/cards/starry-birthday.html", expectText: "greeting-card.js" },
  { path: "/cards/spring-sakura.html", expectText: "greeting-card.js" },
  { path: "/cards/seaside-sunset.html", expectText: "greeting-card.js" },
  { path: "/cards/forest-botanical.html", expectText: "greeting-card.js" },
  { path: "/cards/newyear-red-gold.html", expectText: "greeting-card.js" },
  { path: "/robots.txt", expectText: "Sitemap:" },
  { path: "/sitemap.xml", expectText: "<urlset" },
];

export const CACHE_CHECKS = [
  { path: "/", label: "HTML 首页", expectCache: ["max-age=0", "must-revalidate"] },
  { path: "/workshop/", label: "HTML 工坊页", expectCache: ["max-age=0", "must-revalidate"] },
  { path: "/vendor/three.module.min.js", label: "Three.js 引擎", expectCache: ["max-age=31536000", "immutable"] },
  { path: "/cards/assets/greeting-card.js?v=879ee8eb", label: "3D 贺卡运行库", expectCache: ["max-age=31536000", "immutable"] },
  { path: "/assets/fonts/preview/lxgw-wenkai.woff2", label: "预览字体 WOFF2", expectCache: ["max-age=31536000", "immutable"] },
  { path: "/cards/assets/fonts/caveat-latin.woff2", label: "贺卡字体 WOFF2", expectCache: ["max-age=31536000", "immutable"] },
  { path: "/cards/assets/artworks/christmas-vintage.webp", label: "贺卡高清原画", expectCache: ["max-age=2592000"] },
  { path: "/assets/thumbs/christmas-vintage.webp", label: "贺卡缩略图", expectCache: ["max-age=2592000"] },
  { path: "/assets/logo.svg", label: "站点 Logo", expectCache: ["max-age=2592000"] },
  { path: "/styles.css?v=20261215a", label: "主样式表", expectCache: ["max-age=604800"] },
  { path: "/shop.js?v=20261215b", label: "工坊定制脚本", expectCache: ["max-age=604800"] },
  { path: "/app.js", label: "通用交互脚本", expectCache: ["max-age=3600"] },
  { path: "/assets/fonts/fonts.json", label: "字体清单 JSON", expectCache: ["max-age=300"] },
  { path: "/cards/manifest.json", label: "贺卡清单 JSON", expectCache: ["max-age=300"] },
  { path: "/kb/manifest.json", label: "知识库清单 JSON", expectCache: ["max-age=300"] },
];

export const SUBDOMAIN_CHECKS = [
  {
    name: "www -> apex 301 重定向",
    url: "https://www.esmorang.dev/",
    redirect: "manual",
    validate: (res) => {
      const loc = res.headers.get("location") || "";
      const okStatus = res.status === 301 || res.status === 308;
      const okLoc = loc === "https://esmorang.dev/" || loc === "https://esmorang.dev";
      return okStatus && okLoc
        ? { ok: true, detail: `HTTP ${res.status} -> ${loc}` }
        : { ok: false, detail: `期望 301/308 -> https://esmorang.dev/，实测 HTTP ${res.status} -> ${loc || "(无 Location)"}` };
    },
  },
  {
    name: "card.esmorang.dev 贺卡交付子域不受影响",
    url: "https://card.esmorang.dev/",
    redirect: "follow",
    validate: (res) =>
      res.status === 200
        ? { ok: true, detail: `HTTP 200 (server=${res.headers.get("server") || "unknown"})` }
        : { ok: false, detail: `期望 HTTP 200，实测 HTTP ${res.status}` },
  },
  {
    name: "tree-api.esmorang.dev 祝福树 API 不受影响",
    url: "https://tree-api.esmorang.dev/api/health",
    redirect: "follow",
    validate: (res) =>
      res.status === 200
        ? { ok: true, detail: `HTTP 200 (cf-ray=${res.headers.get("cf-ray") || "none"})` }
        : { ok: false, detail: `期望 HTTP 200，实测 HTTP ${res.status}` },
  },
  {
    name: "tree.esmorang.dev 独立树交付域可达",
    url: "https://tree.esmorang.dev/",
    redirect: "follow",
    validate: (res) =>
      res.status >= 200 && res.status < 500
        ? { ok: true, detail: `HTTP ${res.status} (cf-ray=${res.headers.get("cf-ray") || "none"})` }
        : { ok: false, detail: `服务异常 HTTP ${res.status}` },
  },
  {
    name: "card-api.esmorang.dev 贺卡 API 域可达",
    url: "https://card-api.esmorang.dev/",
    redirect: "follow",
    validate: (res) =>
      res.status >= 200 && res.status < 500
        ? { ok: true, detail: `HTTP ${res.status} (cf-ray=${res.headers.get("cf-ray") || "none"})` }
        : { ok: false, detail: `服务异常 HTTP ${res.status}` },
  },
];

export function validateCacheControlHeader(cacheControl, expectedTokens) {
  const raw = String(cacheControl || "").toLowerCase();
  if (!raw) return { ok: false, reason: "缺少 Cache-Control 响应头" };
  const maxAgeCount = (raw.match(/max-age=/g) || []).length;
  if (maxAgeCount > 1) {
    return { ok: false, reason: `存在重复拼接的 Cache-Control (${cacheControl})，请检查 _headers 的 ! Cache-Control` };
  }
  for (const token of expectedTokens) {
    if (!raw.includes(token.toLowerCase())) {
      return { ok: false, reason: `缺少期望指令 "${token}"，实际为 "${cacheControl}"` };
    }
  }
  return { ok: true, reason: cacheControl };
}

export function parseCliArgs(argv) {
  let base = "";
  let production = false;
  let timeoutMs = 15000;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--base" && argv[i + 1]) {
      base = argv[++i];
    } else if (arg === "--production") {
      production = true;
    } else if (arg === "--timeout" && argv[i + 1]) {
      timeoutMs = Math.max(3000, Number(argv[++i]) || 15000);
    }
  }
  if (!base) {
    throw new Error("请提供 --base 参数，例如: --base https://mcs-personal-site.pages.dev 或 --base https://esmorang.dev --production");
  }
  const parsed = new URL(base);
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error(`非法协议: ${parsed.protocol}`);
  }
  return { base: parsed.origin, hostname: parsed.hostname, production, timeoutMs };
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function verifySite({ base, hostname, production = false, timeoutMs = 15000 }) {
  const failures = [];
  const isPreview = hostname.endsWith(".pages.dev");
  const logOk = (msg) => console.log(`  [PASS] ${msg}`);
  const logFail = (msg) => {
    console.error(`  [FAIL] ${msg}`);
    failures.push(msg);
  };

  console.log(`\n=== 1. 全站核心页面可用性检查 (${base}) ===`);
  for (const item of PAGE_CHECKS) {
    const url = `${base}${item.path}`;
    try {
      const res = await fetchWithTimeout(url, { redirect: "follow" }, timeoutMs);
      const body = await res.text();
      if (res.status !== 200) {
        logFail(`${item.path} -> HTTP ${res.status}`);
        continue;
      }
      if (item.expectText && !body.includes(item.expectText)) {
        logFail(`${item.path} -> HTTP 200 但页面缺少关键字 "${item.expectText}"`);
        continue;
      }
      const note = res.redirected ? ` (redirected -> ${new URL(res.url).pathname})` : "";
      logOk(`${item.path} -> HTTP 200${note}`);
    } catch (err) {
      logFail(`${item.path} -> 请求异常: ${err.message}`);
    }
  }

  console.log(`\n=== 2. 自定义 404 页面检查 ===`);
  try {
    const nfRes = await fetchWithTimeout(`${base}/__not_found_probe__`, { redirect: "follow" }, timeoutMs);
    const nfBody = await nfRes.text();
    if (nfRes.status === 404 && nfBody.includes("页面未找到")) {
      logOk(`/__not_found_probe__ -> HTTP 404 (自定义 404 页正常)`);
    } else {
      logFail(`/__not_found_probe__ -> 期望 HTTP 404 且含自定义文案，实测 HTTP ${nfRes.status}`);
    }
  } catch (err) {
    logFail(`/__not_found_probe__ -> 请求异常: ${err.message}`);
  }

  console.log(`\n=== 3. Cloudflare 缓存头、安全头与索引策略检查 ===`);
  for (const item of CACHE_CHECKS) {
    const url = `${base}${item.path}`;
    try {
      const res = await fetchWithTimeout(url, { method: "HEAD", redirect: "follow" }, timeoutMs);
      if (res.status !== 200) {
        logFail(`${item.label} (${item.path}) -> HTTP ${res.status}`);
        continue;
      }
      const cc = res.headers.get("cache-control");
      const check = validateCacheControlHeader(cc, item.expectCache);
      if (!check.ok) {
        logFail(`${item.label} (${item.path}) -> ${check.reason}`);
      } else {
        const cfStatus = res.headers.get("cf-cache-status") || "-";
        logOk(`${item.label} (${item.path}) -> ${cc} [cf-cache=${cfStatus}]`);
      }

      if (item.path === "/") {
        const xcto = (res.headers.get("x-content-type-options") || "").toLowerCase();
        const xfo = (res.headers.get("x-frame-options") || "").toUpperCase();
        const refp = (res.headers.get("referrer-policy") || "").toLowerCase();
        const robots = (res.headers.get("x-robots-tag") || "").toLowerCase();
        const server = (res.headers.get("server") || "").toLowerCase();
        const cfRay = res.headers.get("cf-ray") || "";
        const hsts = (res.headers.get("strict-transport-security") || "").toLowerCase();

        if (xcto === "nosniff") logOk(`安全头 X-Content-Type-Options: ${xcto}`);
        else logFail(`安全头 X-Content-Type-Options 缺失或错误: ${xcto || "(空)"}`);

        if (xfo === "SAMEORIGIN") logOk(`安全头 X-Frame-Options: ${xfo}`);
        else logFail(`安全头 X-Frame-Options 应为 SAMEORIGIN，实测: ${xfo || "(空)"}`);

        if (refp === "strict-origin-when-cross-origin") logOk(`安全头 Referrer-Policy: ${refp}`);
        else logFail(`安全头 Referrer-Policy 缺失或错误: ${refp || "(空)"}`);

        if (server.includes("cloudflare") && cfRay) {
          logOk(`Cloudflare 边缘接入确认: server=${server}, cf-ray=${cfRay}`);
        } else {
          logFail(`未命中 Cloudflare 边缘 (server=${server || "(空)"}, cf-ray=${cfRay || "(空)"})`);
        }

        if (isPreview) {
          if (robots.includes("noindex")) logOk(`预览域防收录头正常: X-Robots-Tag=${robots}`);
          else logFail(`预览域缺少 X-Robots-Tag: noindex`);
        } else if (production) {
          if (!robots.includes("noindex")) logOk(`正式域允许收录 (无 noindex)`);
          else logFail(`正式域错误返回了 X-Robots-Tag: ${robots}`);
          if (hsts.includes("max-age=31536000")) logOk(`正式域 HSTS 生效: ${hsts}`);
          else logFail(`正式域缺少预期 HSTS: ${hsts || "(空)"}`);
        }
      }
    } catch (err) {
      logFail(`${item.label} (${item.path}) -> 请求异常: ${err.message}`);
    }
  }

  if (production) {
    console.log(`\n=== 4. 生产域关联重定向与子域不受影响验收 ===`);
    for (const check of SUBDOMAIN_CHECKS) {
      try {
        const res = await fetchWithTimeout(check.url, { redirect: check.redirect }, timeoutMs);
        const verdict = check.validate(res);
        if (verdict.ok) logOk(`${check.name}: ${verdict.detail}`);
        else logFail(`${check.name}: ${verdict.detail}`);
      } catch (err) {
        logFail(`${check.name}: 请求异常 ${err.message}`);
      }
    }
  }

  console.log(`\n=== 验收汇总 ===`);
  if (failures.length === 0) {
    console.log(`全部检查通过 (0 项失败)。`);
    return { ok: true, failures };
  }
  console.error(`共 ${failures.length} 项失败：`);
  for (const f of failures) console.error(`  - ${f}`);
  return { ok: false, failures };
}

const isDirectRun = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirectRun) {
  try {
    const opts = parseCliArgs(process.argv.slice(2));
    const result = await verifySite(opts);
    process.exit(result.ok ? 0 : 1);
  } catch (err) {
    console.error(`参数或执行错误: ${err.message}`);
    process.exit(2);
  }
}

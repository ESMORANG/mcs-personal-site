/**
 * ESMORANG Knowledge Vault Views & Popularity API
 * Cloudflare Workers + SQLite Durable Object (Free tier, strongly consistent)
 *
 * Anti-abuse & data integrity design:
 * 1. Whitelisted published slugs only (synced from kb-studio/build_kb.py).
 * 2. POST-only counting with strict CORS Origin allowlist, Referer check,
 *    JSON body limit, custom header (X-KB-View: 1), and minimum visible dwell time.
 * 3. Server-side bot/crawler/headless/prefetch filtering (UA + Sec-Fetch + CF verifiedBot).
 * 4. Persistent 6-hour deduplication per (slug, hashed IP/64 + browser family).
 * 5. Persistent IP-level burst & hourly counting caps (prevents UA-rotation floods).
 */

import { VALID_SLUGS } from "./valid-slugs.js";

const DEFAULT_ALLOWED_ORIGINS = [
  "https://esmorang.dev",
  "https://www.esmorang.dev",
];

const SLUG_RE = /^[a-z0-9-]{2,80}$/;
const BATCH_ID_RE = /^[a-zA-Z0-9._:-]{3,80}$/;
const MAX_POST_BODY_BYTES = 1024;
const MAX_BACKFILL_BODY_BYTES = 4096;
const MAX_SINGLE_BACKFILL_DELTA = 100000;
const MIN_ADMIN_TOKEN_LEN = 16;
const MIN_DWELL_MS = 2500;
const MAX_DWELL_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DEDUPE_SECONDS = 6 * 60 * 60;
const DEFAULT_MAX_COUNTED_PER_IP_HOUR = 15;
const DEFAULT_MAX_COUNTED_PER_SLUG_IP_WINDOW = 2;
const DEFAULT_MAX_POSTS_PER_IP_TEN_MIN = 30;
const TEN_MIN_MS = 10 * 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

const BOT_UA_RE =
  /\b(?:bot|crawl(?:er)?|spider|slurp|mediapartners|adsbot|bingpreview|facebookexternalhit|facebot|whatsapp|telegrambot|discordbot|twitterbot|linkedinbot|pinterest|slackbot|applebot|yandex|baiduspider|bytespider|sogou|360spider|petalbot|semrush|ahrefs|mj12bot|dotbot|gptbot|claudebot|anthropic-ai|ccbot|oai-searchbot|perplexitybot|curl|wget|httpie|python-requests|python-urllib|httpx|aiohttp|scrapy|go-http-client|java\/|okhttp|axios|node-fetch|undici|postman|insomnia|headlesschrome|phantomjs|playwright|puppeteer|selenium|webdriver|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|checkly|datadog|newrelic|k6\/|wrk|siege)\b/i;

export function normalizeRateLimitIp(rawIp) {
  let ip = String(rawIp || "").trim();
  if (!ip) return "unknown";
  if (ip.startsWith("[") && ip.endsWith("]")) ip = ip.slice(1, -1);
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);
  if (!ip.includes(":")) return ip.slice(0, 64);

  const lower = ip.toLowerCase();
  const mappedV4 = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (mappedV4) return mappedV4[1];

  const dblIdx = lower.indexOf("::");
  let groups = [];
  if (dblIdx !== -1) {
    if (lower.indexOf("::", dblIdx + 2) !== -1) return lower.slice(0, 64);
    const leftRaw = lower.slice(0, dblIdx);
    const rightRaw = lower.slice(dblIdx + 2);
    const left = leftRaw ? leftRaw.split(":") : [];
    const right = rightRaw ? rightRaw.split(":") : [];
    const fill = 8 - (left.length + right.length);
    if (fill < 1) return lower.slice(0, 64);
    groups = [...left, ...Array(fill).fill("0"), ...right];
  } else {
    groups = lower.split(":");
  }
  if (groups.length !== 8 || !groups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) {
    return lower.slice(0, 64);
  }
  const prefix = groups
    .slice(0, 4)
    .map((g) => g.padStart(4, "0"))
    .join(":");
  return `${prefix}::/64`;
}

export function extractUaFamily(rawUa) {
  const ua = String(rawUa || "");
  let os = "other";
  if (/iphone|ipad|ipod/i.test(ua)) os = "ios";
  else if (/android/i.test(ua)) os = "android";
  else if (/macintosh|mac os x/i.test(ua)) os = "mac";
  else if (/windows/i.test(ua)) os = "win";
  else if (/linux/i.test(ua)) os = "linux";

  let browser = "other";
  if (/micromessenger/i.test(ua)) browser = "wechat";
  else if (/edg\//i.test(ua)) browser = "edge";
  else if (/firefox\//i.test(ua)) browser = "firefox";
  else if (/chrome\/|crios\//i.test(ua)) browser = "chrome";
  else if (/safari\//i.test(ua)) browser = "safari";

  return `${os}:${browser}`;
}

export async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function constantTimeTokenMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string" || !provided || !expected) {
    return false;
  }
  const [a, b] = await Promise.all([sha256Hex(provided), sha256Hex(expected)]);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getAllowedOrigins(env) {
  const raw = env?.ALLOWED_ORIGINS;
  if (typeof raw === "string" && raw.trim()) {
    return new Set(
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
    );
  }
  return new Set(DEFAULT_ALLOWED_ORIGINS);
}

export function getValidSlugs(env) {
  const raw = env?.VALID_SLUGS;
  if (typeof raw === "string" && raw.trim()) {
    const list = raw
      .split(",")
      .map((s) => s.trim())
      .filter((s) => SLUG_RE.test(s));
    if (list.length > 0) return list;
  }
  return VALID_SLUGS;
}

export function detectBotOrPrefetch(request) {
  if (request.cf?.botManagement?.verifiedBot === true) {
    return { blocked: true, reason: "verified_bot" };
  }
  const ua = (request.headers.get("User-Agent") || "").trim();
  if (ua.length < 12 || BOT_UA_RE.test(ua)) {
    return { blocked: true, reason: "bot_ua" };
  }
  const purpose = (
    request.headers.get("Sec-Purpose") ||
    request.headers.get("Purpose") ||
    request.headers.get("X-Moz") ||
    ""
  ).toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("prerender")) {
    return { blocked: true, reason: "prefetch" };
  }
  const fetchMode = (request.headers.get("Sec-Fetch-Mode") || "").toLowerCase();
  if (fetchMode && fetchMode !== "cors") {
    return { blocked: true, reason: "invalid_fetch_mode" };
  }
  const fetchSite = (request.headers.get("Sec-Fetch-Site") || "").toLowerCase();
  if (fetchSite === "cross-site") {
    return { blocked: true, reason: "cross_site_blocked" };
  }
  return { blocked: false, reason: null };
}

function buildSecurityHeaders(origin, allowedOrigins, extra = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Strict-Transport-Security": "max-age=31536000",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    Vary: "Origin",
    ...extra,
  });
  if (origin && allowedOrigins.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Content-Type, X-KB-View");
    headers.set("Access-Control-Max-Age", "86400");
  }
  return headers;
}

function jsonResponse(payload, status, origin, allowedOrigins, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: buildSecurityHeaders(origin, allowedOrigins, extraHeaders),
  });
}

async function readSmallJson(request, maxBytes) {
  const contentType = (request.headers.get("Content-Type") || "").trim().toLowerCase();
  if (!/^application\/json(?:\s*;|$)/.test(contentType)) {
    return { ok: false, status: 415, message: "unsupported_content_type" };
  }
  const declared = request.headers.get("Content-Length");
  if (declared !== null) {
    const n = Number(declared);
    if (Number.isFinite(n) && n > maxBytes) {
      return { ok: false, status: 413, message: "payload_too_large" };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, message: "empty_body" };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          try {
            await reader.cancel();
          } catch {}
          return { ok: false, status: 413, message: "payload_too_large" };
        }
        chunks.push(value);
      }
    }
  } catch {
    return { ok: false, status: 400, message: "invalid_body" };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    const data = JSON.parse(new TextDecoder().decode(merged));
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, status: 400, message: "invalid_json_object" };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, message: "invalid_json" };
  }
}

export class KbViewsDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.schemaReady = false;
  }

  ensureSchema() {
    if (this.schemaReady) return;
    const sql = this.state.storage.sql;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS article_views (
        slug TEXT PRIMARY KEY,
        views INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS view_dedupe (
        slug TEXT NOT NULL,
        visitor_hash TEXT NOT NULL,
        expires_at INTEGER NOT NULL,
        PRIMARY KEY (slug, visitor_hash)
      );
      CREATE INDEX IF NOT EXISTS idx_view_dedupe_expires ON view_dedupe(expires_at);
      CREATE TABLE IF NOT EXISTS ip_rate_limit (
        ip_hash TEXT NOT NULL,
        window_type TEXT NOT NULL,
        bucket INTEGER NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (ip_hash, window_type, bucket)
      );
      CREATE TABLE IF NOT EXISTS slug_ip_dedupe (
        slug TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        expires_at INTEGER NOT NULL,
        PRIMARY KEY (slug, ip_hash)
      );
      CREATE INDEX IF NOT EXISTS idx_slug_ip_dedupe_expires ON slug_ip_dedupe(expires_at);
      CREATE TABLE IF NOT EXISTS view_backfills (
        batch_id TEXT PRIMARY KEY,
        applied_at INTEGER NOT NULL,
        total_added INTEGER NOT NULL,
        payload_json TEXT NOT NULL
      );
    `);
    this.schemaReady = true;
  }

  getAllViews(validSlugs) {
    this.ensureSchema();
    const sql = this.state.storage.sql;
    const rows = sql.exec("SELECT slug, views FROM article_views").toArray();
    const map = Object.create(null);
    for (const s of validSlugs) {
      map[s] = 0;
    }
    for (const row of rows) {
      if (Object.prototype.hasOwnProperty.call(map, row.slug)) {
        map[row.slug] = Number(row.views) || 0;
      }
    }
    const popular = validSlugs
      .map((slug, idx) => ({ slug, views: map[slug] || 0, _idx: idx }))
      .sort((a, b) => b.views - a.views || a._idx - b._idx)
      .map(({ slug, views }) => ({ slug, views }));
    const totalViews = popular.reduce((acc, item) => acc + item.views, 0);
    return { views: map, popular, totalViews };
  }

  getSingleView(slug) {
    this.ensureSchema();
    const rows = this.state.storage.sql
      .exec("SELECT views FROM article_views WHERE slug = ?", slug)
      .toArray();
    return rows.length > 0 ? Number(rows[0].views) || 0 : 0;
  }

  recordView({
    slug,
    visitorHash,
    ipHash,
    now,
    dedupeMs,
    maxCountedPerHour,
    maxCountedPerSlugIpWindow = DEFAULT_MAX_COUNTED_PER_SLUG_IP_WINDOW,
    maxPostsPerTenMin,
  }) {
    this.ensureSchema();
    const sql = this.state.storage.sql;
    const tenMinBucket = Math.floor(now / TEN_MIN_MS);
    const hourBucket = Math.floor(now / ONE_HOUR_MS);

    const execAtomic = () => {
      // Cleanup expired dedupe and stale rate-limit buckets
      sql.exec("DELETE FROM view_dedupe WHERE expires_at <= ?", now);
      sql.exec("DELETE FROM slug_ip_dedupe WHERE expires_at <= ?", now);
      sql.exec(
        "DELETE FROM ip_rate_limit WHERE (window_type = '10m' AND bucket < ?) OR (window_type = '1h' AND bucket < ?)",
        tenMinBucket - 2,
        hourBucket - 2
      );

      // 1. Check 10-minute raw POST burst limit per IP
      const burstRows = sql
        .exec(
          "SELECT count FROM ip_rate_limit WHERE ip_hash = ? AND window_type = '10m' AND bucket = ?",
          ipHash,
          tenMinBucket
        )
        .toArray();
      const burstCount = burstRows.length > 0 ? Number(burstRows[0].count) || 0 : 0;
      if (burstCount >= maxPostsPerTenMin) {
        return {
          status: 429,
          slug,
          views: this.getSingleView(slug),
          counted: false,
          rateLimited: true,
        };
      }
      sql.exec(
        `INSERT INTO ip_rate_limit (ip_hash, window_type, bucket, count)
         VALUES (?, '10m', ?, 1)
         ON CONFLICT(ip_hash, window_type, bucket) DO UPDATE SET count = count + 1`,
        ipHash,
        tenMinBucket
      );

      // 2. Check per-(slug, visitorHash) deduplication window
      const dedupeRows = sql
        .exec(
          "SELECT expires_at FROM view_dedupe WHERE slug = ? AND visitor_hash = ? AND expires_at > ?",
          slug,
          visitorHash,
          now
        )
        .toArray();
      if (dedupeRows.length > 0) {
        return {
          status: 200,
          slug,
          views: this.getSingleView(slug),
          counted: false,
          deduped: true,
        };
      }

      // 2b. Check per-(slug, ipHash) cap within dedupe window (prevents UA/header rotation pumping a single article)
      const slugIpRows = sql
        .exec(
          "SELECT count FROM slug_ip_dedupe WHERE slug = ? AND ip_hash = ? AND expires_at > ?",
          slug,
          ipHash,
          now
        )
        .toArray();
      const slugIpCount = slugIpRows.length > 0 ? Number(slugIpRows[0].count) || 0 : 0;
      if (slugIpCount >= maxCountedPerSlugIpWindow) {
        return {
          status: 200,
          slug,
          views: this.getSingleView(slug),
          counted: false,
          deduped: true,
        };
      }

      // 3. Check hourly counted-views cap per IP (blocks UA-rotation spam across articles)
      const hourRows = sql
        .exec(
          "SELECT count FROM ip_rate_limit WHERE ip_hash = ? AND window_type = '1h' AND bucket = ?",
          ipHash,
          hourBucket
        )
        .toArray();
      const hourCounted = hourRows.length > 0 ? Number(hourRows[0].count) || 0 : 0;
      if (hourCounted >= maxCountedPerHour) {
        return {
          status: 429,
          slug,
          views: this.getSingleView(slug),
          counted: false,
          rateLimited: true,
        };
      }

      // 4. Atomically record dedupe, per-slug IP counter, hourly IP counter, and increment article views
      sql.exec(
        `INSERT INTO view_dedupe (slug, visitor_hash, expires_at)
         VALUES (?, ?, ?)
         ON CONFLICT(slug, visitor_hash) DO UPDATE SET expires_at = excluded.expires_at`,
        slug,
        visitorHash,
        now + dedupeMs
      );
      sql.exec(
        `INSERT INTO slug_ip_dedupe (slug, ip_hash, count, expires_at)
         VALUES (?, ?, 1, ?)
         ON CONFLICT(slug, ip_hash) DO UPDATE SET count = count + 1, expires_at = excluded.expires_at`,
        slug,
        ipHash,
        now + dedupeMs
      );
      sql.exec(
        `INSERT INTO ip_rate_limit (ip_hash, window_type, bucket, count)
         VALUES (?, '1h', ?, 1)
         ON CONFLICT(ip_hash, window_type, bucket) DO UPDATE SET count = count + 1`,
        ipHash,
        hourBucket
      );
      sql.exec(
        `INSERT INTO article_views (slug, views, updated_at)
         VALUES (?, 1, ?)
         ON CONFLICT(slug) DO UPDATE SET views = views + 1, updated_at = excluded.updated_at`,
        slug,
        now
      );

      return {
        status: 200,
        slug,
        views: this.getSingleView(slug),
        counted: true,
      };
    };

    if (typeof this.state.storage.transactionSync === "function") {
      return this.state.storage.transactionSync(execAtomic);
    }
    return execAtomic();
  }

  applyBackfill({ batchId, deltas, validSlugs, now }) {
    this.ensureSchema();
    const sql = this.state.storage.sql;
    const validSet = new Set(validSlugs);

    if (typeof batchId !== "string" || !BATCH_ID_RE.test(batchId)) {
      return { status: 400, ok: false, message: "invalid_batch_id" };
    }
    if (!deltas || typeof deltas !== "object" || Array.isArray(deltas)) {
      return { status: 400, ok: false, message: "invalid_deltas" };
    }

    const entries = Object.entries(deltas);
    if (entries.length === 0) {
      return { status: 400, ok: false, message: "empty_deltas" };
    }

    const normalized = Object.create(null);
    let totalAdded = 0;
    for (const [slug, rawDelta] of entries) {
      if (!validSet.has(slug)) {
        return { status: 400, ok: false, message: `unknown_slug:${slug}` };
      }
      if (
        typeof rawDelta !== "number" ||
        !Number.isInteger(rawDelta) ||
        rawDelta < 0 ||
        rawDelta > MAX_SINGLE_BACKFILL_DELTA
      ) {
        return { status: 400, ok: false, message: `invalid_delta:${slug}` };
      }
      normalized[slug] = rawDelta;
      totalAdded += rawDelta;
    }

    const execAtomic = () => {
      const existing = sql
        .exec(
          "SELECT batch_id, applied_at, total_added FROM view_backfills WHERE batch_id = ?",
          batchId
        )
        .toArray();
      if (existing.length > 0) {
        return {
          status: 200,
          ok: true,
          applied: false,
          alreadyApplied: true,
          batchId,
          appliedAt: Number(existing[0].applied_at) || 0,
          totalAdded: Number(existing[0].total_added) || 0,
          ...this.getAllViews(validSlugs),
        };
      }

      for (const [slug, delta] of Object.entries(normalized)) {
        if (delta <= 0) continue;
        sql.exec(
          `INSERT INTO article_views (slug, views, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(slug) DO UPDATE SET views = views + excluded.views, updated_at = excluded.updated_at`,
          slug,
          delta,
          now
        );
      }

      sql.exec(
        `INSERT INTO view_backfills (batch_id, applied_at, total_added, payload_json)
         VALUES (?, ?, ?, ?)`,
        batchId,
        now,
        totalAdded,
        JSON.stringify(normalized)
      );

      return {
        status: 200,
        ok: true,
        applied: true,
        alreadyApplied: false,
        batchId,
        appliedAt: now,
        totalAdded,
        ...this.getAllViews(validSlugs),
      };
    };

    if (typeof this.state.storage.transactionSync === "function") {
      return this.state.storage.transactionSync(execAtomic);
    }
    return execAtomic();
  }

  async fetch(request) {
    const url = new URL(request.url);
    const validSlugs = getValidSlugs(this.env);
    const validSet = new Set(validSlugs);

    if (request.method === "GET" && url.pathname === "/internal/views") {
      const data = this.getAllViews(validSlugs);
      return Response.json({
        ok: true,
        ...data,
        updatedAt: new Date().toISOString(),
      });
    }

    if (request.method === "POST" && url.pathname === "/internal/backfill") {
      const body = await request.json();
      const result = this.applyBackfill({
        batchId: body.batchId,
        deltas: body.deltas,
        validSlugs,
        now: Number(body.now) || Date.now(),
      });
      const { status, ...payload } = result;
      return Response.json(payload, { status });
    }

    const singleMatch = url.pathname.match(/^\/internal\/views\/([a-z0-9-]+)$/);
    if (singleMatch) {
      const slug = singleMatch[1];
      if (!validSet.has(slug)) {
        return Response.json({ ok: false, message: "unknown_slug" }, { status: 404 });
      }
      if (request.method === "GET") {
        return Response.json({
          ok: true,
          slug,
          views: this.getSingleView(slug),
        });
      }
      if (request.method === "POST") {
        const body = await request.json();
        const result = this.recordView({
          slug,
          visitorHash: body.visitorHash,
          ipHash: body.ipHash,
          now: Number(body.now) || Date.now(),
          dedupeMs: Number(body.dedupeMs) || DEFAULT_DEDUPE_SECONDS * 1000,
          maxCountedPerHour: Number(body.maxCountedPerHour) || DEFAULT_MAX_COUNTED_PER_IP_HOUR,
          maxCountedPerSlugIpWindow:
            Number(body.maxCountedPerSlugIpWindow) || DEFAULT_MAX_COUNTED_PER_SLUG_IP_WINDOW,
          maxPostsPerTenMin: Number(body.maxPostsPerTenMin) || DEFAULT_MAX_POSTS_PER_IP_TEN_MIN,
        });
        return Response.json(
          {
            ok: result.status === 200,
            slug: result.slug,
            views: result.views,
            counted: result.counted,
            ...(result.deduped ? { deduped: true } : {}),
            ...(result.rateLimited ? { rateLimited: true } : {}),
          },
          { status: result.status }
        );
      }
    }

    return Response.json({ ok: false, message: "not_found" }, { status: 404 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";
    const allowedOrigins = getAllowedOrigins(env);
    const validSlugs = getValidSlugs(env);
    const validSet = new Set(validSlugs);

    if (request.method === "OPTIONS") {
      if (!origin || !allowedOrigins.has(origin)) {
        return new Response(null, { status: 403 });
      }
      return new Response(null, {
        status: 204,
        headers: buildSecurityHeaders(origin, allowedOrigins),
      });
    }

    if (request.method === "GET" && url.pathname === "/api/health") {
      return jsonResponse(
        {
          ok: true,
          service: "esmorang-kb-views",
          slugCount: validSlugs.length,
        },
        200,
        origin,
        allowedOrigins,
        { "Cache-Control": "no-store" }
      );
    }

    const doId = env.KB_VIEWS.idFromName("kb-views-v1");
    const stub = env.KB_VIEWS.get(doId);

    if (request.method === "POST" && url.pathname === "/api/admin/backfill") {
      const configuredToken = String(env?.ADMIN_BACKFILL_TOKEN || "").trim();
      if (configuredToken.length < MIN_ADMIN_TOKEN_LEN) {
        return jsonResponse(
          { ok: false, message: "backfill_disabled" },
          403,
          "",
          allowedOrigins,
          { "Cache-Control": "no-store" }
        );
      }
      const authHeader = String(request.headers.get("Authorization") || "");
      const bearerMatch = authHeader.match(/^Bearer\s+(.+)$/i);
      const providedToken = bearerMatch ? bearerMatch[1].trim() : "";
      if (!(await constantTimeTokenMatch(providedToken, configuredToken))) {
        return jsonResponse(
          { ok: false, message: "unauthorized" },
          401,
          "",
          allowedOrigins,
          { "Cache-Control": "no-store", "WWW-Authenticate": 'Bearer realm="kb-views-admin"' }
        );
      }

      const parsed = await readSmallJson(request, MAX_BACKFILL_BODY_BYTES);
      if (!parsed.ok) {
        return jsonResponse(
          { ok: false, message: parsed.message },
          parsed.status,
          "",
          allowedOrigins,
          { "Cache-Control": "no-store" }
        );
      }

      const innerRes = await stub.fetch("https://do.internal/internal/backfill", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchId: parsed.data.batchId,
          deltas: parsed.data.deltas,
          now: Date.now(),
        }),
      });
      const data = await innerRes.json();
      return jsonResponse(data, innerRes.status, "", allowedOrigins, {
        "Cache-Control": "no-store",
      });
    }

    if (request.method === "GET" && url.pathname === "/api/views") {
      const innerRes = await stub.fetch("https://do.internal/internal/views");
      const data = await innerRes.json();
      return jsonResponse(data, innerRes.status, origin, allowedOrigins, {
        "Cache-Control": "public, max-age=20, stale-while-revalidate=60",
      });
    }

    const viewMatch = url.pathname.match(/^\/api\/views\/([a-z0-9-]+)$/);
    if (viewMatch) {
      const slug = viewMatch[1];
      if (!SLUG_RE.test(slug) || !validSet.has(slug)) {
        return jsonResponse(
          { ok: false, message: "unknown_slug" },
          404,
          origin,
          allowedOrigins,
          { "Cache-Control": "no-store" }
        );
      }

      if (request.method === "GET") {
        const innerRes = await stub.fetch(`https://do.internal/internal/views/${slug}`);
        const data = await innerRes.json();
        return jsonResponse(data, innerRes.status, origin, allowedOrigins, {
          "Cache-Control": "public, max-age=20, stale-while-revalidate=60",
        });
      }

      if (request.method === "POST") {
        // Strict origin check
        if (!origin || !allowedOrigins.has(origin)) {
          return jsonResponse(
            { ok: false, message: "forbidden_origin" },
            403,
            origin,
            allowedOrigins,
            { "Cache-Control": "no-store" }
          );
        }

        // Require custom header to block simple cross-site requests
        if (request.headers.get("X-KB-View") !== "1") {
          return jsonResponse(
            { ok: false, message: "missing_client_header" },
            403,
            origin,
            allowedOrigins,
            { "Cache-Control": "no-store" }
          );
        }

        // Validate Referer if sent:
        // Site pages enforce `Referrer-Policy: strict-origin-when-cross-origin`, so real browsers
        // making a cross-origin CORS fetch to kb-api.esmorang.dev send an origin-only Referer
        // (e.g. "https://esmorang.dev/"). Accept origin-only Referer from allowed origins or a
        // full-path Referer matching the exact article path; reject foreign origins and wrong paths.
        const referer = request.headers.get("Referer") || "";
        if (referer) {
          let validRef = false;
          try {
            const refUrl = new URL(referer);
            const refPath = refUrl.pathname.replace(/\/+$/, "");
            const isOriginOnly = refPath === "" && !refUrl.search;
            const isMatchingArticlePath =
              refPath === `/kb/${slug}` || refPath === `/kb/${slug}.html`;
            if (allowedOrigins.has(refUrl.origin) && (isOriginOnly || isMatchingArticlePath)) {
              validRef = true;
            }
          } catch {}
          if (!validRef) {
            return jsonResponse(
              { ok: false, message: "invalid_referer" },
              403,
              origin,
              allowedOrigins,
              { "Cache-Control": "no-store" }
            );
          }
        }

        // Bot / crawler / prefetch filter
        const botCheck = detectBotOrPrefetch(request);
        if (botCheck.blocked) {
          return jsonResponse(
            { ok: false, counted: false, message: botCheck.reason },
            403,
            origin,
            allowedOrigins,
            { "Cache-Control": "no-store" }
          );
        }

        // Validate JSON body & minimum dwell time
        const parsed = await readSmallJson(request, MAX_POST_BODY_BYTES);
        if (!parsed.ok) {
          return jsonResponse(
            { ok: false, message: parsed.message },
            parsed.status,
            origin,
            allowedOrigins,
            { "Cache-Control": "no-store" }
          );
        }
        const dwellMs = Number(parsed.data.dwellMs);
        if (!Number.isFinite(dwellMs) || dwellMs < MIN_DWELL_MS || dwellMs > MAX_DWELL_MS) {
          return jsonResponse(
            { ok: false, counted: false, message: "dwell_too_short" },
            400,
            origin,
            allowedOrigins,
            { "Cache-Control": "no-store" }
          );
        }

        const rawIp =
          request.headers.get("CF-Connecting-IP") ||
          (request.headers.get("X-Forwarded-For") || "").split(",")[0] ||
          "";
        const normalizedIp = normalizeRateLimitIp(rawIp);
        const ua = request.headers.get("User-Agent") || "";
        const uaFamily = extractUaFamily(ua);
        const salt = String(env?.HASH_SALT || "esmorang-kb-views-v1");

        const [ipHash, visitorHash] = await Promise.all([
          sha256Hex(`ip|${salt}|${normalizedIp}`),
          sha256Hex(`vis|${salt}|${normalizedIp}|${uaFamily}`),
        ]);

        const dedupeSeconds = Math.max(60, Number(env?.DEDUPE_WINDOW_SECONDS) || DEFAULT_DEDUPE_SECONDS);
        const maxCountedPerHour = Math.max(1, Number(env?.MAX_COUNTED_PER_IP_HOUR) || DEFAULT_MAX_COUNTED_PER_IP_HOUR);
        const maxCountedPerSlugIpWindow = Math.max(
          1,
          Number(env?.MAX_COUNTED_PER_SLUG_IP_WINDOW) || DEFAULT_MAX_COUNTED_PER_SLUG_IP_WINDOW
        );
        const maxPostsPerTenMin = Math.max(1, Number(env?.MAX_POSTS_PER_IP_TEN_MIN) || DEFAULT_MAX_POSTS_PER_IP_TEN_MIN);

        const innerRes = await stub.fetch(`https://do.internal/internal/views/${slug}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            visitorHash,
            ipHash,
            now: Date.now(),
            dedupeMs: dedupeSeconds * 1000,
            maxCountedPerHour,
            maxCountedPerSlugIpWindow,
            maxPostsPerTenMin,
          }),
        });
        const data = await innerRes.json();
        return jsonResponse(data, innerRes.status, origin, allowedOrigins, {
          "Cache-Control": "no-store",
        });
      }
    }

    return jsonResponse(
      { ok: false, message: "not_found" },
      404,
      origin,
      allowedOrigins,
      { "Cache-Control": "no-store" }
    );
  },
};

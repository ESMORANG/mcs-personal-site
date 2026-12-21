/**
 * ESMORANG Personal Christmas Blessing Tree API
 * Cloudflare Workers + Durable Objects:
 *   - InviteRegistryDO: atomic invite code verification & single-use redemption (stores SHA-256 hashes only)
 *   - TreeRoomDO: per-tree blessing storage with server-side timed sealing
 *
 * Security design:
 * - Creating a tree requires a verified invite code (universal reusable code or single-use code).
 * - Visitors hanging blessings on an existing tree need NO invite code and NO login.
 * - Invite codes and owner management tokens are stored strictly as SHA-256 hex digests.
 * - Blessing messages are stripped server-side before `unlockAt` so DevTools cannot peek early.
 */

import { renderNotFoundPage, renderStandaloneTreePage } from "./delivery-page.js";

const VALID_THEMES = new Set(["twilight-lake", "pine-hearth", "starry-night", "crimson-eve"]);
const VALID_ORNAMENTS = new Set([
  "envelope", "gift", "bell", "snowflake", "gingerbread", "stocking",
  "candy", "snowman", "star", "reindeer", "cocoa", "bear",
]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_ORNAMENTS_PER_TREE = 120;
const VERIFY_TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_AVATAR_DATA_URL_LEN = 65000;

// Request body limits (DoS protection)
const LIMIT_VERIFY_BYTES = 4 * 1024;
const LIMIT_ORNAMENT_BYTES = 8 * 1024;
const LIMIT_REPLY_BYTES = 4 * 1024;
const LIMIT_TREE_WRITE_BYTES = 96 * 1024;
const LIMIT_ADMIN_SEED_BYTES = 256 * 1024;
const LIMIT_ADMIN_SMALL_BYTES = 16 * 1024;

// Brute-force rate-limit windows (all persisted in Durable Objects)
const INVITE_RATE_WINDOW_MS = 5 * 60 * 1000;
const INVITE_RATE_MAX_ATTEMPTS = 12;
const OWNER_AUTH_WINDOW_MS = 10 * 60 * 1000;
const OWNER_AUTH_MAX_FAILS = 8;
const ADMIN_AUTH_WINDOW_MS = 5 * 60 * 1000;
const ADMIN_AUTH_MAX_FAILS = 10;
const ORNAMENT_COOLDOWN_MS = 8000;
const ORNAMENT_BURST_WINDOW_MS = 10 * 60 * 1000;
const ORNAMENT_BURST_MAX = 10;
const SLOTS_PER_PAGE = 12;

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

  // Expand IPv6 into 8 16-bit hextets and group by /64 prefix to prevent /64 rotation bypass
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
  const prefix = groups.slice(0, 4).map((g) => g.padStart(4, "0")).join(":");
  return `${prefix}::/64`;
}

export function sanitizeText(raw, maxLen, { multiline = false } = {}) {
  if (typeof raw !== "string") return "";
  // Strip C0/C1 control chars (keep \n for multiline) and Unicode bidi override chars
  const cleaned = raw
    .replace(/\r\n?/g, "\n")
    .replace(multiline ? /[\x00-\x09\x0B-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g : /[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim();
  return Array.from(cleaned).slice(0, maxLen).join("");
}

function isReasonableUnlockDate(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return false;
  const year = date.getUTCFullYear();
  return year >= 2020 && year <= 2100;
}

function decodeBase64Prefix(b64, maxBytes = 16) {
  try {
    const prefixLen = Math.ceil(maxBytes / 3) * 4;
    const chunk = b64.slice(0, Math.min(b64.length, prefixLen));
    const bin = atob(chunk);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export function sanitizeAvatarDataUrl(raw) {
  if (raw === null || raw === undefined || raw === "") return "";
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > MAX_AVATAR_DATA_URL_LEN) return null;
  const m = trimmed.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  const [, fmt, b64] = m;
  const bytes = decodeBase64Prefix(b64, 16);
  if (!bytes || bytes.length < 4) return null;
  if (fmt === "jpeg") {
    if (!(bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff)) return null;
  } else if (fmt === "png") {
    if (!(bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47)) return null;
  } else if (fmt === "webp") {
    if (
      bytes.length < 12 ||
      !(bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
        bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50)
    ) {
      return null;
    }
  }
  return trimmed;
}

export async function readJsonBodyWithLimit(request, maxBytes) {
  const contentType = (request.headers.get("Content-Type") || "").trim().toLowerCase();
  if (!/^application\/json(?:\s*;|$)/.test(contentType)) {
    return { ok: false, status: 415, message: "仅支持 application/json 请求" };
  }
  const contentLen = request.headers.get("Content-Length");
  if (contentLen !== null) {
    const declared = Number(contentLen);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, message: "请求内容过大" };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, message: "请求体不能为空" };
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
          try { await reader.cancel(); } catch {}
          return { ok: false, status: 413, message: "请求内容过大" };
        }
        chunks.push(value);
      }
    }
  } catch {
    return { ok: false, status: 400, message: "读取请求体失败" };
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const ch of chunks) {
    merged.set(ch, offset);
    offset += ch.byteLength;
  }
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(merged);
    const data = JSON.parse(text);
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      return { ok: false, status: 400, message: "请求体格式无效" };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, message: "请求体 JSON 格式无效" };
  }
}

function randomChars(length) {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeInviteCode(code) {
  return String(code || "").trim().toUpperCase();
}

export async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input || ""));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function timingSafeSecretEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const [ha, hb] = await Promise.all([sha256Hex(a), sha256Hex(b)]);
  return timingSafeEqual(ha, hb);
}

async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signVerifyToken(secret, codeHash, reusable) {
  const exp = Date.now() + VERIFY_TOKEN_TTL_MS;
  const payload = `${codeHash}.${reusable ? "u" : "s"}.${exp}`;
  const sig = await hmacSha256Hex(secret, payload);
  return `${payload}.${sig}`;
}

export async function checkVerifyToken(secret, token, expectedCodeHash) {
  if (typeof token !== "string" || !secret) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 4) return { valid: false };
  const [codeHash, kind, expStr, sig] = parts;
  if (!timingSafeEqual(codeHash, expectedCodeHash)) return { valid: false };
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return { valid: false };
  const expectedSig = await hmacSha256Hex(secret, `${codeHash}.${kind}.${expStr}`);
  if (!timingSafeEqual(sig, expectedSig)) return { valid: false };
  return { valid: true, reusable: kind === "u" };
}

export function resolveCorsContext(request, env) {
  const origin = (request.headers.get("Origin") || "").trim();
  const allowed = String(env.ALLOWED_ORIGINS || "https://esmorang.dev")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const originAllowed = !origin || allowed.includes(origin);
  const headers = {
    "Access-Control-Allow-Methods": "GET,HEAD,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Owner-Token,X-Admin-Secret",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  if (origin && allowed.includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return { headers, origin, originAllowed };
}

function jsonResponse(payload, status = 200, corsHeaders = {}, { headOnly = false } = {}) {
  return new Response(headOnly ? null : JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      ...corsHeaders,
    },
  });
}

async function safeJson(res) {
  try {
    return await res.json();
  } catch {
    return { ok: false, message: "服务端响应异常，请稍后重试" };
  }
}

function isValidTreeCode(code) {
  return /^[A-Z0-9]{4,12}$/.test(code);
}

function isValidSha256Hex(str) {
  return typeof str === "string" && /^[a-f0-9]{64}$/.test(str);
}

/**
 * InviteRegistryDO — Singleton Durable Object holding hashed universal & single-use invite codes
 */
export class InviteRegistryDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async loadRegistry() {
    const reg = await this.state.storage.get("registry");
    if (reg && typeof reg === "object") return reg;
    return { universalHashes: [], singleUse: {} };
  }

  async saveRegistry(reg) {
    await this.state.storage.put("registry", reg);
  }

  async checkAndRecordRateLimit(clientIp) {
    const ip = normalizeRateLimitIp(clientIp);
    const now = Date.now();
    const map = (await this.state.storage.get("inviteRateMap")) || {};
    // Opportunistically prune expired IP buckets to bound storage growth
    for (const key of Object.keys(map)) {
      const bucket = map[key];
      if (!bucket || !Array.isArray(bucket.ts)) {
        delete map[key];
        continue;
      }
      bucket.ts = bucket.ts.filter((t) => now - t < INVITE_RATE_WINDOW_MS);
      if (bucket.ts.length === 0) delete map[key];
    }
    const cur = map[ip] || { ts: [] };
    if (cur.ts.length >= INVITE_RATE_MAX_ATTEMPTS) {
      await this.state.storage.put("inviteRateMap", map);
      return false;
    }
    cur.ts.push(now);
    map[ip] = cur;
    await this.state.storage.put("inviteRateMap", map);
    return true;
  }

  async checkAdminAuthRateLimit(clientIp, matched) {
    const ip = normalizeRateLimitIp(clientIp);
    const now = Date.now();
    const failMap = (await this.state.storage.get("adminAuthFails")) || {};
    for (const k of Object.keys(failMap)) {
      if (!Array.isArray(failMap[k])) {
        delete failMap[k];
        continue;
      }
      failMap[k] = failMap[k].filter((t) => now - t < ADMIN_AUTH_WINDOW_MS);
      if (failMap[k].length === 0) delete failMap[k];
    }
    const fails = failMap[ip] || [];
    if (fails.length >= ADMIN_AUTH_MAX_FAILS) {
      await this.state.storage.put("adminAuthFails", failMap);
      return { authorized: false, limited: true };
    }
    if (!matched) {
      fails.push(now);
      failMap[ip] = fails;
      await this.state.storage.put("adminAuthFails", failMap);
      return { authorized: false, limited: false };
    }
    if (failMap[ip]) {
      delete failMap[ip];
      await this.state.storage.put("adminAuthFails", failMap);
    }
    return { authorized: true, limited: false };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    // POST /internal/admin-auth (persisted cross-edge brute-force protection for admin endpoints)
    if (method === "POST" && url.pathname === "/internal/admin-auth") {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const body = await request.json().catch(() => null);
      const matched = Boolean(body && body.matched === true);
      const result = await this.checkAdminAuthRateLimit(clientIp, matched);
      return jsonResponse({ ok: result.authorized, ...result });
    }

    // POST /internal/seed (admin-authenticated in Worker entry)
    if (method === "POST" && url.pathname === "/internal/seed") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return jsonResponse({ ok: false, message: "无效请求体" }, 400);
      }
      const reg = body.replace ? { universalHashes: [], singleUse: {} } : await this.loadRegistry();

      if (Array.isArray(body.universalHashes)) {
        const set = new Set(reg.universalHashes || []);
        for (const h of body.universalHashes) {
          if (isValidSha256Hex(h)) set.add(h);
        }
        reg.universalHashes = Array.from(set);
      }

      if (Array.isArray(body.singleUseHashes)) {
        for (const entry of body.singleUseHashes) {
          const hash = typeof entry === "string" ? entry : entry?.hash;
          const label = typeof entry === "object" && entry?.label ? String(entry.label).slice(0, 32) : "";
          if (!isValidSha256Hex(hash)) continue;
          if (!reg.singleUse[hash]) {
            reg.singleUse[hash] = {
              label,
              used: false,
              pending: false,
              redeemedAt: null,
              treeCode: null,
              treeUrl: null,
            };
          }
        }
      }

      await this.saveRegistry(reg);
      const allSingle = Object.values(reg.singleUse);
      const usedCount = allSingle.filter((x) => x.used).length;
      return jsonResponse({
        ok: true,
        universalCount: reg.universalHashes.length,
        singleUseTotal: allSingle.length,
        singleUseUsed: usedCount,
        singleUseRemaining: allSingle.length - usedCount,
      });
    }

    // GET /internal/stats
    if (method === "GET" && url.pathname === "/internal/stats") {
      const reg = await this.loadRegistry();
      const allSingle = Object.values(reg.singleUse || {});
      const usedCount = allSingle.filter((x) => x.used).length;
      return jsonResponse({
        ok: true,
        universalCount: (reg.universalHashes || []).length,
        singleUseTotal: allSingle.length,
        singleUseUsed: usedCount,
        singleUseRemaining: allSingle.length - usedCount,
      });
    }

    // POST /internal/verify
    if (method === "POST" && url.pathname === "/internal/verify") {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const allowedRate = await this.checkAndRecordRateLimit(clientIp);
      if (!allowedRate) {
        return jsonResponse({ ok: false, message: "尝试过于频繁，请 5 分钟后再试" }, 429);
      }

      const body = await request.json().catch(() => null);
      const normalized = normalizeInviteCode(body?.code);
      if (!normalized || normalized.length > 48) {
        return jsonResponse({ ok: false, message: "请输入有效的认证码" }, 400);
      }
      const codeHash = await sha256Hex(normalized);
      const reg = await this.loadRegistry();

      const hmacSecret = this.env.INVITE_HMAC_SECRET || "";
      if (!hmacSecret) {
        return jsonResponse({ ok: false, message: "服务端尚未配置认证密钥" }, 503);
      }

      if ((reg.universalHashes || []).includes(codeHash)) {
        const verifyToken = await signVerifyToken(hmacSecret, codeHash, true);
        return jsonResponse({
          ok: true,
          reusable: true,
          alreadyRedeemed: false,
          verifyToken,
          message: "验证通过，填写下方信息即可种树。",
        });
      }

      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (!rec) {
        return jsonResponse({ ok: false, message: "认证码无效或不存在，请核对后重试" }, 400);
      }

      if (rec.used) {
        return jsonResponse({
          ok: true,
          reusable: false,
          alreadyRedeemed: true,
          treeCode: rec.treeCode,
          treeUrl: rec.treeUrl,
          message: "该认证码已使用，已为你找回上次的链接。",
        });
      }

      const verifyToken = await signVerifyToken(hmacSecret, codeHash, false);
      return jsonResponse({
        ok: true,
        reusable: false,
        alreadyRedeemed: false,
        verifyToken,
        message: "验证通过，填写下方信息即可种树。",
      });
    }

    // POST /internal/reserve (atomic check + lock for single-use code before creating tree)
    if (method === "POST" && url.pathname === "/internal/reserve") {
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const allowedRate = await this.checkAndRecordRateLimit(clientIp);
      if (!allowedRate) {
        return jsonResponse({ ok: false, message: "操作过于频繁，请 5 分钟后再试" }, 429);
      }

      const body = await request.json().catch(() => null);
      const normalized = normalizeInviteCode(body?.code);
      const token = body?.verifyToken || "";
      const hmacSecret = this.env.INVITE_HMAC_SECRET || "";
      if (!normalized || !token || !hmacSecret) {
        return jsonResponse({ ok: false, message: "请先完成认证码验证" }, 403);
      }
      const codeHash = await sha256Hex(normalized);
      const tokenCheck = await checkVerifyToken(hmacSecret, token, codeHash);
      if (!tokenCheck.valid) {
        return jsonResponse({ ok: false, message: "认证状态已过期或无效，请重新验证认证码" }, 403);
      }

      const reg = await this.loadRegistry();
      if ((reg.universalHashes || []).includes(codeHash)) {
        return jsonResponse({ ok: true, reusable: true, codeHash });
      }

      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (!rec) {
        return jsonResponse({ ok: false, message: "认证码无效" }, 403);
      }
      if (rec.used) {
        return jsonResponse({
          ok: false,
          alreadyRedeemed: true,
          treeCode: rec.treeCode,
          treeUrl: rec.treeUrl,
          message: "该认证码已使用，已为你找回上次的链接。",
        }, 409);
      }
      if (rec.pending && Date.now() - rec.pendingAt < 30000) {
        return jsonResponse({ ok: false, message: "该认证码正在处理中，请稍候" }, 409);
      }

      const reservationId = randomChars(12);
      rec.pending = true;
      rec.pendingAt = Date.now();
      rec.pendingToken = reservationId;
      await this.saveRegistry(reg);
      return jsonResponse({ ok: true, reusable: false, codeHash, reservationId });
    }

    // POST /internal/commit
    if (method === "POST" && url.pathname === "/internal/commit") {
      const body = await request.json().catch(() => null);
      const { codeHash, treeCode, treeUrl, reservationId } = body || {};
      if (!isValidSha256Hex(codeHash)) {
        return jsonResponse({ ok: false, message: "参数无效" }, 400);
      }
      const reg = await this.loadRegistry();
      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (rec) {
        if (rec.used) {
          return jsonResponse({ ok: false, message: "认证码已核销" }, 409);
        }
        if (!rec.pendingToken || !reservationId || !timingSafeEqual(String(reservationId), String(rec.pendingToken))) {
          return jsonResponse({ ok: false, message: "预占令牌无效或已过期" }, 409);
        }
        rec.pending = false;
        rec.pendingToken = null;
        rec.used = true;
        rec.redeemedAt = new Date().toISOString();
        rec.treeCode = treeCode;
        rec.treeUrl = treeUrl;
        await this.saveRegistry(reg);
      }
      return jsonResponse({ ok: true });
    }

    // POST /internal/release (rollback reservation if tree creation failed)
    if (method === "POST" && url.pathname === "/internal/release") {
      const body = await request.json().catch(() => null);
      const { codeHash, reservationId } = body || {};
      if (!isValidSha256Hex(codeHash)) {
        return jsonResponse({ ok: false, message: "参数无效" }, 400);
      }
      const reg = await this.loadRegistry();
      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (rec && !rec.used) {
        if (!reservationId || !rec.pendingToken || timingSafeEqual(String(reservationId), String(rec.pendingToken))) {
          rec.pending = false;
          rec.pendingToken = null;
          await this.saveRegistry(reg);
        }
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  }
}

export class TreeRoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async verifyOwnerRequest(request, tree) {
    const token = (request.headers.get("X-Owner-Token") || "").trim();
    if (!token) return { supplied: false, isOwner: false, limited: false };
    const clientIp = normalizeRateLimitIp(request.headers.get("CF-Connecting-IP") || "unknown");
    const now = Date.now();
    const failMap = (await this.state.storage.get("ownerAuthFails")) || {};
    for (const k of Object.keys(failMap)) {
      if (!Array.isArray(failMap[k])) {
        delete failMap[k];
        continue;
      }
      failMap[k] = failMap[k].filter((t) => now - t < OWNER_AUTH_WINDOW_MS);
      if (failMap[k].length === 0) delete failMap[k];
    }
    const fails = failMap[clientIp] || [];
    if (fails.length >= OWNER_AUTH_MAX_FAILS) {
      await this.state.storage.put("ownerAuthFails", failMap);
      return { supplied: true, isOwner: false, limited: true };
    }
    const hash = await sha256Hex(token);
    const matched = Boolean(tree && tree.ownerTokenHash && timingSafeEqual(hash, tree.ownerTokenHash));
    if (!matched) {
      fails.push(now);
      failMap[clientIp] = fails;
      await this.state.storage.put("ownerAuthFails", failMap);
      return { supplied: true, isOwner: false, limited: false };
    }
    if (failMap[clientIp]) {
      delete failMap[clientIp];
      await this.state.storage.put("ownerAuthFails", failMap);
    }
    return { supplied: true, isOwner: true, limited: false };
  }

  async checkOrnamentRateLimit(clientIp) {
    const ip = normalizeRateLimitIp(clientIp);
    const now = Date.now();
    const writeMap = (await this.state.storage.get("ornamentRateMap")) || {};
    for (const k of Object.keys(writeMap)) {
      const entry = writeMap[k];
      if (typeof entry === "number") {
        if (now - entry > ORNAMENT_BURST_WINDOW_MS) delete writeMap[k];
        else writeMap[k] = [entry];
      } else if (Array.isArray(entry)) {
        const kept = entry.filter((t) => typeof t === "number" && now - t < ORNAMENT_BURST_WINDOW_MS);
        if (kept.length === 0) delete writeMap[k];
        else writeMap[k] = kept;
      } else {
        delete writeMap[k];
      }
    }
    const history = writeMap[ip] || [];
    const lastWrite = history.length > 0 ? history[history.length - 1] : 0;
    if (now - lastWrite < ORNAMENT_COOLDOWN_MS) {
      return { allowed: false, reason: "cooldown", writeMap };
    }
    if (history.length >= ORNAMENT_BURST_MAX) {
      return { allowed: false, reason: "burst", writeMap };
    }
    return { allowed: true, writeMap, ip, now };
  }

  sanitizeTreeForClient(tree, isOwner) {
    const now = Date.now();
    const unlockMs = new Date(tree.unlockAt).getTime();
    const unlocked = Number.isFinite(unlockMs) ? now >= unlockMs : false;

    const ornaments = (tree.ornaments || []).map((o) => {
      const canRead = unlocked && (!o.privateToOwner || isOwner);
      return {
        id: o.id,
        slot: o.slot,
        ornamentType: o.ornamentType,
        senderName: o.anonymous ? "神秘圣诞老人" : o.senderName,
        anonymous: Boolean(o.anonymous),
        privateToOwner: Boolean(o.privateToOwner),
        createdAt: o.createdAt,
        sealed: !unlocked,
        lockedPrivate: unlocked && Boolean(o.privateToOwner) && !isOwner,
        message: canRead ? o.message : null,
        ownerReply: canRead ? o.ownerReply || "" : "",
      };
    });

    return {
      ok: true,
      isOwner,
      unlocked,
      tree: {
        code: tree.code,
        ownerName: tree.ownerName,
        ownerAvatar: tree.ownerAvatar,
        ownerAvatarDataUrl: tree.ownerAvatarDataUrl || "",
        title: tree.title,
        theme: tree.theme,
        unlockAt: tree.unlockAt,
        allowAnonymous: Boolean(tree.allowAnonymous),
        accepting: Boolean(tree.accepting),
        ornaments,
      },
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    // POST /internal/create
    if (method === "POST" && url.pathname === "/internal/create") {
      const existing = await this.state.storage.get("tree");
      if (existing) return jsonResponse({ ok: false, message: "树号已存在" }, 409);

      const body = await request.json().catch(() => null);
      if (!body || typeof body.ownerName !== "string") {
        return jsonResponse({ ok: false, message: "缺少树主昵称" }, 400);
      }

      const ownerName = sanitizeText(body.ownerName, 18);
      if (!ownerName) return jsonResponse({ ok: false, message: "昵称不能为空" }, 400);

      const firstGrapheme = (text, fallback = "🎄") => {
        const trimmed = String(text || "").trim();
        if (!trimmed) return fallback;
        let first = "";
        if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
          const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
          const step = seg.segment(trimmed)[Symbol.iterator]().next();
          if (!step.done && step.value && step.value.segment) first = step.value.segment;
        }
        if (!first) first = Array.from(trimmed)[0] || fallback;
        return /^[a-z]$/.test(first) ? first.toUpperCase() : first;
      };
      const rawAvatar = sanitizeText(body.ownerAvatar, 12);
      const ownerAvatar = rawAvatar ? firstGrapheme(rawAvatar, "🎄") : firstGrapheme(ownerName, "🎄");
      const ownerAvatarDataUrl = sanitizeAvatarDataUrl(body.ownerAvatarDataUrl);
      if (ownerAvatarDataUrl === null) {
        return jsonResponse({ ok: false, message: "头像格式或体积不合要求，请换一张图片" }, 400);
      }
      const title = sanitizeText(body.title, 28) || "来给我的圣诞树挂个祝福吧";
      const theme = VALID_THEMES.has(body.theme) ? body.theme : "twilight-lake";
      const unlockDate = new Date(body.unlockAt || "");
      if (!isReasonableUnlockDate(unlockDate)) {
        return jsonResponse({ ok: false, message: "解锁时间格式无效" }, 400);
      }

      const ownerToken = `TREE-${randomChars(4)}-${randomChars(4)}`;
      const ownerTokenHash = await sha256Hex(ownerToken);

      const tree = {
        code: body.code,
        ownerName,
        ownerAvatar,
        ownerAvatarDataUrl,
        title,
        theme,
        unlockAt: unlockDate.toISOString(),
        allowAnonymous: body.allowAnonymous !== false,
        accepting: true,
        ownerTokenHash,
        createdAt: new Date().toISOString(),
        ornaments: [],
      };
      await this.state.storage.put("tree", tree);
      return jsonResponse({
        ok: true,
        code: tree.code,
        ownerToken,
        tree: this.sanitizeTreeForClient(tree, true).tree,
      }, 201);
    }

    const tree = await this.state.storage.get("tree");
    if (!tree) {
      return jsonResponse({ ok: false, message: "未找到该树号对应的圣诞树" }, 404);
    }

    // GET /internal/get
    if (method === "GET" && url.pathname === "/internal/get") {
      const auth = await this.verifyOwnerRequest(request, tree);
      if (auth.limited) {
        return jsonResponse({ ok: false, message: "口令尝试过于频繁，请 10 分钟后再试" }, 429);
      }
      return jsonResponse(this.sanitizeTreeForClient(tree, auth.isOwner));
    }

    // PATCH /internal/update (owner only)
    if (method === "PATCH" && url.pathname === "/internal/update") {
      const auth = await this.verifyOwnerRequest(request, tree);
      if (auth.limited) return jsonResponse({ ok: false, message: "口令尝试过于频繁，请 10 分钟后再试" }, 429);
      if (!auth.isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const patch = await request.json().catch(() => null);
      if (!patch || typeof patch !== "object") return jsonResponse({ ok: false, message: "无效请求体" }, 400);

      if (typeof patch.title === "string") {
        const cleanTitle = sanitizeText(patch.title, 28);
        if (cleanTitle) tree.title = cleanTitle;
      }
      if (typeof patch.unlockAt === "string" && patch.unlockAt) {
        const d = new Date(patch.unlockAt);
        if (!isReasonableUnlockDate(d)) {
          return jsonResponse({ ok: false, message: "解锁时间格式无效" }, 400);
        }
        tree.unlockAt = d.toISOString();
      }
      if (typeof patch.accepting === "boolean") tree.accepting = patch.accepting;
      if (typeof patch.allowAnonymous === "boolean") tree.allowAnonymous = patch.allowAnonymous;
      if (typeof patch.theme === "string" && VALID_THEMES.has(patch.theme)) tree.theme = patch.theme;
      if (Object.prototype.hasOwnProperty.call(patch, "ownerAvatarDataUrl")) {
        const cleanAvatar = sanitizeAvatarDataUrl(patch.ownerAvatarDataUrl);
        if (cleanAvatar === null) {
          return jsonResponse({ ok: false, message: "头像图片格式或体积无效" }, 400);
        }
        tree.ownerAvatarDataUrl = cleanAvatar;
      }

      await this.state.storage.put("tree", tree);
      return jsonResponse(this.sanitizeTreeForClient(tree, true));
    }

    // POST /internal/ornaments (add a blessing — NO invite code required for friends)
    if (method === "POST" && url.pathname === "/internal/ornaments") {
      if (!tree.accepting) {
        return jsonResponse({ ok: false, message: "树主已暂停接收新祝福" }, 403);
      }
      if ((tree.ornaments || []).length >= MAX_ORNAMENTS_PER_TREE) {
        return jsonResponse({ ok: false, message: "这棵圣诞树已经挂满祝福啦" }, 409);
      }

      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const rate = await this.checkOrnamentRateLimit(clientIp);
      if (!rate.allowed) {
        const rateMsg = rate.reason === "burst"
          ? "同一网络短时间内挂件过多，请 10 分钟后再试"
          : "提交太快啦，请稍等几秒再挂下一份祝福";
        return jsonResponse({ ok: false, message: rateMsg }, 429);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body.message !== "string") {
        return jsonResponse({ ok: false, message: "请填写祝福语" }, 400);
      }
      const message = sanitizeText(body.message, 200, { multiline: true });
      if (!message) return jsonResponse({ ok: false, message: "祝福语不能为空" }, 400);

      const ornamentType = VALID_ORNAMENTS.has(body.ornamentType) ? body.ornamentType : "envelope";
      const anonymous = Boolean(body.anonymous) && Boolean(tree.allowAnonymous);
      const senderName = anonymous
        ? "神秘圣诞老人"
        : (sanitizeText(body.senderName, 16) || "热心好友");
      const privateToOwner = Boolean(body.privateToOwner);

      const ornamentsList = tree.ornaments || [];
      const usedSlots = new Set(ornamentsList.map((o) => o.slot));
      const maxExistingSlot = ornamentsList.reduce((mx, o) => Math.max(mx, o.slot), -1);
      const maxAllowedSlot = Math.min(
        MAX_ORNAMENTS_PER_TREE - 1,
        (Math.floor(Math.max(maxExistingSlot, 0) / SLOTS_PER_PAGE) + 2) * SLOTS_PER_PAGE - 1
      );
      let slot = Number.isInteger(body.slot) && body.slot >= 0 && body.slot <= maxAllowedSlot && !usedSlots.has(body.slot)
        ? body.slot
        : 0;
      while (usedSlots.has(slot)) slot += 1;

      const item = {
        id: `orn-${Date.now()}-${randomChars(4)}`,
        slot,
        ornamentType,
        senderName,
        anonymous,
        privateToOwner,
        message,
        createdAt: new Date().toISOString(),
        ownerReply: "",
      };

      tree.ornaments.push(item);
      await this.state.storage.put("tree", tree);
      const prevHist = Array.isArray(rate.writeMap[rate.ip]) ? rate.writeMap[rate.ip] : [];
      prevHist.push(rate.now);
      rate.writeMap[rate.ip] = prevHist;
      await this.state.storage.put("ornamentRateMap", rate.writeMap);
      return jsonResponse({ ok: true, id: item.id, slot: item.slot }, 201);
    }

    // POST /internal/ornaments/:id/reply (owner only, unlocked trees only)
    const replyMatch = url.pathname.match(/^\/internal\/ornaments\/([a-zA-Z0-9_-]+)\/reply$/);
    if (method === "POST" && replyMatch) {
      const auth = await this.verifyOwnerRequest(request, tree);
      if (auth.limited) return jsonResponse({ ok: false, message: "口令尝试过于频繁，请 10 分钟后再试" }, 429);
      if (!auth.isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const unlockMs = new Date(tree.unlockAt).getTime();
      const unlocked = Number.isFinite(unlockMs) ? Date.now() >= unlockMs : false;
      if (!unlocked) {
        return jsonResponse({ ok: false, message: "尚未到拆开时间，拆开后即可回复祝福" }, 403);
      }
      const body = await request.json().catch(() => null);
      const reply = sanitizeText(body?.reply, 120);
      const target = (tree.ornaments || []).find((o) => o.id === replyMatch[1]);
      if (!target) return jsonResponse({ ok: false, message: "挂件不存在" }, 404);
      target.ownerReply = reply;
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true });
    }

    // DELETE /internal/ornaments/:id (owner only)
    const delMatch = url.pathname.match(/^\/internal\/ornaments\/([a-zA-Z0-9_-]+)$/);
    if (method === "DELETE" && delMatch) {
      const auth = await this.verifyOwnerRequest(request, tree);
      if (auth.limited) return jsonResponse({ ok: false, message: "口令尝试过于频繁，请 10 分钟后再试" }, 429);
      if (!auth.isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const before = tree.ornaments.length;
      tree.ornaments = tree.ornaments.filter((o) => o.id !== delMatch[1]);
      if (tree.ornaments.length === before) {
        return jsonResponse({ ok: false, message: "挂件不存在" }, 404);
      }
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true });
    }

    // POST /internal/rotate-owner (admin-only recovery of owner passcode)
    if (method === "POST" && url.pathname === "/internal/rotate-owner") {
      const ownerToken = `TREE-${randomChars(4)}-${randomChars(4)}`;
      tree.ownerTokenHash = await sha256Hex(ownerToken);
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true, code: tree.code, ownerToken });
    }

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  }
}

function getInviteStub(env) {
  return env.INVITE_REGISTRY.get(env.INVITE_REGISTRY.idFromName("global"));
}

async function checkAdminAuth(request, env, clientIp) {
  const expected = env.ADMIN_SECRET || "";
  const provided = request.headers.get("X-Admin-Secret") || "";
  const matched = await timingSafeSecretEqual(provided, expected);
  const res = await getInviteStub(env).fetch("https://invite.internal/internal/admin-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": clientIp },
    body: JSON.stringify({ matched }),
  });
  const data = await safeJson(res);
  return {
    authorized: Boolean(data.authorized),
    limited: Boolean(data.limited),
  };
}

export default {
  async fetch(request, env) {
    const corsCtx = resolveCorsContext(request, env);
    const cors = corsCtx.headers;
    const method = request.method.toUpperCase();

    if (method === "OPTIONS") {
      if (!corsCtx.originAllowed) {
        return new Response(null, { status: 403, headers: { Vary: "Origin" } });
      }
      return new Response(null, { status: 204, headers: cors });
    }

    if (method !== "GET" && method !== "HEAD" && corsCtx.origin && !corsCtx.originAllowed) {
      return jsonResponse({ ok: false, message: "请求来源不被允许" }, 403, { Vary: "Origin" });
    }
    const fetchSite = (request.headers.get("Sec-Fetch-Site") || "").trim().toLowerCase();
    if (method !== "GET" && method !== "HEAD" && fetchSite === "cross-site") {
      return jsonResponse({ ok: false, message: "禁止跨站写请求" }, 403, { Vary: "Origin" });
    }

    try {
      const url = new URL(request.url);
      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";

      if ((method === "GET" || method === "HEAD") && url.pathname === "/api/health") {
        return jsonResponse(
          { ok: true, service: "esmorang-blessing-tree", inviteGate: true },
          200,
          cors,
          { headOnly: method === "HEAD" }
        );
      }

      // Admin endpoints for seeding hashed invite codes & inspecting stats
      if (url.pathname === "/api/admin/invites/seed" && method === "POST") {
        const auth = await checkAdminAuth(request, env, clientIp);
        if (auth.limited) return jsonResponse({ ok: false, message: "管理员鉴权失败次数过多，请稍后再试" }, 429, cors);
        if (!auth.authorized) return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
        const parsed = await readJsonBodyWithLimit(request, LIMIT_ADMIN_SEED_BYTES);
        if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
        const res = await getInviteStub(env).fetch("https://invite.internal/internal/seed", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        });
        return jsonResponse(await safeJson(res), res.status, cors);
      }

      if (url.pathname === "/api/admin/invites/stats" && method === "GET") {
        const auth = await checkAdminAuth(request, env, clientIp);
        if (auth.limited) return jsonResponse({ ok: false, message: "管理员鉴权失败次数过多，请稍后再试" }, 429, cors);
        if (!auth.authorized) return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
        const res = await getInviteStub(env).fetch("https://invite.internal/internal/stats");
        return jsonResponse(await safeJson(res), res.status, cors);
      }

      // Admin idempotent seed for default showcase tree (e.g. ESMO26)
      if (url.pathname === "/api/admin/trees/seed-demo" && method === "POST") {
        const auth = await checkAdminAuth(request, env, clientIp);
        if (auth.limited) return jsonResponse({ ok: false, message: "管理员鉴权失败次数过多，请稍后再试" }, 429, cors);
        if (!auth.authorized) return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
        const parsed = await readJsonBodyWithLimit(request, LIMIT_ADMIN_SMALL_BYTES);
        if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
        const body = parsed.data;
        const code = String(body.code || "ESMO26").trim().toUpperCase();
        if (!isValidTreeCode(code)) {
          return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
        }
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
        const res = await stub.fetch("https://tree.internal/internal/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            code,
            ownerName: body.ownerName || "ESMORANG",
            ownerAvatar: body.ownerAvatar || "E",
            title: body.title || "来给我的圣诞树挂个祝福吧",
            theme: body.theme || "twilight-lake",
            unlockAt: body.unlockAt || "2026-12-24T20:00:00+08:00",
            allowAnonymous: true,
          }),
        });
        const data = await safeJson(res);
        if (res.status === 409) {
          return jsonResponse({ ok: true, alreadyExists: true, code }, 200, cors);
        }
        return jsonResponse(data, res.status, cors);
      }

      if (url.pathname === "/api/admin/trees/rotate-owner" && method === "POST") {
        const auth = await checkAdminAuth(request, env, clientIp);
        if (auth.limited) return jsonResponse({ ok: false, message: "管理员鉴权失败次数过多，请稍后再试" }, 429, cors);
        if (!auth.authorized) return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
        const parsed = await readJsonBodyWithLimit(request, LIMIT_ADMIN_SMALL_BYTES);
        if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
        const code = String(parsed.data.code || "").trim().toUpperCase();
        if (!isValidTreeCode(code)) {
          return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
        }
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
        const res = await stub.fetch("https://tree.internal/internal/rotate-owner", { method: "POST" });
        return jsonResponse(await safeJson(res), res.status, cors);
      }

      // POST /api/invite/verify
      if (method === "POST" && url.pathname === "/api/invite/verify") {
        const parsed = await readJsonBodyWithLimit(request, LIMIT_VERIFY_BYTES);
        if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
        const res = await getInviteStub(env).fetch("https://invite.internal/internal/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": clientIp },
          body: JSON.stringify(parsed.data),
        });
        return jsonResponse(await safeJson(res), res.status, cors);
      }

      // POST /api/trees — create a new tree (requires verified inviteCode + verifyToken)
      if (method === "POST" && url.pathname === "/api/trees") {
        const parsed = await readJsonBodyWithLimit(request, LIMIT_TREE_WRITE_BYTES);
        if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
        const body = parsed.data;

        if (!normalizeInviteCode(body.inviteCode) || !body.verifyToken) {
          return jsonResponse({ ok: false, message: "请先完成认证码验证" }, 403, cors);
        }

        // Pre-validate tree fields before reserving single-use invite lock
        const preOwnerName = sanitizeText(body.ownerName, 18);
        if (!preOwnerName) {
          return jsonResponse({ ok: false, message: "昵称不能为空" }, 400, cors);
        }
        const preAvatarDataUrl = sanitizeAvatarDataUrl(body.ownerAvatarDataUrl);
        if (preAvatarDataUrl === null) {
          return jsonResponse({ ok: false, message: "头像格式或体积不合要求，请换一张图片" }, 400, cors);
        }
        const preUnlockDate = new Date(body.unlockAt || "");
        if (!isReasonableUnlockDate(preUnlockDate)) {
          return jsonResponse({ ok: false, message: "解锁时间格式无效" }, 400, cors);
        }

        const inviteStub = getInviteStub(env);
        const reserveRes = await inviteStub.fetch("https://invite.internal/internal/reserve", {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": clientIp },
          body: JSON.stringify({ code: body.inviteCode, verifyToken: body.verifyToken }),
        });
        const reserveData = await safeJson(reserveRes);
        if (!reserveRes.ok || !reserveData.ok) {
          return jsonResponse(reserveData, reserveRes.status, cors);
        }

        const deliveryBase = String(env.DELIVERY_SITE_BASE || "https://tree.esmorang.dev").replace(/\/+$/, "");
        const createPayloadBase = {
          ownerName: preOwnerName,
          ownerAvatar: typeof body.ownerAvatar === "string" ? body.ownerAvatar : "",
          ownerAvatarDataUrl: preAvatarDataUrl,
          title: typeof body.title === "string" ? body.title : "",
          theme: typeof body.theme === "string" ? body.theme : "twilight-lake",
          unlockAt: preUnlockDate.toISOString(),
          allowAnonymous: body.allowAnonymous !== false,
        };
        let createdRes = null;
        let createdData = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          const code = randomChars(8);
          const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
          const res = await stub.fetch("https://tree.internal/internal/create", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...createPayloadBase, code }),
          });
          if (res.status !== 409) {
            createdRes = res;
            createdData = await safeJson(res);
            break;
          }
        }

        if (!createdRes || !createdRes.ok || !createdData?.ok) {
          if (!reserveData.reusable) {
            await inviteStub.fetch("https://invite.internal/internal/release", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                codeHash: reserveData.codeHash,
                reservationId: reserveData.reservationId || "",
              }),
            });
          }
          return jsonResponse(createdData || { ok: false, message: "分配树号冲突，请重试" }, createdRes?.status || 503, cors);
        }

        const treeUrl = `${deliveryBase}/${encodeURIComponent(createdData.code)}`;
        if (!reserveData.reusable) {
          const commitRes = await inviteStub.fetch("https://invite.internal/internal/commit", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              codeHash: reserveData.codeHash,
              reservationId: reserveData.reservationId || "",
              treeCode: createdData.code,
              treeUrl,
            }),
          });
          if (!commitRes.ok) {
            const commitErr = await safeJson(commitRes);
            return jsonResponse(
              { ok: false, message: commitErr.message || "认证码核销冲突，请刷新后重试" },
              commitRes.status || 409,
              cors
            );
          }
        }

        return jsonResponse(
          {
            ...createdData,
            treeUrl,
            reusable: Boolean(reserveData.reusable),
          },
          createdRes.status,
          cors
        );
      }

      // Routes scoped to /api/trees/:code...
      const match = url.pathname.match(/^\/api\/trees\/([A-Za-z0-9]+)(\/.*)?$/);
      if (match) {
        const code = match[1].toUpperCase();
        if (!isValidTreeCode(code)) {
          return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
        }
        const tail = match[2] || "";
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));

        let internalPath = "";
        let maxBodyBytes = 0;
        if ((method === "GET" || method === "HEAD") && tail === "") internalPath = "/internal/get";
        else if (method === "PATCH" && tail === "") {
          internalPath = "/internal/update";
          maxBodyBytes = LIMIT_TREE_WRITE_BYTES;
        } else if (method === "POST" && tail === "/ornaments") {
          internalPath = "/internal/ornaments";
          maxBodyBytes = LIMIT_ORNAMENT_BYTES;
        } else if (method === "POST" && /^\/ornaments\/[a-zA-Z0-9_-]+\/reply$/.test(tail)) {
          internalPath = `/internal${tail}`;
          maxBodyBytes = LIMIT_REPLY_BYTES;
        } else if (method === "DELETE" && /^\/ornaments\/[a-zA-Z0-9_-]+$/.test(tail)) {
          internalPath = `/internal${tail}`;
        } else {
          return jsonResponse({ ok: false, message: "不支持的接口路径" }, 404, cors);
        }

        const forwardHeaders = new Headers();
        if (request.headers.get("X-Owner-Token")) forwardHeaders.set("X-Owner-Token", request.headers.get("X-Owner-Token"));
        forwardHeaders.set("CF-Connecting-IP", clientIp);

        let forwardBody = undefined;
        if (maxBodyBytes > 0) {
          const parsed = await readJsonBodyWithLimit(request, maxBodyBytes);
          if (!parsed.ok) return jsonResponse({ ok: false, message: parsed.message }, parsed.status, cors);
          forwardHeaders.set("Content-Type", "application/json");
          forwardBody = JSON.stringify(parsed.data);
        }

        const doMethod = method === "HEAD" ? "GET" : method;
        const res = await stub.fetch(`https://tree.internal${internalPath}`, {
          method: doMethod,
          headers: forwardHeaders,
          body: forwardBody,
        });
        const data = await safeJson(res);
        return jsonResponse(data, res.status, cors, { headOnly: method === "HEAD" });
      }

      // Dedicated standalone personal tree delivery pages: https://tree.esmorang.dev/<CODE>
      const publicBase = String(env.PUBLIC_SITE_BASE || "https://esmorang.dev").replace(/\/+$/, "");
      const deliveryBase = String(env.DELIVERY_SITE_BASE || "https://tree.esmorang.dev").replace(/\/+$/, "");
      if ((method === "GET" || method === "HEAD") && url.pathname === "/robots.txt") {
        return new Response(method === "HEAD" ? null : "User-agent: *\nDisallow: /\n", {
          status: 200,
          headers: {
            "Content-Type": "text/plain; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
            "X-Content-Type-Options": "nosniff",
            "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
            "Referrer-Policy": "strict-origin-when-cross-origin",
          },
        });
      }
      if ((method === "GET" || method === "HEAD") && (url.pathname === "/" || url.pathname === "")) {
        return new Response(null, {
          status: 302,
          headers: {
            Location: `${publicBase}/workshop/christmas-tree/`,
            "Cache-Control": "no-store",
            "X-Robots-Tag": "noindex, nofollow",
            "X-Content-Type-Options": "nosniff",
            "Referrer-Policy": "strict-origin-when-cross-origin",
            "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
            "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
          },
        });
      }

      const standaloneMatch = url.pathname.match(/^\/([A-Za-z0-9]{4,12})\/?$/);
      if ((method === "GET" || method === "HEAD") && standaloneMatch) {
        const code = standaloneMatch[1].toUpperCase();
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
        const res = await stub.fetch("https://tree.internal/internal/get");
        const data = await safeJson(res);
        const htmlHeaders = {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Robots-Tag": "noindex, nofollow",
          "Referrer-Policy": "strict-origin-when-cross-origin",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
          "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
          "Content-Security-Policy": `default-src 'self' ${publicBase}; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; object-src 'none'; img-src 'self' data: blob: ${publicBase}; style-src 'self' 'unsafe-inline' ${publicBase}; font-src 'self' ${publicBase} data:; script-src 'self' ${publicBase} https://static.cloudflareinsights.com; connect-src 'self' https://tree-api.esmorang.dev ${deliveryBase};`,
        };
        if (!res.ok || !data.ok || !data.tree) {
          return new Response(method === "HEAD" ? null : renderNotFoundPage(publicBase), { status: 404, headers: htmlHeaders });
        }
        return new Response(
          method === "HEAD" ? null : renderStandaloneTreePage({ tree: data.tree, publicBase, deliveryBase }),
          { status: 200, headers: htmlHeaders }
        );
      }

      return jsonResponse({ ok: false, message: "Not Found" }, 404, cors);
    } catch {
      return jsonResponse({ ok: false, message: "服务暂时繁忙，请稍后重试" }, 500, cors);
    }
  },
};

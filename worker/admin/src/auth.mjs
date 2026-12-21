/**
 * Authentication & security headers for admin.esmorang.dev
 *
 * Defense-in-depth design (fail-closed):
 * 1. Primary: Cloudflare Zero Trust Access JWT (`CF-Access-JWT-Assertion` header
 *    or `CF_Authorization` cookie), cryptographically verified against the team's
 *    JWKS endpoint, checking `iss`, `aud`, `exp`, `nbf`, and optional email allowlist.
 * 2. Optional CLI/Breakglass Bearer Token (`ADMIN_VERIFY_TOKEN` Worker Secret):
 *    Strictly `Authorization: Bearer <token>` (never query params), constant-time
 *    verified. Can be removed anytime once Zero Trust Access is active.
 * 3. Fail-closed: if neither Access nor Bearer auth succeeds, returns 401 on all
 *    protected routes (HTML, assets, and `/api/*`).
 */

const JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const jwksCache = new Map();

export const BASE_SECURITY_HEADERS = {
  "Cache-Control": "no-store",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Strict-Transport-Security": "max-age=31536000",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

export const HTML_CSP =
  "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'";

export function withSecurityHeaders(response, { isHtml = false, cspOverride = "" } = {}) {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(BASE_SECURITY_HEADERS)) {
    headers.set(k, v);
  }
  if (isHtml) {
    headers.set("Content-Security-Policy", cspOverride || HTML_CSP);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

export function jsonResponse(data, status = 200, extraHeaders = {}) {
  return withSecurityHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ...extraHeaders,
      },
    })
  );
}

export async function constantTimeEqual(a, b) {
  const strA = String(a || "");
  const strB = String(b || "");
  if (!strA || !strB) return false;
  const enc = new TextEncoder();
  const [hashA, hashB] = await Promise.all([
    crypto.subtle.digest("SHA-256", enc.encode(strA)),
    crypto.subtle.digest("SHA-256", enc.encode(strB)),
  ]);
  const bytesA = new Uint8Array(hashA);
  const bytesB = new Uint8Array(hashB);
  let diff = bytesA.length ^ bytesB.length;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0 && strA.length === strB.length;
}

export function normalizeTeamDomain(raw) {
  const trimmed = String(raw || "")
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/\/+$/, "");
  if (!trimmed) return "";
  if (trimmed.includes(".")) return trimmed.toLowerCase();
  return `${trimmed.toLowerCase()}.cloudflareaccess.com`;
}

export function parseCookie(cookieHeader, name) {
  const raw = String(cookieHeader || "");
  if (!raw) return "";
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      const rawVal = part.slice(idx + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return "";
      }
    }
  }
  return "";
}

export function extractBearerToken(request) {
  const auth = String(request?.headers?.get?.("Authorization") || "").trim();
  if (auth.toLowerCase().startsWith("bearer ")) {
    return auth.slice(7).trim();
  }
  return "";
}

export function extractAccessJwt(request) {
  const fromHeader = String(request?.headers?.get?.("CF-Access-JWT-Assertion") || "").trim();
  if (fromHeader) return fromHeader;
  return parseCookie(request?.headers?.get?.("Cookie"), "CF_Authorization");
}

function base64UrlToUint8Array(str) {
  const normalized = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  const binary = atob(normalized + pad);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function decodeJwtPart(segment) {
  const bytes = base64UrlToUint8Array(segment);
  return JSON.parse(new TextDecoder().decode(bytes));
}

async function fetchJwksKeys(teamDomain, { fetchImpl = fetch, forceRefresh = false, nowMs = Date.now() } = {}) {
  const cached = jwksCache.get(teamDomain);
  if (!forceRefresh && cached && cached.expiresAt > nowMs) {
    return cached.keys;
  }
  const certsUrl = `https://${teamDomain}/cdn-cgi/access/certs`;
  const res = await fetchImpl(certsUrl, {
    headers: { Accept: "application/json" },
  });
  if (!res.ok) {
    throw new Error(`jwks_fetch_failed_${res.status}`);
  }
  const data = await res.json();
  const keys = Array.isArray(data?.keys) ? data.keys : [];
  jwksCache.set(teamDomain, { keys, expiresAt: nowMs + JWKS_CACHE_TTL_MS });
  return keys;
}

export function clearJwksCache() {
  jwksCache.clear();
}

export async function verifyAccessJwt(token, env, { fetchImpl = fetch, nowSec = Math.floor(Date.now() / 1000) } = {}) {
  const teamDomain = normalizeTeamDomain(env?.CF_ACCESS_TEAM_DOMAIN);
  const expectedAud = String(env?.CF_ACCESS_AUD || "").trim();
  if (!teamDomain || !expectedAud) {
    return { ok: false, reason: "access_not_configured" };
  }

  const parts = String(token || "").split(".");
  if (parts.length !== 3) {
    return { ok: false, reason: "malformed_jwt" };
  }

  let header;
  let payload;
  try {
    header = decodeJwtPart(parts[0]);
    payload = decodeJwtPart(parts[1]);
  } catch {
    return { ok: false, reason: "invalid_jwt_json" };
  }

  if (header?.alg !== "RS256") {
    return { ok: false, reason: "unsupported_alg" };
  }

  const expectedIss = `https://${teamDomain}`;
  if (String(payload?.iss || "").replace(/\/+$/, "").toLowerCase() !== expectedIss) {
    return { ok: false, reason: "invalid_issuer" };
  }

  const audList = Array.isArray(payload?.aud) ? payload.aud : [payload?.aud];
  if (!audList.includes(expectedAud)) {
    return { ok: false, reason: "invalid_audience" };
  }

  if (!Number.isFinite(Number(payload?.exp)) || Number(payload.exp) <= nowSec) {
    return { ok: false, reason: "token_expired" };
  }
  if (payload?.nbf !== undefined) {
    const nbfNum = Number(payload.nbf);
    if (!Number.isFinite(nbfNum) || nbfNum > nowSec + 60) {
      return { ok: false, reason: "token_not_yet_valid" };
    }
  }

  const allowedEmailsRaw = String(env?.CF_ACCESS_ALLOWED_EMAILS || "").trim();
  const email = String(payload?.email || "").trim().toLowerCase();
  if (allowedEmailsRaw) {
    const allowedSet = new Set(
      allowedEmailsRaw
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean)
    );
    if (!email || !allowedSet.has(email)) {
      return { ok: false, reason: "email_not_allowed" };
    }
  }

  const nowMs = nowSec * 1000;
  let keys;
  try {
    keys = await fetchJwksKeys(teamDomain, { fetchImpl, forceRefresh: false, nowMs });
  } catch {
    return { ok: false, reason: "jwks_unavailable" };
  }

  let jwk = keys.find((k) => !header.kid || k.kid === header.kid);
  if (!jwk && header.kid) {
    try {
      keys = await fetchJwksKeys(teamDomain, { fetchImpl, forceRefresh: true, nowMs });
      jwk = keys.find((k) => k.kid === header.kid);
    } catch {
      return { ok: false, reason: "jwks_unavailable" };
    }
  }
  if (!jwk) {
    return { ok: false, reason: "unknown_signing_key" };
  }

  try {
    const cryptoKey = await crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"]
    );
    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToUint8Array(parts[2]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signature, signingInput);
    if (!valid) {
      return { ok: false, reason: "invalid_signature" };
    }
  } catch {
    return { ok: false, reason: "signature_verify_error" };
  }

  return {
    ok: true,
    method: "cloudflare_access",
    email: email || "verified-user",
    sub: String(payload?.sub || ""),
  };
}

export async function authenticateRequest(request, env, opts = {}) {
  const accessConfigured = Boolean(
    normalizeTeamDomain(env?.CF_ACCESS_TEAM_DOMAIN) && String(env?.CF_ACCESS_AUD || "").trim()
  );

  // 1. Primary: Cloudflare Zero Trust Access JWT
  const accessJwt = extractAccessJwt(request);
  if (accessConfigured && accessJwt) {
    const res = await verifyAccessJwt(accessJwt, env, opts);
    if (res.ok) return res;
    // If an Access JWT was presented but invalid, reject immediately unless fallback bearer is explicitly provided
    const bearer = extractBearerToken(request);
    const verifyToken = String(env?.ADMIN_VERIFY_TOKEN || "").trim();
    if (!bearer || !verifyToken) {
      return { ok: false, reason: res.reason, accessConfigured };
    }
  }

  // 2. Optional CLI/Breakglass Bearer Token (strictly header-only, never query param)
  const bearer = extractBearerToken(request);
  const verifyToken = String(env?.ADMIN_VERIFY_TOKEN || "").trim();
  if (verifyToken && bearer && (await constantTimeEqual(bearer, verifyToken))) {
    return {
      ok: true,
      method: "bearer_verify",
      email: "admin-cli",
      sub: "bearer",
    };
  }

  return {
    ok: false,
    reason: accessConfigured ? "access_jwt_required" : "auth_required",
    accessConfigured,
  };
}

const UNAUTHORIZED_CSS =
  'body{margin:0;min-height:100vh;display:grid;place-items:center;background:#F6F5F0;color:#161B22;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",system-ui,sans-serif;padding:24px;}' +
  ".card{max-width:440px;width:100%;background:#FFFFFF;border:1px solid #DEDCD3;border-radius:14px;padding:28px 26px;box-shadow:0 8px 24px rgba(22,27,34,.05);}" +
  ".tag{display:inline-block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#9A7230;background:#F7F1E3;border:1px solid #E8D9B5;padding:3px 10px;border-radius:999px;margin-bottom:14px;}" +
  "h1{margin:0 0 10px;font-size:20px;color:#161B22;}" +
  "p{margin:0 0 18px;font-size:14px;line-height:1.65;color:#55606E;}" +
  "a{display:inline-block;font-size:13px;color:#1E4D8C;text-decoration:none;border:1px solid #1E4D8C;padding:7px 14px;border-radius:8px;}";

export async function getUnauthorizedCsp() {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(UNAUTHORIZED_CSS));
  let bin = "";
  for (const b of new Uint8Array(digest)) bin += String.fromCharCode(b);
  const hash = btoa(bin);
  return HTML_CSP.replace("style-src 'self'", `style-src 'self' 'sha256-${hash}'`);
}

export function buildUnauthorizedHtml(accessConfigured) {
  const desc = accessConfigured
    ? "该后台受 Cloudflare Zero Trust Access 保护，请通过管理员身份登录后访问。"
    : "该后台处于安全锁定状态（Zero Trust Access 尚未完成绑定），已拦截所有未授权访问。";
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>401 · 仅限管理员访问 · ESMORANG</title>
  <style>${UNAUTHORIZED_CSS}</style>
</head>
<body>
  <main class="card">
    <span class="tag">401 Unauthorized</span>
    <h1>仅限管理员访问</h1>
    <p>${desc}</p>
    <a href="https://esmorang.dev/">返回 esmorang.dev</a>
  </main>
</body>
</html>`;
}

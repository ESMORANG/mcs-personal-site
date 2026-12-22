const DEFAULT_UPSTREAM_API_BASE = "https://passai.vip";
const UPSTREAM_TIMEOUT_MS = 25000;
const MAX_POST_BODY_BYTES = 16 * 1024;
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT_LOOKUP_MAX = 40;
const RATE_LIMIT_POLL_MAX = 90;
const RATE_LIMIT_TELEMETRY_MAX = 90;
const RATE_LIMIT_WRITE_MAX = 120;
const RATE_MAP_MAX_KEYS = 2000;

const rateBuckets = new Map();

export function resetProxyRateLimits() {
  rateBuckets.clear();
}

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

function checkEdgeRateLimit(request, scope, maxAllowed) {
  const ip = normalizeRateLimitIp(request.headers.get("CF-Connecting-IP") || "");
  const key = `${scope}:${ip}`;
  const now = Date.now();
  if (rateBuckets.size > RATE_MAP_MAX_KEYS) {
    for (const [k, tsList] of rateBuckets.entries()) {
      const kept = tsList.filter((t) => now - t < RATE_WINDOW_MS);
      if (kept.length === 0) rateBuckets.delete(k);
      else rateBuckets.set(k, kept);
    }
  }
  const existing = (rateBuckets.get(key) || []).filter(
    (t) => now - t < RATE_WINDOW_MS,
  );
  if (existing.length >= maxAllowed) {
    rateBuckets.set(key, existing);
    return false;
  }
  existing.push(now);
  rateBuckets.set(key, existing);
  return true;
}

export function resolveUpstreamBase(configuredBase) {
  try {
    const parsed = new URL(
      String(configuredBase || DEFAULT_UPSTREAM_API_BASE).trim(),
    );
    if (parsed.protocol !== "https:") {
      return DEFAULT_UPSTREAM_API_BASE;
    }
    return parsed.origin;
  } catch {
    return DEFAULT_UPSTREAM_API_BASE;
  }
}

function jsonResponse(payload, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...extraHeaders,
    },
  });
}

function sanitizeText(value, maxLen = 512) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\x00-\x1F\x7F-\x9F\u202A-\u202E\u2066-\u2069]/g, "")
    .trim()
    .slice(0, maxLen);
}

function sanitizeSecretInput(value, maxLen = 256) {
  if (typeof value !== "string") return "";
  return value
    .replace(/[\x00-\x1F\x7F]/g, "")
    .slice(0, maxLen);
}

function validateSameOriginWrite(request, incomingUrl) {
  const origin = (request.headers.get("Origin") || "").trim();
  if (origin && origin !== incomingUrl.origin) {
    return { ok: false, status: 403, error: "请求来源不被允许" };
  }
  const fetchSite = (request.headers.get("Sec-Fetch-Site") || "")
    .trim()
    .toLowerCase();
  if (fetchSite === "cross-site") {
    return { ok: false, status: 403, error: "禁止跨站写请求" };
  }
  const contentType = (request.headers.get("Content-Type") || "")
    .trim()
    .toLowerCase();
  if (!/^application\/json(?:\s*;|$)/.test(contentType)) {
    return {
      ok: false,
      status: 415,
      error: "仅支持 application/json 请求",
    };
  }
  return { ok: true };
}

async function readJsonBodyWithLimit(request, maxBytes) {
  const contentLen = request.headers.get("Content-Length");
  if (contentLen !== null) {
    const declared = Number(contentLen);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return { ok: false, status: 413, error: "请求内容过大" };
    }
  }
  if (!request.body) {
    return { ok: false, status: 400, error: "请求体不能为空" };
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
          return { ok: false, status: 413, error: "请求内容过大" };
        }
        chunks.push(value);
      }
    }
  } catch {
    return { ok: false, status: 400, error: "读取请求体失败" };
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
      return { ok: false, status: 400, error: "请求体格式无效" };
    }
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: "请求体必须是合法 JSON" };
  }
}

async function fetchUpstreamJson(targetUrl, init, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetchImpl(targetUrl, {
      ...init,
      redirect: "manual",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "ESMORANG-AI-Sub3-Worker/1.0",
        ...(init.headers || {}),
      },
    });

    if (res.status >= 300 && res.status < 400) {
      return jsonResponse(
        {
          success: false,
          error: "代开通道返回异常重定向，已拦截",
          upstreamStatus: res.status,
        },
        502,
      );
    }

    const rawText = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonResponse(
        {
          success: false,
          error: "服务接口返回了非 JSON 数据，请稍后重试",
          upstreamStatus: res.status,
        },
        res.ok ? 502 : res.status,
      );
    }

    return jsonResponse(parsed, res.status);
  } catch (err) {
    const isTimeout = err && err.name === "AbortError";
    return jsonResponse(
      {
        success: false,
        error: isTimeout
          ? "代开通道响应超时，请稍后刷新进度确认（切勿重复扣次提交）"
          : "代开通道暂时无法连接，请稍后重试",
      },
      isTimeout ? 504 : 502,
    );
  } finally {
    clearTimeout(timer);
  }
}

export async function handleApiOrders(request, env = {}, fetchImpl = fetch) {
  const method = (request.method || "GET").toUpperCase();
  if (method !== "GET") {
    return jsonResponse(
      { success: false, error: "Method Not Allowed" },
      405,
      { Allow: "GET" },
    );
  }

  const incoming = new URL(request.url);
  const realtimeStats = incoming.searchParams.get("realtimeStats");
  const checkCard = sanitizeText(incoming.searchParams.get("checkCard"), 128);

  const upstreamBase = resolveUpstreamBase(env?.UPSTREAM_API_BASE);
  const upstreamUrl = new URL("/api/orders", upstreamBase);

  if (realtimeStats === "1") {
    if (!checkEdgeRateLimit(request, "orders-stats", RATE_LIMIT_TELEMETRY_MAX)) {
      return jsonResponse(
        { success: false, error: "状态刷新过于频繁，请稍后再试" },
        429,
      );
    }
    upstreamUrl.searchParams.set("realtimeStats", "1");
    upstreamUrl.searchParams.set("channel", "sub3");
  } else if (checkCard) {
    if (checkCard.length < 4) {
      return jsonResponse(
        { success: false, error: "卡密格式过短，请核对后重试" },
        400,
      );
    }
    if (!checkEdgeRateLimit(request, "orders-check", RATE_LIMIT_LOOKUP_MAX)) {
      return jsonResponse(
        { success: false, error: "预检请求过于频繁，请 5 分钟后再试" },
        429,
      );
    }
    upstreamUrl.searchParams.set("checkCard", checkCard);
    upstreamUrl.searchParams.set("channel", "sub3");
  } else {
    return jsonResponse(
      {
        success: false,
        error: "缺少有效参数：仅支持 realtimeStats=1 或 checkCard",
      },
      400,
    );
  }

  return fetchUpstreamJson(
    upstreamUrl.toString(),
    { method: "GET" },
    fetchImpl,
  );
}

export async function handleApiGeminiPro(
  request,
  env = {},
  fetchImpl = fetch,
) {
  const method = (request.method || "GET").toUpperCase();
  const incoming = new URL(request.url);
  const upstreamBase = resolveUpstreamBase(env?.UPSTREAM_API_BASE);

  if (method === "GET") {
    const mode = sanitizeText(incoming.searchParams.get("mode"), 32);
    const q = sanitizeText(incoming.searchParams.get("q"), 128);
    const orderIds = sanitizeText(incoming.searchParams.get("orderIds"), 2048);

    const upstreamUrl = new URL("/api/geminipro", upstreamBase);

    if (mode) {
      if (mode !== "config" && mode !== "stats") {
        return jsonResponse(
          { success: false, error: "不支持的 mode 参数" },
          400,
        );
      }
      if (!checkEdgeRateLimit(request, "geminipro-mode", RATE_LIMIT_TELEMETRY_MAX)) {
        return jsonResponse(
          { success: false, error: "状态拉取过于频繁，请稍后再试" },
          429,
        );
      }
      upstreamUrl.searchParams.set("mode", mode);
    } else if (q) {
      if (q.length < 4) {
        return jsonResponse(
          {
            success: false,
            error: "查询关键字过短，请输入完整的邮箱、卡密或单号",
          },
          400,
        );
      }
      if (!checkEdgeRateLimit(request, "geminipro-q", RATE_LIMIT_LOOKUP_MAX)) {
        return jsonResponse(
          { success: false, error: "查询过于频繁，请 5 分钟后再试" },
          429,
        );
      }
      upstreamUrl.searchParams.set("q", q);
    } else if (orderIds) {
      const cleanedIds = orderIds
        .split(",")
        .map((id) => id.trim())
        .filter((id) => /^[a-zA-Z0-9_-]{3,80}$/.test(id))
        .slice(0, 50);
      if (cleanedIds.length === 0) {
        return jsonResponse(
          { success: false, error: "orderIds 格式无效" },
          400,
        );
      }
      if (!checkEdgeRateLimit(request, "geminipro-orderIds", RATE_LIMIT_POLL_MAX)) {
        return jsonResponse(
          { success: false, error: "进度轮询过于频繁，请稍后再试" },
          429,
        );
      }
      upstreamUrl.searchParams.set("orderIds", cleanedIds.join(","));
    } else {
      return jsonResponse(
        {
          success: false,
          error: "缺少查询参数：请提供 mode、q 或 orderIds",
        },
        400,
      );
    }

    return fetchUpstreamJson(
      upstreamUrl.toString(),
      { method: "GET" },
      fetchImpl,
    );
  }

  if (method === "POST") {
    const originCheck = validateSameOriginWrite(request, incoming);
    if (!originCheck.ok) {
      return jsonResponse(
        { success: false, error: originCheck.error },
        originCheck.status,
      );
    }
    if (!checkEdgeRateLimit(request, "geminipro-post", RATE_LIMIT_WRITE_MAX)) {
      return jsonResponse(
        { success: false, error: "提交请求过于频繁，请稍后再试" },
        429,
      );
    }

    const parsedBody = await readJsonBodyWithLimit(request, MAX_POST_BODY_BYTES);
    if (!parsedBody.ok) {
      return jsonResponse(
        { success: false, error: parsedBody.error },
        parsedBody.status,
      );
    }
    const body = parsedBody.data;

    const action = sanitizeText(body.action || "submit_sub3", 32);
    let forwardPayload;

    if (action === "submit_sub3") {
      const cardCode = sanitizeText(body.cardCode, 128);
      const email = sanitizeText(body.email, 254);
      const password = sanitizeSecretInput(body.password, 256);
      const twofa = sanitizeText(body.twofa, 256);
      const recoveryEmail = sanitizeText(body.recovery_email, 254);

      if (!cardCode || !email || !password || !twofa) {
        return jsonResponse(
          {
            success: false,
            error: "请完整填写卡密、Google 账号邮箱、密码以及 2FA 密钥或备用码",
          },
          400,
        );
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(
          { success: false, error: "Google 账号邮箱格式不正确" },
          400,
        );
      }

      if (/^\d{6}$/.test(twofa.replace(/\s+/g, ""))) {
        return jsonResponse(
          {
            success: false,
            error: "请填写 16～32 位 2FA 密钥或 8 位备用码，不要填写 6 位动态验证码",
          },
          400,
        );
      }

      if (recoveryEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoveryEmail)) {
        return jsonResponse(
          { success: false, error: "辅助邮箱格式不正确" },
          400,
        );
      }

      forwardPayload = {
        action: "submit_sub3",
        cardCode,
        email,
        password,
        twofa,
      };
      if (recoveryEmail) {
        forwardPayload.recovery_email = recoveryEmail;
      }
    } else if (action === "cancel_sub3") {
      const orderId = sanitizeText(body.orderId, 128);
      const cardCode = sanitizeText(body.cardCode, 128);
      if (!orderId || !cardCode) {
        return jsonResponse(
          {
            success: false,
            error: "取消排队需要提供 orderId 与下单卡密 cardCode",
          },
          400,
        );
      }
      forwardPayload = {
        action: "cancel_sub3",
        orderId,
        cardCode,
      };
    } else {
      return jsonResponse(
        { success: false, error: "不支持的 action 操作" },
        400,
      );
    }

    const upstreamUrl = new URL("/api/geminipro", upstreamBase);
    return fetchUpstreamJson(
      upstreamUrl.toString(),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(forwardPayload),
      },
      fetchImpl,
    );
  }

  return jsonResponse(
    { success: false, error: "Method Not Allowed" },
    405,
    { Allow: "GET, POST" },
  );
}

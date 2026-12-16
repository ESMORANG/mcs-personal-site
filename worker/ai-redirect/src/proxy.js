const DEFAULT_UPSTREAM_API_BASE = "https://passai.vip";
const UPSTREAM_TIMEOUT_MS = 25000;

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
      "Referrer-Policy": "strict-origin-when-cross-origin",
      ...extraHeaders,
    },
  });
}

function sanitizeText(value, maxLen = 512) {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

async function fetchUpstreamJson(targetUrl, init, fetchImpl = fetch) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetchImpl(targetUrl, {
      ...init,
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "ESMORANG-AI-Sub3-Worker/1.0",
        ...(init.headers || {}),
      },
    });

    const rawText = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      return jsonResponse(
        {
          success: false,
          error: "上游接口返回了非 JSON 数据，请稍后重试",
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
          ? "上游通道响应超时，请稍后刷新进度确认（切勿重复扣次提交）"
          : "上游通道暂时无法连接，请稍后重试",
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
    upstreamUrl.searchParams.set("realtimeStats", "1");
    upstreamUrl.searchParams.set("channel", "sub3");
  } else if (checkCard) {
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
  const upstreamBase = resolveUpstreamBase(env?.UPSTREAM_API_BASE);

  if (method === "GET") {
    const incoming = new URL(request.url);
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
      upstreamUrl.searchParams.set("mode", mode);
    } else if (q) {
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
    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse(
        { success: false, error: "请求体必须是合法 JSON" },
        400,
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return jsonResponse(
        { success: false, error: "请求体格式无效" },
        400,
      );
    }

    const action = sanitizeText(body.action || "submit_sub3", 32);
    let forwardPayload;

    if (action === "submit_sub3") {
      const cardCode = sanitizeText(body.cardCode, 128);
      const email = sanitizeText(body.email, 254);
      const password =
        typeof body.password === "string" ? body.password.slice(0, 256) : "";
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

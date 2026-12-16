import { handleApiGeminiPro, handleApiOrders } from "./proxy.js";
import { renderSub3Page } from "./sub3-page.js";
import { renderGuidePage } from "./guide-page.js";

const DEFAULT_TARGET_URL = "https://linlinai.com/r/E08B8B";
const DEFAULT_SHOP_URL = "https://esmorang.dev/workshop/gemini-3m/";

const HTML_CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://i.ibb.co",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

export function resolveShopUrl(configuredShopUrl) {
  try {
    const parsed = new URL(String(configuredShopUrl || DEFAULT_SHOP_URL).trim());
    if (parsed.protocol !== "https:") {
      return DEFAULT_SHOP_URL;
    }
    return parsed.toString();
  } catch {
    return DEFAULT_SHOP_URL;
  }
}

export function resolveTargetUrl(requestUrl, configuredTarget) {
  let target;
  try {
    target = new URL(String(configuredTarget || DEFAULT_TARGET_URL).trim());
    if (target.protocol !== "https:") {
      target = new URL(DEFAULT_TARGET_URL);
    }
  } catch {
    target = new URL(DEFAULT_TARGET_URL);
  }

  const incoming = new URL(requestUrl);
  for (const [key, value] of incoming.searchParams.entries()) {
    if (!target.searchParams.has(key)) {
      target.searchParams.append(key, value);
    }
  }
  return target.toString();
}

function htmlResponse(html, method) {
  return new Response(method === "HEAD" ? null : html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Content-Security-Policy": HTML_CSP,
    },
  });
}

function redirectResponse(location) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: location,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export async function handleFetch(request, env = {}, fetchImpl = fetch) {
  const method = (request.method || "GET").toUpperCase();
  const incoming = new URL(request.url);
  const pathname = incoming.pathname;

  // Same-origin API proxy routes for /sub3
  if (pathname === "/api/orders") {
    return handleApiOrders(request, env, fetchImpl);
  }
  if (pathname === "/api/geminipro") {
    return handleApiGeminiPro(request, env, fetchImpl);
  }

  // Non-API routes only allow GET and HEAD
  if (method !== "GET" && method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: {
        Allow: "GET, HEAD",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  if (pathname === "/robots.txt") {
    const body = method === "HEAD" ? null : "User-agent: *\nDisallow: /\n";
    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const shopUrl = resolveShopUrl(env?.SHOP_URL);
  const isLegacyAiHost = incoming.hostname.toLowerCase() === "ai.esmorang.dev";

  // 3-month card redemption pages
  if (pathname === "/sub3" || pathname === "/sub3/") {
    return htmlResponse(renderSub3Page({ shopUrl }), method);
  }
  if (pathname === "/sub3-guide" || pathname === "/sub3-guide/") {
    return htmlResponse(renderGuidePage({ shopUrl }), method);
  }
  if (pathname === "/guide" || pathname === "/guide/") {
    return redirectResponse(new URL("/sub3-guide", incoming.origin).toString());
  }

  if (isLegacyAiHost) {
    if (
      pathname === "/redeem" ||
      pathname === "/redeem/" ||
      (pathname === "/" && incoming.searchParams.get("tab") === "sub3")
    ) {
      return redirectResponse(new URL("/sub3", incoming.origin).toString());
    }
    // Preserve legacy root/subpath redirect on ai.esmorang.dev during migration
    const destination = resolveTargetUrl(request.url, env?.TARGET_URL);
    return redirectResponse(destination);
  }

  // Dedicated redemption domain (redeem.esmorang.dev): root serves redemption center directly
  if (pathname === "/") {
    return htmlResponse(renderSub3Page({ shopUrl }), method);
  }

  return redirectResponse(new URL("/", incoming.origin).toString());
}

export default {
  async fetch(request, env = {}) {
    return handleFetch(request, env, fetch);
  },
};

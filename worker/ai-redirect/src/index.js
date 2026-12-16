import { handleApiGeminiPro, handleApiOrders } from "./proxy.js";
import { renderSub3Page } from "./sub3-page.js";
import { renderGuidePage } from "./guide-page.js";

const DEFAULT_TARGET_URL = "https://linlinai.com/r/E08B8B";
const DEFAULT_SHOP_URL = "https://esmorang.dev/workshop/gemini-3m/";

function createCspNonce() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  let bin = "";
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function buildHtmlCsp(nonce) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}'`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: https://i.ibb.co",
    "connect-src 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

const SECURITY_BASE_HEADERS = {
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
};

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

function htmlResponse(renderFn, renderArgs, method) {
  const nonce = createCspNonce();
  const html = method === "HEAD" ? null : renderFn({ ...renderArgs, cspNonce: nonce });
  return new Response(html, {
    status: 200,
    headers: {
      ...SECURITY_BASE_HEADERS,
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": buildHtmlCsp(nonce),
    },
  });
}

function redirectResponse(location) {
  return new Response(null, {
    status: 302,
    headers: {
      ...SECURITY_BASE_HEADERS,
      Location: location,
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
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
        ...SECURITY_BASE_HEADERS,
        Allow: "GET, HEAD",
        "Cache-Control": "no-store",
      },
    });
  }

  if (pathname === "/robots.txt") {
    const body = method === "HEAD" ? null : "User-agent: *\nDisallow: /\n";
    return new Response(body, {
      status: 200,
      headers: {
        ...SECURITY_BASE_HEADERS,
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }

  const shopUrl = resolveShopUrl(env?.SHOP_URL);
  const isLegacyAiHost = incoming.hostname.toLowerCase() === "ai.esmorang.dev";

  // 3-month card redemption pages
  if (pathname === "/sub3" || pathname === "/sub3/") {
    return htmlResponse(renderSub3Page, { shopUrl }, method);
  }
  if (pathname === "/sub3-guide" || pathname === "/sub3-guide/") {
    return htmlResponse(renderGuidePage, { shopUrl }, method);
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
    return htmlResponse(renderSub3Page, { shopUrl }, method);
  }

  return redirectResponse(new URL("/", incoming.origin).toString());
}

export default {
  async fetch(request, env = {}) {
    return handleFetch(request, env, fetch);
  },
};

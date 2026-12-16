import { handleApiGeminiPro, handleApiOrders } from "./proxy.js";
import { renderSub3Page } from "./sub3-page.js";
import { renderGuidePage } from "./guide-page.js";

const DEFAULT_TARGET_URL = "https://linlinai.com/r/E08B8B";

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

  // 3-month card redemption pages
  if (pathname === "/sub3" || pathname === "/sub3/") {
    return htmlResponse(renderSub3Page(), method);
  }
  if (pathname === "/sub3-guide" || pathname === "/sub3-guide/") {
    return htmlResponse(renderGuidePage(), method);
  }
  if (
    pathname === "/redeem" ||
    pathname === "/redeem/" ||
    (pathname === "/" && incoming.searchParams.get("tab") === "sub3")
  ) {
    return redirectResponse(new URL("/sub3", incoming.origin).toString());
  }

  // Preserve root and all other paths redirecting to the storefront
  const destination = resolveTargetUrl(request.url, env?.TARGET_URL);
  return redirectResponse(destination);
}

export default {
  async fetch(request, env = {}) {
    return handleFetch(request, env, fetch);
  },
};

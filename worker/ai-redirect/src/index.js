const DEFAULT_TARGET_URL = "https://linlinai.com/r/E08B8B";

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

export default {
  async fetch(request, env = {}) {
    const method = (request.method || "GET").toUpperCase();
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

    const incoming = new URL(request.url);
    if (incoming.pathname === "/robots.txt") {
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

    const destination = resolveTargetUrl(request.url, env?.TARGET_URL);
    return new Response(null, {
      status: 302,
      headers: {
        Location: destination,
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "X-Content-Type-Options": "nosniff",
      },
    });
  },
};

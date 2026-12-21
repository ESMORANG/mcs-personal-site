import {
  authenticateRequest,
  buildUnauthorizedHtml,
  jsonResponse,
  normalizeTeamDomain,
  withSecurityHeaders,
} from "./auth.mjs";
import { AdminLedgerDO } from "./ledger-do.mjs";
import {
  clampDays,
  fetchCloudflareAnalytics,
  fetchHubOverview,
  fetchKbRanking,
  fetchRedeemHealth,
} from "./sources.mjs";
import { DASHBOARD_CSS } from "./ui-css.mjs";
import { FAVICON_SVG, renderDashboardHtml } from "./ui-html.mjs";
import { DASHBOARD_JS } from "./ui-js.mjs";

export { AdminLedgerDO };

async function getLedgerFromDo(env) {
  if (!env?.ADMIN_DO) {
    return {
      month: new Date().toISOString().slice(0, 7),
      summary: {
        thisMonth: { orders: 0, gross: 0, net: 0, records: 0 },
        last30d: { orders: 0, gross: 0, net: 0, records: 0 },
        allTime: { orders: 0, gross: 0, net: 0, records: 0 },
      },
      entries: [],
    };
  }
  const stub = env.ADMIN_DO.get(env.ADMIN_DO.idFromName("admin-ledger-v1"));
  const res = await stub.fetch("https://do.internal/internal/ledger");
  const data = await res.json();
  return data;
}

export async function handleAdminFetch(request, env, { fetchImpl = fetch, nowMs = Date.now() } = {}) {
  const url = new URL(request.url);
  const method = String(request.method || "GET").toUpperCase();

  // Public minimal health & robots endpoints (zero sensitive data)
  if (url.pathname === "/robots.txt" && (method === "GET" || method === "HEAD")) {
    return withSecurityHeaders(
      new Response("User-agent: *\nDisallow: /\n", {
        status: 200,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      })
    );
  }

  if (url.pathname === "/api/health" && (method === "GET" || method === "HEAD")) {
    const accessConfigured = Boolean(
      normalizeTeamDomain(env?.CF_ACCESS_TEAM_DOMAIN) && String(env?.CF_ACCESS_AUD || "").trim()
    );
    return jsonResponse({
      ok: true,
      service: "esmorang-admin",
      accessConfigured,
      ts: nowMs,
    });
  }

  // Strictly block external calls to DO internal paths
  if (url.pathname.startsWith("/internal/")) {
    return jsonResponse({ ok: false, error: "not_found" }, 404);
  }

  // Authenticate EVERY remaining route (HTML, assets, and all /api/* endpoints)
  const auth = await authenticateRequest(request, env, {
    fetchImpl,
    nowSec: Math.floor(nowMs / 1000),
  });

  if (!auth.ok) {
    if (url.pathname.startsWith("/api/")) {
      return jsonResponse(
        {
          ok: false,
          error: "unauthorized",
          reason: auth.reason,
        },
        401,
        { "WWW-Authenticate": 'Bearer realm="esmorang-admin"' }
      );
    }
    return withSecurityHeaders(
      new Response(buildUnauthorizedHtml(auth.accessConfigured), {
        status: 401,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
      { isHtml: true }
    );
  }

  // Authenticated UI shell & first-party assets
  if (url.pathname === "/" && (method === "GET" || method === "HEAD")) {
    const html = renderDashboardHtml({
      email: auth.email,
      authMethod: auth.method,
      linlinMerchantUrl: env?.LINLIN_MERCHANT_URL || "https://linlinai.com",
      linlinStoreUrl: env?.LINLIN_STORE_URL || "https://ai.esmorang.dev",
      hubUrl: env?.HUB_API_URL || "https://hub.esmorang.dev",
    });
    return withSecurityHeaders(
      new Response(method === "HEAD" ? null : html, {
        status: 200,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      }),
      { isHtml: true }
    );
  }

  if (url.pathname === "/app.css" && method === "GET") {
    return withSecurityHeaders(
      new Response(DASHBOARD_CSS, {
        status: 200,
        headers: { "Content-Type": "text/css; charset=utf-8" },
      })
    );
  }

  if (url.pathname === "/app.js" && method === "GET") {
    return withSecurityHeaders(
      new Response(DASHBOARD_JS, {
        status: 200,
        headers: { "Content-Type": "application/javascript; charset=utf-8" },
      })
    );
  }

  if (url.pathname === "/favicon.svg" && method === "GET") {
    return withSecurityHeaders(
      new Response(FAVICON_SVG, {
        status: 200,
        headers: { "Content-Type": "image/svg+xml; charset=utf-8" },
      })
    );
  }

  // Aggregated overview API
  if (url.pathname === "/api/overview" && method === "GET") {
    const days = clampDays(url.searchParams.get("days"));
    const [analytics, kb, hub, redeem, linlin] = await Promise.all([
      fetchCloudflareAnalytics(env, { days, nowMs, fetchImpl }),
      fetchKbRanking(env, { fetchImpl }),
      fetchHubOverview(env, { fetchImpl }),
      fetchRedeemHealth(env, { fetchImpl }),
      getLedgerFromDo(env),
    ]);

    return jsonResponse({
      ok: true,
      generatedAt: nowMs,
      auth: { method: auth.method, email: auth.email },
      analytics,
      kb,
      hub,
      redeem,
      linlin,
    });
  }

  // LinLin Ledger CRUD APIs (proxied to AdminLedgerDO)
  if (url.pathname === "/api/linlin/ledger" && method === "GET") {
    const data = await getLedgerFromDo(env);
    return jsonResponse({ ok: true, ...data });
  }

  if (url.pathname === "/api/linlin/ledger" && method === "POST") {
    const stub = env.ADMIN_DO.get(env.ADMIN_DO.idFromName("admin-ledger-v1"));
    const bodyText = await request.text();
    const res = await stub.fetch("https://do.internal/internal/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyText,
    });
    const data = await res.json();
    return jsonResponse(data, res.status);
  }

  if (url.pathname === "/api/linlin/ledger/import" && method === "POST") {
    const stub = env.ADMIN_DO.get(env.ADMIN_DO.idFromName("admin-ledger-v1"));
    const bodyText = await request.text();
    const res = await stub.fetch("https://do.internal/internal/ledger/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: bodyText,
    });
    const data = await res.json();
    return jsonResponse(data, res.status);
  }

  const ledgerDelMatch = url.pathname.match(/^\/api\/linlin\/ledger\/(\d+)$/);
  if (ledgerDelMatch && method === "DELETE") {
    const stub = env.ADMIN_DO.get(env.ADMIN_DO.idFromName("admin-ledger-v1"));
    const res = await stub.fetch(`https://do.internal/internal/ledger/${ledgerDelMatch[1]}`, {
      method: "DELETE",
    });
    const data = await res.json();
    return jsonResponse(data, res.status);
  }

  return jsonResponse({ ok: false, error: "not_found" }, 404);
}

export default {
  async fetch(request, env) {
    return handleAdminFetch(request, env);
  },
};

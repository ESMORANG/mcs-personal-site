import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

import { handleAdminFetch } from "../worker/admin/src/index.mjs";
import { clearJwksCache } from "../worker/admin/src/auth.mjs";
import { parseBulkLedgerText, validateLedgerEntry } from "../worker/admin/src/ledger-do.mjs";
import { fetchHubOverview } from "../worker/admin/src/sources.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

function toBase64Url(input) {
  const bytes = input instanceof Uint8Array ? input : new TextEncoder().encode(String(input));
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function createRsaTestSigner(kid = "test-key-1") {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );
  const pubJwk = await crypto.subtle.exportKey("jwk", pair.publicKey);
  pubJwk.kid = kid;
  pubJwk.alg = "RS256";
  pubJwk.use = "sig";

  async function sign(payload) {
    const header = { alg: "RS256", kid, typ: "JWT" };
    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    const sig = await crypto.subtle.sign(
      "RSASSA-PKCS1-v1_5",
      pair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(sig))}`;
  }

  return { jwks: { keys: [pubJwk] }, sign };
}

function createMockLedgerDo() {
  let seq = 1;
  const rows = [];

  const buildSnap = () => {
    const month = "2026-12";
    const sum = (list) => ({
      orders: list.reduce((a, r) => a + r.ordersCount, 0),
      gross: Math.round(list.reduce((a, r) => a + r.grossAmount, 0) * 100) / 100,
      net: Math.round(list.reduce((a, r) => a + r.netProfit, 0) * 100) / 100,
      records: list.length,
    });
    const sorted = [...rows].sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.id - a.id);
    return {
      ok: true,
      month,
      summary: {
        thisMonth: sum(sorted.filter((r) => r.entryDate.startsWith(`${month}-`))),
        last30d: sum(sorted),
        allTime: sum(sorted),
      },
      entries: sorted,
    };
  };

  const stub = {
    async fetch(urlOrReq, init) {
      const req = urlOrReq instanceof Request ? urlOrReq : new Request(urlOrReq, init);
      const url = new URL(req.url);
      if (req.method === "GET" && url.pathname === "/internal/ledger") {
        return new Response(JSON.stringify(buildSnap()), { status: 200 });
      }
      if (req.method === "POST" && url.pathname === "/internal/ledger") {
        const body = await req.json();
        const checked = validateLedgerEntry(body);
        if (!checked.ok) {
          return new Response(JSON.stringify({ ok: false, error: checked.error }), { status: 400 });
        }
        rows.push({ id: seq++, ...checked.value, createdMs: 1_797_875_000_000 });
        return new Response(JSON.stringify({ ...buildSnap(), inserted: 1 }), { status: 201 });
      }
      if (req.method === "POST" && url.pathname === "/internal/ledger/import") {
        const body = await req.json();
        const parsed = parseBulkLedgerText(body?.text);
        if (!parsed.ok) {
          return new Response(JSON.stringify({ ok: false, error: parsed.error }), { status: 400 });
        }
        for (const item of parsed.entries) {
          rows.push({ id: seq++, ...item, createdMs: 1_797_875_000_000 });
        }
        return new Response(JSON.stringify({ ...buildSnap(), inserted: parsed.entries.length }), { status: 201 });
      }
      const del = url.pathname.match(/^\/internal\/ledger\/(\d+)$/);
      if (req.method === "DELETE" && del) {
        const id = Number(del[1]);
        const idx = rows.findIndex((r) => r.id === id);
        if (idx !== -1) rows.splice(idx, 1);
        return new Response(JSON.stringify({ ...buildSnap(), deletedId: id }), { status: 200 });
      }
      return new Response(JSON.stringify({ ok: false, error: "not_found" }), { status: 404 });
    },
  };

  return {
    ADMIN_DO: {
      idFromName: () => "admin-ledger-v1",
      get: () => stub,
    },
  };
}

test("1. Admin Worker deployment invariants: workers_dev disabled, custom domain bound, no secrets in wrangler.toml", () => {
  const toml = fs.readFileSync(path.join(REPO_ROOT, "worker", "admin", "wrangler.toml"), "utf8");
  assert.match(toml, /^\s*workers_dev\s*=\s*false\s*$/m, "workers_dev must be false");
  assert.match(toml, /^\s*preview_urls\s*=\s*false\s*$/m, "preview_urls must be false");
  assert.ok(toml.includes('pattern = "admin.esmorang.dev"'), "custom domain must be admin.esmorang.dev");
  assert.ok(toml.includes('class_name = "AdminLedgerDO"'), "AdminLedgerDO must be bound");
  assert.equal(/TOKEN|SECRET|AUD|ACCOUNT_ID/.test(toml), false, "no secrets should be placed in wrangler.toml");
});

test("2. Fail-closed auth blocks all unauthenticated HTML, asset, API, and query-token requests", async () => {
  const { ADMIN_DO } = createMockLedgerDo();
  const env = {
    ADMIN_DO,
    ADMIN_VERIFY_TOKEN: "demo-verify-token",
    CF_ACCESS_TEAM_DOMAIN: "esmorang.cloudflareaccess.com",
    CF_ACCESS_AUD: "demo-aud",
  };

  // Public minimal health & robots work without leaking secrets
  const healthRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/api/health"), env);
  assert.equal(healthRes.status, 200);
  const healthJson = await healthRes.json();
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.accessConfigured, true);

  const robotsRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/robots.txt"), env);
  assert.equal(robotsRes.status, 200);
  assert.match(await robotsRes.text(), /Disallow:\s*\//);

  // External access to /internal/* is always 404
  const internalRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/internal/ledger"), env);
  assert.equal(internalRes.status, 404);

  // Unauthenticated routes must return 401 with strict security headers
  const blockedUrls = [
    "https://admin.esmorang.dev/",
    "https://admin.esmorang.dev/app.js",
    "https://admin.esmorang.dev/app.css",
    "https://admin.esmorang.dev/api/overview",
    "https://admin.esmorang.dev/api/linlin/ledger",
    // Query-string token must NEVER be accepted
    "https://admin.esmorang.dev/api/overview?token=demo-verify-token",
  ];
  for (const u of blockedUrls) {
    const res = await handleAdminFetch(new Request(u), env);
    assert.equal(res.status, 401, `unauthenticated ${u} must return 401`);
    assert.equal(res.headers.get("Cache-Control"), "no-store");
    assert.equal(res.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.equal(res.headers.get("X-Frame-Options"), "DENY");
  }

  // Unauthenticated POST mutation must be blocked
  const postBlocked = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 99, netProfit: 30 }),
    }),
    env
  );
  assert.equal(postBlocked.status, 401);
});

test("3. Cloudflare Zero Trust Access RS256 JWT verification enforces signature, aud, exp, and email allowlist", async () => {
  clearJwksCache();
  const signer = await createRsaTestSigner("cf-key-1");
  const { ADMIN_DO } = createMockLedgerDo();
  const nowSec = 1_797_875_000;
  const nowMs = nowSec * 1000;

  const env = {
    ADMIN_DO,
    CF_ACCESS_TEAM_DOMAIN: "esmorang.cloudflareaccess.com",
    CF_ACCESS_AUD: "aud-admin-prod-001",
    CF_ACCESS_ALLOWED_EMAILS: "michael061223@gmail.com",
  };

  const mockFetch = async (url) => {
    if (String(url).includes("/cdn-cgi/access/certs")) {
      return new Response(JSON.stringify(signer.jwks), { status: 200 });
    }
    return new Response("not mocked", { status: 404 });
  };

  // Valid JWT via CF-Access-JWT-Assertion header
  const validJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["aud-admin-prod-001"],
    exp: nowSec + 3600,
    nbf: nowSec - 10,
    email: "michael061223@gmail.com",
    sub: "user-1",
  });
  const okRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", {
      headers: { "CF-Access-JWT-Assertion": validJwt },
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(okRes.status, 200);
  const html = await okRes.text();
  assert.ok(html.includes("Zero Trust · michael061223@gmail.com"));
  assert.ok(okRes.headers.get("Content-Security-Policy")?.includes("frame-ancestors 'none'"));

  // Valid JWT via CF_Authorization cookie also passes
  const cookieOkRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/app.css", {
      headers: { Cookie: `CF_Authorization=${encodeURIComponent(validJwt)}` },
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(cookieOkRes.status, 200);

  // Expired JWT -> 401
  const expiredJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["aud-admin-prod-001"],
    exp: nowSec - 5,
    email: "michael061223@gmail.com",
  });
  const expRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", { headers: { "CF-Access-JWT-Assertion": expiredJwt } }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(expRes.status, 401);

  // Wrong AUD -> 401
  const wrongAudJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["other-app-aud"],
    exp: nowSec + 3600,
    email: "michael061223@gmail.com",
  });
  const audRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", { headers: { "CF-Access-JWT-Assertion": wrongAudJwt } }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(audRes.status, 401);

  // Disallowed email -> 401
  const otherUserJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["aud-admin-prod-001"],
    exp: nowSec + 3600,
    email: "stranger@example.com",
  });
  const emailRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", { headers: { "CF-Access-JWT-Assertion": otherUserJwt } }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(emailRes.status, 401);

  // Tampered signature -> 401
  const tamperedJwt = validJwt.slice(0, -4) + "AAAA";
  const sigRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", { headers: { "CF-Access-JWT-Assertion": tamperedJwt } }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(sigRes.status, 401);
});

test("4. /api/overview aggregates CF Analytics, KB ranking, Hub nodes/pool/tasks, Redeem health, and LinLin ledger", async () => {
  const { ADMIN_DO } = createMockLedgerDo();
  const BEARER = "verify-token-abcdef123456";
  const nowMs = Date.parse("2026-12-21T10:00:00Z");

  const env = {
    ADMIN_DO,
    ADMIN_VERIFY_TOKEN: BEARER,
    CF_ACCOUNT_ID: "acc_test_123",
    CF_ANALYTICS_SITE_TAG: "site_test_456",
    CF_ANALYTICS_TOKEN: "cf_ro_tok_test",
    HUB_READONLY_TOKEN: "hub_ro_tok_test",
    KB_API_URL: "https://kb-api.esmorang.dev",
    KB_MANIFEST_URL: "https://esmorang.dev/kb/manifest.json",
    HUB_API_URL: "https://hub.esmorang.dev",
    REDEEM_API_URL: "https://redeem.esmorang.dev",
  };

  let hubAuthHeaderSeen = "";
  const mockFetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("api.cloudflare.com/client/v4/graphql")) {
      return new Response(
        JSON.stringify({
          data: {
            viewer: {
              accounts: [
                {
                  daily: [
                    { count: 30, sum: { visits: 18 }, dimensions: { date: "2026-12-20" } },
                    { count: 50, sum: { visits: 32 }, dimensions: { date: "2026-12-21" } },
                  ],
                  topPages: [
                    { count: 40, sum: { visits: 25 }, dimensions: { requestHost: "esmorang.dev", requestPath: "/kb/" } },
                    { count: 20, sum: { visits: 15 }, dimensions: { requestHost: "esmorang.dev", requestPath: "/" } },
                  ],
                  hosts: [{ count: 80, sum: { visits: 50 }, dimensions: { requestHost: "esmorang.dev" } }],
                },
              ],
            },
          },
          errors: null,
        }),
        { status: 200 }
      );
    }
    if (u === "https://kb-api.esmorang.dev/api/views") {
      return new Response(
        JSON.stringify({ ok: true, views: { "ai-knowledge-base": 42, "campus-autologin": 15 } }),
        { status: 200 }
      );
    }
    if (u === "https://esmorang.dev/kb/manifest.json") {
      return new Response(
        JSON.stringify({
          posts: [
            { slug: "ai-knowledge-base", title: "搭一个能长大的AI知识库", category: "AI 工作流", date: "2026-12-21", url: "/kb/ai-knowledge-base" },
            { slug: "campus-autologin", title: "校园网自动登录脚本", category: "开源工具", date: "2026-12-19", url: "/kb/campus-autologin" },
          ],
        }),
        { status: 200 }
      );
    }
    if (u === "https://hub.esmorang.dev/api/state") {
      hubAuthHeaderSeen = opts?.headers?.Authorization || "";
      return new Response(
        JSON.stringify({
          nodes: [
            {
              node_id: "mac",
              name: "MacBook",
              os: "macos",
              online: true,
              active_task_ids: ["t1"],
              max_concurrency: 4,
              quota: {
                account_alias: "账号 C",
                plan_tier: "Pro",
                min_remaining_pct: 86.7,
                gemini_5h_pct: 86.7,
                gemini_weekly_pct: 94.7,
                account_pool: [
                  { id: "acc_a", alias: "账号 A", plan_tier: "Pro", active: false, gemini_5h_pct: 84.5, gemini_weekly_pct: 90.1, min_remaining_pct: 84.5 },
                  { id: "acc_c", alias: "账号 C", plan_tier: "Pro", active: true, gemini_5h_pct: 86.7, gemini_weekly_pct: 94.7, min_remaining_pct: 86.7 },
                ],
              },
            },
          ],
          tasks: [
            { task_id: "t1", title: "测试任务", status: "RUNNING", assigned_node: "mac", updated_ms: nowMs - 5000 },
          ],
        }),
        { status: 200 }
      );
    }
    if (u.startsWith("https://redeem.esmorang.dev/api/orders")) {
      return new Response(JSON.stringify({ passRate: 88.5, blocks: ["success", "success", "failed"] }), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };

  // Add a LinLin ledger entry first
  const postRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: { Authorization: `Bearer ${BEARER}`, "Content-Type": "application/json" },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 3, grossAmount: 297, netProfit: 88.5, note: "测试单" }),
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(postRes.status, 201);

  // Fetch overview
  const res = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/overview?days=7", {
      headers: { Authorization: `Bearer ${BEARER}` },
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(hubAuthHeaderSeen, "Bearer hub_ro_tok_test");
  assert.equal(data.analytics.status, "ok");
  assert.equal(data.analytics.totals.views, 80);
  assert.equal(data.analytics.daily.length, 7, "daily series should be zero-filled to 7 days");
  assert.equal(data.kb.totalViews, 57);
  assert.equal(data.kb.ranking[0].title, "搭一个能长大的AI知识库");
  assert.equal(data.hub.onlineNodesCount, 1);
  assert.equal(data.hub.accountPool.length, 2);
  assert.equal(data.redeem.passRate, 88.5);
  assert.equal(data.linlin.summary.thisMonth.orders, 3);
  assert.equal(data.linlin.summary.thisMonth.net, 88.5);

  // Bulk CSV import + delete
  const impRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger/import", {
      method: "POST",
      headers: { Authorization: `Bearer ${BEARER}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: "日期,订单数,销售额,净收益,备注\n2026-12-19,2,198,60,周六\n2026-12-20\t1\t99\t30\t周日" }),
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(impRes.status, 201);
  const impJson = await impRes.json();
  assert.equal(impJson.inserted, 2);
  assert.equal(impJson.summary.allTime.orders, 6);

  const delRes = await handleAdminFetch(
    new Request(`https://admin.esmorang.dev/api/linlin/ledger/${impJson.entries[0].id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${BEARER}` },
    }),
    env,
    { fetchImpl: mockFetch, nowMs }
  );
  assert.equal(delRes.status, 200);
  const delJson = await delRes.json();
  assert.equal(delJson.entries.length, 2);
});

test("5. Graceful degradation when CF Analytics token is unconfigured and Hub returns 502", async () => {
  const { ADMIN_DO } = createMockLedgerDo();
  const BEARER = "verify-token-graceful-112233";
  const env = {
    ADMIN_DO,
    ADMIN_VERIFY_TOKEN: BEARER,
    HUB_READONLY_TOKEN: "hub_ro",
  };
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes("kb-api")) return new Response(JSON.stringify({ ok: true, views: { test: 5 } }), { status: 200 });
    if (u.includes("manifest.json")) return new Response(JSON.stringify({ posts: [] }), { status: 200 });
    if (u.includes("hub.esmorang.dev")) return new Response("bad gateway", { status: 502 });
    return new Response("err", { status: 500 });
  };

  const res = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/overview", {
      headers: { Authorization: `Bearer ${BEARER}` },
    }),
    env,
    { fetchImpl: mockFetch }
  );
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.analytics.status, "unconfigured");
  assert.equal(data.hub.status, "error");
  assert.equal(data.kb.status, "ok");
  assert.equal(data.kb.totalViews, 5);
});

test("6. Admin UI neutral wording & mobile responsive layout regressions", async () => {
  const { ADMIN_DO } = createMockLedgerDo();
  const BEARER = "demo-ui-check-token";
  const env = { ADMIN_DO, ADMIN_VERIFY_TOKEN: BEARER };
  const headers = { Authorization: `Bearer ${BEARER}` };

  const htmlRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/", { headers }), env);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  const visibleText = html.replace(/<[^>]+>/g, " ");
  assert.equal(/linlin/i.test(visibleText), false, "Visible UI text must not expose LinLin branding");
  assert.ok(html.includes("订单与收益账本"));
  assert.ok(html.includes("打开商户后台"));
  assert.ok(html.includes("本月净收益"));

  const cssRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/app.css", { headers }), env);
  assert.equal(cssRes.status, 200);
  const css = await cssRes.text();
  assert.ok(css.includes("grid-template-columns: repeat(24, minmax(0, 1fr))"), "redeem pulse strip must fit inside card via 24-col grid");
  assert.ok(css.includes(".brand-row .btn-logout-mobile { display: none; }"), "desktop must hide mobile logout button");
  assert.ok(css.includes("font-size: 16px;"), "mobile inputs must use 16px to prevent iOS focus zoom");
  assert.ok(css.includes(".panel-title-group { display: contents; }"), "mobile panel-head must give panel-desc full width to avoid single-char wraps");
  assert.ok(css.includes("white-space: normal;\n    overflow: visible;"), "mobile ledger summary sub-labels must wrap cleanly without ellipsis clipping");
  assert.ok(css.includes(".rank-list:empty"), "empty async lists should reserve minimal height to reduce loading layout shift");
  assert.ok(css.includes(".task-RUNNING, .task-running"), "task badges should style both uppercase and lowercase statuses");

  const jsRes = await handleAdminFetch(new Request("https://admin.esmorang.dev/app.js", { headers }), env);
  assert.equal(jsRes.status, 200);
  const js = await jsRes.text();
  assert.ok(js.includes('setAttribute("font-size", "11.5")'), "SVG chart axis labels should use readable 11.5px font size");

  // Regression: strict CSP `style-src 'self'` blocks setAttribute("style", ...), which previously made all bars 100% full
  assert.ok(css.includes(".bar-fill {\n  width: 0;"), ".bar-fill must default to width: 0 instead of auto (100%)");
  assert.ok(css.includes(".legend-dot-cobalt") && css.includes(".legend-dot-gilt"), "chart legend dots must use CSS classes, not inline style");
  assert.ok(js.includes('k === "style" && v && typeof v === "object"'), "el() must assign style via CSSOM instead of setAttribute('style', ...)");
  assert.ok(js.includes("node.style[prop] = String(val)"), "el() must apply object styles through CSSOM node.style");
  assert.equal(/style:\s*`width:/.test(js), false, "progress bars must not pass inline style strings that risk CSP style-src blocking");
  assert.equal(js.includes('style: "background:'), false, "legend dots must not use inline background style strings");
});

test("7. Admin security audit regressions: CSRF, Content-Type, body limit, malformed cookie, nbf/date validation, 401 CSP hash & UI race guard", async () => {
  clearJwksCache();
  const { ADMIN_DO } = createMockLedgerDo();
  const signer = await createRsaTestSigner("audit-key-1");
  const nowSec = 1_780_000_000;
  const nowMs = nowSec * 1000;
  const env = {
    ADMIN_DO,
    ADMIN_VERIFY_TOKEN: "audit-bearer-token-99",
    CF_ACCESS_TEAM_DOMAIN: "esmorang",
    CF_ACCESS_AUD: "aud-audit-1",
    CF_ACCESS_ALLOWED_EMAILS: "owner@example.com",
  };
  const jwksFetch = async (url) => {
    if (String(url).includes("/cdn-cgi/access/certs")) {
      return new Response(JSON.stringify(signer.jwks), { status: 200 });
    }
    return new Response("not found", { status: 404 });
  };
  const validJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["aud-audit-1"],
    email: "owner@example.com",
    sub: "u-audit",
    exp: nowSec + 600,
    nbf: nowSec - 10,
  });

  // 1. Malformed percent-encoded cookie must return clean 401 (never crash with 500 URIError)
  const badCookieRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/", {
      headers: { Cookie: "CF_Authorization=%E0%A4%A" },
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(badCookieRes.status, 401);
  // 401 HTML page CSP must include a sha256 style hash (never unsafe-inline) so inline 401 styles render cleanly
  const unauthCsp = badCookieRes.headers.get("Content-Security-Policy") || "";
  assert.match(unauthCsp, /style-src 'self' 'sha256-[A-Za-z0-9+/=]+'/, "401 page CSP should allow exact style hash");
  assert.equal(unauthCsp.includes("unsafe-inline"), false);

  // 2. Non-numeric nbf claim must be rejected
  const badNbfJwt = await signer.sign({
    iss: "https://esmorang.cloudflareaccess.com",
    aud: ["aud-audit-1"],
    email: "owner@example.com",
    exp: nowSec + 600,
    nbf: "not-a-number",
  });
  const badNbfRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      headers: { "CF-Access-JWT-Assertion": badNbfJwt },
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(badNbfRes.status, 401);

  // 3. Browser cookie session CSRF protection on POST / DELETE ledger routes
  const csrfNoOrigin = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: { Cookie: `CF_Authorization=${validJwt}`, "Content-Type": "application/json" },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 100, netProfit: 20 }),
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(csrfNoOrigin.status, 403, "cookie-authenticated POST without same-origin proof must be blocked");

  const csrfCrossOrigin = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: {
        Cookie: `CF_Authorization=${validJwt}`,
        Origin: "https://evil.example",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 100, netProfit: 20 }),
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(csrfCrossOrigin.status, 403);

  const csrfSameSiteSubdomain = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger/1", {
      method: "DELETE",
      headers: {
        Cookie: `CF_Authorization=${validJwt}`,
        "Sec-Fetch-Site": "same-site",
      },
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(csrfSameSiteSubdomain.status, 403, "same-site sibling subdomain must not mutate admin ledger");

  // text/plain form-post CSRF attempt must get 415 even with same-origin header
  const textPlainRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: {
        Cookie: `CF_Authorization=${validJwt}`,
        Origin: "https://admin.esmorang.dev",
        "Content-Type": "text/plain",
      },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 100, netProfit: 20 }),
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(textPlainRes.status, 415);

  // Oversized POST body rejected with 413
  const bigBodyRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.ADMIN_VERIFY_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 100, netProfit: 20, note: "a".repeat(5000) }),
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(bigBodyRes.status, 413);

  // Valid same-origin browser POST succeeds
  const validSameOrigin = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/api/linlin/ledger", {
      method: "POST",
      headers: {
        Cookie: `CF_Authorization=${validJwt}`,
        Origin: "https://admin.esmorang.dev",
        "Sec-Fetch-Site": "same-origin",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ entryDate: "2026-12-21", ordersCount: 1, grossAmount: 100, netProfit: 25 }),
    }),
    env,
    { fetchImpl: jwksFetch, nowMs }
  );
  assert.equal(validSameOrigin.status, 201);

  // 4. Impossible calendar dates must be rejected by ledger validator
  assert.equal(validateLedgerEntry({ entryDate: "2026-02-31", ordersCount: 1, grossAmount: 10, netProfit: 5 }).ok, false);
  assert.equal(validateLedgerEntry({ entryDate: "2026-13-01", ordersCount: 1, grossAmount: 10, netProfit: 5 }).ok, false);
  assert.equal(validateLedgerEntry({ entryDate: "2026-02-28", ordersCount: 1, grossAmount: 10, netProfit: 5 }).ok, true);

  // 5. Frontend JS has AbortController/loadSeq race guard and URL validation
  const jsRes = await handleAdminFetch(
    new Request("https://admin.esmorang.dev/app.js", { headers: { Authorization: `Bearer ${env.ADMIN_VERIFY_TOKEN}` } }),
    env,
    { nowMs }
  );
  const jsText = await jsRes.text();
  assert.ok(jsText.includes("AbortController"), "loadOverview should abort stale range requests");
  assert.ok(jsText.includes("isSafeHttpsUrl"), "admin UI should validate dynamic https URLs before setting href");
});

test("8. Hub frozen account semantics: global propagation, no cached quota leak, and frozen card UI rendering", async () => {
  const nowMs = Date.parse("2026-12-26T09:00:00Z");
  const frozenAtMs = nowMs - 3600_000;
  const mockHubFetch = async () =>
    new Response(
      JSON.stringify({
        frozen_accounts: [
          {
            account_id: "acc_a",
            frozen: 1,
            reason: "Google Pro 订阅失效",
            frozen_at_ms: frozenAtMs,
          },
          {
            account_id: "acc_b",
            frozen: 0,
            reason: "已解冻",
          },
        ],
        nodes: [
          {
            node_id: "mac",
            name: "MacBook",
            os: "macos",
            online: true,
            active_task_ids: [],
            max_concurrency: 4,
            quota: {
              active_account_id: "acc_c",
              account_alias: "账号 C",
              plan_tier: "Pro",
              gemini_5h_pct: 100,
              gemini_weekly_pct: 59.9,
              account_pool: [
                {
                  id: "acc_a",
                  alias: "账号 A",
                  masked_hint: "mi***@gmail.com",
                  plan_tier: "Pro",
                  active: false,
                  frozen: false,
                  health_status: "healthy",
                  gemini_5h_pct: null,
                  gemini_weekly_pct: 100,
                  claude_5h_pct: 80,
                  claude_weekly_pct: 90,
                  min_remaining_pct: 100,
                  stale: false,
                  last_checked_ms: nowMs - 10_000,
                },
                {
                  id: "acc_b",
                  alias: "账号 B",
                  masked_hint: "sj***@gmail.com",
                  plan_tier: "Pro",
                  active: false,
                  health_status: "healthy",
                  gemini_5h_pct: 92.3,
                  gemini_weekly_pct: 73.4,
                  min_remaining_pct: 73.4,
                  stale: false,
                  last_checked_ms: nowMs - 60_000,
                },
                {
                  id: "acc_c",
                  alias: "账号 C",
                  masked_hint: "es***@gmail.com",
                  plan_tier: "Pro",
                  active: true,
                  health_status: "healthy",
                  gemini_5h_pct: 100,
                  gemini_weekly_pct: 59.9,
                  min_remaining_pct: 59.9,
                  stale: false,
                  last_checked_ms: nowMs - 20_000,
                },
              ],
            },
          },
          {
            node_id: "win",
            name: "Windows",
            os: "windows",
            online: true,
            active_task_ids: [],
            max_concurrency: 6,
            quota: {
              active_account_id: "acc_a",
              account_alias: "账号 A",
              plan_tier: "Pro",
              gemini_5h_pct: 88,
              gemini_weekly_pct: 100,
              min_remaining_pct: 88,
              account_pool: [
                {
                  id: "acc_a",
                  alias: "账号 A",
                  masked_hint: "mi***@gmail.com",
                  plan_tier: "Pro",
                  active: true,
                  frozen: false,
                  health_status: "healthy",
                  gemini_5h_pct: 88,
                  gemini_weekly_pct: 100,
                  min_remaining_pct: 88,
                  stale: false,
                  last_checked_ms: nowMs - 1_000,
                },
                {
                  id: "acc_b",
                  alias: "账号 B",
                  masked_hint: "sj***@gmail.com",
                  plan_tier: "Pro",
                  active: false,
                  health_status: "collect_failed",
                  gemini_5h_pct: 12.0,
                  gemini_weekly_pct: 15.0,
                  stale: true,
                  last_checked_ms: nowMs - 5_000,
                },
              ],
            },
          },
        ],
        tasks: [],
      }),
      { status: 200 }
    );

  const hub = await fetchHubOverview(
    { HUB_API_URL: "https://hub.esmorang.dev", HUB_READONLY_TOKEN: "ro_test_tok" },
    { fetchImpl: mockHubFetch }
  );
  assert.equal(hub.status, "ok");

  // Node mounted on globally frozen account must report frozen and drop cached quota
  const macNode = hub.nodes.find((n) => n.nodeId === "mac");
  const winNode = hub.nodes.find((n) => n.nodeId === "win");
  assert.equal(macNode.frozen, false);
  assert.equal(winNode.frozen, true);
  assert.equal(winNode.healthStatus, "frozen");
  assert.equal(winNode.quotaTier, "frozen");
  assert.equal(winNode.gemini5hPct, null);
  assert.equal(winNode.geminiWeeklyPct, null);
  assert.equal(winNode.minRemainingPct, null);

  // Account A must be globally frozen with all cached quotas cleared and active forced false
  const accA = hub.accountPool.find((a) => a.id === "acc_a");
  assert.equal(accA.frozen, true);
  assert.equal(accA.active, false);
  assert.equal(accA.healthStatus, "frozen");
  assert.equal(accA.quotaTier, "frozen");
  assert.equal(accA.frozenReason, "Google Pro 订阅失效");
  assert.equal(accA.frozenAtMs, frozenAtMs);
  assert.equal(accA.gemini5hPct, null);
  assert.equal(accA.geminiWeeklyPct, null);
  assert.equal(accA.minRemainingPct, null);
  assert.equal(accA.claude5hPct, null);
  assert.equal(accA.claudeWeeklyPct, null);

  // Fresh B must not be overwritten by stale B with newer last_checked_ms, and frozen: 0 must not freeze B
  const accB = hub.accountPool.find((a) => a.id === "acc_b");
  assert.equal(accB.frozen, false);
  assert.equal(accB.gemini5hPct, 92.3);
  assert.equal(accB.geminiWeeklyPct, 73.4);

  // Account C remains normal and active
  const accC = hub.accountPool.find((a) => a.id === "acc_c");
  assert.equal(accC.frozen, false);
  assert.equal(accC.active, true);
  assert.equal(accC.gemini5hPct, 100);
  assert.equal(accC.geminiWeeklyPct, 59.9);

  // Render real DASHBOARD_JS renderHub() against a lightweight DOM shim
  const { ADMIN_DO } = createMockLedgerDo();
  const BEARER = "frozen-ui-test-token";
  const env = { ADMIN_DO, ADMIN_VERIFY_TOKEN: BEARER };
  const headers = { Authorization: `Bearer ${BEARER}` };
  const css = await (await handleAdminFetch(new Request("https://admin.esmorang.dev/app.css", { headers }), env)).text();
  assert.ok(css.includes(".pool-card.is-frozen"));
  assert.ok(css.includes(".pool-badge-frozen"));
  assert.ok(css.includes(".bar-track.is-frozen"));
  assert.ok(css.includes(".bar-fill-frozen"));

  const js = await (await handleAdminFetch(new Request("https://admin.esmorang.dev/app.js", { headers }), env)).text();
  function makeNode(tag) {
    const attrs = {};
    const children = [];
    return {
      tagName: tag,
      className: "",
      textContent: "",
      hidden: false,
      disabled: false,
      value: "",
      dataset: {},
      style: {
        setProperty(k, v) {
          this[k] = String(v);
        },
      },
      attrs,
      children,
      setAttribute(k, v) {
        attrs[k] = String(v);
      },
      appendChild(c) {
        children.push(c);
        return c;
      },
      append(...cs) {
        children.push(...cs);
      },
      replaceChildren(...cs) {
        children.length = 0;
        children.push(...cs);
      },
      addEventListener() {},
      classList: { toggle() {} },
    };
  }
  function nodeText(n) {
    if (!n) return "";
    if (typeof n === "string") return n;
    return [n.textContent || "", ...(n.children || []).map(nodeText)].join(" ");
  }
  const elements = new Map();
  const getEl = (sel) => {
    if (!elements.has(sel)) elements.set(sel, makeNode("div"));
    return elements.get(sel);
  };
  const sandbox = {
    URL,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    AbortController,
    fetch: async () => ({ ok: true, status: 200, json: async () => ({ analytics: { status: "unconfigured", days: 7 }, kb: { status: "error" }, hub, linlin: null, redeem: null }) }),
    document: {
      querySelector: getEl,
      querySelectorAll: () => [],
      createElement: makeNode,
      createTextNode: (t) => String(t),
      createElementNS: (_ns, tag) => makeNode(tag),
    },
    location: { reload() {} },
  };
  vm.runInNewContext(`${js}\n;globalThis.__renderHub = renderHub;`, sandbox);
  sandbox.__renderHub(hub);

  assert.equal(getEl("#hub-pool-summary").textContent, "2/3 可用 · 1 冻结");
  assert.equal(getEl("#kpi-hub-sub").textContent, "账号 C · 5h 100% / 周 60%");

  const nodePills = getEl("#hub-nodes").children;
  assert.equal(nodePills[0].className, "node-pill");
  assert.equal(nodePills[1].className, "node-pill is-frozen");
  assert.ok(nodeText(nodePills[1]).includes("已冻结"));

  const cards = getEl("#hub-pool").children;
  assert.equal(cards.length, 3);
  const cardA = cards[0];
  const cardAText = nodeText(cardA);
  assert.equal(cardA.className, "pool-card is-frozen");
  assert.ok(cardAText.includes("账号 A"));
  assert.ok(cardAText.includes("已冻结"));
  assert.ok(cardAText.includes("冻结"));
  assert.ok(cardAText.includes("禁用"));
  assert.ok(cardAText.includes("Google Pro 订阅失效"));
  assert.equal(cardAText.includes("(Pro)"), false, "frozen card must not show (Pro) label");
  assert.equal(cardAText.includes("100%"), false, "frozen card must not display cached 100% quota");
  assert.ok(cardA.attrs.title.includes("mi***@gmail.com"));
  const frozenTracks = cardA.children.filter((c) => c.className === "bar-track is-frozen");
  assert.equal(frozenTracks.length, 2, "frozen card must render 2 grayed-out tracks");
  assert.ok(frozenTracks.every((t) => t.children[0].className === "bar-fill bar-fill-frozen" && !t.children[0].style.width));

  const cardB = cards[1];
  const cardBText = nodeText(cardB);
  assert.equal(cardB.className, "pool-card");
  assert.ok(cardBText.includes("账号 B (Pro)"));
  assert.ok(cardBText.includes("sj***@gmail.com"));
  assert.ok(cardBText.includes("92.3%"));
  assert.ok(cardBText.includes("73.4%"));

  const cardC = cards[2];
  const cardCText = nodeText(cardC);
  assert.equal(cardC.className, "pool-card is-active");
  assert.ok(cardCText.includes("账号 C (Pro)"));
  assert.ok(cardCText.includes("使用中"));
  assert.ok(cardCText.includes("100%"));
  assert.ok(cardCText.includes("59.9%"));

  // All-frozen pool must not leak a frozen account into KPI subtitle
  sandbox.__renderHub({ ...hub, accountPool: [accA] });
  assert.equal(getEl("#kpi-hub-sub").textContent, "共享池 1 个账号已全部冻结");
  assert.equal(getEl("#hub-pool-summary").textContent, "0/1 可用 · 1 冻结");

  // Unknown planTier on non-frozen account must not fabricate (Pro)
  sandbox.__renderHub({
    ...hub,
    accountPool: [{ ...accB, planTier: "Unknown" }],
  });
  assert.equal(nodeText(getEl("#hub-pool").children[0]).includes("(Pro)"), false);
});

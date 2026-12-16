import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, {
  handleFetch,
  resolveTargetUrl,
} from "../worker/ai-redirect/src/index.js";
import { resolveUpstreamBase } from "../worker/ai-redirect/src/proxy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("ai-redirect wrangler.toml binds ai.esmorang.dev custom domain to target URL and upstream API", () => {
  const wranglerToml = fs.readFileSync(
    path.join(rootDir, "worker/ai-redirect/wrangler.toml"),
    "utf8",
  );
  assert.match(wranglerToml, /pattern\s*=\s*"ai\.esmorang\.dev"/);
  assert.match(wranglerToml, /custom_domain\s*=\s*true/);
  assert.match(
    wranglerToml,
    /TARGET_URL\s*=\s*"https:\/\/linlinai\.com\/r\/E08B8B"/,
  );
  assert.match(
    wranglerToml,
    /UPSTREAM_API_BASE\s*=\s*"https:\/\/passai\.vip"/,
  );
});

test("ai-redirect returns 302 with no-store and noindex on root and unknown subpaths", async () => {
  for (const url of [
    "https://ai.esmorang.dev/",
    "https://ai.esmorang.dev/any/path",
  ]) {
    const res = await worker.fetch(new Request(url, { method: "GET" }), {
      TARGET_URL: "https://linlinai.com/r/E08B8B",
    });
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://linlinai.com/r/E08B8B");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  }
});

test("ai-redirect supports HEAD requests and forwards query parameters on root", async () => {
  const res = await worker.fetch(
    new Request("https://ai.esmorang.dev/?utm_source=wechat", {
      method: "HEAD",
    }),
    { TARGET_URL: "https://linlinai.com/r/E08B8B" },
  );
  assert.equal(res.status, 302);
  assert.equal(
    res.headers.get("location"),
    "https://linlinai.com/r/E08B8B?utm_source=wechat",
  );
  assert.equal(await res.text(), "");
});

test("ai-redirect serves disallow-all robots.txt", async () => {
  const res = await worker.fetch(
    new Request("https://ai.esmorang.dev/robots.txt", { method: "GET" }),
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /^text\/plain/);
  assert.equal(await res.text(), "User-agent: *\nDisallow: /\n");
});

test("ai-redirect rejects non-GET/HEAD methods on non-API routes with 405", async () => {
  const res = await worker.fetch(
    new Request("https://ai.esmorang.dev/", { method: "POST" }),
  );
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "GET, HEAD");
});

test("resolveTargetUrl and resolveUpstreamBase fall back safely on invalid or non-https URLs", () => {
  assert.equal(
    resolveTargetUrl("https://ai.esmorang.dev/", "http://insecure.example"),
    "https://linlinai.com/r/E08B8B",
  );
  assert.equal(
    resolveTargetUrl("https://ai.esmorang.dev/", "not a valid url"),
    "https://linlinai.com/r/E08B8B",
  );
  assert.equal(
    resolveTargetUrl(
      "https://ai.esmorang.dev/?ref=mcs",
      "https://linlinai.com/r/E08B8B",
    ),
    "https://linlinai.com/r/E08B8B?ref=mcs",
  );
  assert.equal(
    resolveUpstreamBase("http://insecure.example"),
    "https://passai.vip",
  );
  assert.equal(resolveUpstreamBase("bad url"), "https://passai.vip");
  assert.equal(
    resolveUpstreamBase("https://api.example.com/sub"),
    "https://api.example.com",
  );
});

test("ai-redirect serves self-branded /sub3 redemption page and redirects /redeem & /?tab=sub3", async () => {
  for (const pathUrl of [
    "https://ai.esmorang.dev/sub3",
    "https://ai.esmorang.dev/sub3/",
  ]) {
    const res = await worker.fetch(new Request(pathUrl, { method: "GET" }));
    assert.equal(res.status, 200);
    assert.match(res.headers.get("content-type") || "", /^text\/html/);
    assert.equal(res.headers.get("x-frame-options"), "DENY");
    assert.match(
      res.headers.get("content-security-policy") || "",
      /connect-src 'self'/,
    );
    const html = await res.text();
    assert.match(html, /ESMORANG AI 自助核销中心/);
    assert.match(html, /Gemini Advanced/);
    assert.match(html, /单个提交/);
    assert.match(html, /批量提交/);
    assert.match(html, /改用备用验证码/);
    assert.match(html, /预检卡密/);
    assert.match(html, /\/sub3-guide/);
    // Ensure clean self-branding without third-party leaks
    assert.doesNotMatch(html, /PassAI|passai\.vip|MuseAI|学生认证|\/admin/i);
  }

  // HEAD on /sub3 returns 200 with empty body
  const headRes = await worker.fetch(
    new Request("https://ai.esmorang.dev/sub3", { method: "HEAD" }),
  );
  assert.equal(headRes.status, 200);
  assert.equal(await headRes.text(), "");

  // /redeem and /?tab=sub3 redirect to /sub3
  for (const aliasUrl of [
    "https://ai.esmorang.dev/redeem",
    "https://ai.esmorang.dev/redeem/",
    "https://ai.esmorang.dev/?tab=sub3",
  ]) {
    const res = await worker.fetch(new Request(aliasUrl, { method: "GET" }));
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://ai.esmorang.dev/sub3");
  }
});

test("ai-redirect serves self-hosted /sub3-guide tutorial page without third-party branding", async () => {
  const res = await worker.fetch(
    new Request("https://ai.esmorang.dev/sub3-guide", { method: "GET" }),
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /4 步完成 Gemini Pro 3 个月激活/);
  assert.match(html, /关闭 Google 付款资料/);
  assert.match(html, /常见报错排查/);
  assert.match(html, /href="\/sub3"/);
  assert.doesNotMatch(html, /PassAI|passai\.vip/i);
});

test("API proxy /api/orders forwards checkCard and realtimeStats with forced channel=sub3", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, init });
    return new Response(
      JSON.stringify({ valid: false, message: "卡密不存在" }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  const resCheck = await handleFetch(
    new Request(
      "https://ai.esmorang.dev/api/orders?checkCard=DEMO-CARD-0001&channel=other",
    ),
    { UPSTREAM_API_BASE: "https://passai.vip" },
    mockFetch,
  );
  assert.equal(resCheck.status, 200);
  assert.equal(resCheck.headers.get("cache-control"), "no-store");
  assert.equal(
    calls[0].url,
    "https://passai.vip/api/orders?checkCard=DEMO-CARD-0001&channel=sub3",
  );
  assert.deepEqual(await resCheck.json(), {
    valid: false,
    message: "卡密不存在",
  });

  const resStats = await handleFetch(
    new Request("https://ai.esmorang.dev/api/orders?realtimeStats=1"),
    { UPSTREAM_API_BASE: "https://passai.vip" },
    mockFetch,
  );
  assert.equal(resStats.status, 200);
  assert.equal(
    calls[1].url,
    "https://passai.vip/api/orders?realtimeStats=1&channel=sub3",
  );

  // Missing required params rejected with 400 without hitting upstream
  const resBad = await handleFetch(
    new Request("https://ai.esmorang.dev/api/orders"),
    {},
    mockFetch,
  );
  assert.equal(resBad.status, 400);
  assert.equal(calls.length, 2);

  // POST rejected with 405
  const resMethod = await handleFetch(
    new Request("https://ai.esmorang.dev/api/orders", { method: "POST" }),
    {},
    mockFetch,
  );
  assert.equal(resMethod.status, 405);
});

test("API proxy /api/geminipro GET validates mode, q, and orderIds", async () => {
  const calls = [];
  const mockFetch = async (url) => {
    calls.push(url);
    return new Response(JSON.stringify({ enabled: true, orders: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const r1 = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro?mode=config"),
    {},
    mockFetch,
  );
  assert.equal(r1.status, 200);
  assert.equal(calls[0], "https://passai.vip/api/geminipro?mode=config");

  const r2 = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro?q=SUB3-123"),
    {},
    mockFetch,
  );
  assert.equal(r2.status, 200);
  assert.equal(calls[1], "https://passai.vip/api/geminipro?q=SUB3-123");

  const r3 = await handleFetch(
    new Request(
      "https://ai.esmorang.dev/api/geminipro?orderIds=sub3_1,bad!id,sub3_2",
    ),
    {},
    mockFetch,
  );
  assert.equal(r3.status, 200);
  assert.equal(
    calls[2],
    "https://passai.vip/api/geminipro?orderIds=sub3_1%2Csub3_2",
  );

  const rBadMode = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro?mode=admin"),
    {},
    mockFetch,
  );
  assert.equal(rBadMode.status, 400);

  const rEmpty = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro"),
    {},
    mockFetch,
  );
  assert.equal(rEmpty.status, 400);
  assert.equal(calls.length, 3);
});

test("API proxy /api/geminipro POST allowlists submit_sub3 and cancel_sub3 fields and handles upstream errors", async () => {
  const calls = [];
  const mockFetch = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return new Response(
      JSON.stringify({ success: true, order: { id: "sub3_mock_1" } }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  // Valid submit_sub3 strips untrusted extra keys
  const rSubmit = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_sub3",
        cardCode: "DEMO-CARD-0001",
        email: "demo@gmail.com",
        password: "demo-password-placeholder",
        twofa: "JBSWY3DPEHPK3PXP",
        recovery_email: "backup@gmail.com",
        extraField: "should-be-stripped",
      }),
    }),
    {},
    mockFetch,
  );
  assert.equal(rSubmit.status, 200);
  assert.deepEqual(calls[0].body, {
    action: "submit_sub3",
    cardCode: "DEMO-CARD-0001",
    email: "demo@gmail.com",
    password: "demo-password-placeholder",
    twofa: "JBSWY3DPEHPK3PXP",
    recovery_email: "backup@gmail.com",
  });

  // Valid cancel_sub3
  const rCancel = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "cancel_sub3",
        orderId: "sub3_mock_1",
        cardCode: "DEMO-CARD-0001",
      }),
    }),
    {},
    mockFetch,
  );
  assert.equal(rCancel.status, 200);
  assert.deepEqual(calls[1].body, {
    action: "cancel_sub3",
    orderId: "sub3_mock_1",
    cardCode: "DEMO-CARD-0001",
  });

  // Unknown action rejected
  const rBadAction = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_all" }),
    }),
    {},
    mockFetch,
  );
  assert.equal(rBadAction.status, 400);

  // Missing required fields rejected
  const rMissing = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit_sub3", cardCode: "ONLY-CARD" }),
    }),
    {},
    mockFetch,
  );
  assert.equal(rMissing.status, 400);

  // Upstream network failure returns 502 JSON cleanly
  const rDown = await handleFetch(
    new Request("https://ai.esmorang.dev/api/geminipro?mode=config"),
    {},
    async () => {
      throw new Error("socket hang up");
    },
  );
  assert.equal(rDown.status, 502);
  const downData = await rDown.json();
  assert.equal(downData.success, false);
});

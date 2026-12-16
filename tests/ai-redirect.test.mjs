import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, {
  handleFetch,
  resolveShopUrl,
  resolveTargetUrl,
} from "../worker/ai-redirect/src/index.js";
import {
  normalizeRateLimitIp,
  resetProxyRateLimits,
  resolveUpstreamBase,
} from "../worker/ai-redirect/src/proxy.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("ai-redirect wrangler.toml binds redeem.esmorang.dev (not ai.esmorang.dev) with shop URL and upstream API", () => {
  const wranglerToml = fs.readFileSync(
    path.join(rootDir, "worker/ai-redirect/wrangler.toml"),
    "utf8",
  );
  assert.match(wranglerToml, /pattern\s*=\s*"redeem\.esmorang\.dev"/);
  assert.doesNotMatch(wranglerToml, /pattern\s*=\s*"ai\.esmorang\.dev"/);
  assert.match(wranglerToml, /custom_domain\s*=\s*true/);
  assert.match(
    wranglerToml,
    /SHOP_URL\s*=\s*"https:\/\/esmorang\.dev\/workshop\/gemini-3m\/"/,
  );
  assert.match(
    wranglerToml,
    /UPSTREAM_API_BASE\s*=\s*"https:\/\/passai\.vip"/,
  );
});

test("redeem.esmorang.dev serves redemption center on root and /sub3, redirects unknown paths to root", async () => {
  for (const pathUrl of [
    "https://redeem.esmorang.dev/",
    "https://redeem.esmorang.dev/sub3",
    "https://redeem.esmorang.dev/sub3/",
  ]) {
    const res = await worker.fetch(new Request(pathUrl, { method: "GET" }), {
      SHOP_URL: "https://esmorang.dev/workshop/gemini-3m/",
    });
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
    assert.match(html, /href="\/sub3-guide"/);
    assert.match(html, /href="https:\/\/esmorang\.dev\/workshop\/gemini-3m\/"/);
    assert.doesNotMatch(html, /PassAI|passai\.vip|MuseAI|学生认证|\/admin|ai\.esmorang\.dev/i);
  }

  // HEAD on root and /sub3 returns 200 with empty body
  for (const headUrl of [
    "https://redeem.esmorang.dev/",
    "https://redeem.esmorang.dev/sub3",
  ]) {
    const headRes = await worker.fetch(new Request(headUrl, { method: "HEAD" }));
    assert.equal(headRes.status, 200);
    assert.equal(await headRes.text(), "");
  }

  // /redeem and unknown paths redirect cleanly to root; /guide redirects to /sub3-guide
  for (const aliasUrl of [
    "https://redeem.esmorang.dev/redeem",
    "https://redeem.esmorang.dev/redeem/",
    "https://redeem.esmorang.dev/any/unknown",
  ]) {
    const res = await worker.fetch(new Request(aliasUrl, { method: "GET" }));
    assert.equal(res.status, 302);
    assert.equal(res.headers.get("location"), "https://redeem.esmorang.dev/");
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.get("x-robots-tag"), "noindex, nofollow");
  }

  const guideRedirect = await worker.fetch(
    new Request("https://redeem.esmorang.dev/guide", { method: "GET" }),
  );
  assert.equal(guideRedirect.status, 302);
  assert.equal(
    guideRedirect.headers.get("location"),
    "https://redeem.esmorang.dev/sub3-guide",
  );
});

test("legacy ai.esmorang.dev host keeps 302 redirect behavior with query forwarding if ever invoked", async () => {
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

test("redeem worker serves disallow-all robots.txt and rejects non-GET/HEAD on non-API routes", async () => {
  const res = await worker.fetch(
    new Request("https://redeem.esmorang.dev/robots.txt", { method: "GET" }),
  );
  assert.equal(res.status, 200);
  assert.match(res.headers.get("content-type") || "", /^text\/plain/);
  assert.equal(await res.text(), "User-agent: *\nDisallow: /\n");

  const methodRes = await worker.fetch(
    new Request("https://redeem.esmorang.dev/", { method: "POST" }),
  );
  assert.equal(methodRes.status, 405);
  assert.equal(methodRes.headers.get("allow"), "GET, HEAD");
});

test("resolveShopUrl, resolveTargetUrl, and resolveUpstreamBase fall back safely on invalid or non-https URLs", () => {
  assert.equal(
    resolveShopUrl("http://insecure.example"),
    "https://esmorang.dev/workshop/gemini-3m/",
  );
  assert.equal(
    resolveShopUrl("not a valid url"),
    "https://esmorang.dev/workshop/gemini-3m/",
  );
  assert.equal(
    resolveShopUrl("https://esmorang.dev/workshop/gemini-3m/"),
    "https://esmorang.dev/workshop/gemini-3m/",
  );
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

test("redeem.esmorang.dev serves self-hosted /sub3-guide tutorial page with updated domain links", async () => {
  const res = await worker.fetch(
    new Request("https://redeem.esmorang.dev/sub3-guide", { method: "GET" }),
  );
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /4 步完成 Gemini Pro 3 个月激活/);
  assert.match(html, /关闭 Google 付款资料/);
  assert.match(html, /常见报错排查/);
  assert.match(html, /href="\/"/);
  assert.match(html, /redeem\.esmorang\.dev/);
  assert.match(html, /href="https:\/\/esmorang\.dev\/workshop\/gemini-3m\/"/);
  assert.doesNotMatch(html, /PassAI|passai\.vip|ai\.esmorang\.dev/i);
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
      "https://redeem.esmorang.dev/api/orders?checkCard=DEMO-CARD-0001&channel=other",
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
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1"),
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
    new Request("https://redeem.esmorang.dev/api/orders"),
    {},
    mockFetch,
  );
  assert.equal(resBad.status, 400);
  assert.equal(calls.length, 2);

  // POST rejected with 405
  const resMethod = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders", { method: "POST" }),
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
    new Request("https://redeem.esmorang.dev/api/geminipro?mode=config"),
    {},
    mockFetch,
  );
  assert.equal(r1.status, 200);
  assert.equal(calls[0], "https://passai.vip/api/geminipro?mode=config");

  const r2 = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro?q=SUB3-123"),
    {},
    mockFetch,
  );
  assert.equal(r2.status, 200);
  assert.equal(calls[1], "https://passai.vip/api/geminipro?q=SUB3-123");

  const r3 = await handleFetch(
    new Request(
      "https://redeem.esmorang.dev/api/geminipro?orderIds=sub3_1,bad!id,sub3_2",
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
    new Request("https://redeem.esmorang.dev/api/geminipro?mode=admin"),
    {},
    mockFetch,
  );
  assert.equal(rBadMode.status, 400);

  const rEmpty = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro"),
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
    new Request("https://redeem.esmorang.dev/api/geminipro", {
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
    new Request("https://redeem.esmorang.dev/api/geminipro", {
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
    new Request("https://redeem.esmorang.dev/api/geminipro", {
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
    new Request("https://redeem.esmorang.dev/api/geminipro", {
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
    new Request("https://redeem.esmorang.dev/api/geminipro?mode=config"),
    {},
    async () => {
      throw new Error("socket hang up");
    },
  );
  assert.equal(rDown.status, 502);
  const downData = await rDown.json();
  assert.equal(downData.success, false);
});

test("redeem pages adopt esmorang.dev paper-light cobalt/gilt visual system without neon gradients", async () => {
  for (const url of [
    "https://redeem.esmorang.dev/",
    "https://redeem.esmorang.dev/sub3",
    "https://redeem.esmorang.dev/sub3-guide",
  ]) {
    const res = await worker.fetch(new Request(url, { method: "GET" }));
    assert.equal(res.status, 200);
    const html = await res.text();

    // Main site editorial engineer tokens
    assert.match(html, /--paper:\s*#F6F5F0/i);
    assert.match(html, /--cobalt:\s*#1E4D8C/i);
    assert.match(html, /--gilt:\s*#9A7230/i);
    assert.match(html, /--rule:\s*#DEDCD3/i);
    assert.match(html, /--font-serif:\s*Georgia/);
    assert.match(html, /overflow-x:\s*clip/);

    // No legacy neon rainbow gradients or dark-neon auto-override
    assert.doesNotMatch(
      html,
      /#ec4899|#a855f7|#7c3aed|#6366f1|#4f46e5|#0b1120|gemStar|linear-gradient\(/i,
    );
    assert.doesNotMatch(html, /prefers-color-scheme:\s*dark/);

    // Manual dark mode toggle remains intact and harmonized
    assert.match(html, /id="themeToggle"/);
    assert.match(html, /\[data-theme="dark"\]/);

    // Dark-mode primary button contrast token & mobile non-truncating topbar + card-stacked guide tables
    assert.match(html, /--cobalt-btn:\s*#245AA3/i);
    assert.match(html, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.topbar-inner\s*\{[\s\S]*?flex-wrap:\s*wrap;/);
    assert.match(html, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.guide-table tbody tr\s*\{[\s\S]*?display:\s*block;/);
  }
});

test("redeem security hardening: nonce CSP (zero unsafe-inline script), HSTS, CSRF/Content-Type/size/query/rate limits, and client bug fixes", async () => {
  resetProxyRateLimits();

  // 1. HTML pages emit per-request CSP nonce (no script-src unsafe-inline), HSTS, Permissions-Policy, and zero inline onerror
  for (const pathUrl of ["https://redeem.esmorang.dev/", "https://redeem.esmorang.dev/sub3-guide"]) {
    const res = await worker.fetch(new Request(pathUrl, { method: "GET" }));
    assert.equal(res.status, 200);
    const csp = res.headers.get("content-security-policy") || "";
    const scriptSrc = (csp.match(/script-src[^;]+/) || [""])[0];
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false, `${pathUrl} script-src 不应包含 unsafe-inline`);
    assert.match(scriptSrc, /'nonce-[A-Za-z0-9+/=]{16,}'/, `${pathUrl} script-src 必须包含随机 nonce`);
    assert.ok(csp.includes("object-src 'none'"), `${pathUrl} CSP 必须包含 object-src 'none'`);
    assert.ok((res.headers.get("strict-transport-security") || "").includes("max-age=31536000"), `${pathUrl} 必须返回 HSTS`);
    assert.ok((res.headers.get("permissions-policy") || "").includes("camera=()"), `${pathUrl} 必须返回 Permissions-Policy`);

    const html = await res.text();
    assert.equal(/\bonerror\s*=/.test(html), false, `${pathUrl} 不应残留内联 onerror 事件属性`);
    const nonce = (scriptSrc.match(/'nonce-([^']+)'/) || [])[1];
    assert.ok(html.includes(`nonce="${nonce}"`), `${pathUrl} 脚本标签必须绑定响应头中的 CSP nonce`);
  }

  // 2. Nonces must differ across requests
  const rA = await worker.fetch(new Request("https://redeem.esmorang.dev/"));
  const rB = await worker.fetch(new Request("https://redeem.esmorang.dev/"));
  assert.notEqual(
    rA.headers.get("content-security-policy"),
    rB.headers.get("content-security-policy"),
    "每次请求的 CSP nonce 必须独立随机生成",
  );

  // 3. Cross-origin / Sec-Fetch-Site CSRF, non-JSON Content-Type, and oversized POST rejected before upstream
  let upstreamCalls = 0;
  const mockFetch = async () => {
    upstreamCalls += 1;
    return new Response(JSON.stringify({ success: true, orders: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const crossOrigin = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { Origin: "https://evil.example", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_sub3", orderId: "sub3_1", cardCode: "CARD-1234" }),
    }),
    {},
    mockFetch,
  );
  assert.equal(crossOrigin.status, 403);

  const crossSiteFetch = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Sec-Fetch-Site": "cross-site", "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel_sub3", orderId: "sub3_1", cardCode: "CARD-1234" }),
    }),
    {},
    mockFetch,
  );
  assert.equal(crossSiteFetch.status, 403);

  const plainPost = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify({ action: "cancel_sub3", orderId: "sub3_1", cardCode: "CARD-1234" }),
    }),
    {},
    mockFetch,
  );
  assert.equal(plainPost.status, 415);

  const hugePost = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit_sub3", cardCode: "A".repeat(20000) }),
    }),
    {},
    mockFetch,
  );
  assert.equal(hugePost.status, 413);

  // 4. Short q / short checkCard / 6-digit TOTP / invalid recovery_email blocked locally
  const shortQ = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro?q=a"),
    {},
    mockFetch,
  );
  assert.equal(shortQ.status, 400);

  const shortCard = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?checkCard=ab"),
    {},
    mockFetch,
  );
  assert.equal(shortCard.status, 400);

  const badTotp = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_sub3",
        cardCode: "DEMO-CARD-0001",
        email: "demo@gmail.com",
        password: "demo-password",
        twofa: "123456",
      }),
    }),
    {},
    mockFetch,
  );
  assert.equal(badTotp.status, 400);

  const badRecovery = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "submit_sub3",
        cardCode: "DEMO-CARD-0001",
        email: "demo@gmail.com",
        password: "demo-password",
        twofa: "JBSWY3DPEHPK3PXP",
        recovery_email: "not-an-email",
      }),
    }),
    {},
    mockFetch,
  );
  assert.equal(badRecovery.status, 400);
  assert.equal(upstreamCalls, 0, "所有非法拦截均不得打到上游");

  // 5. Edge IPv6 /64 rate limit on lookup endpoints
  assert.equal(normalizeRateLimitIp("2001:db8:abcd:1234::1"), "2001:0db8:abcd:1234::/64");
  let hit429 = false;
  for (let i = 0; i < 45; i += 1) {
    const r = await handleFetch(
      new Request("https://redeem.esmorang.dev/api/orders?checkCard=DEMO-CARD-0001", {
        headers: { "CF-Connecting-IP": `2001:db8:abcd:1234::${i + 1}` },
      }),
      {},
      mockFetch,
    );
    if (r.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true, "同一 IPv6 /64 频繁预检卡密应触发 429 限流");
  resetProxyRateLimits();

  // 6. Client script regression assertions (numeric ID safe, batch secret clear, NaN guard)
  const sub3Html = await (await worker.fetch(new Request("https://redeem.esmorang.dev/"))).text();
  assert.ok(sub3Html.includes("normalizeOrderId"), "sub3 客户端应规范化订单 ID 兼容数字型 ID");
  assert.ok(sub3Html.includes("Number.isFinite(rateNum)"), "passRate 展示应防止 NaN%");
  assert.ok(sub3Html.includes('$("batchAccounts").value = ""'), "批量全部提交成功后应自动清空明文账号密码");
});

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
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

test("redeem detailed 4-step progress UI: hidden rule, real script execution, diagnosis, timeline, and XSS escaping", async () => {
  const res = await worker.fetch(new Request("https://redeem.esmorang.dev/", { method: "GET" }));
  assert.equal(res.status, 200);
  const html = await res.text();

  // [hidden] must override flex/inline-flex so empty-state toolbar buttons never leak visually
  assert.match(html, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);

  // Extract the main client script (the last <script> block in HTML)
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length >= 2, "页面应包含主题初始化与主客户端脚本");
  const clientScript = scripts[scripts.length - 1];

  // Build minimal DOM harness to execute the real client script end-to-end
  const elements = new Map();
  function makeEl(id) {
    const el = {
      id,
      hidden: false,
      disabled: false,
      value: "",
      textContent: "",
      innerHTML: "",
      className: "",
      type: "text",
      placeholder: "",
      style: {},
      attributes: new Map(),
      listeners: new Map(),
      children: [],
      classList: {
        toggle() {},
        add() {},
        remove() {},
      },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) {
        this.attributes.set(k, String(v));
      },
      getAttribute(k) {
        return this.attributes.get(k) ?? null;
      },
      appendChild(child) {
        this.children.push(child);
      },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  const knownIds = [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "inspectCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchPrecheckBtn", "batchPrecheckPanel",
    "batchLog", "batchStopBtn", "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "telemetryUpdatedAt",
    "realPassRateValue", "realPassSampleText", "passRateValue", "windowSampleText",
    "avgDurationValue", "avgDurationSampleText", "queueMetricCard", "queueMetricLabel",
    "queueMetricValue", "queueMetricSub", "telemetrySampleNote",
    "channelStatusBanner", "channelBannerIcon", "channelBannerTitle", "channelBannerBody",
    "announceBadge", "announceTitle", "announceBody",
    "notifyBar", "notifyStatusText", "notifyToggleBtn", "soundToggleBtn",
    "notifyEventBanner", "notifyEventText", "dismissNotifyBannerBtn",
    "cardSummaryPanel", "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ];
  knownIds.forEach(makeEl);

  const mockOrders = [
    {
      id: "sub3_1797420546219_u2dcwv",
      orderNo: "SUB3-1797420546219-PX62",
      cardCode: "PASS****VAPT",
      email: "axyy9209@gmail.com",
      taskId: "rzzf3ggyd7kybppzg",
      status: "Failed",
      message: "pw_wrong",
      subExpiry: null,
      refunded: 1,
      uncertain: 0,
      createdAt: "2026-12-16T11:29:06.219Z",
      updatedAt: "2026-12-17T03:10:34.926Z",
      completedAt: "2026-12-17T03:10:34.924Z",
    },
    {
      id: "sub3_pending_1",
      orderNo: "SUB3-PENDING-01",
      email: "queue@gmail.com",
      taskId: "task_q1",
      status: "Pending",
      queueCount: 42,
      queueWaitText: "约 15 分钟",
      createdAt: "2026-12-16T12:00:00.000Z",
    },
    {
      id: "sub3_running_1",
      orderNo: "SUB3-RUN-01",
      email: "run@gmail.com",
      taskId: "task_r1",
      status: "Running",
      message: "activating subscription",
      createdAt: "2026-12-16T12:05:00.000Z",
      updatedAt: "2026-12-16T12:08:00.000Z",
    },
    {
      id: "sub3_ok_1",
      orderNo: "SUB3-OK-01",
      email: "ok@gmail.com",
      taskId: "task_ok1",
      status: "Success",
      subExpiry: "2027-03-16",
      createdAt: "2026-12-16T10:00:00.000Z",
      completedAt: "2026-12-16T10:12:00.000Z",
    },
    {
      id: "sub3_cancel_1",
      orderNo: "SUB3-CANCEL-01",
      email: "cancel@gmail.com",
      status: "Failed",
      message: "任务已取消，卡密额度已退回",
      refunded: 1,
      createdAt: "2026-12-16T10:00:00.000Z",
      completedAt: "2026-12-16T10:02:00.000Z",
    },
    {
      id: "sub3_xss_1",
      orderNo: "SUB3-XSS-01",
      email: '<img src=x onerror=alert(1)>@gmail.com',
      status: "Failed",
      message: "<script>alert(1)</script>",
      refunded: 0,
    },
  ];

  const storage = new Map();
  const sandbox = {
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Boolean,
    RegExp,
    JSON,
    Promise,
    encodeURIComponent,
    setInterval() { return 1; },
    setTimeout(fn) { return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: {
      documentElement: {
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        removeAttribute(k) { this.attrs.delete(k); },
      },
      getElementById(id) {
        return elements.get(id) || null;
      },
      createElement() {
        return makeEl("dyn_" + Math.random());
      },
    },
    fetch: async (url) => {
      if (String(url).includes("q=SUB3-TEST-ALL")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            enabled: true,
            channelQueue: { waiting: 3803, processing: 173 },
            orders: mockOrders,
          }),
        };
      }
      if (String(url).includes("checkCard=")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ valid: false, message: "非卡密关键字" }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ enabled: true, passRate: 92.4, blocks: ["ok"], channelQueue: { waiting: 120, processing: 18 } }),
      };
    },
  };
  sandbox.window = {
    alert() {},
    confirm() { return true; },
    prompt() { return ""; },
  };

  vm.runInNewContext(clientScript, sandbox);

  // Empty state must hide toolbar & its buttons
  assert.equal(elements.get("ordersToolbar").hidden, true);
  assert.equal(elements.get("exitSearchBtn").hidden, true);
  assert.equal(elements.get("clearTrackedBtn").hidden, true);
  assert.equal(elements.get("ordersEmpty").hidden, false);

  // Trigger query search returning all 6 order states
  elements.get("queryInput").value = "SUB3-TEST-ALL";
  const submitHandlers = elements.get("queryForm").listeners.get("submit") || [];
  assert.equal(submitHandlers.length, 1);
  submitHandlers[0]({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));

  const rendered = elements.get("ordersList").innerHTML;
  const summaryText = elements.get("ordersSummary").textContent;

  assert.equal(elements.get("ordersEmpty").hidden, true);
  assert.equal(elements.get("ordersList").hidden, false);
  assert.match(summaryText, /命中 6 条/);
  assert.match(summaryText, /排队 1/);
  assert.match(summaryText, /处理中 1/);
  assert.match(summaryText, /成功 1/);
  assert.match(summaryText, /失败\/退次 3/);

  // 1. Failed pw_wrong card assertions
  assert.ok(rendered.includes("SUB3-1797420546219-PX62"), "应渲染单号胶囊");
  assert.ok(rendered.includes("#rzzf3ggyd7kybppzg"), "应渲染上游任务号");
  assert.ok(rendered.includes("已失败 · 已退次"), "失败退次单应显示「已失败 · 已退次」");
  assert.ok(rendered.includes("1. 提交排队") && rendered.includes("2. 校验凭证") && rendered.includes("3. 开通订阅") && rendered.includes("4. 失败已退次"), "应渲染完整 4 阶段进程条");
  assert.ok(rendered.includes("Google 账号密码错误"), "pw_wrong 应映射为友好中文原因");
  assert.ok(rendered.includes(">pw_wrong<"), "应同时保留原始错误码便于核对");
  assert.ok(rendered.includes("校验未通过") && rendered.includes("未执行"), "pw_wrong 应将第 2 步标红、第 3 步标为未执行");
  assert.ok(rendered.includes("代开进程明细"), "应渲染详细进程时间线");
  assert.ok(rendered.includes("15 小时 41 分"), "应计算并展示总耗时");
  assert.ok(rendered.includes("回填邮箱重试"), "失败单应提供快捷回填重试按钮");

  // 2. Pending card assertions
  assert.ok(rendered.includes("排队等待中"), "Pending 单应显示排队等待中");
  assert.ok(rendered.includes("前方排队 42 人 · 约 15 分钟"), "Pending 单应展示队列人数与预计等待");
  assert.ok(rendered.includes("取消排队并退回额度"), "Pending 单应保留自助取消按钮");

  // 3. Running card assertions
  assert.ok(rendered.includes("正在开通中"), "Running 单应显示正在开通中");
  assert.ok(rendered.includes("order-step is-active"), "Running 单应高亮当前执行阶段");

  // 4. Success card assertions
  assert.ok(rendered.includes("4. 开通成功"), "Success 单第 4 步应显示开通成功");
  assert.ok(rendered.includes("有效期至 2027-03-16"), "Success 单应展示订阅到期时间");
  assert.ok(rendered.includes("https://play.google.com/store/account/subscriptions"), "Success 单应提供 Google Play 核实链接");

  // 5. Cancelled card assertions
  assert.ok(rendered.includes("已取消 · 已退次"), "Cancelled 单应显示已取消 · 已退次");
  assert.ok(rendered.includes("4. 已取消退次"), "Cancelled 单第 4 步应显示已取消退次");

  // 6. XSS escaping assertions
  assert.equal(rendered.includes("<script>alert(1)</script>"), false, "原始消息中的 script 标签必须被转义");
  assert.equal(rendered.includes("<img src=x onerror=alert(1)>"), false, "邮箱中的 img/onerror 标签必须被转义");
  assert.ok(rendered.includes("&lt;script&gt;alert(1)&lt;/script&gt;"), "转义后的纯文本应安全呈现");
  assert.ok(rendered.includes("https://t.me/ESMORANG"), "失败订单卡片应包含 Telegram 客服直达链接");
});

test("redeem support entry & self-hosted guide screenshots: Telegram first, QQ backup, zero overseas image host", async () => {
  const wranglerToml = fs.readFileSync(
    path.join(rootDir, "worker/ai-redirect/wrangler.toml"),
    "utf8",
  );
  assert.match(wranglerToml, /\[assets\]\s*\n\s*directory\s*=\s*"\.\/public"/);

  const headersPath = path.join(rootDir, "worker/ai-redirect/public/_headers");
  assert.equal(fs.existsSync(headersPath), true, "静态资源目录应提供 _headers 安全与缓存配置");
  const headersText = fs.readFileSync(headersPath, "utf8");
  assert.match(headersText, /\/assets\/sub3-guide\/\*/);
  assert.match(headersText, /X-Content-Type-Options:\s*nosniff/i);
  assert.match(headersText, /Cache-Control:\s*public,/i);

  const tgUrl = "https://t.me/ESMORANG";
  for (const url of [
    "https://redeem.esmorang.dev/",
    "https://redeem.esmorang.dev/sub3",
    "https://redeem.esmorang.dev/sub3-guide",
  ]) {
    const res = await worker.fetch(new Request(url, { method: "GET" }));
    assert.equal(res.status, 200);
    const csp = res.headers.get("content-security-policy") || "";
    assert.equal(csp.includes("i.ibb.co"), false, `${url} CSP 不应再放行海外图床 i.ibb.co`);
    assert.match(csp, /img-src 'self' data:;/, `${url} img-src 应收敛为 'self' data:`);

    const html = await res.text();
    assert.equal(html.includes("i.ibb.co"), false, `${url} 不应残留海外图床 i.ibb.co 链接`);
    assert.equal(/\bonclick\s*=/i.test(html), false, `${url} 不应包含内联 onclick 事件`);
    assert.ok(html.includes(`href="${tgUrl}"`), `${url} 必须提供 Telegram 客服直达链接`);
    assert.ok(html.includes("@ESMORANG"), `${url} 必须展示 @ESMORANG`);
    assert.ok(html.includes("68510766"), `${url} 必须展示备用 QQ 68510766`);
    assert.ok(html.includes('data-copy-text="68510766"'), `${url} 必须提供一键复制 QQ 按钮`);
    assert.ok(html.includes('data-copy-msg="已复制客服 QQ：68510766"'), `${url} 复制提示文案应一致`);

    const tgIdx = html.indexOf("@ESMORANG");
    const qqIdx = html.indexOf("68510766");
    assert.ok(tgIdx >= 0 && qqIdx > tgIdx, `${url} 应优先展示 Telegram @ESMORANG，其次再展示备用 QQ 68510766`);
  }

  // Verify every self-hosted screenshot referenced in /sub3-guide exists and is a valid PNG
  const guideHtml = await (
    await worker.fetch(new Request("https://redeem.esmorang.dev/sub3-guide", { method: "GET" }))
  ).text();
  const imgSrcs = [...guideHtml.matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(imgSrcs.length, 9, "/sub3-guide 应包含全部 9 张站内教程截图");

  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const src of imgSrcs) {
    assert.match(src, /^\/assets\/sub3-guide\/[a-z0-9-]+\.png$/, `截图路径应指向站内静态目录: ${src}`);
    const filePath = path.join(rootDir, "worker/ai-redirect/public", src);
    assert.equal(fs.existsSync(filePath), true, `缺少站内截图文件: ${filePath}`);
    const stat = fs.statSync(filePath);
    assert.ok(stat.size > 1000, `截图文件体积异常过小: ${src} (${stat.size} bytes)`);
    const header = fs.readFileSync(filePath).subarray(0, 8);
    assert.equal(header.equals(pngMagic), true, `截图文件不是有效 PNG: ${src}`);
  }
});

test("redeem security audit regressions: orderIds/telemetry rate limits, unknown-IP non-bypass, redirect error & workers_dev disabled", async () => {
  resetProxyRateLimits();

  // 1. wrangler.toml must disable workers_dev and preview_urls
  const toml = fs.readFileSync(path.join(rootDir, "worker/ai-redirect/wrangler.toml"), "utf8");
  assert.match(toml, /^\s*workers_dev\s*=\s*false\s*$/m, "workers_dev must be false");
  assert.match(toml, /^\s*preview_urls\s*=\s*false\s*$/m, "preview_urls must be false");

  // 2. Upstream fetch must disable redirects (redirect: "error") to prevent SSRF via 30x
  let capturedInit = null;
  const mockOkFetch = async (_url, init) => {
    capturedInit = init;
    return new Response(JSON.stringify({ ok: true, orders: [] }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  // 3. Missing CF-Connecting-IP must NOT bypass rate limiting on checkCard
  for (let i = 0; i < 40; i++) {
    const r = await handleFetch(
      new Request("https://redeem.esmorang.dev/api/orders?checkCard=SUB3-TEST-1234"),
      {},
      mockOkFetch
    );
    assert.equal(r.status, 200);
  }
  assert.equal(capturedInit?.redirect, "manual", "upstream fetch must set redirect: manual");
  // Verify 30x upstream redirect is rejected with 502 instead of followed (SSRF defense)
  const redirectBlock = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.76" },
    }),
    {},
    async () => new Response(null, { status: 302, headers: { Location: "https://evil.example/secret" } })
  );
  assert.equal(redirectBlock.status, 502, "upstream 302 redirect must be blocked with 502");
  const blockedNoIp = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?checkCard=SUB3-TEST-1234"),
    {},
    mockOkFetch
  );
  assert.equal(blockedNoIp.status, 429, "missing CF-Connecting-IP must still hit rate limit bucket");

  // 4. GET /api/geminipro?orderIds=... must be rate limited against bulk enumeration
  resetProxyRateLimits();
  for (let i = 0; i < 90; i++) {
    const r = await handleFetch(
      new Request("https://redeem.esmorang.dev/api/geminipro?orderIds=ord_1001", {
        headers: { "CF-Connecting-IP": "198.51.100.77" },
      }),
      {},
      mockOkFetch
    );
    assert.equal(r.status, 200);
  }
  const blockedOrderPoll = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/geminipro?orderIds=ord_1001", {
      headers: { "CF-Connecting-IP": "198.51.100.77" },
    }),
    {},
    mockOkFetch
  );
  assert.equal(blockedOrderPoll.status, 429, "orderIds polling must be rate limited");

  // 5. GET /api/orders?realtimeStats=1 must be rate limited against upstream amplification
  for (let i = 0; i < 90; i++) {
    const r = await handleFetch(
      new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
        headers: { "CF-Connecting-IP": "198.51.100.78" },
      }),
      {},
      mockOkFetch
    );
    assert.equal(r.status, 200);
  }
  const blockedStats = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.78" },
    }),
    {},
    mockOkFetch
  );
  assert.equal(blockedStats.status, 429, "realtimeStats must be rate limited");
});

test("教程页与核销页双端 UI 精修回归：顶栏按钮顺序、移动端字号层级、核对清单 2x2 网格与防截断文案", async () => {
  const redeemRes = await worker.fetch(new Request("https://redeem.esmorang.dev/", { method: "GET" }));
  assert.equal(redeemRes.status, 200);
  const redeemHtml = await redeemRes.text();

  // 1. 核销页移动端 2x2 核对按钮、窄栏无装饰喇叭图标、简洁占位文案与中性引导文案
  assert.ok(
    redeemHtml.includes(".checklist-actions {\n    display: grid;\n    grid-template-columns: repeat(2, minmax(0, 1fr));"),
    "移动端核对清单快捷按钮应使用 2x2 等宽网格"
  );
  assert.equal(redeemHtml.includes("announce-icon"), false, "极简重构后不应保留装饰性喇叭图标占位");
  assert.ok(
    redeemHtml.includes('placeholder="Google 邮箱（必填，如 you@gmail.com）"'),
    "邮箱输入框占位文案应避免在 390px 窄屏截断"
  );
  assert.equal(
    redeemHtml.includes("在左侧填入卡密"),
    false,
    "空状态引导文案不应硬编码“左侧”，以适配移动端上下排版"
  );
  // 首屏极简：单一窄栏、表单在核对清单之前、零表情符号
  assert.match(redeemHtml, /\.container\s*\{[\s\S]*?max-width:\s*780px;/);
  const formIdx = redeemHtml.indexOf('id="singleForm"');
  const checklistIdx = redeemHtml.indexOf('aria-label="兑换前核对清单"');
  assert.ok(formIdx > 0 && checklistIdx > formIdx, "核对清单应下移至提交表单下方，避免首屏堆满");
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\uFE0F]/u;
  assert.equal(emojiRe.test(redeemHtml), false, "兑换页静态 HTML/脚本中不得残留任何表情符号");

  // 2. 教程页顶栏主题切换按钮置于最右侧，且移动端 H1 (24px) 明显大于 H2 (18px)
  const guideRes = await worker.fetch(new Request("https://redeem.esmorang.dev/sub3-guide", { method: "GET" }));
  assert.equal(guideRes.status, 200);
  const guideHtml = await guideRes.text();

  const backBtnIdx = guideHtml.indexOf("返回兑换页");
  const themeBtnIdx = guideHtml.indexOf('id="themeToggle"');
  assert.ok(backBtnIdx > 0 && themeBtnIdx > backBtnIdx, "教程页顶栏主题切换按钮应与核销页一致置于最右侧");
  assert.ok(guideHtml.includes(".guide-hero-title { font-size: 24px;"), "教程页移动端 H1 应为 24px");
  assert.ok(guideHtml.includes(".guide-section h2 { font-size: 18px;"), "教程页移动端 H2 应为 18px 保持清晰层级");
  assert.ok(guideHtml.includes("position: relative;\n    overflow: hidden;"), "教程页移动端表格容器应裁切 sr-only 表头防横向溢出");
  assert.equal(emojiRe.test(guideHtml), false, "教程页 HTML 中不得残留任何表情符号");
});

test("redeem channel status sync: mode=stats real metrics, paused backlog view, real-state LIVE ticker, and auto-recovery", async () => {
  const res = await worker.fetch(new Request("https://redeem.esmorang.dev/", { method: "GET" }));
  assert.equal(res.status, 200);
  const html = await res.text();

  // Static markup & zero upstream traces assertions
  assert.ok(html.includes('id="queueStateTag"'), "状态条应包含暂停新单/维护中标签容器");
  assert.ok(html.includes('id="channelStatusBanner"'), "页面应包含通道状态提示横幅");
  assert.ok(html.includes('id="realPassRateValue"'), "页面应展示近 500 单实测通过率");
  assert.ok(html.includes('id="avgDurationValue"'), "页面应展示平均耗时");
  assert.ok(html.includes('id="telemetryUpdatedAt"'), "页面应展示数据更新时间");
  assert.ok(html.includes("实时状态"), "状态提示应标注客户视角的「实时状态」");
  assert.equal(html.includes("上游"), false, "兑换页全文（含脚本与 aria-label）不应出现「上游」字样");
  assert.equal(/upstream|kalik3y|passai/i.test(html), false, "兑换页 HTML/CSS/JS 不得残留 upstream/kalik3y/passai 痕迹");
  assert.ok(html.includes('id="singlePauseNote"'), "单条表单提交前应有暂停可保存说明");
  assert.ok(html.includes('id="batchPauseNote"'), "批量表单提交前应有暂停可保存说明");
  assert.equal(html.includes("[Live] Channel -> High-Speed Ready"), false, "不得保留写死的假 LIVE 英文轮播文案");
  assert.equal(html.includes("[Live] Sub3 -> Processing"), false, "不得保留写死的假 LIVE 英文轮播文案");

  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const clientScript = scripts[scripts.length - 1];

  const elements = new Map();
  function makeEl(id) {
    const el = {
      id,
      hidden: false,
      disabled: false,
      value: "",
      textContent: "",
      innerHTML: "",
      className: "",
      type: "text",
      placeholder: "",
      style: {},
      attributes: new Map(),
      listeners: new Map(),
      children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.get(k) ?? null; },
      appendChild(child) { this.children.push(child); },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  const knownIds = [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "inspectCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchPrecheckBtn", "batchPrecheckPanel",
    "batchLog", "batchStopBtn", "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "telemetryUpdatedAt",
    "realPassRateValue", "realPassSampleText", "passRateValue", "windowSampleText",
    "avgDurationValue", "avgDurationSampleText", "queueMetricCard", "queueMetricLabel",
    "queueMetricValue", "queueMetricSub", "telemetrySampleNote",
    "channelStatusBanner", "channelBannerIcon", "channelBannerTitle", "channelBannerBody",
    "announceBadge", "announceTitle", "announceBody",
    "notifyBar", "notifyStatusText", "notifyToggleBtn", "soundToggleBtn",
    "notifyEventBanner", "notifyEventText", "dismissNotifyBannerBtn",
    "cardSummaryPanel", "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ];
  knownIds.forEach(makeEl);

  let currentStats = {
    enabled: true,
    maintenanceMode: false,
    autoMaintenance: true,
    announcement: "🎉 🎉当前全网排队较多（约 2～3 小时），请按下方核对清单检查后再提交\n高峰期排队中\n提交前务必确认：关闭 Google 付款资料。\n⚠️ 若提示「Google 或通道服务拒收该账号」，请更换正常老号提交。",
    channelQueue: {
      waiting: 0,
      processing: 0,
      maintenance: true,
      ordersPaused: true,
      maintEta: null,
    },
    activeCount: 64,
    successCount: 50,
    failedCount: 386,
    totalCount: 500,
    realPassRate: 11.5,
    avgDurationSec: 1446,
  };
  const fetchedUrls = [];
  let postSubmitCount = 0;
  const intervals = [];
  const storage = new Map();

  const sandbox = {
    console, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Promise, Intl,
    encodeURIComponent,
    setInterval(fn, ms) { intervals.push({ fn, ms }); return intervals.length; },
    setTimeout(fn) { return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: {
      hidden: false,
      title: "",
      documentElement: {
        attrs: new Map(),
        getAttribute(k) { return this.attrs.get(k) ?? null; },
        setAttribute(k, v) { this.attrs.set(k, String(v)); },
        removeAttribute(k) { this.attrs.delete(k); },
      },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return makeEl("dyn_" + Math.random()); },
      addEventListener() {},
    },
    fetch: async (url, init = {}) => {
      fetchedUrls.push(String(url));
      if (init.method === "POST") {
        postSubmitCount += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            order: { id: "sub3_saved_1", orderNo: "SUB3-SAVED-01", email: "user@gmail.com", status: "Pending" },
          }),
        };
      }
      if (String(url).includes("checkCard=")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ valid: true, card: { maxUses: 5, usedCount: 2, remainingUses: 3, status: "active" } }),
        };
      }
      if (String(url).includes("realtimeStats=1")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ passRate: 80.8, blocks: ["success", "failed", "processing"], updatedAt: 1798009762346 }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => currentStats,
      };
    },
  };
  sandbox.window = { alert() {}, confirm() { return true; }, prompt() { return ""; }, addEventListener() {} };

  vm.runInNewContext(clientScript, sandbox);
  await new Promise((resolve) => setTimeout(resolve, 20));

  // Must request mode=stats (not mode=config)
  assert.ok(fetchedUrls.some((u) => u.includes("/api/geminipro?mode=stats")), "首屏刷新应拉取 mode=stats 真实统计");
  assert.equal(fetchedUrls.some((u) => u.includes("mode=config")), false, "不应再只拉取不含统计的 mode=config");

  // Scenario 1: ordersPaused=true + waiting=0/processing=0 + activeCount=64 + dual passRate + avgDurationSec
  assert.equal(elements.get("realPassRateValue").textContent, "11.5%", "应展示近 500 单实测通过率");
  assert.equal(elements.get("passRateValue").textContent, "80.8%", "应并列展示 88 格窗口参考通过率");
  assert.match(elements.get("realPassSampleText").textContent, /近 500 单.*成 50.*败 386/);
  assert.equal(elements.get("avgDurationValue").textContent, "约 24 分钟", "应格式化展示平均耗时");
  assert.equal(elements.get("queueMetricLabel").textContent, "存量待处理", "暂停期应切换为存量口径而非排队 0");
  assert.equal(elements.get("queueMetricValue").textContent, "64 单", "暂停期应展示真实存量活跃单数 64 单");
  assert.equal(elements.get("queueMetricValue").textContent.includes("0 / 0"), false, "暂停期严禁展示 0 / 0 误导客户");
  assert.match(elements.get("telemetryUpdatedAt").textContent, /^更新于 /);
  assert.match(elements.get("telemetrySampleNote").textContent, /近 500 单.*88 格.*更新于/);

  // LIVE ticker driven by real state
  const liveSeen = new Set([elements.get("liveTickerText").textContent]);
  const tickerInterval = intervals.find((x) => x.ms === 4500);
  assert.ok(tickerInterval, "应保留 4500ms LIVE 动态播报切换定时器");
  for (let i = 0; i < 4; i += 1) {
    tickerInterval.fn();
    liveSeen.add(elements.get("liveTickerText").textContent);
  }
  const allLiveText = [...liveSeen].join(" | ");
  assert.match(allLiveText, /暂停接收新单.*64 单/);
  assert.match(allLiveText, /平均耗时 约 24 分钟/);
  assert.match(allLiveText, /11\.5%.*80\.8%/);

  assert.equal(elements.get("queueStateTag").textContent, "暂停新单", "暂停新单时状态胶囊应显示无表情纯文字「暂停新单」");
  assert.equal(elements.get("channelStatusPill").className, "status-pill is-gilt");
  assert.equal(elements.get("channelStatusBanner").hidden, false, "暂停新单时应显示通道状态提示块");
  assert.equal(elements.get("channelBannerTitle").textContent, "新订单提交暂时暂停");
  assert.match(elements.get("channelBannerBody").textContent, /激活队列目前过长.*存量待处理 64 单.*你的账号会被保存.*恢复后自动提交.*退回额度/);
  assert.equal(elements.get("announceBadge").textContent, "高峰期排队中", "公告标签应与状态口径一致，不得误显示为通道维护中");
  assert.equal(elements.get("announceTitle").textContent.includes("🎉"), false, "公告标题中的表情符号应被自动清除");
  assert.equal(elements.get("announceBody").textContent.startsWith("高峰期排队中"), false, "公告正文首行不应重复堆叠标签文案");
  assert.equal(elements.get("announceBody").textContent.includes("上游"), false, "公告中不得出现「上游」字样");
  assert.equal(elements.get("singlePauseNote").hidden, false, "暂停期间单条表单提交前应提示可保存提交");
  assert.equal(elements.get("batchPauseNote").hidden, false, "暂停期间批量表单提交前应提示可保存提交");
  assert.equal(elements.get("singleSubmitBtn").disabled, false, "仅暂停新单（maintenanceMode=false）时不得阻断客户提交保存");
  assert.equal(elements.get("batchSubmitBtn").disabled, false);

  // Verify customer can still submit during ordersPaused=true (and triggers post-submit balance recheck)
  elements.get("singleCardCode").value = "SUB3-TEST-CARD";
  elements.get("singleEmail").value = "user@gmail.com";
  elements.get("singlePassword").value = "test-pass";
  elements.get("singleTwofa").value = "JBSWY3DPEHPK3PXP";
  const singleSubmit = (elements.get("singleForm").listeners.get("submit") || [])[0];
  await singleSubmit({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(postSubmitCount, 1, "暂停新单期间提交应透传保存排队");
  assert.ok(fetchedUrls.some((u) => u.includes("checkCard=SUB3-TEST-CARD")), "单条提交成功后应自动重查卡密余额");
  assert.match(elements.get("cardCheckStatus").textContent, /提交后已自动复查余额.*剩余 3 \/ 5 次/);

  const telemetryInterval = intervals.find((x) => x.ms === 20000);
  assert.ok(telemetryInterval, "应存在 20s 定时刷新通道状态的定时器");

  // Scenario 2: Temporary maintenance (maintenance=true, ordersPaused=false, with maintEta)
  currentStats = {
    ...currentStats,
    announcement: "【通道通知】当前排队中\n正常提交即可",
    channelQueue: {
      waiting: 0,
      processing: 0,
      maintenance: true,
      ordersPaused: false,
      maintEta: 1798000000,
    },
  };
  telemetryInterval.fn();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(elements.get("queueStateTag").textContent, "临时维护中");
  assert.equal(elements.get("channelStatusPill").className, "status-pill is-gilt");
  assert.equal(elements.get("channelBannerTitle").textContent, "通道临时维护中");
  assert.match(elements.get("channelBannerBody").textContent, /先在本站安全排队.*通道恢复后自动提交.*预计于北京时间 .* 左右恢复开放/);
  assert.equal(elements.get("queueMetricLabel").textContent, "存量待处理");
  assert.equal(elements.get("singleSubmitBtn").disabled, false);

  // Scenario 3: Recovers to normal (maintenance=false, ordersPaused=false) -> switches back to queue/processing + active backlog
  currentStats = {
    ...currentStats,
    autoMaintenance: false,
    announcement: "【通道恢复】全速开通中\n欢迎提交",
    channelQueue: {
      waiting: 12,
      processing: 4,
      maintenance: false,
      ordersPaused: false,
      maintEta: null,
    },
  };
  telemetryInterval.fn();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(elements.get("queueStateTag").textContent, "运行正常", "恢复后状态胶囊应自动恢复「运行正常」");
  assert.equal(elements.get("channelStatusPill").className, "status-pill is-ok");
  assert.equal(elements.get("channelStatusBanner").hidden, true, "恢复后应自动隐藏暂停提示块");
  assert.equal(elements.get("queueMetricLabel").textContent, "排队 / 处理中");
  assert.equal(elements.get("queueMetricValue").textContent, "12 / 4");
  assert.match(elements.get("queueMetricSub").textContent, /存量活跃 64 单/);
  assert.equal(elements.get("singlePauseNote").hidden, true);
  assert.equal(elements.get("batchPauseNote").hidden, true);
  assert.equal(elements.get("announceBadge").textContent, "通道通畅");
  assert.equal(elements.get("singleSubmitBtn").disabled, false);

  // Scenario 4: Hard maintenanceMode=true blocks submission, then recovers cleanly
  currentStats = {
    ...currentStats,
    maintenanceMode: true,
    announcement: "",
    channelQueue: { waiting: 0, processing: 0, maintenance: false, ordersPaused: false, maintEta: null },
  };
  telemetryInterval.fn();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(elements.get("announceBadge").textContent, "通道维护中");
  assert.equal(elements.get("queueMetricLabel").textContent, "存量待处理", "硬维护期也不应显示 0 / 0 误导");
  assert.equal(elements.get("singleSubmitBtn").disabled, true);
  assert.equal(elements.get("batchSubmitBtn").disabled, true);
  assert.match(elements.get("singleSubmitBtn").textContent, /通道维护中/);

  // Recover from hard maintenanceMode
  currentStats = {
    ...currentStats,
    maintenanceMode: false,
    announcement: "",
    channelQueue: { waiting: 3, processing: 1, maintenance: false, ordersPaused: false, maintEta: null },
  };
  telemetryInterval.fn();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(elements.get("announceBadge").textContent, "通道运行正常");
  assert.equal(elements.get("singleSubmitBtn").disabled, false);
  assert.equal(elements.get("batchSubmitBtn").disabled, false);
});

test("redeem customer-facing copy excludes 上游 across pages, dynamic order states, card check, and proxy errors", async () => {
  for (const url of [
    "https://redeem.esmorang.dev/",
    "https://redeem.esmorang.dev/sub3",
    "https://redeem.esmorang.dev/sub3-guide",
  ]) {
    const res = await worker.fetch(new Request(url, { method: "GET" }));
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.equal(html.includes("上游"), false, `${url} 全文不得出现「上游」`);
  }

  // Proxy error responses must not expose 上游
  resetProxyRateLimits();
  const redirectRes = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.81" },
    }),
    {},
    async () => new Response(null, { status: 302, headers: { Location: "https://evil.example" } }),
  );
  assert.equal(redirectRes.status, 502);
  assert.equal((await redirectRes.json()).error.includes("上游"), false);

  const nonJsonRes = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.82" },
    }),
    {},
    async () => new Response("<html>err</html>", { status: 502 }),
  );
  assert.equal((await nonJsonRes.json()).error.includes("上游"), false);

  const timeoutRes = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.83" },
    }),
    {},
    async () => {
      const err = new Error("aborted");
      err.name = "AbortError";
      throw err;
    },
  );
  assert.equal(timeoutRes.status, 504);
  assert.equal((await timeoutRes.json()).error.includes("上游"), false);

  const networkRes = await handleFetch(
    new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
      headers: { "CF-Connecting-IP": "198.51.100.84" },
    }),
    {},
    async () => {
      throw new Error("socket hang up");
    },
  );
  assert.equal(networkRes.status, 502);
  assert.equal((await networkRes.json()).error.includes("上游"), false);

  // Dynamic order states, card check, and query/submit errors containing 上游 must be neutralized at display time
  const pageHtml = await (await worker.fetch(new Request("https://redeem.esmorang.dev/", { method: "GET" }))).text();
  const scripts = [...pageHtml.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const clientScript = scripts[scripts.length - 1];

  const elements = new Map();
  function makeEl(id) {
    const el = {
      id,
      hidden: false,
      disabled: false,
      value: "",
      textContent: "",
      innerHTML: "",
      className: "",
      type: "text",
      placeholder: "",
      style: {},
      attributes: new Map(),
      listeners: new Map(),
      children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.get(k) ?? null; },
      appendChild(child) { this.children.push(child); },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchLog", "batchStopBtn",
    "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "waitingCount", "processingCount",
    "upstreamStatusBanner", "upstreamBannerIcon", "upstreamBannerTitle", "upstreamBannerBody",
    "announceBadge", "announceTitle", "announceBody", "passRateValue",
    "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ].forEach(makeEl);

  const alerts = [];
  const sandbox = {
    console, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Promise, Intl,
    encodeURIComponent,
    setInterval() { return 1; },
    setTimeout() { return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: { getItem() { return null; }, setItem() {} },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: {
      hidden: false,
      documentElement: { getAttribute() { return null; }, setAttribute() {}, removeAttribute() {} },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return makeEl("dyn_" + Math.random()); },
    },
    window: { alert(msg) { alerts.push(String(msg)); }, confirm() { return true; }, prompt() { return ""; } },
    fetch: async (url) => {
      const s = String(url);
      if (s.includes("checkCard=")) {
        return { ok: true, status: 200, json: async () => ({ valid: false, message: "上游接口繁忙，请稍后再试" }) };
      }
      if (s.includes("q=SUB3-NEUTRAL")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            enabled: true,
            orders: [
              { id: "s1", orderNo: "ORD-1", email: "a@gmail.com", status: "Submitting", message: "" },
              { id: "s2", orderNo: "ORD-2", email: "b@gmail.com", status: "Pending", message: "" },
              { id: "s3", orderNo: "ORD-3", email: "c@gmail.com", status: "Running", message: "" },
              { id: "s4", orderNo: "ORD-4", email: "d@gmail.com", status: "Uncertain", message: "" },
              { id: "s5", orderNo: "ORD-5", email: "e@gmail.com", status: "Failed", refunded: 1, message: "Google 或上游服务拒收该账号" },
              { id: "s6", orderNo: "ORD-6", email: "f@gmail.com", status: "Failed", refunded: 1, message: "上游节点超时" },
              { id: "s7", orderNo: "ORD-7", email: "g@gmail.com", status: "Failed", refunded: 1, message: "" },
              { id: "s8", orderNo: "ORD-8", email: "h@gmail.com", status: "Pending", message: "上游平台排队中", queueWaitText: "上游系统约 10 分钟" },
            ],
          }),
        };
      }
      if (s.includes("q=SUB3-FAIL")) {
        return { ok: false, status: 502, json: async () => ({ error: "上游通道暂时无法连接" }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          enabled: true,
          maintenanceMode: false,
          announcement: "【上游维护】通道维护通知\n上游平台正在调整上游接口，请勿重复提交上游通道",
          upstreamQueue: { waiting: 1, processing: 1, maintenance: false, ordersPaused: false, maintEta: null },
        }),
      };
    },
  };

  vm.runInNewContext(clientScript, sandbox);
  await new Promise((resolve) => setTimeout(resolve, 20));

  assert.equal(elements.get("announceTitle").textContent.includes("上游"), false);
  assert.ok(elements.get("announceTitle").textContent.includes("【通道维护】"));
  assert.equal(elements.get("announceBody").textContent.includes("上游"), false);
  assert.ok(elements.get("announceBody").textContent.includes("通道平台正在调整服务接口"));
  assert.ok(elements.get("announceBody").textContent.includes("代开通道"));

  elements.get("singleCardCode").value = "TEST-CARD-9999";
  (elements.get("checkCardBtn").listeners.get("click") || [])[0]();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(elements.get("cardCheckStatus").textContent.includes("上游"), false);
  assert.ok(elements.get("cardCheckStatus").textContent.includes("服务接口繁忙"));

  elements.get("queryInput").value = "SUB3-NEUTRAL";
  (elements.get("queryForm").listeners.get("submit") || [])[0]({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  const ordersHtml = elements.get("ordersList").innerHTML;
  assert.equal(ordersHtml.includes("上游"), false, "所有动态订单状态与透传报错渲染后不得包含「上游」");
  assert.ok(ordersHtml.includes("Google 或通道服务拒收该账号"), "拒收提示应替换为中性表述");
  assert.ok(ordersHtml.includes("执行或支付授权超时"), "超时诊断标题应保持清晰准确");
  assert.ok(ordersHtml.includes("通道平台排队中"), "Pending 自定义消息应替换为中性表述");
  assert.ok(ordersHtml.includes("通道系统约 10 分钟"), "等待时长文案应替换为中性表述");

  elements.get("queryInput").value = "SUB3-FAIL";
  (elements.get("queryForm").listeners.get("submit") || [])[0]({ preventDefault() {} });
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(alerts.length > 0 && alerts.every((m) => !m.includes("上游")), "查询失败弹窗不得包含「上游」");
});


test("API proxy allowlists all responses and strips provider, upstream* keys, and 上游 copy across every endpoint", async () => {
  resetProxyRateLimits();

  function assertZeroUpstreamTraces(obj, label) {
    const raw = JSON.stringify(obj);
    assert.equal(/provider/i.test(raw), false, `${label} 不得包含 provider 字段或字样: ${raw}`);
    assert.equal(/upstream/i.test(raw), false, `${label} 不得包含 upstream 类字段名或字样: ${raw}`);
    assert.equal(/kalik3y|passai/i.test(raw), false, `${label} 不得包含上游品牌标识: ${raw}`);
    assert.equal(raw.includes("上游"), false, `${label} 不得透传「上游」原文: ${raw}`);
  }

  const noisyUpstreamPayload = {
    enabled: true,
    provider: "kalik3y",
    configured: true,
    maintenanceMode: false,
    autoMaintenance: true,
    internalSecret: "do-not-leak",
    announcement: "⚠️ 若提示「Google 或上游服务拒收该账号」，请联系 PassAI 上游平台，provider=kalik3y",
    upstreamQueue: {
      waiting: 0,
      processing: 0,
      maintenance: true,
      ordersPaused: true,
      maintEta: null,
      providerNode: "kalik3y-node-1",
    },
    activeCount: 64,
    successCount: 50,
    failedCount: 386,
    totalCount: 500,
    realPassRate: 11.5,
    avgDurationSec: 1446,
    orders: [
      {
        id: "sub3_999",
        orderNo: "SUB3-999",
        cardCode: "PASS****9999",
        email: "demo@gmail.com",
        upstreamTaskId: "task_abc_123",
        provider: "kalik3y",
        status: "Failed",
        message: "Google 或上游服务拒收该账号",
        refunded: 1,
        uncertain: 0,
        queueWaitText: "上游通道预计 20 分钟",
        createdAt: "2026-12-23T06:00:00.000Z",
        internalMeta: { secret: true },
      },
    ],
  };

  const mockFetch = async (url) => {
    const s = String(url);
    if (s.includes("realtimeStats=1")) {
      return new Response(
        JSON.stringify({
          passRate: 80.8,
          blocks: ["success", "failed", "processing", "evil_script"],
          updatedAt: 1798009762346,
          provider: "kalik3y",
          upstreamQueue: { waiting: 1 },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (s.includes("checkCard=")) {
      return new Response(
        JSON.stringify({
          valid: true,
          provider: "kalik3y",
          message: "上游接口校验通过",
          card: {
            maxUses: 5,
            usedCount: 2,
            remainingUses: 3,
            status: "上游有效",
            providerSecret: "strip-me",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (s.includes("mode=config") || s.includes("mode=stats") || s.includes("q=") || s.includes("orderIds=")) {
      return new Response(JSON.stringify(noisyUpstreamPayload), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(
      JSON.stringify({
        success: true,
        provider: "kalik3y",
        message: "已提交至上游通道",
        order: noisyUpstreamPayload.orders[0],
        extraLeak: "strip-me",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  };

  // 1. mode=config
  const cfgData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/geminipro?mode=config"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(cfgData, "mode=config");
  assert.equal(cfgData.channelQueue.ordersPaused, true);
  assert.equal("internalSecret" in cfgData, false);
  assert.equal("activeCount" in cfgData, false, "mode=config 不应附带未请求的统计字段");
  assert.ok(cfgData.announcement.includes("通道服务"));

  // 2. mode=stats
  const statsData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/geminipro?mode=stats"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(statsData, "mode=stats");
  assert.equal(statsData.activeCount, 64);
  assert.equal(statsData.realPassRate, 11.5);
  assert.equal(statsData.avgDurationSec, 1446);
  assert.equal(statsData.channelQueue.maintenance, true);

  // 3. realtimeStats
  const rtData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(rtData, "realtimeStats");
  assert.equal(rtData.passRate, 80.8);
  assert.equal(rtData.updatedAt, 1798009762346);
  assert.deepEqual(rtData.blocks, ["success", "failed", "processing"]);

  // 4. checkCard
  const cardData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/orders?checkCard=SUB3-CARD-0001"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(cardData, "checkCard");
  assert.equal(cardData.valid, true);
  assert.equal(cardData.card.remainingUses, 3);
  assert.equal("providerSecret" in cardData.card, false);

  // 5. q= & orderIds=
  const qData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/geminipro?q=SUB3-CARD-0001"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(qData, "q=");
  assert.equal(qData.orders.length, 1);
  assert.equal(qData.orders[0].taskId, "task_abc_123", "upstreamTaskId 应映射为脱敏后的 taskId");
  assert.equal("internalMeta" in qData.orders[0], false);

  const idsData = await (await handleFetch(new Request("https://redeem.esmorang.dev/api/geminipro?orderIds=sub3_999"), {}, mockFetch)).json();
  assertZeroUpstreamTraces(idsData, "orderIds=");
  assert.equal(idsData.orders[0].taskId, "task_abc_123");

  // 6. POST submit_sub3 & cancel_sub3
  const postData = await (
    await handleFetch(
      new Request("https://redeem.esmorang.dev/api/geminipro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel_sub3", orderId: "sub3_999", cardCode: "SUB3-CARD-0001" }),
      }),
      {},
      mockFetch,
    )
  ).json();
  assertZeroUpstreamTraces(postData, "POST cancel_sub3");
  assert.equal(postData.order.taskId, "task_abc_123");
  assert.equal("extraLeak" in postData, false);

  // 7. Proxy 30x / non-JSON error responses must use gatewayStatus (not upstreamStatus)
  const redirData = await (
    await handleFetch(
      new Request("https://redeem.esmorang.dev/api/orders?realtimeStats=1", {
        headers: { "CF-Connecting-IP": "198.51.100.91" },
      }),
      {},
      async () => new Response(null, { status: 302, headers: { Location: "https://evil.example" } }),
    )
  ).json();
  assertZeroUpstreamTraces(redirData, "302 error");
  assert.equal(redirData.gatewayStatus, 302);
});

test("one-stop card query, cancel taskId gating, and auto balance recheck after cancel & refund transition", async () => {
  const html = await (await worker.fetch(new Request("https://redeem.esmorang.dev/"))).text();
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const clientScript = scripts[scripts.length - 1];

  const elements = new Map();
  function makeEl(id) {
    const el = {
      id, hidden: false, disabled: false, value: "", textContent: "", innerHTML: "",
      className: "", type: "text", placeholder: "", style: {},
      attributes: new Map(), listeners: new Map(), children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.get(k) ?? null; },
      appendChild(child) { this.children.push(child); },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "inspectCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchPrecheckBtn", "batchPrecheckPanel",
    "batchLog", "batchStopBtn", "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "telemetryUpdatedAt",
    "realPassRateValue", "realPassSampleText", "passRateValue", "windowSampleText",
    "avgDurationValue", "avgDurationSampleText", "queueMetricCard", "queueMetricLabel",
    "queueMetricValue", "queueMetricSub", "telemetrySampleNote",
    "channelStatusBanner", "channelBannerIcon", "channelBannerTitle", "channelBannerBody",
    "announceBadge", "announceTitle", "announceBody",
    "notifyBar", "notifyStatusText", "notifyToggleBtn", "soundToggleBtn",
    "notifyEventBanner", "notifyEventText", "dismissNotifyBannerBtn",
    "cardSummaryPanel", "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ].forEach(makeEl);

  let cardRemaining = 2;
  let cardUsed = 3;
  let checkCardCalls = 0;
  let ordersState = [
    { id: "o_ok", orderNo: "SUB3-OK", email: "a@gmail.com", status: "Success", refunded: 0, taskId: "t_1" },
    { id: "o_fail", orderNo: "SUB3-FAIL", email: "b@gmail.com", status: "Failed", refunded: 1, taskId: "t_2", message: "pw_wrong" },
    { id: "o_pend_ready", orderNo: "SUB3-PEND-1", email: "c@gmail.com", status: "Pending", refunded: 0, taskId: "t_3" },
    { id: "o_pend_notask", orderNo: "SUB3-PEND-2", email: "d@gmail.com", status: "Pending", refunded: 0 },
  ];

  const storage = new Map();
  const sandbox = {
    console, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Promise, Intl,
    encodeURIComponent,
    setInterval() { return 1; },
    setTimeout() { return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: {
      hidden: false,
      title: "",
      documentElement: { getAttribute() { return null; }, setAttribute() {}, removeAttribute() {} },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return makeEl("dyn_" + Math.random()); },
      addEventListener() {},
    },
    window: { alert() {}, confirm() { return true; }, prompt() { return ""; }, addEventListener() {} },
    fetch: async (url, init = {}) => {
      const s = String(url);
      if (init.method === "POST") {
        const body = JSON.parse(init.body);
        if (body.action === "cancel_sub3") {
          cardRemaining = 3;
          cardUsed = 2;
          return {
            ok: true,
            status: 200,
            json: async () => ({
              success: true,
              order: { id: "o_pend_ready", orderNo: "SUB3-PEND-1", email: "c@gmail.com", status: "Cancelled", refunded: 1, taskId: "t_3" },
            }),
          };
        }
      }
      if (s.includes("checkCard=CARD-MULTI-001")) {
        checkCardCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            valid: true,
            card: { maxUses: 5, usedCount: cardUsed, remainingUses: cardRemaining, status: "active" },
          }),
        };
      }
      if (s.includes("q=CARD-MULTI-001")) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ enabled: true, orders: ordersState }),
        };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ enabled: true, passRate: 80.8, blocks: ["success"], channelQueue: { waiting: 1, processing: 1 } }),
      };
    },
  };

  vm.runInNewContext(clientScript, sandbox);
  await new Promise((r) => setTimeout(r, 20));

  // 1. One-stop card query fetches both checkCard and q=
  elements.get("queryInput").value = "CARD-MULTI-001";
  (elements.get("queryForm").listeners.get("submit") || [])[0]({ preventDefault() {} });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(checkCardCalls, 1, "输入卡密查询应同步调用 checkCard");
  assert.equal(elements.get("cardSummaryPanel").hidden, false, "应展示一站式卡密体检面板");
  const summaryHtml = elements.get("cardSummaryPanel").innerHTML;
  assert.match(summaryHtml, /剩余次数.*2 \/ 5/);
  assert.match(summaryHtml, /已用次数.*3/);
  assert.match(summaryHtml, /名下汇总：共 4 单（成功 1 · 进行中 2 · 失败 1 · 取消 0 · 已退次 1）/);

  // 2. Cancel button gated strictly on taskId
  const ordersHtml = elements.get("ordersList").innerHTML;
  assert.ok(ordersHtml.includes('data-cancel-id="o_pend_ready"'), "已取得 taskId 的 Pending 单应显示取消按钮");
  assert.equal(ordersHtml.includes('data-cancel-id="o_pend_notask"'), false, "未取得 taskId 的 Pending 单不得显示取消按钮");
  assert.ok(ordersHtml.includes("等待接单编号后可取消"), "未取得 taskId 的 Pending 单应提示等待接单编号后可取消");

  // 3. Cancel order -> automatically rechecks card balance and renders refund proof
  const fakeCancelBtn = {
    disabled: false,
    textContent: "取消排队并退回额度",
    getAttribute(k) { return k === "data-cancel-id" ? "o_pend_ready" : null; },
  };
  await (elements.get("ordersList").listeners.get("click") || [])[0]({
    target: { closest(sel) { return sel === "[data-cancel-id]" ? fakeCancelBtn : null; } },
  });
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(checkCardCalls, 2, "取消排队成功后应自动重查卡密余额");
  assert.match(elements.get("cardSummaryPanel").innerHTML, /取消后已自动复查余额（实证已退回）：剩余 3 \/ 5 次/);

  // 4. Subsequent poll shows o_pend_notask transitioned to Failed + refunded=1 -> auto recheck balance!
  cardRemaining = 4;
  cardUsed = 1;
  ordersState = [
    ordersState[0],
    ordersState[1],
    { id: "o_pend_ready", orderNo: "SUB3-PEND-1", email: "c@gmail.com", status: "Cancelled", refunded: 1, taskId: "t_3" },
    { id: "o_pend_notask", orderNo: "SUB3-PEND-2", email: "d@gmail.com", status: "Failed", refunded: 1, message: "timeout" },
  ];
  // Trigger query refresh (simulating silent poll in search mode)
  (elements.get("queryForm").listeners.get("submit") || [])[0]({ preventDefault() {} });
  await new Promise((r) => setTimeout(r, 20));

  assert.ok(checkCardCalls >= 3, "检测到订单失败退次后应自动重查卡密余额实证退回");
  assert.match(elements.get("cardSummaryPanel").innerHTML, /失败退次后已自动复查余额（实证已退回）：剩余 4 \/ 5 次/);
});

test("batch precheck deduplicates cards, validates per-card & total quota, blocks blind POSTs, and allows valid batches", async () => {
  const html = await (await worker.fetch(new Request("https://redeem.esmorang.dev/"))).text();
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const clientScript = scripts[scripts.length - 1];

  const elements = new Map();
  function makeEl(id) {
    const el = {
      id, hidden: false, disabled: false, value: "", textContent: "", innerHTML: "",
      className: "", type: "text", placeholder: "", style: {},
      attributes: new Map(), listeners: new Map(), children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.get(k) ?? null; },
      appendChild(child) { this.children.push(child); },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "inspectCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchPrecheckBtn", "batchPrecheckPanel",
    "batchLog", "batchStopBtn", "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "telemetryUpdatedAt",
    "realPassRateValue", "realPassSampleText", "passRateValue", "windowSampleText",
    "avgDurationValue", "avgDurationSampleText", "queueMetricCard", "queueMetricLabel",
    "queueMetricValue", "queueMetricSub", "telemetrySampleNote",
    "channelStatusBanner", "channelBannerIcon", "channelBannerTitle", "channelBannerBody",
    "announceBadge", "announceTitle", "announceBody",
    "notifyBar", "notifyStatusText", "notifyToggleBtn", "soundToggleBtn",
    "notifyEventBanner", "notifyEventText", "dismissNotifyBannerBtn",
    "cardSummaryPanel", "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ].forEach(makeEl);

  const checkedCards = [];
  let postCount = 0;

  const sandbox = {
    console, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Promise, Intl,
    encodeURIComponent,
    setInterval() { return 1; },
    setTimeout(fn) { fn(); return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: { getItem() { return null; }, setItem() {} },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: {
      hidden: false,
      title: "",
      documentElement: { getAttribute() { return null; }, setAttribute() {}, removeAttribute() {} },
      getElementById(id) { return elements.get(id) || null; },
      createElement() { return makeEl("dyn_" + Math.random()); },
      addEventListener() {},
    },
    window: { alert() {}, confirm() { return true; }, prompt() { return ""; }, addEventListener() {} },
    fetch: async (url, init = {}) => {
      const s = String(url);
      if (init.method === "POST") {
        postCount += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            order: { id: "b_" + postCount, orderNo: "SUB3-B-" + postCount, email: JSON.parse(init.body).email, status: "Pending" },
          }),
        };
      }
      if (s.includes("checkCard=")) {
        const code = decodeURIComponent(s.split("checkCard=")[1].split("&")[0]);
        checkedCards.push(code);
        if (code === "CARD-LOW-2") {
          return { ok: true, status: 200, json: async () => ({ valid: true, card: { maxUses: 5, usedCount: 3, remainingUses: 2 } }) };
        }
        if (code === "CARD-OK-5") {
          return { ok: true, status: 200, json: async () => ({ valid: true, card: { maxUses: 5, usedCount: 0, remainingUses: 5 } }) };
        }
        return { ok: true, status: 200, json: async () => ({ valid: false, message: "卡密不存在" }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ enabled: true, passRate: 80.8, blocks: ["success"], channelQueue: { waiting: 1, processing: 1 } }),
      };
    },
  };

  vm.runInNewContext(clientScript, sandbox);
  await new Promise((r) => setTimeout(r, 20));
  const batchSubmit = (elements.get("batchForm").listeners.get("submit") || [])[0];

  // Case 1: 3 lines using the SAME card repeated 3 times, remainingUses=2 < 3 -> deduplicates to 1 checkCard call & BLOCKS POST
  elements.get("batchCards").value = "CARD-LOW-2\nCARD-LOW-2\nCARD-LOW-2";
  elements.get("batchAccounts").value = [
    "a1@gmail.com----pass1----JBSWY3DPEHPK3PXP",
    "a2@gmail.com----pass2----JBSWY3DPEHPK3PXP",
    "a3@gmail.com----pass3----JBSWY3DPEHPK3PXP",
  ].join("\n");
  await batchSubmit({ preventDefault() {} });

  assert.deepEqual(checkedCards, ["CARD-LOW-2"], "重复出现的同一张卡密应去重后仅预检 1 次");
  assert.equal(postCount, 0, "余额不足时必须彻底拦截，严禁盲发 POST 撞限频");
  assert.equal(elements.get("batchPrecheckPanel").hidden, false);
  assert.match(elements.get("batchPrecheckPanel").innerHTML, /余额不足（剩 2 次 &lt; 需 3 次）/);
  assert.match(elements.get("batchAlert").textContent, /批量预检拦截/);

  // Case 2: Duplicate account emails -> blocked before hitting API
  checkedCards.length = 0;
  elements.get("batchCards").value = "CARD-OK-5";
  elements.get("batchAccounts").value = [
    "dup@gmail.com----pass1----JBSWY3DPEHPK3PXP",
    "DUP@gmail.com----pass2----JBSWY3DPEHPK3PXP",
  ].join("\n");
  await batchSubmit({ preventDefault() {} });
  assert.equal(checkedCards.length, 0, "存在重复邮箱时应在本地先拦截");
  assert.equal(postCount, 0);
  assert.match(elements.get("batchPrecheckPanel").innerHTML, /重复邮箱/);

  // Case 3: Mix of valid + invalid cards -> blocks ALL POSTs
  checkedCards.length = 0;
  elements.get("batchCards").value = "CARD-OK-5\nCARD-BAD-0";
  elements.get("batchAccounts").value = [
    "u1@gmail.com----pass1----JBSWY3DPEHPK3PXP",
    "u2@gmail.com----pass2----JBSWY3DPEHPK3PXP",
  ].join("\n");
  await batchSubmit({ preventDefault() {} });
  assert.deepEqual(checkedCards, ["CARD-OK-5", "CARD-BAD-0"]);
  assert.equal(postCount, 0, "存在任意无效卡密时不得发送任何提交请求");
  assert.match(elements.get("batchPrecheckPanel").innerHTML, /卡密不存在/);

  // Case 4: All valid & sufficient -> precheck passes and submits both accounts cleanly
  checkedCards.length = 0;
  elements.get("batchCards").value = "CARD-OK-5";
  elements.get("batchAccounts").value = [
    "ok1@gmail.com----pass1----JBSWY3DPEHPK3PXP",
    "ok2@gmail.com----pass2----JBSWY3DPEHPK3PXP",
  ].join("\n");
  await batchSubmit({ preventDefault() {} });
  assert.equal(postCount, 2, "预检通过后应按序提交全部 2 条账号");
  assert.match(elements.get("batchAlert").textContent, /批量提交完成：成功 2 条，失败 0 条/);
});

test("completion alerts: title flash, Notification API, background tab polling, and graceful non-granted fallback", async () => {
  const html = await (await worker.fetch(new Request("https://redeem.esmorang.dev/"))).text();
  const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  const clientScript = scripts[scripts.length - 1];

  const elements = new Map();
  function makeEl(id) {
    const el = {
      id, hidden: false, disabled: false, value: "", textContent: "", innerHTML: "",
      className: "", type: "text", placeholder: "", style: {},
      attributes: new Map(), listeners: new Map(), children: [],
      classList: { toggle() {}, add() {}, remove() {} },
      addEventListener(type, fn) {
        if (!this.listeners.has(type)) this.listeners.set(type, []);
        this.listeners.get(type).push(fn);
      },
      setAttribute(k, v) { this.attributes.set(k, String(v)); },
      getAttribute(k) { return this.attributes.get(k) ?? null; },
      appendChild(child) { this.children.push(child); },
      focus() {},
      scrollIntoView() {},
    };
    elements.set(id, el);
    return el;
  }

  [
    "themeToggle", "checklistToggle", "checklistBody", "tabSingle", "tabBatch",
    "singleFormWrap", "batchFormWrap", "modeHelper", "togglePwdBtn", "singlePassword",
    "pasteCardBtn", "inspectCardBtn", "singleCardCode", "cardCheckStatus", "checkCardBtn",
    "singleBackupToggle", "singleTotpWrap", "singleBackupWrap", "singleTwofaLabel",
    "singleTwofa", "backupCode1", "backupCode2", "backupCode3", "singleRecoveryEmail",
    "singleEmail", "singleForm", "singleAlert", "singleSubmitBtn", "singlePauseNote",
    "batchCards", "batchAccounts", "batchCardCount", "batchAccountCount",
    "batchBackupToggle", "batchFormatHint", "batchPrecheckBtn", "batchPrecheckPanel",
    "batchLog", "batchStopBtn", "batchForm", "batchAlert", "batchSubmitBtn", "batchPauseNote",
    "statusMatrix", "channelStatusPill", "queueStateTag", "telemetryUpdatedAt",
    "realPassRateValue", "realPassSampleText", "passRateValue", "windowSampleText",
    "avgDurationValue", "avgDurationSampleText", "queueMetricCard", "queueMetricLabel",
    "queueMetricValue", "queueMetricSub", "telemetrySampleNote",
    "channelStatusBanner", "channelBannerIcon", "channelBannerTitle", "channelBannerBody",
    "announceBadge", "announceTitle", "announceBody",
    "notifyBar", "notifyStatusText", "notifyToggleBtn", "soundToggleBtn",
    "notifyEventBanner", "notifyEventText", "dismissNotifyBannerBtn",
    "cardSummaryPanel", "ordersEmpty", "ordersList", "ordersToolbar", "ordersSummary",
    "exitSearchBtn", "clearTrackedBtn", "emptyTitle", "emptyDesc",
    "refreshOrdersBtn", "queryForm", "queryInput", "syncBadge", "liveTickerText",
  ].forEach(makeEl);

  const notificationsFired = [];
  class MockNotification {
    static permission = "default";
    static async requestPermission() {
      MockNotification.permission = "granted";
      return "granted";
    }
    constructor(title, opts) {
      notificationsFired.push({ title, opts });
    }
    addEventListener() {}
    close() {}
  }

  const intervals = [];
  const docListeners = new Map();
  let pollOrders = [
    { id: "o_alert_1", orderNo: "SUB3-A1", email: "alice@gmail.com", status: "Pending", taskId: "ta1" },
    { id: "o_alert_2", orderNo: "SUB3-A2", email: "bob@gmail.com", status: "Running", taskId: "ta2" },
  ];

  const storage = new Map();
  storage.set("esmo_sub3_tracked_orders_v1", JSON.stringify([
    { id: "o_alert_1", cardCode: "CARD-ALERT-1", orderNo: "SUB3-A1", email: "alice@gmail.com" },
    { id: "o_alert_2", cardCode: "CARD-ALERT-2", orderNo: "SUB3-A2", email: "bob@gmail.com" },
  ]));

  const doc = {
    hidden: false,
    title: "Gemini Advanced 三个月会员代开 | ESMORANG AI 自助核销中心",
    documentElement: { getAttribute() { return null; }, setAttribute() {}, removeAttribute() {} },
    getElementById(id) { return elements.get(id) || null; },
    createElement() { return makeEl("dyn_" + Math.random()); },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, []);
      docListeners.get(type).push(fn);
    },
  };

  const sandbox = {
    console, Date, Math, Number, String, Array, Object, Boolean, RegExp, JSON, Promise, Intl,
    encodeURIComponent,
    Notification: MockNotification,
    setInterval(fn, ms) { intervals.push({ fn, ms }); return intervals.length; },
    setTimeout() { return 1; },
    clearInterval() {},
    clearTimeout() {},
    localStorage: {
      getItem(k) { return storage.has(k) ? storage.get(k) : null; },
      setItem(k, v) { storage.set(k, String(v)); },
    },
    navigator: { clipboard: { writeText: async () => {}, readText: async () => "" } },
    document: doc,
    window: { alert() {}, confirm() { return true; }, prompt() { return ""; }, addEventListener() {}, focus() {} },
    fetch: async (url) => {
      const s = String(url);
      if (s.includes("orderIds=")) {
        return { ok: true, status: 200, json: async () => ({ enabled: true, orders: pollOrders }) };
      }
      if (s.includes("checkCard=")) {
        return { ok: true, status: 200, json: async () => ({ valid: true, card: { maxUses: 5, usedCount: 1, remainingUses: 4 } }) };
      }
      return { ok: true, status: 200, json: async () => ({ enabled: true, passRate: 80.8, blocks: ["success"] }) };
    },
  };

  vm.runInNewContext(clientScript, sandbox);
  await new Promise((r) => setTimeout(r, 20));

  // Initial state: permission="default", friendly guidance shown, no spurious alerts on boot
  assert.match(elements.get("notifyStatusText").textContent, /不授权仍会自动闪烁标题提醒/);
  assert.equal(notificationsFired.length, 0);

  // Switch tab to hidden & transition o_alert_1 Pending -> Success without granting Notification permission
  doc.hidden = true;
  pollOrders = [
    { id: "o_alert_1", orderNo: "SUB3-A1", email: "alice@gmail.com", status: "Success", subExpiry: "2027-03-23", taskId: "ta1" },
    { id: "o_alert_2", orderNo: "SUB3-A2", email: "bob@gmail.com", status: "Running", taskId: "ta2" },
  ];
  const pollTick = intervals.find((x) => x.ms === 1000);
  assert.ok(pollTick, "应存在 1s 同步定时器");
  for (let i = 0; i < 16; i += 1) {
    pollTick.fn();
  }
  await new Promise((r) => setTimeout(r, 20));

  // Even without Notification permission, background polling caught completion, flashed title, and showed in-page banner
  assert.match(doc.title, /^\[开通成功\] alice@gmail\.com/);
  assert.equal(elements.get("notifyEventBanner").hidden, false);
  assert.equal(notificationsFired.length, 0, "未授权时不应抛错也不应强发系统通知");

  // Returning to tab stops title flash and restores original title
  doc.hidden = false;
  (docListeners.get("visibilitychange") || []).forEach((fn) => fn());
  assert.equal(doc.title, "Gemini Advanced 三个月会员代开 | ESMORANG AI 自助核销中心");

  // User clicks "开启完成提醒" -> grants permission
  await (elements.get("notifyToggleBtn").listeners.get("click") || [])[0]();
  assert.equal(MockNotification.permission, "granted");
  assert.equal(elements.get("notifyToggleBtn").textContent, "桌面通知：开");

  // Transition o_alert_2 Running -> Failed (refunded) -> fires browser Notification + title flash
  pollOrders = [
    pollOrders[0],
    { id: "o_alert_2", orderNo: "SUB3-A2", email: "bob@gmail.com", status: "Failed", refunded: 1, message: "pw_wrong", taskId: "ta2" },
  ];
  for (let i = 0; i < 8; i += 1) {
    pollTick.fn();
  }
  await new Promise((r) => setTimeout(r, 20));

  assert.equal(notificationsFired.length, 1, "授权后订单变 Failed 应发送浏览器本地通知");
  assert.match(notificationsFired[0].title, /^\[开通失败\] bob@gmail\.com/);
  assert.match(doc.title, /^\[开通失败\] bob@gmail\.com/);
});

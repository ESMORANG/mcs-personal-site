import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import worker, {
  KbViewsDO,
  detectBotOrPrefetch,
  extractUaFamily,
  normalizeRateLimitIp,
} from "../worker/kb-views/src/index.js";
import { VALID_SLUGS } from "../worker/kb-views/src/valid-slugs.js";
import { HISTORICAL_BACKFILL } from "../worker/kb-views/scripts/backfill-views.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readUtf8 = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

function createMockSqlStorage() {
  const articleViews = new Map();
  const viewDedupe = new Map();
  const slugIpDedupe = new Map();
  const ipRateLimit = new Map();
  const viewBackfills = new Map();

  return {
    exec(query, ...params) {
      const q = query.replace(/\s+/g, " ").trim();
      if (q.startsWith("CREATE TABLE") || q.startsWith("CREATE INDEX")) {
        return { toArray: () => [] };
      }
      if (q === "SELECT slug, views FROM article_views") {
        return {
          toArray: () =>
            Array.from(articleViews.entries()).map(([slug, rec]) => ({
              slug,
              views: rec.views,
            })),
        };
      }
      if (q === "SELECT views FROM article_views WHERE slug = ?") {
        const rec = articleViews.get(params[0]);
        return { toArray: () => (rec ? [{ views: rec.views }] : []) };
      }
      if (q === "DELETE FROM view_dedupe WHERE expires_at <= ?") {
        const now = params[0];
        for (const [k, exp] of viewDedupe.entries()) {
          if (exp <= now) viewDedupe.delete(k);
        }
        return { toArray: () => [] };
      }
      if (q === "DELETE FROM slug_ip_dedupe WHERE expires_at <= ?") {
        const now = params[0];
        for (const [k, rec] of slugIpDedupe.entries()) {
          if (rec.expiresAt <= now) slugIpDedupe.delete(k);
        }
        return { toArray: () => [] };
      }
      if (q.startsWith("SELECT count FROM slug_ip_dedupe WHERE slug = ? AND ip_hash = ? AND expires_at > ?")) {
        const key = `${params[0]}|${params[1]}`;
        const rec = slugIpDedupe.get(key);
        return { toArray: () => (rec && rec.expiresAt > params[2] ? [{ count: rec.count }] : []) };
      }
      if (q.startsWith("INSERT INTO slug_ip_dedupe")) {
        const key = `${params[0]}|${params[1]}`;
        const prev = slugIpDedupe.get(key);
        slugIpDedupe.set(key, { count: (prev ? prev.count : 0) + 1, expiresAt: params[2] });
        return { toArray: () => [] };
      }
      if (q.startsWith("DELETE FROM ip_rate_limit WHERE")) {
        const [min10m, min1h] = params;
        for (const [k] of ipRateLimit.entries()) {
          const [, winType, bucketStr] = k.split("|");
          const b = Number(bucketStr);
          if ((winType === "10m" && b < min10m) || (winType === "1h" && b < min1h)) {
            ipRateLimit.delete(k);
          }
        }
        return { toArray: () => [] };
      }
      if (q.startsWith("SELECT count FROM ip_rate_limit WHERE ip_hash = ? AND window_type = '10m'")) {
        const key = `${params[0]}|10m|${params[1]}`;
        const val = ipRateLimit.get(key);
        return { toArray: () => (val !== undefined ? [{ count: val }] : []) };
      }
      if (q.startsWith("SELECT count FROM ip_rate_limit WHERE ip_hash = ? AND window_type = '1h'")) {
        const key = `${params[0]}|1h|${params[1]}`;
        const val = ipRateLimit.get(key);
        return { toArray: () => (val !== undefined ? [{ count: val }] : []) };
      }
      if (q.startsWith("INSERT INTO ip_rate_limit (ip_hash, window_type, bucket, count) VALUES (?, '10m'")) {
        const key = `${params[0]}|10m|${params[1]}`;
        ipRateLimit.set(key, (ipRateLimit.get(key) || 0) + 1);
        return { toArray: () => [] };
      }
      if (q.startsWith("INSERT INTO ip_rate_limit (ip_hash, window_type, bucket, count) VALUES (?, '1h'")) {
        const key = `${params[0]}|1h|${params[1]}`;
        ipRateLimit.set(key, (ipRateLimit.get(key) || 0) + 1);
        return { toArray: () => [] };
      }
      if (q.startsWith("SELECT expires_at FROM view_dedupe WHERE slug = ? AND visitor_hash = ? AND expires_at > ?")) {
        const key = `${params[0]}|${params[1]}`;
        const exp = viewDedupe.get(key);
        return { toArray: () => (exp && exp > params[2] ? [{ expires_at: exp }] : []) };
      }
      if (q.startsWith("INSERT INTO view_dedupe")) {
        const key = `${params[0]}|${params[1]}`;
        viewDedupe.set(key, params[2]);
        return { toArray: () => [] };
      }
      if (q.startsWith("SELECT batch_id, applied_at, total_added FROM view_backfills WHERE batch_id = ?")) {
        const rec = viewBackfills.get(params[0]);
        return { toArray: () => (rec ? [rec] : []) };
      }
      if (q.startsWith("INSERT INTO view_backfills")) {
        const [batchId, appliedAt, totalAdded, payloadJson] = params;
        viewBackfills.set(batchId, {
          batch_id: batchId,
          applied_at: appliedAt,
          total_added: totalAdded,
          payload_json: payloadJson,
        });
        return { toArray: () => [] };
      }
      if (q.startsWith("INSERT INTO article_views (slug, views, updated_at) VALUES (?, ?, ?)")) {
        const [slug, delta, now] = params;
        const prev = articleViews.get(slug);
        articleViews.set(slug, { views: (prev ? prev.views : 0) + delta, updated_at: now });
        return { toArray: () => [] };
      }
      if (q.startsWith("INSERT INTO article_views")) {
        const [slug, now] = params;
        const prev = articleViews.get(slug);
        articleViews.set(slug, { views: (prev ? prev.views : 0) + 1, updated_at: now });
        return { toArray: () => [] };
      }
      throw new Error(`Unhandled mock SQL: ${q}`);
    },
  };
}

function createWorkerEnv(overrides = {}) {
  const sql = createMockSqlStorage();
  const env = {
    ALLOWED_ORIGINS: "https://esmorang.dev,https://www.esmorang.dev",
    HASH_SALT: "test-salt-only",
    DEDUPE_WINDOW_SECONDS: "21600",
    MAX_COUNTED_PER_IP_HOUR: "15",
    MAX_POSTS_PER_IP_TEN_MIN: "30",
    ...overrides,
  };
  const doInstance = new KbViewsDO({ storage: { sql } }, env);
  env.KB_VIEWS = {
    idFromName: (name) => name,
    get: () => ({
      fetch: (input, init) =>
        doInstance.fetch(input instanceof Request ? input : new Request(input, init)),
    }),
  };
  return env;
}

function makeViewPost(slug, { ip = "203.0.113.10", ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36", origin = "https://esmorang.dev", referer = `https://esmorang.dev/kb/${slug}.html`, headerVal = "1", dwellMs = 3200, extraHeaders = {} } = {}) {
  const headers = {
    "Content-Type": "application/json",
    "CF-Connecting-IP": ip,
    "User-Agent": ua,
    "Accept-Language": "zh-CN,zh;q=0.9",
    "Sec-Fetch-Mode": "cors",
    ...extraHeaders,
  };
  if (origin !== null) headers.Origin = origin;
  if (referer !== null) headers.Referer = referer;
  if (headerVal !== null) headers["X-KB-View"] = headerVal;
  return new Request(`https://kb-api.esmorang.dev/api/views/${slug}`, {
    method: "POST",
    headers,
    body: JSON.stringify({ dwellMs }),
  });
}

test("知识宝库阅读量 Worker：真实计次、6小时去重、IPv6 /64 归一、防机器人与防刷限流回归", async () => {
  const env = createWorkerEnv({ MAX_COUNTED_PER_IP_HOUR: "3", MAX_POSTS_PER_IP_TEN_MIN: "6" });

  // 1. Health & initial zero views
  const healthRes = await worker.fetch(new Request("https://kb-api.esmorang.dev/api/health"), env);
  assert.equal(healthRes.status, 200);
  assert.ok((healthRes.headers.get("Strict-Transport-Security") || "").includes("max-age=31536000"));
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.slugCount, VALID_SLUGS.length);

  // 2. Real reader counts once
  const firstRes = await worker.fetch(makeViewPost("ai-knowledge-base"), env);
  assert.equal(firstRes.status, 200);
  const first = await firstRes.json();
  assert.equal(first.counted, true);
  assert.equal(first.views, 1);

  // 3. Same reader refresh within 6h is deduped (count stays 1)
  const dupRes = await worker.fetch(makeViewPost("ai-knowledge-base"), env);
  assert.equal(dupRes.status, 200);
  const dup = await dupRes.json();
  assert.equal(dup.counted, false);
  assert.equal(dup.deduped, true);
  assert.equal(dup.views, 1);

  // 4. IPv6 /64 rotation on same prefix is deduped
  assert.equal(
    normalizeRateLimitIp("2001:db8:abcd:12::1"),
    normalizeRateLimitIp("2001:db8:abcd:12:ffff:9999:8888:7777")
  );
  const v6a = await (await worker.fetch(makeViewPost("campus-autologin", { ip: "2001:db8:abcd:12::1" }), env)).json();
  const v6b = await (await worker.fetch(makeViewPost("campus-autologin", { ip: "2001:db8:abcd:12::99" }), env)).json();
  assert.equal(v6a.counted, true);
  assert.equal(v6b.counted, false);
  assert.equal(v6b.deduped, true);

  // 5. Bots, curl, headless, prefetch, short dwell, bad origin, missing header, unknown slug all rejected
  for (const botUa of [
    "curl/8.7.1",
    "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 HeadlessChrome/131.0.0.0 Safari/537.36",
    "python-requests/2.32.3",
  ]) {
    const res = await worker.fetch(makeViewPost("github-student-site", { ip: "198.51.100.2", ua: botUa }), env);
    assert.equal(res.status, 403, `Bot UA should be rejected: ${botUa}`);
  }

  const prefetchRes = await worker.fetch(
    makeViewPost("github-student-site", {
      ip: "198.51.100.3",
      extraHeaders: { "Sec-Purpose": "prefetch" },
    }),
    env
  );
  assert.equal(prefetchRes.status, 403);

  const foreignOriginRes = await worker.fetch(
    makeViewPost("github-student-site", { ip: "198.51.100.4", origin: "https://evil.example" }),
    env
  );
  assert.equal(foreignOriginRes.status, 403);

  const noHeaderRes = await worker.fetch(
    makeViewPost("github-student-site", { ip: "198.51.100.5", headerVal: null }),
    env
  );
  assert.equal(noHeaderRes.status, 403);

  const shortDwellRes = await worker.fetch(
    makeViewPost("github-student-site", { ip: "198.51.100.6", dwellMs: 800 }),
    env
  );
  assert.equal(shortDwellRes.status, 400);

  const badSlugRes = await worker.fetch(makeViewPost("fake-nonexistent-post", { ip: "198.51.100.7" }), env);
  assert.equal(badSlugRes.status, 404);

  // 6. Hourly IP cap blocks UA-rotation spam across multiple articles
  const spamIp = "198.51.100.88";
  const uas = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/131.0.0.0",
  ];
  const slugs = ["github-student-site", "chatgpt-plus-guide", "agent-hub-architecture", "academic-report-deai-guide"];
  for (let i = 0; i < 3; i++) {
    const r = await worker.fetch(makeViewPost(slugs[i], { ip: spamIp, ua: uas[i] }), env);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).counted, true);
  }
  const cappedRes = await worker.fetch(makeViewPost(slugs[3], { ip: spamIp, ua: uas[3] }), env);
  assert.equal(cappedRes.status, 429);
  const capped = await cappedRes.json();
  assert.equal(capped.rateLimited, true);
  assert.equal(capped.counted, false);

  // 7. Popular ranking sorts highest viewed slug first
  const secondReader = await worker.fetch(
    makeViewPost("ai-knowledge-base", {
      ip: "203.0.113.55",
      ua: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1",
    }),
    env
  );
  assert.equal((await secondReader.json()).views, 2);

  const listRes = await worker.fetch(
    new Request("https://kb-api.esmorang.dev/api/views", {
      headers: { Origin: "https://esmorang.dev" },
    }),
    env
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.headers.get("Access-Control-Allow-Origin"), "https://esmorang.dev");
  const listData = await listRes.json();
  assert.equal(listData.popular[0].slug, "ai-knowledge-base");
  assert.equal(listData.popular[0].views, 2);
  assert.equal(listData.views["academic-report-deai-guide"], 0);
  assert.equal(extractUaFamily("Mozilla/5.0 (Macintosh; Intel Mac OS X) Chrome/131.0"), "mac:chrome");
  assert.equal(detectBotOrPrefetch(new Request("https://kb-api.esmorang.dev/", { headers: { "User-Agent": "curl/8.7" } })).blocked, true);

  // 8. Anti-pumping hardening: rotating Accept-Language cannot bypass dedupe, and rotating UA on one slug is capped at 2 per IP/64
  const pumpEnv = createWorkerEnv({ MAX_COUNTED_PER_IP_HOUR: "15", MAX_POSTS_PER_IP_TEN_MIN: "30" });
  const pumpIp = "198.51.100.200";
  const lang1 = await (await worker.fetch(makeViewPost("welcome-and-roadmap", { ip: pumpIp, extraHeaders: { "Accept-Language": "en-US" } }), pumpEnv)).json();
  const lang2 = await (await worker.fetch(makeViewPost("welcome-and-roadmap", { ip: pumpIp, extraHeaders: { "Accept-Language": "fr-FR" } }), pumpEnv)).json();
  assert.equal(lang1.counted, true);
  assert.equal(lang2.counted, false, "rotating Accept-Language must not bypass 6h dedupe");
  assert.equal(lang2.deduped, true);

  // Second distinct browser/OS on same NAT counts once (cap=2), third distinct browser on same slug from same IP is deduped
  const nat2 = await (await worker.fetch(makeViewPost("welcome-and-roadmap", { ip: pumpIp, ua: uas[1] }), pumpEnv)).json();
  const nat3 = await (await worker.fetch(makeViewPost("welcome-and-roadmap", { ip: pumpIp, ua: uas[2] }), pumpEnv)).json();
  assert.equal(nat2.counted, true, "second distinct device behind NAT should count");
  assert.equal(nat3.counted, false, "third distinct UA from same IP on same slug must be capped at 2 per 6h");
  assert.equal(nat3.deduped, true);
  assert.equal(nat3.views, 2);

  // Cross-site Sec-Fetch-Site and mismatched article Referer are rejected with 403
  const crossSiteRes = await worker.fetch(
    makeViewPost("welcome-and-roadmap", { ip: "198.51.100.201", extraHeaders: { "Sec-Fetch-Site": "cross-site" } }),
    pumpEnv
  );
  assert.equal(crossSiteRes.status, 403);
  for (const badRef of [
    "https://esmorang.dev/kb/other-article",
    "https://esmorang.dev/kb/",
    "https://esmorang.dev/shop/",
    "https://esmorang.dev/?spam=1",
    "https://evil.example/",
    "https://evil.example/kb/welcome-and-roadmap",
    "not-a-valid-url",
  ]) {
    const wrongRefRes = await worker.fetch(
      makeViewPost("welcome-and-roadmap", { ip: "198.51.100.202", referer: badRef }),
      pumpEnv
    );
    assert.equal(wrongRefRes.status, 403, `Invalid Referer must be rejected: ${badRef}`);
    assert.equal((await wrongRefRes.json()).message, "invalid_referer");
  }

  // 9. Regression: real browsers under site-wide `strict-origin-when-cross-origin` send origin-only Referer
  // (https://esmorang.dev/ or https://www.esmorang.dev/) on cross-origin CORS POST to kb-api.esmorang.dev
  const refEnv = createWorkerEnv();
  const originOnlyRes = await worker.fetch(
    makeViewPost("chatgpt-plus-guide", {
      ip: "203.0.113.71",
      origin: "https://esmorang.dev",
      referer: "https://esmorang.dev/",
      extraHeaders: { "Sec-Fetch-Site": "same-site" },
    }),
    refEnv
  );
  assert.equal(originOnlyRes.status, 200, "Origin-only Referer from strict-origin-when-cross-origin must be counted");
  const originOnlyData = await originOnlyRes.json();
  assert.equal(originOnlyData.ok, true);
  assert.equal(originOnlyData.counted, true);
  assert.equal(originOnlyData.views, 1);

  const wwwOriginOnlyRes = await worker.fetch(
    makeViewPost("chatgpt-plus-guide", {
      ip: "203.0.113.72",
      origin: "https://www.esmorang.dev",
      referer: "https://www.esmorang.dev/",
      extraHeaders: { "Sec-Fetch-Site": "same-site" },
    }),
    refEnv
  );
  assert.equal(wwwOriginOnlyRes.status, 200);
  const wwwData = await wwwOriginOnlyRes.json();
  assert.equal(wwwData.counted, true);
  assert.equal(wwwData.views, 2);

  const emptyRefRes = await worker.fetch(
    makeViewPost("chatgpt-plus-guide", {
      ip: "203.0.113.73",
      origin: "https://esmorang.dev",
      referer: null,
      extraHeaders: { "Sec-Fetch-Site": "same-site" },
    }),
    refEnv
  );
  assert.equal(emptyRefRes.status, 200);
  assert.equal((await emptyRefRes.json()).views, 3);

  const prettyPathRefRes = await worker.fetch(
    makeViewPost("chatgpt-plus-guide", {
      ip: "203.0.113.74",
      origin: "https://esmorang.dev",
      referer: "https://esmorang.dev/kb/chatgpt-plus-guide",
      extraHeaders: { "Sec-Fetch-Site": "same-site" },
    }),
    refEnv
  );
  assert.equal(prettyPathRefRes.status, 200);
  assert.equal((await prettyPathRefRes.json()).views, 4);

  // Security headers & workers_dev disabled
  assert.equal(firstRes.headers.get("X-Frame-Options"), "DENY");
  assert.equal(firstRes.headers.get("X-Robots-Tag"), "noindex, nofollow");
  const kbToml = readUtf8("worker/kb-views/wrangler.toml");
  assert.match(kbToml, /^\s*workers_dev\s*=\s*false\s*$/m);
  assert.match(kbToml, /^\s*preview_urls\s*=\s*false\s*$/m);
});

test("知识宝库功能集成与评论区下线回归：全文搜索索引、热门榜阅读量 UI、零评论区残留与最小 CSP", () => {
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const searchIndex = JSON.parse(readUtf8("site/kb/search-index.json"));

  // 1. Worker slug whitelist matches manifest 100%
  assert.deepEqual(
    VALID_SLUGS,
    manifest.posts.map((p) => p.slug),
    "worker/kb-views/src/valid-slugs.js 必须与 kb/manifest.json 完全同步"
  );

  // 2. Full-text search index covers every post with non-empty body and searchable body-only keywords
  assert.equal(searchIndex.count, manifest.posts.length);
  assert.equal(searchIndex.posts.length, manifest.posts.length);
  for (const post of searchIndex.posts) {
    assert.ok(typeof post.body === "string" && post.body.length > 200, `${post.slug} 应包含完整正文检索文本`);
    assert.ok(Array.isArray(post.headings), `${post.slug} 应包含标题目录数组`);
  }
  const bySlug = new Map(searchIndex.posts.map((p) => [p.slug, p]));
  assert.ok(bySlug.get("campus-autologin").body.includes("CMCC-JSLAN"), "正文索引应能搜到校园网正文关键词 CMCC-JSLAN");
  assert.ok(bySlug.get("ai-coding-secret-ci-gate").body.includes("pre-commit"), "正文索引应能搜到正文关键词 pre-commit");
  assert.ok(bySlug.get("academic-report-deai-guide").body.includes("学术猹"), "正文索引应能搜到降AIGC正文关键词 学术猹");

  // 3. Site-wide search trigger button present across all top-level pages with strict minimal CSP
  const nonKbPages = [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/profile/index.html",
    "site/404.html",
  ];
  for (const rel of nonKbPages) {
    const html = readUtf8(rel);
    assert.ok(html.includes("data-site-search-open"), `${rel} 顶栏应包含站内搜索按钮`);
    assert.ok(/\/app\.js\?v=20261221[a-z]"/.test(html), `${rel} 应引入最新版 app.js`);
    const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
    assert.equal(csp.includes("giscus.app"), false, `${rel} 不应放行 giscus.app`);
    assert.equal(csp.includes("kb-api.esmorang.dev"), false, `${rel} 不应放行 kb-api.esmorang.dev`);
  }

  // 4. KB index page: refined popular panel (rank + title ONLY, zero public view numbers) + connect-src kb-api
  const kbIndexHtml = readUtf8("site/kb/index.html");
  assert.ok(kbIndexHtml.includes('id="kb-popular"'), "/kb/index.html 应包含热门文章榜");
  assert.ok(kbIndexHtml.includes('id="kb-popular-list"'), "/kb/index.html 应包含热门文章列表");
  assert.ok(kbIndexHtml.includes("kb-popular-item is-lead"), "/kb/index.html 热门榜首位应采用领衔排布");
  assert.ok(kbIndexHtml.includes("kb-popular-rank is-gold"), "/kb/index.html 热门榜第 1 名应使用古铜金徽章");
  assert.ok(kbIndexHtml.includes("kb-popular-rank is-cobalt"), "/kb/index.html 热门榜第 2-3 名应使用钴蓝徽章");
  assert.equal(kbIndexHtml.includes("data-kb-views="), false, "/kb/index.html 列表卡片不应展示阅读量数字");
  assert.equal(kbIndexHtml.includes("data-kb-pop-views="), false, "/kb/index.html 热门榜不应展示阅读量数字");
  assert.equal(kbIndexHtml.includes("kb-popular-views"), false, "/kb/index.html 热门榜不应包含阅读数字节点");
  assert.ok(kbIndexHtml.includes('class="kb-match-snippet"'), "/kb/index.html 卡片应包含正文命中摘要槽");
  const kbIndexCsp = (kbIndexHtml.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
  assert.ok(kbIndexCsp.includes("connect-src 'self' https://kb-api.esmorang.dev;"), "/kb/index.html 仅放行 kb-api connect-src");
  assert.equal(kbIndexCsp.includes("giscus.app"), false, "/kb/index.html 不应放行 giscus.app");

  // 5. KB article pages: silent background tracking kept; NO public view count display & NO comments + minimal CSP
  for (const post of manifest.posts) {
    const html = readUtf8(`site/kb/${post.slug}.html`);
    assert.ok(html.includes(`data-kb-article-slug="${post.slug}"`), `${post.slug} 应保留后台统计所需的文章 slug 标记`);
    assert.equal(html.includes("data-kb-article-views="), false, `${post.slug} 元信息栏不应展示阅读量数字`);
    assert.equal(html.includes("kb-meta-views"), false, `${post.slug} 不应包含阅读量展示节点`);
    assert.equal(html.includes("kb-comments"), false, `${post.slug} 不应包含评论区容器`);
    assert.equal(html.includes("giscus"), false, `${post.slug} 不应残留 giscus 引用`);
    assert.equal(html.includes("discussions/categories/announcements"), false, `${post.slug} 不应包含跳转 Discussions 按钮`);
    const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
    assert.ok(
      csp.includes("script-src 'self' https://static.cloudflareinsights.com;"),
      `${post.slug} script-src 仅放行 self 与 cloudflareinsights`
    );
    assert.equal(csp.includes("giscus.app"), false, `${post.slug} CSP 不应放行 giscus.app`);
    assert.equal(csp.includes("frame-src"), false, `${post.slug} CSP 不应保留 frame-src`);
    assert.ok(csp.includes("connect-src 'self' https://kb-api.esmorang.dev;"), `${post.slug} connect-src 仅放行 self 与 kb-api`);
    assert.equal(csp.includes("*"), false, `${post.slug} CSP 不应出现通配符`);
  }

  // 6. Silent view tracking & popular sorting kept in kb.js; zero public count formatting or giscus residue
  const kbJs = readUtf8("site/kb/kb.js");
  assert.ok(kbJs.includes(`${"https://kb-api.esmorang.dev"}`), "kb.js 应继续连接后台统计接口");
  assert.ok(kbJs.includes('method: "POST"'), "kb.js 应保留文章页后台静默阅读上报");
  assert.equal(kbJs.includes("data-kb-views"), false, "kb.js 不应向页面渲染列表阅读量数字");
  assert.equal(kbJs.includes("data-kb-article-views"), false, "kb.js 不应向页面渲染文章阅读量数字");
  assert.equal(kbJs.includes("阅读："), false, "kb.js 不应拼接公开阅读量文案");
  assert.equal(kbJs.includes(" 阅读`"), false, "kb.js 不应拼接公开阅读量数字后缀");
  assert.equal(fs.existsSync(path.join(ROOT, "site/kb/giscus-theme.css")), false, "site/kb/giscus-theme.css 应已删除");
  assert.equal(kbJs.includes("giscus"), false, "site/kb/kb.js 不应残留 giscus 逻辑");
  assert.equal(kbJs.includes("kb-comments"), false, "site/kb/kb.js 不应残留 kb-comments 逻辑");
  assert.equal(readUtf8("site/styles.css").includes(".kb-comments"), false, "site/styles.css 不应残留 .kb-comments 样式");
  assert.equal(readUtf8("kb-studio/build_kb.py").includes("giscus"), false, "build_kb.py 不应残留 giscus 配置");
  const headersRaw = readUtf8("site/_headers");
  assert.equal(headersRaw.includes("giscus-theme.css"), false, "site/_headers 不应残留 giscus-theme.css 规则");
  assert.ok(headersRaw.includes("/kb/search-index.json"));
});

test("知识宝库历史阅读量补记：鉴权 fail-closed、累加不覆盖、幂等防重复叠加与数据集校验", async () => {
  // 1. Dataset integrity: matches VALID_SLUGS 100% with non-negative integers
  assert.deepEqual(
    Object.keys(HISTORICAL_BACKFILL.deltas).sort(),
    [...VALID_SLUGS].sort(),
    "HISTORICAL_BACKFILL.deltas 必须完整覆盖 VALID_SLUGS"
  );
  for (const [slug, val] of Object.entries(HISTORICAL_BACKFILL.deltas)) {
    assert.ok(Number.isInteger(val) && val >= 0, `${slug} 补记增量必须为非负整数`);
  }

  // 2. Fail-closed when ADMIN_BACKFILL_TOKEN is unset
  const disabledEnv = createWorkerEnv();
  const disabledRes = await worker.fetch(
    new Request("https://kb-api.esmorang.dev/api/admin/backfill", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://esmorang.dev",
        Authorization: "Bearer some-token-value-123456",
      },
      body: JSON.stringify({
        batchId: HISTORICAL_BACKFILL.batchId,
        deltas: HISTORICAL_BACKFILL.deltas,
      }),
    }),
    disabledEnv
  );
  assert.equal(disabledRes.status, 403);
  assert.equal((await disabledRes.json()).message, "backfill_disabled");
  assert.equal(disabledRes.headers.get("Access-Control-Allow-Origin"), null, "管理补记接口绝不放行 CORS");

  // 3. Enabled env: seed 1 live post-fix view on welcome-and-roadmap first
  const testToken = "test-admin-backfill-token-only-123456";
  const env = createWorkerEnv({ ADMIN_BACKFILL_TOKEN: testToken });

  const liveHit = await worker.fetch(
    makeViewPost("welcome-and-roadmap", {
      ip: "203.0.113.90",
      origin: "https://esmorang.dev",
      referer: "https://esmorang.dev/",
    }),
    env
  );
  assert.equal(liveHit.status, 200);
  assert.equal((await liveHit.json()).views, 1);

  // 4. Reject missing / wrong Bearer token with 401
  const wrongAuthRes = await worker.fetch(
    new Request("https://kb-api.esmorang.dev/api/admin/backfill", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer wrong-token-value-123456",
      },
      body: JSON.stringify({
        batchId: HISTORICAL_BACKFILL.batchId,
        deltas: HISTORICAL_BACKFILL.deltas,
      }),
    }),
    env
  );
  assert.equal(wrongAuthRes.status, 401);

  // 5. Reject invalid batchId, unknown slug, or negative/float delta with 400
  const badPayloads = [
    { batchId: "x", deltas: { "welcome-and-roadmap": 1 } },
    { batchId: "bad-slug-batch", deltas: { "nonexistent-slug": 5 } },
    { batchId: "neg-delta-batch", deltas: { "welcome-and-roadmap": -1 } },
    { batchId: "float-delta-batch", deltas: { "welcome-and-roadmap": 1.5 } },
  ];
  for (const payload of badPayloads) {
    const res = await worker.fetch(
      new Request("https://kb-api.esmorang.dev/api/admin/backfill", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${testToken}`,
        },
        body: JSON.stringify(payload),
      }),
      env
    );
    assert.equal(res.status, 400, `非法补记负载应被拒绝: ${JSON.stringify(payload)}`);
  }

  // 6. First valid backfill: ADDS to existing live count (1 + 8 = 9), does not overwrite
  const makeBackfillReq = () =>
    new Request("https://kb-api.esmorang.dev/api/admin/backfill", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://esmorang.dev",
        Authorization: `Bearer ${testToken}`,
      },
      body: JSON.stringify({
        batchId: HISTORICAL_BACKFILL.batchId,
        deltas: HISTORICAL_BACKFILL.deltas,
      }),
    });

  const firstApplyRes = await worker.fetch(makeBackfillReq(), env);
  assert.equal(firstApplyRes.status, 200);
  assert.equal(firstApplyRes.headers.get("Access-Control-Allow-Origin"), null);
  assert.equal(firstApplyRes.headers.get("Cache-Control"), "no-store");
  const firstApply = await firstApplyRes.json();
  assert.equal(firstApply.ok, true);
  assert.equal(firstApply.applied, true);
  assert.equal(firstApply.alreadyApplied, false);
  assert.equal(firstApply.views["welcome-and-roadmap"], HISTORICAL_BACKFILL.deltas["welcome-and-roadmap"] + 1);
  assert.equal(firstApply.views["academic-report-deai-guide"], HISTORICAL_BACKFILL.deltas["academic-report-deai-guide"]);
  const expectedTotal = Object.values(HISTORICAL_BACKFILL.deltas).reduce((a, b) => a + b, 0) + 1;
  assert.equal(firstApply.totalViews, expectedTotal);

  // 7. Idempotency: re-running same batchId MUST NOT double-count
  const secondApplyRes = await worker.fetch(makeBackfillReq(), env);
  assert.equal(secondApplyRes.status, 200);
  const secondApply = await secondApplyRes.json();
  assert.equal(secondApply.ok, true);
  assert.equal(secondApply.applied, false);
  assert.equal(secondApply.alreadyApplied, true);
  assert.deepEqual(secondApply.views, firstApply.views);
  assert.equal(secondApply.totalViews, expectedTotal);

  // 8. Live reader view after backfill increments cleanly on top of backfilled count
  const postHit = await worker.fetch(
    makeViewPost("welcome-and-roadmap", {
      ip: "203.0.113.91",
      origin: "https://esmorang.dev",
      referer: "https://esmorang.dev/",
    }),
    env
  );
  assert.equal(postHit.status, 200);
  assert.equal((await postHit.json()).views, HISTORICAL_BACKFILL.deltas["welcome-and-roadmap"] + 2);
});

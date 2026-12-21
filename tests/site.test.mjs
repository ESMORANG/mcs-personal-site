#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("核心网页与静态配置文件存在且非空", () => {
  const requiredFiles = [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/workshop/christmas-tree/qr-lite.js",
    "site/workshop/christmas-tree/tree-wall.js",
    "site/workshop/christmas-tree/tree-wall.css",
    "site/shop/index.html",
    "site/kb/index.html",
    "site/kb/kb.js",
    "site/kb/manifest.json",
    "site/profile/index.html",
    "site/tree.html",
    "site/tree.js",
    "site/404.html",
    "site/favicon.svg",
    "site/assets/logo.svg",
    "site/robots.txt",
    "site/sitemap.xml",
    "site/_headers",
    "site/cards/showcase.html",
    "site/cards/assets/greeting-card.js",
    "site/cards/assets/fonts/caveat-latin.woff2",
    "site/app.js",
    "site/shop.js",
    "card-studio/build_cards.py",
    "card-studio/cards.json",
    "site/cards/manifest.json",
    "kb-studio/build_kb.py",
    "worker/blessing-tree/src/index.js",
    "worker/blessing-tree/src/delivery-page.js",
    "worker/blessing-tree/wrangler.toml",
    "worker/blessing-tree/scripts/manage-invites.mjs",
  ];
  for (const rel of requiredFiles) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `缺少必要文件: ${rel}`);
    assert.ok(fs.statSync(abs).size > 0, `文件为空: ${rel}`);
  }
});

test("前端 JS、Worker 与 Python 构建脚本语法校验通过", () => {
  for (const jsRel of [
    "site/app.js",
    "site/shop.js",
    "site/tree.js",
    "site/cards/assets/greeting-card.js",
    "site/kb/kb.js",
    "site/workshop/christmas-tree/qr-lite.js",
    "site/workshop/christmas-tree/tree-wall.js",
    "worker/blessing-tree/src/index.js",
    "worker/blessing-tree/src/delivery-page.js",
    "worker/blessing-tree/scripts/manage-invites.mjs",
    "scripts/verify-pages-migration.mjs",
  ]) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, jsRel)], { stdio: "pipe" });
  }
  const pyBin = process.platform === "win32" ? "python" : "python3";
  for (const pyRel of ["card-studio/build_cards.py", "kb-studio/build_kb.py"]) {
    execFileSync(pyBin, ["-m", "py_compile", path.join(ROOT, pyRel)], { stdio: "pipe" });
  }
});

test("社交账号模块已彻底移除且全站导航顺序统一为 首页/知识宝库/个人工坊/个人资料", () => {
  assert.equal(fs.existsSync(path.join(ROOT, "site/social")), false, "site/social 目录应已删除");

  const pages = [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/kb/index.html",
    "site/profile/index.html",
    "site/404.html",
  ];
  for (const rel of pages) {
    const html = readUtf8(rel);
    assert.equal(html.includes("/social/"), false, `${rel} 不应再包含 /social/ 链接`);
    assert.equal(html.includes("interactive-greeting-card-skill"), false, `${rel} 页脚不应再包含 interactive-greeting-card-skill 版权说明`);
    const navMatch = html.match(/<nav class="site-nav"[\s\S]*?<\/nav>/);
    assert.ok(navMatch, `${rel} 缺少主导航`);
    const nav = navMatch[0];
    const idxHome = nav.indexOf('href="/"');
    const idxKb = nav.indexOf('href="/kb/"');
    const idxWorkshop = nav.indexOf('href="/workshop/"');
    const idxProfile = nav.indexOf('href="/profile/"');
    assert.ok(idxHome >= 0 && idxKb > idxHome && idxWorkshop > idxKb && idxProfile > idxWorkshop, `${rel} 主导航顺序应为 首页 -> 知识宝库 -> 个人工坊 -> 个人资料`);
    assert.ok(nav.includes("个人工坊"), `${rel} 导航应显示 个人工坊`);
    assert.ok(nav.includes("知识宝库"), `${rel} 导航应显示 知识宝库`);
    assert.equal(nav.includes("个人小店"), false, `${rel} 导航不应再显示 个人小店`);
  }

  const shopRedirect = readUtf8("site/shop/index.html");
  assert.ok(shopRedirect.includes("/workshop/"), "site/shop/index.html 必须自动跳转到 /workshop/");
});

test("贺卡配置与展厅清单 JSON 合法且产物一致", () => {
  const catalog = JSON.parse(readUtf8("card-studio/cards.json"));
  assert.ok(Array.isArray(catalog.items) && catalog.items.length > 0, "cards.json 必须包含贺卡配置");

  const manifest = JSON.parse(readUtf8("site/cards/manifest.json"));
  assert.ok(Array.isArray(manifest.items) && manifest.items.length > 0, "manifest.json 必须包含展厅清单");
  assert.equal(manifest.count, manifest.items.length, "manifest.count 必须与 items 数量一致");

  for (const item of manifest.items) {
    assert.ok(item.slug, "manifest 项缺少 slug");
    const cardHtml = path.join(ROOT, "site", "cards", `${item.slug}.html`);
    assert.ok(fs.existsSync(cardHtml), `缺少贺卡页面: site/cards/${item.slug}.html`);
    if (item.thumbnailUrl) {
      const thumbPath = path.join(ROOT, "site", item.thumbnailUrl.replace(/^\/+/, ""));
      assert.ok(fs.existsSync(thumbPath), `缺少缩略图: ${item.thumbnailUrl}`);
    }
  }

  const fontsManifestRel = "site/assets/fonts/fonts.json";
  if (fs.existsSync(path.join(ROOT, fontsManifestRel))) {
    const fontsJson = JSON.parse(readUtf8(fontsManifestRel));
    assert.ok(fontsJson && typeof fontsJson === "object", "fonts.json 必须是合法 JSON 对象");
  }
});

test("知识宝库 manifest 与文章页面一致，且文章引用的本地配图全部存在", () => {
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  assert.ok(Array.isArray(manifest.posts) && manifest.posts.length > 0, "kb/manifest.json 至少包含 1 篇文章");
  assert.equal(manifest.count, manifest.posts.length, "kb manifest.count 必须与 posts 数量一致");
  for (const post of manifest.posts) {
    assert.ok(post.slug, "kb 文章缺少 slug");
    const pageRel = `site/kb/${post.slug}.html`;
    const pagePath = path.join(ROOT, pageRel);
    assert.ok(fs.existsSync(pagePath), `缺少知识宝库文章页: ${pageRel}`);
    const pageHtml = readUtf8(pageRel);
    for (const m of pageHtml.matchAll(/<img\s+[^>]*src="(\/kb\/assets\/[^"]+)"/g)) {
      const assetRel = path.join("site", m[1].replace(/^\/+/, ""));
      const assetPath = path.join(ROOT, assetRel);
      assert.ok(fs.existsSync(assetPath), `${pageRel} 引用的图片不存在: ${m[1]}`);
      assert.ok(fs.statSync(assetPath).size > 0, `${pageRel} 引用的图片为空: ${m[1]}`);
    }
  }

  assert.ok(manifest.posts.some((p) => p.slug === "academic-report-deai-guide"), "kb/manifest.json 应保留降 AIGC 教程");
  assert.ok(manifest.posts.some((p) => p.slug === "welcome-and-roadmap"), "kb/manifest.json 应保留知识宝库目录");
});

test("个人圣诞祝福树离线 QR 编码器生成合法矩阵与定位符", () => {
  const qr = require(path.join(ROOT, "site/workshop/christmas-tree/qr-lite.js"));
  const res = qr.encode("https://esmorang.dev/workshop/christmas-tree/?tree=ESMO26");
  assert.ok(res.version >= 1 && res.version <= 10, "QR 版本应在 1..10");
  assert.equal(res.size, res.version * 4 + 17, "QR 尺寸应为 4*V + 17");
  assert.equal(res.modules.length, res.size);

  // Verify top-left 7x7 finder pattern outer border and 3x3 center
  for (let i = 0; i < 7; i++) {
    assert.equal(res.modules[0][i], 1, "左上定位符顶边应全黑");
    assert.equal(res.modules[6][i], 1, "左上定位符底边应全黑");
    assert.equal(res.modules[i][0], 1, "左上定位符左边应全黑");
    assert.equal(res.modules[i][6], 1, "左上定位符右边应全黑");
  }
  assert.equal(res.modules[3][3], 1, "左上定位符中心应为黑");
  assert.equal(res.modules[1][1], 0, "左上定位符内白环应为白");
  assert.equal(res.modules[res.size - 8][8], 1, "QR 固定暗模块应为黑");
});

test("圣诞祝福树解锁时间按 Asia/Shanghai 展示、雪地翻页胶囊有底色且全局 [hidden] 不被 flex 穿透", () => {
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes('timeZone: "Asia/Shanghai"'), "formatUnlockLabel 应按北京时间 Asia/Shanghai 格式化");
  const wallCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");
  assert.ok(/\.pager-label\s*\{[\s\S]*background:\s*rgba\(/.test(wallCss), ".pager-label 应有深色半透明底以保证在雪地上可读");
  const siteCss = readUtf8("site/styles.css");
  assert.ok(/\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/.test(siteCss), "styles.css 必须包含 [hidden] { display: none !important; } 防止 flex 覆盖隐藏状态");
});

test("圣诞祝福树 Cloudflare Worker 服务端定时封存与树主权限校验", async () => {
  const { TreeRoomDO } = await import("../worker/blessing-tree/src/index.js");
  const store = new Map();
  const mockState = {
    storage: {
      async get(k) { return store.get(k); },
      async put(k, v) { store.set(k, structuredClone(v)); },
    },
  };
  const room = new TreeRoomDO(mockState, {});

  // 1. Create tree locked in the future
  const futureUnlock = new Date(Date.now() + 3600 * 1000 * 24).toISOString();
  const createRes = await room.fetch(new Request("https://tree.internal/internal/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "TEST01", ownerName: "zhen", unlockAt: futureUnlock }),
  }));
  assert.equal(createRes.status, 201);
  const created = await createRes.json();
  assert.ok(created.ok && created.ownerToken.startsWith("TREE-"));
  assert.equal(store.get("tree").ownerToken, undefined, "存储层禁止明文保存 ownerToken");
  assert.ok(store.get("tree").ownerTokenHash, "存储层应保存 ownerTokenHash");

  // 2. Friend hangs a public blessing & a private-to-owner blessing
  const add1 = await room.fetch(new Request("https://tree.internal/internal/ornaments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "1.1.1.1" },
    body: JSON.stringify({ ornamentType: "gift", senderName: "朋友A", message: "平安夜快乐！", privateToOwner: false }),
  }));
  assert.equal(add1.status, 201);

  const add2 = await room.fetch(new Request("https://tree.internal/internal/ornaments", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "2.2.2.2" },
    body: JSON.stringify({ ornamentType: "envelope", senderName: "朋友B", message: "这是悄悄话", privateToOwner: true }),
  }));
  assert.equal(add2.status, 201);
  const orn2 = await add2.json();

  // 3. Before unlockAt: server MUST strip message even for owner
  const sealedRes = await room.fetch(new Request("https://tree.internal/internal/get", {
    headers: { "X-Owner-Token": created.ownerToken },
  }));
  const sealedData = await sealedRes.json();
  assert.equal(sealedData.unlocked, false);
  assert.equal(sealedData.tree.ornaments.length, 2);
  for (const o of sealedData.tree.ornaments) {
    assert.equal(o.sealed, true);
    assert.equal(o.message, null, "解锁时间到达前服务端必须剥离祝福正文");
  }

  // 4. Move unlockAt to past via owner PATCH; verify visitor vs owner visibility
  const patchBad = await room.fetch(new Request("https://tree.internal/internal/update", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Owner-Token": "WRONG-TOKEN" },
    body: JSON.stringify({ unlockAt: new Date(Date.now() - 1000).toISOString() }),
  }));
  assert.equal(patchBad.status, 403, "错误口令修改设置应返回 403");

  const patchOk = await room.fetch(new Request("https://tree.internal/internal/update", {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "X-Owner-Token": created.ownerToken },
    body: JSON.stringify({ unlockAt: new Date(Date.now() - 1000).toISOString() }),
  }));
  assert.equal(patchOk.status, 200);

  const visitorRes = await room.fetch(new Request("https://tree.internal/internal/get"));
  const visitorData = await visitorRes.json();
  assert.equal(visitorData.unlocked, true);
  assert.equal(visitorData.tree.ornaments[0].message, "平安夜快乐！");
  assert.equal(visitorData.tree.ornaments[1].message, null, "悄悄话对非树主必须继续隐藏");
  assert.equal(visitorData.tree.ornaments[1].lockedPrivate, true);

  const ownerRes = await room.fetch(new Request("https://tree.internal/internal/get", {
    headers: { "X-Owner-Token": created.ownerToken },
  }));
  const ownerData = await ownerRes.json();
  assert.equal(ownerData.tree.ornaments[1].message, "这是悄悄话", "树主验证后应能读取悄悄话");

  // 5. Owner can reply and delete; private ornament's ownerReply MUST NOT leak to public visitors
  const replyRes = await room.fetch(new Request(`https://tree.internal/internal/ornaments/${orn2.id}/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Token": created.ownerToken },
    body: JSON.stringify({ reply: "收到啦谢谢！" }),
  }));
  assert.equal(replyRes.status, 200);

  const visitorAfterReply = await (await room.fetch(new Request("https://tree.internal/internal/get"))).json();
  assert.equal(visitorAfterReply.tree.ornaments[1].message, null, "悄悄话正文不得对公开访客泄漏");
  assert.equal(visitorAfterReply.tree.ornaments[1].ownerReply, "", "悄悄话的树主回复不得对公开访客泄漏");

  const ownerAfterReply = await (await room.fetch(new Request("https://tree.internal/internal/get", {
    headers: { "X-Owner-Token": created.ownerToken },
  }))).json();
  assert.equal(ownerAfterReply.tree.ornaments[1].ownerReply, "收到啦谢谢！", "树主本人应能看到自己对悄悄话的回复");

  const delRes = await room.fetch(new Request(`https://tree.internal/internal/ornaments/${orn2.id}`, {
    method: "DELETE",
    headers: { "X-Owner-Token": created.ownerToken },
  }));
  assert.equal(delRes.status, 200);
});

test("圣诞祝福树验证码门禁：通用码可复购、一次性码原子核销且重复输入可找回链接", async () => {
  const mod = await import("../worker/blessing-tree/src/index.js");
  const { InviteRegistryDO, TreeRoomDO, sha256Hex, normalizeInviteCode } = mod;
  const worker = mod.default;

  const makeStorage = () => {
    const map = new Map();
    return {
      async get(k) { return map.get(k); },
      async put(k, v) { map.set(k, structuredClone(v)); },
    };
  };

  const env = {
    ALLOWED_ORIGINS: "https://esmorang.dev",
    PUBLIC_SITE_BASE: "https://esmorang.dev",
    INVITE_HMAC_SECRET: "unit-test-hmac-secret-0123456789",
    ADMIN_SECRET: "unit-test-admin-secret-0123456789",
  };

  const wrapStub = (doInstance) => ({
    fetch: (input, init) =>
      doInstance.fetch(
        input instanceof Request
          ? input
          : new Request(input, init && init.body ? { ...init, duplex: "half" } : init)
      ),
  });
  const inviteDO = new InviteRegistryDO({ storage: makeStorage() }, env);
  const rooms = new Map();
  env.INVITE_REGISTRY = {
    idFromName: () => "global",
    get: () => wrapStub(inviteDO),
  };
  env.TREE_ROOMS = {
    idFromName: (name) => name,
    get: (name) => {
      if (!rooms.has(name)) rooms.set(name, new TreeRoomDO({ storage: makeStorage() }, env));
      return wrapStub(rooms.get(name));
    },
  };

  const testUniversal = "TEST-UNIV-CODE";
  const testSingle = "XMAS-TEST-0001";
  const univHash = await sha256Hex(normalizeInviteCode(testUniversal));
  const singleHash = await sha256Hex(normalizeInviteCode(testSingle));

  // 1. Admin seed requires valid ADMIN_SECRET
  const badSeed = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/seed", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": "wrong" },
    body: JSON.stringify({ universalHashes: [univHash] }),
  }), env);
  assert.equal(badSeed.status, 403);

  const okSeed = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/seed", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_SECRET },
    body: JSON.stringify({ universalHashes: [univHash], singleUseHashes: [{ hash: singleHash, label: "t1" }] }),
  }), env);
  assert.equal(okSeed.status, 200);
  const seeded = await okSeed.json();
  assert.equal(seeded.universalCount, 1);
  assert.equal(seeded.singleUseRemaining, 1);

  // 2. Creating a tree without invite code must fail (403)
  const noCodeRes = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ownerName: "NoAuth", unlockAt: new Date(Date.now() + 60000).toISOString() }),
  }), env);
  assert.equal(noCodeRes.status, 403);

  // 3. Universal code verifies (case-insensitive) and can create multiple trees
  const vUniv = await (await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "test-univ-code" }),
  }), env)).json();
  assert.equal(vUniv.ok, true);
  assert.equal(vUniv.reusable, true);

  for (let i = 0; i < 2; i++) {
    const cRes = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inviteCode: "test-univ-code",
        verifyToken: vUniv.verifyToken,
        ownerName: `User${i}`,
        unlockAt: new Date(Date.now() + 60000).toISOString(),
      }),
    }), env);
    assert.equal(cRes.status, 201);
    const cData = await cRes.json();
    assert.equal(cData.reusable, true);
  }

  // 4. Single-use code creates one tree, then rejects second use & recovers treeUrl on re-verify
  const vSingle = await (await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: testSingle }),
  }), env)).json();
  assert.equal(vSingle.ok, true);
  assert.equal(vSingle.reusable, false);

  const cSingle1 = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inviteCode: testSingle,
      verifyToken: vSingle.verifyToken,
      ownerName: "Alice",
      unlockAt: new Date(Date.now() + 60000).toISOString(),
    }),
  }), env);
  assert.equal(cSingle1.status, 201);
  const created1 = await cSingle1.json();
  assert.ok(created1.treeUrl.includes(created1.code));

  const cSingle2 = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      inviteCode: testSingle,
      verifyToken: vSingle.verifyToken,
      ownerName: "Alice2",
      unlockAt: new Date(Date.now() + 60000).toISOString(),
    }),
  }), env);
  assert.equal(cSingle2.status, 409);

  const reVerify = await (await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: testSingle }),
  }), env)).json();
  assert.equal(reVerify.ok, true);
  assert.equal(reVerify.alreadyRedeemed, true);
  assert.equal(reVerify.treeCode, created1.code);
  assert.equal(reVerify.treeUrl, created1.treeUrl);
  assert.equal(created1.code.length, 8, "新交付圣诞树短码应为 8 位随机字符");
  assert.ok(created1.treeUrl.startsWith("https://tree.esmorang.dev/"), "交付链接应指向独立域 https://tree.esmorang.dev/");

  // 5. Avatar validation rejects SVG XSS / forged magic bytes and accepts real JPEG/PNG headers
  const { sanitizeAvatarDataUrl, sanitizeText } = mod;
  assert.equal(sanitizeAvatarDataUrl("data:image/svg+xml;base64,PHN2Zz4="), null, "必须拒绝 SVG 头像防止 XSS");
  assert.equal(sanitizeAvatarDataUrl("data:image/jpeg;base64,aGVsbG8gd29ybGQ="), null, "必须拒绝伪造 MIME 的非 JPEG 魔数内容");
  assert.equal(sanitizeAvatarDataUrl("data:image/jpeg;base64,/9j/4AAQSkZJRg=="), "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
  assert.equal(sanitizeAvatarDataUrl("data:image/png;base64,iVBORw0KGgoAAAANSUhEUg=="), "data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==");
  assert.equal(sanitizeText("Hi\u202e\x00World", 30), "HiWorld", "必须剥离控制字符与双向文本覆写字符");

  // 6. Standalone delivery HTML renders immersive page without main-site navbar, with noindex & strict CSP (no unsafe-inline script)
  const pageRes = await worker.fetch(new Request(`https://tree.esmorang.dev/${created1.code}`), env);
  assert.equal(pageRes.status, 200);
  assert.equal(pageRes.headers.get("X-Robots-Tag"), "noindex, nofollow");
  assert.equal(pageRes.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(pageRes.headers.get("X-Frame-Options"), "DENY");
  const deliveryCsp = pageRes.headers.get("Content-Security-Policy") || "";
  assert.ok(deliveryCsp.includes("frame-ancestors 'none'"), "独立交付页 CSP 应包含 frame-ancestors 'none'");
  const deliveryScriptSrc = (deliveryCsp.match(/script-src[^;]+/) || [""])[0];
  assert.equal(deliveryScriptSrc.includes("'unsafe-inline'"), false, "独立交付页 script-src 不应包含 'unsafe-inline'");
  const pageHtml = await pageRes.text();
  assert.ok(pageHtml.includes("来给 Alice 的圣诞树挂个祝福吧"), "独立页应包含树主专属标题");
  assert.ok(pageHtml.includes('content="noindex, nofollow"'), "独立页应包含 noindex meta");
  assert.ok(pageHtml.includes('id="tree-standalone-config" type="application/json"'), "独立页应通过 JSON script 注入配置而非内联执行脚本");
  assert.equal(pageHtml.includes('class="site-nav"'), false, "独立交付页不应包含主站顶部导航栏");

  // 7. HEAD support on health, root redirect, and standalone delivery page
  const headHealth = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/health", { method: "HEAD" }), env);
  assert.equal(headHealth.status, 200);
  assert.equal(await headHealth.text(), "");
  assert.equal(headHealth.headers.get("X-Content-Type-Options"), "nosniff");

  const headPage = await worker.fetch(new Request(`https://tree.esmorang.dev/${created1.code}`, { method: "HEAD" }), env);
  assert.equal(headPage.status, 200);
  assert.equal(await headPage.text(), "");

  const nfRes = await worker.fetch(new Request("https://tree.esmorang.dev/NOPE9999"), env);
  assert.equal(nfRes.status, 404);
});

test("Worker 安全防护：防爆破限流、请求体大小上限、严格 CORS 与非法时间拦截", async () => {
  const mod = await import("../worker/blessing-tree/src/index.js");
  const { InviteRegistryDO, TreeRoomDO } = mod;
  const worker = mod.default;

  const makeStorage = () => {
    const map = new Map();
    return {
      async get(k) { return map.get(k); },
      async put(k, v) { map.set(k, structuredClone(v)); },
    };
  };
  const wrapStub = (doInstance) => ({
    fetch: (input, init) =>
      doInstance.fetch(
        input instanceof Request
          ? input
          : new Request(input, init && init.body ? { ...init, duplex: "half" } : init)
      ),
  });

  const env = {
    ALLOWED_ORIGINS: "https://esmorang.dev,https://tree.esmorang.dev",
    PUBLIC_SITE_BASE: "https://esmorang.dev",
    DELIVERY_SITE_BASE: "https://tree.esmorang.dev",
    INVITE_HMAC_SECRET: "unit-test-hmac-secret-0123456789",
    ADMIN_SECRET: "unit-test-admin-secret-0123456789",
  };
  const inviteDO = new InviteRegistryDO({ storage: makeStorage() }, env);
  const rooms = new Map();
  env.INVITE_REGISTRY = { idFromName: () => "global", get: () => wrapStub(inviteDO) };
  env.TREE_ROOMS = {
    idFromName: (name) => name,
    get: (name) => {
      if (!rooms.has(name)) rooms.set(name, new TreeRoomDO({ storage: makeStorage() }, env));
      return wrapStub(rooms.get(name));
    },
  };

  // 1. Strict CORS: untrusted origin gets 403 on OPTIONS and no ACAO on GET; trusted origin gets echoed
  const badPreflight = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/health", {
    method: "OPTIONS",
    headers: { Origin: "https://evil.example" },
  }), env);
  assert.equal(badPreflight.status, 403, "非白名单 Origin 预检请求应返回 403");
  assert.equal(badPreflight.headers.get("Access-Control-Allow-Origin"), null);

  const badOriginGet = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/health", {
    headers: { Origin: "https://evil.example" },
  }), env);
  assert.equal(badOriginGet.headers.get("Access-Control-Allow-Origin"), null, "非白名单 Origin 不得下发 ACAO 头");

  const okOriginGet = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/health", {
    headers: { Origin: "https://esmorang.dev" },
  }), env);
  assert.equal(okOriginGet.headers.get("Access-Control-Allow-Origin"), "https://esmorang.dev");

  // 2. Payload size limit (413)
  const hugeVerify = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "10.0.0.2" },
    body: JSON.stringify({ code: "A".repeat(6000) }),
  }), env);
  assert.equal(hugeVerify.status, 413, "超出体积上限的 verify 请求必须返回 413");

  // 3. Brute-force rate limit on /api/invite/verify (13th attempt from same IP -> 429)
  let hit429 = false;
  for (let i = 0; i < 14; i++) {
    const res = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.77" },
      body: JSON.stringify({ code: `GUESS-${i}` }),
    }), env);
    if (res.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true, "同一 IP 连续爆破 /api/invite/verify 必须触发 429 限流");

  // 4. Owner passcode brute-force rate limit & unreasonable unlockAt rejection in TreeRoomDO
  const room = new TreeRoomDO({ storage: makeStorage() }, env);
  const badDateRes = await room.fetch(new Request("https://tree.internal/internal/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "DATE99", ownerName: "Tester", unlockAt: "9999-12-24T20:00:00Z" }),
  }));
  assert.equal(badDateRes.status, 400, "超出合理年份区间的 unlockAt 必须被拒绝");

  const okCreate = await room.fetch(new Request("https://tree.internal/internal/create", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code: "RATE01", ownerName: "Tester", unlockAt: "2026-12-24T20:00:00+08:00" }),
  }));
  assert.equal(okCreate.status, 201);

  let ownerHit429 = false;
  for (let i = 0; i < 10; i++) {
    const r = await room.fetch(new Request("https://tree.internal/internal/update", {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "X-Owner-Token": `WRONG-${i}`, "CF-Connecting-IP": "203.0.113.9" },
      body: JSON.stringify({ title: "hijack" }),
    }));
    if (r.status === 429) {
      ownerHit429 = true;
      break;
    }
  }
  assert.equal(ownerHit429, true, "同一 IP 连续猜错树主口令必须触发 429 限流");
});

test("阶段 2 UI 回归：3D 贺卡居中构图、祝福树提交保持页码与知识宝库灯箱", () => {
  // 1. 3D card vertical lift centering & sticky workshop stage
  const styles = readUtf8("site/styles.css");
  assert.ok(/\.stage-shell\s*\{[\s\S]*position:\s*sticky;/.test(styles), ".stage-shell 应采用 sticky 布局避免底部大段留白");
  assert.ok(/\.kb-lightbox\s*\{/.test(styles), "styles.css 应包含知识宝库图片灯箱样式");
  const buildCardsPy = readUtf8("card-studio/build_cards.py");
  assert.ok(buildCardsPy.includes('html.replace("lift:.05,", "lift:.025,", 1)'), "build_cards.py 应固化 lift:.025 居中构图");
  const sharedRenderer = readUtf8("site/cards/assets/greeting-card.js");
  assert.ok(sharedRenderer.includes("lift:.025,"), "共享渲染器 site/cards/assets/greeting-card.js 应包含 lift:.025 居中参数");

  // 2. Blessing tree pagination preserves placed slot page instead of resetting to page 0
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes("async function loadTree(code, options = {})"), "loadTree 应支持 targetPage/preservePage 参数");
  assert.ok(wallJs.includes("Math.floor(placedSlot / SLOTS_PER_PAGE)"), "提交新祝福后应计算新挂件所在页码");
  assert.ok(wallJs.includes("await loadTree(currentCode, { targetPage })"), "提交新祝福后应停留在新挂件所在页");

  // 3. KB article lightbox markup & JS
  const guideHtml = readUtf8("site/kb/academic-report-deai-guide.html");
  assert.ok(guideHtml.includes('class="kb-zoomable"'), "知识宝库文章配图应启用 kb-zoomable 点击放大");
  const kbJs = readUtf8("site/kb/kb.js");
  assert.ok(kbJs.includes('overlay.id = "kb-lightbox"'), "kb.js 应实现图片灯箱交互");
});

test("全站前端安全加固：零 script-src unsafe-inline、白名单 URL 校验与 build_kb 协议边界", () => {
  const htmlPages = [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/kb/index.html",
    "site/kb/welcome-and-roadmap.html",
    "site/kb/academic-report-deai-guide.html",
    "site/kb/agent-hub-architecture.html",
    "site/kb/campus-autologin.html",
    "site/kb/chatgpt-plus-guide.html",
    "site/kb/github-student-site.html",
    "site/kb/ai-coding-secret-ci-gate.html",
    "site/profile/index.html",
    "site/shop/index.html",
    "site/404.html",
    "site/tree.html",
  ];
  for (const rel of htmlPages) {
    const html = readUtf8(rel);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'), `${rel} 必须配置 CSP`);
    assert.ok(html.includes('name="referrer"'), `${rel} 必须配置 Referrer-Policy`);
    const cspMatch = html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/);
    assert.ok(cspMatch, `${rel} CSP 格式应可解析`);
    const csp = cspMatch[1];
    assert.ok(csp.includes("form-action 'self'"), `${rel} CSP 应限制 form-action 'self'`);
    const scriptSrc = (csp.match(/script-src[^;]+/) || [""])[0];
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false, `${rel} script-src 不应包含 'unsafe-inline'`);
    assert.equal(/\sonload\s*=/.test(html), false, `${rel} 不应包含内联 onload 事件处理器`);
    for (const m of html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) {
      assert.ok(/rel="[^"]*noopener[^"]*noreferrer[^"]*"/.test(m[0]), `${rel} target=_blank 链接缺少 rel="noopener noreferrer": ${m[0]}`);
    }
  }

  // shop.js security helpers
  const shopJs = readUtf8("site/shop.js");
  assert.ok(
    shopJs.includes("function isSafeCardUrl(") &&
      shopJs.includes('"cards.esmorang.dev"') &&
      shopJs.includes('"card.esmorang.dev"') &&
      shopJs.includes("!ALLOWED_CARD_HOSTS.has(u.hostname)"),
    "shop.js 必须严格校验 cardUrl 域名（仅限 cards.esmorang.dev / card.esmorang.dev）与协议"
  );
  assert.ok(shopJs.includes("function isSafeFontMeta("), "shop.js 必须校验字体元数据防止 CSS 注入");
  assert.equal(shopJs.includes(', 1);'), false, "shop.js 不应使用无效的 replace 第 3 参数");

  // tree-wall.js security helpers
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes("function isSafeTreeUrl("), "tree-wall.js 必须校验独立交付树链接域名与协议");
  assert.ok(wallJs.includes("SAFE_AVATAR_DATA_URL_RE = /^data:image\\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/"), "tree-wall.js 头像 data URL 正则必须锚定结尾");

  // kb-studio/build_kb.py Markdown URL security boundaries
  const pyBin = process.platform === "win32" ? "python" : "python3";
  execFileSync(
    pyBin,
    [
      "-c",
      [
        "import sys; sys.path.insert(0, 'kb-studio'); import build_kb as bk",
        "assert not bk.is_safe_url('//evil.com/a.png')",
        "assert not bk.is_safe_url('//evil.com/path', allow_http=True, allow_hash=True)",
        "assert not bk.is_safe_url('javascript:alert(1)', allow_http=True, allow_hash=True)",
        "assert bk.is_safe_url('/kb/assets/x.png')",
        "assert bk.is_safe_url('https://esmorang.dev', allow_http=True)",
        "assert '<img' not in bk.render_inline('![x](//evil.com/p.png)')",
        "assert '<a ' not in bk.render_inline('[x](//evil.com)')",
        "assert '<a ' not in bk.render_inline('[x](javascript:alert(1))')",
      ].join("; "),
    ],
    { cwd: ROOT, stdio: "pipe" }
  );
});

test("首页标语、个人资料项目卡与全站新 Logo 保持一致", () => {
  const indexHtml = readUtf8("site/index.html");
  assert.ok(indexHtml.includes("你好，叫我莫让就好。"), "首页问候语应改为叫我莫让");
  assert.ok(indexHtml.includes("在校工科大学生，正在做有温度的 AI 工具与互动作品～"), "首页主标题应已更新");
  assert.ok(indexHtml.includes("（互动数字作品，AI工具充值）"), "首页导语括号内容应已更新");
  assert.equal(indexHtml.includes("工程建模"), false, "首页个人资料简介不应再提及已删除的工程建模项目");

  const profileHtml = readUtf8("site/profile/index.html");
  assert.equal(profileHtml.includes("工程建模与数据分析项目"), false, "个人资料页应已删除工程建模与数据分析项目卡");
  assert.equal((profileHtml.match(/<article class="project-card">/g) || []).length, 8, "个人资料页应包含 8 张项目卡");
  assert.ok(profileHtml.includes("个人互动数字工坊"), "个人资料页应同步个人互动数字工坊项目卡");
  assert.ok(profileHtml.includes("个人圣诞祝福树") && profileHtml.includes("3D 互动电子贺卡") && profileHtml.includes("3D 星海照片圣诞树"), "个人互动数字工坊项目卡应涵盖全部三款互动数字作品");
  assert.ok(profileHtml.includes("AI 工作台（多机多 Agent 调度中枢）"), "个人资料页应包含 AI 工作台项目卡");
  assert.ok(profileHtml.includes("个人网站（esmorang.dev）"), "个人资料页应包含个人网站项目卡");
  const cardTitles = Array.from(
    profileHtml.matchAll(/<article class="project-card">[\s\S]*?<h2>([\s\S]*?)<\/h2>/g),
    (match) => match[1].trim()
  );
  assert.deepEqual(
    cardTitles,
    [
      "AI 工作台（多机多 Agent 调度中枢）",
      "AI 知识库工作流",
      "个人网站（esmorang.dev）",
      "个人互动数字工坊",
      "MicroDuck 双足 RL 仿真",
      "AR10 柔性插拔装配",
      "嵌入式控制系统项目",
      "机器人战队电控项目",
    ],
    "个人资料页项目卡应按 AI/软件站点类靠前、机器人/硬件类靠后展示"
  );
  for (const sensitive of ["hub.esmorang.dev", "acc_a", "acc_b", "acc_c", "token", "192.168.", "127.0.0.1"]) {
    assert.equal(profileHtml.toLowerCase().includes(sensitive), false, `个人资料页不应暴露敏感或内网细节: ${sensitive}`);
  }

  const faviconSvg = readUtf8("site/favicon.svg");
  const logoSvg = readUtf8("site/assets/logo.svg");
  assert.ok(faviconSvg.includes('id="mark-path"') && logoSvg.includes('id="mark-path"'), "favicon.svg 与 logo.svg 应使用新版手写环形徽标");
  const stylesCss = readUtf8("site/styles.css");
  assert.ok(/\.header-inner\s*\{[\s\S]*display:\s*grid;[\s\S]*grid-template-columns:\s*1fr auto 1fr;/.test(stylesCss), ".header-inner 应使用 1fr auto 1fr 网格将主导航居中");
  assert.ok(/\.site-nav\s*\{[\s\S]*justify-self:\s*center;/.test(stylesCss), ".site-nav 应在桌面端顶栏水平居中");
  assert.ok(/\.brand\s*\{[\s\S]*align-items:\s*center;[\s\S]*line-height:\s*1;/.test(stylesCss), ".brand 必须使用 align-items: center 与 line-height: 1 对齐 Logo 与文字");
  for (const rel of [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/kb/index.html",
    "site/profile/index.html",
    "site/404.html",
  ]) {
    const html = readUtf8(rel);
    assert.ok(html.includes('src="/assets/logo.svg"'), `${rel} 顶栏应展示新版网站 Logo`);
    assert.equal(html.includes('class="brand-meta"'), false, `${rel} 顶栏不应再展示 brand-meta 副标题`);
  }
});

test("公开站点目录严禁出现私密台账文件与残留个人订单 HTML", () => {
  for (const forbidden of [
    "site/invites_registry.json",
    "site/orders_registry.json",
    "site/tree_invites_registry.json",
    "tree_invites_registry.json",
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, forbidden)), false, `公开目录禁止包含私密文件: ${forbidden}`);
  }
  const ordersDir = path.join(ROOT, "site/cards/orders");
  if (fs.existsSync(ordersDir)) {
    const leakedOrders = fs.readdirSync(ordersDir).filter((name) => name.endsWith(".html"));
    assert.deepEqual(leakedOrders, [], `site/cards/orders/ 严禁残留个人订单 HTML: ${leakedOrders.join(", ")}`);
  }
});

test("提交前密钥防泄漏 hook 与 CI 扫描配置完整", () => {
  for (const rel of [
    ".gitattributes",
    ".gitleaks.toml",
    ".githooks/pre-commit",
    "scripts/check-staged-secrets.sh",
    "scripts/setup-git-hooks.sh",
    "scripts/setup-git-hooks.ps1",
  ]) {
    assert.ok(fs.existsSync(path.join(ROOT, rel)), `缺少安全门禁文件: ${rel}`);
  }
  const ci = readUtf8(".github/workflows/ci.yml");
  assert.ok(ci.includes("Secret Scan (Gitleaks)"), "ci.yml 必须包含 Secret Scan (Gitleaks) job");
});

test("个人工坊置顶接入 AI 工具充值个人店铺并移除冗余展厅大卡区块", () => {
  const workshopHtml = readUtf8("site/workshop/index.html");
  const idxShop = workshopHtml.indexOf('id="ai-recharge-shop"');
  const idxCatalog = workshopHtml.indexOf('id="workshop-catalog"');
  const idxStudio = workshopHtml.indexOf('id="card-studio"');
  assert.ok(
    idxShop >= 0 && idxCatalog > idxShop && idxStudio > idxCatalog,
    "个人工坊板块顺序应为：置顶 AI 工具充值店铺 -> 互动数字作品 -> 3D 贺卡实时定制台"
  );
  assert.equal(workshopHtml.includes('id="gallery"'), false, "个人工坊不应再保留冗余的 6 大卡展厅样品一览区块");
  assert.equal(workshopHtml.includes('class="gallery-card"'), false, "个人工坊不应再出现 .gallery-card 大卡片");
  assert.ok(workshopHtml.includes('id="style-picker-grid"'), "定制台右侧 6 款封面缩略图选择器必须保留");
  assert.ok(workshopHtml.includes('id="invite-gate"') && workshopHtml.includes("邀请码免费体验"), "邀请码免费体验流程与文案口径必须保留");
  for (const noisyPhrase of ["noindex", "8 位随机短码", "普通码用后即失效", "单文件完整自包含", "WOFF2 子集内嵌"]) {
    assert.equal(workshopHtml.includes(noisyPhrase), false, `工坊页不应再向访客暴露内部实现口径或冗长说明: ${noisyPhrase}`);
  }
  for (const expectedHref of [
    "https://ai.esmorang.dev/",
    "https://ai.esmorang.dev/product/chatgpt",
    "https://ai.esmorang.dev/product/claude",
    "/workshop/gemini-3m/",
    "/workshop/sms-verify/",
    "https://ai.esmorang.dev/product/codex-credits",
    "https://redeem.esmorang.dev/",
  ]) {
    assert.ok(
      workshopHtml.includes(`href="${expectedHref}"`),
      `个人工坊必须包含自有域名店铺、客服下单引导与核销入口链接: ${expectedHref}`
    );
  }
  assert.equal(
    workshopHtml.includes('href="https://ai.esmorang.dev/product/gemini"'),
    false,
    "Gemini 3 个月代开卡片不应再指向已下架的店铺商品链接"
  );
  assert.equal(
    workshopHtml.includes('href="https://ai.esmorang.dev/product/gemini-monthly"'),
    false,
    "已下架的 Gemini 月付套餐商品链接不应再出现在个人工坊"
  );
  for (const removedGeminiMonthlyText of [
    "月付套餐 · Plus / Pro / Ultra 5× / Ultra 20×",
    "4 档月付可选",
    "前往店铺选择 Gemini 月付套餐",
  ]) {
    assert.equal(
      workshopHtml.includes(removedGeminiMonthlyText),
      false,
      `已下架的 Gemini 月付套餐文案不应残留: ${removedGeminiMonthlyText}`
    );
  }
  assert.equal(
    workshopHtml.includes("linlinai.com/r/E08B8B"),
    false,
    "个人工坊店铺链接应统一切换为自有域名 ai.esmorang.dev"
  );
  assert.equal(
    workshopHtml.includes("ai.esmorang.dev/sub3"),
    false,
    "个人工坊不应残留旧兑换地址 ai.esmorang.dev/sub3"
  );
  const shopSection = workshopHtml.slice(idxShop, idxCatalog);
  assert.ok(
    shopSection.includes('class="ai-chatgpt-showcase"'),
    "上排主力 ChatGPT 应使用 .ai-chatgpt-showcase 通栏四档并排倾斜展卡消除单卡留白"
  );
  assert.equal((shopSection.match(/class="claude-plan-card chatgpt-plan-card /g) || []).length, 4, "ChatGPT 通栏展卡应并排展示 4 张月付档位卡（Plus / Pro 5× / Pro 20× / Pro 50×）");
  assert.equal((shopSection.match(/class="ai-mini-card"/g) || []).length, 3, "下排应展示 3 张次级轻量商品卡（Gemini 3 个月代开、Codex 点数、海外手机接码）");
  const storefrontOnlySection = shopSection
    .replace(/<article class="ai-mini-card">[\s\S]*?<h3>Gemini 3 个月代开<\/h3>[\s\S]*?<\/article>/, "")
    .replace(/<article class="ai-mini-card">[\s\S]*?<h3>海外手机接码<\/h3>[\s\S]*?<\/article>/, "");
  assert.equal(storefrontOnlySection.includes("¥"), false, "店铺跳转型 AI 充值商品卡不应写死具体金额，统一以店铺实时报价为准");
  assert.ok(
    workshopHtml.includes('data-copy-text="https://ai.esmorang.dev/"'),
    "个人工坊应提供一键复制自有域名店铺链接按钮"
  );
  const appJs = readUtf8("site/app.js");
  assert.ok(
    appJs.includes('querySelectorAll("[data-copy-text]")'),
    "app.js 应通过无内联事件方式绑定 data-copy-text 复制按钮"
  );
  assert.ok(
    appJs.includes('querySelectorAll(".ai-product-card")') &&
      appJs.includes('classList.toggle("is-expanded"') &&
      appJs.includes('event.target.closest("a, button, input, select, textarea")') &&
      appJs.includes('addEventListener("pointerdown"'),
    "app.js 应支持触屏点击展开/收起 AI 叠层卡片、点外部收回且不拦截 CTA 链接跳转"
  );
  assert.ok(
    workshopHtml.includes('class="ai-mini-stage ai-mini-stage-gemini"') &&
      workshopHtml.includes("3 months to explore") &&
      workshopHtml.includes('id="gemini-star-grad"'),
    "Gemini 3 个月代开卡应包含淡紫底渐变四角星轨道动效与 3 months to explore 标识"
  );
  assert.ok(
    workshopHtml.includes('class="ai-mini-stage ai-mini-stage-codex"') &&
      workshopHtml.includes('class="codex-icon-box"') &&
      workshopHtml.includes('<span class="codex-eyebrow">CODEX</span>') &&
      workshopHtml.includes('<strong class="codex-big-title">点数</strong>'),
    "Codex 点数卡应包含浅蓝卡面、黑色圆角终端图标、CODEX 与 点数 视觉呈现"
  );
  const stylesCss = readUtf8("site/styles.css");
  assert.ok(
    stylesCss.includes(".ai-store-featured-grid.is-single .ai-product-card") &&
      stylesCss.includes(".ai-product-card.is-expanded .ai-tier-card.is-slot-3") &&
      stylesCss.includes("@media (hover: hover) and (pointer: fine)") &&
      stylesCss.includes("@keyframes gemini-star-float") &&
      stylesCss.includes("@keyframes codex-cursor-blink"),
    "styles.css 应包含单主力卡横版布局、触屏 .is-expanded 与桌面 hover 及 Gemini/Codex 动效关键帧"
  );
  const indexHtml = readUtf8("site/index.html");
  assert.ok(
    indexHtml.includes("AI 工具充值个人店铺"),
    "首页应同步展示 AI 工具充值个人店铺"
  );
});

test("3D 贺卡性能与国内加载优化：舞台单卡懒加载、外置缓存资源、封面占位与零 Google Fonts 外链", () => {
  // 1. Workshop stage defaults to single card with cover poster placeholder (not 4.4MB showcase)
  const workshopHtml = readUtf8("site/workshop/index.html");
  assert.ok(
    workshopHtml.includes('id="studio-stage-frame"') && workshopHtml.includes('src="/cards/christmas-vintage.html"'),
    "工坊舞台默认应仅加载当前单卡 /cards/christmas-vintage.html，避免首屏拉取全套 6 卡"
  );
  assert.ok(
    workshopHtml.includes('id="stage-poster"') && workshopHtml.includes('id="stage-poster-img"'),
    "工坊舞台加载中应提供封面图占位层，避免白屏"
  );

  // 2. Shared external renderer supports CORS-safe loading, gc-ready handshake & lazy showcase
  const renderer = readUtf8("site/cards/assets/greeting-card.js");
  assert.ok(renderer.includes('n.crossOrigin="anonymous"'), "外置图片加载必须设置 crossOrigin=anonymous 防止 sandbox iframe 污染画布");
  assert.ok(renderer.includes('type:"gc-ready"'), "渲染器就绪后应通知父页面隐藏封面占位层");
  assert.ok(renderer.includes("e.length>1&&n.lazy"), "多卡展厅应支持按需懒加载单卡");

  // 3. Lightweight externalized card HTMLs + WebP artworks + external font subsets + preserved originals
  const manifest = JSON.parse(readUtf8("site/cards/manifest.json"));
  const showcasePath = path.join(ROOT, "site/cards/showcase.html");
  assert.ok(fs.statSync(showcasePath).size < 40 * 1024, "懒加载 showcase.html 应小于 40KB");
  const showcaseHtml = readUtf8("site/cards/showcase.html");
  assert.ok(showcaseHtml.includes('"lazy": true'), "showcase.html 应开启按需懒加载");
  assert.ok(showcaseHtml.includes('class="gc-poster"'), "showcase.html 应包含封面占位层");

  for (const item of manifest.items) {
    const cardPath = path.join(ROOT, "site/cards", `${item.slug}.html`);
    assert.ok(fs.statSync(cardPath).size < 30 * 1024, `单卡页面 ${item.slug}.html 应轻量化至 30KB 以内`);
    const cardHtml = readUtf8(`site/cards/${item.slug}.html`);
    assert.ok(cardHtml.includes("/cards/assets/greeting-card.js?v="), `${item.slug}.html 应引用共享外置渲染器`);
    assert.ok(cardHtml.includes(`/cards/assets/artworks/${item.slug}.webp`), `${item.slug}.html 应引用外置 WebP 封面`);
    assert.ok(cardHtml.includes(`/cards/assets/fonts/${item.slug}.woff2`), `${item.slug}.html 应引用外置中文字体子集`);
    assert.ok(cardHtml.includes("/cards/assets/fonts/caveat-latin.woff2"), `${item.slug}.html 应引用外置 Caveat 拉丁子集`);
    assert.ok(cardHtml.includes('class="gc-poster"'), `${item.slug}.html 应包含封面占位层`);

    for (const relAsset of [
      `site/cards/assets/artworks/${item.slug}.webp`,
      `site/cards/assets/fonts/${item.slug}.woff2`,
      `site/assets/thumbs/${item.slug}.webp`,
    ]) {
      const abs = path.join(ROOT, relAsset);
      assert.ok(fs.existsSync(abs) && fs.statSync(abs).size > 0, `缺少优化后的外置资源: ${relAsset}`);
    }
  }

  // Originals preserved in card-studio/artworks/ for rollback
  const catalog = JSON.parse(readUtf8("card-studio/cards.json"));
  for (const item of catalog.items) {
    const orig = path.join(ROOT, "card-studio", item.card.image);
    assert.ok(fs.existsSync(orig) && fs.statSync(orig).size > 0, `原图必须保留可回滚: ${item.card.image}`);
  }

  // 4. Zero Google Fonts external requests across all site pages & KB builder
  for (const rel of [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/kb/index.html",
    "site/kb/welcome-and-roadmap.html",
    "site/kb/academic-report-deai-guide.html",
    "site/kb/agent-hub-architecture.html",
    "site/kb/campus-autologin.html",
    "site/kb/chatgpt-plus-guide.html",
    "site/kb/github-student-site.html",
    "site/kb/ai-coding-secret-ci-gate.html",
    "site/profile/index.html",
    "site/404.html",
    "kb-studio/build_kb.py",
  ]) {
    const content = readUtf8(rel);
    assert.equal(content.includes("fonts.googleapis.com"), false, `${rel} 不应再请求 fonts.googleapis.com`);
    assert.equal(content.includes("fonts.gstatic.com"), false, `${rel} 不应再请求 fonts.gstatic.com`);
  }
});

test("圣诞祝福树创建表单移除文字头像兜底输入框，默认取昵称首字（含中/英/Emoji）且与海报/树页一致", async () => {
  const treeHtml = readUtf8("site/workshop/christmas-tree/index.html");
  assert.equal(treeHtml.includes('id="create-owner-avatar"'), false, "创建表单不应再包含多余的 create-owner-avatar 输入框");
  assert.equal(treeHtml.includes("文字头像兜底"), false, "创建表单不应再出现「文字头像兜底」文案");
  assert.ok(treeHtml.includes('id="create-owner-name"'), "创建表单必须保留昵称输入框");
  assert.ok(treeHtml.includes('id="create-avatar-file"') && treeHtml.includes('id="btn-clear-create-avatar"'), "头像上传与清除图片控件必须保留");
  assert.ok(treeHtml.includes("不上传则默认使用昵称首字作为头像"), "头像说明文案应同步为默认使用昵称首字");

  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.equal(wallJs.includes("create-owner-avatar"), false, "tree-wall.js 不应再引用已移除的 create-owner-avatar");
  assert.ok(wallJs.includes("function getFirstGrapheme(") && wallJs.includes("Intl.Segmenter"), "tree-wall.js 应使用 Intl.Segmenter 安全提取首字（兼容中/英/复合 Emoji）");
  assert.ok(wallJs.includes('elCreateOwnerName.addEventListener("input", syncCreateAvatarFallback)'), "昵称输入变化时应实时更新头像首字预览");

  // Verify Worker TreeRoomDO & standalone delivery page handle Chinese, English, single & compound Emoji
  const { TreeRoomDO } = await import("../worker/blessing-tree/src/index.js");
  const { renderStandaloneTreePage } = await import("../worker/blessing-tree/src/delivery-page.js");
  const cases = [
    ["莫让", "莫"],
    ["alice", "A"],
    ["🎄小明", "🎄"],
    ["👩‍💻Alice", "👩‍💻"],
    ["🇨🇳莫让", "🇨🇳"],
  ];
  for (const [ownerName, expectedAvatar] of cases) {
    const store = new Map();
    const room = new TreeRoomDO({
      storage: {
        async get(k) { return store.get(k); },
        async put(k, v) { store.set(k, structuredClone(v)); },
      },
    }, {});
    const res = await room.fetch(new Request("https://tree.internal/internal/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code: "AVAT01",
        ownerName,
        unlockAt: "2026-12-24T20:00:00+08:00",
      }),
    }));
    assert.equal(res.status, 201, `创建昵称 ${ownerName} 应成功`);
    const data = await res.json();
    assert.equal(data.tree.ownerAvatar, expectedAvatar, `昵称 ${ownerName} 服务端首字头像应为 ${expectedAvatar}`);
    const deliveredHtml = renderStandaloneTreePage({
      tree: data.tree,
      publicBase: "https://esmorang.dev",
      deliveryBase: "https://tree.esmorang.dev",
    });
    assert.ok(
      deliveredHtml.includes(`<span id="stage-owner-avatar" class="owner-avatar">${expectedAvatar}</span>`),
      `独立树页渲染昵称 ${ownerName} 时头像应为 ${expectedAvatar}`
    );
  }
});

test("知识宝库介绍文章不包含内部构建流程且目录与访客预告同步", () => {
  const md = readUtf8("kb-studio/posts/00-guide-and-roadmap.md");
  const html = readUtf8("site/kb/welcome-and-roadmap.html");
  for (const forbidden of ["后续新增一篇教程有多简单", "kb-studio/posts/", "build_kb.py"]) {
    assert.equal(md.includes(forbidden), false, `00-guide-and-roadmap.md 不应泄露内部流程: ${forbidden}`);
    assert.equal(html.includes(forbidden), false, `welcome-and-roadmap.html 不应展示内部流程: ${forbidden}`);
  }
  assert.ok(md.includes("## 后续文章预告"), "00-guide-and-roadmap.md 应包含面向访客的「后续文章预告」章节");
  assert.ok(
    html.includes('<h2 id="后续文章预告">后续文章预告</h2>'),
    "welcome-and-roadmap.html 应渲染「后续文章预告」章节"
  );
  assert.ok(
    html.includes('<li class="toc-l2"><a href="#后续文章预告">后续文章预告</a></li>'),
    "welcome-and-roadmap.html 侧边目录应同步包含「后续文章预告」"
  );
});

test("全站文案精简回归：无内部实现细节、码失效规则或多余页脚副文案暴露给访客", () => {
  const htmlPages = [
    "site/index.html",
    "site/workshop/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/profile/index.html",
    "site/kb/index.html",
    "site/kb/welcome-and-roadmap.html",
    "site/kb/academic-report-deai-guide.html",
    "site/kb/agent-hub-architecture.html",
    "site/kb/campus-autologin.html",
    "site/kb/chatgpt-plus-guide.html",
    "site/404.html",
    "site/tree.html",
  ];
  for (const rel of htmlPages) {
    const html = readUtf8(rel);
    const body = (html.match(/<body[\s\S]*<\/body>/) || [html])[0];
    assert.equal(body.includes("footer-note"), false, `${rel} 页脚不应再包含多余的 footer-note 副文案`);
    for (const forbidden of ["noindex", "8 位随机短码", "普通码用后即失效", "一次性认证码", "通用验证码", "核销", "秒级交付", "独立交付域", "build_kb.py"]) {
      assert.equal(body.includes(forbidden), false, `${rel} 正文不应暴露内部实现细节: ${forbidden}`);
    }
  }

  for (const jsRel of [
    "site/shop.js",
    "site/workshop/christmas-tree/tree-wall.js",
    "worker/blessing-tree/src/delivery-page.js",
    "worker/blessing-tree/src/index.js",
  ]) {
    const code = readUtf8(jsRel);
    for (const forbidden of [
      "分配独立短码",
      "自动部署至独立交付域",
      "通用码可多次创建",
      "一次性认证码",
      "核销失效",
      "核销认证码",
      "秒级交付",
      "部署 Worker 升级联机",
      "专属短码链接",
      "普通码或通用码",
    ]) {
      assert.equal(code.includes(forbidden), false, `${jsRel} 前端/接口文案不应暴露内部细节: ${forbidden}`);
    }
  }
});

test("3D 贺卡展开内页左页统一为纯净纸纹，且渲染器修复 paint 工艺误把油画光泽通道当烫金蒙版的方块缺陷", () => {
  const catalog = JSON.parse(readUtf8("card-studio/cards.json"));
  assert.equal(catalog.items.length, 6, "目录应包含 6 款 3D 互动贺卡");
  for (const item of catalog.items) {
    assert.equal(
      item.card.inside,
      undefined,
      `${item.slug} (${item.displayName}) 不应配置割裂边框的 inside.left 裁切块，保持 6 款左页纯净纸纹一致`
    );
    const cardHtml = readUtf8(`site/cards/${item.slug}.html`);
    const dataMatch = cardHtml.match(/<script id="card-data" type="application\/json">([\s\S]*?)<\/script>/);
    assert.ok(dataMatch, `${item.slug}.html 必须包含 card-data JSON`);
    const payload = JSON.parse(dataMatch[1]);
    for (const c of payload.cards || []) {
      assert.equal(c.inside, undefined, `${item.slug}.html 内嵌配置不应残留 inside.left`);
    }
  }

  const showcaseHtml = readUtf8("site/cards/showcase.html");
  const showcaseMatch = showcaseHtml.match(/<script id="card-data" type="application\/json">([\s\S]*?)<\/script>/);
  assert.ok(showcaseMatch, "showcase.html 必须包含 card-data JSON");
  const showcasePayload = JSON.parse(showcaseMatch[1]);
  assert.equal(showcasePayload.cards.length, 6, "showcase.html 应包含 6 款卡片");
  for (const c of showcasePayload.cards) {
    assert.equal(c.inside, undefined, `showcase.html 中的 ${c.name} 不应残留 inside.left`);
  }

  const renderer = readUtf8("site/cards/assets/greeting-card.js");
  assert.ok(
    renderer.includes("function fx(i,t,e,{from:[n,s,r,a],largest:o,use:l},c,k){"),
    "greeting-card.js 的 fx() 应接收 paint 标志参数"
  );
  assert.ok(
    renderer.includes('else if(g[b]=k?_.data[M]:Math.max(_.data[M],_.data[M+1]),l==="art")'),
    "greeting-card.js 的 fx() 在 paint 工艺下应仅取 R 通道烫金蒙版，避免误把 G 通道油画光泽当不透明蒙版导致实心方块"
  );
  assert.ok(
    renderer.includes("fx(t,e,o,w,s,!!r.paint)"),
    "greeting-card.js 的 Eu() 调用 fx() 时应透传 !!r.paint"
  );
});

test("全站 UI 巡检与精修回归：一致性、防溢出、对齐与动效无冲突", () => {
  const styles = readUtf8("site/styles.css");
  const treeCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");

  const versionedPages = [
    "site/index.html",
    "site/kb/index.html",
    "site/kb/welcome-and-roadmap.html",
    "site/kb/academic-report-deai-guide.html",
    "site/kb/agent-hub-architecture.html",
    "site/kb/campus-autologin.html",
    "site/kb/chatgpt-plus-guide.html",
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/profile/index.html",
    "site/workshop/christmas-tree/index.html",
    "site/shop/index.html",
    "site/404.html",
  ];
  for (const rel of versionedPages) {
    const html = readUtf8(rel);
    assert.ok(
      html.includes('/styles.css?v=20261221d"'),
      `${rel} 应统一引用最新 styles.css?v=20261221d`
    );
  }
  assert.ok(
    readUtf8("site/workshop/christmas-tree/index.html").includes('tree-wall.css?v=20261221d"'),
    "圣诞树页应为 tree-wall.css 附加最新版本号防止缓存残留"
  );

  // 1. 知识宝库长链接移动端防溢出与表格移动端卡片化防挤压
  assert.ok(
    /\.kb-prose a,\s*\.kb-prose li\s*\{[\s\S]*?overflow-wrap:\s*anywhere;/.test(styles),
    "styles.css 应保证知识宝库正文长链接在移动端自动折行不溢出"
  );
  assert.equal(
    /\.kb-prose table\s*\{[^}]*min-width:\s*480px;/.test(styles),
    false,
    "styles.css 不应再使用固定 min-width: 480px 导致多列表格在 375px 手机端竖排挤压与截断"
  );
  assert.ok(
    /\.kb-prose tbody td\[data-label\]::before\s*\{[\s\S]*?content:\s*attr\(data-label\);/.test(styles),
    "styles.css 应在 <=640px 移动端通过 data-label 将知识宝库表格渲染为可读卡片"
  );

  // 2. 个人工坊小作品卡底栏基线对齐 + 定制台按钮等高 + 第 5 字体卡整行补齐
  assert.ok(
    /\.workshop-card-actions\s*\{[\s\S]*?margin-top:\s*auto;/.test(styles),
    "个人工坊互动作品卡底栏应使用 margin-top: auto 保持三卡基线对齐"
  );
  assert.ok(
    /\.studio-switcher \.tab-btn,\s*\.studio-switcher \.btn\s*\{[\s\S]*?min-height:\s*40px;/.test(styles),
    "3D 贺卡定制台右上角两个切换按钮应保持统一高度"
  );
  assert.ok(
    /\.font-chip:last-child:nth-child\(odd\)\s*\{[\s\S]*?grid-column:\s*1 \/ -1;/.test(styles),
    "正文字体选择器奇数末项应跨满两列，消除留白缺口"
  );

  // 3. Gemini 星星悬停采用独立 scale/rotate 属性避免与浮动画 transform 冲突
  assert.ok(
    /\.ai-mini-card:hover \.gemini-star-core\s*\{[\s\S]*?scale:\s*1\.09;[\s\S]*?rotate:\s*8deg;/.test(styles),
    "Gemini 星标悬停应使用独立 scale/rotate 属性与浮动关键帧平滑叠加"
  );

  // 4. 圣诞树按钮区规整为 2 列网格且支持 prefers-reduced-motion
  assert.ok(
    /\.action-btn-grid\s*\{[\s\S]*?display:\s*grid;[\s\S]*?grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\);/.test(treeCss),
    "圣诞树右侧操作按钮应采用对称 2 列网格"
  );
  assert.ok(
    /@media \(prefers-reduced-motion: reduce\)/.test(treeCss),
    "tree-wall.css 应尊重用户减少动态效果偏好"
  );
});

test("安全巡检高危+中危修复回归：悄悄话回复隔离、写接口 Content-Type/Origin、DO 持久化管理员限流、IPv6 /64、通用码强度、SRI/CSP 与去 Google Fonts", async () => {
  const mod = await import("../worker/blessing-tree/src/index.js");
  const { InviteRegistryDO, TreeRoomDO, normalizeRateLimitIp, timingSafeSecretEqual } = mod;
  const worker = mod.default;
  const { validateUniversalCodeStrength } = await import("../worker/blessing-tree/scripts/manage-invites.mjs");

  const makeStorage = () => {
    const map = new Map();
    return {
      _map: map,
      async get(k) { return map.get(k); },
      async put(k, v) { map.set(k, structuredClone(v)); },
    };
  };
  const wrapStub = (doInstance) => ({
    fetch: (input, init) =>
      doInstance.fetch(
        input instanceof Request
          ? input
          : new Request(input, init && init.body ? { ...init, duplex: "half" } : init)
      ),
  });

  const env = {
    ALLOWED_ORIGINS: "https://esmorang.dev,https://tree.esmorang.dev",
    PUBLIC_SITE_BASE: "https://esmorang.dev",
    DELIVERY_SITE_BASE: "https://tree.esmorang.dev",
    INVITE_HMAC_SECRET: "sec-test-hmac-secret-0123456789abcdef",
    ADMIN_SECRET: "sec-test-admin-secret-0123456789abcdef",
  };
  const inviteStorage = makeStorage();
  const inviteDO = new InviteRegistryDO({ storage: inviteStorage }, env);
  const rooms = new Map();
  env.INVITE_REGISTRY = { idFromName: () => "global", get: () => wrapStub(inviteDO) };
  env.TREE_ROOMS = {
    idFromName: (name) => name,
    get: (name) => {
      if (!rooms.has(name)) rooms.set(name, new TreeRoomDO({ storage: makeStorage() }, env));
      return wrapStub(rooms.get(name));
    },
  };

  // 1. 高危：本地分支 tree-wall.js 同步以 canRead 限制 ownerReply
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes('ownerReply: canRead ? o.ownerReply || "" : ""'), "tree-wall.js 本地模式必须按 canRead 过滤悄悄话回复");
  assert.equal(wallJs.includes('ownerReply: unlocked ? o.ownerReply || "" : ""'), false, "tree-wall.js 不应再仅按 unlocked 暴露悄悄话回复");

  // 2. 中危 ①：写接口强制 Content-Type: application/json 与合法 Origin
  const textPlainVerify = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "text/plain", "CF-Connecting-IP": "198.51.100.10" },
    body: JSON.stringify({ code: "ANY" }),
  }), env);
  assert.equal(textPlainVerify.status, 415, "非 application/json 的 POST verify 必须返回 415");

  const crossOriginPost = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees/ESMO26/ornaments", {
    method: "POST",
    headers: {
      Origin: "https://evil.example",
      "Content-Type": "text/plain",
      "CF-Connecting-IP": "198.51.100.11",
    },
    body: JSON.stringify({ message: "spam" }),
  }), env);
  assert.equal(crossOriginPost.status, 403, "非法 Origin 的跨站写请求必须直接返回 403");

  const textPlainOrnament = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees/ESMO26/ornaments", {
    method: "POST",
    headers: {
      Origin: "https://esmorang.dev",
      "Content-Type": "text/plain",
      "CF-Connecting-IP": "198.51.100.12",
    },
    body: JSON.stringify({ message: "spam" }),
  }), env);
  assert.equal(textPlainOrnament.status, 415, "挂祝福接口非 application/json 必须返回 415");

  // 3. 中危 ②：管理员限流持久化在 InviteRegistryDO 中，且跨 IPv6 /64 生效 + 定长密钥比较
  const workerSrc = readUtf8("worker/blessing-tree/src/index.js");
  assert.equal(workerSrc.includes("const adminFailState = new Map"), false, "不得再使用进程内存 Map 存储管理员限流状态");
  assert.equal(await timingSafeSecretEqual("short", "much-longer-secret"), false);
  assert.equal(await timingSafeSecretEqual("same-secret-123", "same-secret-123"), true);

  for (let i = 0; i < 10; i++) {
    const r = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/stats", {
      headers: {
        "X-Admin-Secret": `bad-${i}`,
        "CF-Connecting-IP": `2001:db8:cafe:0001::${(i + 1).toString(16)}`,
      },
    }), env);
    assert.equal(r.status, 403);
  }
  assert.ok(inviteStorage._map.has("adminAuthFails"), "管理员鉴权失败计数必须持久化写入 InviteRegistryDO storage");
  const lockedAdmin = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/stats", {
    headers: {
      "X-Admin-Secret": env.ADMIN_SECRET,
      "CF-Connecting-IP": "2001:0db8:cafe:1:abcd::9999",
    },
  }), env);
  assert.equal(lockedAdmin.status, 429, "同一 IPv6 /64 网段爆破管理员口令超限后必须触发 429 锁定");

  // 4. 中危 ④：IPv6 /64 归并 & 通用码最小复杂度校验
  assert.equal(normalizeRateLimitIp("2001:db8:abcd:1234::1"), "2001:0db8:abcd:1234::/64");
  assert.equal(normalizeRateLimitIp("2001:0db8:abcd:1234:ffff:eeee:dddd:0002"), "2001:0db8:abcd:1234::/64");
  assert.equal(normalizeRateLimitIp("::ffff:203.0.113.5"), "203.0.113.5");

  let v6Hit429 = false;
  for (let i = 0; i < 14; i++) {
    const r = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "CF-Connecting-IP": `2606:4700:1111:2222::${(i + 1).toString(16)}`,
      },
      body: JSON.stringify({ code: `ROTATE-${i}` }),
    }), env);
    if (r.status === 429) {
      v6Hit429 = true;
      break;
    }
  }
  assert.equal(v6Hit429, true, "同一 IPv6 /64 内轮换主机地址请求 /api/invite/verify 必须合并限流触发 429");

  assert.equal(validateUniversalCodeStrength("XMAS").ok, false, "过短通用码必须被拒绝");
  assert.equal(validateUniversalCodeStrength("ABCDEFGHIJKL").ok, false, "纯字母通用码必须被拒绝");
  assert.equal(validateUniversalCodeStrength("123456789012").ok, false, "纯数字通用码必须被拒绝");
  assert.equal(validateUniversalCodeStrength("AAAA1111AAAA").ok, false, "字符种类过少的通用码必须被拒绝");
  assert.equal(validateUniversalCodeStrength("XMAS-2026-K9M4").ok, true, "高强度字母+数字通用码应通过校验");

  // 5. 中危 ③：pre-commit 敏感文件拦截补齐 .wrangler 与台账/订单路径
  const hookScript = readUtf8("scripts/check-staged-secrets.sh");
  assert.ok(hookScript.includes(".wrangler/*|*/.wrangler/*"), "check-staged-secrets.sh 必须拦截 .wrangler 目录");
  assert.ok(hookScript.includes("wrangler-account.json"), "check-staged-secrets.sh 必须拦截 wrangler-account.json");
  assert.ok(hookScript.includes("*invites_registry*.json|*orders_registry*.json"), "check-staged-secrets.sh 必须拦截台账 JSON");
  assert.ok(hookScript.includes("site/cards/orders/*.html"), "check-staged-secrets.sh 必须拦截个人订单 HTML");

  // 6. 中危 ⑤：shop.js 轮询改用 X-Poll-Token 请求头，不把 token 放 URL query，并修复 $1/$3 替换
  const shopJs = readUtf8("site/shop.js");
  assert.equal(shopJs.includes("&token="), false, "shop.js 轮询订单状态不得将 pollToken 放入 URL query");
  assert.ok(shopJs.includes('"X-Poll-Token"'), "shop.js 应通过 X-Poll-Token 请求头传递 pollToken");
  assert.equal(shopJs.includes("() => `$1${uploadedPhotoDataUrl}$3`"), false, "shop.js 上传照片预览不应使用错误的字面 $1/$3 回调");

  // 7. 中危 ⑥：tree.js 外部脚本 SRI、tree.html 路径收窄、cards 独立页 CSP、tree 域清除 Google Fonts + HSTS
  const treeJs = readUtf8("site/tree.js");
  assert.ok(treeJs.includes("sha384-oHwoZ9HyKv5ark5VOH+XWdbNfmhYtptAOBuV8plz6mAfXvTA6d8fULuYllWouEK2"), "tree.js 必须为 MediaPipe hands.js 配置固定 SHA-384 SRI");
  assert.ok(treeJs.includes("s.integrity = integrity"), "tree.js loadScript 必须应用 integrity 属性");
  const treeHtml = readUtf8("site/tree.html");
  assert.ok(treeHtml.includes("https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/"), "tree.html CSP 应将 jsDelivr 白名单收窄至固定 MediaPipe 版本路径");

  const cardPages = [
    "site/cards/christmas-vintage.html",
    "site/cards/forest-botanical.html",
    "site/cards/newyear-red-gold.html",
    "site/cards/seaside-sunset.html",
    "site/cards/spring-sakura.html",
    "site/cards/starry-birthday.html",
    "site/cards/showcase.html",
  ];
  for (const rel of cardPages) {
    const html = readUtf8(rel);
    assert.ok(html.includes('http-equiv="Content-Security-Policy"'), `${rel} 必须包含 CSP meta`);
    assert.ok(html.includes('name="referrer"'), `${rel} 必须包含 referrer meta`);
    const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
    const scriptSrc = (csp.match(/script-src[^;]+/) || [""])[0];
    assert.equal(scriptSrc.includes("'unsafe-inline'"), false, `${rel} script-src 不应包含 'unsafe-inline'`);
    assert.ok(scriptSrc.includes("https://esmorang.dev"), `${rel} script-src 应包含 https://esmorang.dev 以兼容 sandbox iframe`);
  }
  const buildCardsPy = readUtf8("card-studio/build_cards.py");
  assert.ok(buildCardsPy.includes('http-equiv="Content-Security-Policy"'), "build_cards.py 模板必须注入 CSP");

  const deliveryPageSrc = readUtf8("worker/blessing-tree/src/delivery-page.js");
  assert.equal(deliveryPageSrc.includes("fonts.googleapis.com"), false, "delivery-page.js 不应再请求 Google Fonts");
  assert.equal(deliveryPageSrc.includes("fonts.gstatic.com"), false, "delivery-page.js 不应再引用 fonts.gstatic.com");
  assert.equal(workerSrc.includes("fonts.googleapis.com"), false, "Worker 独立树页 CSP 不应再残留 fonts.googleapis.com");
  assert.equal(workerSrc.includes("fonts.gstatic.com"), false, "Worker 独立树页 CSP 不应再残留 fonts.gstatic.com");

  const healthRes = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/health"), env);
  assert.ok((healthRes.headers.get("Strict-Transport-Security") || "").includes("max-age=31536000"), "tree-api 响应必须包含 HSTS");
});

test("Cloudflare Pages 迁移配置：_headers 分层缓存合法、Pretty URLs 绝对路径一致、验收脚本与热备完整", async () => {
  const headersRaw = readUtf8("site/_headers");
  const blocks = [];
  let current = null;
  for (const rawLine of headersRaw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (!/^\s/.test(rawLine)) {
      current = { pattern: trimmed, lines: [] };
      blocks.push(current);
    } else {
      assert.ok(current, `_headers 存在无所属路由的缩进行: ${rawLine}`);
      current.lines.push(trimmed);
    }
  }

  assert.ok(blocks.length >= 10 && blocks.length <= 100, `_headers 规则块数量应在 10~100 之间，实际 ${blocks.length}`);
  const byPattern = new Map(blocks.map((b, idx) => [b.pattern, { ...b, idx }]));

  const defaultBlock = byPattern.get("/*");
  assert.ok(defaultBlock, "_headers 必须包含全站默认 /* 规则");
  assert.ok(defaultBlock.lines.includes("Cache-Control: public, max-age=0, must-revalidate"), "/* 必须默认短缓存防 HTML 卡旧版");
  assert.ok(defaultBlock.lines.includes("X-Content-Type-Options: nosniff"), "/* 必须设置 X-Content-Type-Options: nosniff");
  assert.ok(defaultBlock.lines.includes("X-Frame-Options: SAMEORIGIN"), "/* 必须使用 SAMEORIGIN 以允许同源贺卡 iframe");
  assert.equal(headersRaw.includes("X-Frame-Options: DENY"), false, "_headers 严禁使用 DENY 误杀同源贺卡 iframe");
  assert.ok(defaultBlock.lines.includes("Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()"), "全站默认 /* 应收紧 camera=()");
  for (const treeRoute of ["/tree", "/tree.html"]) {
    const tb = byPattern.get(treeRoute);
    assert.ok(tb, `_headers 必须为 ${treeRoute} 单独配置摄像头放行`);
    const detIdx = tb.lines.indexOf("! Permissions-Policy");
    const ppIdx = tb.lines.findIndex((l) => l.startsWith("Permissions-Policy: camera=(self)"));
    assert.ok(detIdx !== -1 && ppIdx > detIdx, `${treeRoute} 覆写 Permissions-Policy 前必须先 ! Permissions-Policy 并允许 camera=(self)`);
  }

  const previewBlock = byPattern.get("https://:project.pages.dev/*");
  assert.ok(previewBlock && previewBlock.lines.includes("X-Robots-Tag: noindex"), "预览域必须配置 X-Robots-Tag: noindex 防搜索引擎重复收录");

  const prodBlock = byPattern.get("https://esmorang.dev/*");
  assert.ok(prodBlock && prodBlock.lines.some((l) => l.startsWith("Strict-Transport-Security:")), "生产域应配置 HSTS");
  assert.equal(prodBlock.lines.some((l) => l.includes("includeSubDomains")), false, "HSTS 不应带 includeSubDomains 以保留子域与回滚弹性");

  // 除 /* 外，所有自定义 Cache-Control 的子规则必须先 detach `! Cache-Control` 避免响应头重复拼接
  for (const b of blocks) {
    if (b.pattern === "/*") continue;
    const ccIdx = b.lines.findIndex((l) => l.startsWith("Cache-Control:"));
    if (ccIdx !== -1) {
      const detachIdx = b.lines.indexOf("! Cache-Control");
      assert.ok(detachIdx !== -1 && detachIdx < ccIdx, `${b.pattern} 覆写 Cache-Control 前必须先写 ! Cache-Control`);
    }
  }

  // /assets/fonts/fonts.json 必须在 /assets/fonts/* 之后覆盖为短缓存
  const fontsWild = byPattern.get("/assets/fonts/*");
  const fontsJson = byPattern.get("/assets/fonts/fonts.json");
  assert.ok(fontsWild && fontsJson && fontsJson.idx > fontsWild.idx, "/assets/fonts/fonts.json 规则必须排在 /assets/fonts/* 之后");
  assert.ok(fontsWild.lines.some((l) => l.includes("max-age=31536000") && l.includes("immutable")), "字体目录应为 1 年 immutable 缓存");
  assert.ok(fontsJson.lines.some((l) => l.includes("max-age=300")), "fonts.json 应覆盖为 5 分钟短缓存");

  // 检查所有 HTML 页面无非根相对路径 href/src（兼容 Cloudflare Pages Pretty URLs 308 去后缀）
  function collectHtmlFiles(dirRel) {
    const out = [];
    for (const entry of fs.readdirSync(path.join(ROOT, dirRel), { withFileTypes: true })) {
      const rel = path.posix.join(dirRel, entry.name);
      if (entry.isDirectory()) out.push(...collectHtmlFiles(rel));
      else if (entry.isFile() && entry.name.endsWith(".html")) out.push(rel);
    }
    return out;
  }
  const htmlFiles = collectHtmlFiles("site");
  assert.ok(htmlFiles.length >= 15, `全站 HTML 文件数量异常: ${htmlFiles.length}`);
  for (const rel of htmlFiles) {
    const html = readUtf8(rel);
    const badMatches = html.match(/(?:src|href)="(?![/#]|https?:|mailto:|data:|blob:)[^"]+"/g);
    assert.equal(badMatches, null, `${rel} 存在非根相对路径，可能受 Pretty URLs 影响: ${badMatches}`);
  }

  // 验证迁移验收脚本导出逻辑与本地静态文件一致性
  const verifier = await import(new URL("../scripts/verify-pages-migration.mjs", import.meta.url));
  assert.equal(verifier.validateCacheControlHeader("public, max-age=31536000, immutable", ["max-age=31536000", "immutable"]).ok, true);
  assert.equal(verifier.validateCacheControlHeader("public, max-age=0, must-revalidate, public, max-age=31536000", ["max-age=31536000"]).ok, false);
  for (const item of [...verifier.PAGE_CHECKS, ...verifier.CACHE_CHECKS]) {
    const cleanPath = item.path.split("?")[0];
    const targetRel = cleanPath.endsWith("/") ? path.posix.join("site", cleanPath, "index.html") : path.posix.join("site", cleanPath);
    assert.ok(fs.existsSync(path.join(ROOT, targetRel)), `验收脚本检查的路径对应文件不存在: ${item.path} -> ${targetRel}`);
  }

  // 确认 GitHub Pages 热备回滚工作流完好保留
  const deployPagesYml = readUtf8(".github/workflows/deploy-pages.yml");
  assert.ok(deployPagesYml.includes("actions/deploy-pages@v4") && deployPagesYml.includes('path: "site"'), "GitHub Pages 热备部署工作流必须保留以支持快速回滚");
});

test("3D 贺卡即时发卡前端与跨域共享资源头回归：无 30 秒等待文案、ready 即刻展示、共享资源支持 card.esmorang.dev 跨域", () => {
  const shopJs = readUtf8("site/shop.js");
  assert.equal(shopJs.includes("约 30 秒后生效"), false, "shop.js 不应再提示「约 30 秒后生效」");
  assert.ok(
    shopJs.includes('res.orderStatus === "ready"') && shopJs.includes("已生效，可直接复制或打开分享。"),
    "shop.js 应在后端返回 orderStatus=ready 时立即显示链接已生效而无需等待轮询"
  );
  const workshopHtml = readUtf8("site/workshop/index.html");
  assert.ok(workshopHtml.includes('/shop.js?v=20261221d"'), "工坊页应引用最新版本号的 shop.js");

  const headersRaw = readUtf8("site/_headers");
  for (const route of [
    "/assets/fonts/*",
    "/cards/assets/fonts/*",
    "/cards/assets/greeting-card.js",
    "/assets/thumbs/*",
    "/cards/assets/artworks/*",
  ]) {
    const escaped = route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const blockRe = new RegExp(`^${escaped}\\r?\\n(?:[ \\t]+.+\\r?\\n?)+`, "m");
    const match = headersRaw.match(blockRe);
    assert.ok(match && match[0].includes("Access-Control-Allow-Origin: *"), `_headers 必须为 ${route} 配置 Access-Control-Allow-Origin: * 以支持 card.esmorang.dev 跨域加载`);
  }
});

test("Gemini 3 个月代开改走客服人工下单引导页：工坊页卡片改链改文且引导页结构完整", () => {
  const workshopHtml = readUtf8("site/workshop/index.html");
  const geminiCardMatch = workshopHtml.match(
    /<article class="ai-mini-card">[\s\S]*?<h3>Gemini 3 个月代开<\/h3>[\s\S]*?<\/article>/
  );
  assert.ok(geminiCardMatch, "工坊页必须保留 Gemini 3 个月代开卡片");
  const geminiCard = geminiCardMatch[0];
  assert.ok(geminiCard.includes('<span class="ai-product-tag">客服下单</span>'), "角标应调整为 客服下单");
  assert.equal(geminiCard.includes("自动发货"), false, "Gemini 3 个月代开卡片不应保留 自动发货 角标");
  assert.ok(geminiCard.includes("¥38 / 3 个月 · 客服人工下单"), "底部文案应同步标价 ¥38 / 3 个月 与客服人工下单");
  assert.equal(geminiCard.includes("实时报价见店铺"), false, "Gemini 3 个月代开卡片底部不应再显示 实时报价见店铺");
  assert.ok(geminiCard.includes('href="/workshop/gemini-3m/"'), "查看商品链接应指向 /workshop/gemini-3m/");

  const guideHtml = readUtf8("site/workshop/gemini-3m/index.html");
  const tgUrl = "https://t.me/ESMORANG";
  assert.ok(guideHtml.includes('rel="canonical" href="https://esmorang.dev/workshop/gemini-3m/"'), "引导页 canonical 必须正确");
  assert.ok(guideHtml.includes(`href="${tgUrl}"`), "引导页必须包含可点击的 Telegram 客服链接");
  assert.ok(guideHtml.includes(`data-copy-text="${tgUrl}"`), "引导页一键复制按钮应复制新 Telegram 链接");
  assert.equal(guideHtml.includes("t.me/contact"), false, "引导页不应残留失效的 t.me/contact 链接");
  assert.ok(guideHtml.includes("68510766"), "引导页必须展示客服 QQ 号 68510766");
  const tgPos = guideHtml.indexOf(`href="${tgUrl}"`);
  const qqPos = guideHtml.indexOf("QQ：68510766");
  assert.ok(tgPos >= 0 && qqPos > tgPos, "引导页应优先展示 Telegram 客服联系方式，其次再展示 QQ 68510766");
  assert.equal(guideHtml.includes("2864096130"), false, "引导页不应再残留旧客服 QQ 号 2864096130");
  assert.ok(guideHtml.includes("¥38 / 3 个月"), "引导页必须醒目展示价格 ¥38 / 3 个月");
  assert.ok(guideHtml.includes("ESMORANG"), "引导页必须展示客服昵称 ESMORANG");
  assert.ok(guideHtml.includes('data-copy-text="68510766"'), "引导页必须提供一键复制 QQ 号按钮");
  assert.ok(guideHtml.includes('data-copy-msg="已复制客服 QQ：68510766"'), "引导页复制提示文案应同步 QQ 号");
  assert.ok(guideHtml.includes("加 Telegram 或 QQ 付款"), "下单步骤应同步为加 Telegram 或 QQ 付款拿卡密");
  assert.ok(guideHtml.includes('href="https://redeem.esmorang.dev/"'), "引导页必须提供 redeem.esmorang.dev 兑换站入口");
  assert.ok(guideHtml.includes('href="/workshop/"'), "引导页必须提供返回个人工坊入口");
  assert.equal(guideHtml.includes("从原店铺下架"), false, "引导页标题下方导语不应再出现「从原店铺下架」字样");
  assert.ok(guideHtml.includes("添加下方客服 Telegram 或 QQ 付款后领取卡密，再到兑换站自助激活。"), "引导页应保留通顺的下单激活说明");
  assert.ok(guideHtml.includes('/styles.css?v=20261221d"'), "引导页应引用带最新版本号的 styles.css");
  assert.ok(/src="\/app\.js(?:\?v=[^"]+)?"/.test(guideHtml), "引导页应引入 app.js 以启用一键复制与 Toast 提示");
});

test("知识宝库已下架两篇代理/住宅IP教程：页面、源码、图片资产与全部索引已彻底移除", () => {
  for (const removed of [
    "kb-studio/posts/01-static-residential-ip-guide.md",
    "kb-studio/posts/02-xuelian-pro-guide.md",
    "site/kb/static-residential-ip-guide.html",
    "site/kb/xuelian-pro-guide.html",
    "kb-studio/assets/static-residential-ip",
    "kb-studio/assets/xuelian-pro",
    "site/kb/assets/static-residential-ip",
    "site/kb/assets/xuelian-pro",
  ]) {
    assert.equal(fs.existsSync(path.join(ROOT, removed)), false, `已下架教程及资产不应残留: ${removed}`);
  }

  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const slugs = manifest.posts.map((p) => p.slug);
  assert.equal(slugs.includes("static-residential-ip-guide"), false, "知识宝库清单不应再包含 static-residential-ip-guide");
  assert.equal(slugs.includes("xuelian-pro-guide"), false, "知识宝库清单不应再包含 xuelian-pro-guide");
  assert.ok(slugs.includes("academic-report-deai-guide") && slugs.includes("welcome-and-roadmap"), "知识宝库清单应保留降AIGC教程与目录");
  assert.equal(manifest.count, slugs.length);

  for (const rel of [
    "site/kb/index.html",
    "site/kb/welcome-and-roadmap.html",
    "site/kb/academic-report-deai-guide.html",
    "site/kb/agent-hub-architecture.html",
    "site/kb/campus-autologin.html",
    "site/sitemap.xml",
    "site/index.html",
  ]) {
    const content = readUtf8(rel);
    for (const forbidden of ["xuelian-pro-guide", "static-residential-ip-guide", "雪莲Pro", "PeakPassVPN"]) {
      assert.equal(content.includes(forbidden), false, `${rel} 不应再引用已下架教程: ${forbidden}`);
    }
  }

  const redirects = readUtf8("site/_redirects");
  for (const rule of [
    "/kb/xuelian-pro-guide /kb/ 301",
    "/kb/xuelian-pro-guide.html /kb/ 301",
    "/kb/static-residential-ip-guide /kb/ 301",
    "/kb/static-residential-ip-guide.html /kb/ 301",
  ]) {
    assert.ok(redirects.includes(rule), `site/_redirects 必须配置旧链接 301 跳转规则: ${rule}`);
  }

  const gitignore = readUtf8(".gitignore");
  assert.ok(gitignore.includes("kb-studio/_local-archive/"), ".gitignore 必须忽略本地归档目录 kb-studio/_local-archive/ 防止误提交上线");
});

test("知识宝库新增降 AIGC 开源流程教程：事实脱敏完整、下载包可用且列表目录与站点地图同步", () => {
  const md = readUtf8("kb-studio/posts/03-academic-report-deai-guide.md");
  const html = readUtf8("site/kb/academic-report-deai-guide.html");
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const sitemap = readUtf8("site/sitemap.xml");

  const zipRelSrc = "kb-studio/assets/academic-report-deai/academic-report-deai-scripts.zip";
  const zipRelSite = "site/kb/assets/academic-report-deai/academic-report-deai-scripts.zip";
  for (const rel of [zipRelSrc, zipRelSite]) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `缺少开源脚本打包文件: ${rel}`);
    const buf = fs.readFileSync(abs);
    assert.ok(buf.length > 5 * 1024, `开源脚本打包文件体积异常偏小: ${rel}`);
    assert.equal(buf[0], 0x50, `${rel} 应为合法 ZIP 魔数 (PK)`);
    assert.equal(buf[1], 0x4b, `${rel} 应为合法 ZIP 魔数 (PK)`);
  }

  // Verify zip contents via Python zipfile (cross-platform, zero deps)
  const pyBin = process.platform === "win32" ? "python" : "python3";
  execFileSync(
    pyBin,
    [
      "-c",
      [
        "import zipfile, sys",
        `zf = zipfile.ZipFile(${JSON.stringify(path.join(ROOT, zipRelSite))})`,
        "names = set(zf.namelist())",
        "required = [",
        "  'academic-report-deai/README.md',",
        "  'academic-report-deai/LICENSE',",
        "  'academic-report-deai/SKILL.md',",
        "  'academic-report-deai/requirements.txt',",
        "  'academic-report-deai/examples/sample-report.md',",
        "  'academic-report-deai/docs/deai-style-guide.md',",
        "  'academic-report-deai/docs/free-detectors-and-audit.md',",
        "  'academic-report-deai/scripts/check_text_metrics.py',",
        "  'academic-report-deai/scripts/local_neural_detect.py',",
        "  'academic-report-deai/scripts/build_report_docx.py',",
        "  'academic-report-deai/scripts/export_word_pdf.ps1',",
        "]",
        "missing = [r for r in required if r not in names]",
        "assert not missing, f'ZIP 缺少文件: {missing}'",
        "forbidden = ['/Users/', '/home/', 'C:\\\\', 'D:\\\\', '机器人工程', '自动化学报', '自动控制原理', 'My-Knowledge-Library', 'esmorang-agent-hub', 'VOICE_STYLE', 'lieflat']",
        "for n in names:",
        "  if n.endswith('/'): continue",
        "  txt = zf.read(n).decode('utf-8')",
        "  for bad in forbidden:",
        "    assert bad not in txt, f'ZIP 内文件 {n} 包含未脱敏/私密字段: {bad}'",
      ].join("\n"),
    ],
    { cwd: ROOT, stdio: "pipe" }
  );

  for (const required of [
    "我的课程报告实测",
    "Phrasly.AI",
    "100%",
    "77.2%",
    "96 百分位",
    "78.7 字",
    "62.6%",
    "14.6 个百分点",
    "-0.264",
    "12 段过关",
    "2.0%",
    "197/8,881",
    "0/8 低风险",
    "66.87%",
    "33.13%",
    "yuchuantian/AIGC_detector_zhv3",
    "check_text_metrics.py",
    "local_neural_detect.py",
    "build_report_docx.py",
    "export_word_pdf.ps1",
    "38–48 字",
    "180–250 字",
    "锁绿改红",
    "/kb/assets/academic-report-deai/academic-report-deai-scripts.zip",
    "https://github.com/ESMORANG/academic-report-deai",
    "MIT 协议",
  ]) {
    assert.ok(md.includes(required), `03-academic-report-deai-guide.md 缺少关键事实或入口: ${required}`);
    assert.ok(html.includes(required), `academic-report-deai-guide.html 缺少关键事实或入口: ${required}`);
  }

  for (const imgRel of [
    "/kb/assets/academic-report-deai/01-four-rounds-aigc-drop.png",
    "/kb/assets/academic-report-deai/01a-phrasly-r1-100pct-report.png",
    "/kb/assets/academic-report-deai/02e-zhuque-r2-sample-0pct.png",
    "/kb/assets/academic-report-deai/02b-paperrr-r2-77pct-report.png",
    "/kb/assets/academic-report-deai/02c-paperrr-r3-62pct-report.png",
    "/kb/assets/academic-report-deai/02d-youdao-xueshucha-r4-2pct-hd.png",
    "/kb/assets/academic-report-deai/02-zhuque-report-real-summary.png",
    "/kb/assets/academic-report-deai/03-six-stage-workflow.png",
    "/kb/assets/academic-report-deai/04-double-kill-style-zone.png",
    "/kb/assets/academic-report-deai/05-local-metrics-real-run.png",
  ]) {
    assert.ok(md.includes(imgRel), `03-academic-report-deai-guide.md 缺少配图引用: ${imgRel}`);
    assert.ok(html.includes(`class="kb-zoomable" src="${imgRel}"`), `academic-report-deai-guide.html 应以灯箱图方式嵌入: ${imgRel}`);
    const siteImg = path.join(ROOT, "site", imgRel.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(siteImg) && fs.statSync(siteImg).size > 10 * 1024, `站点配图不存在或异常偏小: ${imgRel}`);
  }
  assert.equal(html.includes("<figcaption>"), false, "降 AIGC 教程不应自动生成冗余小字图注");

  const mainHtml = (html.match(/<main[\s\S]*<\/main>/) || [html])[0];
  for (const forbidden of [
    "机器人工程",
    "自动化学报",
    "自动控制原理",
    "大二",
    "保研",
    "My-Knowledge-Library",
    "VOICE_STYLE",
    "lieflat-less-ai-tone",
    "esmorang-agent-hub",
    "/Users/",
    "muse.ai",
  ]) {
    assert.equal(md.includes(forbidden), false, `降 AIGC 教程源码不应泄露脱敏外信息: ${forbidden}`);
    assert.equal(mainHtml.includes(forbidden), false, `降 AIGC 教程正文不应泄露脱敏外信息: ${forbidden}`);
  }

  const post = manifest.posts.find((p) => p.slug === "academic-report-deai-guide");
  assert.ok(post, "kb/manifest.json 必须登记 academic-report-deai-guide");
  assert.equal(post.url, "/kb/academic-report-deai-guide");
  assert.ok(kbIndex.includes('href="/kb/academic-report-deai-guide"'), "知识宝库列表页必须展示降 AIGC 教程卡片");
  assert.ok(roadmapHtml.includes('href="/kb/academic-report-deai-guide"'), "知识宝库目录页必须登记降 AIGC 教程");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/academic-report-deai-guide"), "sitemap.xml 必须收录降 AIGC 教程");
});

test("知识宝库全站表格移动端卡片化适配回归：所有表格单元格含 data-label 且 <=640px 无竖排挤压", () => {
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  let totalTables = 0;
  for (const post of manifest.posts) {
    const html = readUtf8(`site/kb/${post.slug}.html`);
    const tables = html.match(/<table\b[\s\S]*?<\/table>/g) || [];
    totalTables += tables.length;
    for (const table of tables) {
      assert.ok(/<table\s+data-cols="\d+">/.test(table), `${post.slug}.html 表格应标记 data-cols 列数`);
      const tds = table.match(/<td\b[^>]*>/g) || [];
      assert.ok(tds.length > 0, `${post.slug}.html 表格应包含 tbody td`);
      for (const td of tds) {
        assert.ok(/data-label="[^"]+"/.test(td), `${post.slug}.html 表格单元格缺少 data-label 以支持移动端卡片堆叠: ${td}`);
      }
    }
  }
  assert.ok(totalTables >= 5, `知识宝库应覆盖全部 >=5 张文章表格，实际检测到 ${totalTables} 张`);

  const styles = readUtf8("site/styles.css");
  const mobileBlockIdx = styles.indexOf("@media (max-width: 640px)");
  assert.ok(mobileBlockIdx > 0, "styles.css 必须包含 @media (max-width: 640px) 移动端媒体查询");
  const mobileCss = styles.slice(mobileBlockIdx);
  assert.ok(mobileCss.includes(".kb-prose table") && mobileCss.includes("display: block;") && mobileCss.includes("min-width: 0;"), "移动端知识宝库表格应切换为全宽卡片堆叠布局");
  assert.ok(mobileCss.includes(".kb-prose tbody td:first-child") && mobileCss.includes("white-space: normal;"), "移动端首列单元格必须取消 nowrap 避免挤压后列");
  assert.ok(mobileCss.includes("content: attr(data-label);"), "移动端表格卡片必须展示列头标签");

  const kbJs = readUtf8("site/kb/kb.js");
  assert.ok(kbJs.includes('td.setAttribute("data-label", headers[idx])'), "kb.js 应保留手写表格 data-label 自动补全兜底");
});

test("知识宝库全部文章标题精简且与列表卡片、文章页和 manifest 同步", () => {
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const kbIndex = readUtf8("site/kb/index.html");
  const expectedTitles = {
    "agent-hub-architecture": "多机AI调度中枢：我的Hub",
    "academic-report-deai-guide": "课程报告降AIGC率：100%到2.0%",
    "welcome-and-roadmap": "知识宝库目录",
  };
  for (const [slug, title] of Object.entries(expectedTitles)) {
    const post = manifest.posts.find((p) => p.slug === slug);
    assert.ok(post, `manifest 缺少 ${slug}`);
    assert.equal(post.title, title, `${slug} manifest 标题应为精简版`);
    assert.ok(title.length <= 22, `${slug} 标题过长: ${title}`);
    assert.ok(kbIndex.includes(`<h2><a href="/kb/${slug}">${title}</a></h2>`), `列表页卡片应显示精简标题: ${title}`);
    const pageHtml = readUtf8(`site/kb/${slug}.html`);
    assert.ok(pageHtml.includes(`<h1>${title}</h1>`), `${slug}.html H1 应同步精简标题`);
    assert.ok(pageHtml.includes(`<title>${title} · 知识宝库 · ESMORANG</title>`), `${slug}.html <title> 应同步精简标题`);
  }
});

test("知识宝库新增多机调度中枢教程：事实基线完整、架构与数据图 SVG 合法、严格脱敏且不开源，列表目录与站点地图同步", () => {
  const mdRel = "kb-studio/posts/04-agent-hub-architecture.md";
  const htmlRel = "site/kb/agent-hub-architecture.html";
  assert.ok(fs.existsSync(path.join(ROOT, mdRel)), `缺少源码文件: ${mdRel}`);
  assert.ok(fs.existsSync(path.join(ROOT, htmlRel)), `缺少构建产物: ${htmlRel}`);

  const md = readUtf8(mdRel);
  const html = readUtf8(htmlRel);
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const sitemap = readUtf8("site/sitemap.xml");

  for (const required of [
    "hub.esmorang.dev",
    "Cloudflare Workers",
    "Durable Objects",
    "MacBook",
    "Windows",
    "并发上限稳在了 2",
    "12%",
    "6%",
    "3%",
    "0.8%",
    "gemini-4-hydrogen",
    "gemini-4-neon",
    "PreToolUse",
    "watch_active.py",
    "continue_task",
    "chrome-devtools",
    "1.84B",
    "561",
    "89.2%",
    "93.7%",
    "假完成",
    "完成监听漏报",
    "休眠假在线",
    "隔离 HOME",
    "额度数据过期不切号",
    "代码目前不开源",
  ]) {
    assert.ok(md.includes(required), `${mdRel} 缺少核心事实: ${required}`);
    assert.ok(html.includes(required), `${htmlRel} 缺少核心事实: ${required}`);
  }

  const svgs = [
    "/kb/assets/agent-hub/00-pain-points-vs-hub.svg",
    "/kb/assets/agent-hub/01-hub-architecture.svg",
    "/kb/assets/agent-hub/02-quota-tier-and-switching.svg",
    "/kb/assets/agent-hub/03-real-usage-and-pool-overview.svg",
    "/kb/assets/agent-hub/05-safety-gate-and-lifecycle.svg",
    "/kb/assets/agent-hub/06-five-pitfalls-map.svg",
    "/kb/assets/agent-hub/07-minimal-rebuild-roadmap.svg",
  ];
  const realShot = "/kb/assets/agent-hub/04-hub-dashboard-quota-real.jpg";
  for (const imgRel of [...svgs, realShot]) {
    assert.ok(md.includes(imgRel), `${mdRel} 缺少图表或截图引用: ${imgRel}`);
    assert.ok(html.includes(`class="kb-zoomable" src="${imgRel}"`), `${htmlRel} 应以可放大灯箱图嵌入: ${imgRel}`);
    const siteImgPath = path.join(ROOT, "site", imgRel.replace(/^\/+/, ""));
    const srcImgPath = path.join(ROOT, "kb-studio", imgRel.replace(/^\/kb\//, ""));
    assert.ok(fs.existsSync(srcImgPath) && fs.existsSync(siteImgPath), `资产缺失: ${imgRel}`);
    if (imgRel.endsWith(".svg")) {
      const svgText = fs.readFileSync(siteImgPath, "utf8");
      assert.ok(svgText.includes("<svg ") && svgText.includes("viewBox="), `SVG 缺少根元素或 viewBox: ${imgRel}`);
      assert.equal(svgText.includes("&ge;"), false, `SVG 不应包含非法 XML 实体 &ge;: ${imgRel}`);
    } else {
      assert.ok(fs.statSync(siteImgPath).size > 20 * 1024, `真实看板截图异常偏小: ${imgRel}`);
    }
  }
  assert.equal(md.includes("muse.ai/files"), false, `${mdRel} 不得外链 muse.ai 临时图床`);
  assert.equal(html.includes("muse.ai/files"), false, `${htmlRel} 不得外链 muse.ai 临时图床`);

  // Validate all 7 SVGs parse cleanly with Python xml.etree.ElementTree
  const pyBin = process.platform === "win32" ? "python" : "python3";
  execFileSync(
    pyBin,
    [
      "-c",
      [
        "import glob, xml.etree.ElementTree as ET",
        `files = sorted(glob.glob(${JSON.stringify(path.join(ROOT, "site/kb/assets/agent-hub/*.svg"))}))`,
        "assert len(files) == 7, f'预期 7 张 SVG，实际 {len(files)}'",
        "for f in files: ET.parse(f)",
      ].join("\n"),
    ],
    { cwd: ROOT, stdio: "pipe" }
  );

  // Strict desensitivity & non-open-source boundary
  const mainHtml = (html.match(/<main[\s\S]*<\/main>/) || [html])[0];
  const allTextsToAudit = [
    { name: mdRel, text: md },
    { name: htmlRel, text: mainHtml },
    ...svgs.map((s) => ({ name: s, text: readUtf8(`site/${s.replace(/^\/+/, "")}`) })),
  ];
  const forbidden = [
    "github.com/",
    ".zip",
    "/Users/",
    "C:\\",
    "D:\\",
    "HUB_ADMIN_TOKEN",
    "vault.json",
    "ya29.",
    "机器人工程",
    "电赛",
    "自动控制原理",
    "学习通",
    "My-Knowledge-Library",
    "VOICE_STYLE",
    "lieflat",
    "丑话",
    "大白话说",
    "值回票价",
  ];
  const realEmailRe = /[A-Za-z0-9._%+-]{3,}@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
  for (const item of allTextsToAudit) {
    for (const bad of forbidden) {
      assert.equal(item.text.includes(bad), false, `${item.name} 不应包含敏感或开源外链字段: ${bad}`);
    }
    const emailHit = item.text.match(realEmailRe);
    assert.equal(emailHit, null, `${item.name} 疑似暴露未打码邮箱: ${emailHit && emailHit[0]}`);
  }

  const post = manifest.posts.find((p) => p.slug === "agent-hub-architecture");
  assert.ok(post, "kb/manifest.json 必须登记 agent-hub-architecture");
  assert.equal(post.url, "/kb/agent-hub-architecture");
  assert.ok(kbIndex.includes('href="/kb/agent-hub-architecture"'), "知识宝库列表页必须展示多机调度中枢卡片");
  assert.ok(roadmapHtml.includes('href="/kb/agent-hub-architecture"'), "知识宝库目录页必须登记多机调度中枢教程");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/agent-hub-architecture"), "sitemap.xml 必须收录多机调度中枢教程");
});

test("圣诞祝福树海报保存链路适配 iOS Safari / 手机内置浏览器 / 安卓 / 桌面端并具备长按兜底", async () => {
  const vm = await import("node:vm");
  const treeHtml = readUtf8("site/workshop/christmas-tree/index.html");
  const treeCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  const deliveryJs = readUtf8("worker/blessing-tree/src/delivery-page.js");

  // 1. HTML / Worker template / CSS / cache-busting checks
  for (const [label, src] of [
    ["site/workshop/christmas-tree/index.html", treeHtml],
    ["worker/blessing-tree/src/delivery-page.js", deliveryJs],
  ]) {
    assert.ok(src.includes('id="poster-preview-img"'), `${label} 海报弹窗应包含可长按保存的 <img> 预览节点`);
    assert.ok(src.includes('id="poster-save-tip"'), `${label} 海报弹窗应包含明确保存提示区域`);
    assert.ok(src.includes("tree-wall.js?v=20261216a"), `${label} 应升级 tree-wall.js 版本号清除移动端缓存`);
    assert.ok(src.includes("tree-wall.css?v=20261221d"), `${label} 应升级 tree-wall.css 版本号清除移动端缓存`);
  }
  assert.ok(
    /\.poster-preview-wrap \.poster-preview-img\s*\{[\s\S]*?-webkit-touch-callout:\s*default;/.test(treeCss),
    "tree-wall.css 必须显式启用 -webkit-touch-callout: default 以保障 iOS 长按保存"
  );
  assert.ok(
    /\.poster-save-tip\.is-emphasized\s*\{/.test(treeCss),
    "tree-wall.css 应提供兜底提示高亮样式"
  );
  assert.equal(
    wallJs.includes('a.href = elPosterCanvas.toDataURL("image/png");'),
    false,
    "tree-wall.js 不应再使用 detached <a href=data:...> 导致 iOS Safari 静默下载失败"
  );

  // 2. Execute tree-wall.js in lightweight VM sandbox to unit-test ESMORANG_POSTER_API across platforms
  const sandboxWindow = {
    location: { origin: "https://esmorang.dev", hostname: "esmorang.dev", search: "" },
    navigator: { userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", platform: "MacIntel", maxTouchPoints: 0 },
    addEventListener: () => {},
    history: { replaceState: () => {} },
    ESMORANG_UI: { showToast: () => {}, copyText: async () => {} },
  };
  const noopClassList = { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false };
  const sandbox = {
    window: sandboxWindow,
    self: sandboxWindow,
    document: {
      body: { classList: noopClassList, appendChild: () => {}, removeChild: () => {} },
      documentElement: { classList: noopClassList },
      getElementById: () => null,
      querySelectorAll: () => [],
      createElement: () => ({ style: {}, classList: noopClassList, setAttribute: () => {}, appendChild: () => {} }),
      addEventListener: () => {},
    },
    navigator: sandboxWindow.navigator,
    localStorage: { getItem: () => null, setItem: () => {} },
    URL,
    URLSearchParams,
    AbortController,
    Blob,
    File,
    Uint8Array,
    atob,
    Intl,
    console,
    setTimeout: () => 0,
    clearTimeout: () => {},
    setInterval: () => 0,
    clearInterval: () => {},
    fetch: () => new Promise(() => {}),
  };
  sandboxWindow.window = sandboxWindow;
  vm.runInNewContext(wallJs, sandbox);

  const api = sandboxWindow.ESMORANG_POSTER_API;
  assert.ok(api && typeof api.savePosterImage === "function", "应暴露 ESMORANG_POSTER_API 供海报保存链路校验");

  // 2a. Platform detection (iPhone Safari, iPadOS desktop UA, WeChat, Android, Desktop)
  const iosSafari = api.detectPosterPlatform({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
    platform: "iPhone",
    maxTouchPoints: 5,
  });
  assert.equal(iosSafari.isIOS, true);
  assert.equal(iosSafari.isMobile, true);
  assert.equal(iosSafari.isInAppWebView, false);

  const ipadDesktopUa = api.detectPosterPlatform({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 5,
  });
  assert.equal(ipadDesktopUa.isIOS, true, "iPadOS 桌面模式 UA 也应识别为 iOS");

  const wechatIos = api.detectPosterPlatform({
    userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.50",
    platform: "iPhone",
    maxTouchPoints: 5,
  });
  assert.equal(wechatIos.isIOS, true);
  assert.equal(wechatIos.isInAppWebView, true);

  const androidChrome = api.detectPosterPlatform({
    userAgent: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Mobile Safari/537.36",
    platform: "Linux armv8l",
    maxTouchPoints: 5,
  });
  assert.equal(androidChrome.isIOS, false);
  assert.equal(androidChrome.isAndroid, true);

  const macDesktop = api.detectPosterPlatform({
    userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
    platform: "MacIntel",
    maxTouchPoints: 0,
  });
  assert.equal(macDesktop.isIOS, false);
  assert.equal(macDesktop.isMobile, false);

  // 2b. dataUrlToBlob pure base64 decoding (CSP-safe without fetch(data:))
  const tinyPngDataUrl = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
  const blob = api.dataUrlToBlob(tinyPngDataUrl);
  assert.ok(blob instanceof Blob && blob.type === "image/png" && blob.size > 0, "dataUrlToBlob 应无须 fetch 即可正确解码 PNG Blob");
  const file = new File([blob], "christmas-tree-ESMO26.png", { type: "image/png" });
  const asset = {
    code: "ESMO26",
    filename: "christmas-tree-ESMO26.png",
    mimeType: "image/png",
    blob,
    file,
    objectUrl: "blob:https://esmorang.dev/fake-poster-id",
    previewUrl: tinyPngDataUrl,
  };

  // 2c. iOS Safari with Web Share file support -> invokes navigator.share({ files: [file] }) only
  let sharedPayload = null;
  let toasts = [];
  let tips = [];
  const iosShareRes = await api.savePosterImage({
    asset,
    platform: iosSafari,
    nav: {
      canShare: (payload) => Array.isArray(payload?.files) && payload.files.length === 1,
      share: async (payload) => { sharedPayload = payload; },
    },
    doc: null,
    onToast: (m) => toasts.push(m),
    onEmphasizeTip: (m) => tips.push(m),
  });
  assert.equal(iosShareRes.method, "share");
  assert.equal(iosShareRes.ok, true);
  assert.deepEqual(Object.keys(sharedPayload), ["files"], "iOS Safari share 应仅传 files 字段以确保系统弹出「存储图像」选项");
  assert.equal(sharedPayload.files[0].name, "christmas-tree-ESMO26.png");
  assert.ok(toasts.some((t) => t.includes("存储图像")));

  // 2d. iOS Safari user cancels Share Sheet (AbortError) -> gentle message, no error fallback
  toasts = [];
  tips = [];
  const abortErr = new Error("User cancelled");
  abortErr.name = "AbortError";
  const iosCancelRes = await api.savePosterImage({
    asset,
    platform: iosSafari,
    nav: {
      canShare: () => true,
      share: async () => { throw abortErr; },
    },
    doc: null,
    onToast: (m) => toasts.push(m),
    onEmphasizeTip: (m) => tips.push(m),
  });
  assert.equal(iosCancelRes.method, "share-cancelled");
  assert.equal(tips.length, 0, "用户主动取消系统分享时不应误报失败兜底");
  assert.ok(toasts.some((t) => t.includes("长按")));

  // 2e. iOS Safari without Web Share (or share rejected with NotAllowedError) -> explicit long-press guidance
  toasts = [];
  tips = [];
  const iosFallbackRes = await api.savePosterImage({
    asset,
    platform: iosSafari,
    nav: {
      canShare: () => false,
    },
    doc: null,
    onToast: (m) => toasts.push(m),
    onEmphasizeTip: (m) => tips.push(m),
  });
  assert.equal(iosFallbackRes.method, "long-press-fallback");
  assert.equal(iosFallbackRes.ok, false);
  assert.ok(tips.some((t) => t.includes("长按") && t.includes("照片")), "iOS 无法调起分享时必须高亮提示长按存相册");
  assert.ok(toasts.some((t) => t.includes("长按")), "iOS 兜底时必须给出明确 Toast 反馈");

  // 2f. Android Chrome & Desktop -> DOM-attached <a href="blob:..." download="..."> click & cleanup
  const makeMockDoc = () => {
    const events = [];
    const body = {
      appendChild(el) {
        el.parentNode = body;
        events.push({ type: "append", href: el.href, download: el.download });
      },
      removeChild(el) {
        el.parentNode = null;
        events.push({ type: "remove" });
      },
    };
    const doc = {
      body,
      createElement(tag) {
        assert.equal(tag, "a");
        const el = {
          href: "",
          download: "",
          rel: "",
          style: {},
          parentNode: null,
          click() {
            assert.equal(el.parentNode, body, "下载链接必须先挂载到 DOM 再触发 click()");
            events.push({ type: "click", href: el.href, download: el.download });
          },
        };
        return el;
      },
    };
    return { doc, events };
  };

  for (const [label, platform] of [
    ["Android Chrome", androidChrome],
    ["Desktop", macDesktop],
  ]) {
    const { doc, events } = makeMockDoc();
    toasts = [];
    const res = await api.savePosterImage({
      asset,
      platform,
      nav: {},
      doc,
      onToast: (m) => toasts.push(m),
      onEmphasizeTip: () => {},
    });
    assert.equal(res.method, "anchor-download", `${label} 应走 DOM 挂载的 Blob <a> download`);
    assert.equal(res.ok, true);
    assert.equal(events.length, 3, `${label} 应依次执行 append -> click -> remove`);
    assert.equal(events[1].type, "click");
    assert.equal(events[1].href, asset.objectUrl, `${label} 应优先使用 blob: Object URL 而非超长 data URL`);
    assert.equal(events[1].download, "christmas-tree-ESMO26.png");
    assert.ok(toasts.some((t) => t.includes("已开始下载")));
  }
});

test("3D 贺卡定制台 iPad 横/竖屏与 Safari iframe 防裁切布局回归", () => {
  const styles = readUtf8("site/styles.css");
  const workshopHtml = readUtf8("site/workshop/index.html");
  const buildCardsPy = readUtf8("card-studio/build_cards.py");
  const rendererJs = readUtf8("site/cards/assets/greeting-card.js");

  // 1. 外层舞台容器防 WebKit sticky + overflow:hidden 合成裁切，并绝对定位铺满 iframe + 动态视口高度
  assert.ok(
    /\.stage-shell\s*\{[\s\S]*?overflow:\s*clip;/.test(styles),
    ".stage-shell 应使用 overflow: clip 避免 iPadOS Safari sticky+iframe 合成层裁切"
  );
  assert.ok(
    /\.stage-viewport\s*\{[\s\S]*?flex:\s*none;[\s\S]*?100dvh/.test(styles),
    ".stage-viewport 应使用 flex: none 与 100dvh 动态视口高度适配 Safari 地址栏"
  );
  assert.ok(
    /\.stage-viewport iframe\s*\{[\s\S]*?position:\s*absolute;[\s\S]*?inset:\s*0;[\s\S]*?width:\s*100%;[\s\S]*?height:\s*100%;/.test(styles),
    ".stage-viewport iframe 应使用 position: absolute; inset: 0 避免 WebKit 百分比高度失效或裁切"
  );
  assert.ok(
    /id="studio-stage-frame"[\s\S]*?scrolling="no"/.test(workshopHtml),
    "定制台预览 iframe 应声明 scrolling=\"no\" 防止 iOS/iPadOS Safari 自动撑高或裁切"
  );

  // 2. iPad 横屏 (921px~1200px) 与 iPad 竖屏 (<=920px) 及手机端 (<=640px) 响应式规则完整
  assert.ok(
    /@media \(max-width:\s*1200px\) and \(min-width:\s*921px\)\s*\{[\s\S]*?\.stage-workspace\s*\{[\s\S]*?\.stage-viewport\s*\{[\s\S]*?100dvh/.test(styles),
    "styles.css 应为 iPad 横屏 (921px~1200px) 提供均衡分栏与适配 100dvh 的预览框高度"
  );
  assert.ok(
    /@media \(max-width:\s*920px\)\s*\{[\s\S]*?\.stage-viewport\s*\{[\s\S]*?height:\s*clamp\(580px,\s*74vw,\s*640px\);/.test(styles),
    "styles.css 应在 iPad 竖屏 (<=920px) 下匹配卡片比例的预览区高度，避免卡片与提示文案重叠"
  );
  assert.ok(
    /@media \(max-width:\s*920px\) and \(min-width:\s*641px\)\s*\{[\s\S]*?\.style-picker-grid\s*\{[\s\S]*?repeat\(6,/.test(styles),
    "styles.css 应在 iPad 竖屏 (641px~920px) 将 6 款封面缩略图紧凑单行排布"
  );
  assert.ok(
    /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.stage-viewport\s*\{[\s\S]*?height:\s*clamp\(460px,\s*128vw,\s*520px\);/.test(styles),
    "styles.css 应在 <=640px 手机端保持完整不重叠的预览高度"
  );

  // 3. 贺卡页内部改用 position: absolute（规避 iOS/iPadOS iframe 内 position: fixed 裁切 Bug）且渲染器监听视口变化
  const cardPages = [
    "site/cards/christmas-vintage.html",
    "site/cards/forest-botanical.html",
    "site/cards/newyear-red-gold.html",
    "site/cards/seaside-sunset.html",
    "site/cards/spring-sakura.html",
    "site/cards/starry-birthday.html",
    "site/cards/showcase.html",
  ];
  for (const rel of cardPages) {
    const html = readUtf8(rel);
    assert.ok(
      /\.gc\s*\{\s*position:\s*absolute;\s*inset:\s*0;\s*width:\s*100%;\s*height:\s*100%;/.test(html),
      `${rel} 的 .gc 应使用 position: absolute; inset: 0 规避 iPad Safari iframe position: fixed 裁切`
    );
    assert.equal(
      /\.gc\s*\{\s*position:\s*fixed;/.test(html),
      false,
      `${rel} 的 .gc 不应再使用 position: fixed`
    );
  }
  assert.ok(
    buildCardsPy.includes("position: absolute;") && buildCardsPy.includes("visualViewport"),
    "build_cards.py 应固化卡片 iframe absolute 布局与 visualViewport resize 监听"
  );
  assert.ok(
    rendererJs.includes("getBoundingClientRect()") &&
      rendererJs.includes("orientationchange") &&
      rendererJs.includes("visualViewport"),
    "greeting-card.js 应在窗口/方向/visualViewport 变化时重算画布尺寸并同步 DPR"
  );
});

test("知识宝库新增校园网自动重连开源教程：五张原绘 SVG、双机真实数据、移动端表格与脱敏边界完整", () => {
  const md = readUtf8("kb-studio/posts/05-campus-autologin.md");
  const html = readUtf8("site/kb/campus-autologin.html");
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const sitemap = readUtf8("site/sitemap.xml");

  for (const required of [
    "校园网自动重连",
    "CMCC-JSLAN",
    "wlan.jsyd139.com",
    "Clash Verge Rev",
    "https://github.com/ESMORANG/campus-autologin",
    "paramStr",
    "config.json",
    "8 成功 / 2 失败",
    "10 成功 / 0 失败",
    "平均 4.6 秒",
    "run-hidden.vbs",
    "StandardOutPath",
  ]) {
    assert.ok(md.includes(required), `05-campus-autologin.md 缺少关键事实或入口: ${required}`);
    assert.ok(html.includes(required), `campus-autologin.html 缺少关键事实或入口: ${required}`);
  }

  for (const imgRel of [
    "/kb/assets/campus-autologin/01-dorm-pain-vs-autologin.svg",
    "/kb/assets/campus-autologin/02-six-step-flow.svg",
    "/kb/assets/campus-autologin/03-dual-platform-architecture.svg",
    "/kb/assets/campus-autologin/04-config-adaptation-map.svg",
    "/kb/assets/campus-autologin/05-real-run-stats-and-logs.svg",
  ]) {
    assert.ok(md.includes(imgRel), `05-campus-autologin.md 缺少配图引用: ${imgRel}`);
    assert.ok(html.includes(`class="kb-zoomable" src="${imgRel}"`), `campus-autologin.html 应以灯箱图方式嵌入: ${imgRel}`);
    const siteImg = path.join(ROOT, "site", imgRel.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(siteImg) && fs.statSync(siteImg).size > 2048, `站点配图不存在或异常偏小: ${imgRel}`);
  }
  assert.equal(html.includes("<figcaption>"), false, "校园网自动重连教程不应生成冗余小字图注");

  const tables = html.match(/<table\b[\s\S]*?<\/table>/g) || [];
  assert.equal(tables.length, 3, "校园网自动重连教程应包含 3 张移动端自适应卡片表格");

  const mainHtml = (html.match(/<main[\s\S]*<\/main>/) || [html])[0];
  for (const forbidden of [
    "/Users/esmorang",
    "C:\\Users\\28640",
    "28640",
    "100.100.211.245",
    "My-Knowledge-Library",
    "VOICE_STYLE",
    "lieflat-less-ai-tone",
    "丑话说在前头",
  ]) {
    assert.equal(md.includes(forbidden), false, `校园网自动重连源码不应包含敏感或禁止字段: ${forbidden}`);
    assert.equal(mainHtml.includes(forbidden), false, `校园网自动重连正文不应包含敏感或禁止字段: ${forbidden}`);
  }

  const post = manifest.posts.find((p) => p.slug === "campus-autologin");
  assert.ok(post, "kb/manifest.json 必须登记 campus-autologin");
  assert.equal(post.title, "校园网自动重连");
  assert.equal(post.url, "/kb/campus-autologin");
  assert.ok(kbIndex.includes('href="/kb/campus-autologin"'), "知识宝库列表页必须展示校园网自动重连卡片");
  assert.ok(roadmapHtml.includes('href="/kb/campus-autologin"'), "知识宝库目录页必须登记校园网自动重连教程");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/campus-autologin"), "sitemap.xml 必须收录校园网自动重连教程");
});

test("上线前全站安全审计与逻辑边界回归：blessing-tree 竞态/越界/封存回复/robots、shop.js 脚本转义与 _headers 响应头", async () => {
  const mod = await import("../worker/blessing-tree/src/index.js");
  const { InviteRegistryDO, TreeRoomDO, sha256Hex, normalizeInviteCode } = mod;
  const worker = mod.default;

  const makeStorage = () => {
    const map = new Map();
    return {
      async get(k) { return map.get(k); },
      async put(k, v) { map.set(k, structuredClone(v)); },
    };
  };
  const wrapStub = (doInstance) => ({
    fetch: (input, init) =>
      doInstance.fetch(
        input instanceof Request
          ? input
          : new Request(input, init && init.body ? { ...init, duplex: "half" } : init)
      ),
  });

  const env = {
    ALLOWED_ORIGINS: "https://esmorang.dev,https://tree.esmorang.dev",
    PUBLIC_SITE_BASE: "https://esmorang.dev",
    DELIVERY_SITE_BASE: "https://tree.esmorang.dev",
    INVITE_HMAC_SECRET: "audit-hmac-secret-0123456789",
    ADMIN_SECRET: "audit-admin-secret-0123456789",
  };
  const inviteDO = new InviteRegistryDO({ storage: makeStorage() }, env);
  const rooms = new Map();
  let lastCreatePayload = null;
  env.INVITE_REGISTRY = { idFromName: () => "global", get: () => wrapStub(inviteDO) };
  env.TREE_ROOMS = {
    idFromName: (name) => name,
    get: (name) => {
      if (!rooms.has(name)) rooms.set(name, new TreeRoomDO({ storage: makeStorage() }, env));
      const stub = wrapStub(rooms.get(name));
      return {
        fetch: (input, init) => {
          const url = typeof input === "string" ? input : input.url;
          if (url.endsWith("/internal/create") && init?.body) {
            lastCreatePayload = JSON.parse(init.body);
          }
          return stub.fetch(input, init);
        },
      };
    },
  };

  // 1. tree.esmorang.dev /robots.txt & root 302 security headers
  const robotsRes = await worker.fetch(new Request("https://tree.esmorang.dev/robots.txt"), env);
  assert.equal(robotsRes.status, 200);
  assert.equal(await robotsRes.text(), "User-agent: *\nDisallow: /\n");
  assert.ok((robotsRes.headers.get("Strict-Transport-Security") || "").includes("max-age=31536000"));

  const rootRes = await worker.fetch(new Request("https://tree.esmorang.dev/"), env);
  assert.equal(rootRes.status, 302);
  assert.ok((rootRes.headers.get("Strict-Transport-Security") || "").includes("max-age=31536000"));
  assert.equal(rootRes.headers.get("X-Content-Type-Options"), "nosniff");
  assert.equal(rootRes.headers.get("X-Robots-Tag"), "noindex, nofollow");

  // 2. Seed single-use invite, verify, ensure invalid payload does NOT lock or burn invite, and inviteCode never leaks to TreeRoomDO
  const singleCode = "XMAS-AUDT-0001";
  const singleHash = await sha256Hex(normalizeInviteCode(singleCode));
  await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/seed", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_SECRET },
    body: JSON.stringify({ singleUseHashes: [{ hash: singleHash, label: "audit" }] }),
  }), env);

  const vRes = await (await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.50" },
    body: JSON.stringify({ code: singleCode }),
  }), env)).json();
  assert.equal(vRes.ok, true);

  const badTreeRes = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.50" },
    body: JSON.stringify({
      inviteCode: singleCode,
      verifyToken: vRes.verifyToken,
      ownerName: "   ",
      unlockAt: new Date(Date.now() + 86400_000).toISOString(),
    }),
  }), env);
  assert.equal(badTreeRes.status, 400, "非法空昵称应在预占一次性码之前拦截返回 400");

  const okTreeRes = await worker.fetch(new Request("https://tree-api.esmorang.dev/api/trees", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.50" },
    body: JSON.stringify({
      inviteCode: singleCode,
      verifyToken: vRes.verifyToken,
      ownerName: "AuditOwner",
      unlockAt: new Date(Date.now() + 86400_000).toISOString(),
    }),
  }), env);
  assert.equal(okTreeRes.status, 201);
  const createdTree = await okTreeRes.json();
  assert.equal(lastCreatePayload.inviteCode, undefined, "明文 inviteCode 严禁透传至 TreeRoomDO");
  assert.equal(lastCreatePayload.verifyToken, undefined, "verifyToken 严禁透传至 TreeRoomDO");

  // 3. Slot jump abuse prevented & sealed tree rejects owner reply before unlockAt
  const addJump = await worker.fetch(new Request(`https://tree-api.esmorang.dev/api/trees/${createdTree.code}/ornaments`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.51" },
    body: JSON.stringify({ slot: 119, ornamentType: "gift", senderName: "Tester", message: "防跳页测试" }),
  }), env);
  assert.equal(addJump.status, 201);
  const jumped = await addJump.json();
  assert.equal(jumped.slot, 0, "只有 0 个挂件时恶意指定 slot=119 不得跳到第 10 页，应回落至最小空闲槽位");

  const sealedReply = await worker.fetch(new Request(`https://tree-api.esmorang.dev/api/trees/${createdTree.code}/ornaments/${jumped.id}/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Token": createdTree.ownerToken },
    body: JSON.stringify({ reply: "提前回复" }),
  }), env);
  assert.equal(sealedReply.status, 403, "未到拆开时间服务端必须拒绝提前回复祝福");

  // 4. InviteRegistryDO reservationId guards stale release/commit races
  const raceCode = "XMAS-RACE-0002";
  const raceHash = await sha256Hex(normalizeInviteCode(raceCode));
  await worker.fetch(new Request("https://tree-api.esmorang.dev/api/admin/invites/seed", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Admin-Secret": env.ADMIN_SECRET },
    body: JSON.stringify({ singleUseHashes: [{ hash: raceHash, label: "race" }] }),
  }), env);
  const vRace = await (await worker.fetch(new Request("https://tree-api.esmorang.dev/api/invite/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.52" },
    body: JSON.stringify({ code: raceCode }),
  }), env)).json();
  const resv = await (await inviteDO.fetch(new Request("https://invite.internal/internal/reserve", {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.52" },
    body: JSON.stringify({ code: raceCode, verifyToken: vRace.verifyToken }),
  }))).json();
  assert.ok(resv.ok && resv.reservationId);
  // Mismatched reservationId cannot commit
  const badCommit = await inviteDO.fetch(new Request("https://invite.internal/internal/commit", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ codeHash: raceHash, reservationId: "WRONG-TOKEN", treeCode: "FAKE1234", treeUrl: "https://tree.esmorang.dev/FAKE1234" }),
  }));
  assert.equal(badCommit.status, 409, "不匹配的 reservationId 不得核销一次性码");

  // 5. Frontend security & logic regressions in shop.js, tree-wall.js, and site/_headers
  const shopJs = readUtf8("site/shop.js");
  assert.ok(shopJs.includes('.replace(/</g, "\\\\u003c")'), "shop.js 实时预览必须完整转义 < 防止 </script > 截断注入");
  assert.ok(shopJs.includes("msgVal.length > 500"), "shop.js 必须与后端对齐 500 字祝福语校验");
  assert.ok(shopJs.includes("res.status === 403"), "shop.js 应处理验证会话 403 过期");

  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes("autoUnlockSyncing"), "tree-wall.js 在线模式倒计时归零必须自动同步服务端解锁状态");
  assert.ok(wallJs.includes("MAX_PAGES"), "tree-wall.js 挂满 120 份后不应多渲染第 11 页空白树");
  assert.ok(wallJs.includes("ownerToken && !res.isOwner"), "tree-wall.js 应自动清理失效的本地管理口令避免误触 429");
  assert.ok(wallJs.includes("defaultChristmasDayIso"), "tree-wall.js 圣诞节预设跨年后应自动顺延至下一年");

  const headersRaw = readUtf8("site/_headers");
  assert.ok(headersRaw.includes("Content-Security-Policy: frame-ancestors 'self'"), "site/_headers 应设置 HTTP 级 frame-ancestors 'self'");
  assert.ok(headersRaw.includes("Permissions-Policy: camera=(self)"), "site/_headers 应配置 Permissions-Policy 且保留同源摄像头权限");
});

test("全站多尺寸 UI 精修回归：首页3D卡防裁切、对比度达标、隐藏select不占位、星海树HUD防重叠与移动端触控优化", () => {
  const styles = readUtf8("site/styles.css");
  const treeCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");
  const treeHtml = readUtf8("site/tree.html");
  const buildKbPy = readUtf8("kb-studio/build_kb.py");

  // 1. 构建模板同步最新样式版本
  assert.ok(buildKbPy.includes('STYLE_VERSION = "20261221d"'), "build_kb.py 应同步最新 styles.css 版本号");

  // 2. 古铜金小字使用 --gilt-ink (#7A581F) 保障 WCAG AA 对比度
  assert.match(styles, /--gilt-ink:\s*#7A581F/i);
  assert.match(styles, /\.section-kicker\s*\{[\s\S]*?color:\s*var\(--gilt-ink\);/);
  assert.match(styles, /\.eyebrow-tag\s*\{[\s\S]*?color:\s*var\(--gilt-ink\);/);
  assert.match(styles, /\.order-price-badge\s*\{[\s\S]*?color:\s*var\(--gilt-ink\);/);

  // 3. 首页桌面 3D 贺卡防顶部贴边裁切（宽高比 < 0.8 触发留白分支）
  assert.match(styles, /\.hero-grid\s*\{[\s\S]*?minmax\(320px,\s*0\.78fr\)/);
  assert.match(styles, /\.feature-frame\s*\{[\s\S]*?height:\s*540px;/);

  // 4. .sr-only-select 权重覆盖 .field select，避免隐藏下拉框占位
  assert.match(styles, /\.sr-only-select,\s*\.field \.sr-only-select\s*\{[\s\S]*?clip-path:\s*inset\(50%\);[\s\S]*?pointer-events:\s*none;/);

  // 5. 移动端知识宝库筛选条不 3+1 孤立折行、代码复制按钮与分页触控达标、Gemini客服页双按钮不挤折
  assert.match(styles, /@media \(max-width:\s*820px\)\s*\{[\s\S]*?\.btn-sm\s*\{[\s\S]*?min-height:\s*38px;[\s\S]*?\.btn-copy-code\s*\{[\s\S]*?min-height:\s*36px;/);
  assert.match(styles, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.kb-filter-bar\s*\{[\s\S]*?flex-wrap:\s*nowrap;[\s\S]*?overflow-x:\s*auto;/);
  assert.match(styles, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.kb-pager\s*\{[\s\S]*?flex-direction:\s*column;/);
  assert.match(styles, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.order-contact-actions\s*\{[\s\S]*?flex-direction:\s*column;/);

  // 6. 404 页面居中卡片与移动端按钮网格
  assert.match(styles, /\.not-found-card\s*\{[\s\S]*?max-width:\s*720px;[\s\S]*?margin-inline:\s*auto;/);
  assert.match(styles, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.not-found-actions\s*\{[\s\S]*?grid-template-columns:\s*1fr;/);

  // 7. 圣诞祝福树触控高度与标签字号优化
  assert.match(treeCss, /\.lookup-form input\s*\{[\s\S]*?min-height:\s*38px;/);
  assert.match(treeCss, /\.tree-chip-btn\s*\{[\s\S]*?min-height:\s*36px;/);
  assert.match(treeCss, /\.slot-sender-tag\s*\{[\s\S]*?font-size:\s*0\.75rem;/);

  // 8. 星海照片圣诞树底部提示语与控制栏合并进 .hud-dock 彻底杜绝重叠
  assert.ok(treeHtml.includes('class="hud-dock"'), "tree.html 应将提示语与控制栏整合进 .hud-dock 防止移动端重叠");
  assert.match(treeHtml, /\.hud-dock\s*\{[\s\S]*?flex-direction:\s*column;/);
  assert.match(treeHtml, /@media \(max-width:\s*640px\)\s*\{[\s\S]*?\.hud-bottom\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,/);
});

test("海外手机接码上架：工坊页 3 列次级商品卡、视觉舞台与客服下单引导页结构完整", () => {
  const workshopHtml = readUtf8("site/workshop/index.html");
  const smsCardMatch = workshopHtml.match(
    /<article class="ai-mini-card">[\s\S]*?<h3>海外手机接码<\/h3>[\s\S]*?<\/article>/
  );
  assert.ok(smsCardMatch, "工坊页必须包含 海外手机接码 卡片");
  const smsCard = smsCardMatch[0];
  assert.ok(smsCard.includes('<span class="ai-product-tag">客服下单</span>'), "海外手机接码卡片角标应为 客服下单");
  assert.ok(smsCard.includes('class="ai-mini-stage ai-mini-stage-sms"'), "海外手机接码卡片应包含专属动态视觉舞台");
  assert.ok(smsCard.includes("OpenAI"), "海外手机接码卡片应说明支持 OpenAI 等平台");
  assert.ok(smsCard.includes("一次性验证码") && smsCard.includes("仅保证接收一次"), "海外手机接码卡片应明确一次性验证码仅保证接收一次");
  assert.ok(smsCard.includes("¥5 / 次 · 客服人工下单"), "海外手机接码卡片底部应标价 ¥5 / 次 与客服人工下单");
  assert.ok(smsCard.includes('href="/workshop/sms-verify/"'), "海外手机接码卡片链接应指向 /workshop/sms-verify/");

  const styles = readUtf8("site/styles.css");
  assert.match(
    styles,
    /\.ai-store-secondary-grid\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/,
    "次级商品网格在桌面端应为 3 列并排布局"
  );
  assert.ok(
    styles.includes(".ai-mini-stage-sms") &&
      styles.includes("@keyframes sms-signal-ping") &&
      styles.includes("@keyframes sms-digit-float") &&
      styles.includes(".order-service-note"),
    "styles.css 应包含海外手机接码视觉舞台样式、动画关键帧与服务说明栏样式"
  );

  const smsGuideHtml = readUtf8("site/workshop/sms-verify/index.html");
  const tgUrl = "https://t.me/ESMORANG";
  assert.ok(smsGuideHtml.includes('rel="canonical" href="https://esmorang.dev/workshop/sms-verify/"'), "接码引导页 canonical 必须正确");
  assert.ok(smsGuideHtml.includes("<h1>海外手机接码</h1>"), "接码引导页主标题应为 海外手机接码");
  assert.ok(smsGuideHtml.includes("¥5 / 次"), "接码引导页必须醒目展示价格 ¥5 / 次");
  assert.ok(smsGuideHtml.includes("OpenAI"), "接码引导页必须说明支持 OpenAI 等平台");
  assert.ok(smsGuideHtml.includes("一次性验证码") && smsGuideHtml.includes("仅保证接收一次"), "接码引导页必须写明一次性验证码且仅保证接收一次");
  assert.ok(smsGuideHtml.includes(`href="${tgUrl}"`), "接码引导页必须包含可点击的 Telegram 客服链接");
  assert.ok(smsGuideHtml.includes(`data-copy-text="${tgUrl}"`), "接码引导页必须提供一键复制 Telegram 链接按钮");
  assert.ok(smsGuideHtml.includes("QQ：68510766"), "接码引导页必须展示客服 QQ 68510766");
  assert.ok(smsGuideHtml.includes('data-copy-text="68510766"'), "接码引导页必须提供一键复制 QQ 号按钮");
  const tgPos = smsGuideHtml.indexOf(`href="${tgUrl}"`);
  const qqPos = smsGuideHtml.indexOf("QQ：68510766");
  assert.ok(tgPos >= 0 && qqPos > tgPos, "接码引导页应优先展示 Telegram 客服联系方式，其次再展示 QQ 68510766");
  assert.ok(smsGuideHtml.includes('href="/workshop/"'), "接码引导页必须提供返回个人工坊入口");
  assert.ok(smsGuideHtml.includes('/styles.css?v=20261221d"'), "接码引导页应引用最新版本号的 styles.css");
  assert.ok(/src="\/app\.js(?:\?v=[^"]+)?"/.test(smsGuideHtml), "接码引导页应引入 app.js 以启用一键复制与 Toast 提示");

  const sitemap = readUtf8("site/sitemap.xml");
  assert.ok(sitemap.includes("https://esmorang.dev/workshop/sms-verify/"), "sitemap.xml 应收录 /workshop/sms-verify/");

  const ciYml = readUtf8(".github/workflows/ci.yml");
  assert.ok(ciYml.includes('check_url "https://esmorang.dev/workshop/sms-verify/"'), "CI 冒烟检查应覆盖 /workshop/sms-verify/");
});

test("Claude 成品号通栏展示卡上架：工坊页复刻店铺三档倾斜卡片样式并指向 /product/claude", () => {
  const workshopHtml = readUtf8("site/workshop/index.html");
  const claudeCardMatch = workshopHtml.match(
    /<article class="ai-claude-showcase"[\s\S]*?<\/article>/
  );
  assert.ok(claudeCardMatch, "工坊页必须包含 Claude 成品号通栏展示卡");
  const claudeCard = claudeCardMatch[0];
  assert.ok(claudeCard.includes("Claude 成品号"), "卡片主标题应为 Claude 成品号");
  assert.ok(claudeCard.includes("美区独立账号 · 手动发货"), "卡片副标题应与店铺一致：美区独立账号 · 手动发货");
  assert.ok(claudeCard.includes('class="claude-brand-mark"'), "卡片头部应包含 Claude 星芒徽标容器");
  assert.equal((claudeCard.match(/class="claude-plan-card /g) || []).length, 3, "Claude 成品号应并排展示 3 张档位倾斜卡");
  for (const expectedTier of [
    'class="claude-plan-card is-pro"',
    '<strong class="claude-plan-name">Pro</strong>',
    'class="claude-plan-card is-max"',
    '<strong class="claude-plan-name">Max 5×</strong>',
    'class="claude-plan-card is-ultra"',
    '<strong class="claude-plan-name">Ultra 20×</strong>',
  ]) {
    assert.ok(claudeCard.includes(expectedTier), `Claude 成品号卡片缺少档位呈现: ${expectedTier}`);
  }
  assert.ok(
    claudeCard.includes('href="https://ai.esmorang.dev/product/claude"') &&
      claudeCard.includes('class="btn btn-pill btn-claude"'),
    "Claude 成品号卡片应使用陶土红按钮并指向 https://ai.esmorang.dev/product/claude"
  );
  assert.equal(claudeCard.includes("¥"), false, "Claude 成品号店铺跳转卡不应写死具体价格，统一以店铺实时报价为准");

  const styles = readUtf8("site/styles.css");
  assert.match(
    styles,
    /\.claude-showcase-plans\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/,
    "Claude 成品号桌面端应采用 3 列并排倾斜卡布局"
  );
  assert.ok(
    styles.includes(".claude-plan-card.is-pro") &&
      styles.includes("--claude-tilt: -3deg;") &&
      styles.includes(".claude-plan-card.is-max") &&
      styles.includes("--claude-tilt: 1.5deg;") &&
      styles.includes(".claude-plan-card.is-ultra") &&
      styles.includes("--claude-tilt: 3deg;") &&
      styles.includes(".btn-claude"),
    "styles.css 应复刻店铺 Claude 三档配色、倾斜角度与按钮样式"
  );
});

test("转化审计回归：全站客服口径统一（Telegram @ESMORANG 优先、QQ 68510766 备用）与工坊/教程下单动线一致", () => {
  const tgUrl = "https://t.me/ESMORANG";

  // 1. 统一客服口径核查：工坊页、Gemini 3个月、海外手机接码、ChatGPT 教程页均优先展示 Telegram @ESMORANG，备用 QQ 68510766
  for (const rel of [
    "site/workshop/index.html",
    "site/workshop/gemini-3m/index.html",
    "site/workshop/sms-verify/index.html",
    "site/kb/chatgpt-plus-guide.html",
  ]) {
    const html = readUtf8(rel);
    assert.ok(html.includes(`href="${tgUrl}"`), `${rel} 必须包含 Telegram 直达链接 ${tgUrl}`);
    assert.ok(html.includes("@ESMORANG"), `${rel} 必须明确展示 Telegram 用户名 @ESMORANG`);
    assert.ok(html.includes("68510766"), `${rel} 必须展示备用客服 QQ 68510766`);
    const tgIdx = html.indexOf("@ESMORANG");
    const qqIdx = html.indexOf("68510766");
    assert.ok(tgIdx >= 0 && qqIdx > tgIdx, `${rel} 应优先展示 Telegram @ESMORANG，再展示备用 QQ 68510766`);
  }

  // 2. 个人工坊：ChatGPT 通栏四档首卡展示走量 Plus 档位、补充支付宝免密直充提示、外链可点击且客服下单卡 CTA 明确
  const workshopHtml = readUtf8("site/workshop/index.html");
  assert.match(
    workshopHtml,
    /class="claude-plan-card chatgpt-plan-card is-plus"[\s\S]*?<strong class="claude-plan-name">Plus<\/strong>/,
    "ChatGPT 通栏四档首卡（is-plus）应置顶展示主力 Plus 档位"
  );
  const styles = readUtf8("site/styles.css");
  assert.match(
    styles,
    /\.chatgpt-showcase-plans\s*\{[\s\S]*?grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\);/,
    "ChatGPT 通栏展卡桌面端应采用 4 列并排倾斜卡布局消除左侧空白"
  );
  assert.ok(workshopHtml.includes("支付宝直充 · 实时报价"), "ChatGPT 主力卡应简洁标注支付宝直充与实时报价（避免移动端挤压按钮折行）");
  assert.equal((workshopHtml.match(/去客服下单 →/g) || []).length, 2, "Gemini 3 个月与海外接码卡片应统一使用明确 CTA「去客服下单 →」");
  assert.ok(
    workshopHtml.includes('<a class="text-link" href="https://ai.esmorang.dev/" target="_blank" rel="noopener noreferrer">ai.esmorang.dev ↗</a>'),
    "工坊底部提示条中的 ai.esmorang.dev 应为可点击链接"
  );

  // 3. Gemini 3 个月客服页：补齐开通前账号要求、图文教程入口与底部 Telegram 下单主按钮
  const geminiHtml = readUtf8("site/workshop/gemini-3m/index.html");
  assert.ok(geminiHtml.includes('class="order-service-note"'), "Gemini 3 个月页面应展示开通前说明条");
  assert.ok(geminiHtml.includes('href="https://redeem.esmorang.dev/sub3-guide"'), "Gemini 3 个月页面应直达 3 个月激活图文教程");
  assert.match(
    geminiHtml,
    /<div class="order-guide-footer">[\s\S]*?href="https:\/\/t\.me\/ESMORANG"[\s\S]*?联系 Telegram 下单 ↗/,
    "Gemini 3 个月页面底部主 CTA 应引导未付款访客先联系 Telegram 下单"
  );

  // 4. 首页与知识宝库导流细节
  const indexHtml = readUtf8("site/index.html");
  assert.ok(indexHtml.includes('href="/workshop/#ai-recharge-shop"'), "首页应包含直达 AI 工具充值个人店铺的锚点链接");

  const kbGuideHtml = readUtf8("site/kb/chatgpt-plus-guide.html");
  assert.ok(kbGuideHtml.includes("莫让的AI工坊"), "ChatGPT 教程应注明店铺页显示名称「莫让的AI工坊」避免跳转疑虑");
});

test("知识宝库新增 GitHub 学生包 0 元搭个人网站教程：7 张实拍脱敏图、短标题、严格脱敏且索引与站点地图同步", () => {
  const mdRel = "kb-studio/posts/07-github-student-site.md";
  const htmlRel = "site/kb/github-student-site.html";
  assert.ok(fs.existsSync(path.join(ROOT, mdRel)), `缺少源码文件: ${mdRel}`);
  assert.ok(fs.existsSync(path.join(ROOT, htmlRel)), `缺少构建产物: ${htmlRel}`);

  const md = readUtf8(mdRel);
  const html = readUtf8(htmlRel);
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const sitemap = readUtf8("site/sitemap.xml");

  const expectedTitle = "GitHub学生包0元搭个人网站";
  const post = manifest.posts.find((p) => p.slug === "github-student-site");
  assert.ok(post, "kb/manifest.json 应收录 github-student-site");
  assert.equal(post.title, expectedTitle, "manifest 标题应保持简短准确");
  assert.ok(post.title.length <= 22, `标题过长: ${post.title}`);
  assert.ok(kbIndex.includes(`<h2><a href="/kb/github-student-site">${expectedTitle}</a></h2>`), "知识宝库首页应渲染新教程卡片");
  assert.ok(html.includes(`<h1>${expectedTitle}</h1>`), "文章页 H1 应同步标题");
  assert.ok(roadmapHtml.includes("/kb/github-student-site"), "知识宝库目录页应同步收录新教程链接");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/github-student-site"), "sitemap.xml 应收录新教程 URL");

  // 7 张真实脱敏截图均存在且在文章页中启用灯箱缩放
  const expectedAssets = [
    "01-student-pack-offers.png",
    "02-github-pages-dns-records.png",
    "03-cloudflare-custom-domains.png",
    "04-cloudflare-headers-config.png",
    "05-live-esmorang-home.png",
    "06-live-localized-threejs.png",
    "07-github-push-protection.png",
  ];
  for (const name of expectedAssets) {
    const assetRel = `site/kb/assets/github-student-site/${name}`;
    assert.ok(fs.existsSync(path.join(ROOT, assetRel)), `缺少构建配图: ${assetRel}`);
    assert.ok(
      html.includes(`class="kb-zoomable" src="/kb/assets/github-student-site/${name}"`),
      `文章页应引用并启用放大查看: ${name}`
    );
  }

  // 核心事实与严格脱敏边界：剔除个人邮箱、验证码、学籍字段与订单子域信息
  for (const required of [
    "Name.com",
    "185.199.108.153",
    "Cloudflare Pages",
    "HSTS Preload",
    "Three.js r170",
    "script-src 'self'",
    "Gitleaks",
    "Push protection",
  ]) {
    assert.ok(md.includes(required), `源码缺少关键实操要点: ${required}`);
  }
  for (const forbidden of [
    "@qq.com",
    "@gmail.com",
    "6A6C68",
    "card.esmorang.dev",
    "card-api.esmorang.dev",
    "cards.esmorang.dev",
    "mcs-card-orders",
    "orders_registry",
    "invites_registry",
  ]) {
    assert.equal(md.includes(forbidden), false, `源码泄露敏感或订单子域信息: ${forbidden}`);
    assert.equal(html.includes(forbidden), false, `页面泄露敏感或订单子域信息: ${forbidden}`);
  }
});

test("知识宝库新增 AI编程防泄漏和CI门禁 教程：7 张脱敏实拍图、短标题、无垫话、去AI硬线与索引站点地图同步", () => {
  const mdRel = "kb-studio/posts/08-ai-coding-secret-ci-gate.md";
  const htmlRel = "site/kb/ai-coding-secret-ci-gate.html";
  assert.ok(fs.existsSync(path.join(ROOT, mdRel)), `缺少源码文件: ${mdRel}`);
  assert.ok(fs.existsSync(path.join(ROOT, htmlRel)), `缺少构建产物: ${htmlRel}`);

  const md = readUtf8(mdRel);
  const html = readUtf8(htmlRel);
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const sitemap = readUtf8("site/sitemap.xml");

  const expectedTitle = "AI编程防泄漏和CI门禁";
  const post = manifest.posts.find((p) => p.slug === "ai-coding-secret-ci-gate");
  assert.ok(post, "kb/manifest.json 应收录 ai-coding-secret-ci-gate");
  assert.equal(post.title, expectedTitle, "manifest 标题应保持简短准确");
  assert.ok(post.title.length <= 16, `标题过长: ${post.title}`);
  assert.ok(
    kbIndex.includes(`<h2><a href="/kb/ai-coding-secret-ci-gate">${expectedTitle}</a></h2>`),
    "知识宝库首页应渲染新教程卡片"
  );
  assert.ok(html.includes(`<h1>${expectedTitle}</h1>`), "文章页 H1 应同步标题");
  assert.ok(roadmapHtml.includes("/kb/ai-coding-secret-ci-gate"), "知识宝库目录页应同步收录新教程链接");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/ai-coding-secret-ci-gate"), "sitemap.xml 应收录新教程 URL");

  // 7 张真实脱敏截图均存在且在文章页中启用灯箱缩放
  const expectedAssets = [
    "01-ci-gate-three-jobs-green.png",
    "02-precommit-secret-block-demo.png",
    "03-allowlist-and-local-verify.png",
    "04-deploy-pregate-pipeline.png",
    "05-deploy-pregate-blocked.png",
    "06-pr-ci-gate-failed.png",
    "07-github-user-push-protection.png",
  ];
  for (const name of expectedAssets) {
    const assetRel = `site/kb/assets/ai-coding-secret-ci-gate/${name}`;
    assert.ok(fs.existsSync(path.join(ROOT, assetRel)), `缺少构建配图: ${assetRel}`);
    assert.ok(
      html.includes(`class="kb-zoomable" src="/kb/assets/ai-coding-secret-ci-gate/${name}"`),
      `文章页应引用并启用放大查看: ${name}`
    );
  }

  // 关键实操要点
  for (const required of [
    "Gitleaks 8.30.1",
    "core.hooksPath",
    "gitleaks:allow",
    "SKIP_SECRET_SCAN=1",
    "needs: test",
    "GH013",
    "HTTP 422",
    "Push protection for yourself",
  ]) {
    assert.ok(md.includes(required), `源码缺少关键实操要点: ${required}`);
  }

  // 无垫话、无 AI 八股/俚语、严格脱敏
  for (const forbidden of [
    "丑话说在前头",
    "话先说在前头",
    "先泼盆冷水",
    "由此可见",
    "综上所述",
    "赋能",
    "抓手",
    "兜底",
    "@qq.com",
    "@gmail.com",
    "card.esmorang.dev",
    "card-api.esmorang.dev",
    "cards.esmorang.dev",
    "mcs-card-orders",
    "orders_registry",
    "invites_registry",
    "/Users/esmorang",
  ]) {
    assert.equal(md.includes(forbidden), false, `源码包含禁用词或敏感信息: ${forbidden}`);
    assert.equal(html.includes(forbidden), false, `页面包含禁用词或敏感信息: ${forbidden}`);
  }
});

test("知识宝库新增 搭一个能长大的AI知识库 教程：8 张脱敏实拍图、11 文件干净起步包、短标题、无原课程痕迹与索引站点地图同步", () => {
  const mdRel = "kb-studio/posts/09-ai-knowledge-base.md";
  const htmlRel = "site/kb/ai-knowledge-base.html";
  const zipRel = "site/kb/assets/ai-knowledge-base/ai-kb-starter.zip";
  assert.ok(fs.existsSync(path.join(ROOT, mdRel)), `缺少源码文件: ${mdRel}`);
  assert.ok(fs.existsSync(path.join(ROOT, htmlRel)), `缺少构建产物: ${htmlRel}`);
  assert.ok(fs.existsSync(path.join(ROOT, zipRel)), `缺少干净起步包: ${zipRel}`);

  const md = readUtf8(mdRel);
  const html = readUtf8(htmlRel);
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const kbIndex = readUtf8("site/kb/index.html");
  const roadmapHtml = readUtf8("site/kb/welcome-and-roadmap.html");
  const sitemap = readUtf8("site/sitemap.xml");

  const expectedTitle = "搭一个能长大的AI知识库";
  const post = manifest.posts.find((p) => p.slug === "ai-knowledge-base");
  assert.ok(post, "kb/manifest.json 应收录 ai-knowledge-base");
  assert.equal(post.title, expectedTitle, "manifest 标题应保持简短准确");
  assert.ok(post.title.length <= 16, `标题过长: ${post.title}`);
  assert.ok(
    kbIndex.includes(`<h2><a href="/kb/ai-knowledge-base">${expectedTitle}</a></h2>`),
    "知识宝库首页应渲染新教程卡片"
  );
  assert.ok(html.includes(`<h1>${expectedTitle}</h1>`), "文章页 H1 应同步标题");
  assert.ok(roadmapHtml.includes("/kb/ai-knowledge-base"), "知识宝库目录页应同步收录新教程链接");
  assert.ok(sitemap.includes("https://esmorang.dev/kb/ai-knowledge-base"), "sitemap.xml 应收录新教程 URL");
  assert.ok(
    html.includes('href="/kb/assets/ai-knowledge-base/ai-kb-starter.zip"'),
    "文章页应提供干净起步包下载链接"
  );

  // 8 张真实脱敏截图均存在且在文章页中启用灯箱缩放
  const expectedAssets = [
    "01-kb-real-tree.png",
    "02-git-stats-and-sync.png",
    "03-starter-template-tree.png",
    "04-ai-interview-init.png",
    "05-init-verify-output.png",
    "06-log-and-memory-rules.png",
    "07-growth-11-to-470.png",
    "08-output-zone-showcase.png",
  ];
  for (const name of expectedAssets) {
    const assetRel = `site/kb/assets/ai-knowledge-base/${name}`;
    assert.ok(fs.existsSync(path.join(ROOT, assetRel)), `缺少构建配图: ${assetRel}`);
    assert.ok(
      html.includes(`class="kb-zoomable" src="/kb/assets/ai-knowledge-base/${name}"`),
      `文章页应引用并启用放大查看: ${name}`
    );
  }

  // 验证起步包 zip 字节有效且非空
  const zipBuf = fs.readFileSync(path.join(ROOT, zipRel));
  assert.ok(zipBuf.length > 2000 && zipBuf.subarray(0, 2).toString("ascii") === "PK", "ai-kb-starter.zip 应为有效 zip 压缩包");

  // 关键实测数字与实操要点
  for (const required of [
    "472个业务文件",
    "260篇",
    "198条",
    "85次",
    "14个",
    "AGENTS.md",
    "CLAUDE.md",
    "BOOT_MIN.md",
    "SKILL_ROUTER.md",
    "ai-kb-starter.zip",
  ]) {
    assert.ok(md.includes(required), `源码缺少关键实操要点: ${required}`);
  }

  // 无垫话、无 AI 八股/俚语、无原课程模板包痕迹、严格脱敏
  for (const forbidden of [
    "丑话说在前头",
    "话先说在前头",
    "先泼盆冷水",
    "由此可见",
    "综上所述",
    "赋能",
    "抓手",
    "兜底",
    "V1.5",
    "最小模板包",
    "原课程",
    "原搭建指南",
    "@qq.com",
    "@gmail.com",
    "card.esmorang.dev",
    "card-api.esmorang.dev",
    "cards.esmorang.dev",
    "mcs-card-orders",
    "orders_registry",
    "invites_registry",
    "/Users/esmorang",
  ]) {
    assert.equal(md.includes(forbidden), false, `源码包含禁用词、原模板痕迹或敏感信息: ${forbidden}`);
    assert.equal(html.includes(forbidden), false, `页面包含禁用词、原模板痕迹或敏感信息: ${forbidden}`);
  }
});

test("Cloudflare Web Analytics 放行策略：仅放行 static.cloudflareinsights.com，不放宽其他 CSP 指令", () => {
  const beaconOrigin = "https://static.cloudflareinsights.com";
  const collectHtml = (dir) => {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        out.push(...collectHtml(full));
      } else if (entry.name.endsWith(".html")) {
        out.push(path.relative(ROOT, full).split(path.sep).join("/"));
      }
    }
    return out;
  };
  const htmlFiles = collectHtml(path.join(ROOT, "site")).sort();
  assert.ok(htmlFiles.length >= 25, `应扫描全部 site/**/*.html 页面，当前仅 ${htmlFiles.length} 个`);

  for (const rel of htmlFiles) {
    const html = readUtf8(rel);
    const csp = (html.match(/http-equiv="Content-Security-Policy"\s+content="([^"]+)"/) || [])[1] || "";
    assert.ok(csp, `${rel} 必须配置 CSP`);
    const scriptSrc = (csp.match(/script-src[^;]+/) || [""])[0];
    const scriptTokens = scriptSrc.split(/\s+/);
    assert.ok(scriptTokens.includes(beaconOrigin), `${rel} script-src 必须放行 ${beaconOrigin}`);
    assert.equal(scriptTokens.includes("'unsafe-inline'"), false, `${rel} script-src 不得包含 'unsafe-inline'`);
    assert.equal(scriptTokens.includes("*"), false, `${rel} script-src 不得包含通配符`);
    assert.equal(csp.includes("cloudflareinsights.com/cdn-cgi"), false, `${rel} 无需额外放行第三方上报域名`);
    const connectSrc = (csp.match(/connect-src[^;]+/) || [""])[0];
    if (connectSrc) {
      assert.ok(connectSrc.split(/\s+/).includes("'self'"), `${rel} connect-src 必须允许同源 /cdn-cgi/rum`);
    } else {
      assert.ok(csp.includes("default-src 'self'"), `${rel} 未显式配置 connect-src 时须由 default-src 'self' 放行同源 /cdn-cgi/rum`);
    }
    assert.ok(csp.includes("object-src 'none'"), `${rel} 必须保留 object-src 'none'`);
  }

  assert.ok(readUtf8("kb-studio/build_kb.py").includes(beaconOrigin), "build_kb.py 模板必须保留信标放行");
  assert.ok(readUtf8("card-studio/build_cards.py").includes(beaconOrigin), "build_cards.py 模板必须保留信标放行");

  const treeWorkerSrc = readUtf8("worker/blessing-tree/src/index.js");
  const treeCspLine = treeWorkerSrc.match(/"Content-Security-Policy":\s*`([^`]+)`/);
  assert.ok(treeCspLine, "blessing-tree Worker 必须定义 CSP 响应头");
  const treeScriptSrc = (treeCspLine[1].match(/script-src[^;]+/) || [""])[0];
  assert.ok(treeScriptSrc.includes(beaconOrigin), "tree.esmorang.dev 独立页 CSP script-src 必须放行信标");
  assert.equal(treeScriptSrc.includes("'unsafe-inline'"), false, "tree.esmorang.dev script-src 不得包含 'unsafe-inline'");
  assert.ok(treeCspLine[1].includes("frame-ancestors 'none'"), "tree.esmorang.dev 必须保留 frame-ancestors 'none'");
  assert.ok(treeCspLine[1].includes("connect-src 'self'"), "tree.esmorang.dev 必须保留同源 connect-src");

  const headersRaw = readUtf8("site/_headers");
  assert.ok(headersRaw.includes("Content-Security-Policy: frame-ancestors 'self'"), "site/_headers 保持仅限制 frame-ancestors");
});

test("全站 SEO 补强回归：消除 308↔canonical 冲突、补齐 OG/Twitter/JSON-LD、RSS 与 IndexNow", () => {
  const origin = "https://esmorang.dev";
  const sitemap = readUtf8("site/sitemap.xml");
  const locs = Array.from(sitemap.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1].trim());
  assert.ok(locs.length >= 23, `sitemap.xml 应至少收录 23 个 URL，实际 ${locs.length}`);
  assert.equal(new Set(locs).size, locs.length, "sitemap.xml 不得存在重复 URL");
  for (const loc of locs) {
    assert.ok(loc.startsWith(`${origin}/`), `sitemap URL 必须使用正式主域: ${loc}`);
    assert.equal(loc.endsWith(".html"), false, `sitemap URL 必须为无 .html 规范路径以避免 308 跳转: ${loc}`);
    assert.equal(loc.includes("/shop/"), false, "sitemap 不得包含 noindex 跳转页 /shop/");
    assert.equal(loc.includes("/404"), false, "sitemap 不得包含 404 页面");
  }

  // 品牌分享图必须为 1200x630 PNG
  const ogDefaultPath = path.join(ROOT, "site/assets/og-default.png");
  assert.ok(fs.existsSync(ogDefaultPath), "缺少默认分享图 site/assets/og-default.png");
  const ogBuf = fs.readFileSync(ogDefaultPath);
  assert.ok(ogBuf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "og-default.png 必须为合法 PNG");
  assert.equal(ogBuf.readUInt32BE(16), 1200, "og-default.png 宽度应为 1200");
  assert.equal(ogBuf.readUInt32BE(20), 630, "og-default.png 高度应为 630");

  // RSS Feed 校验
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  const rss = readUtf8("site/kb/feed.xml");
  assert.ok(rss.includes('<rss version="2.0"'), "feed.xml 必须为 RSS 2.0");
  for (const post of manifest.posts) {
    assert.equal(post.url.endsWith(".html"), false, `manifest post.url 应为无 .html 规范路径: ${post.url}`);
    assert.ok(locs.includes(`${origin}${post.url}`), `sitemap.xml 必须收录教程: ${post.url}`);
    assert.ok(rss.includes(`<link>${origin}${post.url}</link>`), `feed.xml 必须收录教程: ${post.url}`);
  }

  // 所有 sitemap URL 对应本地 HTML 必须具备完整 canonical/OG/Twitter/JSON-LD
  for (const loc of locs) {
    const pathname = loc.slice(origin.length);
    const htmlRel = pathname.endsWith("/")
      ? `site${pathname}index.html`
      : `site${pathname}.html`;
    assert.ok(fs.existsSync(path.join(ROOT, htmlRel)), `sitemap URL 对应静态文件缺失: ${loc} -> ${htmlRel}`);
    const html = readUtf8(htmlRel);
    const canon = (html.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    const ogUrl = (html.match(/<meta property="og:url" content="([^"]+)"/) || [])[1];
    const ogImg = (html.match(/<meta property="og:image" content="([^"]+)"/) || [])[1];
    assert.equal(canon, loc, `${htmlRel} canonical 必须精确匹配 sitemap 无后缀 URL`);
    assert.equal(ogUrl, loc, `${htmlRel} og:url 必须与 canonical 一致`);
    assert.ok(html.includes('property="og:site_name" content="ESMORANG"'), `${htmlRel} 缺少 og:site_name`);
    assert.ok(html.includes('property="og:locale" content="zh_CN"'), `${htmlRel} 缺少 og:locale`);
    assert.ok(ogImg && ogImg.startsWith(`${origin}/`) && /\.(?:png|jpe?g)$/i.test(ogImg), `${htmlRel} og:image 必须为站内光栅图 URL: ${ogImg}`);
    assert.ok(fs.existsSync(path.join(ROOT, "site", ogImg.slice(origin.length + 1))), `${htmlRel} og:image 文件不存在: ${ogImg}`);
    assert.ok(html.includes('name="twitter:card" content="summary_large_image"'), `${htmlRel} 缺少 twitter:card`);
    assert.ok(html.includes(`name="twitter:image" content="${ogImg}"`), `${htmlRel} twitter:image 应与 og:image 一致`);

    const ldMatches = Array.from(html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g));
    assert.equal(ldMatches.length, 1, `${htmlRel} 应包含 1 段 application/ld+json 结构化数据`);
    const parsedLd = JSON.parse(ldMatches[0][1]);
    assert.equal(parsedLd["@context"], "https://schema.org", `${htmlRel} JSON-LD @context 必须为 https://schema.org`);

    if (htmlRel.startsWith("site/kb/") && htmlRel !== "site/kb/index.html") {
      assert.ok(html.includes('property="og:type" content="article"'), `${htmlRel} 教程页 og:type 必须为 article`);
      assert.ok(html.includes('property="article:published_time"'), `${htmlRel} 教程页缺少 article:published_time`);
      assert.ok(parsedLd["@graph"].some((n) => n["@type"] === "TechArticle"), `${htmlRel} 教程页 JSON-LD 必须包含 TechArticle`);
      assert.ok(parsedLd["@graph"].some((n) => n["@type"] === "BreadcrumbList"), `${htmlRel} 教程页 JSON-LD 必须包含 BreadcrumbList`);
      assert.equal(/href="\/kb\/[^"]+\.html"/.test(html), false, `${htmlRel} 内链不应再指向带 .html 的 /kb/ 地址`);
    }
  }

  // 知识宝库首页与目录页不得残留带 .html 的 /kb/ 内链
  assert.equal(/href="\/kb\/[^"]+\.html"/.test(readUtf8("site/kb/index.html")), false, "site/kb/index.html 不应残留 .html 教程链接");
  assert.equal(/href="\/kb\/[^"]+\.html"/.test(readUtf8("site/kb/welcome-and-roadmap.html")), false, "welcome-and-roadmap.html 不应残留 .html 教程链接");

  // IndexNow 公钥验证文件与脚本语法校验
  const keyFiles = fs.readdirSync(path.join(ROOT, "site")).filter((n) => /^[a-f0-9]{32}\.txt$/.test(n));
  assert.equal(keyFiles.length, 1, "site/ 根目录应有且仅有 1 个 IndexNow 验证文件");
  assert.equal(readUtf8(`site/${keyFiles[0]}`).trim(), keyFiles[0].replace(/\.txt$/, ""), "IndexNow 验证文件内容必须与文件名一致");
  execFileSync(process.execPath, ["--check", path.join(ROOT, "scripts/submit-indexnow.mjs")], { stdio: "pipe" });

  // _headers 缓存策略覆盖新增资产
  const headersRaw = readUtf8("site/_headers");
  assert.ok(headersRaw.includes("/assets/og-default.png"), "_headers 应配置 /assets/og-default.png 缓存");
  assert.ok(headersRaw.includes("/kb/feed.xml"), "_headers 应配置 /kb/feed.xml 缓存");
});

test("全站深度安全与逻辑审查回归：blessing-tree 预占提交校验/跨站拦截/workers_dev 关闭、tree-wall 无监听器泄漏与 shop/app 加固", async () => {
  // 1. blessing-tree wrangler.toml disables workers_dev and preview_urls
  const treeToml = readUtf8("worker/blessing-tree/wrangler.toml");
  assert.match(treeToml, /^\s*workers_dev\s*=\s*false\s*$/m, "blessing-tree workers_dev 必须关闭");
  assert.match(treeToml, /^\s*preview_urls\s*=\s*false\s*$/m, "blessing-tree preview_urls 必须关闭");

  // 2. blessing-tree worker blocks Sec-Fetch-Site: cross-site on write routes and rejects empty/mismatched reservationId on commit
  const treeWorkerMod = await import("../worker/blessing-tree/src/index.js");
  const { InviteRegistryDO, sha256Hex } = treeWorkerMod;
  const mem = new Map();
  const invDo = new InviteRegistryDO(
    {
      storage: {
        get: async (k) => mem.get(k),
        put: async (k, v) => {
          mem.set(k, structuredClone(v));
        },
      },
    },
    { INVITE_HMAC_SECRET: "audit-hmac-secret" }
  );
  const codeHash = await sha256Hex("SINGLE-AUDIT-01");
  await invDo.fetch(
    new Request("https://invite.internal/internal/seed", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ singleUseHashes: [codeHash] }),
    })
  );
  // Attempting commit without prior reservation or empty reservationId must return 409
  const badCommit = await invDo.fetch(
    new Request("https://invite.internal/internal/commit", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ codeHash, reservationId: "", treeCode: "ABCD1234", treeUrl: "https://tree.esmorang.dev/ABCD1234" }),
    })
  );
  assert.equal(badCommit.status, 409, "无有效预占令牌时 commit 必须返回 409");

  const crossSiteWrite = await treeWorkerMod.default.fetch(
    new Request("https://tree-api.esmorang.dev/api/invite/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Sec-Fetch-Site": "cross-site" },
      body: JSON.stringify({ code: "TEST" }),
    }),
    { ALLOWED_ORIGINS: "https://esmorang.dev" }
  );
  assert.equal(crossSiteWrite.status, 403, "Sec-Fetch-Site: cross-site 写请求必须被拦截");

  // 3. tree-wall.js must only register Escape keydown listener once (never inside renderTreeStage)
  const treeWallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  const keydownMatches = treeWallJs.match(/document\.addEventListener\("keydown"/g) || [];
  assert.equal(keydownMatches.length, 1, "tree-wall.js 全局 Escape keydown 监听器应仅注册一次，避免 renderTreeStage 泄漏");

  // 4. shop.js enforces postMessage origin check, photo dataURL check, and pollInFlight concurrency lock
  const shopJs = readUtf8("site/shop.js");
  assert.ok(shopJs.includes("event.origin !== expectedOrigin"), "shop.js postMessage 监听应校验 event.origin");
  assert.ok(shopJs.includes("let pollInFlight = false;"), "shop.js startOrderPolling 应具备并发锁");

  // 5. kb.js validates article slug pattern before view tracking
  const kbJs = readUtf8("site/kb/kb.js");
  assert.ok(kbJs.includes("/^[a-z0-9-]{2,80}$/.test(slug)"), "kb.js 计次前应校验 slug 格式");
});

test("全站双端 UI 精修回归：字号层级、图注防遮挡、表格防溢出、字体选择器与三列状态栏", () => {
  const styles = readUtf8("site/styles.css");
  const shopJs = readUtf8("site/shop.js");
  const treeCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");
  const kbIndex = readUtf8("site/kb/index.html");

  // 1. 移动端 H1 必须高于 H2，防止层级倒挂
  assert.match(styles, /\.page-intro h1\s*\{[\s\S]*?font-size:\s*clamp\(1\.66rem,\s*6\.4vw,\s*2rem\);/);
  assert.match(styles, /\.section h2\s*\{[\s\S]*?font-size:\s*clamp\(1\.32rem,\s*5vw,\s*1\.54rem\);/);
  assert.match(styles, /\.order-qq-number\s*\{[\s\S]*?font-size:\s*1\.42rem;/);

  // 2. 按钮不意外拆词换行、文章图注不被移动端「点击放大」角标遮挡、表格 sr-only thead 不横向溢出
  assert.match(styles, /\.btn\s*\{[\s\S]*?white-space:\s*nowrap;/);
  assert.match(styles, /\.kb-figure img\.kb-zoomable\s*\{[\s\S]*?min-height:\s*108px;/);
  assert.match(styles, /\.kb-prose table\s*\{[\s\S]*?position:\s*relative;[\s\S]*?overflow:\s*hidden;/);

  // 3. 知识宝库搜索框占位文案不过长截断
  assert.ok(
    kbIndex.includes('placeholder="搜索标题或正文（如：Gitleaks、Clash、AIGC）"'),
    "知识宝库搜索占位文案应简洁避免在 390px 移动端被截断"
  );

  // 4. 工坊封面缩略图取消 lazy 防止空白框，字体名称使用常规无衬线避免黄油体加粗糊成蓝块
  assert.equal(
    shopJs.includes('item.thumbnailUrl)}" alt="${escapeHtml(item.name)}" loading="lazy"'),
    false,
    "工坊 6 张小缩略图不应使用 loading=lazy 导致空白占位闪烁"
  );
  assert.ok(
    shopJs.includes("<strong>${escapeHtml(f.name)}</strong>"),
    "字体选择器名称应使用清晰无衬线字体，仅示例字应用自定义预览字体"
  );
  assert.match(styles, /\.stage-topbar\s*\{[\s\S]*?flex-wrap:\s*nowrap;/);
  assert.match(styles, /\.claude-plan-card\s*\{[\s\S]*?min-height:\s*82px;/);

  // 5. 圣诞祝福树移动端信息条改为均衡三列网格，避免 2+1 换行
  assert.match(treeCss, /\.tree-meta-row\s*\{[\s\S]*?grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\);/);
});

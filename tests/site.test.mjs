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
    "site/404.html",
    "site/robots.txt",
    "site/sitemap.xml",
    "site/cards/showcase.html",
    "site/app.js",
    "site/shop.js",
    "card-studio/build_cards.py",
    "card-studio/cards.json",
    "site/cards/manifest.json",
    "kb-studio/build_kb.py",
    "worker/blessing-tree/src/index.js",
    "worker/blessing-tree/wrangler.toml",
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
    "site/kb/kb.js",
    "site/workshop/christmas-tree/qr-lite.js",
    "site/workshop/christmas-tree/tree-wall.js",
    "worker/blessing-tree/src/index.js",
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
    "site/workshop/christmas-tree/index.html",
    "site/kb/index.html",
    "site/profile/index.html",
    "site/404.html",
  ];
  for (const rel of pages) {
    const html = readUtf8(rel);
    assert.equal(html.includes("/social/"), false, `${rel} 不应再包含 /social/ 链接`);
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

test("知识宝库 manifest 与文章页面一致", () => {
  const manifest = JSON.parse(readUtf8("site/kb/manifest.json"));
  assert.ok(Array.isArray(manifest.posts) && manifest.posts.length > 0, "kb/manifest.json 至少包含 1 篇文章");
  assert.equal(manifest.count, manifest.posts.length, "kb manifest.count 必须与 posts 数量一致");
  for (const post of manifest.posts) {
    assert.ok(post.slug, "kb 文章缺少 slug");
    const pagePath = path.join(ROOT, "site", "kb", `${post.slug}.html`);
    assert.ok(fs.existsSync(pagePath), `缺少知识宝库文章页: site/kb/${post.slug}.html`);
  }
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

test("圣诞祝福树解锁时间按 Asia/Shanghai 展示且雪地翻页胶囊具备高对比底色", () => {
  const wallJs = readUtf8("site/workshop/christmas-tree/tree-wall.js");
  assert.ok(wallJs.includes('timeZone: "Asia/Shanghai"'), "formatUnlockLabel 应按北京时间 Asia/Shanghai 格式化");
  const wallCss = readUtf8("site/workshop/christmas-tree/tree-wall.css");
  assert.ok(/\.pager-label\s*\{[\s\S]*background:\s*rgba\(/.test(wallCss), ".pager-label 应有深色半透明底以保证在雪地上可读");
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

  // 5. Owner can reply and delete
  const replyRes = await room.fetch(new Request(`https://tree.internal/internal/ornaments/${orn2.id}/reply`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Owner-Token": created.ownerToken },
    body: JSON.stringify({ reply: "收到啦谢谢！" }),
  }));
  assert.equal(replyRes.status, 200);

  const delRes = await room.fetch(new Request(`https://tree.internal/internal/ornaments/${orn2.id}`, {
    method: "DELETE",
    headers: { "X-Owner-Token": created.ownerToken },
  }));
  assert.equal(delRes.status, 200);
});

test("公开站点目录严禁出现私密台账文件", () => {
  for (const forbidden of ["site/invites_registry.json", "site/orders_registry.json"]) {
    assert.equal(fs.existsSync(path.join(ROOT, forbidden)), false, `公开目录禁止包含私密文件: ${forbidden}`);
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

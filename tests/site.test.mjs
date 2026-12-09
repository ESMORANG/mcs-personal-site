#!/usr/bin/env node
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function readUtf8(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

test("核心网页与静态配置文件存在且非空", () => {
  const requiredFiles = [
    "site/index.html",
    "site/shop/index.html",
    "site/profile/index.html",
    "site/social/index.html",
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
  ];
  for (const rel of requiredFiles) {
    const abs = path.join(ROOT, rel);
    assert.ok(fs.existsSync(abs), `缺少必要文件: ${rel}`);
    assert.ok(fs.statSync(abs).size > 0, `文件为空: ${rel}`);
  }
});

test("前端 JS 与 Python 构建脚本语法校验通过", () => {
  for (const jsRel of ["site/app.js", "site/shop.js"]) {
    execFileSync(process.execPath, ["--check", path.join(ROOT, jsRel)], { stdio: "pipe" });
  }
  const pyBin = process.platform === "win32" ? "python" : "python3";
  execFileSync(pyBin, ["-m", "py_compile", path.join(ROOT, "card-studio", "build_cards.py")], {
    stdio: "pipe",
  });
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

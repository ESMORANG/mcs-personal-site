#!/usr/bin/env node
/**
 * Submit canonical sitemap URLs to IndexNow (Bing / Yandex / Seznam / Naver).
 * Zero dependencies. Usage:
 *   node scripts/submit-indexnow.mjs
 *   node scripts/submit-indexnow.mjs --dry-run
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const SITE_DIR = path.join(ROOT, "site");
const SITEMAP_PATH = path.join(SITE_DIR, "sitemap.xml");
const HOST = "esmorang.dev";
const ENDPOINT = "https://api.indexnow.org/indexnow";

function findIndexNowKey() {
  const entries = fs.readdirSync(SITE_DIR);
  const candidates = entries.filter((name) => /^[a-f0-9]{32}\.txt$/.test(name));
  if (candidates.length !== 1) {
    throw new Error(`Expected exactly 1 IndexNow key file in site/, found ${candidates.length}`);
  }
  const key = candidates[0].replace(/\.txt$/, "");
  const content = fs.readFileSync(path.join(SITE_DIR, candidates[0]), "utf8").trim();
  if (content !== key) {
    throw new Error(`IndexNow key file content does not match filename: ${candidates[0]}`);
  }
  return key;
}

function readSitemapUrls() {
  const xml = fs.readFileSync(SITEMAP_PATH, "utf8");
  return Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), (m) => m[1].trim()).filter((u) =>
    u.startsWith(`https://${HOST}/`)
  );
}

const dryRun = process.argv.includes("--dry-run");
const key = findIndexNowKey();
const keyLocation = `https://${HOST}/${key}.txt`;
const urlList = readSitemapUrls();

if (urlList.length === 0) {
  throw new Error("No sitemap URLs found.");
}

const payload = { host: HOST, key, keyLocation, urlList };
if (dryRun) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

// Verify key file is live before submitting
const keyRes = await fetch(keyLocation);
const keyBody = (await keyRes.text()).trim();
if (keyRes.status !== 200 || keyBody !== key) {
  throw new Error(`Key verification failed at ${keyLocation}: HTTP ${keyRes.status}`);
}

const res = await fetch(ENDPOINT, {
  method: "POST",
  headers: { "Content-Type": "application/json; charset=utf-8" },
  body: JSON.stringify(payload),
});
const body = await res.text();
console.log(`IndexNow ${ENDPOINT} -> HTTP ${res.status} (${urlList.length} URLs)`);
if (body.trim()) console.log(body.trim());
if (res.status !== 200 && res.status !== 202) {
  process.exit(1);
}

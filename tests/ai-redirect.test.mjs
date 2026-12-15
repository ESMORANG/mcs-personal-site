import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import worker, { resolveTargetUrl } from "../worker/ai-redirect/src/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("ai-redirect wrangler.toml binds ai.esmorang.dev custom domain to target URL", () => {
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
});

test("ai-redirect returns 302 with no-store and noindex on root and subpaths", async () => {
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

test("ai-redirect supports HEAD requests and forwards query parameters", async () => {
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

test("ai-redirect rejects non-GET/HEAD methods with 405", async () => {
  const res = await worker.fetch(
    new Request("https://ai.esmorang.dev/", { method: "POST" }),
  );
  assert.equal(res.status, 405);
  assert.equal(res.headers.get("allow"), "GET, HEAD");
});

test("resolveTargetUrl falls back safely when configured target is invalid or non-https", () => {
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
});

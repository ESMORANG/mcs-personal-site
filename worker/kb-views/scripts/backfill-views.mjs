#!/usr/bin/env node
/**
 * Idempotent historical view backfill CLI for kb-api.esmorang.dev.
 *
 * Data source:
 *   Cloudflare Zone Edge HTTP Analytics (`httpRequestsAdaptiveGroups`, ~100% unsampled,
 *   sampleInterval ≈ 1) for zone `esmorang.dev` from 2026-12-14T00:00:00Z (first KB launch)
 *   to 2026-12-22T17:47:59Z (1 second before commit 94da156 Referer fix went live).
 *
 * Methodology:
 *   - 200 GET eyeball HTML loads on `/kb/<slug>` (canonical path after 308).
 *   - Filtered out: verified bots, explicit crawler/script/headless UAs (curl, node,
 *     HeadlessChrome, Googlebot, GoogleOther, GPTBot, Ahrefs, Semrush, etc.),
 *     stealth sitemap-sweep bots (>=4 distinct slugs in 2 min), DevTools fake iOS 13.2.3
 *     distributed scraper, 2026-12-22T01:38Z rotating-UA non-JS site sweep, and bare HTML
 *     requests whose (UA, country) never loaded CSS/JS assets (/styles.css, /app.js, /kb/kb.js).
 *   - Normalized single sampleInterval=10 outlier on 2026-12-21T11:57Z (10 -> 1).
 *   - Applied 6-hour per-(slug, UA) deduplication to match kb-api production semantics.
 *
 * Usage:
 *   node worker/kb-views/scripts/backfill-views.mjs --dry-run
 *   KB_ADMIN_BACKFILL_TOKEN=... node worker/kb-views/scripts/backfill-views.mjs --apply
 */

import { pathToFileURL } from "node:url";

export const HISTORICAL_BACKFILL = Object.freeze({
  batchId: "cf-edge-20261214-20261222-v1",
  source: "Cloudflare Zone Edge HTTP Analytics (httpRequestsAdaptiveGroups)",
  windowUtc: {
    since: "2026-12-14T00:00:00Z",
    until: "2026-12-22T17:47:59Z",
  },
  methodology: "200 GET eyeball HTML, bot/script/sweep/non-asset filtered, sampleInterval normalized, 6h per-(slug,UA) dedup",
  deltas: Object.freeze({
    "ai-knowledge-base": 12,
    "ai-coding-secret-ci-gate": 4,
    "github-student-site": 4,
    "chatgpt-plus-guide": 11,
    "campus-autologin": 6,
    "agent-hub-architecture": 10,
    "academic-report-deai-guide": 15,
    "welcome-and-roadmap": 8,
  }),
});

async function main() {
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const apiUrlIdx = args.indexOf("--api-url");
  const apiBase = (
    (apiUrlIdx !== -1 && args[apiUrlIdx + 1]) ||
    process.env.KB_API_URL ||
    "https://kb-api.esmorang.dev"
  ).replace(/\/+$/, "");

  const totalDelta = Object.values(HISTORICAL_BACKFILL.deltas).reduce((a, b) => a + b, 0);

  if (!apply) {
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          apiBase,
          batchId: HISTORICAL_BACKFILL.batchId,
          windowUtc: HISTORICAL_BACKFILL.windowUtc,
          totalDelta,
          deltas: HISTORICAL_BACKFILL.deltas,
        },
        null,
        2
      )
    );
    return;
  }

  const token = String(process.env.KB_ADMIN_BACKFILL_TOKEN || "").trim();
  if (!token) {
    console.error("Missing env KB_ADMIN_BACKFILL_TOKEN for --apply");
    process.exit(1);
  }

  const res = await fetch(`${apiBase}/api/admin/backfill`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      batchId: HISTORICAL_BACKFILL.batchId,
      deltas: HISTORICAL_BACKFILL.deltas,
    }),
  });

  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = { raw: text };
  }

  console.log(JSON.stringify({ httpStatus: res.status, ...json }, null, 2));
  if (!res.ok) {
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

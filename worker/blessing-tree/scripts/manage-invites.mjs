#!/usr/bin/env node
/**
 * ESMORANG Christmas Blessing Tree — Invite Code Registry CLI
 *
 * Subcommands:
 *   generate --universal <CODE> --count <N> --out <PRIVATE_PATH>
 *   seed     --registry <PRIVATE_PATH> --api <WORKER_URL> [--admin-secret <SECRET>] [--replace]
 *   stats    --api <WORKER_URL> [--admin-secret <SECRET>]
 *
 * Security:
 * - Refuses to write private registry inside the git repository or `site/`.
 * - `seed` sends ONLY SHA-256 hashes (never plaintext codes) to the Worker.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..", "..", "..");
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function parseArgs(argv) {
  const cmd = argv[2] || "";
  const opts = {};
  for (let i = 3; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        opts[key] = true;
      } else {
        opts[key] = next;
        i++;
      }
    }
  }
  return { cmd, opts };
}

function normalizeCode(code) {
  return String(code || "").trim().toUpperCase();
}

function sha256Hex(str) {
  return crypto.createHash("sha256").update(str, "utf8").digest("hex");
}

function randomChunk(len) {
  const bytes = crypto.randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) {
    out += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return out;
}

function generateSingleUseCode(prefix = "XMAS") {
  return `${prefix}-${randomChunk(4)}-${randomChunk(4)}`;
}

function isInsideDir(targetPath, parentDir) {
  const rel = path.relative(path.resolve(parentDir), path.resolve(targetPath));
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
}

export function validateUniversalCodeStrength(code) {
  const normalized = normalizeCode(code);
  if (!normalized || normalized.length < 10 || normalized.length > 48) {
    return { ok: false, message: "通用认证码长度需在 10 到 48 个字符之间。" };
  }
  if (!/^[A-Z0-9_-]+$/.test(normalized)) {
    return { ok: false, message: "通用认证码仅允许字母、数字、连字符(-)和下划线(_)。" };
  }
  const hasLetter = /[A-Z]/.test(normalized);
  const hasDigit = /[0-9]/.test(normalized);
  if (!hasLetter || !hasDigit) {
    return { ok: false, message: "通用认证码必须同时包含字母和数字，防止被轻易猜解。" };
  }
  if (new Set(normalized.replace(/[-_]/g, "")).size < 6) {
    return { ok: false, message: "通用认证码至少包含 6 种不同字符，禁止使用重复或过弱口令。" };
  }
  return { ok: true, normalized };
}

function cmdGenerate(opts) {
  const universal = String(opts.universal || "").trim();
  const count = Number(opts.count ?? 25);
  const prefix = String(opts.prefix || "XMAS").trim().toUpperCase();
  const defaultOut = path.join(os.homedir(), ".config", "esmorang", "tree_invites_registry.json");
  const outPath = path.resolve(String(opts.out || defaultOut));

  if (!universal) {
    console.error("Error: --universal <CODE> is required.");
    process.exit(1);
  }
  const strength = validateUniversalCodeStrength(universal);
  if (!strength.ok) {
    console.error(`Error: weak --universal code: ${strength.message}`);
    process.exit(1);
  }
  if (!Number.isInteger(count) || count < 1 || count > 500) {
    console.error("Error: --count must be an integer between 1 and 500.");
    process.exit(1);
  }
  if (isInsideDir(outPath, REPO_ROOT)) {
    console.error(`Refusing to write private registry inside public git repo: ${outPath}`);
    console.error(`Please pass an --out path outside ${REPO_ROOT} (default: ${defaultOut}).`);
    process.exit(1);
  }

  const seen = new Set([normalizeCode(universal)]);
  const singleUse = [];
  for (let idx = 1; idx <= count; idx++) {
    let code = generateSingleUseCode(prefix);
    while (seen.has(normalizeCode(code))) {
      code = generateSingleUseCode(prefix);
    }
    seen.add(normalizeCode(code));
    singleUse.push({
      index: idx,
      label: `tree-invite-${String(idx).padStart(2, "0")}`,
      code,
      hash: sha256Hex(normalizeCode(code)),
    });
  }

  const registry = {
    schema: "esmorang-blessing-tree-invites-v1",
    generatedAt: new Date().toISOString(),
    universal: {
      code: universal,
      normalized: normalizeCode(universal),
      hash: sha256Hex(normalizeCode(universal)),
    },
    singleUseCount: singleUse.length,
    singleUse,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true, mode: 0o700 });
  fs.writeFileSync(outPath, JSON.stringify(registry, null, 2) + "\n", { mode: 0o600 });
  try {
    fs.chmodSync(outPath, 0o600);
  } catch {}

  console.log(`Saved private invite registry (mode 0600): ${outPath}`);
  console.log(`Universal code: ${universal} (normalized: ${registry.universal.normalized})`);
  console.log(`Generated ${singleUse.length} single-use codes:`);
  for (const item of singleUse) {
    console.log(`  ${String(item.index).padStart(2, "0")}. ${item.code}`);
  }
}

async function cmdSeed(opts) {
  const defaultReg = path.join(os.homedir(), ".config", "esmorang", "tree_invites_registry.json");
  const regPath = path.resolve(String(opts.registry || defaultReg));
  const apiBase = String(opts.api || "https://tree-api.esmorang.dev").replace(/\/+$/, "");
  const adminSecret = String(opts["admin-secret"] || process.env.TREE_ADMIN_SECRET || "").trim();

  if (!adminSecret) {
    console.error("Error: provide --admin-secret or set TREE_ADMIN_SECRET env var.");
    process.exit(1);
  }
  if (!fs.existsSync(regPath)) {
    console.error(`Error: registry file not found: ${regPath}`);
    process.exit(1);
  }

  const reg = JSON.parse(fs.readFileSync(regPath, "utf8"));
  const payload = {
    replace: Boolean(opts.replace),
    universalHashes: reg.universal?.hash ? [reg.universal.hash] : [],
    singleUseHashes: (reg.singleUse || []).map((item) => ({
      hash: item.hash,
      label: item.label || "",
    })),
  };

  const res = await fetch(`${apiBase}/api/admin/invites/seed`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Admin-Secret": adminSecret,
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error("Seed failed:", res.status, data);
    process.exit(1);
  }
  console.log("Seeded hashed invites successfully:", data);
}

async function cmdStats(opts) {
  const apiBase = String(opts.api || "https://tree-api.esmorang.dev").replace(/\/+$/, "");
  const adminSecret = String(opts["admin-secret"] || process.env.TREE_ADMIN_SECRET || "").trim();
  if (!adminSecret) {
    console.error("Error: provide --admin-secret or set TREE_ADMIN_SECRET env var.");
    process.exit(1);
  }
  const res = await fetch(`${apiBase}/api/admin/invites/stats`, {
    headers: { "X-Admin-Secret": adminSecret },
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    console.error("Stats fetch failed:", res.status, data);
    process.exit(1);
  }
  console.log("Invite registry stats:", data);
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const { cmd, opts } = parseArgs(process.argv);
  if (cmd === "generate") {
    cmdGenerate(opts);
  } else if (cmd === "seed") {
    await cmdSeed(opts);
  } else if (cmd === "stats") {
    await cmdStats(opts);
  } else {
    console.log("Usage (prefer setting TREE_ADMIN_SECRET env var over --admin-secret):");
    console.log("  node worker/blessing-tree/scripts/manage-invites.mjs generate --universal <CODE> --count 25");
    console.log("  TREE_ADMIN_SECRET=... node worker/blessing-tree/scripts/manage-invites.mjs seed --api https://tree-api.esmorang.dev");
    console.log("  TREE_ADMIN_SECRET=... node worker/blessing-tree/scripts/manage-invites.mjs stats --api https://tree-api.esmorang.dev");
    process.exit(cmd ? 1 : 0);
  }
}

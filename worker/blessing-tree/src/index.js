/**
 * ESMORANG Personal Christmas Blessing Tree API
 * Cloudflare Workers + Durable Objects:
 *   - InviteRegistryDO: atomic invite code verification & single-use redemption (stores SHA-256 hashes only)
 *   - TreeRoomDO: per-tree blessing storage with server-side timed sealing
 *
 * Security design:
 * - Creating a tree requires a verified invite code (universal reusable code or single-use code).
 * - Visitors hanging blessings on an existing tree need NO invite code and NO login.
 * - Invite codes and owner management tokens are stored strictly as SHA-256 hex digests.
 * - Blessing messages are stripped server-side before `unlockAt` so DevTools cannot peek early.
 */

import { renderNotFoundPage, renderStandaloneTreePage } from "./delivery-page.js";

const VALID_THEMES = new Set(["twilight-lake", "pine-hearth", "starry-night", "crimson-eve"]);
const VALID_ORNAMENTS = new Set([
  "envelope", "gift", "bell", "snowflake", "gingerbread", "stocking",
  "candy", "snowman", "star", "reindeer", "cocoa", "bear",
]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_ORNAMENTS_PER_TREE = 120;
const VERIFY_TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_AVATAR_DATA_URL_LEN = 65000;

export function sanitizeAvatarDataUrl(raw) {
  if (raw === null || raw === undefined || raw === "") return "";
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (trimmed.length > MAX_AVATAR_DATA_URL_LEN) return null;
  if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function randomChars(length) {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  }
  return out;
}

export function normalizeInviteCode(code) {
  return String(code || "").trim().toUpperCase();
}

export async function sha256Hex(input) {
  const data = new TextEncoder().encode(String(input || ""));
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function signVerifyToken(secret, codeHash, reusable) {
  const exp = Date.now() + VERIFY_TOKEN_TTL_MS;
  const payload = `${codeHash}.${reusable ? "u" : "s"}.${exp}`;
  const sig = await hmacSha256Hex(secret, payload);
  return `${payload}.${sig}`;
}

export async function checkVerifyToken(secret, token, expectedCodeHash) {
  if (typeof token !== "string" || !secret) return { valid: false };
  const parts = token.split(".");
  if (parts.length !== 4) return { valid: false };
  const [codeHash, kind, expStr, sig] = parts;
  if (!timingSafeEqual(codeHash, expectedCodeHash)) return { valid: false };
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return { valid: false };
  const expectedSig = await hmacSha256Hex(secret, `${codeHash}.${kind}.${expStr}`);
  if (!timingSafeEqual(sig, expectedSig)) return { valid: false };
  return { valid: true, reusable: kind === "u" };
}

function resolveCorsHeaders(request, env) {
  const origin = request.headers.get("Origin") || "";
  const allowed = String(env.ALLOWED_ORIGINS || "https://esmorang.dev")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const matched = allowed.includes(origin) ? origin : allowed[0] || "https://esmorang.dev";
  return {
    "Access-Control-Allow-Origin": matched,
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,X-Owner-Token,X-Admin-Secret",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(payload, status = 200, corsHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders,
    },
  });
}

function isValidTreeCode(code) {
  return /^[A-Z0-9]{4,12}$/.test(code);
}

function isValidSha256Hex(str) {
  return typeof str === "string" && /^[a-f0-9]{64}$/.test(str);
}

/**
 * InviteRegistryDO — Singleton Durable Object holding hashed universal & single-use invite codes
 */
export class InviteRegistryDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async loadRegistry() {
    const reg = await this.state.storage.get("registry");
    if (reg && typeof reg === "object") return reg;
    return { universalHashes: [], singleUse: {} };
  }

  async saveRegistry(reg) {
    await this.state.storage.put("registry", reg);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    // POST /internal/seed (admin-authenticated in Worker entry)
    if (method === "POST" && url.pathname === "/internal/seed") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return jsonResponse({ ok: false, message: "无效请求体" }, 400);
      }
      const reg = body.replace ? { universalHashes: [], singleUse: {} } : await this.loadRegistry();

      if (Array.isArray(body.universalHashes)) {
        const set = new Set(reg.universalHashes || []);
        for (const h of body.universalHashes) {
          if (isValidSha256Hex(h)) set.add(h);
        }
        reg.universalHashes = Array.from(set);
      }

      if (Array.isArray(body.singleUseHashes)) {
        for (const entry of body.singleUseHashes) {
          const hash = typeof entry === "string" ? entry : entry?.hash;
          const label = typeof entry === "object" && entry?.label ? String(entry.label).slice(0, 32) : "";
          if (!isValidSha256Hex(hash)) continue;
          if (!reg.singleUse[hash]) {
            reg.singleUse[hash] = {
              label,
              used: false,
              pending: false,
              redeemedAt: null,
              treeCode: null,
              treeUrl: null,
            };
          }
        }
      }

      await this.saveRegistry(reg);
      const allSingle = Object.values(reg.singleUse);
      const usedCount = allSingle.filter((x) => x.used).length;
      return jsonResponse({
        ok: true,
        universalCount: reg.universalHashes.length,
        singleUseTotal: allSingle.length,
        singleUseUsed: usedCount,
        singleUseRemaining: allSingle.length - usedCount,
      });
    }

    // GET /internal/stats
    if (method === "GET" && url.pathname === "/internal/stats") {
      const reg = await this.loadRegistry();
      const allSingle = Object.values(reg.singleUse || {});
      const usedCount = allSingle.filter((x) => x.used).length;
      return jsonResponse({
        ok: true,
        universalCount: (reg.universalHashes || []).length,
        singleUseTotal: allSingle.length,
        singleUseUsed: usedCount,
        singleUseRemaining: allSingle.length - usedCount,
      });
    }

    // POST /internal/verify
    if (method === "POST" && url.pathname === "/internal/verify") {
      const body = await request.json().catch(() => null);
      const normalized = normalizeInviteCode(body?.code);
      if (!normalized || normalized.length > 48) {
        return jsonResponse({ ok: false, message: "请输入有效的认证码" }, 400);
      }
      const codeHash = await sha256Hex(normalized);
      const reg = await this.loadRegistry();

      const hmacSecret = this.env.INVITE_HMAC_SECRET || "";
      if (!hmacSecret) {
        return jsonResponse({ ok: false, message: "服务端尚未配置认证密钥" }, 503);
      }

      if ((reg.universalHashes || []).includes(codeHash)) {
        const verifyToken = await signVerifyToken(hmacSecret, codeHash, true);
        return jsonResponse({
          ok: true,
          reusable: true,
          alreadyRedeemed: false,
          verifyToken,
          message: "通用验证码验证通过！你可以创建并交付专属圣诞祝福树（可多次创建）。",
        });
      }

      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (!rec) {
        return jsonResponse({ ok: false, message: "认证码无效或不存在，请核对后重试" }, 400);
      }

      if (rec.used) {
        return jsonResponse({
          ok: true,
          reusable: false,
          alreadyRedeemed: true,
          treeCode: rec.treeCode,
          treeUrl: rec.treeUrl,
          message: "该一次性认证码已兑换，已为你找回上次种下的专属圣诞树链接。",
        });
      }

      const verifyToken = await signVerifyToken(hmacSecret, codeHash, false);
      return jsonResponse({
        ok: true,
        reusable: false,
        alreadyRedeemed: false,
        verifyToken,
        message: "一次性认证码验证通过！提交种树后此码将自动核销失效。",
      });
    }

    // POST /internal/reserve (atomic check + lock for single-use code before creating tree)
    if (method === "POST" && url.pathname === "/internal/reserve") {
      const body = await request.json().catch(() => null);
      const normalized = normalizeInviteCode(body?.code);
      const token = body?.verifyToken || "";
      const hmacSecret = this.env.INVITE_HMAC_SECRET || "";
      if (!normalized || !token || !hmacSecret) {
        return jsonResponse({ ok: false, message: "请先完成认证码验证" }, 403);
      }
      const codeHash = await sha256Hex(normalized);
      const tokenCheck = await checkVerifyToken(hmacSecret, token, codeHash);
      if (!tokenCheck.valid) {
        return jsonResponse({ ok: false, message: "认证状态已过期或无效，请重新验证认证码" }, 403);
      }

      const reg = await this.loadRegistry();
      if ((reg.universalHashes || []).includes(codeHash)) {
        return jsonResponse({ ok: true, reusable: true, codeHash });
      }

      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (!rec) {
        return jsonResponse({ ok: false, message: "认证码无效" }, 403);
      }
      if (rec.used) {
        return jsonResponse({
          ok: false,
          alreadyRedeemed: true,
          treeCode: rec.treeCode,
          treeUrl: rec.treeUrl,
          message: "该一次性认证码已被使用，已为你找回上次生成的圣诞树链接。",
        }, 409);
      }
      if (rec.pending && Date.now() - rec.pendingAt < 30000) {
        return jsonResponse({ ok: false, message: "该认证码正在处理中，请稍候" }, 409);
      }

      rec.pending = true;
      rec.pendingAt = Date.now();
      await this.saveRegistry(reg);
      return jsonResponse({ ok: true, reusable: false, codeHash });
    }

    // POST /internal/commit
    if (method === "POST" && url.pathname === "/internal/commit") {
      const body = await request.json().catch(() => null);
      const { codeHash, treeCode, treeUrl } = body || {};
      const reg = await this.loadRegistry();
      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (rec) {
        rec.pending = false;
        rec.used = true;
        rec.redeemedAt = new Date().toISOString();
        rec.treeCode = treeCode;
        rec.treeUrl = treeUrl;
        await this.saveRegistry(reg);
      }
      return jsonResponse({ ok: true });
    }

    // POST /internal/release (rollback reservation if tree creation failed)
    if (method === "POST" && url.pathname === "/internal/release") {
      const body = await request.json().catch(() => null);
      const { codeHash } = body || {};
      const reg = await this.loadRegistry();
      const rec = reg.singleUse ? reg.singleUse[codeHash] : null;
      if (rec && !rec.used) {
        rec.pending = false;
        await this.saveRegistry(reg);
      }
      return jsonResponse({ ok: true });
    }

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  }
}

export class TreeRoomDO {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async isOwnerRequest(request, tree) {
    const token = (request.headers.get("X-Owner-Token") || "").trim();
    if (!token || !tree || !tree.ownerTokenHash) return false;
    const hash = await sha256Hex(token);
    return timingSafeEqual(hash, tree.ownerTokenHash);
  }

  sanitizeTreeForClient(tree, isOwner) {
    const now = Date.now();
    const unlockMs = new Date(tree.unlockAt).getTime();
    const unlocked = Number.isFinite(unlockMs) ? now >= unlockMs : false;

    const ornaments = (tree.ornaments || []).map((o) => {
      const canRead = unlocked && (!o.privateToOwner || isOwner);
      return {
        id: o.id,
        slot: o.slot,
        ornamentType: o.ornamentType,
        senderName: o.anonymous ? "神秘圣诞老人" : o.senderName,
        anonymous: Boolean(o.anonymous),
        privateToOwner: Boolean(o.privateToOwner),
        createdAt: o.createdAt,
        sealed: !unlocked,
        lockedPrivate: unlocked && Boolean(o.privateToOwner) && !isOwner,
        message: canRead ? o.message : null,
        ownerReply: unlocked ? o.ownerReply || "" : "",
      };
    });

    return {
      ok: true,
      isOwner,
      unlocked,
      tree: {
        code: tree.code,
        ownerName: tree.ownerName,
        ownerAvatar: tree.ownerAvatar,
        ownerAvatarDataUrl: tree.ownerAvatarDataUrl || "",
        title: tree.title,
        theme: tree.theme,
        unlockAt: tree.unlockAt,
        allowAnonymous: Boolean(tree.allowAnonymous),
        accepting: Boolean(tree.accepting),
        ornaments,
      },
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const method = request.method.toUpperCase();

    // POST /internal/create
    if (method === "POST" && url.pathname === "/internal/create") {
      const existing = await this.state.storage.get("tree");
      if (existing) return jsonResponse({ ok: false, message: "树号已存在" }, 409);

      const body = await request.json().catch(() => null);
      if (!body || typeof body.ownerName !== "string") {
        return jsonResponse({ ok: false, message: "缺少树主昵称" }, 400);
      }

      const ownerName = body.ownerName.trim().slice(0, 18);
      if (!ownerName) return jsonResponse({ ok: false, message: "昵称不能为空" }, 400);

      const avatarChars = Array.from(typeof body.ownerAvatar === "string" ? body.ownerAvatar.trim() : "");
      const ownerAvatar = (avatarChars[0] || Array.from(ownerName)[0] || "🎄").toUpperCase();
      const ownerAvatarDataUrl = sanitizeAvatarDataUrl(body.ownerAvatarDataUrl);
      if (ownerAvatarDataUrl === null) {
        return jsonResponse({ ok: false, message: "头像图片格式或体积无效（仅支持 JPG/PNG/WebP 且压缩后 48KB 内）" }, 400);
      }
      const title = (typeof body.title === "string" ? body.title.trim() : "").slice(0, 28) || "来给我的圣诞树挂个祝福吧";
      const theme = VALID_THEMES.has(body.theme) ? body.theme : "twilight-lake";
      const unlockDate = new Date(body.unlockAt || "");
      if (Number.isNaN(unlockDate.getTime())) {
        return jsonResponse({ ok: false, message: "解锁时间格式无效" }, 400);
      }

      const ownerToken = `TREE-${randomChars(4)}-${randomChars(4)}`;
      const ownerTokenHash = await sha256Hex(ownerToken);

      const tree = {
        code: body.code,
        ownerName,
        ownerAvatar,
        ownerAvatarDataUrl,
        title,
        theme,
        unlockAt: unlockDate.toISOString(),
        allowAnonymous: body.allowAnonymous !== false,
        accepting: true,
        ownerTokenHash,
        createdAt: new Date().toISOString(),
        ornaments: [],
      };
      await this.state.storage.put("tree", tree);
      return jsonResponse({
        ok: true,
        code: tree.code,
        ownerToken,
        tree: this.sanitizeTreeForClient(tree, true).tree,
      }, 201);
    }

    const tree = await this.state.storage.get("tree");
    if (!tree) {
      return jsonResponse({ ok: false, message: "未找到该树号对应的圣诞树" }, 404);
    }

    // GET /internal/get
    if (method === "GET" && url.pathname === "/internal/get") {
      const isOwner = await this.isOwnerRequest(request, tree);
      return jsonResponse(this.sanitizeTreeForClient(tree, isOwner));
    }

    // PATCH /internal/update (owner only)
    if (method === "PATCH" && url.pathname === "/internal/update") {
      const isOwner = await this.isOwnerRequest(request, tree);
      if (!isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const patch = await request.json().catch(() => null);
      if (!patch || typeof patch !== "object") return jsonResponse({ ok: false, message: "无效请求体" }, 400);

      if (typeof patch.title === "string" && patch.title.trim()) {
        tree.title = patch.title.trim().slice(0, 28);
      }
      if (typeof patch.unlockAt === "string" && patch.unlockAt) {
        const d = new Date(patch.unlockAt);
        if (!Number.isNaN(d.getTime())) tree.unlockAt = d.toISOString();
      }
      if (typeof patch.accepting === "boolean") tree.accepting = patch.accepting;
      if (typeof patch.allowAnonymous === "boolean") tree.allowAnonymous = patch.allowAnonymous;
      if (typeof patch.theme === "string" && VALID_THEMES.has(patch.theme)) tree.theme = patch.theme;
      if (Object.prototype.hasOwnProperty.call(patch, "ownerAvatarDataUrl")) {
        const cleanAvatar = sanitizeAvatarDataUrl(patch.ownerAvatarDataUrl);
        if (cleanAvatar === null) {
          return jsonResponse({ ok: false, message: "头像图片格式或体积无效" }, 400);
        }
        tree.ownerAvatarDataUrl = cleanAvatar;
      }

      await this.state.storage.put("tree", tree);
      return jsonResponse(this.sanitizeTreeForClient(tree, true));
    }

    // POST /internal/ornaments (add a blessing — NO invite code required for friends)
    if (method === "POST" && url.pathname === "/internal/ornaments") {
      if (!tree.accepting) {
        return jsonResponse({ ok: false, message: "树主已暂停接收新祝福" }, 403);
      }
      if ((tree.ornaments || []).length >= MAX_ORNAMENTS_PER_TREE) {
        return jsonResponse({ ok: false, message: "这棵圣诞树已经挂满祝福啦" }, 409);
      }

      const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
      const rateKey = `rate:${clientIp}`;
      const lastWrite = (await this.state.storage.get(rateKey)) || 0;
      if (Date.now() - lastWrite < 8000) {
        return jsonResponse({ ok: false, message: "提交太快啦，请稍等几秒再挂下一份祝福" }, 429);
      }

      const body = await request.json().catch(() => null);
      if (!body || typeof body.message !== "string") {
        return jsonResponse({ ok: false, message: "请填写祝福语" }, 400);
      }
      const message = body.message.trim().slice(0, 200);
      if (!message) return jsonResponse({ ok: false, message: "祝福语不能为空" }, 400);

      const ornamentType = VALID_ORNAMENTS.has(body.ornamentType) ? body.ornamentType : "envelope";
      const anonymous = Boolean(body.anonymous) && Boolean(tree.allowAnonymous);
      const senderName = anonymous
        ? "神秘圣诞老人"
        : ((typeof body.senderName === "string" ? body.senderName.trim() : "").slice(0, 16) || "热心好友");
      const privateToOwner = Boolean(body.privateToOwner);

      const usedSlots = new Set((tree.ornaments || []).map((o) => o.slot));
      let slot = Number.isInteger(body.slot) && body.slot >= 0 && body.slot < MAX_ORNAMENTS_PER_TREE && !usedSlots.has(body.slot)
        ? body.slot
        : 0;
      while (usedSlots.has(slot)) slot += 1;

      const item = {
        id: `orn-${Date.now()}-${randomChars(4)}`,
        slot,
        ornamentType,
        senderName,
        anonymous,
        privateToOwner,
        message,
        createdAt: new Date().toISOString(),
        ownerReply: "",
      };

      tree.ornaments.push(item);
      await this.state.storage.put("tree", tree);
      await this.state.storage.put(rateKey, Date.now());
      return jsonResponse({ ok: true, id: item.id, slot: item.slot }, 201);
    }

    // POST /internal/ornaments/:id/reply (owner only)
    const replyMatch = url.pathname.match(/^\/internal\/ornaments\/([a-zA-Z0-9_-]+)\/reply$/);
    if (method === "POST" && replyMatch) {
      const isOwner = await this.isOwnerRequest(request, tree);
      if (!isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const body = await request.json().catch(() => null);
      const reply = typeof body?.reply === "string" ? body.reply.trim().slice(0, 120) : "";
      const target = (tree.ornaments || []).find((o) => o.id === replyMatch[1]);
      if (!target) return jsonResponse({ ok: false, message: "挂件不存在" }, 404);
      target.ownerReply = reply;
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true });
    }

    // DELETE /internal/ornaments/:id (owner only)
    const delMatch = url.pathname.match(/^\/internal\/ornaments\/([a-zA-Z0-9_-]+)$/);
    if (method === "DELETE" && delMatch) {
      const isOwner = await this.isOwnerRequest(request, tree);
      if (!isOwner) return jsonResponse({ ok: false, message: "树主口令无效" }, 403);
      const before = tree.ornaments.length;
      tree.ornaments = tree.ornaments.filter((o) => o.id !== delMatch[1]);
      if (tree.ornaments.length === before) {
        return jsonResponse({ ok: false, message: "挂件不存在" }, 404);
      }
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true });
    }

    // POST /internal/rotate-owner (admin-only recovery of owner passcode)
    if (method === "POST" && url.pathname === "/internal/rotate-owner") {
      const ownerToken = `TREE-${randomChars(4)}-${randomChars(4)}`;
      tree.ownerTokenHash = await sha256Hex(ownerToken);
      await this.state.storage.put("tree", tree);
      return jsonResponse({ ok: true, code: tree.code, ownerToken });
    }

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  }
}

function getInviteStub(env) {
  return env.INVITE_REGISTRY.get(env.INVITE_REGISTRY.idFromName("global"));
}

function isAdminAuthorized(request, env) {
  const expected = env.ADMIN_SECRET || "";
  const provided = request.headers.get("X-Admin-Secret") || "";
  return Boolean(expected && provided && timingSafeEqual(provided, expected));
}

export default {
  async fetch(request, env) {
    const cors = resolveCorsHeaders(request, env);
    const method = request.method.toUpperCase();
    if (method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    const url = new URL(request.url);

    if (method === "GET" && url.pathname === "/api/health") {
      return jsonResponse({ ok: true, service: "esmorang-blessing-tree", inviteGate: true }, 200, cors);
    }

    // Admin endpoints for seeding hashed invite codes & inspecting stats
    if (url.pathname === "/api/admin/invites/seed" && method === "POST") {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
      }
      const res = await getInviteStub(env).fetch("https://invite.internal/internal/seed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: request.body,
      });
      return jsonResponse(await res.json(), res.status, cors);
    }

    if (url.pathname === "/api/admin/invites/stats" && method === "GET") {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
      }
      const res = await getInviteStub(env).fetch("https://invite.internal/internal/stats");
      return jsonResponse(await res.json(), res.status, cors);
    }

    // Admin idempotent seed for default showcase tree (e.g. ESMO26)
    if (url.pathname === "/api/admin/trees/seed-demo" && method === "POST") {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
      }
      const body = await request.json().catch(() => null);
      const code = String(body?.code || "ESMO26").trim().toUpperCase();
      if (!isValidTreeCode(code)) {
        return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
      }
      const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
      const res = await stub.fetch("https://tree.internal/internal/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code,
          ownerName: body?.ownerName || "ESMORANG",
          ownerAvatar: body?.ownerAvatar || "E",
          title: body?.title || "来给我的圣诞树挂个祝福吧",
          theme: body?.theme || "twilight-lake",
          unlockAt: body?.unlockAt || "2026-12-24T20:00:00+08:00",
          allowAnonymous: true,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        return jsonResponse({ ok: true, alreadyExists: true, code }, 200, cors);
      }
      return jsonResponse(data, res.status, cors);
    }

    if (url.pathname === "/api/admin/trees/rotate-owner" && method === "POST") {
      if (!isAdminAuthorized(request, env)) {
        return jsonResponse({ ok: false, message: "管理员鉴权失败" }, 403, cors);
      }
      const body = await request.json().catch(() => null);
      const code = String(body?.code || "").trim().toUpperCase();
      if (!isValidTreeCode(code)) {
        return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
      }
      const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
      const res = await stub.fetch("https://tree.internal/internal/rotate-owner", { method: "POST" });
      return jsonResponse(await res.json(), res.status, cors);
    }

    // POST /api/invite/verify
    if (method === "POST" && url.pathname === "/api/invite/verify") {
      const res = await getInviteStub(env).fetch("https://invite.internal/internal/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: request.body,
      });
      return jsonResponse(await res.json(), res.status, cors);
    }

    // POST /api/trees — create a new tree (requires verified inviteCode + verifyToken)
    if (method === "POST" && url.pathname === "/api/trees") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return jsonResponse({ ok: false, message: "请求体格式无效" }, 400, cors);
      }

      const inviteStub = getInviteStub(env);
      const reserveRes = await inviteStub.fetch("https://invite.internal/internal/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: body.inviteCode, verifyToken: body.verifyToken }),
      });
      const reserveData = await reserveRes.json();
      if (!reserveRes.ok || !reserveData.ok) {
        return jsonResponse(reserveData, reserveRes.status, cors);
      }

      const deliveryBase = String(env.DELIVERY_SITE_BASE || "https://tree.esmorang.dev").replace(/\/+$/, "");
      let createdRes = null;
      let createdData = null;
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomChars(8);
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
        const res = await stub.fetch("https://tree.internal/internal/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, code }),
        });
        if (res.status !== 409) {
          createdRes = res;
          createdData = await res.json();
          break;
        }
      }

      if (!createdRes || !createdRes.ok || !createdData?.ok) {
        if (!reserveData.reusable) {
          await inviteStub.fetch("https://invite.internal/internal/release", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ codeHash: reserveData.codeHash }),
          });
        }
        return jsonResponse(createdData || { ok: false, message: "分配树号冲突，请重试" }, createdRes?.status || 503, cors);
      }

      const treeUrl = `${deliveryBase}/${encodeURIComponent(createdData.code)}`;
      if (!reserveData.reusable) {
        await inviteStub.fetch("https://invite.internal/internal/commit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            codeHash: reserveData.codeHash,
            treeCode: createdData.code,
            treeUrl,
          }),
        });
      }

      return jsonResponse(
        {
          ...createdData,
          treeUrl,
          reusable: Boolean(reserveData.reusable),
        },
        createdRes.status,
        cors
      );
    }

    // Routes scoped to /api/trees/:code...
    const match = url.pathname.match(/^\/api\/trees\/([A-Za-z0-9]+)(\/.*)?$/);
    if (match) {
      const code = match[1].toUpperCase();
      if (!isValidTreeCode(code)) {
        return jsonResponse({ ok: false, message: "树号格式无效" }, 400, cors);
      }
      const tail = match[2] || "";
      const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));

      let internalPath = "";
      if (method === "GET" && tail === "") internalPath = "/internal/get";
      else if (method === "PATCH" && tail === "") internalPath = "/internal/update";
      else if (method === "POST" && tail === "/ornaments") internalPath = "/internal/ornaments";
      else if (method === "POST" && /^\/ornaments\/[a-zA-Z0-9_-]+\/reply$/.test(tail)) internalPath = `/internal${tail}`;
      else if (method === "DELETE" && /^\/ornaments\/[a-zA-Z0-9_-]+$/.test(tail)) internalPath = `/internal${tail}`;
      else return jsonResponse({ ok: false, message: "不支持的接口路径" }, 404, cors);

      const forwardHeaders = new Headers();
      if (request.headers.get("Content-Type")) forwardHeaders.set("Content-Type", request.headers.get("Content-Type"));
      if (request.headers.get("X-Owner-Token")) forwardHeaders.set("X-Owner-Token", request.headers.get("X-Owner-Token"));
      if (request.headers.get("CF-Connecting-IP")) forwardHeaders.set("CF-Connecting-IP", request.headers.get("CF-Connecting-IP"));

      const res = await stub.fetch(`https://tree.internal${internalPath}`, {
        method,
        headers: forwardHeaders,
        body: method === "GET" || method === "DELETE" ? undefined : request.body,
      });
      const data = await res.json();
      return jsonResponse(data, res.status, cors);
    }

    // Dedicated standalone personal tree delivery pages: https://tree.esmorang.dev/<CODE>
    const publicBase = String(env.PUBLIC_SITE_BASE || "https://esmorang.dev").replace(/\/+$/, "");
    const deliveryBase = String(env.DELIVERY_SITE_BASE || "https://tree.esmorang.dev").replace(/\/+$/, "");
    if (method === "GET" && (url.pathname === "/" || url.pathname === "")) {
      return Response.redirect(`${publicBase}/workshop/christmas-tree/`, 302);
    }

    const standaloneMatch = url.pathname.match(/^\/([A-Za-z0-9]{4,12})\/?$/);
    if (method === "GET" && standaloneMatch) {
      const code = standaloneMatch[1].toUpperCase();
      const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
      const res = await stub.fetch("https://tree.internal/internal/get");
      const data = await res.json();
      const htmlHeaders = {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "strict-origin-when-cross-origin",
        "Content-Security-Policy": `default-src 'self' ${publicBase}; base-uri 'self'; form-action 'self'; object-src 'none'; img-src 'self' data: blob: ${publicBase}; style-src 'self' 'unsafe-inline' ${publicBase} https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; script-src 'self' 'unsafe-inline' ${publicBase}; connect-src 'self' https://tree-api.esmorang.dev ${deliveryBase};`,
      };
      if (!res.ok || !data.ok || !data.tree) {
        return new Response(renderNotFoundPage(publicBase), { status: 404, headers: htmlHeaders });
      }
      return new Response(
        renderStandaloneTreePage({ tree: data.tree, publicBase, deliveryBase }),
        { status: 200, headers: htmlHeaders }
      );
    }

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  },
};

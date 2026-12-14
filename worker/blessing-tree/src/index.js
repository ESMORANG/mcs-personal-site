/**
 * ESMORANG Personal Christmas Blessing Tree API
 * Cloudflare Workers + Durable Objects (one DO instance per tree code)
 *
 * Security design:
 * - Owner management token is returned once on creation; only its SHA-256 hex digest is stored.
 * - Messages are stripped server-side before `unlockAt` so visitors cannot inspect sealed blessings via DevTools.
 * - `privateToOwner` blessings remain hidden from non-owners even after `unlockAt`.
 */

const VALID_THEMES = new Set(["twilight-lake", "pine-hearth", "starry-night", "crimson-eve"]);
const VALID_ORNAMENTS = new Set([
  "envelope", "gift", "bell", "snowflake", "gingerbread", "stocking",
  "candy", "snowman", "star", "reindeer", "cocoa", "bear",
]);
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const MAX_ORNAMENTS_PER_TREE = 120;

function randomChars(length) {
  const buf = new Uint8Array(length);
  crypto.getRandomValues(buf);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  }
  return out;
}

async function sha256Hex(input) {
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
    "Access-Control-Allow-Headers": "Content-Type,X-Owner-Token",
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

      const ownerAvatar = (typeof body.ownerAvatar === "string" ? body.ownerAvatar.trim() : "")
        .slice(0, 4) || ownerName.slice(0, 1).toUpperCase();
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

      await this.state.storage.put("tree", tree);
      return jsonResponse(this.sanitizeTreeForClient(tree, true));
    }

    // POST /internal/ornaments (add a blessing)
    if (method === "POST" && url.pathname === "/internal/ornaments") {
      if (!tree.accepting) {
        return jsonResponse({ ok: false, message: "树主已暂停接收新祝福" }, 403);
      }
      if ((tree.ornaments || []).length >= MAX_ORNAMENTS_PER_TREE) {
        return jsonResponse({ ok: false, message: "这棵圣诞树已经挂满祝福啦" }, 409);
      }

      // Simple per-IP throttle (max 1 write per 8 seconds per tree)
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

    return jsonResponse({ ok: false, message: "Not Found" }, 404);
  }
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
      return jsonResponse({ ok: true, service: "esmorang-blessing-tree" }, 200, cors);
    }

    // POST /api/trees — create a new tree with unique 6-char code
    if (method === "POST" && url.pathname === "/api/trees") {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== "object") {
        return jsonResponse({ ok: false, message: "请求体格式无效" }, 400, cors);
      }
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomChars(6);
        const stub = env.TREE_ROOMS.get(env.TREE_ROOMS.idFromName(code));
        const res = await stub.fetch("https://tree.internal/internal/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, code }),
        });
        if (res.status !== 409) {
          const data = await res.json();
          return jsonResponse(data, res.status, cors);
        }
      }
      return jsonResponse({ ok: false, message: "分配树号冲突，请重试" }, 503, cors);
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

    return jsonResponse({ ok: false, message: "Not Found" }, 404, cors);
  },
};

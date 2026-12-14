(() => {
  const ui = window.ESMORANG_UI || {
    showToast: () => {},
    copyText: async () => {},
  };

  const STANDALONE_CFG = window.ESMORANG_TREE_STANDALONE || null;
  const TREE_API_BASE = (
    (STANDALONE_CFG && STANDALONE_CFG.apiBase) ||
    window.ESMORANG_TREE_API_BASE ||
    "https://tree-api.esmorang.dev"
  ).replace(/\/+$/, "");
  const DELIVERY_SITE_BASE = (
    (STANDALONE_CFG && STANDALONE_CFG.deliveryBase) ||
    "https://tree.esmorang.dev"
  ).replace(/\/+$/, "");
  const STORAGE_LOCAL_TREES = "esmorang_blessing_trees_v1";
  const STORAGE_SAVED_PASSCODES = "esmorang_blessing_passcodes_v1";
  const STORAGE_RECENT_TREES = "esmorang_blessing_recent_v1";
  const SLOTS_PER_PAGE = 12;

  // 12 ornament coordinates (percentage inside .tree-canvas-wrap)
  const SLOT_COORDS = [
    { x: 50, y: 24 },
    { x: 41, y: 36 },
    { x: 59, y: 37 },
    { x: 34, y: 50 },
    { x: 50, y: 49 },
    { x: 66, y: 51 },
    { x: 28, y: 65 },
    { x: 43, y: 64 },
    { x: 58, y: 65 },
    { x: 72, y: 66 },
    { x: 35, y: 80 },
    { x: 65, y: 80 },
  ];

  const ORNAMENTS = [
    {
      id: "envelope",
      name: "圣诞信封",
      color: "#D9453A",
      svg: `<svg viewBox="0 0 48 48"><rect x="7" y="16" width="34" height="24" rx="5" fill="#FFFDF6" stroke="#5A3E2B" stroke-width="2.2"/><path d="M9 19 L24 30 L39 19" fill="none" stroke="#5A3E2B" stroke-width="2.2" stroke-linejoin="round"/><path d="M21 25 C21 23 24 23 24 25 C24 23 27 23 27 25 C27 27 24 29 24 29 C24 29 21 27 21 25 Z" fill="#D9453A"/><path d="M14 16 C16 6 30 5 36 15 Z" fill="#D9453A" stroke="#5A3E2B" stroke-width="1.8"/><circle cx="37" cy="13" r="3.5" fill="#FFFFFF" stroke="#5A3E2B" stroke-width="1.8"/></svg>`,
    },
    {
      id: "gift",
      name: "丝带礼盒",
      color: "#E05246",
      svg: `<svg viewBox="0 0 48 48"><rect x="10" y="18" width="28" height="22" rx="4" fill="#D9453A" stroke="#5A211C" stroke-width="2"/><rect x="8" y="14" width="32" height="7" rx="2" fill="#E85A4F" stroke="#5A211C" stroke-width="2"/><rect x="21" y="14" width="6" height="26" fill="#F8D878"/><path d="M24 14 C18 6 12 10 17 14 M24 14 C30 6 36 10 31 14" fill="none" stroke="#F8D878" stroke-width="2.6" stroke-linecap="round"/></svg>`,
    },
    {
      id: "bell",
      name: "金色铃铛",
      color: "#E6B44C",
      svg: `<svg viewBox="0 0 48 48"><path d="M24 10 C15 10 12 18 12 26 L9 33 H39 L36 26 C36 18 33 10 24 10 Z" fill="#F4C753" stroke="#6E4F16" stroke-width="2"/><circle cx="24" cy="36" r="4" fill="#C98A2B" stroke="#6E4F16" stroke-width="1.8"/><circle cx="24" cy="8" r="3" fill="#D9453A"/></svg>`,
    },
    {
      id: "snowflake",
      name: "雪花水晶",
      color: "#8AD4FF",
      svg: `<svg viewBox="0 0 48 48"><circle cx="24" cy="24" r="17" fill="#1D4F7A" opacity="0.9" stroke="#B7E4FF" stroke-width="2"/><g stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round"><line x1="24" y1="11" x2="24" y2="37"/><line x1="13" y1="17.5" x2="35" y2="30.5"/><line x1="13" y1="30.5" x2="35" y2="17.5"/></g><circle cx="24" cy="24" r="3.5" fill="#B7E4FF"/></svg>`,
    },
    {
      id: "gingerbread",
      name: "姜饼人",
      color: "#C47A42",
      svg: `<svg viewBox="0 0 48 48"><circle cx="24" cy="14" r="7" fill="#C67B43" stroke="#5D3418" stroke-width="2"/><path d="M13 24 H35 M18 21 V38 M30 21 V38 M18 21 H30 V31 H18 Z" fill="#C67B43" stroke="#5D3418" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="21.5" cy="13" r="1.3" fill="#FFF"/><circle cx="26.5" cy="13" r="1.3" fill="#FFF"/><circle cx="24" cy="25" r="1.8" fill="#D9453A"/><circle cx="24" cy="30" r="1.8" fill="#2E8B57"/></svg>`,
    },
    {
      id: "stocking",
      name: "圣诞长袜",
      color: "#CC3B3B",
      svg: `<svg viewBox="0 0 48 48"><path d="M18 10 H32 V26 C32 32 28 38 19 38 C13 38 11 33 14 29 L18 25 Z" fill="#D9453A" stroke="#5A211C" stroke-width="2"/><rect x="16" y="8" width="18" height="7" rx="3" fill="#FFFFFF" stroke="#5A211C" stroke-width="2"/></svg>`,
    },
    {
      id: "candy",
      name: "拐杖糖",
      color: "#E85D75",
      svg: `<svg viewBox="0 0 48 48"><path d="M29 38 V17 C29 10 18 10 18 17" fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round"/><path d="M29 38 V17 C29 10 18 10 18 17" fill="none" stroke="#E04358" stroke-width="7" stroke-dasharray="5 5" stroke-linecap="round"/></svg>`,
    },
    {
      id: "snowman",
      name: "小雪人",
      color: "#E9F4FF",
      svg: `<svg viewBox="0 0 48 48"><circle cx="24" cy="31" r="10" fill="#FFFFFF" stroke="#4D6682" stroke-width="2"/><circle cx="24" cy="17" r="7" fill="#FFFFFF" stroke="#4D6682" stroke-width="2"/><rect x="17" y="21" width="14" height="3.5" rx="1.5" fill="#D9453A"/><circle cx="21.5" cy="16" r="1.2" fill="#222"/><circle cx="26.5" cy="16" r="1.2" fill="#222"/><polygon points="24,18 29,19.5 24,20.5" fill="#F08A24"/></svg>`,
    },
    {
      id: "star",
      name: "许愿金星",
      color: "#FAD96B",
      svg: `<svg viewBox="0 0 48 48"><polygon points="24,7 29,18 41,19.5 32,27.5 34.5,39.5 24,33.5 13.5,39.5 16,27.5 7,19.5 19,18" fill="#FCE07A" stroke="#855D16" stroke-width="2" stroke-linejoin="round"/></svg>`,
    },
    {
      id: "reindeer",
      name: "驯鹿铃铛",
      color: "#A86C3E",
      svg: `<svg viewBox="0 0 48 48"><path d="M16 15 L12 8 M16 12 L19 9 M32 15 L36 8 M32 12 L29 9" stroke="#6E4424" stroke-width="2.4" stroke-linecap="round"/><circle cx="24" cy="26" r="11" fill="#B87A4B" stroke="#5D3418" stroke-width="2"/><circle cx="20" cy="24" r="1.5" fill="#222"/><circle cx="28" cy="24" r="1.5" fill="#222"/><circle cx="24" cy="29" r="3" fill="#D9453A"/></svg>`,
    },
    {
      id: "cocoa",
      name: "热可可杯",
      color: "#D96A4F",
      svg: `<svg viewBox="0 0 48 48"><rect x="11" y="18" width="22" height="20" rx="5" fill="#D9453A" stroke="#5A211C" stroke-width="2"/><path d="M33 22 H37 C39 22 40 24 40 26 C40 29 38 31 35 31 H33" fill="none" stroke="#5A211C" stroke-width="2.4"/><ellipse cx="22" cy="18" rx="10" ry="3.5" fill="#6B3E26"/><circle cx="19" cy="17" r="2.2" fill="#FFF"/><circle cx="25" cy="17" r="2.2" fill="#FFF"/></svg>`,
    },
    {
      id: "bear",
      name: "暖冬小熊",
      color: "#C48A5A",
      svg: `<svg viewBox="0 0 48 48"><circle cx="15" cy="15" r="5" fill="#C48A5A" stroke="#5D381B" stroke-width="2"/><circle cx="33" cy="15" r="5" fill="#C48A5A" stroke="#5D381B" stroke-width="2"/><circle cx="24" cy="25" r="12" fill="#D49B6A" stroke="#5D381B" stroke-width="2"/><ellipse cx="24" cy="28.5" rx="5" ry="3.8" fill="#F7DEC4"/><circle cx="20" cy="23" r="1.5" fill="#2A1A10"/><circle cx="28" cy="23" r="1.5" fill="#2A1A10"/><circle cx="24" cy="27" r="1.8" fill="#3B2314"/></svg>`,
    },
  ];

  function getOrnamentById(id) {
    return ORNAMENTS.find((o) => o.id === id) || ORNAMENTS[0];
  }

  function escapeHtml(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function defaultChristmasEveIso() {
    const now = new Date();
    const y = now.getFullYear();
    const target = new Date(`${y}-12-24T20:00:00+08:00`);
    if (now.getTime() > target.getTime() + 7 * 86400 * 1000) {
      return new Date(`${y + 1}-12-24T20:00:00+08:00`).toISOString();
    }
    return target.toISOString();
  }

  function formatUnlockLabel(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "平安夜 20:00 一起拆开";
    let m;
    let day;
    let hh;
    let mm;
    try {
      const parts = new Intl.DateTimeFormat("en-US", {
        timeZone: "Asia/Shanghai",
        month: "numeric",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).formatToParts(d);
      const get = (t) => parts.find((p) => p.type === t)?.value;
      m = Number(get("month"));
      day = Number(get("day"));
      hh = String(get("hour") || "20").padStart(2, "0");
      if (hh === "24") hh = "00";
      mm = String(get("minute") || "00").padStart(2, "0");
    } catch {
      m = d.getMonth() + 1;
      day = d.getDate();
      hh = String(d.getHours()).padStart(2, "0");
      mm = String(d.getMinutes()).padStart(2, "0");
    }
    if (m === 12 && day === 24) return `平安夜 ${hh}:${mm} 一起拆开`;
    if (m === 12 && day === 25) return `圣诞节 ${hh}:${mm} 一起拆开`;
    return `${m}月${day}日 ${hh}:${mm} 一起拆开`;
  }

  function toDatetimeLocalValue(iso) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function randomCode(len = 6) {
    const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let out = "";
    const arr = new Uint8Array(len);
    if (window.crypto && window.crypto.getRandomValues) {
      window.crypto.getRandomValues(arr);
      for (let i = 0; i < len; i++) out += chars[arr[i] % chars.length];
    } else {
      for (let i = 0; i < len; i++) out += chars[Math.floor(Math.random() * chars.length)];
    }
    return out;
  }

  // Passcode storage per tree code (saved locally for the creator)
  function getSavedPasscodes() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_SAVED_PASSCODES) || "{}") || {};
    } catch {
      return {};
    }
  }

  function savePasscode(code, passcode) {
    const map = getSavedPasscodes();
    if (passcode) map[code] = passcode;
    else delete map[code];
    try {
      localStorage.setItem(STORAGE_SAVED_PASSCODES, JSON.stringify(map));
    } catch {}
  }

  function getRecentTrees() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_RECENT_TREES) || "[]");
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  function recordRecentTree(tree) {
    if (!tree || !tree.code) return;
    const list = getRecentTrees().filter((t) => t.code !== tree.code);
    list.unshift({ code: tree.code, ownerName: tree.ownerName });
    try {
      localStorage.setItem(STORAGE_RECENT_TREES, JSON.stringify(list.slice(0, 12)));
    } catch {}
  }

  // Local Demo Store (used when remote Worker is not yet deployed or unreachable)
  function createSeededDemoTree() {
    const eveIso = defaultChristmasEveIso();
    return {
      code: "ESMO26",
      ownerName: "ESMORANG",
      ownerAvatar: "E",
      title: "来给我的圣诞树挂个祝福吧",
      theme: "twilight-lake",
      unlockAt: eveIso,
      allowAnonymous: true,
      accepting: true,
      ownerPasscode: "DEMO-ESMO-2026",
      createdAt: new Date().toISOString(),
      ornaments: [
        {
          id: "seed-1",
          slot: 0,
          ornamentType: "envelope",
          senderName: "阿林",
          anonymous: false,
          privateToOwner: false,
          message: "平安夜快乐！今年看你从机器人仿真一路折腾到 3D 工坊，明年继续冲！",
          createdAt: new Date(Date.now() - 3600 * 1000 * 5).toISOString(),
          ownerReply: "",
        },
        {
          id: "seed-2",
          slot: 1,
          ornamentType: "gift",
          senderName: "神秘圣诞老人",
          anonymous: true,
          privateToOwner: false,
          message: "偷偷在树上挂一份好运礼盒，愿你写的代码少出 Bug，实验一把过！",
          createdAt: new Date(Date.now() - 3600 * 1000 * 2).toISOString(),
          ownerReply: "",
        },
        {
          id: "seed-3",
          slot: 2,
          ornamentType: "cocoa",
          senderName: "小满",
          anonymous: false,
          privateToOwner: false,
          message: "冬天记得多喝热饮，平安夜 20:00 一起拆开这些祝福吧 🎄",
          createdAt: new Date(Date.now() - 3600 * 1000).toISOString(),
          ownerReply: "",
        },
      ],
    };
  }

  function loadLocalDb() {
    try {
      const raw = localStorage.getItem(STORAGE_LOCAL_TREES);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && parsed.ESMO26) return parsed;
      }
    } catch {}
    const seeded = { ESMO26: createSeededDemoTree() };
    saveLocalDb(seeded);
    return seeded;
  }

  function saveLocalDb(db) {
    try {
      localStorage.setItem(STORAGE_LOCAL_TREES, JSON.stringify(db));
    } catch {}
  }

  // Unified API Adapter (Remote Cloudflare Worker with graceful local fallback)
  let backendMode = "local"; // "remote" | "local"
  let simulateUnlocked = false;

  async function probeRemoteBackend() {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 2200);
      const res = await fetch(`${TREE_API_BASE}/api/health`, { signal: ctrl.signal, cache: "no-store" });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        if (data && data.ok) {
          backendMode = "remote";
          return true;
        }
      }
    } catch {}
    backendMode = "local";
    return false;
  }

  const TREE_API_ADAPTER = {
    getMode: () => backendMode,
    async verifyInviteCode(code) {
      const clean = String(code || "").trim().toUpperCase();
      if (!clean) return { ok: false, message: "请输入有效的认证码" };
      if (backendMode === "remote") {
        const res = await fetch(`${TREE_API_BASE}/api/invite/verify`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: clean }),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) {
          return { ok: false, message: data.message || "认证码无效或已失效，请核对后重试" };
        }
        return data;
      }
      const isLocalHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (!isLocalHost) {
        return {
          ok: false,
          message: "认证码校验服务（tree-api.esmorang.dev）暂未连接，部署 Worker 后即可使用正式认证码交付",
        };
      }
      if (clean === "LOCAL-DEV") {
        return {
          ok: true,
          reusable: true,
          alreadyRedeemed: false,
          verifyToken: "local-dev-token",
          message: "本地调试验证通过（仅 localhost 有效，线上统一走 Cloudflare Worker 核销真实认证码）",
        };
      }
      return { ok: false, message: "本地离线演示模式仅接受测试码 LOCAL-DEV；正式认证码需连接 Worker 后端校验" };
    },

    async getTree(code, ownerToken) {
      const cleanCode = String(code || "").trim().toUpperCase();
      if (backendMode === "remote") {
        const headers = {};
        if (ownerToken) headers["X-Owner-Token"] = ownerToken;
        const res = await fetch(`${TREE_API_BASE}/api/trees/${encodeURIComponent(cleanCode)}`, {
          headers,
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return { ok: false, message: data.message || "未找到该树号对应的圣诞树" };
        return data;
      }
      const db = loadLocalDb();
      const tree = db[cleanCode];
      if (!tree) return { ok: false, message: `本地未找到树号 ${cleanCode}，你可以直接种一棵新树或查看示例树 ESMO26` };
      const unlocked = simulateUnlocked || Date.now() >= new Date(tree.unlockAt).getTime();
      const isOwner = Boolean(ownerToken && ownerToken === tree.ownerPasscode);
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
          allowAnonymous: tree.allowAnonymous,
          accepting: tree.accepting,
          ornaments: tree.ornaments.map((o) => {
            const canRead = unlocked && (!o.privateToOwner || isOwner);
            return {
              id: o.id,
              slot: o.slot,
              ornamentType: o.ornamentType,
              senderName: o.anonymous ? "神秘圣诞老人" : o.senderName,
              anonymous: o.anonymous,
              privateToOwner: o.privateToOwner,
              createdAt: o.createdAt,
              sealed: !unlocked,
              lockedPrivate: unlocked && o.privateToOwner && !isOwner,
              message: canRead ? o.message : null,
              ownerReply: unlocked ? o.ownerReply || "" : "",
            };
          }),
        },
      };
    },

    async createTree(payload) {
      if (backendMode === "remote") {
        const res = await fetch(`${TREE_API_BASE}/api/trees`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return { ok: false, status: res.status, ...data };
        return data;
      }
      const isLocalHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (!isLocalHost || !payload.verifyToken) {
        return { ok: false, message: "请先完成认证码验证后再创建圣诞树" };
      }
      const db = loadLocalDb();
      let code = randomCode(6);
      while (db[code]) code = randomCode(6);
      const passcode = `TREE-${randomCode(4)}-${randomCode(4)}`;
      const tree = {
        code,
        ownerName: payload.ownerName,
        ownerAvatar: payload.ownerAvatar || payload.ownerName.slice(0, 1).toUpperCase(),
        ownerAvatarDataUrl: payload.ownerAvatarDataUrl || "",
        title: payload.title || "来给我的圣诞树挂个祝福吧",
        theme: payload.theme || "twilight-lake",
        unlockAt: payload.unlockAt,
        allowAnonymous: payload.allowAnonymous !== false,
        accepting: true,
        ownerPasscode: passcode,
        createdAt: new Date().toISOString(),
        ornaments: [],
      };
      db[code] = tree;
      saveLocalDb(db);
      return { ok: true, code, ownerToken: passcode, reusable: true, treeUrl: getShareUrl(code), tree };
    },

    async addOrnament(code, payload) {
      if (backendMode === "remote") {
        const res = await fetch(`${TREE_API_BASE}/api/trees/${encodeURIComponent(code)}/ornaments`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok || !data.ok) return { ok: false, message: data.message || "挂上祝福失败" };
        return data;
      }
      const db = loadLocalDb();
      const tree = db[code];
      if (!tree) return { ok: false, message: "圣诞树不存在" };
      if (!tree.accepting) return { ok: false, message: "树主已暂停接收新祝福" };
      const usedSlots = new Set(tree.ornaments.map((o) => o.slot));
      let targetSlot = typeof payload.slot === "number" && !usedSlots.has(payload.slot) ? payload.slot : 0;
      while (usedSlots.has(targetSlot)) targetSlot++;
      const item = {
        id: `orn-${Date.now()}-${randomCode(4)}`,
        slot: targetSlot,
        ornamentType: payload.ornamentType,
        senderName: payload.anonymous ? "神秘圣诞老人" : payload.senderName,
        anonymous: Boolean(payload.anonymous),
        privateToOwner: Boolean(payload.privateToOwner),
        message: payload.message,
        createdAt: new Date().toISOString(),
        ownerReply: "",
      };
      tree.ornaments.push(item);
      saveLocalDb(db);
      return { ok: true, ornament: item };
    },

    async replyOrnament(code, ornamentId, reply, ownerToken) {
      if (backendMode === "remote") {
        const res = await fetch(
          `${TREE_API_BASE}/api/trees/${encodeURIComponent(code)}/ornaments/${encodeURIComponent(ornamentId)}/reply`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-Owner-Token": ownerToken },
            body: JSON.stringify({ reply }),
          }
        );
        return res.json();
      }
      const db = loadLocalDb();
      const tree = db[code];
      if (!tree || tree.ownerPasscode !== ownerToken) return { ok: false, message: "树主口令无效" };
      const target = tree.ornaments.find((o) => o.id === ornamentId);
      if (!target) return { ok: false, message: "挂件不存在" };
      target.ownerReply = reply;
      saveLocalDb(db);
      return { ok: true };
    },

    async deleteOrnament(code, ornamentId, ownerToken) {
      if (backendMode === "remote") {
        const res = await fetch(
          `${TREE_API_BASE}/api/trees/${encodeURIComponent(code)}/ornaments/${encodeURIComponent(ornamentId)}`,
          {
            method: "DELETE",
            headers: { "X-Owner-Token": ownerToken },
          }
        );
        return res.json();
      }
      const db = loadLocalDb();
      const tree = db[code];
      if (!tree || tree.ownerPasscode !== ownerToken) return { ok: false, message: "树主口令无效" };
      tree.ornaments = tree.ornaments.filter((o) => o.id !== ornamentId);
      saveLocalDb(db);
      return { ok: true };
    },

    async updateTree(code, patch, ownerToken) {
      if (backendMode === "remote") {
        const res = await fetch(`${TREE_API_BASE}/api/trees/${encodeURIComponent(code)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", "X-Owner-Token": ownerToken },
          body: JSON.stringify(patch),
        });
        return res.json();
      }
      const db = loadLocalDb();
      const tree = db[code];
      if (!tree || tree.ownerPasscode !== ownerToken) return { ok: false, message: "树主口令无效" };
      if (typeof patch.title === "string" && patch.title.trim()) tree.title = patch.title.trim();
      if (typeof patch.unlockAt === "string" && patch.unlockAt) tree.unlockAt = patch.unlockAt;
      if (typeof patch.accepting === "boolean") tree.accepting = patch.accepting;
      if (typeof patch.allowAnonymous === "boolean") tree.allowAnonymous = patch.allowAnonymous;
      if (Object.prototype.hasOwnProperty.call(patch, "ownerAvatarDataUrl")) {
        tree.ownerAvatarDataUrl = patch.ownerAvatarDataUrl || "";
      }
      saveLocalDb(db);
      return { ok: true };
    },
  };
  window.ESMORANG_TREE_ADAPTER = TREE_API_ADAPTER;

  // DOM Elements
  const elModePill = document.getElementById("tree-mode-pill");
  const elStageCard = document.getElementById("tree-stage-card");
  const elSnowLayer = document.getElementById("snow-layer");
  const elOwnerAvatar = document.getElementById("stage-owner-avatar");
  const elOwnerName = document.getElementById("stage-owner-name");
  const elStageTitle = document.getElementById("stage-title");
  const elUnlockBadge = document.getElementById("stage-unlock-badge");
  const elLockIcon = document.getElementById("stage-lock-icon");
  const elUnlockText = document.getElementById("stage-unlock-text");
  const elCountdown = document.getElementById("stage-countdown");
  const elSlots = document.getElementById("ornament-slots");
  const elPager = document.getElementById("tree-pager");
  const elPagerLabel = document.getElementById("pager-label");
  const btnPrevPage = document.getElementById("btn-prev-page");
  const btnNextPage = document.getElementById("btn-next-page");
  const elShareHeading = document.getElementById("share-card-heading");
  const elShareSub = document.getElementById("share-card-sub");
  const elMetaCode = document.getElementById("meta-tree-code");
  const elMetaCount = document.getElementById("meta-ornament-count");
  const elMetaLock = document.getElementById("meta-lock-state");
  const elFeed = document.getElementById("ornament-feed");
  const elMyTrees = document.getElementById("my-trees-list");
  const elDemoToggleBar = document.getElementById("demo-toggle-bar");
  const btnToggleSimUnlock = document.getElementById("btn-toggle-sim-unlock");

  // Modals & Controls
  const elOrnamentPicker = document.getElementById("ornament-picker-grid");
  const elHangForm = document.getElementById("hang-form");
  const elHangMessage = document.getElementById("hang-message");
  const elHangCharCount = document.getElementById("hang-char-count");
  const elHangSender = document.getElementById("hang-sender");
  const elHangAnon = document.getElementById("hang-anonymous");
  const elHangPrivate = document.getElementById("hang-private");

  const elViewBody = document.getElementById("view-letter-body");
  const elViewOwnerActions = document.getElementById("view-owner-actions");
  const elOwnerReplyForm = document.getElementById("owner-reply-form");
  const elOwnerReplyInput = document.getElementById("owner-reply-input");
  const btnDeleteOrnament = document.getElementById("btn-delete-ornament");

  const elTreeInviteForm = document.getElementById("tree-invite-form");
  const elTreeInviteInput = document.getElementById("tree-invite-input");
  const btnVerifyTreeInvite = document.getElementById("btn-verify-tree-invite");
  const elTreeInviteStatus = document.getElementById("tree-invite-status");
  const elTreeRecoveredBox = document.getElementById("tree-recovered-box");
  const elTreeRecoveredMsg = document.getElementById("tree-recovered-msg");
  const elTreeRecoveredCode = document.getElementById("tree-recovered-code");
  const btnCopyRecoveredTree = document.getElementById("btn-copy-recovered-tree");
  const btnEnterRecoveredTree = document.getElementById("btn-enter-recovered-tree");

  const elCreateForm = document.getElementById("create-tree-form");
  const btnSubmitCreate = document.getElementById("btn-submit-create");
  const elCreateAvatarFile = document.getElementById("create-avatar-file");
  const elCreateAvatarPreview = document.getElementById("create-avatar-preview");
  const elCreateAvatarHint = document.getElementById("create-avatar-hint");
  const btnClearCreateAvatar = document.getElementById("btn-clear-create-avatar");
  const elCreateUnlockPreset = document.getElementById("create-unlock-preset");
  const elCreateCustomWrap = document.getElementById("create-custom-time-wrap");
  const elCreateCustomInput = document.getElementById("create-unlock-custom");
  const elCreateResultBox = document.getElementById("create-result-box");
  const elCreatedCode = document.getElementById("created-code");
  const elCreatedPasscode = document.getElementById("created-passcode");
  const elCreatedUrlInput = document.getElementById("created-url-input");
  const btnOpenCreatedStandalone = document.getElementById("btn-open-created-standalone");

  const elPosterCanvas = document.getElementById("poster-canvas");
  const elManageAuthPanel = document.getElementById("manage-auth-panel");
  const elManageControlsPanel = document.getElementById("manage-controls-panel");
  const elManageAuthForm = document.getElementById("manage-auth-form");
  const elManagePasscodeInput = document.getElementById("manage-passcode-input");
  const elManageSettingsForm = document.getElementById("manage-settings-form");
  const elManageAvatarFile = document.getElementById("manage-avatar-file");
  const elManageAvatarPreview = document.getElementById("manage-avatar-preview");
  const btnClearManageAvatar = document.getElementById("btn-clear-manage-avatar");

  // State
  let currentCode = (STANDALONE_CFG && STANDALONE_CFG.code) || "ESMO26";
  let currentTree = null;
  let currentUnlocked = false;
  let currentIsOwner = false;
  let currentPage = 0;
  let selectedOrnamentType = ORNAMENTS[0].id;
  let pendingSlotIndex = null;
  let viewingOrnamentId = null;
  let lastCreatedInfo = null;
  let verifiedInviteCode = "";
  let verifiedInviteToken = "";
  let verifiedInviteReusable = false;
  let recoveredTreeInfo = null;
  let createAvatarDataUrl = "";
  let manageAvatarDataUrl = null; // null = untouched, "" = cleared, "data:..." = new avatar
  let countdownTimer = null;

  const MAX_AVATAR_FILE_BYTES = 10 * 1024 * 1024;

  function compressAvatarFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
        reject(new Error("仅支持 JPG、PNG 或 WebP 图片"));
        return;
      }
      if (file.size > MAX_AVATAR_FILE_BYTES) {
        reject(new Error("头像图片需在 10MB 以内"));
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("图片读取失败，请重试"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("无法解析该图片，请换一张 JPG/PNG"));
        img.onload = () => {
          const size = 160;
          const side = Math.min(img.width, img.height);
          const sx = Math.floor((img.width - side) / 2);
          const sy = Math.floor((img.height - side) / 2);
          const canvas = document.createElement("canvas");
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext("2d");
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, size, size);
          ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function renderAvatarInto(el, dataUrl, fallbackText) {
    if (!el) return;
    if (dataUrl && /^data:image\/(jpeg|png|webp);base64,/.test(dataUrl)) {
      el.innerHTML = `<img class="owner-avatar-img" src="${escapeHtml(dataUrl)}" alt="头像" />`;
    } else {
      const ch = Array.from(String(fallbackText || "🎄").trim())[0] || "🎄";
      el.textContent = ch;
    }
  }

  function loadImageAsync(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = false;
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.hidden = true;
  }

  function getShareUrl(code) {
    if (STANDALONE_CFG || backendMode === "remote") {
      return `${DELIVERY_SITE_BASE}/${encodeURIComponent(code)}`;
    }
    const origin = window.location.origin && window.location.origin !== "null"
      ? window.location.origin
      : "https://esmorang.dev";
    return `${origin}/workshop/christmas-tree/?tree=${encodeURIComponent(code)}`;
  }

  function updateUrlParam(code) {
    if (STANDALONE_CFG) return;
    try {
      const u = new URL(window.location.href);
      u.searchParams.set("tree", code);
      window.history.replaceState({}, "", u.toString());
    } catch {}
  }

  function initSnowflakes() {
    if (!elSnowLayer) return;
    elSnowLayer.innerHTML = "";
    for (let i = 0; i < 24; i++) {
      const dot = document.createElement("span");
      dot.className = "snowflake-dot";
      const size = 2 + (i % 4) * 1.3;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${(i * 41) % 100}%`;
      dot.style.animationDuration = `${6 + (i % 6) * 1.8}s`;
      dot.style.animationDelay = `${-((i * 1.1) % 8)}s`;
      dot.style.opacity = String(0.4 + (i % 5) * 0.12);
      elSnowLayer.appendChild(dot);
    }
  }

  function renderOrnamentPicker() {
    if (!elOrnamentPicker) return;
    elOrnamentPicker.innerHTML = ORNAMENTS.map(
      (o) => `
      <button type="button" class="ornament-choice ${o.id === selectedOrnamentType ? "is-selected" : ""}" role="radio" aria-checked="${o.id === selectedOrnamentType}" data-ornament-id="${o.id}">
        ${o.svg}
        <span>${escapeHtml(o.name)}</span>
      </button>`
    ).join("");
  }

  function formatTitleMarkup(title) {
    const t = String(title || "来给我的圣诞树挂个祝福吧").trim();
    const idx = t.indexOf("挂个祝福");
    if (idx > 0) {
      return `${escapeHtml(t.slice(0, idx))}<br /><span class="stage-title-accent">${escapeHtml(t.slice(idx))}</span>`;
    }
    if (t.length > 9) {
      const mid = Math.ceil(t.length / 2);
      return `${escapeHtml(t.slice(0, mid))}<br /><span class="stage-title-accent">${escapeHtml(t.slice(mid))}</span>`;
    }
    return `<span class="stage-title-accent">${escapeHtml(t)}</span>`;
  }

  function updateCountdownDisplay() {
    if (!currentTree || !elCountdown || !elUnlockBadge) return;
    const unlockMs = new Date(currentTree.unlockAt).getTime();
    const diff = unlockMs - Date.now();
    const unlockedNow = simulateUnlocked || diff <= 0;

    if (unlockedNow !== currentUnlocked && backendMode === "local") {
      // Automatically reload local tree once countdown reaches 0
      loadTree(currentCode);
      return;
    }

    if (unlockedNow) {
      elUnlockBadge.classList.add("is-unlocked");
      if (elLockIcon) elLockIcon.textContent = "🔓";
      if (elUnlockText) elUnlockText.textContent = "已到拆开时间 · 点击树上挂件拆信";
      elCountdown.textContent = `共收到 ${currentTree.ornaments.length} 份温暖祝福`;
      if (elMetaLock) elMetaLock.textContent = "已解锁可拆开";
    } else {
      elUnlockBadge.classList.remove("is-unlocked");
      if (elLockIcon) elLockIcon.textContent = "🔒";
      if (elUnlockText) elUnlockText.textContent = formatUnlockLabel(currentTree.unlockAt);
      const sec = Math.max(0, Math.floor(diff / 1000));
      const d = Math.floor(sec / 86400);
      const h = Math.floor((sec % 86400) / 3600);
      const m = Math.floor((sec % 3600) / 60);
      const s = sec % 60;
      elCountdown.textContent = `距拆开还有 ${d} 天 ${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
      if (elMetaLock) elMetaLock.textContent = "保密封存中";
    }
  }

  function renderTreeStage() {
    if (!currentTree) return;
    if (elStageCard) elStageCard.dataset.theme = currentTree.theme || "twilight-lake";
    if (document.body.classList.contains("standalone-tree-body")) {
      document.body.dataset.theme = currentTree.theme || "twilight-lake";
    }
    renderAvatarInto(elOwnerAvatar, currentTree.ownerAvatarDataUrl, currentTree.ownerAvatar || currentTree.ownerName);
    if (elOwnerName) elOwnerName.textContent = currentTree.ownerName;
    if (elStageTitle) elStageTitle.innerHTML = formatTitleMarkup(currentTree.title);
    if (elShareHeading) elShareHeading.textContent = `给 ${currentTree.ownerName} 挂个祝福`;
    if (elShareSub) {
      elShareSub.textContent = currentTree.accepting
        ? "留言先保密，到点才能拆开"
        : "树主已暂停接收新祝福";
    }
    if (elMetaCode) elMetaCode.textContent = currentTree.code;
    if (elMetaCount) elMetaCount.textContent = String(currentTree.ornaments.length);

    // Pagination when > 12 ornaments
    const maxSlot = currentTree.ornaments.reduce((mx, o) => Math.max(mx, o.slot), -1);
    const totalPages = Math.max(1, Math.floor(Math.max(maxSlot, 0) / SLOTS_PER_PAGE) + 1);
    const showNextBlankPage = currentTree.ornaments.length >= totalPages * SLOTS_PER_PAGE;
    const pageCount = showNextBlankPage ? totalPages + 1 : totalPages;
    if (currentPage >= pageCount) currentPage = pageCount - 1;

    if (elPager) {
      elPager.hidden = pageCount <= 1;
      if (elPagerLabel) elPagerLabel.textContent = `第 ${currentPage + 1} 棵 / 共 ${pageCount} 棵`;
      if (btnPrevPage) btnPrevPage.disabled = currentPage <= 0;
      if (btnNextPage) btnNextPage.disabled = currentPage >= pageCount - 1;
    }

    // Map ornaments on current page
    const pageStart = currentPage * SLOTS_PER_PAGE;
    const slotMap = new Map();
    currentTree.ornaments.forEach((o) => {
      if (o.slot >= pageStart && o.slot < pageStart + SLOTS_PER_PAGE) {
        slotMap.set(o.slot - pageStart, o);
      }
    });

    if (elSlots) {
      elSlots.innerHTML = SLOT_COORDS.map((pos, idx) => {
        const globalSlot = pageStart + idx;
        const orn = slotMap.get(idx);
        if (orn) {
          const meta = getOrnamentById(orn.ornamentType);
          const lockDot = orn.sealed
            ? `<span class="slot-lock-dot" title="未到时间，保密封存中">🔒</span>`
            : `<span class="slot-lock-dot is-open" title="已解锁，点击拆开">✓</span>`;
          return `
            <button type="button" class="ornament-slot is-filled" style="left:${pos.x}%;top:${pos.y}%;" data-ornament-id="${escapeHtml(orn.id)}" aria-label="查看来自 ${escapeHtml(orn.senderName)} 的祝福挂件">
              <span class="slot-ornament-badge">${meta.svg}${lockDot}</span>
              <span class="slot-sender-tag">${escapeHtml(orn.senderName)}</span>
            </button>`;
        }
        return `
          <button type="button" class="ornament-slot is-empty" style="left:${pos.x}%;top:${pos.y}%;" data-empty-slot="${globalSlot}" aria-label="在此挂位给 ${escapeHtml(currentTree.ownerName)} 挂上祝福">
            <span class="slot-empty-ring">+</span>
          </button>`;
      }).join("");
    }

    renderFeed();
    renderMyTrees();
    updateCountdownDisplay();
  }

  function renderFeed() {
    if (!elFeed || !currentTree) return;
    if (currentTree.ornaments.length === 0) {
      elFeed.innerHTML = `<p class="panel-desc" style="margin:0;">树上还没有祝福挂件，快点击左侧圣诞树上的「+」挂上第一份祝福吧！</p>`;
      return;
    }
    elFeed.innerHTML = currentTree.ornaments
      .slice()
      .reverse()
      .map((o) => {
        const meta = getOrnamentById(o.ornamentType);
        const preview = o.sealed
          ? "留言已保密封存，到点一起拆开"
          : o.lockedPrivate
            ? "这是一条仅树主可见的悄悄话"
            : (o.message || "").slice(0, 32);
        const statusCls = o.sealed ? "is-sealed" : "is-open";
        const statusText = o.sealed ? "🔒 保密中" : "✨ 点击拆看";
        return `
          <button type="button" class="feed-item" data-view-id="${escapeHtml(o.id)}">
            <span class="feed-item-left">
              <span class="feed-icon">${meta.svg}</span>
              <span class="feed-meta">
                <strong>${escapeHtml(o.senderName)}${o.privateToOwner ? " · 悄悄话" : ""}</strong>
                <small>${escapeHtml(preview)}</small>
              </span>
            </span>
            <span class="feed-status ${statusCls}">${statusText}</span>
          </button>`;
      })
      .join("");
  }

  function renderMyTrees() {
    if (!elMyTrees) return;
    const recent = getRecentTrees();
    if (!recent.some((t) => t.code === "ESMO26")) {
      recent.push({ code: "ESMO26", ownerName: "ESMORANG（示例树）" });
    }
    elMyTrees.innerHTML = recent
      .map(
        (t) =>
          `<button type="button" class="tree-chip-btn ${t.code === currentCode ? "is-active" : ""}" data-switch-code="${escapeHtml(t.code)}">${escapeHtml(t.ownerName)} · ${escapeHtml(t.code)}</button>`
      )
      .join("");
  }

  function openHangModal(slotIndex) {
    if (!currentTree) return;
    if (!currentTree.accepting) {
      ui.showToast("树主已暂停接收新祝福");
      return;
    }
    pendingSlotIndex = typeof slotIndex === "number" ? slotIndex : null;
    if (elHangAnon) {
      elHangAnon.disabled = !currentTree.allowAnonymous;
      if (!currentTree.allowAnonymous) elHangAnon.checked = false;
    }
    renderOrnamentPicker();
    openModal("modal-hang");
  }

  function openViewModal(ornamentId) {
    if (!currentTree || !elViewBody) return;
    const orn = currentTree.ornaments.find((o) => o.id === ornamentId);
    if (!orn) return;
    viewingOrnamentId = ornamentId;
    const meta = getOrnamentById(orn.ornamentType);
    const createdStr = new Date(orn.createdAt).toLocaleString("zh-CN", {
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });

    if (orn.sealed) {
      elViewBody.innerHTML = `
        <div class="letter-box letter-sealed-state">
          <div class="sealed-big-icon">${meta.svg}</div>
          <h4 style="margin:0 0 6px;">来自「${escapeHtml(orn.senderName)}」的神秘祝福</h4>
          <p style="margin:0 0 8px;color:var(--muted);font-size:0.9rem;">
            🔒 留言先保密，到 <strong>${escapeHtml(formatUnlockLabel(currentTree.unlockAt))}</strong> 才能拆开查看！
          </p>
          <p style="margin:0;font-size:0.8rem;color:var(--muted);">挂上时间：${escapeHtml(createdStr)}</p>
        </div>`;
      if (elViewOwnerActions) elViewOwnerActions.hidden = !currentIsOwner;
      if (elOwnerReplyInput) elOwnerReplyInput.disabled = true;
    } else if (orn.lockedPrivate) {
      elViewBody.innerHTML = `
        <div class="letter-box letter-sealed-state">
          <div class="sealed-big-icon">${meta.svg}</div>
          <h4 style="margin:0 0 6px;">来自「${escapeHtml(orn.senderName)}」的悄悄话</h4>
          <p style="margin:0;color:var(--muted);font-size:0.9rem;">
            这条祝福勾选了「仅树主可见」，请树主点击右侧「树主管理」验证口令后拆开阅读。
          </p>
        </div>`;
      if (elViewOwnerActions) elViewOwnerActions.hidden = true;
    } else {
      const replyBlock = orn.ownerReply
        ? `<div class="owner-reply-box"><strong>${escapeHtml(currentTree.ownerName)} 回复：</strong>${escapeHtml(orn.ownerReply)}</div>`
        : "";
      elViewBody.innerHTML = `
        <div class="letter-box">
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;">
            <span style="width:38px;height:38px;display:inline-flex;">${meta.svg}</span>
            <div>
              <strong>来自：${escapeHtml(orn.senderName)}</strong>
              <div style="font-size:0.78rem;color:var(--muted);">${escapeHtml(meta.name)} · 挂于 ${escapeHtml(createdStr)}</div>
            </div>
          </div>
          <p class="letter-message">${escapeHtml(orn.message || "")}</p>
          ${replyBlock}
        </div>`;
      if (elViewOwnerActions) elViewOwnerActions.hidden = !currentIsOwner;
      if (elOwnerReplyInput) {
        elOwnerReplyInput.disabled = false;
        elOwnerReplyInput.value = orn.ownerReply || "";
      }
    }
    openModal("modal-view");
  }

  // High-resolution 1080x1920 Share Poster Generator (mirrors screenshot composition)
  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function renderSharePoster() {
    if (!elPosterCanvas || !currentTree) return;
    const avatarImg = currentTree.ownerAvatarDataUrl
      ? await loadImageAsync(currentTree.ownerAvatarDataUrl)
      : null;
    const ctx = elPosterCanvas.getContext("2d");
    const W = 1080;
    const H = 1920;
    ctx.clearRect(0, 0, W, H);

    // 1. Sky + Lake Sunset Gradient by Theme
    const themeStops = {
      "twilight-lake": [
        [0, "#131B45"], [0.25, "#2A2463"], [0.46, "#6D3D7B"],
        [0.6, "#CF7082"], [0.69, "#E8A28E"], [0.8, "#6E6BA3"], [1, "#2A3264"],
      ],
      "pine-hearth": [
        [0, "#0D1E20"], [0.35, "#153437"], [0.65, "#24514A"], [1, "#182A27"],
      ],
      "starry-night": [
        [0, "#090E26"], [0.38, "#122050"], [0.7, "#1F3573"], [1, "#0F1736"],
      ],
      "crimson-eve": [
        [0, "#2B0D17"], [0.35, "#541827"], [0.66, "#802633"], [1, "#290C15"],
      ],
    };
    const stops = themeStops[currentTree.theme] || themeStops["twilight-lake"];
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(([pos, col]) => sky.addColorStop(pos, col));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // 2. Stars & Sparkles
    ctx.fillStyle = "rgba(255, 249, 224, 0.85)";
    const starPts = [
      [140, 180, 4], [260, 120, 3], [880, 210, 5], [950, 340, 3],
      [110, 460, 3.5], [760, 140, 3], [910, 490, 4], [190, 320, 2.5],
    ];
    starPts.forEach(([sx, sy, sr]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    });
    // 4-point big sparkle
    ctx.save();
    ctx.translate(925, 315);
    ctx.fillStyle = "rgba(255, 250, 225, 0.9)";
    ctx.beginPath();
    ctx.moveTo(0, -34); ctx.lineTo(8, -8); ctx.lineTo(34, 0); ctx.lineTo(8, 8);
    ctx.lineTo(0, 34); ctx.lineTo(-8, 8); ctx.lineTo(-34, 0); ctx.lineTo(-8, -8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // 3. Distant Mountains & Lake Horizon
    ctx.fillStyle = "rgba(67, 53, 112, 0.72)";
    ctx.beginPath();
    ctx.moveTo(0, 1020);
    ctx.lineTo(130, 845); ctx.lineTo(260, 960); ctx.lineTo(395, 815);
    ctx.lineTo(540, 955); ctx.lineTo(690, 810); ctx.lineTo(840, 945);
    ctx.lineTo(980, 835); ctx.lineTo(1080, 980); ctx.lineTo(1080, 1120);
    ctx.lineTo(0, 1120); ctx.closePath();
    ctx.fill();

    // Horizon trees + warm cabins
    ctx.fillStyle = "#26234D";
    ctx.fillRect(0, 1075, W, 50);
    const cabins = [90, 185, 920];
    cabins.forEach((cx) => {
      ctx.fillStyle = "#272145";
      ctx.beginPath();
      ctx.moveTo(cx - 38, 1082); ctx.lineTo(cx, 1044); ctx.lineTo(cx + 38, 1082);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - 30, 1082, 60, 34);
      ctx.fillStyle = "#FFE196";
      ctx.fillRect(cx - 10, 1092, 20, 16);
      // Lake reflection
      ctx.fillStyle = "rgba(255, 215, 132, 0.35)";
      ctx.beginPath();
      ctx.ellipse(cx, 1165, 18, 42, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Foreground snowy slope
    ctx.fillStyle = "#E4ECFA";
    ctx.beginPath();
    ctx.moveTo(0, 1520);
    ctx.quadraticCurveTo(320, 1445, 560, 1485);
    ctx.quadraticCurveTo(840, 1525, 1080, 1465);
    ctx.lineTo(1080, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fill();

    // 4. Top Owner Pill + Title + Lock Pill
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ownerName = currentTree.ownerName;
    ctx.font = "600 38px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    const pillW = Math.max(220, ctx.measureText(ownerName).width + 130);
    drawRoundRect(ctx, (W - pillW) / 2, 118, pillW, 74, 37);
    ctx.fillStyle = "rgba(18, 25, 62, 0.62)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.25)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Avatar circle (supports uploaded photo with circular clip or single-char fallback)
    const avX = (W - pillW) / 2 + 40;
    const avY = 155;
    const avR = 26;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.closePath();
    if (avatarImg) {
      ctx.clip();
      ctx.drawImage(avatarImg, avX - avR, avY - avR, avR * 2, avR * 2);
    } else {
      ctx.fillStyle = "#F7E09E";
      ctx.fill();
      ctx.fillStyle = "#2A2216";
      ctx.font = "700 30px 'Plus Jakarta Sans', sans-serif";
      const avChar = Array.from(String(currentTree.ownerAvatar || ownerName))[0] || "🎄";
      ctx.fillText(avChar, avX, avY + 2);
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 36px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText(ownerName, W / 2 + 18, 156);

    // Big two-line title
    const titleStr = currentTree.title || "来给我的圣诞树挂个祝福吧";
    const splitIdx = titleStr.indexOf("挂个祝福") > 0 ? titleStr.indexOf("挂个祝福") : Math.ceil(titleStr.length / 2);
    const line1 = titleStr.slice(0, splitIdx);
    const line2 = titleStr.slice(splitIdx);
    ctx.fillStyle = "#FFFDF7";
    ctx.font = "700 66px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(line1, W / 2, 275);
    ctx.fillStyle = "#FCE29F";
    ctx.font = "700 94px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(line2, W / 2, 375);

    // Lock time pill
    const lockText = `🔒  ${formatUnlockLabel(currentTree.unlockAt)}`;
    ctx.font = "500 34px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    const lockW = ctx.measureText(lockText).width + 92;
    drawRoundRect(ctx, (W - lockW) / 2, 444, lockW, 64, 32);
    ctx.fillStyle = "rgba(22, 28, 66, 0.58)";
    ctx.fill();
    ctx.fillStyle = "#F5F2FF";
    ctx.fillText(lockText, W / 2, 476);

    // 5. Spruce Christmas Tree
    const cx = W / 2;
    // Trunk
    ctx.fillStyle = "#6F4C38";
    ctx.fillRect(cx - 42, 1380, 84, 110);

    // 5 Tiers
    const tiers = [
      [625, 795, 135],
      [735, 955, 205],
      [885, 1125, 280],
      [1040, 1290, 350],
      [1190, 1420, 415],
    ];
    const treeGrad = ctx.createLinearGradient(0, 625, 0, 1420);
    treeGrad.addColorStop(0, "#4B94B8");
    treeGrad.addColorStop(0.55, "#2D6B8B");
    treeGrad.addColorStop(1, "#1D4C66");
    tiers.forEach(([topY, botY, halfW]) => {
      ctx.fillStyle = treeGrad;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW, botY);
      ctx.quadraticCurveTo(cx, botY + 46, cx - halfW, botY);
      ctx.closePath();
      ctx.fill();
      // Snow edge highlight
      ctx.strokeStyle = "rgba(235, 246, 255, 0.72)";
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.85, botY - 22);
      ctx.quadraticCurveTo(cx, botY + 26, cx + halfW * 0.85, botY - 22);
      ctx.stroke();
    });

    // Snowflake topper
    const glow = ctx.createRadialGradient(cx, 585, 8, cx, 585, 105);
    glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
    glow.addColorStop(1, "rgba(200, 232, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, 585, 105, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.sin(ang) * 52, 585 - Math.cos(ang) * 52);
      ctx.lineTo(cx + Math.sin(ang) * 52, 585 + Math.cos(ang) * 52);
      ctx.stroke();
    }

    // Fairy lights + Hung ornaments on page 1
    const treeTop = 620;
    const treeH = 820;
    const treeW = 900;
    const treeLeft = (W - treeW) / 2;
    const pageOrns = new Map();
    currentTree.ornaments.forEach((o) => {
      if (o.slot >= 0 && o.slot < SLOTS_PER_PAGE) pageOrns.set(o.slot, o);
    });

    SLOT_COORDS.forEach((pt, idx) => {
      const ox = treeLeft + (pt.x / 100) * treeW;
      const oy = treeTop + (pt.y / 100) * treeH;
      const orn = pageOrns.get(idx);
      if (orn) {
        const meta = getOrnamentById(orn.ornamentType);
        ctx.beginPath();
        ctx.arc(ox, oy, 36, 0, Math.PI * 2);
        ctx.fillStyle = meta.color;
        ctx.fill();
        ctx.strokeStyle = "#FFF9E5";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "600 22px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
        ctx.fillText(orn.senderName.slice(0, 4), ox, oy + 54);
      } else if (idx === 0 || idx === 3 || idx === 5) {
        // Dashed '+' invitation ring like screenshot
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ox, oy, 30, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "700 38px sans-serif";
        ctx.fillText("+", ox, oy + 2);
      }
    });

    // Gift boxes at base
    ctx.fillStyle = "#D14334";
    ctx.fillRect(310, 1410, 96, 82);
    ctx.fillStyle = "#F9D976";
    ctx.fillRect(350, 1410, 16, 82);
    ctx.fillStyle = "#2E74B5";
    ctx.fillRect(422, 1430, 82, 64);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(456, 1430, 14, 64);

    // 6. Bottom Cream Rounded Share Card (mirrors screenshot!)
    const cardX = 56;
    const cardY = 1560;
    const cardW = W - 112;
    const cardH = 290;
    drawRoundRect(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fillStyle = "#FBF6E8";
    ctx.fill();

    // Real Offline QR Code on the left
    const shareUrl = getShareUrl(currentTree.code);
    if (window.ESMORANG_QR && typeof window.ESMORANG_QR.drawToCanvas === "function") {
      window.ESMORANG_QR.drawToCanvas(ctx, shareUrl, cardX + 42, cardY + 35, 220, {
        bg: "#FFFFFF",
        fg: "#1D243B",
        quiet: 2,
      });
    }

    // Text on the right of QR
    ctx.textAlign = "left";
    ctx.fillStyle = "#2B2418";
    ctx.font = "700 48px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText(`给 ${ownerName} 挂个祝福`, cardX + 296, cardY + 104);
    ctx.fillStyle = "#7D6E52";
    ctx.font = "500 34px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText("留言先保密，到点才能拆开", cardX + 296, cardY + 170);
    ctx.fillStyle = "#9A7230";
    ctx.font = "600 28px 'JetBrains Mono', monospace";
    const hostLabel = backendMode === "remote" || STANDALONE_CFG ? "tree.esmorang.dev" : "esmorang.dev";
    ctx.fillText(`树号：${currentTree.code}  ·  ${hostLabel}`, cardX + 296, cardY + 230);

    // Cute envelope mascot perched on top-right of card
    ctx.save();
    ctx.translate(cardX + cardW - 140, cardY - 64);
    drawRoundRect(ctx, 0, 26, 102, 72, 18);
    ctx.fillStyle = "#FFFDF7";
    ctx.fill();
    ctx.strokeStyle = "#5A3E2B";
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(8, 36); ctx.lineTo(51, 66); ctx.lineTo(94, 36);
    ctx.stroke();
    // Santa hat
    ctx.beginPath();
    ctx.moveTo(18, 26); ctx.quadraticCurveTo(38, -14, 84, 22); ctx.closePath();
    ctx.fillStyle = "#D9453A";
    ctx.fill(); ctx.stroke();
    drawRoundRect(ctx, 14, 16, 74, 16, 8);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  async function loadTree(code) {
    const clean = String(code || "ESMO26").trim().toUpperCase();
    const passcodes = getSavedPasscodes();
    const ownerToken = passcodes[clean] || "";
    const res = await TREE_API_ADAPTER.getTree(clean, ownerToken);
    if (!res.ok) {
      ui.showToast(res.message || "加载圣诞树失败");
      return false;
    }
    currentCode = res.tree.code;
    currentTree = res.tree;
    currentUnlocked = Boolean(res.unlocked);
    currentIsOwner = Boolean(res.isOwner);
    currentPage = 0;
    recordRecentTree(currentTree);
    updateUrlParam(currentCode);
    renderTreeStage();
    syncManageModalState();
    return true;
  }

  function syncManageModalState() {
    if (!currentTree) return;
    if (elManageAuthPanel) elManageAuthPanel.hidden = currentIsOwner;
    if (elManageControlsPanel) elManageControlsPanel.hidden = !currentIsOwner;
    if (currentIsOwner) {
      const titleInput = document.getElementById("manage-title-input");
      const unlockInput = document.getElementById("manage-unlock-input");
      const accInput = document.getElementById("manage-accepting");
      const anonInput = document.getElementById("manage-allow-anon");
      if (titleInput) titleInput.value = currentTree.title;
      if (unlockInput) unlockInput.value = toDatetimeLocalValue(currentTree.unlockAt);
      if (accInput) accInput.checked = Boolean(currentTree.accepting);
      if (anonInput) anonInput.checked = Boolean(currentTree.allowAnonymous);
      manageAvatarDataUrl = null;
      if (elManageAvatarFile) elManageAvatarFile.value = "";
      renderAvatarInto(
        elManageAvatarPreview,
        currentTree.ownerAvatarDataUrl,
        currentTree.ownerAvatar || currentTree.ownerName
      );
      if (btnClearManageAvatar) btnClearManageAvatar.hidden = !currentTree.ownerAvatarDataUrl;
    }
  }

  // Event Bindings
  document.addEventListener("click", (e) => {
    const closeTarget = e.target.closest("[data-close-modal]");
    if (closeTarget) {
      closeModal(closeTarget.dataset.closeModal);
      return;
    }
    if (e.target.classList && e.target.classList.contains("modal-backdrop")) {
      e.target.hidden = true;
    }
  });

  if (elSlots) {
    elSlots.addEventListener("click", (e) => {
      const filled = e.target.closest("[data-ornament-id]");
      if (filled) {
        openViewModal(filled.dataset.ornamentId);
        return;
      }
      const empty = e.target.closest("[data-empty-slot]");
      if (empty) {
        openHangModal(Number(empty.dataset.emptySlot));
      }
    });
  }

  if (elFeed) {
    elFeed.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-view-id]");
      if (btn) openViewModal(btn.dataset.viewId);
    });
  }

  if (elMyTrees) {
    elMyTrees.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-switch-code]");
      if (btn) loadTree(btn.dataset.switchCode);
    });
  }

  if (elOrnamentPicker) {
    elOrnamentPicker.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-ornament-id]");
      if (!btn) return;
      selectedOrnamentType = btn.dataset.ornamentId;
      renderOrnamentPicker();
    });
  }

  if (elHangMessage && elHangCharCount) {
    elHangMessage.addEventListener("input", () => {
      elHangCharCount.textContent = String(elHangMessage.value.length);
    });
  }

  document.querySelectorAll(".idea-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!elHangMessage) return;
      elHangMessage.value = chip.dataset.idea || "";
      if (elHangCharCount) elHangCharCount.textContent = String(elHangMessage.value.length);
      elHangMessage.focus();
    });
  });

  if (elHangAnon && elHangSender) {
    elHangAnon.addEventListener("change", () => {
      elHangSender.disabled = elHangAnon.checked;
      if (elHangAnon.checked) elHangSender.placeholder = "已选择匿名（神秘圣诞老人）";
      else elHangSender.placeholder = "例如：小宇 / 你的老朋友";
    });
  }

  if (elHangForm) {
    elHangForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!currentTree) return;
      const msg = (elHangMessage ? elHangMessage.value : "").trim();
      if (!msg) {
        ui.showToast("请先写下你的祝福语");
        return;
      }
      const anonymous = Boolean(elHangAnon && elHangAnon.checked);
      const senderName = anonymous ? "神秘圣诞老人" : ((elHangSender ? elHangSender.value : "").trim() || "热心好友");
      const privateToOwner = Boolean(elHangPrivate && elHangPrivate.checked);

      const res = await TREE_API_ADAPTER.addOrnament(currentCode, {
        slot: pendingSlotIndex,
        ornamentType: selectedOrnamentType,
        senderName,
        anonymous,
        privateToOwner,
        message: msg,
      });
      if (!res.ok) {
        ui.showToast(res.message || "挂上祝福失败，请重试");
        return;
      }
      elHangForm.reset();
      if (elHangCharCount) elHangCharCount.textContent = "0";
      if (elHangSender) elHangSender.disabled = false;
      closeModal("modal-hang");
      await loadTree(currentCode);
      ui.showToast("祝福已封存并挂上圣诞树！");
    });
  }

  // Buttons
  ["btn-hang-blessing", "btn-hang-blessing-side"].forEach((id) => {
    const b = document.getElementById(id);
    if (b) b.addEventListener("click", () => openHangModal(null));
  });

  function updateCreateGateUI() {
    const unlocked = Boolean(verifiedInviteCode && verifiedInviteToken);
    if (btnSubmitCreate) {
      btnSubmitCreate.textContent = unlocked
        ? verifiedInviteReusable
          ? "立刻种下我的圣诞树（通用码可多次创建）"
          : "立刻种下并交付我的圣诞树"
        : "验证认证码后种树交付";
    }
    if (elTreeInviteStatus) {
      elTreeInviteStatus.classList.toggle("is-verified", unlocked);
    }
  }

  function showRecoveredTree(treeCode, treeUrl, msg) {
    recoveredTreeInfo = { code: treeCode, url: treeUrl || getShareUrl(treeCode) };
    if (elTreeRecoveredMsg) elTreeRecoveredMsg.textContent = msg || "该一次性认证码已兑换过，已为你找回上次创建的圣诞树：";
    if (elTreeRecoveredCode) elTreeRecoveredCode.textContent = treeCode;
    if (elTreeRecoveredBox) elTreeRecoveredBox.hidden = false;
  }

  const btnOpenCreate = document.getElementById("btn-open-create");
  if (btnOpenCreate) {
    btnOpenCreate.addEventListener("click", () => {
      if (elCreateResultBox) elCreateResultBox.hidden = true;
      updateCreateGateUI();
      openModal("modal-create");
    });
  }

  if (elTreeInviteForm) {
    elTreeInviteForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const raw = (elTreeInviteInput ? elTreeInviteInput.value : "").trim().toUpperCase();
      if (!raw) {
        ui.showToast("请先输入认证码");
        return;
      }
      if (btnVerifyTreeInvite) {
        btnVerifyTreeInvite.disabled = true;
        btnVerifyTreeInvite.textContent = "验证中…";
      }
      try {
        const res = await TREE_API_ADAPTER.verifyInviteCode(raw);
        if (!res.ok) {
          verifiedInviteCode = "";
          verifiedInviteToken = "";
          verifiedInviteReusable = false;
          if (elTreeRecoveredBox) elTreeRecoveredBox.hidden = true;
          if (elTreeInviteStatus) elTreeInviteStatus.textContent = res.message || "认证码无效或已失效";
          updateCreateGateUI();
          ui.showToast(res.message || "认证码无效或已失效");
          return;
        }
        if (res.alreadyRedeemed && res.treeCode) {
          verifiedInviteCode = "";
          verifiedInviteToken = "";
          verifiedInviteReusable = false;
          if (elTreeInviteStatus) {
            elTreeInviteStatus.textContent = res.message || "该一次性认证码已兑换，下方为你上次创建的圣诞树链接。";
          }
          showRecoveredTree(res.treeCode, res.treeUrl, "该一次性认证码已兑换过，已为你找回上次创建的专属圣诞树：");
          updateCreateGateUI();
          ui.showToast("已为你找回上次创建的圣诞树链接");
          return;
        }
        verifiedInviteCode = raw;
        verifiedInviteToken = res.verifyToken || "";
        verifiedInviteReusable = Boolean(res.reusable);
        if (elTreeRecoveredBox) elTreeRecoveredBox.hidden = true;
        if (elTreeInviteStatus) {
          elTreeInviteStatus.textContent =
            res.message ||
            (verifiedInviteReusable
              ? "通用验证码验证通过！你可以在下方创建并交付专属圣诞祝福树。"
              : "一次性认证码验证通过！种树交付后此码将自动核销失效。");
        }
        updateCreateGateUI();
        ui.showToast("认证码验证通过，可以种树交付啦！");
      } catch {
        ui.showToast("校验服务暂时不可达，请稍后再试");
      } finally {
        if (btnVerifyTreeInvite) {
          btnVerifyTreeInvite.disabled = false;
          btnVerifyTreeInvite.textContent = "验证认证码";
        }
      }
    });
  }

  if (btnCopyRecoveredTree) {
    btnCopyRecoveredTree.addEventListener("click", () => {
      if (!recoveredTreeInfo) return;
      ui.copyText(recoveredTreeInfo.url, "已复制专属圣诞树链接");
    });
  }

  if (btnEnterRecoveredTree) {
    btnEnterRecoveredTree.addEventListener("click", async () => {
      if (!recoveredTreeInfo) return;
      closeModal("modal-create");
      await loadTree(recoveredTreeInfo.code);
    });
  }

  if (elCreateUnlockPreset && elCreateCustomWrap) {
    elCreateUnlockPreset.addEventListener("change", () => {
      elCreateCustomWrap.hidden = elCreateUnlockPreset.value !== "custom";
    });
  }

  if (elCreateAvatarFile) {
    elCreateAvatarFile.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        createAvatarDataUrl = await compressAvatarFile(file);
        renderAvatarInto(elCreateAvatarPreview, createAvatarDataUrl, "🎄");
        if (btnClearCreateAvatar) btnClearCreateAvatar.hidden = false;
        if (elCreateAvatarHint) elCreateAvatarHint.textContent = `已加载头像：${file.name}`;
      } catch (err) {
        createAvatarDataUrl = "";
        elCreateAvatarFile.value = "";
        ui.showToast(err.message || "头像处理失败");
      }
    });
  }

  if (btnClearCreateAvatar) {
    btnClearCreateAvatar.addEventListener("click", () => {
      createAvatarDataUrl = "";
      if (elCreateAvatarFile) elCreateAvatarFile.value = "";
      btnClearCreateAvatar.hidden = true;
      if (elCreateAvatarHint) elCreateAvatarHint.textContent = "不上传则使用昵称首字或上方文字标识";
      const fallback = (document.getElementById("create-owner-avatar")?.value || document.getElementById("create-owner-name")?.value || "🎄");
      renderAvatarInto(elCreateAvatarPreview, "", fallback);
    });
  }

  if (elManageAvatarFile) {
    elManageAvatarFile.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        manageAvatarDataUrl = await compressAvatarFile(file);
        renderAvatarInto(elManageAvatarPreview, manageAvatarDataUrl, currentTree?.ownerAvatar || "🎄");
        if (btnClearManageAvatar) btnClearManageAvatar.hidden = false;
      } catch (err) {
        elManageAvatarFile.value = "";
        ui.showToast(err.message || "头像处理失败");
      }
    });
  }

  if (btnClearManageAvatar) {
    btnClearManageAvatar.addEventListener("click", () => {
      manageAvatarDataUrl = "";
      if (elManageAvatarFile) elManageAvatarFile.value = "";
      btnClearManageAvatar.hidden = true;
      renderAvatarInto(elManageAvatarPreview, "", currentTree?.ownerAvatar || currentTree?.ownerName || "🎄");
    });
  }

  if (elCreateForm) {
    elCreateForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!verifiedInviteCode || !verifiedInviteToken) {
        if (elTreeInviteInput) elTreeInviteInput.focus();
        ui.showToast("请先在第 1 步验证认证码，验证通过后即可种树交付");
        return;
      }
      const ownerName = (document.getElementById("create-owner-name")?.value || "").trim();
      if (!ownerName) return;
      const rawAvatar = (document.getElementById("create-owner-avatar")?.value || "").trim();
      const ownerAvatar = (Array.from(rawAvatar)[0] || Array.from(ownerName)[0] || "🎄").toUpperCase();
      const title = (document.getElementById("create-title")?.value || "").trim() || "来给我的圣诞树挂个祝福吧";
      const theme = document.getElementById("create-theme")?.value || "twilight-lake";
      const allowAnonymous = Boolean(document.getElementById("create-allow-anon")?.checked);
      const preset = elCreateUnlockPreset ? elCreateUnlockPreset.value : "eve20";

      let unlockAt = defaultChristmasEveIso();
      if (preset === "xmas00") {
        const y = new Date().getFullYear();
        unlockAt = new Date(`${y}-12-25T00:00:00+08:00`).toISOString();
      } else if (preset === "now") {
        unlockAt = new Date(Date.now() - 60000).toISOString();
      } else if (preset === "custom" && elCreateCustomInput && elCreateCustomInput.value) {
        unlockAt = new Date(elCreateCustomInput.value).toISOString();
      }

      if (btnSubmitCreate) {
        btnSubmitCreate.disabled = true;
        btnSubmitCreate.textContent = "正在核销认证码并创建专属网页…";
      }
      try {
        const res = await TREE_API_ADAPTER.createTree({
          inviteCode: verifiedInviteCode,
          verifyToken: verifiedInviteToken,
          ownerName,
          ownerAvatar,
          ownerAvatarDataUrl: createAvatarDataUrl,
          title,
          theme,
          unlockAt,
          allowAnonymous,
        });
        if (!res.ok) {
          if (res.alreadyRedeemed && res.treeCode) {
            showRecoveredTree(res.treeCode, res.treeUrl, "该一次性认证码已被兑换，这是对应的专属圣诞树链接：");
            verifiedInviteCode = "";
            verifiedInviteToken = "";
            verifiedInviteReusable = false;
          }
          updateCreateGateUI();
          ui.showToast(res.message || "种树失败，请稍后重试");
          return;
        }
        savePasscode(res.code, res.ownerToken);
        const deliveredUrl = res.treeUrl || getShareUrl(res.code);
        lastCreatedInfo = { code: res.code, ownerToken: res.ownerToken, treeUrl: deliveredUrl };
        if (elCreatedCode) elCreatedCode.textContent = res.code;
        if (elCreatedPasscode) elCreatedPasscode.textContent = res.ownerToken;
        if (elCreatedUrlInput) elCreatedUrlInput.value = deliveredUrl;
        if (btnOpenCreatedStandalone) btnOpenCreatedStandalone.href = deliveredUrl;
        if (elCreateResultBox) elCreateResultBox.hidden = false;

        if (!res.reusable) {
          verifiedInviteCode = "";
          verifiedInviteToken = "";
          verifiedInviteReusable = false;
          if (elTreeInviteStatus) {
            elTreeInviteStatus.textContent = "当前一次性认证码已核销交付；若还需再种一棵树，请在上方输入新的认证码或通用验证码。";
          }
        }
        updateCreateGateUI();
        ui.showToast("你的专属独立圣诞树网页已秒级交付！");
      } catch {
        ui.showToast("网络请求失败，请稍后重试");
      } finally {
        if (btnSubmitCreate) btnSubmitCreate.disabled = false;
        updateCreateGateUI();
      }
    });
  }

  const btnCopyCreated = document.getElementById("btn-copy-created-secret");
  if (btnCopyCreated) {
    btnCopyCreated.addEventListener("click", () => {
      if (!lastCreatedInfo) return;
      const url = lastCreatedInfo.treeUrl || getShareUrl(lastCreatedInfo.code);
      const txt = `我的专属圣诞祝福树网页\n独立链接：${url}\n专属树号：${lastCreatedInfo.code}\n树主管理口令：${lastCreatedInfo.ownerToken}`;
      ui.copyText(txt, "已复制专属网页链接、树号与管理口令");
    });
  }

  const btnEnterCreated = document.getElementById("btn-enter-created-tree");
  if (btnEnterCreated) {
    btnEnterCreated.addEventListener("click", async () => {
      if (!lastCreatedInfo) return;
      closeModal("modal-create");
      await loadTree(lastCreatedInfo.code);
    });
  }

  const btnOpenPoster = document.getElementById("btn-open-poster");
  if (btnOpenPoster) {
    btnOpenPoster.addEventListener("click", async () => {
      await renderSharePoster();
      openModal("modal-poster");
    });
  }

  const btnDownloadPoster = document.getElementById("btn-download-poster");
  if (btnDownloadPoster && elPosterCanvas) {
    btnDownloadPoster.addEventListener("click", () => {
      const a = document.createElement("a");
      a.download = `christmas-tree-${currentCode}.png`;
      a.href = elPosterCanvas.toDataURL("image/png");
      a.click();
      ui.showToast("已开始下载高清海报 PNG");
    });
  }

  const btnCopyShareText = document.getElementById("btn-copy-share-text");
  if (btnCopyShareText) {
    btnCopyShareText.addEventListener("click", () => {
      if (!currentTree) return;
      const url = getShareUrl(currentTree.code);
      const txt = `🎄 来给 ${currentTree.ownerName} 的圣诞树挂个祝福吧！\n🔒 ${formatUnlockLabel(currentTree.unlockAt)}（留言先保密，到点才能拆开）\n树号：${currentTree.code}\n链接：${url}`;
      ui.copyText(txt, "已复制邀请文案与专属链接");
    });
  }

  const btnCopyLink = document.getElementById("btn-copy-tree-link");
  if (btnCopyLink) {
    btnCopyLink.addEventListener("click", () => {
      ui.copyText(getShareUrl(currentCode), "已复制圣诞树专属分享链接");
    });
  }

  const btnOpenManage = document.getElementById("btn-open-manage");
  if (btnOpenManage) {
    btnOpenManage.addEventListener("click", () => {
      syncManageModalState();
      openModal("modal-manage");
    });
  }

  if (elManageAuthForm) {
    elManageAuthForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pass = (elManagePasscodeInput ? elManagePasscodeInput.value : "").trim();
      if (!pass) return;
      savePasscode(currentCode, pass);
      await loadTree(currentCode);
      if (currentIsOwner) {
        ui.showToast("树主身份验证成功！");
      } else {
        savePasscode(currentCode, "");
        ui.showToast("管理口令不匹配，请核对后重试");
      }
    });
  }

  if (elManageSettingsForm) {
    elManageSettingsForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const token = getSavedPasscodes()[currentCode] || "";
      const title = (document.getElementById("manage-title-input")?.value || "").trim();
      const unlockRaw = document.getElementById("manage-unlock-input")?.value || "";
      const accepting = Boolean(document.getElementById("manage-accepting")?.checked);
      const allowAnonymous = Boolean(document.getElementById("manage-allow-anon")?.checked);
      const patch = { title, accepting, allowAnonymous };
      if (unlockRaw) patch.unlockAt = new Date(unlockRaw).toISOString();
      if (manageAvatarDataUrl !== null) patch.ownerAvatarDataUrl = manageAvatarDataUrl;
      const res = await TREE_API_ADAPTER.updateTree(currentCode, patch, token);
      if (!res.ok) {
        ui.showToast(res.message || "保存设置失败");
        return;
      }
      closeModal("modal-manage");
      await loadTree(currentCode);
      ui.showToast("圣诞树设置已更新");
    });
  }

  const btnLogoutOwner = document.getElementById("btn-logout-owner");
  if (btnLogoutOwner) {
    btnLogoutOwner.addEventListener("click", async () => {
      savePasscode(currentCode, "");
      closeModal("modal-manage");
      await loadTree(currentCode);
      ui.showToast("已退出树主管理态");
    });
  }

  if (elOwnerReplyForm) {
    elOwnerReplyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!viewingOrnamentId) return;
      const reply = (elOwnerReplyInput ? elOwnerReplyInput.value : "").trim();
      const token = getSavedPasscodes()[currentCode] || "";
      const res = await TREE_API_ADAPTER.replyOrnament(currentCode, viewingOrnamentId, reply, token);
      if (!res.ok) {
        ui.showToast(res.message || "保存回复失败");
        return;
      }
      await loadTree(currentCode);
      openViewModal(viewingOrnamentId);
      ui.showToast("树主回复已保存");
    });
  }

  if (btnDeleteOrnament) {
    btnDeleteOrnament.addEventListener("click", async () => {
      if (!viewingOrnamentId) return;
      const token = getSavedPasscodes()[currentCode] || "";
      const res = await TREE_API_ADAPTER.deleteOrnament(currentCode, viewingOrnamentId, token);
      if (!res.ok) {
        ui.showToast(res.message || "移除失败");
        return;
      }
      closeModal("modal-view");
      await loadTree(currentCode);
      ui.showToast("已移除该挂件");
    });
  }

  const lookupForm = document.getElementById("tree-lookup-form");
  const lookupInput = document.getElementById("tree-lookup-input");
  if (lookupForm && lookupInput) {
    lookupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const target = lookupInput.value.trim().toUpperCase();
      if (!target) {
        ui.showToast("请输入 6 位树号");
        return;
      }
      const ok = await loadTree(target);
      if (ok) {
        lookupInput.value = "";
        ui.showToast(`已到达 ${target} 的圣诞树`);
      }
    });
  }

  if (btnPrevPage) {
    btnPrevPage.addEventListener("click", () => {
      if (currentPage > 0) {
        currentPage -= 1;
        renderTreeStage();
      }
    });
  }

  if (btnNextPage) {
    btnNextPage.addEventListener("click", () => {
      currentPage += 1;
      renderTreeStage();
    });
  }

  if (btnToggleSimUnlock) {
    btnToggleSimUnlock.addEventListener("click", async () => {
      simulateUnlocked = !simulateUnlocked;
      btnToggleSimUnlock.textContent = simulateUnlocked ? "恢复保密封存状态" : "模拟到点拆开效果";
      await loadTree(currentCode);
      ui.showToast(simulateUnlocked ? "已切换为模拟拆开状态，点击挂件即可读信" : "已恢复保密封存状态");
    });
  }

  // Bootstrap
  async function init() {
    initSnowflakes();
    renderOrnamentPicker();
    await probeRemoteBackend();

    if (elModePill) {
      if (backendMode === "remote") {
        elModePill.textContent = "🟢 多人联机模式 · 服务端定时封存";
        elModePill.className = "mode-pill is-online";
      } else {
        elModePill.textContent = "🟡 本地演示模式 · 支持部署 Worker 升级联机";
        elModePill.className = "mode-pill is-local";
      }
    }
    if (elDemoToggleBar) {
      elDemoToggleBar.hidden = backendMode === "remote";
    }

    const params = new URLSearchParams(window.location.search);
    const requested = (STANDALONE_CFG && STANDALONE_CFG.code) || (params.get("tree") || "").trim().toUpperCase();
    const initialCode = requested || "ESMO26";
    const loaded = await loadTree(initialCode);
    if (!loaded && !STANDALONE_CFG && initialCode !== "ESMO26") {
      await loadTree("ESMO26");
    }

    clearInterval(countdownTimer);
    countdownTimer = setInterval(updateCountdownDisplay, 1000);
  }

  init();
})();

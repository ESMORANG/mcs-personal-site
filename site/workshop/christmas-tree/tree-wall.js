(() => {
  const ui = window.ESMORANG_UI || {
    showToast: () => {},
    copyText: async () => {},
  };

  function readStandaloneConfig() {
    if (window.ESMORANG_TREE_STANDALONE && typeof window.ESMORANG_TREE_STANDALONE === "object") {
      return window.ESMORANG_TREE_STANDALONE;
    }
    const el = document.getElementById("tree-standalone-config");
    if (!el || !el.textContent) return null;
    try {
      const parsed = JSON.parse(el.textContent);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  const STANDALONE_CFG = readStandaloneConfig();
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
  const MAX_ORNAMENTS_PER_TREE = 120;
  const MAX_PAGES = Math.ceil(MAX_ORNAMENTS_PER_TREE / SLOTS_PER_PAGE);
  const VALID_TREE_CODE_RE = /^[A-Z0-9]{4,12}$/;
  const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;

  // 12 ornament coordinates (percentage inside .tree-canvas-wrap): balanced 1-2-3-3-3 layout
  const SLOT_COORDS = [
    { x: 50, y: 25 },
    { x: 40, y: 38 },
    { x: 60, y: 38 },
    { x: 32, y: 52 },
    { x: 50, y: 51 },
    { x: 68, y: 52 },
    { x: 25, y: 66 },
    { x: 50, y: 67 },
    { x: 75, y: 66 },
    { x: 24, y: 80 },
    { x: 50, y: 81 },
    { x: 76, y: 80 },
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

  async function safeParseJson(res, fallbackMsg = "服务响应异常，请稍后重试") {
    try {
      return await res.json();
    } catch {
      return { ok: false, message: fallbackMsg };
    }
  }

  function defaultChristmasDayIso() {
    const now = new Date();
    const y = now.getFullYear();
    const target = new Date(`${y}-12-25T00:00:00+08:00`);
    if (now.getTime() > target.getTime() + 7 * 86400 * 1000) {
      return new Date(`${y + 1}-12-25T00:00:00+08:00`).toISOString();
    }
    return target.toISOString();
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
      const raw = JSON.parse(localStorage.getItem(STORAGE_SAVED_PASSCODES) || "{}");
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
      const clean = {};
      Object.entries(raw).forEach(([k, v]) => {
        if (VALID_TREE_CODE_RE.test(k) && typeof v === "string" && v.length <= 64) {
          clean[k] = v;
        }
      });
      return clean;
    } catch {
      return {};
    }
  }

  function savePasscode(code, passcode) {
    if (!VALID_TREE_CODE_RE.test(String(code || ""))) return;
    const map = getSavedPasscodes();
    if (passcode) map[code] = String(passcode).slice(0, 64);
    else delete map[code];
    try {
      localStorage.setItem(STORAGE_SAVED_PASSCODES, JSON.stringify(map));
    } catch {}
  }

  function getRecentTrees() {
    try {
      const list = JSON.parse(localStorage.getItem(STORAGE_RECENT_TREES) || "[]");
      if (!Array.isArray(list)) return [];
      return list.filter(
        (t) =>
          t &&
          typeof t === "object" &&
          typeof t.code === "string" &&
          VALID_TREE_CODE_RE.test(t.code) &&
          typeof t.ownerName === "string"
      );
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
        const data = await safeParseJson(res, "认证码服务暂时异常，请稍后重试");
        if (!res.ok || !data.ok) {
          return { ok: false, status: res.status, message: data.message || "认证码无效或已失效，请核对后重试" };
        }
        return data;
      }
      const isLocalHost = window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1";
      if (!isLocalHost) {
        return {
          ok: false,
          message: "验证服务暂不可用，请稍后再试",
        };
      }
      if (clean === "LOCAL-DEV") {
        return {
          ok: true,
          reusable: true,
          alreadyRedeemed: false,
          verifyToken: "local-dev-token",
          message: "本地调试验证通过",
        };
      }
      return { ok: false, message: "本地演示仅支持测试码 LOCAL-DEV" };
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
        const data = await safeParseJson(res, "加载圣诞树失败，请稍后重试");
        if (!res.ok || !data.ok) return { ok: false, status: res.status, message: data.message || "未找到该树号对应的圣诞树" };
        return data;
      }
      const db = loadLocalDb();
      const tree = db[cleanCode];
      if (!tree) return { ok: false, message: `未找到树号 ${cleanCode}` };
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
              ownerReply: canRead ? o.ownerReply || "" : "",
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
        const data = await safeParseJson(res, "种树请求失败，请稍后重试");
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
        ownerAvatar: payload.ownerAvatar || getFirstGrapheme(payload.ownerName),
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
        const data = await safeParseJson(res, "挂上祝福失败，请稍后重试");
        if (!res.ok || !data.ok) return { ok: false, status: res.status, message: data.message || "挂上祝福失败" };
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
        const data = await safeParseJson(res, "保存回复失败，请稍后重试");
        if (!res.ok || !data.ok) return { ok: false, status: res.status, message: data.message || "保存回复失败" };
        return data;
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
        const data = await safeParseJson(res, "移除失败，请稍后重试");
        if (!res.ok || !data.ok) return { ok: false, status: res.status, message: data.message || "移除失败" };
        return data;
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
        const data = await safeParseJson(res, "保存设置失败，请稍后重试");
        if (!res.ok || !data.ok) return { ok: false, status: res.status, message: data.message || "保存设置失败" };
        return data;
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
  const elCreateOwnerName = document.getElementById("create-owner-name");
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
  let elPosterImg = document.getElementById("poster-preview-img");
  let elPosterSaveTip = document.getElementById("poster-save-tip");
  const btnDownloadPoster = document.getElementById("btn-download-poster");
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
  let posterAsset = null;
  let posterRenderSeq = 0;
  let isSavingPoster = false;
  let verifiedInviteReusable = false;
  let recoveredTreeInfo = null;
  let createAvatarDataUrl = "";
  let manageAvatarDataUrl = null; // null = untouched, "" = cleared, "data:..." = new avatar
  let countdownTimer = null;
  let lastAutoUnlockSyncAt = 0;
  let autoUnlockSyncing = false;
  let isSubmittingHang = false;

  const MAX_AVATAR_FILE_BYTES = 10 * 1024 * 1024;
  const MAX_AVATAR_DATA_URL_LEN = 65000;

  function isSafeAvatarDataUrl(val) {
    return typeof val === "string" && val.length <= MAX_AVATAR_DATA_URL_LEN && SAFE_AVATAR_DATA_URL_RE.test(val);
  }

  function isSafeTreeUrl(raw) {
    if (typeof raw !== "string" || !raw.trim()) return false;
    try {
      const u = new URL(raw, window.location.origin);
      const allowedHosts = new Set(["tree.esmorang.dev", "esmorang.dev", "www.esmorang.dev"]);
      if (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1") {
        allowedHosts.add(window.location.hostname);
      }
      if (u.protocol !== "https:" && !(u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1"))) {
        return false;
      }
      return allowedHosts.has(u.hostname);
    } catch {
      return false;
    }
  }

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
          if (!img.naturalWidth || !img.naturalHeight || img.naturalWidth > 12000 || img.naturalHeight > 12000) {
            reject(new Error("图片尺寸异常，请更换常规尺寸照片"));
            return;
          }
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
          const out = canvas.toDataURL("image/jpeg", 0.84);
          if (!isSafeAvatarDataUrl(out)) {
            reject(new Error("头像压缩后超出限制，请换一张照片"));
            return;
          }
          resolve(out);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function getFirstGrapheme(text, fallback = "🎄") {
    const trimmed = String(text || "").trim();
    if (!trimmed) return fallback;
    let first = "";
    if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
      const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
      const step = seg.segment(trimmed)[Symbol.iterator]().next();
      if (!step.done && step.value && step.value.segment) {
        first = step.value.segment;
      }
    }
    if (!first) {
      first = Array.from(trimmed)[0] || fallback;
    }
    return /^[a-z]$/.test(first) ? first.toUpperCase() : first;
  }

  function renderAvatarInto(el, dataUrl, fallbackText) {
    if (!el) return;
    el.textContent = "";
    if (isSafeAvatarDataUrl(dataUrl)) {
      const img = document.createElement("img");
      img.className = "owner-avatar-img";
      img.src = dataUrl;
      img.alt = "头像";
      el.appendChild(img);
    } else {
      el.textContent = getFirstGrapheme(fallbackText, "🎄");
    }
  }

  function loadImageAsync(src) {
    return new Promise((resolve) => {
      if (!src) {
        resolve(null);
        return;
      }
      const img = new Image();
      if (!/^(data|blob):/i.test(String(src))) {
        img.crossOrigin = "anonymous";
      }
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function detectPosterPlatform(nav = window.navigator) {
    const ua = String((nav && nav.userAgent) || "");
    const platform = String((nav && nav.platform) || "");
    const maxTouchPoints = Number((nav && nav.maxTouchPoints) || 0);
    const isIOS =
      /iP(hone|od|ad)/i.test(ua) ||
      (/Macintosh/i.test(ua) && maxTouchPoints > 1) ||
      (platform === "MacIntel" && maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isInAppWebView = /MicroMessenger|QQ\/|Weibo|DingTalk|FBAN|FBAV|Line\//i.test(ua);
    const isMobile = isIOS || isAndroid || /Mobile|Tablet/i.test(ua);
    return { isIOS, isAndroid, isMobile, isInAppWebView };
  }

  function dataUrlToBlob(dataUrl) {
    if (typeof dataUrl !== "string") return null;
    const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) return null;
    const mimeType = match[1];
    const binary = atob(match[2]);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve) => {
      if (!blob || typeof FileReader !== "function") {
        resolve("");
        return;
      }
      try {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === "string" ? reader.result : "");
        reader.onerror = () => resolve("");
        reader.readAsDataURL(blob);
      } catch {
        resolve("");
      }
    });
  }

  function canvasToBlob(canvas, mimeType = "image/png", quality) {
    return new Promise((resolve) => {
      if (!canvas) {
        resolve(null);
        return;
      }
      const fallbackDataUrl = () => {
        try {
          if (typeof canvas.toDataURL === "function") {
            const url = quality !== undefined ? canvas.toDataURL(mimeType, quality) : canvas.toDataURL(mimeType);
            resolve(dataUrlToBlob(url));
            return;
          }
        } catch {
          // Canvas tainted or memory constrained
        }
        resolve(null);
      };
      if (typeof canvas.toBlob === "function") {
        try {
          canvas.toBlob(
            (blob) => {
              if (blob && blob.size > 0) {
                resolve(blob);
              } else {
                fallbackDataUrl();
              }
            },
            mimeType,
            quality
          );
          return;
        } catch {
          fallbackDataUrl();
          return;
        }
      }
      fallbackDataUrl();
    });
  }

  function createScaledCanvas(sourceCanvas, scale) {
    const out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    out.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const ctx = out.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(sourceCanvas, 0, 0, out.width, out.height);
    return out;
  }

  async function exportPosterAsset(canvas, code) {
    const safeCode = String(code || "ESMO26").replace(/[^A-Za-z0-9_-]/g, "") || "ESMO26";
    let blob = await canvasToBlob(canvas, "image/png");
    let mimeType = "image/png";
    let ext = "png";

    // Low-memory mobile fallback: scale down to 720x1280 if full-res PNG export failed
    if (!blob || !blob.size) {
      const scaled = createScaledCanvas(canvas, 2 / 3);
      if (scaled) {
        blob = await canvasToBlob(scaled, "image/png");
        if (!blob || !blob.size) {
          blob = await canvasToBlob(scaled, "image/jpeg", 0.92);
          if (blob && blob.size) {
            mimeType = "image/jpeg";
            ext = "jpg";
          }
        }
      }
    }

    if (!blob || !blob.size) {
      throw new Error("POSTER_EXPORT_FAILED");
    }

    const filename = `christmas-tree-${safeCode}.${ext}`;
    let file = null;
    if (typeof File === "function") {
      try {
        file = new File([blob], filename, { type: mimeType });
      } catch {
        file = null;
      }
    }

    let objectUrl = "";
    if (typeof URL !== "undefined" && typeof URL.createObjectURL === "function") {
      try {
        objectUrl = URL.createObjectURL(blob);
      } catch {
        objectUrl = "";
      }
    }

    // Prefer data: URL for <img> preview so iOS Safari & WeChat WKWebView long-press save works reliably
    const dataUrl = await blobToDataUrl(blob);
    const previewUrl = dataUrl || objectUrl;
    if (!previewUrl) {
      throw new Error("POSTER_PREVIEW_FAILED");
    }

    return {
      code: safeCode,
      filename,
      mimeType,
      blob,
      file,
      objectUrl,
      previewUrl,
    };
  }

  function canUseFileShare(nav, file) {
    if (!nav || typeof nav.share !== "function" || !file) return false;
    if (typeof nav.canShare === "function") {
      try {
        return Boolean(nav.canShare({ files: [file] }));
      } catch {
        return false;
      }
    }
    return false;
  }

  function triggerBlobAnchorDownload(doc, url, filename) {
    if (!doc || !url) return false;
    const a = doc.createElement("a");
    if (!("download" in a)) return false;
    a.href = url;
    a.download = filename;
    a.rel = "noopener";
    a.style.display = "none";
    const host = doc.body || doc.documentElement;
    if (!host) return false;
    host.appendChild(a);
    try {
      a.click();
    } finally {
      if (a.parentNode) a.parentNode.removeChild(a);
    }
    return true;
  }

  async function savePosterImage({
    asset,
    platform = detectPosterPlatform(window.navigator),
    nav = window.navigator,
    doc = document,
    onToast = ui.showToast,
    onEmphasizeTip = () => {},
  }) {
    if (!asset || (!asset.blob && !asset.previewUrl)) {
      const msg = "海报尚未准备好，请稍候重试";
      onEmphasizeTip(msg);
      onToast(msg);
      return { method: "not-ready", ok: false };
    }

    // 1. iOS Safari / iPadOS / In-App WebView (WeChat/QQ):
    //    Prioritize native Web Share Sheet (files-only payload ensures "Save Image / 存储图像" appears on iOS).
    //    Fall back to explicit long-press <img> guidance instead of silently broken <a download>.
    if (platform.isIOS || platform.isInAppWebView) {
      if (canUseFileShare(nav, asset.file)) {
        try {
          await nav.share({ files: [asset.file] });
          onToast("已调起系统分享，点「存储图像」即可保存到相册");
          return { method: "share", ok: true };
        } catch (err) {
          if (err && err.name === "AbortError") {
            onToast("已取消分享，也可直接长按上方海报保存到相册");
            return { method: "share-cancelled", ok: false };
          }
        }
      }
      const fallbackTip = platform.isIOS
        ? "请直接长按上方海报图片，选择「存储到“照片”」保存到相册"
        : "请直接长按上方海报图片，选择「保存图片」";
      onEmphasizeTip(fallbackTip);
      onToast("当前浏览器不支持一键保存，请长按上方海报保存");
      return { method: "long-press-fallback", ok: false };
    }

    // 2. Android standard browser & Desktop:
    //    Prefer DOM-attached <a href="blob:..." download> for reliable 1-click saving.
    const downloadUrl = asset.objectUrl || asset.previewUrl;
    try {
      if (triggerBlobAnchorDownload(doc, downloadUrl, asset.filename)) {
        onToast("已开始下载高清海报 PNG");
        return { method: "anchor-download", ok: true };
      }
    } catch {
      // Fall through to share / manual fallback
    }

    if (platform.isMobile && canUseFileShare(nav, asset.file)) {
      try {
        await nav.share({ files: [asset.file] });
        onToast("已调起系统分享，选择保存到相册即可");
        return { method: "share", ok: true };
      } catch (err) {
        if (err && err.name === "AbortError") {
          onToast("已取消分享，也可直接长按上方海报保存");
          return { method: "share-cancelled", ok: false };
        }
      }
    }

    const manualTip = platform.isMobile
      ? "自动下载未生效，请直接长按上方海报图片选择「保存图片」"
      : "自动下载未生效，请右键点击上方海报图片选择「图片另存为」";
    onEmphasizeTip(manualTip);
    onToast(platform.isMobile ? "请长按上方海报保存图片" : "请右键海报选择「图片另存为」");
    return { method: platform.isMobile ? "long-press-fallback" : "manual-fallback", ok: false };
  }

  function ensurePosterModalElements() {
    if (!elPosterCanvas) return;
    if (!elPosterImg && elPosterCanvas.parentElement) {
      elPosterImg = document.createElement("img");
      elPosterImg.id = "poster-preview-img";
      elPosterImg.className = "poster-preview-img";
      elPosterImg.alt = "专属圣诞祝福树分享海报";
      elPosterImg.hidden = true;
      elPosterCanvas.parentElement.appendChild(elPosterImg);
    }
    if (!elPosterSaveTip && elPosterCanvas.parentElement && elPosterCanvas.parentElement.parentElement) {
      elPosterSaveTip = document.createElement("p");
      elPosterSaveTip.id = "poster-save-tip";
      elPosterSaveTip.className = "poster-save-tip";
      elPosterSaveTip.setAttribute("role", "status");
      elPosterSaveTip.setAttribute("aria-live", "polite");
      elPosterSaveTip.hidden = true;
      elPosterCanvas.parentElement.insertAdjacentElement("afterend", elPosterSaveTip);
    }
  }

  function revokePosterAsset() {
    if (posterAsset && posterAsset.objectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
      try {
        URL.revokeObjectURL(posterAsset.objectUrl);
      } catch {
        // Ignore revoke errors
      }
    }
    posterAsset = null;
  }

  function setPosterSaveTip(text, emphasized = false) {
    ensurePosterModalElements();
    if (!elPosterSaveTip) return;
    elPosterSaveTip.textContent = text || "";
    elPosterSaveTip.hidden = !text;
    elPosterSaveTip.classList.toggle("is-emphasized", Boolean(emphasized));
  }

  function getPosterPrimaryButtonLabel(platform, asset) {
    if (platform.isIOS) {
      return canUseFileShare(window.navigator, asset && asset.file) ? "保存 / 分享海报" : "查看保存方法";
    }
    if (platform.isInAppWebView) {
      return canUseFileShare(window.navigator, asset && asset.file) ? "保存 / 分享海报" : "长按上方海报保存";
    }
    return "下载高清海报 PNG";
  }

  function syncPosterSaveUi(asset) {
    const platform = detectPosterPlatform(window.navigator);
    if (btnDownloadPoster) {
      btnDownloadPoster.disabled = false;
      btnDownloadPoster.textContent = getPosterPrimaryButtonLabel(platform, asset);
    }
    if (platform.isIOS) {
      const tip = canUseFileShare(window.navigator, asset && asset.file)
        ? "点下方按钮选「存储图像」存入相册，也可直接长按上方海报保存"
        : "直接长按上方海报图片，选择「存储到“照片”」即可保存到相册";
      setPosterSaveTip(tip, false);
    } else if (platform.isInAppWebView) {
      setPosterSaveTip("请直接长按上方海报图片，选择「保存图片」", false);
    } else if (platform.isAndroid) {
      setPosterSaveTip("点击下载高清 PNG，也可直接长按上方海报图片保存", false);
    } else {
      setPosterSaveTip("", false);
    }
  }

  window.ESMORANG_POSTER_API = {
    detectPosterPlatform,
    dataUrlToBlob,
    canUseFileShare,
    triggerBlobAnchorDownload,
    exportPosterAsset,
    savePosterImage,
  };

  window.addEventListener("pagehide", revokePosterAsset);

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

    if (unlockedNow !== currentUnlocked) {
      if (backendMode === "local") {
        loadTree(currentCode, { preservePage: true });
        return;
      }
      if (unlockedNow && !currentUnlocked && !autoUnlockSyncing && Date.now() - lastAutoUnlockSyncAt >= 5000) {
        autoUnlockSyncing = true;
        lastAutoUnlockSyncAt = Date.now();
        loadTree(currentCode, { preservePage: true }).finally(() => {
          autoUnlockSyncing = false;
        });
      }
    }

    if (currentUnlocked || (backendMode === "local" && unlockedNow)) {
      elUnlockBadge.classList.add("is-unlocked");
      if (elLockIcon) elLockIcon.textContent = "🔓";
      if (elUnlockText) elUnlockText.textContent = "已到拆开时间 · 点击树上挂件拆信";
      elCountdown.textContent = `共收到 ${currentTree.ornaments.length} 份温暖祝福`;
      if (elMetaLock) elMetaLock.textContent = "已解锁可拆开";
    } else if (unlockedNow) {
      elUnlockBadge.classList.remove("is-unlocked");
      if (elLockIcon) elLockIcon.textContent = "⏳";
      if (elUnlockText) elUnlockText.textContent = "已到拆开时间 · 正在同步拆信…";
      elCountdown.textContent = "正在等待服务端解锁祝福正文…";
      if (elMetaLock) elMetaLock.textContent = "正在同步解锁";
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

    // Pagination when > 12 ornaments (capped at MAX_PAGES = 10 / 120 ornaments)
    const maxSlot = currentTree.ornaments.reduce((mx, o) => Math.max(mx, o.slot), -1);
    const totalPages = Math.min(MAX_PAGES, Math.max(1, Math.floor(Math.max(maxSlot, 0) / SLOTS_PER_PAGE) + 1));
    const showNextBlankPage =
      currentTree.ornaments.length < MAX_ORNAMENTS_PER_TREE &&
      currentTree.ornaments.length >= totalPages * SLOTS_PER_PAGE &&
      totalPages < MAX_PAGES;
    const pageCount = showNextBlankPage ? totalPages + 1 : totalPages;
    if (currentPage < 0) currentPage = 0;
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

    document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".modal-backdrop:not([hidden])").forEach((m) => {
      m.hidden = true;
    });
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
      elFeed.innerHTML = `<p class="panel-desc" style="margin:0;">还没有祝福，点树上「+」挂第一份吧。</p>`;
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
    if ((currentTree.ornaments || []).length >= MAX_ORNAMENTS_PER_TREE) {
      ui.showToast("这棵圣诞树已经挂满 120 份祝福啦");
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
            🔒 到 <strong>${escapeHtml(formatUnlockLabel(currentTree.unlockAt))}</strong> 拆开
          </p>
          <p style="margin:0;font-size:0.8rem;color:var(--muted);">挂上时间：${escapeHtml(createdStr)}</p>
        </div>`;
      if (elViewOwnerActions) elViewOwnerActions.hidden = !currentIsOwner;
      if (elOwnerReplyInput) {
        elOwnerReplyInput.disabled = true;
        elOwnerReplyInput.value = "";
      }
      const replySubmitBtn = elOwnerReplyForm ? elOwnerReplyForm.querySelector('button[type="submit"]') : null;
      if (replySubmitBtn) replySubmitBtn.disabled = true;
    } else if (orn.lockedPrivate) {
      elViewBody.innerHTML = `
        <div class="letter-box letter-sealed-state">
          <div class="sealed-big-icon">${meta.svg}</div>
          <h4 style="margin:0 0 6px;">来自「${escapeHtml(orn.senderName)}」的悄悄话</h4>
          <p style="margin:0;color:var(--muted);font-size:0.9rem;">
            仅树主可见，验证管理口令后查看。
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
      const replySubmitBtn = elOwnerReplyForm ? elOwnerReplyForm.querySelector('button[type="submit"]') : null;
      if (replySubmitBtn) replySubmitBtn.disabled = false;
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
    if (!elPosterCanvas || !currentTree) return null;
    ensurePosterModalElements();
    const renderSeq = ++posterRenderSeq;
    revokePosterAsset();
    elPosterCanvas.hidden = false;
    if (elPosterImg) {
      elPosterImg.hidden = true;
      elPosterImg.removeAttribute("src");
    }
    if (btnDownloadPoster) {
      btnDownloadPoster.disabled = true;
      btnDownloadPoster.textContent = "正在生成海报…";
    }
    setPosterSaveTip("正在生成高清分享海报…", false);

    const avatarImg = isSafeAvatarDataUrl(currentTree.ownerAvatarDataUrl)
      ? await loadImageAsync(currentTree.ownerAvatarDataUrl)
      : null;
    if (renderSeq !== posterRenderSeq) return null;
    const ctx = elPosterCanvas.getContext("2d");
    if (!ctx) {
      setPosterSaveTip("当前浏览器无法初始化海报画布，请刷新后重试", true);
      if (btnDownloadPoster) {
        btnDownloadPoster.disabled = false;
        btnDownloadPoster.textContent = "重试生成海报";
      }
      return null;
    }
    const W = 1080;
    const H = 1920;
    ctx.clearRect(0, 0, W, H);

    // 1. Sky + Lake Sunset Gradient by Theme
    const themeStops = {
      "twilight-lake": [
        [0, "#131B45"], [0.25, "#2A2463"], [0.46, "#6D3D7B"],
        [0.6, "#CF7082"], [0.69, "#E8A28E"], [0.8, "#6E6BA3"], [1, "#222B59"],
      ],
      "pine-hearth": [
        [0, "#0D1E20"], [0.35, "#153437"], [0.65, "#24514A"], [1, "#142422"],
      ],
      "starry-night": [
        [0, "#090E26"], [0.38, "#122050"], [0.7, "#1F3573"], [1, "#0C1430"],
      ],
      "crimson-eve": [
        [0, "#2B0D17"], [0.35, "#541827"], [0.66, "#802633"], [1, "#230912"],
      ],
    };
    const stops = themeStops[currentTree.theme] || themeStops["twilight-lake"];
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    stops.forEach(([pos, col]) => sky.addColorStop(pos, col));
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Soft upper twilight glow halo
    const skyHalo = ctx.createRadialGradient(W / 2, 340, 20, W / 2, 340, 580);
    skyHalo.addColorStop(0, "rgba(255, 244, 212, 0.22)");
    skyHalo.addColorStop(0.55, "rgba(198, 184, 255, 0.08)");
    skyHalo.addColorStop(1, "rgba(19, 27, 69, 0)");
    ctx.fillStyle = skyHalo;
    ctx.fillRect(0, 0, W, 1080);

    // 2. Stars, Sparkles & Ambient Falling Snow
    ctx.fillStyle = "rgba(255, 249, 224, 0.88)";
    const starPts = [
      [140, 180, 4], [260, 120, 3], [880, 210, 5], [950, 340, 3],
      [110, 460, 3.5], [760, 140, 3], [910, 490, 4], [190, 320, 2.5],
      [420, 110, 2.5], [640, 170, 3], [980, 165, 2.5], [84, 285, 3],
    ];
    starPts.forEach(([sx, sy, sr]) => {
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    });
    // 4-point big sparkles
    const drawSparkle = (px, py, size, alpha) => {
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = `rgba(255, 250, 225, ${alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, -size); ctx.lineTo(size * 0.24, -size * 0.24); ctx.lineTo(size, 0); ctx.lineTo(size * 0.24, size * 0.24);
      ctx.lineTo(0, size); ctx.lineTo(-size * 0.24, size * 0.24); ctx.lineTo(-size, 0); ctx.lineTo(-size * 0.24, -size * 0.24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    drawSparkle(925, 315, 34, 0.92);
    drawSparkle(165, 278, 18, 0.72);

    // Subtle snow depth particles
    for (let i = 0; i < 36; i++) {
      const fx = (i * 173 + 60) % W;
      const fy = (i * 227 + 90) % 1460;
      const fr = 2.5 + (i % 4) * 1.4;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.25 + (i % 5) * 0.1).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3. Two-Layer Mountains, Pines & Lake Reflections
    ctx.fillStyle = "rgba(96, 80, 146, 0.44)";
    ctx.beginPath();
    ctx.moveTo(0, 1040);
    ctx.lineTo(185, 875); ctx.lineTo(340, 975); ctx.lineTo(505, 848);
    ctx.lineTo(685, 972); ctx.lineTo(855, 856); ctx.lineTo(1080, 995);
    ctx.lineTo(1080, 1120); ctx.lineTo(0, 1120); ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(63, 50, 104, 0.78)";
    ctx.beginPath();
    ctx.moveTo(0, 1020);
    ctx.lineTo(130, 845); ctx.lineTo(260, 960); ctx.lineTo(395, 815);
    ctx.lineTo(540, 955); ctx.lineTo(690, 810); ctx.lineTo(840, 945);
    ctx.lineTo(980, 835); ctx.lineTo(1080, 980); ctx.lineTo(1080, 1120);
    ctx.lineTo(0, 1120); ctx.closePath();
    ctx.fill();

    // Snow caps on peaks
    ctx.fillStyle = "rgba(237, 242, 255, 0.8)";
    [[130, 845], [395, 815], [690, 810], [980, 835]].forEach(([px, py]) => {
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 40, py + 48);
      ctx.lineTo(px + 6, py + 38);
      ctx.lineTo(px - 26, py + 52);
      ctx.closePath();
      ctx.fill();
    });

    // Horizon treeline + warm cabins
    ctx.fillStyle = "#24214A";
    ctx.fillRect(0, 1075, W, 50);
    const cabins = [90, 185, 920];
    cabins.forEach((cx) => {
      ctx.fillStyle = "#221C3E";
      ctx.beginPath();
      ctx.moveTo(cx - 38, 1082); ctx.lineTo(cx, 1044); ctx.lineTo(cx + 38, 1082);
      ctx.closePath(); ctx.fill();
      ctx.fillRect(cx - 30, 1082, 60, 34);
      ctx.fillStyle = "#FFE49C";
      ctx.fillRect(cx - 10, 1092, 20, 16);
      // Lake reflection
      ctx.fillStyle = "rgba(255, 218, 136, 0.36)";
      ctx.beginPath();
      ctx.ellipse(cx, 1172, 20, 46, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Water shimmer strokes
    ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    [[54, 1245, 146], [890, 1265, 1010], [250, 1320, 385]].forEach(([x1, y1, x2]) => {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y1);
      ctx.stroke();
    });

    // Two-layer foreground snowy slope
    ctx.fillStyle = "#CFDDF3";
    ctx.beginPath();
    ctx.moveTo(0, 1492);
    ctx.quadraticCurveTo(300, 1418, 555, 1462);
    ctx.quadraticCurveTo(835, 1502, 1080, 1440);
    ctx.lineTo(1080, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fill();

    const snowGrad = ctx.createLinearGradient(0, 1460, 0, H);
    snowGrad.addColorStop(0, "#F3F7FE");
    snowGrad.addColorStop(1, "#DCE6F7");
    ctx.fillStyle = snowGrad;
    ctx.beginPath();
    ctx.moveTo(0, 1530);
    ctx.quadraticCurveTo(340, 1462, 620, 1502);
    ctx.quadraticCurveTo(870, 1538, 1080, 1482);
    ctx.lineTo(1080, H); ctx.lineTo(0, H); ctx.closePath();
    ctx.fill();

    // 4. Top Owner Pill + Title + Lock Pill
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const ownerName = currentTree.ownerName;
    ctx.font = "600 36px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    const measuredOwnerW = Math.min(ctx.measureText(ownerName).width, 620);
    const pillW = Math.max(220, measuredOwnerW + 132);
    drawRoundRect(ctx, (W - pillW) / 2, 114, pillW, 76, 38);
    ctx.fillStyle = "rgba(16, 22, 56, 0.64)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Avatar circle (supports uploaded photo with circular clip or single-char fallback)
    const avX = (W - pillW) / 2 + 40;
    const avY = 152;
    const avR = 26;
    ctx.save();
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.closePath();
    let avatarDrawn = false;
    if (avatarImg && avatarImg.naturalWidth > 0 && avatarImg.naturalHeight > 0) {
      try {
        ctx.clip();
        ctx.drawImage(avatarImg, avX - avR, avY - avR, avR * 2, avR * 2);
        avatarDrawn = true;
      } catch {
        avatarDrawn = false;
      }
    }
    if (!avatarDrawn) {
      ctx.fillStyle = "#F7E09E";
      ctx.fill();
      ctx.fillStyle = "#2A2216";
      ctx.font = "700 30px -apple-system, 'PingFang SC', 'Microsoft YaHei', 'Apple Color Emoji', 'Segoe UI Emoji', 'Noto Color Emoji', sans-serif";
      const avChar = getFirstGrapheme(currentTree.ownerAvatar || ownerName, "🎄");
      ctx.fillText(avChar, avX, avY + 2);
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.58)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(avX, avY, avR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = "600 36px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText(ownerName, W / 2 + 20, 153, pillW - 110);

    // Big two-line title with soft shadow & width clamping
    const titleStr = currentTree.title || "来给我的圣诞树挂个祝福吧";
    const splitIdx = titleStr.indexOf("挂个祝福") > 0 ? titleStr.indexOf("挂个祝福") : Math.ceil(titleStr.length / 2);
    const line1 = titleStr.slice(0, splitIdx);
    const line2 = titleStr.slice(splitIdx);
    ctx.save();
    ctx.shadowColor = "rgba(10, 14, 40, 0.5)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = "#FFFDF7";
    ctx.font = "700 66px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(line1, W / 2, 272, 940);
    ctx.fillStyle = "#FCE29F";
    ctx.font = "700 92px 'Noto Serif SC', Georgia, serif";
    ctx.fillText(line2, W / 2, 372, 940);
    ctx.restore();

    // Lock time pill
    const lockText = `🔒  ${formatUnlockLabel(currentTree.unlockAt)}`;
    ctx.font = "500 34px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    const lockW = Math.min(920, ctx.measureText(lockText).width + 92);
    drawRoundRect(ctx, (W - lockW) / 2, 444, lockW, 64, 32);
    ctx.fillStyle = "rgba(20, 26, 62, 0.62)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#F5F2FF";
    ctx.fillText(lockText, W / 2, 476, lockW - 44);

    // 5. Spruce Christmas Tree with ground shadow, layered foliage & warm fairy lights
    const cx = W / 2;
    // Soft snow shadow under tree
    ctx.fillStyle = "rgba(28, 52, 90, 0.2)";
    ctx.beginPath();
    ctx.ellipse(cx, 1485, 340, 38, 0, 0, Math.PI * 2);
    ctx.fill();

    // Trunk
    ctx.fillStyle = "#684532";
    ctx.fillRect(cx - 42, 1380, 84, 110);
    ctx.fillStyle = "rgba(48, 28, 18, 0.45)";
    ctx.fillRect(cx, 1380, 42, 110);

    // 5 Tiers (bottom to top for crisp layering + under-tier shadows)
    const tiers = [
      [1190, 1424, 422],
      [1040, 1292, 354],
      [885, 1126, 282],
      [735, 956, 208],
      [625, 796, 138],
    ];
    const treeGrad = ctx.createLinearGradient(0, 625, 0, 1424);
    treeGrad.addColorStop(0, "#5AA5C6");
    treeGrad.addColorStop(0.52, "#2E6F8E");
    treeGrad.addColorStop(1, "#18435D");
    tiers.forEach(([topY, botY, halfW], idx) => {
      if (idx > 0) {
        ctx.fillStyle = "rgba(14, 38, 58, 0.28)";
        ctx.beginPath();
        ctx.moveTo(cx, topY + 14);
        ctx.lineTo(cx + halfW, botY + 14);
        ctx.quadraticCurveTo(cx, botY + 60, cx - halfW, botY + 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = treeGrad;
      ctx.beginPath();
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx + halfW, botY);
      ctx.quadraticCurveTo(cx, botY + 46, cx - halfW, botY);
      ctx.closePath();
      ctx.fill();
      // Frosted snow edge highlight
      ctx.strokeStyle = "rgba(240, 248, 255, 0.76)";
      ctx.lineWidth = 10;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(cx - halfW * 0.85, botY - 22);
      ctx.quadraticCurveTo(cx, botY + 26, cx + halfW * 0.85, botY - 22);
      ctx.stroke();
    });

    // Warm fairy light bulbs draped across tiers
    const bulbRows = [
      [[cx - 95, 792], [cx, 814], [cx + 95, 792]],
      [[cx - 150, 952], [cx - 50, 976], [cx + 50, 976], [cx + 150, 952]],
      [[cx - 210, 1120], [cx - 80, 1148], [cx + 80, 1148], [cx + 210, 1120]],
      [[cx - 275, 1286], [cx - 110, 1318], [cx + 110, 1318], [cx + 275, 1286]],
    ];
    bulbRows.forEach((row) => {
      row.forEach(([bx, by]) => {
        const bGlow = ctx.createRadialGradient(bx, by, 2, bx, by, 18);
        bGlow.addColorStop(0, "rgba(255, 242, 180, 0.96)");
        bGlow.addColorStop(1, "rgba(255, 224, 130, 0)");
        ctx.fillStyle = bGlow;
        ctx.beginPath();
        ctx.arc(bx, by, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFF5C2";
        ctx.beginPath();
        ctx.arc(bx, by, 5.5, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    // Crystalline snowflake topper with warm halo
    const glow = ctx.createRadialGradient(cx, 585, 8, cx, 585, 118);
    glow.addColorStop(0, "rgba(255, 253, 240, 0.98)");
    glow.addColorStop(0.45, "rgba(255, 232, 168, 0.48)");
    glow.addColorStop(1, "rgba(200, 232, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, 585, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    for (let a = 0; a < 3; a++) {
      const ang = (a * Math.PI) / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.sin(ang) * 54, 585 - Math.cos(ang) * 54);
      ctx.lineTo(cx + Math.sin(ang) * 54, 585 + Math.cos(ang) * 54);
      ctx.stroke();
    }
    ctx.fillStyle = "#FFF7D6";
    ctx.beginPath();
    ctx.arc(cx, 585, 14, 0, Math.PI * 2);
    ctx.fill();

    // Hung ornaments on page 1 (or current page)
    const treeTop = 620;
    const treeH = 820;
    const treeW = 900;
    const treeLeft = (W - treeW) / 2;
    const pageStart = currentPage * SLOTS_PER_PAGE;
    const pageOrns = new Map();
    currentTree.ornaments.forEach((o) => {
      if (o.slot >= pageStart && o.slot < pageStart + SLOTS_PER_PAGE) {
        pageOrns.set(o.slot - pageStart, o);
      }
    });

    SLOT_COORDS.forEach((pt, idx) => {
      const ox = treeLeft + (pt.x / 100) * treeW;
      const oy = treeTop + (pt.y / 100) * treeH;
      const orn = pageOrns.get(idx);
      if (orn) {
        const meta = getOrnamentById(orn.ornamentType);
        // Subtle glow halo behind ornament
        const oGlow = ctx.createRadialGradient(ox, oy, 8, ox, oy, 52);
        oGlow.addColorStop(0, "rgba(255, 245, 210, 0.38)");
        oGlow.addColorStop(1, "rgba(255, 245, 210, 0)");
        ctx.fillStyle = oGlow;
        ctx.beginPath();
        ctx.arc(ox, oy, 52, 0, Math.PI * 2);
        ctx.fill();

        // Glossy ornament medallion
        ctx.beginPath();
        ctx.arc(ox, oy, 36, 0, Math.PI * 2);
        ctx.fillStyle = meta.color;
        ctx.fill();
        ctx.strokeStyle = "#FFF9E5";
        ctx.lineWidth = 4.5;
        ctx.stroke();

        // Specular highlight dot
        ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
        ctx.beginPath();
        ctx.ellipse(ox - 11, oy - 12, 10, 6, -0.5, 0, Math.PI * 2);
        ctx.fill();

        // Center star emblem
        ctx.fillStyle = "#FFFDF7";
        ctx.font = "700 28px sans-serif";
        ctx.fillText("✦", ox, oy + 2);

        // Sender pill for legibility
        const label = Array.from(orn.senderName).slice(0, 5).join("");
        ctx.font = "600 21px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
        const tagW = Math.min(132, Math.max(76, ctx.measureText(label).width + 26));
        drawRoundRect(ctx, ox - tagW / 2, oy + 42, tagW, 32, 16);
        ctx.fillStyle = "rgba(16, 22, 48, 0.78)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.fillStyle = "#FFFDF7";
        ctx.fillText(label, ox, oy + 58, tagW - 14);
      } else if (idx === 0 || idx === 3 || idx === 5) {
        // Dashed '+' invitation ring
        ctx.save();
        ctx.setLineDash([8, 8]);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.88)";
        ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(ox, oy, 32, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "700 38px sans-serif";
        ctx.fillText("+", ox, oy + 2);
      }
    });

    // Gift boxes at base
    const drawGift = (gx, gy, gw, gh, boxCol, ribCol) => {
      drawRoundRect(ctx, gx, gy, gw, gh, 10);
      ctx.fillStyle = boxCol;
      ctx.fill();
      ctx.fillStyle = ribCol;
      ctx.fillRect(gx + gw * 0.42, gy, gw * 0.16, gh);
      ctx.fillRect(gx, gy + gh * 0.4, gw, gh * 0.16);
    };
    drawGift(306, 1408, 96, 80, "#D14334", "#F9D976");
    drawGift(418, 1428, 82, 62, "#2E74B5", "#FFFFFF");
    drawGift(642, 1418, 88, 70, "#E39D3B", "#B82C25");

    // 6. Bottom Cream Rounded Share Card
    const cardX = 56;
    const cardY = 1560;
    const cardW = W - 112;
    const cardH = 290;
    ctx.save();
    ctx.shadowColor = "rgba(12, 16, 40, 0.34)";
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    drawRoundRect(ctx, cardX, cardY, cardW, cardH, 42);
    ctx.fillStyle = "#FBF6E8";
    ctx.fill();
    ctx.restore();

    // Real Offline QR Code on the left
    const shareUrl = getShareUrl(currentTree.code);
    if (window.ESMORANG_QR && typeof window.ESMORANG_QR.drawToCanvas === "function") {
      window.ESMORANG_QR.drawToCanvas(ctx, shareUrl, cardX + 42, cardY + 35, 220, {
        bg: "#FFFFFF",
        fg: "#1D243B",
        quiet: 2,
      });
    }

    // Text on the right of QR (clamped to prevent overflow for long owner names)
    const maxTextW = cardW - 340;
    ctx.textAlign = "left";
    ctx.fillStyle = "#2B2418";
    ctx.font = "700 46px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText(`给 ${ownerName} 挂个祝福`, cardX + 296, cardY + 102, maxTextW);
    ctx.fillStyle = "#7D6E52";
    ctx.font = "500 33px 'Plus Jakarta Sans', 'Noto Sans SC', sans-serif";
    ctx.fillText("留言先保密，到点才能拆开", cardX + 296, cardY + 168, maxTextW);
    ctx.fillStyle = "#9A7230";
    ctx.font = "600 27px 'JetBrains Mono', monospace";
    const hostLabel = backendMode === "remote" || STANDALONE_CFG ? "tree.esmorang.dev" : "esmorang.dev";
    ctx.fillText(`树号：${currentTree.code}  ·  ${hostLabel}`, cardX + 296, cardY + 230, maxTextW);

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

    try {
      const exported = await exportPosterAsset(elPosterCanvas, currentTree.code);
      if (renderSeq !== posterRenderSeq) {
        if (exported.objectUrl && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
          try { URL.revokeObjectURL(exported.objectUrl); } catch { /* ignore */ }
        }
        return null;
      }
      posterAsset = exported;
      if (elPosterImg) {
        elPosterImg.src = exported.previewUrl;
        elPosterImg.hidden = false;
        elPosterCanvas.hidden = true;
      }
      syncPosterSaveUi(exported);
      return exported;
    } catch {
      if (renderSeq !== posterRenderSeq) return null;
      elPosterCanvas.hidden = false;
      if (elPosterImg) elPosterImg.hidden = true;
      setPosterSaveTip("海报导出受限，请尝试截图保存或稍后重试", true);
      if (btnDownloadPoster) {
        btnDownloadPoster.disabled = false;
        btnDownloadPoster.textContent = "重试导出海报";
      }
      ui.showToast("海报导出失败，请重试或截图保存");
      return null;
    }
  }

  async function loadTree(code, options = {}) {
    const clean = String(code || "ESMO26").trim().toUpperCase();
    const passcodes = getSavedPasscodes();
    const ownerToken = passcodes[clean] || "";
    let res;
    try {
      res = await TREE_API_ADAPTER.getTree(clean, ownerToken);
    } catch {
      ui.showToast("网络请求失败，请稍后重试");
      return { ok: false, status: 0, message: "网络请求失败" };
    }
    if (!res.ok) {
      if (!options.silentError) {
        ui.showToast(res.message || "加载圣诞树失败");
      }
      return { ok: false, status: res.status || 0, message: res.message || "加载圣诞树失败" };
    }
    // Automatically clear stale cached ownerToken so repeated page loads never trip 429 rate limits
    if (ownerToken && !res.isOwner && !options.keepStaleToken) {
      savePasscode(clean, "");
    }
    const sameTree = Boolean(currentTree && currentTree.code === res.tree.code);
    currentCode = res.tree.code;
    currentTree = res.tree;
    currentUnlocked = Boolean(res.unlocked);
    currentIsOwner = Boolean(res.isOwner);
    if (Number.isInteger(options.targetPage) && options.targetPage >= 0) {
      currentPage = options.targetPage;
    } else if (!options.preservePage || !sameTree) {
      currentPage = 0;
    }
    recordRecentTree(currentTree);
    updateUrlParam(currentCode);
    renderTreeStage();
    syncManageModalState();
    return { ok: true, status: 200, isOwner: currentIsOwner };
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

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    document.querySelectorAll(".modal-backdrop:not([hidden])").forEach((m) => {
      m.hidden = true;
    });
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
      if (!currentTree || isSubmittingHang) return;
      const msg = (elHangMessage ? elHangMessage.value : "").trim();
      if (!msg) {
        ui.showToast("请先写下你的祝福语");
        return;
      }
      const anonymous = Boolean(elHangAnon && elHangAnon.checked);
      const senderName = anonymous ? "神秘圣诞老人" : ((elHangSender ? elHangSender.value : "").trim() || "热心好友");
      const privateToOwner = Boolean(elHangPrivate && elHangPrivate.checked);

      const submittedSlot = pendingSlotIndex;
      const submitBtn = document.getElementById("btn-submit-hang");
      isSubmittingHang = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "正在挂上圣诞树…";
      }
      try {
        const res = await TREE_API_ADAPTER.addOrnament(currentCode, {
          slot: submittedSlot,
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
        const placedSlot = Number.isInteger(res.slot)
          ? res.slot
          : res.ornament && Number.isInteger(res.ornament.slot)
            ? res.ornament.slot
            : submittedSlot;
        const targetPage = Number.isInteger(placedSlot) && placedSlot >= 0
          ? Math.floor(placedSlot / SLOTS_PER_PAGE)
          : currentPage;
        pendingSlotIndex = null;
        elHangForm.reset();
        if (elHangCharCount) elHangCharCount.textContent = "0";
        if (elHangSender) elHangSender.disabled = false;
        closeModal("modal-hang");
        await loadTree(currentCode, { targetPage });
        ui.showToast("祝福已封存并挂上圣诞树！");
      } catch {
        ui.showToast("网络请求失败，请稍后重试");
      } finally {
        isSubmittingHang = false;
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "封存并挂上圣诞树";
        }
      }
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
        ? "立刻种下圣诞树"
        : "验证认证码后种树";
    }
    if (elTreeInviteStatus) {
      elTreeInviteStatus.classList.toggle("is-verified", unlocked);
    }
  }

  function showRecoveredTree(treeCode, treeUrl, msg) {
    const safeUrl = isSafeTreeUrl(treeUrl) ? treeUrl : getShareUrl(treeCode);
    recoveredTreeInfo = { code: treeCode, url: safeUrl };
    if (elTreeRecoveredMsg) elTreeRecoveredMsg.textContent = msg || "上次创建的圣诞树：";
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
            elTreeInviteStatus.textContent = res.message || "该认证码已使用，下方为上次创建的链接。";
          }
          showRecoveredTree(res.treeCode, res.treeUrl, "上次创建的圣诞树：");
          updateCreateGateUI();
          ui.showToast("已为你找回上次创建的圣诞树链接");
          return;
        }
        verifiedInviteCode = raw;
        verifiedInviteToken = res.verifyToken || "";
        verifiedInviteReusable = Boolean(res.reusable);
        if (elTreeRecoveredBox) elTreeRecoveredBox.hidden = true;
        if (elTreeInviteStatus) {
          elTreeInviteStatus.textContent = res.message || "验证通过，填写下方信息即可种树。";
        }
        updateCreateGateUI();
        ui.showToast("验证通过，可以种树啦");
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

  function syncCreateAvatarFallback() {
    if (createAvatarDataUrl) return;
    renderAvatarInto(elCreateAvatarPreview, "", getFirstGrapheme(elCreateOwnerName?.value, "🎄"));
  }

  if (elCreateOwnerName) {
    elCreateOwnerName.addEventListener("input", syncCreateAvatarFallback);
    syncCreateAvatarFallback();
  }

  if (elCreateAvatarFile) {
    elCreateAvatarFile.addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        createAvatarDataUrl = await compressAvatarFile(file);
        renderAvatarInto(elCreateAvatarPreview, createAvatarDataUrl, getFirstGrapheme(elCreateOwnerName?.value, "🎄"));
        if (btnClearCreateAvatar) btnClearCreateAvatar.hidden = false;
        if (elCreateAvatarHint) elCreateAvatarHint.textContent = `已加载头像：${file.name}`;
      } catch (err) {
        createAvatarDataUrl = "";
        elCreateAvatarFile.value = "";
        syncCreateAvatarFallback();
        ui.showToast(err.message || "头像处理失败");
      }
    });
  }

  if (btnClearCreateAvatar) {
    btnClearCreateAvatar.addEventListener("click", () => {
      createAvatarDataUrl = "";
      if (elCreateAvatarFile) elCreateAvatarFile.value = "";
      btnClearCreateAvatar.hidden = true;
      if (elCreateAvatarHint) elCreateAvatarHint.textContent = "不上传则默认使用昵称首字作为头像";
      syncCreateAvatarFallback();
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
        ui.showToast("请先在第 1 步验证认证码");
        return;
      }
      const ownerName = (elCreateOwnerName?.value || "").trim();
      if (!ownerName) return;
      const ownerAvatar = getFirstGrapheme(ownerName);
      const title = (document.getElementById("create-title")?.value || "").trim() || "来给我的圣诞树挂个祝福吧";
      const theme = document.getElementById("create-theme")?.value || "twilight-lake";
      const allowAnonymous = Boolean(document.getElementById("create-allow-anon")?.checked);
      const preset = elCreateUnlockPreset ? elCreateUnlockPreset.value : "eve20";

      let unlockAt = defaultChristmasEveIso();
      if (preset === "xmas00") {
        unlockAt = defaultChristmasDayIso();
      } else if (preset === "now") {
        unlockAt = new Date(Date.now() - 60000).toISOString();
      } else if (preset === "custom") {
        const rawCustom = elCreateCustomInput ? elCreateCustomInput.value : "";
        const customDate = rawCustom ? new Date(rawCustom) : null;
        if (!customDate || Number.isNaN(customDate.getTime())) {
          ui.showToast("请选择有效的自定义拆开时间");
          if (elCreateCustomInput) elCreateCustomInput.focus();
          return;
        }
        unlockAt = customDate.toISOString();
      }

      if (btnSubmitCreate) {
        btnSubmitCreate.disabled = true;
        btnSubmitCreate.textContent = "正在种树…";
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
            showRecoveredTree(res.treeCode, res.treeUrl, "该认证码已使用，上次创建的链接：");
            verifiedInviteCode = "";
            verifiedInviteToken = "";
            verifiedInviteReusable = false;
          }
          updateCreateGateUI();
          ui.showToast(res.message || "种树失败，请稍后重试");
          return;
        }
        savePasscode(res.code, res.ownerToken);
        const deliveredUrl = isSafeTreeUrl(res.treeUrl) ? res.treeUrl : getShareUrl(res.code);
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
            elTreeInviteStatus.textContent = "圣诞树已种好，如需再种请更换认证码。";
          }
        }
        updateCreateGateUI();
        ui.showToast("圣诞树已种好！");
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
      openModal("modal-poster");
      await renderSharePoster();
    });
  }

  if (btnDownloadPoster && elPosterCanvas) {
    btnDownloadPoster.addEventListener("click", async () => {
      if (isSavingPoster) return;
      const platform = detectPosterPlatform(window.navigator);
      if (!posterAsset || posterAsset.code !== currentCode) {
        const rebuilt = await renderSharePoster();
        if (!rebuilt) return;
        if (platform.isIOS) {
          ui.showToast("海报已就绪，请再次点击保存或长按上方海报");
          return;
        }
      }
      isSavingPoster = true;
      try {
        await savePosterImage({
          asset: posterAsset,
          platform,
          nav: window.navigator,
          doc: document,
          onToast: ui.showToast,
          onEmphasizeTip: (msg) => setPosterSaveTip(msg, true),
        });
      } finally {
        isSavingPoster = false;
      }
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
      const authBtn = elManageAuthForm.querySelector('button[type="submit"]');
      if (authBtn) authBtn.disabled = true;
      try {
        savePasscode(currentCode, pass);
        const result = await loadTree(currentCode, { preservePage: true, silentError: true });
        if (result.ok && currentIsOwner) {
          ui.showToast("树主身份验证成功！");
        } else {
          savePasscode(currentCode, "");
          if (result.status === 429) {
            ui.showToast(result.message || "口令尝试过于频繁，请 10 分钟后再试");
          } else if (!result.ok) {
            ui.showToast(result.message || "验证失败，请稍后重试");
          } else {
            ui.showToast("管理口令不匹配，请核对后重试");
          }
        }
      } finally {
        if (authBtn) authBtn.disabled = false;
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
      if (unlockRaw) {
        const unlockDate = new Date(unlockRaw);
        if (Number.isNaN(unlockDate.getTime())) {
          ui.showToast("拆开时间格式无效，请重新选择");
          return;
        }
        patch.unlockAt = unlockDate.toISOString();
      }
      if (manageAvatarDataUrl !== null) patch.ownerAvatarDataUrl = manageAvatarDataUrl;
      const saveBtn = elManageSettingsForm.querySelector('button[type="submit"]');
      if (saveBtn) saveBtn.disabled = true;
      try {
        const res = await TREE_API_ADAPTER.updateTree(currentCode, patch, token);
        if (!res.ok) {
          ui.showToast(res.message || "保存设置失败");
          return;
        }
        closeModal("modal-manage");
        await loadTree(currentCode, { preservePage: true });
        ui.showToast("圣诞树设置已更新");
      } catch {
        ui.showToast("网络请求失败，请稍后重试");
      } finally {
        if (saveBtn) saveBtn.disabled = false;
      }
    });
  }

  const btnLogoutOwner = document.getElementById("btn-logout-owner");
  if (btnLogoutOwner) {
    btnLogoutOwner.addEventListener("click", async () => {
      savePasscode(currentCode, "");
      closeModal("modal-manage");
      await loadTree(currentCode, { preservePage: true });
      ui.showToast("已退出树主管理态");
    });
  }

  if (elOwnerReplyForm) {
    elOwnerReplyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!viewingOrnamentId) return;
      const targetOrn = currentTree && (currentTree.ornaments || []).find((o) => o.id === viewingOrnamentId);
      if (targetOrn && targetOrn.sealed) {
        ui.showToast("尚未到拆开时间，拆开后即可回复祝福");
        return;
      }
      const reply = (elOwnerReplyInput ? elOwnerReplyInput.value : "").trim();
      const token = getSavedPasscodes()[currentCode] || "";
      const replyBtn = elOwnerReplyForm.querySelector('button[type="submit"]');
      if (replyBtn) replyBtn.disabled = true;
      try {
        const res = await TREE_API_ADAPTER.replyOrnament(currentCode, viewingOrnamentId, reply, token);
        if (!res.ok) {
          ui.showToast(res.message || "保存回复失败");
          return;
        }
        await loadTree(currentCode, { preservePage: true });
        openViewModal(viewingOrnamentId);
        ui.showToast("树主回复已保存");
      } catch {
        ui.showToast("网络请求失败，请稍后重试");
      } finally {
        if (replyBtn) replyBtn.disabled = false;
      }
    });
  }

  if (btnDeleteOrnament) {
    btnDeleteOrnament.addEventListener("click", async () => {
      if (!viewingOrnamentId) return;
      if (!window.confirm("确认永久移除这个挂件祝福？移除后无法恢复。")) return;
      const token = getSavedPasscodes()[currentCode] || "";
      btnDeleteOrnament.disabled = true;
      try {
        const res = await TREE_API_ADAPTER.deleteOrnament(currentCode, viewingOrnamentId, token);
        if (!res.ok) {
          ui.showToast(res.message || "移除失败");
          return;
        }
        closeModal("modal-view");
        await loadTree(currentCode, { preservePage: true });
        ui.showToast("已移除该挂件");
      } catch {
        ui.showToast("网络请求失败，请稍后重试");
      } finally {
        btnDeleteOrnament.disabled = false;
      }
    });
  }

  const lookupForm = document.getElementById("tree-lookup-form");
  const lookupInput = document.getElementById("tree-lookup-input");
  if (lookupForm && lookupInput) {
    lookupForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const target = lookupInput.value.trim().toUpperCase();
      if (!target) {
        ui.showToast("请输入树号");
        return;
      }
      const result = await loadTree(target);
      if (result.ok) {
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
      await loadTree(currentCode, { preservePage: true });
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
        elModePill.textContent = "🟢 在线模式";
        elModePill.className = "mode-pill is-online";
      } else {
        elModePill.textContent = "🟡 本地演示";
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
    if (!loaded.ok && !STANDALONE_CFG && initialCode !== "ESMO26") {
      await loadTree("ESMO26");
    }

    clearInterval(countdownTimer);
    countdownTimer = setInterval(updateCountdownDisplay, 1000);
  }

  init();
})();

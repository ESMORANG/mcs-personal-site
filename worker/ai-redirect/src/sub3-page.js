import { SHARED_STYLES } from "./styles.js";

const BRAND_MARK_SVG = `<svg width="26" height="26" viewBox="0 0 100 100" fill="none" aria-hidden="true">
  <defs>
    <path id="esmoMarkSub3" d="M 33 43 C 44 43.8 55 43.5 64 42 C 73 40.4 75 30 69 22.5 C 63.5 15.8 52.5 17 52 28 C 51.5 39.5 53 52 51 63.5 C 48.5 76.5 36.5 83.5 25.5 80 C 16.5 77 16 64 25.5 60.2 C 36 56 46.5 63.2 58.5 69.2 C 68.5 74.2 77.5 78.2 86.5 78.5" />
  </defs>
  <use href="#esmoMarkSub3" transform="translate(-2.2, -1.1)" stroke="currentColor" stroke-width="13.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.22" />
  <use href="#esmoMarkSub3" transform="translate(-1.0, -0.4)" stroke="currentColor" stroke-width="9.0" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" />
  <use href="#esmoMarkSub3" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

const THEME_ICON_SVG = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4"/><path d="M8 2a6 6 0 0 1 0 12V2z" fill="currentColor"/></svg>`;

const PAUSE_ICON_SVG = `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/><rect x="9.2" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/></svg>`;

const FAVICON_DATA_URI = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23F6F5F0' stroke='%23DEDCD3' stroke-width='2'/%3E%3Ctext x='50%25' y='54%25' text-anchor='middle' dominant-baseline='middle' font-family='Georgia,serif' font-size='34' font-weight='700' fill='%231E4D8C'%3EE%3C/text%3E%3C/svg%3E";

const CLIENT_SCRIPT = `
(function () {
  var STORAGE_KEY = "esmo_sub3_tracked_orders_v1";
  var NOTIFY_PREF_KEY = "esmo_sub3_notify_enabled_v1";
  var SOUND_PREF_KEY = "esmo_sub3_sound_enabled_v1";
  var POLL_INTERVAL_SEC = 8;
  var HIDDEN_POLL_INTERVAL_SEC = 16;
  var BATCH_DELAY_MS = 4200;
  var BATCH_PRECHECK_TTL_MS = 60000;
  var BATCH_PRECHECK_MAX_UNIQUE_CARDS = 35;
  var DEFAULT_DOC_TITLE = "Gemini Advanced 三个月会员代开 | ESMORANG AI 自助核销中心";

  function loadBoolPref(key, fallback) {
    try {
      var val = localStorage.getItem(key);
      if (val === "1") return true;
      if (val === "0") return false;
      return fallback;
    } catch (e) {
      return fallback;
    }
  }

  function saveBoolPref(key, val) {
    try {
      localStorage.setItem(key, val ? "1" : "0");
    } catch (e) {}
  }

  var state = {
    mode: "single",
    singleBackup: false,
    batchBackup: false,
    channelEnabled: true,
    maintenanceMode: false,
    lastAnnouncement: "",
    tracked: loadTracked(),
    ordersMap: {},
    channelQueue: {
      waiting: null,
      processing: null,
      maintenance: false,
      ordersPaused: false,
      maintEta: null
    },
    stats: {
      activeCount: null,
      successCount: null,
      failedCount: null,
      totalCount: null,
      realPassRate: null,
      avgDurationSec: null,
      updatedAt: null
    },
    windowStats: {
      passRate: null,
      updatedAt: null
    },
    telemetryLoaded: false,
    telemetrySyncedAt: null,
    lastSyncedAt: null,
    searchMode: false,
    searchQuery: "",
    searchResults: [],
    cardSummary: null,
    pollCountdown: POLL_INTERVAL_SEC,
    hiddenPollTick: 0,
    singleSubmitting: false,
    batchRunning: false,
    batchPrechecking: false,
    batchStopRequested: false,
    batchPrecheckCache: null,
    tickerIdx: 0,
    tickerMessages: ["正在同步通道实时状态与统计数据..."],
    checkSeq: 0,
    querySeq: 0,
    pollSeq: 0,
    pollInFlight: false,
    knownOrderStatuses: {},
    notifiedOrderKeys: {},
    refundVerifiedOrderIds: {},
    notifyEnabled: loadBoolPref(NOTIFY_PREF_KEY, true),
    soundEnabled: loadBoolPref(SOUND_PREF_KEY, false),
    titleFlashTimer: null,
    titleFlashText: "",
    titleFlashOn: false
  };

  var DEFAULT_SINGLE_SUBMIT_TEXT = "核销卡密 · 提交 3 个月代开";
  var DEFAULT_BATCH_SUBMIT_TEXT = "批量核销 · 提交 3 个月代开";
  var MAINTENANCE_SUBMIT_TEXT = "通道维护中，请稍后再试";
  var DEFAULT_ANNOUNCE_TITLE = "24 小时自动排队代开，未开通成功自动退回额度";
  var DEFAULT_ANNOUNCE_BODY = "提交前请确认：关闭 Google 付款资料、退出所有家庭群组、账号位于支持地区且已完成年龄验证，并填写 32 位 2FA 密钥（非 6 位验证码），优先使用可信老号。\\n排队期间请勿修改密码或手动登录；未成功开通或排队中主动取消均自动全额退回卡密额度。";
  var SVG_PAUSE = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/><rect x="9.2" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/></svg>';
  var SVG_MAINT = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8v3.6M8 10.6v.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  function $(id) { return document.getElementById(id); }

  function loadTracked() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr
        .filter(function (item) {
          return item && (typeof item.id === "string" || typeof item.id === "number") && String(item.id).trim();
        })
        .map(function (item) {
          return {
            id: String(item.id).trim(),
            cardCode: typeof item.cardCode === "string" ? item.cardCode : "",
            orderNo: typeof item.orderNo === "string" ? item.orderNo : "",
            email: typeof item.email === "string" ? item.email : ""
          };
        })
        .slice(0, 40);
    } catch (e) {
      return [];
    }
  }

  function saveTracked() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tracked.slice(0, 40)));
    } catch (e) {}
  }

  function normalizeOrderId(id) {
    if (id == null) return "";
    return String(id).trim();
  }

  function resolveTaskId(order) {
    if (!order || typeof order !== "object") return "";
    var raw = order.taskId;
    return raw != null && String(raw).trim() ? String(raw).trim() : "";
  }

  function rememberOrder(order, cardCode) {
    var oid = order ? normalizeOrderId(order.id) : "";
    if (!oid) return;
    var normalized = Object.assign({}, order, { id: oid });
    state.ordersMap[oid] = Object.assign({}, state.ordersMap[oid] || {}, normalized);
    state.knownOrderStatuses[oid] = normalizeOrderStatus(normalized.status, normalized.message, normalized.uncertain);
    var idx = state.tracked.findIndex(function (t) { return normalizeOrderId(t.id) === oid; });
    var entry = {
      id: oid,
      cardCode: cardCode || normalized.cardCode || (idx >= 0 ? state.tracked[idx].cardCode : ""),
      orderNo: normalized.orderNo || "",
      email: normalized.email || ""
    };
    if (idx >= 0) {
      state.tracked.splice(idx, 1);
    }
    state.tracked.unshift(entry);
    state.tracked = state.tracked.slice(0, 40);
    saveTracked();
  }

  function getStoredCardCode(order) {
    var oid = order ? normalizeOrderId(order.id) : "";
    var found = state.tracked.find(function (t) { return normalizeOrderId(t.id) === oid; });
    if (found && found.cardCode && found.cardCode.indexOf("*") === -1) return found.cardCode;
    if (order && order.cardCode && order.cardCode.indexOf("*") === -1) return order.cardCode;
    if (state.cardSummary && state.cardSummary.code && state.cardSummary.code.indexOf("*") === -1) {
      if (state.searchMode && state.searchQuery === state.cardSummary.code) {
        return state.cardSummary.code;
      }
    }
    return found ? found.cardCode : (order && order.cardCode ? order.cardCode : "");
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatNumber(n) {
    var num = Number(n);
    if (!Number.isFinite(num)) return "--";
    return num.toLocaleString("en-US");
  }

  function formatAvgDuration(sec) {
    var num = Number(sec);
    if (!Number.isFinite(num) || num <= 0) return "--";
    var totalSec = Math.round(num);
    if (totalSec < 60) return "约 " + totalSec + " 秒";
    var totalMin = Math.round(totalSec / 60);
    if (totalMin < 60) return "约 " + totalMin + " 分钟";
    var hours = Math.floor(totalMin / 60);
    var remMin = totalMin % 60;
    return remMin > 0 ? "约 " + hours + " 小时 " + remMin + " 分" : "约 " + hours + " 小时";
  }

  function setAlert(el, type, msg) {
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      el.className = "alert-box";
      return;
    }
    el.hidden = false;
    el.className = "alert-box " + type;
    el.textContent = msg;
  }

  function setCardStatus(type, msg) {
    var el = $("cardCheckStatus");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
      el.className = "card-status";
      return;
    }
    el.hidden = false;
    el.className = "card-status " + type;
    el.textContent = msg;
  }

  function normalizeSecret(val) {
    return String(val || "").replace(/\\s+/g, "").toUpperCase();
  }

  function normalizeBackupCode(val) {
    return String(val || "").replace(/[\\s-]+/g, "");
  }

  function buildSingleTwofa() {
    if (!state.singleBackup) {
      var secret = normalizeSecret($("singleTwofa").value);
      if (/^\\d{6}$/.test(secret)) {
        return { error: "检测到 6 位动态验证码：请填写 16～32 位 2FA 密钥，或打开「改用备用验证码」。" };
      }
      if (secret.length < 16) {
        return { error: "2FA 密钥长度不足：请填写 16～32 位身份验证器密钥（非 6 位动态码）。" };
      }
      return { value: secret };
    }
    var codes = [
      normalizeBackupCode($("backupCode1").value),
      normalizeBackupCode($("backupCode2").value),
      normalizeBackupCode($("backupCode3").value)
    ].filter(Boolean);
    if (codes.length < 2) {
      return { error: "请至少填写 2 个未使用的 8 位数字备用验证码。" };
    }
    for (var i = 0; i < codes.length; i++) {
      if (!/^\\d{8}$/.test(codes[i])) {
        return { error: "第 " + (i + 1) + " 个备用码格式不正确：每个备用码应为 8 位数字。" };
      }
    }
    return { value: codes.join("/") };
  }

  async function apiJson(url, options) {
    var res = await fetch(url, options || {});
    var data;
    try {
      data = await res.json();
    } catch (e) {
      throw new Error("服务响应格式异常（HTTP " + res.status + "）");
    }
    return { ok: res.ok, status: res.status, data: data };
  }

  function getCardQuotaNumbers(card) {
    if (!card || typeof card !== "object") {
      return { maxUses: 0, usedCount: 0, remainingUses: 0 };
    }
    var maxUses = Number.isFinite(Number(card.maxUses)) ? Number(card.maxUses) : 0;
    var usedCount = Number.isFinite(Number(card.usedCount)) ? Number(card.usedCount) : 0;
    var rem = card.remainingUses != null && Number.isFinite(Number(card.remainingUses))
      ? Number(card.remainingUses)
      : Math.max(0, maxUses - usedCount);
    if (maxUses <= 0 && (usedCount > 0 || rem > 0)) {
      maxUses = usedCount + rem;
    }
    return { maxUses: maxUses, usedCount: usedCount, remainingUses: rem };
  }

  /* Completion notification helpers: Notification API + title flashing + optional Web Audio chime */
  function getNotificationPermission() {
    if (typeof Notification === "undefined") return "unsupported";
    return Notification.permission || "default";
  }

  function playNotificationChime(normStatus) {
    if (!state.soundEnabled) return;
    try {
      var AudioCtx = (typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext)) || null;
      if (!AudioCtx) return;
      var ctx = new AudioCtx();
      var now = ctx.currentTime;
      var notes = normStatus === "Success" ? [587.33, 880] : [523.25, 392];
      notes.forEach(function (freq, idx) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now + idx * 0.14);
        gain.gain.setValueAtTime(0.001, now + idx * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.09, now + idx * 0.14 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.14);
        osc.stop(now + idx * 0.14 + 0.18);
      });
      setTimeout(function () {
        try { if (ctx && typeof ctx.close === "function") ctx.close(); } catch (e) {}
      }, 600);
    } catch (e) {}
  }

  function stopTitleFlash() {
    if (state.titleFlashTimer) {
      clearInterval(state.titleFlashTimer);
      state.titleFlashTimer = null;
    }
    state.titleFlashText = "";
    state.titleFlashOn = false;
    if (typeof document !== "undefined" && document.title !== DEFAULT_DOC_TITLE) {
      document.title = DEFAULT_DOC_TITLE;
    }
  }

  function startTitleFlash(prefixText) {
    stopTitleFlash();
    state.titleFlashText = prefixText;
    state.titleFlashOn = true;
    if (typeof document !== "undefined") {
      document.title = prefixText;
    }
    state.titleFlashTimer = setInterval(function () {
      state.titleFlashOn = !state.titleFlashOn;
      if (typeof document !== "undefined") {
        document.title = state.titleFlashOn ? state.titleFlashText : DEFAULT_DOC_TITLE;
      }
    }, 1000);
  }

  function showNotifyEventBanner(normStatus, text) {
    var banner = $("notifyEventBanner");
    var msgEl = $("notifyEventText");
    if (!banner || !msgEl) return;
    banner.hidden = false;
    banner.className = "notify-event-banner " + (normStatus === "Success" ? "is-ok" : "is-err");
    msgEl.textContent = text;
  }

  function syncNotificationUi() {
    var statusEl = $("notifyStatusText");
    var toggleBtn = $("notifyToggleBtn");
    var soundBtn = $("soundToggleBtn");
    var perm = getNotificationPermission();

    if (soundBtn) {
      soundBtn.textContent = state.soundEnabled ? "提示音：开" : "提示音：关";
      soundBtn.classList.toggle("is-active", state.soundEnabled);
      soundBtn.setAttribute("aria-pressed", String(state.soundEnabled));
    }
    if (!statusEl || !toggleBtn) return;

    if (perm === "unsupported") {
      statusEl.textContent = "完成提醒：当前浏览器不支持桌面通知，订单结单时仍将自动闪烁标签页标题提醒。";
      toggleBtn.hidden = true;
    } else if (perm === "denied") {
      statusEl.textContent = "完成提醒：桌面通知已被浏览器拦截，仍会自动闪烁标题；如需弹窗请在地址栏权限中重新允许。";
      toggleBtn.hidden = false;
      toggleBtn.textContent = "已拦截（标题提醒可用）";
      toggleBtn.classList.remove("is-active");
    } else if (perm === "granted") {
      toggleBtn.hidden = false;
      if (state.notifyEnabled) {
        statusEl.textContent = "完成提醒已开启：订单成功、失败或取消时将发送桌面通知并闪烁标签页标题。";
        toggleBtn.textContent = "桌面通知：开";
        toggleBtn.classList.add("is-active");
      } else {
        statusEl.textContent = "桌面通知已暂停，仍会在订单结单时闪烁标签页标题；可随时重新开启。";
        toggleBtn.textContent = "桌面通知：关";
        toggleBtn.classList.remove("is-active");
      }
    } else {
      toggleBtn.hidden = false;
      statusEl.textContent = "排队期间可切换标签页：授权后订单结单将推送桌面通知，不授权仍会自动闪烁标题提醒。";
      toggleBtn.textContent = "开启完成提醒";
      toggleBtn.classList.remove("is-active");
    }
  }

  function triggerCompletionAlert(order, normStatus) {
    var oid = normalizeOrderId(order && order.id);
    var dedupKey = oid + ":" + normStatus;
    if (oid && state.notifiedOrderKeys[dedupKey]) return;
    if (oid) state.notifiedOrderKeys[dedupKey] = true;

    var label = (order && (order.email || order.orderNo || oid)) || "代开订单";
    var isRefunded = order && (Number(order.refunded) === 1 || order.refunded === true);
    var titlePrefix = normStatus === "Success"
      ? "[开通成功] " + label
      : (normStatus === "Cancelled" ? "[订单已取消] " + label : "[开通失败] " + label);
    var bodyText = normStatus === "Success"
      ? label + " 已成功开通 3 个月 Gemini Advanced" + (order && order.subExpiry ? "（到期 " + order.subExpiry + "）" : "") + "。"
      : (normStatus === "Cancelled"
        ? label + " 已取消排队" + (isRefunded ? "，卡密额度已退回。" : "。")
        : label + " 未能开通成功" + (isRefunded ? "，卡密额度已自动退回。" : "，请查看报错排查。"));

    startTitleFlash(titlePrefix + " - ESMORANG");
    showNotifyEventBanner(normStatus, titlePrefix + " · " + bodyText);
    playNotificationChime(normStatus);

    if (getNotificationPermission() === "granted" && state.notifyEnabled) {
      try {
        var notif = new Notification(titlePrefix, {
          body: bodyText,
          tag: "esmo-sub3-" + (oid || "order")
        });
        if (typeof notif.addEventListener === "function") {
          notif.addEventListener("click", function () {
            try { window.focus(); } catch (e) {}
            stopTitleFlash();
            if (typeof notif.close === "function") notif.close();
          });
        }
      } catch (e) {}
    }
  }

  function processOrderTransitions(orders) {
    if (!Array.isArray(orders)) return;
    var cardsToRecheck = {};
    orders.forEach(function (o) {
      var oid = o ? normalizeOrderId(o.id) : "";
      if (!oid) return;
      var norm = normalizeOrderStatus(o.status, o.message, o.uncertain);
      var prev = state.knownOrderStatuses[oid];
      state.knownOrderStatuses[oid] = norm;
      var isTerminal = norm === "Success" || norm === "Failed" || norm === "Cancelled";
      if (prev && isActiveStatus(prev) && isTerminal) {
        triggerCompletionAlert(o, norm);
        var isRefunded = Number(o.refunded) === 1 || o.refunded === true;
        if ((norm === "Failed" || norm === "Cancelled") && isRefunded && !state.refundVerifiedOrderIds[oid]) {
          state.refundVerifiedOrderIds[oid] = true;
          var fullCard = getStoredCardCode(o);
          if (fullCard && fullCard.indexOf("*") === -1 && fullCard.length >= 4) {
            cardsToRecheck[fullCard] = norm === "Cancelled" ? "cancel" : "refund";
          }
        }
      }
    });
    Object.keys(cardsToRecheck).slice(0, 3).forEach(function (code) {
      recheckCardBalance(code, cardsToRecheck[code]);
    });
  }

  var notifyToggleBtn = $("notifyToggleBtn");
  if (notifyToggleBtn) {
    notifyToggleBtn.addEventListener("click", async function () {
      var perm = getNotificationPermission();
      if (perm === "unsupported") {
        syncNotificationUi();
        return;
      }
      if (perm === "denied") {
        syncNotificationUi();
        return;
      }
      if (perm === "granted") {
        state.notifyEnabled = !state.notifyEnabled;
        saveBoolPref(NOTIFY_PREF_KEY, state.notifyEnabled);
        syncNotificationUi();
        return;
      }
      try {
        var result = await Notification.requestPermission();
        if (result === "granted") {
          state.notifyEnabled = true;
          saveBoolPref(NOTIFY_PREF_KEY, true);
        }
      } catch (e) {}
      syncNotificationUi();
    });
  }

  var soundToggleBtn = $("soundToggleBtn");
  if (soundToggleBtn) {
    soundToggleBtn.addEventListener("click", function () {
      state.soundEnabled = !state.soundEnabled;
      saveBoolPref(SOUND_PREF_KEY, state.soundEnabled);
      syncNotificationUi();
      if (state.soundEnabled) {
        playNotificationChime("Success");
      }
    });
  }

  var dismissNotifyBtn = $("dismissNotifyBannerBtn");
  if (dismissNotifyBtn) {
    dismissNotifyBtn.addEventListener("click", function () {
      var banner = $("notifyEventBanner");
      if (banner) banner.hidden = true;
      stopTitleFlash();
    });
  }

  if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) {
        stopTitleFlash();
      }
    });
  }
  if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
    window.addEventListener("focus", function () {
      stopTitleFlash();
    });
  }

  /* Theme toggle */
  $("themeToggle").addEventListener("click", function () {
    var root = document.documentElement;
    var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
    if (next === "dark") {
      root.setAttribute("data-theme", "dark");
    } else {
      root.removeAttribute("data-theme");
    }
    try { localStorage.setItem("esmo_sub3_theme", next); } catch (e) {}
  });

  /* Checklist accordion */
  $("checklistToggle").addEventListener("click", function () {
    var body = $("checklistBody");
    var expanded = !body.hidden;
    body.hidden = expanded;
    this.setAttribute("aria-expanded", String(!expanded));
    this.textContent = expanded ? "展开清单" : "收起清单";
  });

  /* Single / Batch tabs */
  function setMode(mode) {
    state.mode = mode;
    $("tabSingle").classList.toggle("active", mode === "single");
    $("tabBatch").classList.toggle("active", mode === "batch");
    $("singleFormWrap").hidden = mode !== "single";
    $("batchFormWrap").hidden = mode !== "batch";
    var helperEl = $("modeHelper");
    if (helperEl) {
      helperEl.textContent = mode === "single"
        ? "单账号快速提交"
        : "支持 1 张多次卡或 1 对 1 多卡";
    }
  }
  $("tabSingle").addEventListener("click", function () { setMode("single"); });
  $("tabBatch").addEventListener("click", function () { setMode("batch"); });

  /* Password visibility */
  $("togglePwdBtn").addEventListener("click", function () {
    var input = $("singlePassword");
    var show = input.type === "password";
    input.type = show ? "text" : "password";
    this.textContent = show ? "隐藏" : "显示";
  });

  /* Paste card key */
  $("pasteCardBtn").addEventListener("click", async function () {
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        var text = (await navigator.clipboard.readText()).trim();
        if (text) {
          $("singleCardCode").value = text;
          checkCardKey(text);
          return;
        }
      }
      $("singleCardCode").focus();
      setCardStatus("err", "浏览器未授予剪贴板读取权限，请手动粘贴卡密。");
    } catch (e) {
      $("singleCardCode").focus();
      setCardStatus("err", "无法读取剪贴板，请直接粘贴到输入框。");
    }
  });

  /* Card pre-check */
  async function checkCardKey(code) {
    var trimmed = String(code || "").trim();
    if (!trimmed) {
      setCardStatus("", "");
      return null;
    }
    var mySeq = ++state.checkSeq;
    var btn = $("checkCardBtn");
    btn.disabled = true;
    btn.textContent = "检测中...";
    try {
      var res = await apiJson("/api/orders?checkCard=" + encodeURIComponent(trimmed) + "&channel=sub3");
      if (mySeq !== state.checkSeq) return null;
      var d = res.data || {};
      if (d.valid && d.card) {
        var q = getCardQuotaNumbers(d.card);
        var msg = neutralizeChannelCopy("卡密有效 · 剩余 " + q.remainingUses + " / " + q.maxUses + " 次（已用 " + q.usedCount + " 次" + (d.card.status ? " · " + d.card.status : "") + "）");
        setCardStatus(q.remainingUses > 0 ? "ok" : "err", q.remainingUses > 0 ? msg : "卡密剩余次数为 0（已用 " + q.usedCount + " / " + q.maxUses + " 次），已用尽");
        return d;
      }
      setCardStatus("err", neutralizeChannelCopy(d.message || d.error || "卡密无效或不属于 3 个月代开通道"));
      return d;
    } catch (err) {
      if (mySeq !== state.checkSeq) return null;
      setCardStatus("err", neutralizeChannelCopy(err.message || "卡密预检失败，请稍后重试"));
      return null;
    } finally {
      if (mySeq === state.checkSeq) {
        btn.disabled = false;
        btn.textContent = "预检卡密";
      }
    }
  }

  async function recheckCardBalance(cardCode, reason) {
    var trimmed = String(cardCode || "").trim();
    if (!trimmed || trimmed.length < 4 || trimmed.indexOf("*") !== -1) return null;
    try {
      var res = await apiJson("/api/orders?checkCard=" + encodeURIComponent(trimmed) + "&channel=sub3");
      var d = res.data || {};
      if (res.ok && d.valid && d.card) {
        var q = getCardQuotaNumbers(d.card);
        var prefix = "余额已复查";
        if (reason === "submit") prefix = "提交后已自动复查余额";
        else if (reason === "cancel") prefix = "取消后已自动复查余额（实证已退回）";
        else if (reason === "refund") prefix = "失败退次后已自动复查余额（实证已退回）";
        var proofText = prefix + "：剩余 " + q.remainingUses + " / " + q.maxUses + " 次（已用 " + q.usedCount + " 次 · " + formatClockTime(Date.now()) + "）";

        if ($("singleCardCode") && $("singleCardCode").value.trim() === trimmed) {
          setCardStatus(q.remainingUses > 0 ? "ok" : "err", proofText);
        }

        state.cardSummary = {
          code: trimmed,
          valid: true,
          card: d.card,
          checkedAt: Date.now(),
          proofText: proofText,
          error: ""
        };
        renderCardSummaryPanel();
        return d;
      }
      return d;
    } catch (e) {
      return null;
    }
  }

  $("checkCardBtn").addEventListener("click", function () {
    checkCardKey($("singleCardCode").value);
  });
  var inspectCardBtn = $("inspectCardBtn");
  if (inspectCardBtn) {
    inspectCardBtn.addEventListener("click", function () {
      var code = $("singleCardCode").value.trim();
      if (!code || code.length < 4) {
        setCardStatus("err", "请先输入完整的 3 个月代开卡密后再查询明细。");
        $("singleCardCode").focus();
        return;
      }
      $("queryInput").value = code;
      runQuery(code, false, { forceCardCheck: true });
      var panel = $("cardSummaryPanel") || $("queryForm");
      if (panel && typeof panel.scrollIntoView === "function") {
        panel.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }
    });
  }
  $("singleCardCode").addEventListener("blur", function () {
    var val = this.value.trim();
    if (val.length >= 6) {
      checkCardKey(val);
    }
  });

  /* 2FA vs Backup code toggles */
  $("singleBackupToggle").addEventListener("click", function () {
    state.singleBackup = !state.singleBackup;
    this.setAttribute("aria-pressed", String(state.singleBackup));
    $("singleTotpWrap").hidden = state.singleBackup;
    $("singleBackupWrap").hidden = !state.singleBackup;
    $("singleTwofaLabel").innerHTML = state.singleBackup
      ? "<strong>备用验证码</strong> 两个 8 位数字验证码（可选第 3 个）"
      : "<strong>2FA 密钥</strong> 32 位字符（非 6 位验证码）";
  });

  function invalidateBatchPrecheck() {
    state.batchPrecheckCache = null;
  }

  function updateBatchCounts() {
    var cards = parseNonEmptyLines($("batchCards").value);
    var accounts = parseNonEmptyLines($("batchAccounts").value);
    $("batchCardCount").textContent = cards.length + " 条";
    $("batchAccountCount").textContent = accounts.length + " / 100";
    invalidateBatchPrecheck();
  }

  function parseNonEmptyLines(text) {
    return String(text || "")
      .split(/\\r?\\n/)
      .map(function (l) { return l.trim(); })
      .filter(Boolean);
  }

  $("batchCards").addEventListener("input", updateBatchCounts);
  $("batchAccounts").addEventListener("input", updateBatchCounts);

  $("batchBackupToggle").addEventListener("click", function () {
    state.batchBackup = !state.batchBackup;
    this.setAttribute("aria-pressed", String(state.batchBackup));
    invalidateBatchPrecheck();
    var ta = $("batchAccounts");
    var hint = $("batchFormatHint");
    if (state.batchBackup) {
      ta.placeholder = "you@gmail.com----密码----12345678----87654321\\nfriend@gmail.com----密码----11223344----55667788";
      hint.textContent = "格式：邮箱----密码----8位备用码1----8位备用码2（支持第3个备用码，每行一条）";
    } else {
      ta.placeholder = "you@gmail.com----密码----32位2FA密钥\\nfriend@gmail.com----密码----32位2FA密钥----辅助邮箱(可选)";
      hint.textContent = "格式：邮箱----密码----32位2FA密钥----辅助邮箱(可选)（每行一条，非6位动态验证码）";
    }
  });

  /* Single submit */
  $("singleForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    var alertEl = $("singleAlert");
    setAlert(alertEl, "", "");

    if (state.maintenanceMode || !state.channelEnabled) {
      setAlert(alertEl, "err", "当前代开通道维护中或暂未开放，请稍后再试。");
      return;
    }

    var cardCode = $("singleCardCode").value.trim();
    var email = $("singleEmail").value.trim();
    var password = $("singlePassword").value;
    var recoveryEmail = $("singleRecoveryEmail").value.trim();

    if (!cardCode) {
      setAlert(alertEl, "err", "请输入 3 个月代开卡密。");
      return;
    }
    if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
      setAlert(alertEl, "err", "请输入正确的 Google 账号邮箱。");
      return;
    }
    if (!password) {
      setAlert(alertEl, "err", "请输入 Google 账号密码。");
      return;
    }
    if (recoveryEmail && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recoveryEmail)) {
      setAlert(alertEl, "err", "辅助邮箱格式不正确，请核对或留空。");
      return;
    }

    var twofaCheck = buildSingleTwofa();
    if (twofaCheck.error) {
      setAlert(alertEl, "err", twofaCheck.error);
      return;
    }

    var btn = $("singleSubmitBtn");
    state.singleSubmitting = true;
    btn.disabled = true;
    btn.textContent = "正在提交代开任务...";

    try {
      var payload = {
        action: "submit_sub3",
        cardCode: cardCode,
        email: email,
        password: password,
        twofa: twofaCheck.value
      };
      if (recoveryEmail) payload.recovery_email = recoveryEmail;

      var res = await apiJson("/api/geminipro", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      var d = res.data || {};
      if (!res.ok || !d.success) {
        setAlert(alertEl, "err", neutralizeChannelCopy(d.message || d.error || "提交失败，请检查信息后重试（未开通不扣次）。"));
        return;
      }

      setAlert(alertEl, "ok", neutralizeChannelCopy(d.message || "提交成功！已进入 3 个月代开队列，下方将自动同步进度并复查卡密余次。"));
      if (d.order) {
        rememberOrder(d.order, cardCode);
        state.searchMode = false;
        renderOrders();
        pollTrackedOrders();
      }
      recheckCardBalance(cardCode, "submit");
      // Clear sensitive inputs immediately after successful handoff
      $("singlePassword").value = "";
      $("singleTwofa").value = "";
      $("backupCode1").value = "";
      $("backupCode2").value = "";
      $("backupCode3").value = "";
    } catch (err) {
      setAlert(alertEl, "err", err.message || "网络异常，请先在下方查询进度，切勿重复提交。");
    } finally {
      state.singleSubmitting = false;
      syncSubmitAvailability();
    }
  });

  /* Batch parse, precheck & submit */
  function parseBatchRow(line, useBackup) {
    var parts = line.split("----").map(function (s) { return s.trim(); });
    if (useBackup) {
      if (parts.length < 4) return { error: "字段不足（需 邮箱----密码----备用码1----备用码2）" };
      var email = parts[0];
      var password = parts[1];
      var codes = parts.slice(2).map(normalizeBackupCode).filter(Boolean);
      if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) return { error: "邮箱格式错误" };
      if (!password) return { error: "密码为空" };
      if (codes.length < 2 || !codes.every(function (c) { return /^\\d{8}$/.test(c); })) {
        return { error: "备用码需为至少 2 个 8 位数字" };
      }
      return { email: email, password: password, twofa: codes.join("/") };
    }
    if (parts.length < 3) return { error: "字段不足（需 邮箱----密码----32位2FA密钥）" };
    var email2 = parts[0];
    var password2 = parts[1];
    var secret = normalizeSecret(parts[2]);
    var recovery = parts[3] || "";
    if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email2)) return { error: "邮箱格式错误" };
    if (!password2) return { error: "密码为空" };
    if (secret.length < 16 || /^\\d{6}$/.test(secret)) return { error: "2FA 密钥需为 16～32 位（非 6 位动态码）" };
    if (recovery && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(recovery)) return { error: "辅助邮箱格式错误" };
    return { email: email2, password: password2, twofa: secret, recovery_email: recovery };
  }

  function buildBatchPlan() {
    var cards = parseNonEmptyLines($("batchCards").value);
    var lines = parseNonEmptyLines($("batchAccounts").value);
    if (cards.length === 0) {
      return { error: "请先填写至少 1 张 3 个月代开卡密。" };
    }
    if (lines.length === 0) {
      return { error: "请先填写至少 1 条 Google 账号信息。" };
    }
    if (lines.length > 100) {
      return { error: "单次批量最多支持 100 条账号，请分批提交。" };
    }
    if (cards.length !== 1 && cards.length !== lines.length) {
      return { error: "卡密数量需为 1 张（多次卡自动复用）或与账号条数一致（1 对 1 对应）。" };
    }

    var parsedRows = [];
    var rowErrors = [];
    var seenEmails = {};
    var dupEmails = [];
    var uniqueCardMap = {};
    var uniqueCards = [];

    for (var i = 0; i < lines.length; i++) {
      var lineNo = i + 1;
      var parsed = parseBatchRow(lines[i], state.batchBackup);
      if (parsed.error) {
        rowErrors.push("第 " + lineNo + " 行：" + parsed.error);
        continue;
      }
      var emailKey = parsed.email.toLowerCase();
      if (seenEmails[emailKey]) {
        dupEmails.push("第 " + seenEmails[emailKey] + " / " + lineNo + " 行重复邮箱 " + parsed.email);
      } else {
        seenEmails[emailKey] = lineNo;
      }
      var cardCode = cards.length === 1 ? cards[0] : cards[i];
      if (!uniqueCardMap[cardCode]) {
        var cardEntry = {
          code: cardCode,
          requiredUses: 0,
          lineNumbers: []
        };
        uniqueCardMap[cardCode] = cardEntry;
        uniqueCards.push(cardEntry);
      }
      uniqueCardMap[cardCode].requiredUses += 1;
      uniqueCardMap[cardCode].lineNumbers.push(lineNo);

      parsedRows.push({
        lineNo: lineNo,
        cardCode: cardCode,
        email: parsed.email,
        password: parsed.password,
        twofa: parsed.twofa,
        recovery_email: parsed.recovery_email || ""
      });
    }

    var signature = [state.batchBackup ? "b" : "t", cards.join("\\n"), lines.join("\\n")].join("\\u0000");
    return {
      cards: cards,
      lines: lines,
      parsedRows: parsedRows,
      rowErrors: rowErrors,
      dupEmails: dupEmails,
      uniqueCards: uniqueCards,
      totalRequired: lines.length,
      signature: signature
    };
  }

  function renderBatchPrecheckPanel(report) {
    var panel = $("batchPrecheckPanel");
    if (!panel) return;
    if (!report) {
      panel.hidden = true;
      panel.innerHTML = "";
      panel.className = "batch-precheck-panel";
      return;
    }
    panel.hidden = false;
    panel.className = "batch-precheck-panel " + (report.passed ? "is-ok" : "is-err");

    var badgeCls = report.passed ? "chip-emerald" : "chip-rose";
    var badgeText = report.passed ? "批量预检通过" : "预检拦截 · 请先修正";
    var summaryLine = "账号 " + report.totalRequired + " 条 · 去重卡密 " + report.uniqueCount + " 张（共输入 " + report.rawCardCount + " 行）· 需求 " + report.totalRequired + " 次 / 有效可用 " + report.totalAvailable + " 次";

    var rowsHtml = (report.items || []).map(function (item) {
      var chipCls = item.status === "ok" ? "chip-emerald" : "chip-rose";
      var chipText = item.status === "ok"
        ? "通过 · 剩 " + item.remainingUses + " / 需 " + item.requiredUses + " 次"
        : item.reason;
      var lineInfo = item.lineNumbers && item.lineNumbers.length > 0
        ? "第 " + item.lineNumbers.slice(0, 6).join(",") + (item.lineNumbers.length > 6 ? "…" : "") + " 行"
        : "";
      return '<div class="batch-precheck-item">' +
        '<div><span class="batch-precheck-code mono">' + escapeHtml(item.code) + '</span>' +
        (lineInfo ? ' <span class="batch-precheck-meta">（' + escapeHtml(lineInfo) + '，需 ' + item.requiredUses + ' 次）</span>' : '') +
        '</div>' +
        '<span class="chip ' + chipCls + '">' + escapeHtml(chipText) + '</span>' +
      '</div>';
    }).join("");

    var extraHtml = (report.extraErrors || []).map(function (msg) {
      return '<div class="batch-precheck-item">' +
        '<span class="batch-precheck-meta">' + escapeHtml(msg) + '</span>' +
        '<span class="chip chip-rose">格式/重复异常</span>' +
      '</div>';
    }).join("");

    panel.innerHTML =
      '<div class="batch-precheck-head">' +
        '<span>' + escapeHtml(summaryLine) + '</span>' +
        '<span class="chip ' + badgeCls + '">' + escapeHtml(badgeText) + '</span>' +
      '</div>' +
      '<div class="batch-precheck-list">' + extraHtml + rowsHtml + '</div>';
  }

  async function runBatchPrecheck() {
    var alertEl = $("batchAlert");
    setAlert(alertEl, "", "");

    var plan = buildBatchPlan();
    if (plan.error) {
      renderBatchPrecheckPanel(null);
      setAlert(alertEl, "err", plan.error);
      return { passed: false, plan: plan };
    }

    var preErrors = plan.rowErrors.concat(plan.dupEmails);
    if (preErrors.length > 0) {
      var failReport = {
        passed: false,
        totalRequired: plan.totalRequired,
        totalAvailable: 0,
        uniqueCount: plan.uniqueCards.length,
        rawCardCount: plan.cards.length,
        items: [],
        extraErrors: preErrors
      };
      renderBatchPrecheckPanel(failReport);
      setAlert(alertEl, "err", "预检拦截：发现 " + preErrors.length + " 处账号格式或重复邮箱问题，已阻止盲发，请修正后再提交。");
      return { passed: false, plan: plan, report: failReport };
    }

    if (plan.uniqueCards.length > BATCH_PRECHECK_MAX_UNIQUE_CARDS) {
      setAlert(alertEl, "err", "单次批量预检最多支持 " + BATCH_PRECHECK_MAX_UNIQUE_CARDS + " 张不同卡密（当前去重后 " + plan.uniqueCards.length + " 张），请拆分批次以避免触发限频。");
      return { passed: false, plan: plan };
    }

    state.batchPrechecking = true;
    var preBtn = $("batchPrecheckBtn");
    var subBtn = $("batchSubmitBtn");
    if (preBtn) {
      preBtn.disabled = true;
      preBtn.textContent = "逐卡预检中...";
    }
    if (subBtn) subBtn.disabled = true;

    var items = [];
    var totalAvailable = 0;
    var failedCount = 0;
    var rateLimited = false;

    try {
      for (var i = 0; i < plan.uniqueCards.length; i++) {
        var entry = plan.uniqueCards[i];
        if (preBtn) {
          preBtn.textContent = "逐卡预检 " + (i + 1) + " / " + plan.uniqueCards.length + "...";
        }
        if (entry.code.length < 4) {
          failedCount += 1;
          items.push({
            code: entry.code,
            requiredUses: entry.requiredUses,
            lineNumbers: entry.lineNumbers,
            remainingUses: 0,
            status: "err",
            reason: "卡密格式过短（不足 4 位）"
          });
          continue;
        }
        try {
          var res = await apiJson("/api/orders?checkCard=" + encodeURIComponent(entry.code) + "&channel=sub3");
          var d = res.data || {};
          if (res.status === 429) {
            rateLimited = true;
            failedCount += 1;
            items.push({
              code: entry.code,
              requiredUses: entry.requiredUses,
              lineNumbers: entry.lineNumbers,
              remainingUses: 0,
              status: "err",
              reason: neutralizeChannelCopy(d.error || d.message || "预检触发限频，请稍后再试")
            });
            break;
          }
          if (res.ok && d.valid && d.card) {
            var q = getCardQuotaNumbers(d.card);
            totalAvailable += q.remainingUses;
            if (q.remainingUses >= entry.requiredUses) {
              items.push({
                code: entry.code,
                requiredUses: entry.requiredUses,
                lineNumbers: entry.lineNumbers,
                remainingUses: q.remainingUses,
                maxUses: q.maxUses,
                usedCount: q.usedCount,
                status: "ok",
                reason: "有效"
              });
            } else {
              failedCount += 1;
              items.push({
                code: entry.code,
                requiredUses: entry.requiredUses,
                lineNumbers: entry.lineNumbers,
                remainingUses: q.remainingUses,
                maxUses: q.maxUses,
                usedCount: q.usedCount,
                status: "err",
                reason: "余额不足（剩 " + q.remainingUses + " 次 < 需 " + entry.requiredUses + " 次）"
              });
            }
          } else {
            failedCount += 1;
            items.push({
              code: entry.code,
              requiredUses: entry.requiredUses,
              lineNumbers: entry.lineNumbers,
              remainingUses: 0,
              status: "err",
              reason: neutralizeChannelCopy(d.message || d.error || "卡密无效或不属于 3 个月通道")
            });
          }
        } catch (err) {
          failedCount += 1;
          items.push({
            code: entry.code,
            requiredUses: entry.requiredUses,
            lineNumbers: entry.lineNumbers,
            remainingUses: 0,
            status: "err",
            reason: neutralizeChannelCopy(err.message || "预检请求失败")
          });
        }
      }

      var passed = !rateLimited && failedCount === 0 && totalAvailable >= plan.totalRequired;
      var report = {
        passed: passed,
        totalRequired: plan.totalRequired,
        totalAvailable: totalAvailable,
        uniqueCount: plan.uniqueCards.length,
        rawCardCount: plan.cards.length,
        items: items,
        extraErrors: []
      };
      renderBatchPrecheckPanel(report);

      if (passed) {
        state.batchPrecheckCache = {
          signature: plan.signature,
          passed: true,
          checkedAt: Date.now(),
          report: report
        };
        setAlert(alertEl, "ok", "批量预检全部通过：去重 " + plan.uniqueCards.length + " 张卡密均有效，需求 " + plan.totalRequired + " 次 / 可用 " + totalAvailable + " 次，可安全开始批量提交。");
      } else {
        state.batchPrecheckCache = null;
        var errMsg = rateLimited
          ? "批量预检触发频率保护并已自动暂停，未发送任何扣次请求，请稍后再试。"
          : "批量预检拦截：" + failedCount + " 张卡密异常或余额不足（需求 " + plan.totalRequired + " 次，有效可用 " + totalAvailable + " 次），未发送任何提交请求，请先修正。";
        setAlert(alertEl, "err", errMsg);
      }
      return { passed: passed, plan: plan, report: report };
    } finally {
      state.batchPrechecking = false;
      if (preBtn) {
        preBtn.disabled = false;
        preBtn.textContent = "预检全部卡密";
      }
      syncSubmitAvailability();
    }
  }

  var batchPrecheckBtn = $("batchPrecheckBtn");
  if (batchPrecheckBtn) {
    batchPrecheckBtn.addEventListener("click", function () {
      if (state.batchRunning || state.batchPrechecking) return;
      runBatchPrecheck();
    });
  }

  function appendBatchRow(email, statusType, text) {
    var log = $("batchLog");
    log.hidden = false;
    var row = document.createElement("div");
    row.className = "batch-row";
    var left = document.createElement("span");
    left.className = "mono";
    left.style.fontWeight = "700";
    left.textContent = email;
    var right = document.createElement("span");
    right.className = "chip " + (statusType === "ok" ? "chip-emerald" : statusType === "err" ? "chip-rose" : "chip-amber");
    right.textContent = text;
    row.appendChild(left);
    row.appendChild(right);
    log.appendChild(row);
    log.scrollTop = log.scrollHeight;
  }

  $("batchStopBtn").addEventListener("click", function () {
    state.batchStopRequested = true;
    this.disabled = true;
    this.textContent = "正在停止...";
  });

  $("batchForm").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (state.batchRunning || state.batchPrechecking) return;
    var alertEl = $("batchAlert");
    setAlert(alertEl, "", "");

    if (state.maintenanceMode || !state.channelEnabled) {
      setAlert(alertEl, "err", "当前代开通道维护中或暂未开放，请稍后再试。");
      return;
    }

    var plan = buildBatchPlan();
    if (plan.error) {
      setAlert(alertEl, "err", plan.error);
      return;
    }

    var hasFreshPrecheck = state.batchPrecheckCache &&
      state.batchPrecheckCache.passed &&
      state.batchPrecheckCache.signature === plan.signature &&
      (Date.now() - state.batchPrecheckCache.checkedAt) < BATCH_PRECHECK_TTL_MS;

    if (!hasFreshPrecheck) {
      var checkResult = await runBatchPrecheck();
      if (!checkResult || !checkResult.passed) {
        return;
      }
      plan = checkResult.plan;
    }

    var parsedRows = plan.parsedRows;
    state.batchRunning = true;
    state.batchStopRequested = false;
    $("batchLog").innerHTML = "";
    $("batchLog").hidden = false;
    $("batchSubmitBtn").disabled = true;
    if (batchPrecheckBtn) batchPrecheckBtn.disabled = true;
    $("batchStopBtn").hidden = false;
    $("batchStopBtn").disabled = false;
    $("batchStopBtn").textContent = "停止剩余提交";

    var okCount = 0;
    var failCount = 0;
    var submittedCards = {};

    for (var j = 0; j < parsedRows.length; j++) {
      if (state.batchStopRequested) {
        setAlert(alertEl, "info", "已按指令停止批量提交：成功 " + okCount + " 条，失败 " + failCount + " 条。");
        break;
      }
      var item = parsedRows[j];
      $("batchSubmitBtn").textContent = "正在提交 " + (j + 1) + " / " + parsedRows.length + "...";
      try {
        var body = {
          action: "submit_sub3",
          cardCode: item.cardCode,
          email: item.email,
          password: item.password,
          twofa: item.twofa
        };
        if (item.recovery_email) body.recovery_email = item.recovery_email;

        var res = await apiJson("/api/geminipro", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body)
        });
        var d = res.data || {};
        if (res.ok && d.success) {
          okCount++;
          submittedCards[item.cardCode] = true;
          appendBatchRow(item.email, "ok", "已入队" + (d.order && d.order.orderNo ? " · " + d.order.orderNo : ""));
          if (d.order) {
            rememberOrder(d.order, item.cardCode);
          }
        } else {
          failCount++;
          appendBatchRow(item.email, "err", neutralizeChannelCopy(d.message || d.error || "提交失败"));
        }
      } catch (err) {
        failCount++;
        appendBatchRow(item.email, "err", neutralizeChannelCopy(err.message || "网络异常"));
      }

      if (j < parsedRows.length - 1 && !state.batchStopRequested) {
        await new Promise(function (resolve) { setTimeout(resolve, BATCH_DELAY_MS); });
      }
    }

    if (!state.batchStopRequested) {
      setAlert(
        alertEl,
        failCount === 0 ? "ok" : "info",
        "批量提交完成：成功 " + okCount + " 条，失败 " + failCount + " 条。" + (failCount === 0 && okCount > 0 ? "（已自动清空明文账号密码输入）" : "")
      );
      if (failCount === 0 && okCount > 0) {
        $("batchAccounts").value = "";
        updateBatchCounts();
      }
    }

    state.batchRunning = false;
    state.batchPrecheckCache = null;
    if (batchPrecheckBtn) batchPrecheckBtn.disabled = false;
    syncSubmitAvailability();
    $("batchStopBtn").hidden = true;

    if (okCount > 0) {
      state.searchMode = false;
      renderOrders();
      pollTrackedOrders();
      Object.keys(submittedCards).slice(0, 3).forEach(function (code) {
        recheckCardBalance(code, "submit");
      });
    }
  });

  /* Telemetry & Config */
  function renderMatrix(blocks) {
    var container = $("statusMatrix");
    if (!container) return;
    var list = Array.isArray(blocks) && blocks.length > 0 ? blocks.slice(-88) : [];
    if (list.length === 0) {
      for (var i = 0; i < 88; i++) list.push("pending");
    }
    var html = list.map(function (status) {
      var cls = "matrix-cell";
      var title = "已通过";
      if (status === "failed") {
        cls += " failed";
        title = "未通过（已自动退次）";
      } else if (status === "processing") {
        cls += " processing";
        title = "排队 / 处理中";
      } else if (status === "pending") {
        cls += " pending";
        title = "加载中";
      }
      return '<span class="' + cls + '" title="' + title + '"></span>';
    }).join("");
    container.innerHTML = html;
  }

  function stripEmojis(text) {
    return String(text == null ? "" : text)
      .replace(/(?:[\\uD83C-\\uDBFF][\\uDC00-\\uDFFF]|[\\u2600-\\u27BF\\u2300-\\u23FF\\uFE0E\\uFE0F\\u200D])/g, "")
      .replace(/[ \\t]{2,}/g, " ")
      .trim();
  }

  function neutralizeChannelCopy(text) {
    return String(text == null ? "" : text)
      .replace(/\\u4e0a\\u6e38\\u670d\\u52a1/g, "通道服务")
      .replace(/\\u4e0a\\u6e38\\u901a\\u9053/g, "代开通道")
      .replace(/\\u4e0a\\u6e38\\u63a5\\u53e3/g, "服务接口")
      .replace(/\\u4e0a\\u6e38\\u8282\\u70b9/g, "执行节点")
      .replace(/\\u4e0a\\u6e38\\u7cfb\\u7edf/g, "通道系统")
      .replace(/\\u4e0a\\u6e38\\u5e73\\u53f0/g, "通道平台")
      .replace(/\\u4e0a\\u6e38/g, "通道");
  }

  function formatBeijingEta(rawEta) {
    var num = Number(rawEta);
    if (!Number.isFinite(num) || num <= 0) return "";
    var ms = num < 1e12 ? num * 1000 : num;
    var dt = new Date(ms);
    if (Number.isNaN(dt.getTime())) return "";
    try {
      if (typeof Intl !== "undefined" && typeof Intl.DateTimeFormat === "function") {
        return new Intl.DateTimeFormat("zh-CN", {
          timeZone: "Asia/Shanghai",
          month: "numeric",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false
        }).format(dt);
      }
    } catch (e) {}
    var utc8 = new Date(ms + 8 * 3600 * 1000);
    return (utc8.getUTCMonth() + 1) + "/" + utc8.getUTCDate() + " " +
      pad2(utc8.getUTCHours()) + ":" + pad2(utc8.getUTCMinutes());
  }

  function isChannelPausedOrMaint() {
    return Boolean(
      state.maintenanceMode ||
      !state.channelEnabled ||
      state.channelQueue.maintenance ||
      state.channelQueue.ordersPaused
    );
  }

  function parseAnnouncement(rawText, isHardBlocked, waiting) {
    var trimmed = typeof rawText === "string" ? rawText.trim() : "";
    if (!trimmed) {
      if (isHardBlocked) {
        return {
          title: "通道维护中，请稍后再试",
          badge: "通道维护中",
          tone: "is-err",
          body: "维护期间已暂停接收新提交，您的 SUB3 卡密额度安全未消耗，维护完毕后将自动恢复正常。"
        };
      }
      var isPeak = Number(waiting) >= 500;
      return {
        title: DEFAULT_ANNOUNCE_TITLE,
        badge: isPeak ? "高峰期排队中" : "通道运行正常",
        tone: isPeak ? "is-gilt" : "is-ok",
        body: DEFAULT_ANNOUNCE_BODY
      };
    }

    var lines = trimmed
      .split(/\\r?\\n/)
      .map(function (line) { return neutralizeChannelCopy(stripEmojis(line)); })
      .filter(Boolean);
    if (lines.length === 0) {
      return {
        title: DEFAULT_ANNOUNCE_TITLE,
        badge: isHardBlocked ? "通道维护中" : (Number(waiting) >= 500 ? "高峰期排队中" : "通道运行正常"),
        tone: isHardBlocked ? "is-err" : (Number(waiting) >= 500 ? "is-gilt" : "is-ok"),
        body: DEFAULT_ANNOUNCE_BODY
      };
    }

    var title = DEFAULT_ANNOUNCE_TITLE;
    var badge = "高峰期排队中";
    var tone = "is-gilt";
    var bodyLines = [];
    if (lines[0].indexOf("【") === 0 || lines[0].indexOf("[") === 0 || lines.length > 1) {
      title = lines[0];
      if (/错峰|排队|高峰/.test(title)) {
        badge = "高峰期排队中";
        tone = "is-gilt";
      } else if (/升级|维护|停机/.test(title)) {
        badge = "系统维护中";
        tone = "is-err";
      } else if (/正常|完成|大捷|恢复|全速/.test(title)) {
        badge = "通道通畅";
        tone = "is-ok";
      } else {
        badge = "重要通告";
        tone = "";
      }
      bodyLines = lines.slice(1);
      if (bodyLines.length > 0 && bodyLines[0] === badge) {
        bodyLines = bodyLines.slice(1);
      }
    } else {
      title = "平台重要提醒";
      badge = "官方广播";
      tone = "";
      bodyLines = [lines[0]];
    }

    if (isHardBlocked) {
      badge = "通道维护中";
      tone = "is-err";
    }
    return {
      title: title,
      badge: badge,
      tone: tone,
      body: bodyLines.join("\\n")
    };
  }

  function syncSubmitAvailability() {
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    var isChannelAlert = Boolean(state.channelQueue.maintenance || state.channelQueue.ordersPaused);
    var isPaused = Boolean(state.channelQueue.ordersPaused);

    var singleBtn = $("singleSubmitBtn");
    if (singleBtn && !state.singleSubmitting) {
      singleBtn.disabled = isHardBlocked;
      singleBtn.textContent = isHardBlocked
        ? (state.maintenanceMode ? MAINTENANCE_SUBMIT_TEXT : "通道暂未开放，请稍后再试")
        : DEFAULT_SINGLE_SUBMIT_TEXT;
    }

    var batchBtn = $("batchSubmitBtn");
    if (batchBtn && !state.batchRunning && !state.batchPrechecking) {
      batchBtn.disabled = isHardBlocked;
      batchBtn.textContent = isHardBlocked
        ? (state.maintenanceMode ? MAINTENANCE_SUBMIT_TEXT : "通道暂未开放，请稍后再试")
        : DEFAULT_BATCH_SUBMIT_TEXT;
    }

    var noteHtml = isPaused
      ? "<strong>当前暂停接收新单：</strong>你仍可直接提交卡密，账号会先安全保存，通道恢复后自动提交（未成功仍自动退回额度）。"
      : "<strong>通道临时维护中：</strong>现在提交的订单会先安全排队，通道恢复后自动提交（未成功仍自动退回额度）。";
    var singleNote = $("singlePauseNote");
    if (singleNote) {
      singleNote.hidden = !isChannelAlert || isHardBlocked;
      if (!singleNote.hidden) singleNote.innerHTML = noteHtml;
    }
    var batchNote = $("batchPauseNote");
    if (batchNote) {
      batchNote.hidden = !isChannelAlert || isHardBlocked;
      if (!batchNote.hidden) batchNote.innerHTML = noteHtml;
    }
  }

  function renderChannelNotice() {
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    var isChannelAlert = Boolean(state.channelQueue.maintenance || state.channelQueue.ordersPaused);
    var isPaused = Boolean(state.channelQueue.ordersPaused);

    var statusPill = $("channelStatusPill");
    var stateTag = $("queueStateTag");
    if (stateTag) {
      if (isHardBlocked) {
        stateTag.textContent = "通道维护中";
        if (statusPill) statusPill.className = "status-pill is-err";
      } else if (isChannelAlert) {
        stateTag.textContent = isPaused ? "暂停新单" : "临时维护中";
        if (statusPill) statusPill.className = "status-pill is-gilt";
      } else {
        stateTag.textContent = "运行正常";
        if (statusPill) statusPill.className = "status-pill is-ok";
      }
    }

    var banner = $("channelStatusBanner");
    if (!banner) return;
    banner.hidden = !isChannelAlert;
    if (!isChannelAlert) return;

    var iconEl = $("channelBannerIcon");
    var titleEl = $("channelBannerTitle");
    var bodyEl = $("channelBannerBody");
    var etaText = formatBeijingEta(state.channelQueue.maintEta);
    var activeNote = state.stats.activeCount != null
      ? " 当前存量待处理 " + formatNumber(state.stats.activeCount) + " 单。"
      : "";
    var bodyText = isPaused
      ? "激活队列目前过长，新订单暂停接收一段时间。" + activeNote + "你仍然可以提交卡密——你的账号会被保存，订单恢复后自动提交（未成功仍自动退回额度）。"
      : "现在提交的订单会先在本站安全排队，通道恢复后自动提交（未成功仍自动退回额度）。" + activeNote;
    if (etaText) {
      bodyText += " 预计于北京时间 " + etaText + " 左右恢复开放。";
    }
    if (iconEl) iconEl.innerHTML = isPaused ? SVG_PAUSE : SVG_MAINT;
    if (titleEl) titleEl.textContent = isPaused ? "新订单提交暂时暂停" : "通道临时维护中";
    if (bodyEl) bodyEl.textContent = bodyText;
  }

  function buildLiveStatusMessages() {
    if (!state.telemetryLoaded) {
      return ["正在同步通道实时状态与统计数据..."];
    }
    var msgs = [];
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    var isPaused = Boolean(state.channelQueue.ordersPaused);
    var isMaint = Boolean(state.channelQueue.maintenance);
    var active = state.stats.activeCount;
    var total = state.stats.totalCount;
    var success = state.stats.successCount;
    var failed = state.stats.failedCount;
    var realRate = state.stats.realPassRate;
    var winRate = state.windowStats.passRate;
    var avgSec = state.stats.avgDurationSec;
    var etaText = formatBeijingEta(state.channelQueue.maintEta);

    if (isHardBlocked) {
      msgs.push("通道维护中 · 暂不接收新单" + (active != null ? " · 存量待处理 " + formatNumber(active) + " 单" : ""));
    } else if (isPaused) {
      msgs.push("暂停接收新单 · 存量待处理 " + (active != null ? formatNumber(active) + " 单" : "--") + "（新提交将安全暂存待恢复）");
    } else if (isMaint) {
      msgs.push("通道临时维护中 · 存量待处理 " + (active != null ? formatNumber(active) + " 单" : "--") + (etaText ? " · 预计 " + etaText + " 恢复" : ""));
    } else {
      var qMsg = "通道运行正常 · 排队 " + formatNumber(state.channelQueue.waiting) + " / 处理中 " + formatNumber(state.channelQueue.processing);
      if (active != null) qMsg += " · 存量活跃 " + formatNumber(active) + " 单";
      msgs.push(qMsg);
    }

    if (avgSec != null && avgSec > 0) {
      msgs.push("近 " + formatNumber(total || 500) + " 单平均耗时 " + formatAvgDuration(avgSec) + " · 未成功自动退回额度");
    }

    if (realRate != null && Number.isFinite(realRate)) {
      var rateMsg = "近 " + formatNumber(total || 500) + " 单实测通过率 " + realRate.toFixed(1) + "%";
      if (success != null && failed != null) {
        rateMsg += "（成 " + formatNumber(success) + " / 败 " + formatNumber(failed) + "）";
      }
      if (winRate != null && Number.isFinite(winRate)) {
        rateMsg += " · 88 格窗口参考 " + winRate.toFixed(1) + "%";
      }
      msgs.push(rateMsg);
    } else if (winRate != null && Number.isFinite(winRate)) {
      msgs.push("近 88 格状态窗口参考通过率 " + winRate.toFixed(1) + "% · 未成功自动退回额度");
    }

    var latestTs = state.windowStats.updatedAt || state.stats.updatedAt || state.telemetrySyncedAt;
    if (latestTs) {
      msgs.push("统计口径更新于 " + (formatShortTime(latestTs) || formatClockTime(latestTs)) + " · 密码与 2FA 仅内存透传不落库");
    }

    return msgs.length > 0 ? msgs : ["通道状态实时同步中"];
  }

  function renderLiveTicker(advance) {
    state.tickerMessages = buildLiveStatusMessages();
    if (advance) {
      state.tickerIdx = (state.tickerIdx + 1) % state.tickerMessages.length;
    } else if (state.tickerIdx >= state.tickerMessages.length) {
      state.tickerIdx = 0;
    }
    var el = $("liveTickerText");
    if (el) el.textContent = state.tickerMessages[state.tickerIdx] || "";
  }

  function renderTelemetryMetrics() {
    var realRateEl = $("realPassRateValue");
    var realSampleEl = $("realPassSampleText");
    var realRateNum = Number(state.stats.realPassRate);
    if (realRateEl) {
      realRateEl.textContent = state.stats.realPassRate != null && Number.isFinite(realRateNum)
        ? realRateNum.toFixed(1) + "%"
        : "--.-%";
    }
    if (realSampleEl) {
      if (state.stats.totalCount != null && state.stats.successCount != null && state.stats.failedCount != null) {
        realSampleEl.textContent = "近 " + formatNumber(state.stats.totalCount) + " 单 · 成 " + formatNumber(state.stats.successCount) + " / 败 " + formatNumber(state.stats.failedCount);
      } else {
        realSampleEl.textContent = "近 500 单结单统计";
      }
    }

    var passRateEl = $("passRateValue");
    var rateNum = Number(state.windowStats.passRate);
    if (passRateEl && state.windowStats.passRate != null && Number.isFinite(rateNum)) {
      passRateEl.textContent = rateNum.toFixed(1) + "%";
    }

    var avgEl = $("avgDurationValue");
    var avgSubEl = $("avgDurationSampleText");
    if (avgEl) {
      avgEl.textContent = formatAvgDuration(state.stats.avgDurationSec);
    }
    if (avgSubEl) {
      avgSubEl.textContent = state.stats.totalCount != null
        ? "近 " + formatNumber(state.stats.totalCount) + " 单均值"
        : "近 500 单均值";
    }

    var pausedOrMaint = isChannelPausedOrMaint();
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    var isPaused = Boolean(state.channelQueue.ordersPaused);
    var queueCard = $("queueMetricCard");
    var queueLabel = $("queueMetricLabel");
    var queueVal = $("queueMetricValue");
    var queueSub = $("queueMetricSub");

    if (queueCard) {
      queueCard.className = "telemetry-kpi" + (pausedOrMaint ? " is-paused" : "");
    }
    if (pausedOrMaint) {
      if (queueLabel) queueLabel.textContent = "存量待处理";
      if (queueVal) {
        queueVal.textContent = state.stats.activeCount != null
          ? formatNumber(state.stats.activeCount) + " 单"
          : "--";
      }
      if (queueSub) {
        queueSub.textContent = isHardBlocked
          ? "维护期暂停接单，待恢复处理"
          : (isPaused ? "暂停接收新单，存量待恢复消化" : "临时维护中，存量待恢复处理");
      }
    } else {
      if (queueLabel) queueLabel.textContent = "排队 / 处理中";
      if (queueVal) {
        queueVal.textContent = formatNumber(state.channelQueue.waiting) + " / " + formatNumber(state.channelQueue.processing);
      }
      if (queueSub) {
        queueSub.textContent = state.stats.activeCount != null
          ? "存量活跃 " + formatNumber(state.stats.activeCount) + " 单"
          : "当前实时队列";
      }
    }

    var latestTs = state.windowStats.updatedAt || state.stats.updatedAt || state.telemetrySyncedAt;
    var updatedLabel = latestTs ? (formatShortTime(latestTs) || formatClockTime(latestTs)) : "";
    var updatedEl = $("telemetryUpdatedAt");
    if (updatedEl) {
      updatedEl.textContent = updatedLabel ? "更新于 " + updatedLabel : "实时状态";
    }
    var sampleNoteEl = $("telemetrySampleNote");
    if (sampleNoteEl) {
      var sampleBase = state.stats.totalCount != null ? formatNumber(state.stats.totalCount) : "500";
      sampleNoteEl.textContent = "口径说明：实测通过率按近 " + sampleBase + " 单最终结单统计（不含进行中存量）；88 格窗口参考率对应下方状态矩阵" + (updatedLabel ? " · 更新于 " + updatedLabel : "") + "。";
    }

    renderLiveTicker(false);
  }

  function applyConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return;
    if ("enabled" in cfg) {
      state.channelEnabled = cfg.enabled !== false;
    }
    if ("maintenanceMode" in cfg) {
      state.maintenanceMode = Boolean(cfg.maintenanceMode);
    }

    var queueChanged = false;
    var cq = "channelQueue" in cfg ? cfg.channelQueue : undefined;
    if (cq !== undefined) {
      if (cq && typeof cq === "object") {
        if (cq.waiting != null) {
          if (state.channelQueue.waiting !== Number(cq.waiting)) queueChanged = true;
          state.channelQueue.waiting = Number(cq.waiting);
        }
        if (cq.processing != null) {
          if (state.channelQueue.processing !== Number(cq.processing)) queueChanged = true;
          state.channelQueue.processing = Number(cq.processing);
        }
        state.channelQueue.maintenance = Boolean(cq.maintenance);
        state.channelQueue.ordersPaused = Boolean(cq.ordersPaused);
        var etaNum = Number(cq.maintEta);
        state.channelQueue.maintEta = cq.maintEta != null && Number.isFinite(etaNum) && etaNum > 0 ? etaNum : null;
      } else if (cq === null) {
        state.channelQueue.maintenance = false;
        state.channelQueue.ordersPaused = false;
        state.channelQueue.maintEta = null;
      }
    }

    var statsKeys = ["activeCount", "successCount", "failedCount", "totalCount", "realPassRate", "avgDurationSec"];
    statsKeys.forEach(function (k) {
      if (k in cfg && cfg[k] != null && cfg[k] !== "") {
        var n = Number(cfg[k]);
        if (Number.isFinite(n)) state.stats[k] = n;
      }
    });
    if ("updatedAt" in cfg && cfg.updatedAt) {
      state.stats.updatedAt = cfg.updatedAt;
    }

    state.telemetryLoaded = true;
    state.telemetrySyncedAt = Date.now();

    if (queueChanged && getDisplayedOrders().some(function (o) { return normalizeOrderStatus(o.status, o.message, o.uncertain) === "Pending"; })) {
      renderOrders();
    }

    renderChannelNotice();
    syncSubmitAvailability();
    renderTelemetryMetrics();

    if ("announcement" in cfg) {
      state.lastAnnouncement = typeof cfg.announcement === "string" ? cfg.announcement : "";
    }
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    if ("announcement" in cfg || "maintenanceMode" in cfg || "enabled" in cfg || cq !== undefined) {
      var parsedAnn = parseAnnouncement(
        state.lastAnnouncement,
        isHardBlocked,
        state.channelQueue.waiting
      );
      var annBadgeEl = $("announceBadge");
      $("announceTitle").textContent = parsedAnn.title;
      $("announceBody").textContent = parsedAnn.body;
      annBadgeEl.textContent = parsedAnn.badge;
      annBadgeEl.className = "status-pill" + (parsedAnn.tone ? " " + parsedAnn.tone : "");
    }
  }

  async function refreshTelemetry() {
    try {
      var results = await Promise.allSettled([
        apiJson("/api/orders?realtimeStats=1&channel=sub3"),
        apiJson("/api/geminipro?mode=stats")
      ]);
      if (results[0].status === "fulfilled" && results[0].value.ok) {
        var rt = results[0].value.data || {};
        var rateNum = Number(rt.passRate);
        if (rt.passRate != null && rt.passRate !== "" && Number.isFinite(rateNum)) {
          state.windowStats.passRate = rateNum;
        }
        if (rt.updatedAt) {
          state.windowStats.updatedAt = rt.updatedAt;
        }
        renderMatrix(rt.blocks);
      }
      if (results[1].status === "fulfilled" && results[1].value.ok) {
        applyConfig(results[1].value.data);
      } else {
        state.telemetryLoaded = true;
        state.telemetrySyncedAt = Date.now();
        renderTelemetryMetrics();
      }
    } catch (e) {}
  }

  /* Orders rendering & polling */
  function normalizeOrderStatus(rawStatus, rawMsg, uncertainFlag) {
    var s = String(rawStatus || "").trim().toLowerCase();
    var msg = String(rawMsg || "").trim();
    if (s === "submitting" || s === "creating" || s === "init") return "Submitting";
    if (s === "pending" || s === "queued" || s === "waiting" || s === "queue") return "Pending";
    if (s === "running" || s === "processing" || s === "in_progress" || s === "working" || s === "activating") return "Running";
    if (s === "success" || s === "succeeded" || s === "completed" || s === "done" || s === "activated") return "Success";
    if (s === "cancelled" || s === "canceled") return "Cancelled";
    if (s === "failed" || s === "error" || s === "rejected") {
      if (/cancel|已取消|主动取消/i.test(msg)) return "Cancelled";
      return "Failed";
    }
    if (Number(uncertainFlag) === 1) return "Uncertain";
    return rawStatus ? String(rawStatus) : "Pending";
  }

  function pad2(n) {
    return n < 10 ? "0" + n : String(n);
  }

  function formatShortTime(tsOrIso) {
    if (!tsOrIso) return "";
    var d = new Date(typeof tsOrIso === "number" && tsOrIso < 1e12 ? tsOrIso * 1000 : tsOrIso);
    if (Number.isNaN(d.getTime())) return "";
    return pad2(d.getMonth() + 1) + "-" + pad2(d.getDate()) + " " +
      pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function formatClockTime(ts) {
    if (!ts) return "";
    var d = new Date(ts);
    if (Number.isNaN(d.getTime())) return "";
    return pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds());
  }

  function formatDurationText(startIso, endIso) {
    if (!startIso) return "";
    var startMs = new Date(startIso).getTime();
    var endMs = endIso ? new Date(endIso).getTime() : Date.now();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs < startMs) return "";
    var totalSec = Math.floor((endMs - startMs) / 1000);
    if (totalSec < 60) return Math.max(1, totalSec) + " 秒";
    var totalMin = Math.floor(totalSec / 60);
    var remSec = totalSec % 60;
    if (totalMin < 60) return remSec > 0 ? totalMin + " 分 " + remSec + " 秒" : totalMin + " 分钟";
    var hours = Math.floor(totalMin / 60);
    var remMin = totalMin % 60;
    if (hours < 24) return remMin > 0 ? hours + " 小时 " + remMin + " 分" : hours + " 小时";
    var days = Math.floor(hours / 24);
    var remHours = hours % 24;
    return remHours > 0 ? days + " 天 " + remHours + " 小时" : days + " 天";
  }

  function diagnoseOrderMessage(rawMsg, normStatus) {
    var msg = String(rawMsg || "").trim();
    var lower = msg.toLowerCase();
    if (normStatus === "Cancelled" || /cancel|已取消|主动取消/i.test(msg)) {
      return {
        stage: 1,
        title: "任务已取消排队",
        advice: "已退出代开队列，卡密额度已自动退回，可随时重新提交。",
        showRawCode: Boolean(msg && /^[a-z0-9_.:-]+$/i.test(msg))
      };
    }
    var rules = [
      {
        re: /pw_wrong|wrong_password|bad_password|invalid_password|password.*(wrong|invalid|incorrect)|密码错误|密码不正确/i,
        stage: 2,
        title: "Google 账号密码错误",
        advice: "请核对账号密码（注意区分大小写，提交前切勿改密）后重新提交。"
      },
      {
        re: /backup_code|backup.*(wrong|invalid|used|empty)|备用码/i,
        stage: 2,
        title: "8 位备用验证码无效或已用尽",
        advice: "请前往 Google 两步验证重新生成未使用的 8 位数字备用码，或改用 32 位 2FA 密钥。"
      },
      {
        re: /2fa|totp|otp|authenticator|code_wrong|invalid_code|验证码|身份验证器/i,
        stage: 2,
        title: "2FA 密钥或动态验证码校验失败",
        advice: "请确认已开启两步验证并完成身份验证器「验证」，填写 16～32 位密钥（非 6 位动态码）并去掉空格。"
      },
      {
        re: /captcha|challenge|verify_identity|phone_verify|unusual|sms|归属|人机|风控|手机号|安全验证/i,
        stage: 2,
        title: "触发 Google 登录风控或安全验证",
        advice: "该账号登录时触发了人机校验或归属验证，建议更换可信个人老号再提交。"
      },
      {
        re: /account_disabled|suspended|locked|not_found|no_account|invalid_email|封禁|停用|账号不存在/i,
        stage: 2,
        title: "Google 账号状态异常或无法登录",
        advice: "请先自行登录确认该 Gmail 状态正常且邮箱拼写无误。"
      },
      {
        re: /payment|profile|billing|pay_profile|付款资料|支付资料/i,
        stage: 3,
        title: "未关闭旧 Google 付款资料",
        advice: "请前往 payments.google.com 关闭全部付款资料后再重新提交。"
      },
      {
        re: /family|家庭组|家庭群组/i,
        stage: 3,
        title: "账号仍在 Google 家庭群组中",
        advice: "请先退出所有 Google 家庭群组后再重新提交。"
      },
      {
        re: /jio|already_sub|active_sub|has_sub|subscribed|已有订阅|正在生效/i,
        stage: 3,
        title: "账号已有生效订阅或受渠道限制",
        advice: "已有生效的 Google One / Gemini 订阅或曾走过 Jio 渠道的账号无法叠加，请取消旧订阅或更换账号。"
      },
      {
        re: /workspace|enterprise|organization|org_account|edu_account|组织|企业|教育账号/i,
        stage: 3,
        title: "不支持企业 / 教育 / 组织账号",
        advice: "3 个月代开仅支持普通个人 Gmail 账号，请更换个人老号。"
      },
      {
        re: /region|country|age|ineligible|not_eligible|reject|denied|拒收|地区|年龄|不符合/i,
        stage: 3,
        title: "账号地区、年龄或资格不满足开通条件",
        advice: "请确认账号位于支持地区且通过年龄验证；若被通道拒收，请直接更换正常个人老号。"
      },
      {
        re: /timeout|timed_out|passkey|超时/i,
        stage: 3,
        title: "执行或支付授权超时",
        advice: "请前往 myaccount.google.com/security 删除全部「通行密钥（Passkey）」后重新提交。"
      }
    ];
    for (var i = 0; i < rules.length; i++) {
      if (rules[i].re.test(msg) || rules[i].re.test(lower)) {
        return {
          stage: rules[i].stage,
          title: neutralizeChannelCopy(rules[i].title),
          advice: neutralizeChannelCopy(rules[i].advice),
          showRawCode: Boolean(msg && msg !== rules[i].title)
        };
      }
    }
    var inferredStage = /login|auth|credential|sign.?in|登录|凭证/i.test(msg) ? 2 : 3;
    return {
      stage: inferredStage,
      title: neutralizeChannelCopy(msg) || "执行节点未能完成本次开通",
      advice: "请对照 6 项核对清单与常见报错排查修复后重新提交。",
      showRawCode: false
    };
  }

  function detectRunningStage(o) {
    var hint = String(o.stage || o.step || o.subStatus || o.phase || o.message || "").toLowerCase();
    if (/subscrib|pay|checkout|bind|activat|plan|benefit|开通|订阅|支付|绑卡|激活/.test(hint)) {
      return 3;
    }
    if (/login|signin|sign_in|auth|2fa|totp|verify|credential|check|登录|校验|验证|凭证/.test(hint)) {
      return 2;
    }
    return 3;
  }

  function buildOrderProgress(o) {
    var rawMsg = String(o.message || o.error || o.failReason || "").trim();
    var displayMsg = neutralizeChannelCopy(rawMsg);
    var isRefunded = Number(o.refunded) === 1 || o.refunded === true;
    var normStatus = normalizeOrderStatus(o.status, rawMsg, o.uncertain);
    var isUncertain = Number(o.uncertain) === 1 && normStatus !== "Success" && normStatus !== "Failed" && normStatus !== "Cancelled";
    if (isUncertain) normStatus = "Uncertain";

    var taskId = resolveTaskId(o);
    var createdStr = formatShortTime(o.createdAt);
    var updatedStr = formatShortTime(o.updatedAt);
    var completedStr = formatShortTime(o.completedAt || o.updatedAt);
    var durationStr = (normStatus === "Success" || normStatus === "Failed" || normStatus === "Cancelled")
      ? formatDurationText(o.createdAt, o.completedAt || o.updatedAt)
      : formatDurationText(o.createdAt, "");

    var queueAhead = o.queueCount != null ? o.queueCount : (o.queuePosition != null ? o.queuePosition : null);
    var queueWait = neutralizeChannelCopy(o.queueWaitText || o.estimatedWait || "");
    var globalWaiting = state.channelQueue && state.channelQueue.waiting;
    var globalProcessing = state.channelQueue && state.channelQueue.processing;

    var queueParts = [];
    if (queueAhead != null) {
      queueParts.push("排队第 " + formatNumber(Number(queueAhead) + 1) + " 位 · 前方排队 " + formatNumber(queueAhead) + " 人");
    }
    if (queueWait) queueParts.push(queueWait);
    var queueText = queueParts.join(" · ");
    var globalQueueText = isChannelPausedOrMaint()
      ? (state.stats.activeCount != null ? "通道暂停/维护期间 · 当前存量待处理 " + formatNumber(state.stats.activeCount) + " 单" : "通道暂停/维护期间，恢复后自动继续处理")
      : ((globalWaiting != null || globalProcessing != null)
        ? ("当前全网排队 " + formatNumber(globalWaiting) + " · 处理中 " + formatNumber(globalProcessing))
        : "");

    var steps = [];
    var timeline = [];
    var tone = "pending";
    var badgeText = "排队等待中";
    var badgeCls = "chip-amber";
    var badgeActive = false;
    var detailMain = "";
    var detailCode = "";
    var detailHint = "";
    var diagnosis = null;

    if (normStatus === "Submitting") {
      tone = "running";
      badgeText = "提交确认中";
      badgeCls = "chip-indigo";
      badgeActive = true;
      steps = [
        { num: 1, label: "1. 提交排队", sub: "确认接单中", state: "active" },
        { num: 2, label: "2. 校验凭证", sub: "等待中", state: "idle" },
        { num: 3, label: "3. 开通订阅", sub: "等待中", state: "idle" },
        { num: 4, label: "4. 开通完成", sub: "待完成", state: "idle" }
      ];
      detailMain = displayMsg || "正在向代开通道提交任务并等待接单确认，通常数秒内完成。";
      detailHint = "如通道未能接单，系统会自动全额退回卡密额度，请勿重复提交。";
      timeline = [
        { state: "active", icon: "…", title: "提交排队", desc: "正在向代开通道发起接单确认" + (taskId ? "（任务 #" + taskId + "）" : ""), time: createdStr },
        { state: "idle", icon: "2", title: "校验凭证", desc: "待接单后自动验证 Google 账号密码与 2FA", time: "" },
        { state: "idle", icon: "3", title: "开通订阅", desc: "待凭证通过后自动开通 3 个月 Gemini Pro", time: "" },
        { state: "idle", icon: "4", title: "开通完成", desc: "完成后实时回传订阅到期状态", time: "" }
      ];
    } else if (normStatus === "Pending") {
      tone = "pending";
      badgeText = "排队等待中";
      badgeCls = "chip-amber";
      badgeActive = true;
      steps = [
        { num: 1, label: "1. 提交排队", sub: queueAhead != null ? ("第 " + formatNumber(Number(queueAhead) + 1) + " 位") : "排队等待中", state: "waiting" },
        { num: 2, label: "2. 校验凭证", sub: "待分配节点", state: "idle" },
        { num: 3, label: "3. 开通订阅", sub: "待执行", state: "idle" },
        { num: 4, label: "4. 开通完成", sub: "待完成", state: "idle" }
      ];
      detailMain = queueText || globalQueueText || "任务已成功入队，正在按提交顺序等待空闲执行节点。";
      if (rawMsg && rawMsg !== "正在同步最新状态...") {
        detailMain += "（" + displayMsg + "）";
      }
      detailHint = "排队期间请勿修改密码或手动登录账号；获取接单编号后可随时点击下方按钮自助取消并全额退回卡密额度。";
      timeline = [
        { state: "waiting", icon: "1", title: "提交排队", desc: (queueText ? "已入队 · " + queueText : "已入队，等待执行节点调度") + (taskId ? " · 任务 #" + taskId : ""), time: createdStr },
        { state: "idle", icon: "2", title: "校验凭证", desc: "轮到本单后将自动登录 Google 账号并校验 2FA 密钥", time: "" },
        { state: "idle", icon: "3", title: "开通订阅", desc: "校验通过后自动绑定并激活 3 个月 Gemini Advanced", time: "" },
        { state: "idle", icon: "4", title: "开通完成", desc: "系统每 8 秒自动同步，开通成功或失败均实时回传", time: "" }
      ];
    } else if (normStatus === "Running") {
      var runStage = detectRunningStage(o);
      tone = "running";
      badgeText = runStage === 2 ? "校验凭证中" : "正在开通中";
      badgeCls = "chip-sky";
      badgeActive = true;
      steps = [
        { num: 1, label: "1. 提交排队", sub: "已调度", state: "done" },
        { num: 2, label: "2. 校验凭证", sub: runStage === 2 ? "校验中" : "已接单校验", state: runStage === 2 ? "active" : "done" },
        { num: 3, label: "3. 开通订阅", sub: runStage === 3 ? "开通中" : "待执行", state: runStage === 3 ? "active" : "idle" },
        { num: 4, label: "4. 开通完成", sub: "待回传", state: "idle" }
      ];
      detailMain = displayMsg || (runStage === 2
        ? "执行节点已接单，正在登录 Google 账号并校验 2FA 与账号环境。"
        : "执行节点正在执行 3 个月 Gemini Advanced 会员订阅激活，请耐心等待。");
      detailHint = "处理期间请勿改密、勿重复提交；如手机弹出登录确认提示无需点击任何按钮。";
      timeline = [
        { state: "done", icon: "1", title: "提交排队", desc: "已出队并分配至自动执行节点" + (taskId ? "（#" + taskId + "）" : ""), time: createdStr },
        { state: runStage === 2 ? "active" : "done", icon: "2", title: "校验凭证", desc: runStage === 2 ? "正在登录账号并验证密码与 2FA 凭据" : "已开始账号登录与凭证环境校验", time: runStage === 2 ? updatedStr : "" },
        { state: runStage === 3 ? "active" : "idle", icon: "3", title: "开通订阅", desc: runStage === 3 ? (displayMsg || "正在自动激活 3 个月 Pro 会员权益") : "待凭证校验通过后自动发起订阅开通", time: runStage === 3 ? updatedStr : "" },
        { state: "idle", icon: "4", title: "开通完成", desc: "等待执行节点回传最终开通结果与到期时间", time: "" }
      ];
    } else if (normStatus === "Uncertain") {
      tone = "uncertain";
      badgeText = "核验确认中";
      badgeCls = "chip-amber";
      badgeActive = true;
      steps = [
        { num: 1, label: "1. 提交排队", sub: "已完成", state: "done" },
        { num: 2, label: "2. 校验凭证", sub: "已完成", state: "done" },
        { num: 3, label: "3. 开通订阅", sub: "已执行", state: "done" },
        { num: 4, label: "4. 核验确认中", sub: "结果核实", state: "warn" }
      ];
      detailMain = displayMsg || "已执行开通流程，正在二次核验订阅到账结果。";
      detailHint = "系统正在自动复核状态，若确认未开通将自动退回卡密额度，请稍后刷新查看。";
      timeline = [
        { state: "done", icon: "1", title: "提交排队", desc: "任务已成功提交并完成调度", time: createdStr },
        { state: "done", icon: "2", title: "校验凭证", desc: "已完成账号登录与凭证校验", time: "" },
        { state: "done", icon: "3", title: "开通订阅", desc: "已向订阅通道发起激活请求", time: "" },
        { state: "warn", icon: "?", title: "核验确认", desc: displayMsg || "正在复核最终到账结果，未到账自动退次", time: updatedStr }
      ];
    } else if (normStatus === "Success") {
      tone = "success";
      badgeText = "开通成功";
      badgeCls = "chip-emerald";
      steps = [
        { num: 1, label: "1. 提交排队", sub: "已完成", state: "success" },
        { num: 2, label: "2. 校验凭证", sub: "已通过", state: "success" },
        { num: 3, label: "3. 开通订阅", sub: "已激活", state: "success" },
        { num: 4, label: "4. 开通成功", sub: "已到账", state: "success" }
      ];
      detailMain = "已成功开通 3 个月 Gemini Advanced 高级会员！" + (o.subExpiry ? "（订阅到期：" + o.subExpiry + "）" : "");
      if (rawMsg && rawMsg !== "success" && rawMsg !== "ok") {
        detailMain += " · " + displayMsg;
      }
      detailHint = "请前往 Google Play 订阅页核实到期时间，并及时修改密码与 2FA 密钥以保障账号安全。";
      timeline = [
        { state: "success", icon: "1", title: "提交排队", desc: "已核销卡密并生成任务" + (taskId ? " #" + taskId : ""), time: createdStr },
        { state: "success", icon: "2", title: "校验凭证", desc: "Google 账号登录、2FA 与账号资格校验通过", time: "" },
        { state: "success", icon: "3", title: "开通订阅", desc: "3 个月 Gemini Pro 会员权益已成功激活", time: "" },
        { state: "success", icon: "4", title: "开通成功", desc: (o.subExpiry ? "已交付到账 · 到期时间 " + o.subExpiry : "已交付到账，可前往 Google Play 核实"), time: completedStr }
      ];
    } else {
      diagnosis = diagnoseOrderMessage(rawMsg, normStatus);
      tone = "failed";
      var isCancelled = normStatus === "Cancelled";
      badgeText = isCancelled
        ? (isRefunded ? "已取消 · 已退次" : "已取消")
        : (isRefunded ? "已失败 · 已退次" : "开通失败");
      badgeCls = "chip-rose";

      var step4Label = isCancelled
        ? (isRefunded ? "4. 已取消退次" : "4. 任务已取消")
        : (isRefunded ? "4. 失败已退次" : "4. 开通失败");
      var step4Sub = isRefunded ? "额度已退回" : "未完成";

      if (diagnosis.stage === 1) {
        steps = [
          { num: 1, label: "1. 提交排队", sub: "已撤回排队", state: "done" },
          { num: 2, label: "2. 校验凭证", sub: "未执行", state: "skipped" },
          { num: 3, label: "3. 开通订阅", sub: "未执行", state: "skipped" },
          { num: 4, label: step4Label, sub: step4Sub, state: "error" }
        ];
        timeline = [
          { state: "done", icon: "1", title: "提交排队", desc: "已提交排队并主动撤销任务" + (taskId ? " #" + taskId : ""), time: createdStr },
          { state: "skipped", icon: "-", title: "校验凭证", desc: "排队已取消，未进入登录校验阶段", time: "" },
          { state: "skipped", icon: "-", title: "开通订阅", desc: "未执行订阅开通", time: "" },
          { state: "error", icon: "4", title: isRefunded ? "取消退次" : "任务结束", desc: isRefunded ? "卡密额度已全额退回，可随时重新提交" : "排队任务已结束", time: completedStr }
        ];
      } else if (diagnosis.stage === 2) {
        steps = [
          { num: 1, label: "1. 提交排队", sub: "已完成", state: "done" },
          { num: 2, label: "2. 校验凭证", sub: "校验未通过", state: "error" },
          { num: 3, label: "3. 开通订阅", sub: "未执行", state: "skipped" },
          { num: 4, label: step4Label, sub: step4Sub, state: "error" }
        ];
        timeline = [
          { state: "done", icon: "1", title: "提交排队", desc: "已入队并分配至自动执行节点" + (taskId ? "（#" + taskId + "）" : ""), time: createdStr },
          { state: "error", icon: "!", title: "校验凭证", desc: diagnosis.title + (diagnosis.showRawCode ? "（" + displayMsg + "）" : ""), time: completedStr },
          { state: "skipped", icon: "-", title: "开通订阅", desc: "因前置登录/凭证校验失败，未发起订阅开通", time: "" },
          { state: "error", icon: "4", title: isRefunded ? "自动退次" : "任务失败", desc: isRefunded ? "本次未开通成功，卡密额度已自动全额退回" : "未开通成功，请排查后重试", time: completedStr }
        ];
      } else {
        steps = [
          { num: 1, label: "1. 提交排队", sub: "已完成", state: "done" },
          { num: 2, label: "2. 校验凭证", sub: "已通过", state: "done" },
          { num: 3, label: "3. 开通订阅", sub: "开通受阻", state: "error" },
          { num: 4, label: step4Label, sub: step4Sub, state: "error" }
        ];
        timeline = [
          { state: "done", icon: "1", title: "提交排队", desc: "已入队并分配至自动执行节点" + (taskId ? "（#" + taskId + "）" : ""), time: createdStr },
          { state: "done", icon: "2", title: "校验凭证", desc: "已完成账号登录并进入订阅激活阶段", time: "" },
          { state: "error", icon: "!", title: "开通订阅", desc: diagnosis.title + (diagnosis.showRawCode ? "（" + displayMsg + "）" : ""), time: completedStr },
          { state: "error", icon: "4", title: isRefunded ? "自动退次" : "任务失败", desc: isRefunded ? "本次未开通成功，卡密额度已自动全额退回" : "未开通成功，请排查后重试", time: completedStr }
        ];
      }
      detailMain = diagnosis.title;
      detailCode = diagnosis.showRawCode ? displayMsg : "";
      detailHint = diagnosis.advice;
    }

    return {
      normStatus: normStatus,
      isRefunded: isRefunded,
      taskId: taskId,
      tone: tone,
      badgeText: badgeText,
      badgeCls: badgeCls,
      badgeActive: badgeActive,
      steps: steps,
      timeline: timeline,
      detailMain: detailMain,
      detailCode: detailCode,
      detailHint: detailHint,
      createdStr: createdStr,
      updatedStr: updatedStr,
      completedStr: completedStr,
      durationStr: durationStr,
      queueAhead: queueAhead,
      queueWait: queueWait
    };
  }

  function isActiveStatus(status) {
    var norm = normalizeOrderStatus(status, "", 0);
    return norm === "Pending" || norm === "Running" || norm === "Submitting" || norm === "Uncertain";
  }

  function getDisplayedOrders() {
    if (state.searchMode) {
      return state.searchResults;
    }
    return state.tracked
      .map(function (t) {
        return state.ordersMap[t.id] || {
          id: t.id,
          orderNo: t.orderNo,
          cardCode: t.cardCode,
          email: t.email,
          status: "Pending",
          message: "正在同步最新状态..."
        };
      });
  }

  function computeOrderStats(list) {
    var counts = { total: 0, pending: 0, running: 0, success: 0, failed: 0, cancelled: 0, refunded: 0 };
    (list || []).forEach(function (o) {
      counts.total += 1;
      var st = normalizeOrderStatus(o.status, o.message, o.uncertain);
      if (st === "Success") counts.success += 1;
      else if (st === "Cancelled") counts.cancelled += 1;
      else if (st === "Failed") counts.failed += 1;
      else if (st === "Running" || st === "Uncertain") counts.running += 1;
      else counts.pending += 1;
      if (Number(o.refunded) === 1 || o.refunded === true) {
        counts.refunded += 1;
      }
    });
    return counts;
  }

  function summarizeOrderCounts(list) {
    var counts = computeOrderStats(list);
    var parts = [];
    if (counts.pending > 0) parts.push("排队 " + counts.pending);
    if (counts.running > 0) parts.push("处理中 " + counts.running);
    if (counts.success > 0) parts.push("成功 " + counts.success);
    if (counts.failed + counts.cancelled > 0) parts.push("失败/退次 " + (counts.failed + counts.cancelled));
    return parts.join(" · ");
  }

  function renderCardSummaryPanel() {
    var panel = $("cardSummaryPanel");
    if (!panel) return;
    var cs = state.cardSummary;
    if (!cs) {
      panel.hidden = true;
      panel.innerHTML = "";
      panel.className = "card-summary-panel";
      return;
    }

    panel.hidden = false;
    panel.className = "card-summary-panel" + (cs.valid ? "" : " is-err");

    var relatedOrders = [];
    if (state.searchMode && state.searchQuery === cs.code) {
      relatedOrders = state.searchResults;
    } else {
      relatedOrders = getDisplayedOrders().filter(function (o) {
        return getStoredCardCode(o) === cs.code;
      });
    }
    var oStats = computeOrderStats(relatedOrders);
    var activeOrders = oStats.pending + oStats.running;

    if (!cs.valid) {
      panel.innerHTML =
        '<div class="card-summary-head">' +
          '<div class="card-summary-id"><span class="mono">' + escapeHtml(cs.code) + '</span><span class="chip chip-rose">卡密无效</span></div>' +
          '<div class="card-summary-actions">' +
            '<button type="button" class="copy-mini-btn" data-card-recheck="' + escapeHtml(cs.code) + '">重新检测</button>' +
          '</div>' +
        '</div>' +
        '<div class="helper-muted">' + escapeHtml(cs.error || "未查到有效 3 个月代开卡密信息。") + '</div>';
      return;
    }

    var q = getCardQuotaNumbers(cs.card);
    var statusChipCls = q.remainingUses > 0 ? "chip-emerald" : "chip-amber";
    var statusChipText = q.remainingUses > 0
      ? ("有效" + (cs.card.status ? " · " + cs.card.status : ""))
      : "次数已用尽";
    var checkedClock = cs.checkedAt ? " · 核验于 " + formatClockTime(cs.checkedAt) : "";

    panel.innerHTML =
      '<div class="card-summary-head">' +
        '<div class="card-summary-id">' +
          '<span class="mono">' + escapeHtml(cs.code) + '</span>' +
          '<span class="chip ' + statusChipCls + '">' + escapeHtml(statusChipText) + '</span>' +
          '<span class="helper-muted">一站式卡密体检' + escapeHtml(checkedClock) + '</span>' +
        '</div>' +
        '<div class="card-summary-actions">' +
          '<button type="button" class="copy-mini-btn" data-card-recheck="' + escapeHtml(cs.code) + '">刷新余额</button>' +
          (q.remainingUses > 0 ? '<button type="button" class="retry-mini-btn" data-card-fill="' + escapeHtml(cs.code) + '">填入表单</button>' : '') +
          '<button type="button" class="copy-mini-btn" data-card-close="1">收起</button>' +
        '</div>' +
      '</div>' +
      '<div class="card-summary-grid tabular">' +
        '<div class="card-summary-stat ' + (q.remainingUses > 0 ? 'is-ok' : 'is-err') + '"><span>剩余次数</span><strong>' + formatNumber(q.remainingUses) + ' / ' + formatNumber(q.maxUses) + '</strong></div>' +
        '<div class="card-summary-stat"><span>已用次数</span><strong>' + formatNumber(q.usedCount) + '</strong></div>' +
        '<div class="card-summary-stat is-cobalt"><span>历史订单</span><strong>' + formatNumber(oStats.total) + '</strong></div>' +
        '<div class="card-summary-stat is-ok"><span>开通成功</span><strong>' + formatNumber(oStats.success) + '</strong></div>' +
        '<div class="card-summary-stat is-err"><span>失败 / 取消</span><strong>' + formatNumber(oStats.failed) + ' / ' + formatNumber(oStats.cancelled) + '</strong></div>' +
        '<div class="card-summary-stat is-gilt"><span>已退次数</span><strong>' + formatNumber(oStats.refunded) + '</strong></div>' +
      '</div>' +
      '<div class="helper-muted">名下汇总：共 ' + formatNumber(oStats.total) + ' 单（成功 ' + formatNumber(oStats.success) + ' · 进行中 ' + formatNumber(activeOrders) + ' · 失败 ' + formatNumber(oStats.failed) + ' · 取消 ' + formatNumber(oStats.cancelled) + ' · 已退次 ' + formatNumber(oStats.refunded) + '）</div>' +
      (cs.proofText ? '<div id="cardBalanceProof" class="card-balance-proof">' + escapeHtml(cs.proofText) + '</div>' : '');
  }

  var cardSummaryPanelEl = $("cardSummaryPanel");
  if (cardSummaryPanelEl) {
    cardSummaryPanelEl.addEventListener("click", function (e) {
      var recheckBtn = e.target && e.target.closest ? e.target.closest("[data-card-recheck]") : null;
      if (recheckBtn) {
        var code = recheckBtn.getAttribute("data-card-recheck");
        if (code) {
          recheckBtn.disabled = true;
          recheckBtn.textContent = "核验中...";
          recheckCardBalance(code, "manual");
        }
        return;
      }
      var fillBtn = e.target && e.target.closest ? e.target.closest("[data-card-fill]") : null;
      if (fillBtn) {
        var fillCode = fillBtn.getAttribute("data-card-fill");
        if (fillCode) {
          setMode("single");
          $("singleCardCode").value = fillCode;
          checkCardKey(fillCode);
          if ($("singleEmail") && typeof $("singleEmail").focus === "function") {
            $("singleEmail").focus();
          }
        }
        return;
      }
      var closeBtn = e.target && e.target.closest ? e.target.closest("[data-card-close]") : null;
      if (closeBtn) {
        state.cardSummary = null;
        renderCardSummaryPanel();
      }
    });
  }

  function renderOrderCard(o) {
    var p = buildOrderProgress(o);
    var canCancel = p.normStatus === "Pending" && Boolean(p.taskId);
    var waitingTaskId = p.normStatus === "Pending" && !p.taskId;
    var canRetry = (p.normStatus === "Failed" || p.normStatus === "Cancelled") && Boolean(o.email);
    var primaryNo = o.orderNo || o.id;
    var timeMetaParts = [];
    if (p.createdStr) timeMetaParts.push("提交于 " + p.createdStr);
    if (p.durationStr) {
      timeMetaParts.push((p.normStatus === "Success" || p.normStatus === "Failed" || p.normStatus === "Cancelled" ? "总耗时 " : "已进行 ") + p.durationStr);
    }

    var stepperHtml = '<div class="order-stepper" role="list" aria-label="代开 4 阶段进度">' +
      p.steps.map(function (st) {
        return '<div class="order-step is-' + st.state + '" role="listitem">' +
          '<div class="order-step-bar is-' + st.state + '"></div>' +
          '<span class="order-step-title">' + escapeHtml(st.label) + '</span>' +
          '<span class="order-step-sub">' + escapeHtml(st.sub) + '</span>' +
        '</div>';
      }).join("") +
    '</div>';

    var detailTags = [];
    if (o.subExpiry) {
      detailTags.push('<span class="chip chip-emerald">有效期至 ' + escapeHtml(o.subExpiry) + '</span>');
    }
    if (p.normStatus === "Pending" && p.queueAhead != null) {
      detailTags.push('<span class="chip chip-amber tabular">第 ' + escapeHtml(formatNumber(Number(p.queueAhead) + 1)) + ' 位 · 前方 ' + escapeHtml(formatNumber(p.queueAhead)) + ' 人</span>');
    }
    if ((p.normStatus === "Failed" || p.normStatus === "Cancelled") && p.isRefunded) {
      detailTags.push('<span class="chip chip-emerald">已自动退回额度</span>');
    }

    var extraLinkHtml = "";
    if (p.normStatus === "Success") {
      extraLinkHtml = ' <a class="order-detail-link" href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer">前往 Google Play 订阅页核实 ↗</a>';
    } else if (p.normStatus === "Failed") {
      extraLinkHtml = ' <a class="order-detail-link" href="/sub3-guide#messages">查看报错排查指南 ↗</a> · <a class="order-detail-link" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">联系 Telegram @ESMORANG ↗</a>';
    } else if (p.normStatus === "Uncertain") {
      extraLinkHtml = ' <a class="order-detail-link" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">联系 Telegram @ESMORANG ↗</a>';
    }

    var detailBoxHtml = '<div class="order-detail-box tone-' + p.tone + '">' +
      '<div class="order-detail-head">' +
        '<span class="order-email mono">' + escapeHtml(o.email || primaryNo) + '</span>' +
        (detailTags.length > 0 ? '<div class="order-detail-tags">' + detailTags.join("") + '</div>' : '') +
      '</div>' +
      '<div class="order-detail-main">' +
        escapeHtml(p.detailMain) +
        (p.detailCode ? '<span class="order-error-code mono">' + escapeHtml(p.detailCode) + '</span>' : '') +
      '</div>' +
      (p.detailHint ? '<div class="order-detail-hint">' + escapeHtml(p.detailHint) + extraLinkHtml + '</div>' : '') +
    '</div>';

    var timelineHtml = '<div class="order-timeline">' +
      '<div class="order-timeline-head">' +
        '<span>代开进程明细</span>' +
        '<span class="mono tabular">' + escapeHtml(timeMetaParts.join(" · ") || "实时同步中") + '</span>' +
      '</div>' +
      '<ol class="order-timeline-list">' +
        p.timeline.map(function (item) {
          return '<li class="order-timeline-item is-' + item.state + '">' +
            '<span class="timeline-dot is-' + item.state + '" aria-hidden="true">' + escapeHtml(item.icon) + '</span>' +
            '<span class="timeline-content"><strong>' + escapeHtml(item.title) + '</strong>' + escapeHtml(item.desc) + '</span>' +
            (item.time ? '<span class="timeline-time mono tabular">' + escapeHtml(item.time) + '</span>' : '') +
          '</li>';
        }).join("") +
      '</ol>' +
    '</div>';

    return '<article class="order-card tone-' + p.tone + '" data-order-id="' + escapeHtml(o.id) + '">' +
      '<div class="order-top">' +
        '<div class="order-id-group">' +
          '<span class="order-no-pill mono">' + escapeHtml(primaryNo) + '</span>' +
          (p.taskId ? '<span class="order-task-tag mono">#' + escapeHtml(p.taskId) + '</span>' : '') +
          (o.cardCode && o.cardCode !== primaryNo ? '<span class="order-task-tag mono">卡密 ' + escapeHtml(o.cardCode) + '</span>' : '') +
        '</div>' +
        '<span class="order-status-pill ' + p.badgeCls + '">' +
          '<span class="order-status-dot' + (p.badgeActive ? ' is-active' : '') + '" aria-hidden="true"></span>' +
          '<span>' + escapeHtml(p.badgeText) + '</span>' +
        '</span>' +
      '</div>' +
      stepperHtml +
      detailBoxHtml +
      timelineHtml +
      '<div class="order-actions">' +
        '<div class="order-actions-left">' +
          '<button type="button" class="copy-mini-btn" data-copy="' + escapeHtml(primaryNo) + '" data-copy-label="复制单号">复制单号</button>' +
          (p.taskId ? '<button type="button" class="copy-mini-btn" data-copy="' + escapeHtml(p.taskId) + '" data-copy-label="复制任务号">复制任务号</button>' : '') +
        '</div>' +
        '<div class="order-actions-right">' +
          (canRetry ? '<button type="button" class="retry-mini-btn" data-retry-order-id="' + escapeHtml(o.id) + '">回填邮箱重试</button>' : '') +
          (canCancel ? '<button type="button" class="cancel-btn" data-cancel-id="' + escapeHtml(o.id) + '">取消排队并退回额度</button>' : '') +
          (waitingTaskId ? '<span class="order-wait-tag">等待接单编号后可取消</span>' : '') +
        '</div>' +
      '</div>' +
    '</article>';
  }

  function renderOrders() {
    var list = getDisplayedOrders();
    var emptyEl = $("ordersEmpty");
    var listEl = $("ordersList");
    var toolbar = $("ordersToolbar");
    var summary = $("ordersSummary");
    var backBtn = $("exitSearchBtn");
    var clearBtn = $("clearTrackedBtn");
    var countText = list.length > 0 ? summarizeOrderCounts(list) : "";
    var syncClock = state.lastSyncedAt ? (" · 同步 " + formatClockTime(state.lastSyncedAt)) : "";

    renderCardSummaryPanel();

    if (state.searchMode) {
      toolbar.hidden = false;
      summary.textContent = "查询「" + state.searchQuery + "」命中 " + list.length + " 条" + (countText ? " · " + countText : "") + syncClock;
      backBtn.hidden = false;
      clearBtn.hidden = true;
    } else if (list.length > 0) {
      toolbar.hidden = false;
      summary.textContent = "本地追踪 " + list.length + " 条" + (countText ? " · " + countText : "") + syncClock;
      backBtn.hidden = true;
      clearBtn.hidden = false;
    } else {
      toolbar.hidden = true;
      backBtn.hidden = true;
      clearBtn.hidden = true;
    }

    if (list.length === 0) {
      emptyEl.hidden = false;
      listEl.hidden = true;
      $("emptyTitle").textContent = state.searchMode ? "未查到匹配订单" : "等待提交 3 个月代开任务";
      $("emptyDesc").textContent = state.searchMode
        ? (state.cardSummary && state.cardSummary.valid
          ? "该卡密有效且暂无历史代开订单，可直接点击上方「填入表单」提交。"
          : "未找到与「" + state.searchQuery + "」关联的 3 个月代开记录，请核对邮箱、卡密或单号。")
        : "填入卡密、Google 账号邮箱、密码和 2FA 密钥后提交，此处将自动同步排队与开通结果。";
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;
    listEl.innerHTML = list.map(renderOrderCard).join("");
  }

  $("ordersList").addEventListener("click", async function (e) {
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      var val = copyBtn.getAttribute("data-copy");
      var origLabel = copyBtn.getAttribute("data-copy-label") || "复制单号";
      var copiedMini = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(val);
          copiedMini = true;
        }
      } catch (err) {}
      if (!copiedMini) {
        copiedMini = fallbackCopyText(val);
      }
      if (copiedMini) {
        copyBtn.textContent = "已复制";
        setTimeout(function () { copyBtn.textContent = origLabel; }, 1400);
      }
      return;
    }

    var retryBtn = e.target.closest("[data-retry-order-id]");
    if (retryBtn) {
      var retryId = normalizeOrderId(retryBtn.getAttribute("data-retry-order-id"));
      var retryList = getDisplayedOrders();
      var retryOrder = retryList.find(function (x) { return normalizeOrderId(x.id) === retryId; }) || state.ordersMap[retryId];
      if (!retryOrder) return;
      setMode("single");
      if (retryOrder.email) $("singleEmail").value = retryOrder.email;
      var savedCard = getStoredCardCode(retryOrder);
      if (savedCard && savedCard.indexOf("*") === -1) {
        $("singleCardCode").value = savedCard;
      }
      var pwdEl = $("singlePassword");
      if (pwdEl) {
        pwdEl.focus();
        if (pwdEl.scrollIntoView) pwdEl.scrollIntoView({ behavior: "smooth", block: "center" });
      }
      setAlert($("singleAlert"), "info", "已回填账号邮箱，请核对修正密码或 2FA 密钥后重新提交。");
      return;
    }

    var cancelBtn = e.target.closest("[data-cancel-id]");
    if (cancelBtn) {
      if (cancelBtn.disabled) return;
      var orderId = normalizeOrderId(cancelBtn.getAttribute("data-cancel-id"));
      var list = getDisplayedOrders();
      var order = list.find(function (x) { return normalizeOrderId(x.id) === orderId; }) || state.ordersMap[orderId];
      if (!order) return;

      var cardCode = getStoredCardCode(order);
      if (!cardCode || cardCode.indexOf("*") !== -1) {
        cardCode = window.prompt("请输入下单时使用的完整卡密以校验归属并取消排队：", "");
        if (!cardCode || !cardCode.trim()) return;
        cardCode = cardCode.trim();
      } else if (!window.confirm("确认取消该排队任务并立即退回卡密额度？")) {
        return;
      }

      cancelBtn.disabled = true;
      cancelBtn.textContent = "取消中...";
      try {
        var res = await apiJson("/api/geminipro", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "cancel_sub3",
            orderId: orderId,
            cardCode: cardCode
          })
        });
        var d = res.data || {};
        if (!res.ok || !d.success) {
          window.alert(neutralizeChannelCopy(d.message || d.error || "取消失败，任务可能已进入开通中状态。"));
          cancelBtn.disabled = false;
          cancelBtn.textContent = "取消排队并退回额度";
          return;
        }
        state.pollSeq += 1;
        var updatedOrder;
        if (d.order) {
          updatedOrder = Object.assign({}, order, d.order, { id: orderId });
        } else {
          updatedOrder = Object.assign({}, order, { id: orderId, status: "Failed", refunded: 1, message: neutralizeChannelCopy(d.message || "任务已取消，卡密额度已退回") });
        }
        state.ordersMap[orderId] = updatedOrder;
        state.knownOrderStatuses[orderId] = "Cancelled";
        if (state.searchMode) {
          state.searchResults = state.searchResults.map(function (item) {
            return normalizeOrderId(item.id) === orderId ? updatedOrder : item;
          });
        }
        renderOrders();
        recheckCardBalance(cardCode, "cancel");
      } catch (err) {
        window.alert(neutralizeChannelCopy(err.message || "取消请求失败，请稍后刷新查看。"));
        cancelBtn.disabled = false;
        cancelBtn.textContent = "取消排队并退回额度";
      }
    }
  });

  async function pollTrackedOrders() {
    if (state.pollInFlight) return;
    if (state.searchMode) {
      if (state.searchQuery) await runQuery(state.searchQuery, true);
      return;
    }
    var ids = state.tracked.map(function (t) { return normalizeOrderId(t.id); }).filter(Boolean).slice(0, 40);
    if (ids.length === 0) return;
    var myPollSeq = ++state.pollSeq;
    state.pollInFlight = true;
    try {
      var res = await apiJson("/api/geminipro?orderIds=" + encodeURIComponent(ids.join(",")));
      if (!res.ok || myPollSeq !== state.pollSeq || state.searchMode) return;
      var d = res.data || {};
      applyConfig(d);
      state.lastSyncedAt = Date.now();
      if (Array.isArray(d.orders)) {
        d.orders.forEach(function (o) {
          var oid = o ? normalizeOrderId(o.id) : "";
          if (oid) {
            state.ordersMap[oid] = Object.assign({}, state.ordersMap[oid] || {}, o, { id: oid });
          }
        });
        processOrderTransitions(d.orders);
      }
      renderOrders();
    } catch (e) {} finally {
      state.pollInFlight = false;
    }
  }

  function isLikelyCardQuery(q) {
    var trimmed = String(q || "").trim();
    if (trimmed.length < 4) return false;
    if (trimmed.indexOf("@") !== -1) return false;
    if (/^SUB3-\\d{10,}-[A-Z0-9]+$/i.test(trimmed)) return false;
    if (/^sub3_\\d+/i.test(trimmed)) return false;
    return true;
  }

  async function runQuery(q, silent, opts) {
    var options = opts || {};
    var trimmed = String(q || "").trim();
    if (!trimmed) {
      state.querySeq += 1;
      state.searchMode = false;
      state.searchQuery = "";
      state.cardSummary = null;
      renderOrders();
      await Promise.allSettled([pollTrackedOrders(), refreshTelemetry()]);
      return;
    }
    if (trimmed.length < 4) {
      if (!silent) window.alert("查询关键字过短，请输入完整的邮箱、卡密或单号（至少 4 个字符）。");
      return;
    }
    var myQuerySeq = ++state.querySeq;
    var btn = $("refreshOrdersBtn");
    if (!silent) {
      btn.disabled = true;
      btn.textContent = "查询中...";
    }
    var shouldCheckCard = Boolean(options.forceCardCheck || (!silent && isLikelyCardQuery(trimmed)));
    try {
      var tasks = [apiJson("/api/geminipro?q=" + encodeURIComponent(trimmed))];
      if (shouldCheckCard) {
        tasks.push(apiJson("/api/orders?checkCard=" + encodeURIComponent(trimmed) + "&channel=sub3"));
      }
      var settled = await Promise.allSettled(tasks);
      if (myQuerySeq !== state.querySeq) return;

      if (settled[0].status !== "fulfilled") {
        throw settled[0].reason || new Error("查询失败，请稍后重试");
      }
      var res = settled[0].value;
      var d = res.data || {};
      if (!res.ok) {
        if (!silent) window.alert(neutralizeChannelCopy(d.error || d.message || "查询失败，请稍后重试"));
        return;
      }

      applyConfig(d);
      state.lastSyncedAt = Date.now();
      state.searchMode = true;
      state.searchQuery = trimmed;
      state.searchResults = Array.isArray(d.orders) ? d.orders.map(function (o) {
        var oid = o ? normalizeOrderId(o.id) : "";
        return oid ? Object.assign({}, o, { id: oid }) : o;
      }) : [];
      state.searchResults.forEach(function (o) {
        var oid = o ? normalizeOrderId(o.id) : "";
        if (oid) {
          state.ordersMap[oid] = Object.assign({}, state.ordersMap[oid] || {}, o, { id: oid });
        }
      });

      if (shouldCheckCard && settled[1] && settled[1].status === "fulfilled") {
        var cardRes = settled[1].value;
        var cardData = cardRes.data || {};
        if (cardRes.ok && cardData.valid && cardData.card) {
          state.cardSummary = {
            code: trimmed,
            valid: true,
            card: cardData.card,
            checkedAt: Date.now(),
            proofText: "",
            error: ""
          };
        } else if (options.forceCardCheck) {
          state.cardSummary = {
            code: trimmed,
            valid: false,
            card: null,
            checkedAt: Date.now(),
            proofText: "",
            error: neutralizeChannelCopy(cardData.message || cardData.error || "卡密无效或不属于 3 个月代开通道")
          };
        } else {
          state.cardSummary = null;
        }
      } else if (!silent) {
        state.cardSummary = null;
      }

      processOrderTransitions(state.searchResults);
      renderOrders();
    } catch (err) {
      if (!silent && myQuerySeq === state.querySeq) window.alert(neutralizeChannelCopy(err.message || "查询失败，请稍后重试"));
    } finally {
      if (!silent && myQuerySeq === state.querySeq) {
        btn.disabled = false;
        btn.textContent = "查询";
      }
    }
  }

  $("queryForm").addEventListener("submit", function (e) {
    e.preventDefault();
    runQuery($("queryInput").value, false);
  });

  $("exitSearchBtn").addEventListener("click", function () {
    state.querySeq += 1;
    $("queryInput").value = "";
    state.searchMode = false;
    state.searchQuery = "";
    state.cardSummary = null;
    renderOrders();
  });

  $("clearTrackedBtn").addEventListener("click", function () {
    if (!window.confirm("仅清除本浏览器本地追踪列表（不影响已提交的线上任务），确认清除？")) return;
    state.tracked = [];
    state.ordersMap = {};
    state.knownOrderStatuses = {};
    state.cardSummary = null;
    saveTracked();
    renderOrders();
  });

  /* Timers: 1s sync countdown (keeps background polling for active orders) + ticker + 20s telemetry refresh */
  setInterval(function () {
    var list = getDisplayedOrders();
    var hasActive = list.some(function (o) { return isActiveStatus(o.status); });
    var badge = $("syncBadge");
    if (!hasActive) {
      state.pollCountdown = POLL_INTERVAL_SEC;
      state.hiddenPollTick = 0;
      if (badge) badge.textContent = "读秒同步";
      return;
    }
    if (document.hidden) {
      state.hiddenPollTick += 1;
      if (state.hiddenPollTick >= HIDDEN_POLL_INTERVAL_SEC) {
        state.hiddenPollTick = 0;
        pollTrackedOrders();
      }
      return;
    }
    state.hiddenPollTick = 0;
    state.pollCountdown -= 1;
    if (state.pollCountdown <= 0) {
      state.pollCountdown = POLL_INTERVAL_SEC;
      pollTrackedOrders();
    }
    if (badge) badge.textContent = state.pollCountdown + "s 后同步";
  }, 1000);

  setInterval(function () {
    if (document.hidden) return;
    renderLiveTicker(true);
  }, 4500);

  setInterval(function () {
    if (document.hidden) return;
    refreshTelemetry();
  }, 20000);

  /* Support contact copy buttons */
  function fallbackCopyText(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      var ok = document.execCommand && document.execCommand("copy");
      document.body.removeChild(ta);
      return Boolean(ok);
    } catch (e) {
      return false;
    }
  }

  function showSupportCopyStatus(msg) {
    var statusEl = $("supportCopyStatus");
    if (!statusEl) return;
    statusEl.hidden = false;
    statusEl.textContent = msg;
    if (showSupportCopyStatus._timer) clearTimeout(showSupportCopyStatus._timer);
    showSupportCopyStatus._timer = setTimeout(function () {
      statusEl.hidden = true;
      statusEl.textContent = "";
    }, 2600);
  }

  if (typeof document.addEventListener === "function") {
    document.addEventListener("click", async function (e) {
      var btn = e.target && e.target.closest ? e.target.closest("[data-copy-text]") : null;
      if (!btn) return;
      var text = btn.getAttribute("data-copy-text") || "";
      if (!text) return;
      var msg = btn.getAttribute("data-copy-msg") || ("已复制：" + text);
      var origLabel = btn.getAttribute("data-orig-label") || btn.textContent;
      btn.setAttribute("data-orig-label", origLabel);
      var copied = false;
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(text);
          copied = true;
        }
      } catch (err) {}
      if (!copied) {
        copied = fallbackCopyText(text);
      }
      if (copied) {
        btn.textContent = "已复制";
        showSupportCopyStatus(msg);
      } else {
        btn.textContent = "请手动复制";
        showSupportCopyStatus("复制失败，请手动复制：" + text);
      }
      if (btn._copyTimer) clearTimeout(btn._copyTimer);
      btn._copyTimer = setTimeout(function () {
        btn.textContent = origLabel;
      }, 1800);
    });
  }

  /* Initial boot */
  syncNotificationUi();
  renderMatrix([]);
  renderOrders();
  refreshTelemetry();
  if (state.tracked.length > 0) {
    pollTrackedOrders();
  }
})();
`;

function escapeHtmlAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderSub3Page({ shopUrl = "https://esmorang.dev/workshop/gemini-3m/", cspNonce = "" } = {}) {
  const safeShopUrl = escapeHtmlAttr(shopUrl);
  const nonceAttr = cspNonce ? ` nonce="${escapeHtmlAttr(cspNonce)}"` : "";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Gemini Advanced 三个月会员代开 | ESMORANG AI 自助核销中心</title>
  <meta name="description" content="ESMORANG AI 自助核销中心：Gemini Advanced 三个月高级会员卡密自助兑换、一站式卡密查询、批量预检与提交、实时排队进度同步与自助取消退次。" />
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />
  <style>${SHARED_STYLES}</style>
  <script${nonceAttr}>
    (function () {
      try {
        if (localStorage.getItem("esmo_sub3_theme") === "dark") {
          document.documentElement.setAttribute("data-theme", "dark");
        }
      } catch (e) {}
    })();
  </script>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/">
        <span class="brand-icon">${BRAND_MARK_SVG}</span>
        <span class="brand-title">ESMORANG AI 自助核销中心</span>
      </a>
      <div class="topbar-actions">
        <a class="nav-btn nav-btn-primary" href="${safeShopUrl}" target="_blank" rel="noopener noreferrer">购买卡密</a>
        <a class="nav-btn" href="/sub3-guide">图文教程</a>
        <button id="themeToggle" class="nav-btn icon-btn" type="button" aria-label="切换深色/浅色模式" title="切换深色/浅色模式">${THEME_ICON_SVG}</button>
      </div>
    </div>
  </header>

  <main class="container">
    <section class="hero">
      <h1><span class="gemini-gradient">Gemini Advanced</span> 三个月会员代开</h1>
      <p class="hero-sub">3 个月专用卡密自助核销。密码与 2FA 仅加密透传不落库，未成功开通自动退回额度。</p>
    </section>

    <section class="card telemetry" aria-label="通道实时状态">
      <div class="card-pad">
        <div class="telemetry-top">
          <div class="telemetry-status-group">
            <span id="channelStatusPill" class="status-pill is-ok">
              <span class="status-dot" aria-hidden="true"></span>
              <span id="queueStateTag">检测中</span>
            </span>
            <span class="sync-source-note">实时状态</span>
          </div>
          <span id="telemetryUpdatedAt" class="sync-source-note mono tabular">同步中...</span>
        </div>

        <div class="telemetry-kpi-grid tabular" aria-label="通道真实运行指标">
          <div class="telemetry-kpi is-emphasis">
            <span class="telemetry-kpi-label">近 500 单实测通过率</span>
            <strong id="realPassRateValue" class="telemetry-kpi-value">--.-%</strong>
            <span id="realPassSampleText" class="telemetry-kpi-sub">近 500 单结单统计</span>
          </div>
          <div class="telemetry-kpi">
            <span class="telemetry-kpi-label">88 格窗口参考率</span>
            <strong id="passRateValue" class="telemetry-kpi-value">--.-%</strong>
            <span id="windowSampleText" class="telemetry-kpi-sub">近 88 格状态矩阵</span>
          </div>
          <div class="telemetry-kpi">
            <span class="telemetry-kpi-label">平均耗时</span>
            <strong id="avgDurationValue" class="telemetry-kpi-value">--</strong>
            <span id="avgDurationSampleText" class="telemetry-kpi-sub">近 500 单均值</span>
          </div>
          <div id="queueMetricCard" class="telemetry-kpi">
            <span id="queueMetricLabel" class="telemetry-kpi-label">排队 / 处理中</span>
            <strong id="queueMetricValue" class="telemetry-kpi-value">-- / --</strong>
            <span id="queueMetricSub" class="telemetry-kpi-sub">当前实时队列</span>
          </div>
        </div>

        <p id="telemetrySampleNote" class="telemetry-sample-note">口径说明：实测通过率按近 500 单最终结单统计（不含进行中存量）；88 格窗口参考率对应下方状态矩阵。</p>

        <div id="channelStatusBanner" class="channel-banner" aria-label="通道状态提示" hidden>
          <div class="channel-banner-main">
            <div id="channelBannerIcon" class="channel-banner-icon" aria-hidden="true">${PAUSE_ICON_SVG}</div>
            <div class="channel-banner-copy">
              <div class="channel-banner-head">
                <h2 id="channelBannerTitle" class="channel-banner-title">新订单提交暂时暂停</h2>
                <span class="channel-banner-tag">实时状态</span>
              </div>
              <p id="channelBannerBody" class="channel-banner-body">激活队列目前过长，新订单暂停接收一段时间。你仍然可以提交卡密——你的账号会被保存，订单恢复后自动提交（未成功仍自动退回额度）。</p>
            </div>
          </div>
        </div>

        <div class="matrix-wrap">
          <div id="statusMatrix" class="matrix" role="img" aria-label="近期通道任务通过率状态矩阵"></div>
        </div>

        <div class="telemetry-foot">
          <span class="ticker-line mono">
            <span class="live-tag">LIVE</span>
            <span id="liveTickerText">正在同步通道实时状态与统计数据...</span>
          </span>
        </div>

        <details id="announceBanner" class="announce-details" aria-label="通道公告">
          <summary class="announce-summary">
            <span id="announceBadge" class="status-pill">通道运行中</span>
            <span id="announceTitle" class="announce-summary-title">24 小时自动排队代开，未开通成功自动退回额度</span>
            <span class="announce-toggle-label" aria-hidden="true"></span>
          </summary>
          <p id="announceBody" class="announce-body">提交前请确认：关闭 Google 付款资料、退出所有家庭群组、账号位于支持地区且已完成年龄验证，并填写 32 位 2FA 密钥（非 6 位验证码），优先使用可信老号。
排队期间请勿修改密码或手动登录；未成功开通或排队中主动取消均自动全额退回卡密额度。</p>
        </details>
      </div>
    </section>

    <section class="workspace">
      <!-- Primary: Redemption Form -->
      <div class="card">
        <div class="card-pad">
          <div class="panel-head">
            <div class="panel-title">提交核销</div>
            <div class="segment" role="tablist" aria-label="提交方式">
              <button id="tabSingle" class="active" type="button" role="tab">单个提交</button>
              <button id="tabBatch" type="button" role="tab">批量提交</button>
            </div>
          </div>

          <!-- Single Mode -->
          <div id="singleFormWrap">
            <form id="singleForm" novalidate>
              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">1</span>填写代开卡密</span>
                  <div class="step-actions">
                    <button id="pasteCardBtn" class="text-btn" type="button">粘贴卡密</button>
                    <button id="inspectCardBtn" class="text-btn" type="button">查余额与订单</button>
                    <a class="text-btn" href="${safeShopUrl}" target="_blank" rel="noopener noreferrer">购买卡密 ↗</a>
                  </div>
                </div>
                <div class="input-row">
                  <input id="singleCardCode" class="input mono" type="text" autocomplete="off" spellcheck="false" placeholder="输入或粘贴 3 个月代开卡密" required />
                  <button id="checkCardBtn" class="check-card-btn" type="button">预检卡密</button>
                </div>
                <div id="cardCheckStatus" class="card-status" hidden></div>
              </div>

              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">2</span>Google 账号与 2FA</span>
                  <div class="step-actions">
                    <a class="text-btn" href="/sub3-guide">图文教程</a>
                    <span class="helper-muted">仅加密透传不落库</span>
                  </div>
                </div>
                <div class="field-stack">
                  <input id="singleEmail" class="input" type="email" autocomplete="off" placeholder="Google 邮箱（必填，如 you@gmail.com）" required />
                  <div class="input-row">
                    <input id="singlePassword" class="input input-with-btn" type="password" autocomplete="new-password" placeholder="账号密码（必填）" required />
                    <button id="togglePwdBtn" class="input-inline-btn" type="button">显示</button>
                  </div>

                  <div class="switch-row">
                    <span id="singleTwofaLabel" class="switch-label-meta"><strong>2FA 密钥</strong> 32 位字符（非 6 位验证码）</span>
                    <button id="singleBackupToggle" class="switch-btn" type="button" aria-pressed="false">
                      <span class="switch-track"><span class="switch-thumb"></span></span>
                      <span>改用备用验证码</span>
                    </button>
                  </div>

                  <div id="singleTotpWrap">
                    <input id="singleTwofa" class="input mono" type="text" autocomplete="off" spellcheck="false" placeholder="粘贴 16～32 位 2FA 密钥（不含空格）" />
                  </div>

                  <div id="singleBackupWrap" hidden>
                    <div class="backup-grid backup-grid-3">
                      <input id="backupCode1" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="12345678" />
                      <input id="backupCode2" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="87654321" />
                      <input id="backupCode3" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="第3个备用码(可选)" />
                    </div>
                  </div>

                  <details class="optional-details">
                    <summary>填写辅助邮箱（可选）</summary>
                    <input id="singleRecoveryEmail" class="input" type="email" autocomplete="off" placeholder="Google 辅助邮箱（选填）" />
                  </details>
                </div>
              </div>

              <div id="singlePauseNote" class="pause-submit-note" hidden>
                <strong>当前暂停接收新单：</strong>你仍可直接提交卡密，账号会先安全保存，通道恢复后自动提交（未成功仍自动退回额度）。
              </div>
              <button id="singleSubmitBtn" class="submit-btn" type="submit">核销卡密 · 提交 3 个月代开</button>
              <div id="singleAlert" class="alert-box" hidden role="alert"></div>
            </form>
          </div>

          <!-- Batch Mode -->
          <div id="batchFormWrap" hidden>
            <form id="batchForm" novalidate>
              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">1</span>卡密列表（每行 1 个）</span>
                  <span id="batchCardCount" class="chip">0 条</span>
                </div>
                <textarea id="batchCards" class="textarea mono" rows="4" placeholder="SUB3-CARD-XXXXXXXX&#10;SUB3-CARD-YYYYYYYY&#10;（若只填 1 张多次卡密，将自动复用到下方所有账号；提交前将自动去重并逐卡预检余额）"></textarea>
              </div>

              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">2</span>Google 账号列表</span>
                  <div class="step-actions">
                    <button id="batchBackupToggle" class="switch-btn" type="button" aria-pressed="false">
                      <span class="switch-track"><span class="switch-thumb"></span></span>
                      <span>改用备用验证码</span>
                    </button>
                    <span id="batchAccountCount" class="chip">0 / 100</span>
                  </div>
                </div>
                <textarea id="batchAccounts" class="textarea mono" rows="5" placeholder="you@gmail.com----密码----32位2FA密钥&#10;friend@gmail.com----密码----32位2FA密钥----辅助邮箱(可选)"></textarea>
                <div class="step-foot">
                  <span id="batchFormatHint">格式：邮箱----密码----32位2FA密钥----辅助邮箱(可选)（每行一条，非6位动态验证码）</span>
                </div>
              </div>

              <div id="batchPauseNote" class="pause-submit-note" hidden>
                <strong>当前暂停接收新单：</strong>你仍可直接提交卡密，账号会先安全保存，通道恢复后自动提交（未成功仍自动退回额度）。
              </div>
              <div class="batch-actions-row">
                <button id="batchPrecheckBtn" class="batch-precheck-btn" type="button">预检全部卡密</button>
                <button id="batchSubmitBtn" class="submit-btn" type="submit">批量核销 · 提交 3 个月代开</button>
                <button id="batchStopBtn" class="cancel-btn" type="button" hidden style="white-space:nowrap;">停止剩余提交</button>
              </div>
              <div id="batchPrecheckPanel" class="batch-precheck-panel" hidden></div>
              <div id="batchAlert" class="alert-box" hidden role="alert"></div>
              <div id="batchLog" class="batch-log" hidden></div>
            </form>
          </div>
        </div>
      </div>

      <!-- Compact Support Strip (Telegram Priority) -->
      <section id="support" class="card support-bar" aria-label="人工客服">
        <div class="support-bar-links">
          <span>需要协助？</span>
          <a class="support-inline-link" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">Telegram @ESMORANG ↗</a>
          <span class="support-inline-sep">（优先）·</span>
          <span>备用 QQ <span class="mono">68510766</span></span>
        </div>
        <div class="support-bar-links">
          <button type="button" class="support-inline-copy" data-copy-text="68510766" data-copy-msg="已复制客服 QQ：68510766">复制 QQ</button>
          <span id="supportCopyStatus" class="support-copy-status" aria-live="polite" hidden></span>
        </div>
      </section>

      <!-- Live Progress & One-Stop Card Query -->
      <div class="card">
        <div class="card-pad">
          <div class="panel-head">
            <div class="panel-title">
              <span>代开进度与卡密查询</span>
              <span id="syncBadge" class="chip tabular">读秒同步</span>
            </div>
            <form id="queryForm" class="search-bar">
              <input id="queryInput" class="search-input mono" type="text" placeholder="输入卡密查余额+订单 / 邮箱 / 单号" aria-label="输入卡密、邮箱或单号查询余额与进度" />
              <button id="refreshOrdersBtn" class="refresh-btn" type="submit">查询</button>
            </form>
          </div>

          <div id="notifyBar" class="notify-bar" aria-label="完成提醒设置">
            <div class="notify-bar-copy">
              <span id="notifyStatusText">排队期间可切换标签页：授权后订单结单将推送桌面通知，不授权仍会自动闪烁标题提醒。</span>
            </div>
            <div class="notify-bar-actions">
              <button id="notifyToggleBtn" class="notify-btn" type="button">开启完成提醒</button>
              <button id="soundToggleBtn" class="notify-btn" type="button" aria-pressed="false">提示音：关</button>
            </div>
          </div>

          <div id="notifyEventBanner" class="notify-event-banner" role="status" aria-live="polite" hidden>
            <span id="notifyEventText"></span>
            <button id="dismissNotifyBannerBtn" class="copy-mini-btn" type="button">知道了</button>
          </div>

          <div id="cardSummaryPanel" class="card-summary-panel" aria-label="卡密一站式体检与退次汇总" hidden></div>

          <div id="ordersToolbar" class="orders-toolbar" hidden>
            <span id="ordersSummary" class="orders-summary-wrap"></span>
            <div class="orders-toolbar-actions">
              <button id="exitSearchBtn" class="text-btn" type="button" hidden>返回本地追踪</button>
              <button id="clearTrackedBtn" class="text-btn" type="button" hidden>清空本地记录</button>
            </div>
          </div>

          <div id="ordersEmpty" class="empty-state">
            <h3 id="emptyTitle">等待提交 3 个月代开任务</h3>
            <p id="emptyDesc">提交后此处将自动同步排队与开通状态；上方输入卡密可一站式查询剩余次数、历史订单与退次汇总。</p>
          </div>

          <div id="ordersList" class="orders-list" hidden></div>
        </div>
      </div>
    </section>

    <!-- Collapsible Pre-Submission Checklist (below main workflow) -->
    <section class="card checklist-card" aria-label="兑换前核对清单">
      <div class="checklist-header">
        <div class="checklist-title-wrap">
          <span>兑换前核对清单（6 项）</span>
        </div>
        <div class="checklist-actions">
          <a class="pill-link" href="https://payments.google.com/gp/w/home/settings" target="_blank" rel="noopener noreferrer">关闭付款资料 ↗</a>
          <a class="pill-link" href="https://myaccount.google.com/family/details" target="_blank" rel="noopener noreferrer">退出家庭组 ↗</a>
          <a class="pill-link" href="/sub3-guide">完整图文教程 ↗</a>
          <button id="checklistToggle" class="pill-link" type="button" aria-expanded="false">展开清单</button>
        </div>
      </div>
      <div id="checklistBody" class="checklist-body" hidden>
        <div class="checklist-tip">
          <span>大多数开通失败源于以下某一项，提交前请逐条核对。</span>
          <a href="/sub3-guide" style="font-weight:600;text-decoration:underline;">查看报错排查 ↗</a>
        </div>
        <div class="checklist-grid">
          <div class="check-item">
            <span class="check-num">1</span>
            <div>
              <h4>关闭付款资料与退出家庭组</h4>
              <p>关闭全部 Google 付款资料，并退出所有家庭群组。</p>
              <div class="inline-links">
                <a href="https://payments.google.com/gp/w/home/settings" target="_blank" rel="noopener noreferrer">付款资料 ↗</a>
                <a href="https://myaccount.google.com/family/details" target="_blank" rel="noopener noreferrer">家庭组 ↗</a>
              </div>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">2</span>
            <div>
              <h4>无正在生效的订阅</h4>
              <p>账号当前无生效的 Google One / Gemini 订阅（Jio 渠道订阅过的账号不可用）。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">3</span>
            <div>
              <h4>地区支持与年龄验证</h4>
              <p>账号位于支持地区且已完成年龄验证，仅支持普通个人 Gmail（组织或企业号不可用）。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">4</span>
            <div>
              <h4>优先使用可信老号</h4>
              <p>常用个人老号通过率更高，新注册账号容易触发风控校验。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">5</span>
            <div>
              <h4>填写 32 位 2FA 密钥</h4>
              <p>填写身份验证器 16～32 位密钥而非 6 位动态码，或改用 2～3 个 8 位备用码。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">6</span>
            <div>
              <h4>排队期间勿改密码</h4>
              <p>提交后请勿修改密码或手动登录；开通成功后再及时更新密码与 2FA 密钥。</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-row">
        <span>© 2026 ESMORANG AI 自助核销中心</span>
        <span>客服：<a class="footer-support-link" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">Telegram @ESMORANG ↗</a>（优先） / QQ <span class="mono">68510766</span></span>
      </div>
      <div class="footer-disclaimer">
        本站为独立第三方卡密自助核销前端，与 Google 无隶属或合作关系。账号密码与 2FA 仅在本次开通时加密透传，不在本站落库；开通完成后请及时修改密码与两步验证密钥。
      </div>
    </div>
  </footer>

  <script${nonceAttr}>${CLIENT_SCRIPT}</script>
</body>
</html>`;
}

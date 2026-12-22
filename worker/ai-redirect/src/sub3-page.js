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
  var POLL_INTERVAL_SEC = 8;
  var BATCH_DELAY_MS = 4200;

  var state = {
    mode: "single",
    singleBackup: false,
    batchBackup: false,
    channelEnabled: true,
    maintenanceMode: false,
    lastAnnouncement: "",
    tracked: loadTracked(),
    ordersMap: {},
    upstreamQueue: {
      waiting: null,
      processing: null,
      maintenance: false,
      ordersPaused: false,
      maintEta: null
    },
    lastSyncedAt: null,
    searchMode: false,
    searchQuery: "",
    searchResults: [],
    pollCountdown: POLL_INTERVAL_SEC,
    singleSubmitting: false,
    batchRunning: false,
    batchStopRequested: false,
    tickerIdx: 0,
    checkSeq: 0,
    querySeq: 0,
    pollSeq: 0,
    pollInFlight: false
  };

  var DEFAULT_SINGLE_SUBMIT_TEXT = "核销卡密 · 提交 3 个月代开";
  var DEFAULT_BATCH_SUBMIT_TEXT = "批量核销 · 提交 3 个月代开";
  var MAINTENANCE_SUBMIT_TEXT = "通道维护中，请稍后再试";
  var DEFAULT_ANNOUNCE_TITLE = "24 小时自动排队代开，未开通成功自动退回额度";
  var DEFAULT_ANNOUNCE_BODY = "提交前请确认：关闭 Google 付款资料、退出所有家庭群组、账号位于支持地区且已完成年龄验证，并填写 32 位 2FA 密钥（非 6 位验证码），优先使用可信老号。\\n排队期间请勿修改密码或手动登录；未成功开通或排队中主动取消均自动全额退回卡密额度。";
  var SVG_PAUSE = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><rect x="4" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/><rect x="9.2" y="3" width="2.8" height="10" rx="0.8" fill="currentColor"/></svg>';
  var SVG_MAINT = '<svg width="14" height="14" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8v3.6M8 10.6v.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';

  var TICKER_MESSAGES = [
    "[Live] Sub3 -> Processing",
    "[Live] Gemini Pro -> Activated",
    "[Live] Channel -> High-Speed Ready"
  ];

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

  function rememberOrder(order, cardCode) {
    var oid = order ? normalizeOrderId(order.id) : "";
    if (!oid) return;
    var normalized = Object.assign({}, order, { id: oid });
    state.ordersMap[oid] = Object.assign({}, state.ordersMap[oid] || {}, normalized);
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
    if (order && order.cardCode) return order.cardCode;
    var oid = order ? normalizeOrderId(order.id) : "";
    var found = state.tracked.find(function (t) { return normalizeOrderId(t.id) === oid; });
    return found ? found.cardCode : "";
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
        var c = d.card;
        var rem = c.remainingUses != null ? c.remainingUses : Math.max(0, (c.maxUses || 0) - (c.usedCount || 0));
        var msg = neutralizeUpstreamCopy("卡密有效 · 剩余 " + rem + " / " + (c.maxUses || rem) + " 次" + (c.status ? "（" + c.status + "）" : ""));
        setCardStatus(rem > 0 ? "ok" : "err", rem > 0 ? msg : "卡密剩余次数为 0，已用尽");
        return d;
      }
      setCardStatus("err", neutralizeUpstreamCopy(d.message || d.error || "卡密无效或不属于 3 个月代开通道"));
      return d;
    } catch (err) {
      if (mySeq !== state.checkSeq) return null;
      setCardStatus("err", neutralizeUpstreamCopy(err.message || "卡密预检失败，请稍后重试"));
      return null;
    } finally {
      if (mySeq === state.checkSeq) {
        btn.disabled = false;
        btn.textContent = "预检卡密";
      }
    }
  }

  $("checkCardBtn").addEventListener("click", function () {
    checkCardKey($("singleCardCode").value);
  });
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

  function updateBatchCounts() {
    var cards = parseNonEmptyLines($("batchCards").value);
    var accounts = parseNonEmptyLines($("batchAccounts").value);
    $("batchCardCount").textContent = cards.length + " 条";
    $("batchAccountCount").textContent = accounts.length + " / 100";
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
    var ta = $("batchAccounts");
    var hint = $("batchFormatHint");
    if (state.batchBackup) {
      ta.placeholder = "you@gmail.com----密码----12345678----87654321\\nfriend@gmail.com----密码----11223344----55667788";
      hint.textContent = "格式：邮箱----密码----8位备用码1----8位备用码2（支持第3个备用码，每行一条）";
    } else {
      ta.placeholder = "you@gmail.com----密码----32位2FA密钥\\nfriend@gmail.com----密码----32位2FA密钥";
      hint.textContent = "格式：邮箱----密码----32位2FA密钥（每行一条，非6位动态验证码）";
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
        setAlert(alertEl, "err", neutralizeUpstreamCopy(d.message || d.error || "提交失败，请检查信息后重试（未开通不扣次）。"));
        return;
      }

      setAlert(alertEl, "ok", neutralizeUpstreamCopy(d.message || "提交成功！已进入 3 个月代开队列，右侧将自动同步进度。"));
      if (d.order) {
        rememberOrder(d.order, cardCode);
        state.searchMode = false;
        renderOrders();
        pollTrackedOrders();
      }
      // Clear sensitive inputs immediately after successful handoff
      $("singlePassword").value = "";
      $("singleTwofa").value = "";
      $("backupCode1").value = "";
      $("backupCode2").value = "";
      $("backupCode3").value = "";
    } catch (err) {
      setAlert(alertEl, "err", err.message || "网络异常，请先在右侧查询进度，切勿重复提交。");
    } finally {
      state.singleSubmitting = false;
      syncSubmitAvailability();
    }
  });

  /* Batch submit */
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
    if (state.batchRunning) return;
    var alertEl = $("batchAlert");
    setAlert(alertEl, "", "");

    if (state.maintenanceMode || !state.channelEnabled) {
      setAlert(alertEl, "err", "当前代开通道维护中或暂未开放，请稍后再试。");
      return;
    }

    var cards = parseNonEmptyLines($("batchCards").value);
    var lines = parseNonEmptyLines($("batchAccounts").value);
    if (cards.length === 0) {
      setAlert(alertEl, "err", "请先填写至少 1 张 3 个月代开卡密。");
      return;
    }
    if (lines.length === 0) {
      setAlert(alertEl, "err", "请先填写至少 1 条 Google 账号信息。");
      return;
    }
    if (lines.length > 100) {
      setAlert(alertEl, "err", "单次批量最多支持 100 条账号，请分批提交。");
      return;
    }
    if (cards.length !== 1 && cards.length !== lines.length) {
      setAlert(alertEl, "err", "卡密数量需为 1 张（多次卡自动复用）或与账号条数一致（1 对 1 对应）。");
      return;
    }

    var parsedRows = [];
    for (var i = 0; i < lines.length; i++) {
      var parsed = parseBatchRow(lines[i], state.batchBackup);
      if (parsed.error) {
        setAlert(alertEl, "err", "第 " + (i + 1) + " 行格式有误：" + parsed.error);
        return;
      }
      parsedRows.push({
        cardCode: cards.length === 1 ? cards[0] : cards[i],
        email: parsed.email,
        password: parsed.password,
        twofa: parsed.twofa,
        recovery_email: parsed.recovery_email || ""
      });
    }

    state.batchRunning = true;
    state.batchStopRequested = false;
    $("batchLog").innerHTML = "";
    $("batchLog").hidden = false;
    $("batchSubmitBtn").disabled = true;
    $("batchStopBtn").hidden = false;
    $("batchStopBtn").disabled = false;
    $("batchStopBtn").textContent = "停止剩余提交";

    var okCount = 0;
    var failCount = 0;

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
          appendBatchRow(item.email, "ok", "已入队" + (d.order && d.order.orderNo ? " · " + d.order.orderNo : ""));
          if (d.order) {
            rememberOrder(d.order, item.cardCode);
          }
        } else {
          failCount++;
          appendBatchRow(item.email, "err", neutralizeUpstreamCopy(d.message || d.error || "提交失败"));
        }
      } catch (err) {
        failCount++;
        appendBatchRow(item.email, "err", neutralizeUpstreamCopy(err.message || "网络异常"));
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
    syncSubmitAvailability();
    $("batchStopBtn").hidden = true;

    if (okCount > 0) {
      state.searchMode = false;
      renderOrders();
      pollTrackedOrders();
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

  function neutralizeUpstreamCopy(text) {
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
      .map(function (line) { return neutralizeUpstreamCopy(stripEmojis(line)); })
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
    var isUpstreamAlert = Boolean(state.upstreamQueue.maintenance || state.upstreamQueue.ordersPaused);
    var isPaused = Boolean(state.upstreamQueue.ordersPaused);

    var singleBtn = $("singleSubmitBtn");
    if (singleBtn && !state.singleSubmitting) {
      singleBtn.disabled = isHardBlocked;
      singleBtn.textContent = isHardBlocked
        ? (state.maintenanceMode ? MAINTENANCE_SUBMIT_TEXT : "通道暂未开放，请稍后再试")
        : DEFAULT_SINGLE_SUBMIT_TEXT;
    }

    var batchBtn = $("batchSubmitBtn");
    if (batchBtn && !state.batchRunning) {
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
      singleNote.hidden = !isUpstreamAlert || isHardBlocked;
      if (!singleNote.hidden) singleNote.innerHTML = noteHtml;
    }
    var batchNote = $("batchPauseNote");
    if (batchNote) {
      batchNote.hidden = !isUpstreamAlert || isHardBlocked;
      if (!batchNote.hidden) batchNote.innerHTML = noteHtml;
    }
  }

  function renderUpstreamNotice() {
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    var isUpstreamAlert = Boolean(state.upstreamQueue.maintenance || state.upstreamQueue.ordersPaused);
    var isPaused = Boolean(state.upstreamQueue.ordersPaused);

    var statusPill = $("channelStatusPill");
    var stateTag = $("queueStateTag");
    if (stateTag) {
      if (isHardBlocked) {
        stateTag.textContent = "通道维护中";
        if (statusPill) statusPill.className = "status-pill is-err";
      } else if (isUpstreamAlert) {
        stateTag.textContent = isPaused ? "暂停新单" : "临时维护中";
        if (statusPill) statusPill.className = "status-pill is-gilt";
      } else {
        stateTag.textContent = "运行正常";
        if (statusPill) statusPill.className = "status-pill is-ok";
      }
    }

    var banner = $("upstreamStatusBanner");
    if (!banner) return;
    banner.hidden = !isUpstreamAlert;
    if (!isUpstreamAlert) return;

    var iconEl = $("upstreamBannerIcon");
    var titleEl = $("upstreamBannerTitle");
    var bodyEl = $("upstreamBannerBody");
    var etaText = formatBeijingEta(state.upstreamQueue.maintEta);
    var bodyText = isPaused
      ? "激活队列目前过长，新订单暂停接收一段时间。你仍然可以提交卡密——你的账号会被保存，订单恢复后自动提交（未成功仍自动退回额度）。"
      : "现在提交的订单会先在本站安全排队，通道恢复后自动提交（未成功仍自动退回额度）。";
    if (etaText) {
      bodyText += " 预计于北京时间 " + etaText + " 左右恢复开放。";
    }
    if (iconEl) iconEl.innerHTML = isPaused ? SVG_PAUSE : SVG_MAINT;
    if (titleEl) titleEl.textContent = isPaused ? "新订单提交暂时暂停" : "通道临时维护中";
    if (bodyEl) bodyEl.textContent = bodyText;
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
    if ("upstreamQueue" in cfg) {
      var uq = cfg.upstreamQueue;
      if (uq && typeof uq === "object") {
        if (uq.waiting != null) {
          if (state.upstreamQueue.waiting !== Number(uq.waiting)) queueChanged = true;
          state.upstreamQueue.waiting = Number(uq.waiting);
          $("waitingCount").textContent = formatNumber(uq.waiting);
        }
        if (uq.processing != null) {
          if (state.upstreamQueue.processing !== Number(uq.processing)) queueChanged = true;
          state.upstreamQueue.processing = Number(uq.processing);
          $("processingCount").textContent = formatNumber(uq.processing);
        }
        state.upstreamQueue.maintenance = Boolean(uq.maintenance);
        state.upstreamQueue.ordersPaused = Boolean(uq.ordersPaused);
        var etaNum = Number(uq.maintEta);
        state.upstreamQueue.maintEta = uq.maintEta != null && Number.isFinite(etaNum) && etaNum > 0 ? etaNum : null;
      } else if (uq === null) {
        state.upstreamQueue.maintenance = false;
        state.upstreamQueue.ordersPaused = false;
        state.upstreamQueue.maintEta = null;
      }
    }

    if (queueChanged && getDisplayedOrders().some(function (o) { return normalizeOrderStatus(o.status, o.message, o.uncertain) === "Pending"; })) {
      renderOrders();
    }

    renderUpstreamNotice();
    syncSubmitAvailability();

    if ("announcement" in cfg) {
      state.lastAnnouncement = typeof cfg.announcement === "string" ? cfg.announcement : "";
    }
    var isHardBlocked = Boolean(state.maintenanceMode || !state.channelEnabled);
    if ("announcement" in cfg || "maintenanceMode" in cfg || "enabled" in cfg || "upstreamQueue" in cfg) {
      var parsedAnn = parseAnnouncement(
        state.lastAnnouncement,
        isHardBlocked,
        state.upstreamQueue.waiting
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
        apiJson("/api/geminipro?mode=config")
      ]);
      if (results[0].status === "fulfilled" && results[0].value.ok) {
        var stats = results[0].value.data || {};
        var rateNum = Number(stats.passRate);
        if (stats.passRate != null && stats.passRate !== "" && Number.isFinite(rateNum)) {
          $("passRateValue").textContent = rateNum.toFixed(1) + "%";
        }
        renderMatrix(stats.blocks);
      }
      if (results[1].status === "fulfilled" && results[1].value.ok) {
        applyConfig(results[1].value.data);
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

  function formatShortTime(isoStr) {
    if (!isoStr) return "";
    var d = new Date(isoStr);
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
          title: neutralizeUpstreamCopy(rules[i].title),
          advice: neutralizeUpstreamCopy(rules[i].advice),
          showRawCode: Boolean(msg && msg !== rules[i].title)
        };
      }
    }
    var inferredStage = /login|auth|credential|sign.?in|登录|凭证/i.test(msg) ? 2 : 3;
    return {
      stage: inferredStage,
      title: neutralizeUpstreamCopy(msg) || "执行节点未能完成本次开通",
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
    var displayMsg = neutralizeUpstreamCopy(rawMsg);
    var isRefunded = Number(o.refunded) === 1 || o.refunded === true;
    var normStatus = normalizeOrderStatus(o.status, rawMsg, o.uncertain);
    var isUncertain = Number(o.uncertain) === 1 && normStatus !== "Success" && normStatus !== "Failed" && normStatus !== "Cancelled";
    if (isUncertain) normStatus = "Uncertain";

    var createdStr = formatShortTime(o.createdAt);
    var updatedStr = formatShortTime(o.updatedAt);
    var completedStr = formatShortTime(o.completedAt || o.updatedAt);
    var durationStr = (normStatus === "Success" || normStatus === "Failed" || normStatus === "Cancelled")
      ? formatDurationText(o.createdAt, o.completedAt || o.updatedAt)
      : formatDurationText(o.createdAt, "");

    var queueAhead = o.queueCount != null ? o.queueCount : (o.queuePosition != null ? o.queuePosition : null);
    var queueWait = neutralizeUpstreamCopy(o.queueWaitText || o.estimatedWait || "");
    var globalWaiting = state.upstreamQueue && state.upstreamQueue.waiting;
    var globalProcessing = state.upstreamQueue && state.upstreamQueue.processing;

    var queueParts = [];
    if (queueAhead != null) queueParts.push("前方排队 " + formatNumber(queueAhead) + " 人");
    if (queueWait) queueParts.push(queueWait);
    var queueText = queueParts.join(" · ");
    var globalQueueText = (globalWaiting != null || globalProcessing != null)
      ? ("当前全网排队 " + formatNumber(globalWaiting) + " · 处理中 " + formatNumber(globalProcessing))
      : "";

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
        { state: "active", icon: "…", title: "提交排队", desc: "正在向代开通道发起接单确认" + (o.upstreamTaskId ? "（任务 #" + o.upstreamTaskId + "）" : ""), time: createdStr },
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
        { num: 1, label: "1. 提交排队", sub: queueAhead != null ? ("前方 " + formatNumber(queueAhead) + " 人") : "排队等待中", state: "waiting" },
        { num: 2, label: "2. 校验凭证", sub: "待分配节点", state: "idle" },
        { num: 3, label: "3. 开通订阅", sub: "待执行", state: "idle" },
        { num: 4, label: "4. 开通完成", sub: "待完成", state: "idle" }
      ];
      detailMain = queueText || globalQueueText || "任务已成功入队，正在按提交顺序等待空闲执行节点。";
      if (rawMsg && rawMsg !== "正在同步最新状态...") {
        detailMain += "（" + displayMsg + "）";
      }
      detailHint = "排队期间请勿修改密码或手动登录账号；如需撤销，可点击下方按钮随时自助取消并全额退回卡密额度。";
      timeline = [
        { state: "waiting", icon: "1", title: "提交排队", desc: (queueText ? "已入队 · " + queueText : "已入队，等待执行节点调度") + (o.upstreamTaskId ? " · 任务 #" + o.upstreamTaskId : ""), time: createdStr },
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
        { state: "done", icon: "1", title: "提交排队", desc: "已出队并分配至自动执行节点" + (o.upstreamTaskId ? "（#" + o.upstreamTaskId + "）" : ""), time: createdStr },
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
        { state: "success", icon: "1", title: "提交排队", desc: "已核销卡密并生成任务" + (o.upstreamTaskId ? " #" + o.upstreamTaskId : ""), time: createdStr },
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
          { state: "done", icon: "1", title: "提交排队", desc: "已提交排队并主动撤销任务" + (o.upstreamTaskId ? " #" + o.upstreamTaskId : ""), time: createdStr },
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
          { state: "done", icon: "1", title: "提交排队", desc: "已入队并分配至自动执行节点" + (o.upstreamTaskId ? "（#" + o.upstreamTaskId + "）" : ""), time: createdStr },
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
          { state: "done", icon: "1", title: "提交排队", desc: "已入队并分配至自动执行节点" + (o.upstreamTaskId ? "（#" + o.upstreamTaskId + "）" : ""), time: createdStr },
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

  function summarizeOrderCounts(list) {
    var counts = { pending: 0, running: 0, success: 0, failed: 0 };
    list.forEach(function (o) {
      var st = normalizeOrderStatus(o.status, o.message, o.uncertain);
      if (st === "Success") counts.success += 1;
      else if (st === "Failed" || st === "Cancelled") counts.failed += 1;
      else if (st === "Running" || st === "Uncertain") counts.running += 1;
      else counts.pending += 1;
    });
    var parts = [];
    if (counts.pending > 0) parts.push("排队 " + counts.pending);
    if (counts.running > 0) parts.push("处理中 " + counts.running);
    if (counts.success > 0) parts.push("成功 " + counts.success);
    if (counts.failed > 0) parts.push("失败/退次 " + counts.failed);
    return parts.join(" · ");
  }

  function renderOrderCard(o) {
    var p = buildOrderProgress(o);
    var canCancel = p.normStatus === "Pending" && Boolean(o.upstreamTaskId || o.id);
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
      detailTags.push('<span class="chip chip-amber tabular">前方 ' + escapeHtml(formatNumber(p.queueAhead)) + ' 人</span>');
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
          (o.upstreamTaskId ? '<span class="order-task-tag mono">#' + escapeHtml(o.upstreamTaskId) + '</span>' : '') +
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
          (o.upstreamTaskId ? '<button type="button" class="copy-mini-btn" data-copy="' + escapeHtml(o.upstreamTaskId) + '" data-copy-label="复制任务号">复制任务号</button>' : '') +
        '</div>' +
        '<div class="order-actions-right">' +
          (canRetry ? '<button type="button" class="retry-mini-btn" data-retry-order-id="' + escapeHtml(o.id) + '">回填邮箱重试</button>' : '') +
          (canCancel ? '<button type="button" class="cancel-btn" data-cancel-id="' + escapeHtml(o.id) + '">取消排队并退回额度</button>' : '') +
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
        ? "未找到与「" + state.searchQuery + "」关联的 3 个月代开记录，请核对邮箱、卡密或单号。"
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
      if (!cardCode) {
        cardCode = window.prompt("请输入下单时使用的卡密以校验归属并取消排队：", "");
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
          window.alert(neutralizeUpstreamCopy(d.message || d.error || "取消失败，任务可能已进入开通中状态。"));
          cancelBtn.disabled = false;
          cancelBtn.textContent = "取消排队并退回额度";
          return;
        }
        state.pollSeq += 1;
        if (d.order) {
          state.ordersMap[orderId] = Object.assign({}, order, d.order, { id: orderId });
        } else {
          state.ordersMap[orderId] = Object.assign({}, order, { id: orderId, status: "Failed", refunded: 1, message: neutralizeUpstreamCopy(d.message || "任务已取消，卡密额度已退回") });
        }
        if (state.searchMode) {
          state.searchResults = state.searchResults.map(function (item) {
            return normalizeOrderId(item.id) === orderId ? state.ordersMap[orderId] : item;
          });
        }
        renderOrders();
      } catch (err) {
        window.alert(neutralizeUpstreamCopy(err.message || "取消请求失败，请稍后刷新查看。"));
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
    var ids = state.tracked.map(function (t) { return normalizeOrderId(t.id); }).filter(Boolean).slice(0, 30);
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
      }
      renderOrders();
    } catch (e) {} finally {
      state.pollInFlight = false;
    }
  }

  async function runQuery(q, silent) {
    var trimmed = String(q || "").trim();
    if (!trimmed) {
      state.querySeq += 1;
      state.searchMode = false;
      state.searchQuery = "";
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
    try {
      var res = await apiJson("/api/geminipro?q=" + encodeURIComponent(trimmed));
      if (myQuerySeq !== state.querySeq) return;
      var d = res.data || {};
      if (!res.ok) {
        if (!silent) window.alert(neutralizeUpstreamCopy(d.error || d.message || "查询失败，请稍后重试"));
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
      renderOrders();
    } catch (err) {
      if (!silent && myQuerySeq === state.querySeq) window.alert(neutralizeUpstreamCopy(err.message || "查询失败，请稍后重试"));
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
    renderOrders();
  });

  $("clearTrackedBtn").addEventListener("click", function () {
    if (!window.confirm("仅清除本浏览器本地追踪列表（不影响已提交的线上任务），确认清除？")) return;
    state.tracked = [];
    state.ordersMap = {};
    saveTracked();
    renderOrders();
  });

  /* Timers: 1s sync countdown + ticker + 20s telemetry refresh */
  setInterval(function () {
    if (document.hidden) return;
    var list = getDisplayedOrders();
    var hasActive = list.some(function (o) { return isActiveStatus(o.status); });
    var badge = $("syncBadge");
    if (hasActive) {
      state.pollCountdown -= 1;
      if (state.pollCountdown <= 0) {
        state.pollCountdown = POLL_INTERVAL_SEC;
        pollTrackedOrders();
      }
      badge.textContent = state.pollCountdown + "s 后同步";
    } else {
      state.pollCountdown = POLL_INTERVAL_SEC;
      badge.textContent = "读秒同步";
    }
  }, 1000);

  setInterval(function () {
    if (document.hidden) return;
    state.tickerIdx = (state.tickerIdx + 1) % TICKER_MESSAGES.length;
    var el = $("liveTickerText");
    if (el) el.textContent = TICKER_MESSAGES[state.tickerIdx];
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
  <meta name="description" content="ESMORANG AI 自助核销中心：Gemini Advanced 三个月高级会员卡密自助兑换、卡密预检、批量提交、实时排队进度同步与自助取消退次。" />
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
          <div class="telemetry-metrics tabular">
            <span class="telemetry-metric"><span>通过率</span><span id="passRateValue" class="rate-value">--.-%</span></span>
            <span class="telemetry-metric"><span>排队</span><strong id="waitingCount">--</strong></span>
            <span class="telemetry-metric"><span>处理中</span><strong id="processingCount">--</strong></span>
          </div>
        </div>

        <div id="upstreamStatusBanner" class="upstream-banner" aria-label="通道状态提示" hidden>
          <div class="upstream-banner-main">
            <div id="upstreamBannerIcon" class="upstream-banner-icon" aria-hidden="true">${PAUSE_ICON_SVG}</div>
            <div class="upstream-banner-copy">
              <div class="upstream-banner-head">
                <h2 id="upstreamBannerTitle" class="upstream-banner-title">新订单提交暂时暂停</h2>
                <span class="upstream-banner-tag">实时状态</span>
              </div>
              <p id="upstreamBannerBody" class="upstream-banner-body">激活队列目前过长，新订单暂停接收一段时间。你仍然可以提交卡密——你的账号会被保存，订单恢复后自动提交（未成功仍自动退回额度）。</p>
            </div>
          </div>
        </div>

        <div class="matrix-wrap">
          <div id="statusMatrix" class="matrix" role="img" aria-label="近期通道任务通过率状态矩阵"></div>
        </div>

        <div class="telemetry-foot">
          <span class="ticker-line mono">
            <span class="live-tag">LIVE</span>
            <span id="liveTickerText">[Live] Sub3 -&gt; Processing</span>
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
                <textarea id="batchCards" class="textarea mono" rows="4" placeholder="SUB3-CARD-XXXXXXXX&#10;SUB3-CARD-YYYYYYYY&#10;（若只填 1 张多次卡密，将自动复用到下方所有账号）"></textarea>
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
                <textarea id="batchAccounts" class="textarea mono" rows="5" placeholder="you@gmail.com----密码----32位2FA密钥&#10;friend@gmail.com----密码----32位2FA密钥"></textarea>
                <div class="step-foot">
                  <span id="batchFormatHint">格式：邮箱----密码----32位2FA密钥（每行一条，非6位动态验证码）</span>
                </div>
              </div>

              <div id="batchPauseNote" class="pause-submit-note" hidden>
                <strong>当前暂停接收新单：</strong>你仍可直接提交卡密，账号会先安全保存，通道恢复后自动提交（未成功仍自动退回额度）。
              </div>
              <div style="display:flex;gap:10px;">
                <button id="batchSubmitBtn" class="submit-btn" type="submit">批量核销 · 提交 3 个月代开</button>
                <button id="batchStopBtn" class="cancel-btn" type="button" hidden style="white-space:nowrap;">停止剩余提交</button>
              </div>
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

      <!-- Live Progress & Query -->
      <div class="card">
        <div class="card-pad">
          <div class="panel-head">
            <div class="panel-title">
              <span>代开进度</span>
              <span id="syncBadge" class="chip tabular">读秒同步</span>
            </div>
            <form id="queryForm" class="search-bar">
              <input id="queryInput" class="search-input mono" type="text" placeholder="按邮箱 / 卡密 / 单号查询" aria-label="按邮箱、卡密或单号查询进度" />
              <button id="refreshOrdersBtn" class="refresh-btn" type="submit">查询</button>
            </form>
          </div>

          <div id="ordersToolbar" class="orders-toolbar" hidden>
            <span id="ordersSummary" class="orders-summary-wrap"></span>
            <div class="orders-toolbar-actions">
              <button id="exitSearchBtn" class="text-btn" type="button" hidden>返回本地追踪</button>
              <button id="clearTrackedBtn" class="text-btn" type="button" hidden>清空本地记录</button>
            </div>
          </div>

          <div id="ordersEmpty" class="empty-state">
            <h3 id="emptyTitle">等待提交 3 个月代开任务</h3>
            <p id="emptyDesc">提交后此处将自动同步排队与开通状态；排队中支持自助取消并退回卡密额度。</p>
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

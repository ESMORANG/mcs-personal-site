import { SHARED_STYLES } from "./styles.js";

const BRAND_MARK_SVG = `<svg width="26" height="26" viewBox="0 0 100 100" fill="none" aria-hidden="true">
  <defs>
    <path id="esmoMarkSub3" d="M 33 43 C 44 43.8 55 43.5 64 42 C 73 40.4 75 30 69 22.5 C 63.5 15.8 52.5 17 52 28 C 51.5 39.5 53 52 51 63.5 C 48.5 76.5 36.5 83.5 25.5 80 C 16.5 77 16 64 25.5 60.2 C 36 56 46.5 63.2 58.5 69.2 C 68.5 74.2 77.5 78.2 86.5 78.5" />
  </defs>
  <use href="#esmoMarkSub3" transform="translate(-2.2, -1.1)" stroke="currentColor" stroke-width="13.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.22" />
  <use href="#esmoMarkSub3" transform="translate(-1.0, -0.4)" stroke="currentColor" stroke-width="9.0" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" />
  <use href="#esmoMarkSub3" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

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
    tracked: loadTracked(),
    ordersMap: {},
    searchMode: false,
    searchQuery: "",
    searchResults: [],
    pollCountdown: POLL_INTERVAL_SEC,
    batchRunning: false,
    batchStopRequested: false,
    tickerIdx: 0,
    checkSeq: 0,
    querySeq: 0,
    pollSeq: 0,
    pollInFlight: false
  };

  var TICKER_MESSAGES = [
    "[Live] Sub3 -> Processing",
    "[Live] Channel -> High-Speed Ready",
    "[Live] Gemini Pro -> Activated",
    "[Live] Auto-Refund -> Protected"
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
    this.textContent = expanded ? "展开教程 ⌄" : "收起教程 ^";
  });

  /* Single / Batch tabs */
  function setMode(mode) {
    state.mode = mode;
    $("tabSingle").classList.toggle("active", mode === "single");
    $("tabBatch").classList.toggle("active", mode === "batch");
    $("singleFormWrap").hidden = mode !== "single";
    $("batchFormWrap").hidden = mode !== "batch";
    $("modeHelper").textContent = mode === "single"
      ? "单账号快速提交"
      : "支持 1 张多次卡或 1 对 1 多卡";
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
        var msg = "卡密有效 · 剩余 " + rem + " / " + (c.maxUses || rem) + " 次";
        if (c.status) msg += "（" + c.status + "）";
        setCardStatus(rem > 0 ? "ok" : "err", rem > 0 ? msg : "卡密剩余次数为 0，已用尽");
        return d;
      }
      setCardStatus("err", d.message || d.error || "卡密无效或不属于 3 个月代开通道");
      return d;
    } catch (err) {
      if (mySeq !== state.checkSeq) return null;
      setCardStatus("err", err.message || "卡密预检失败，请稍后重试");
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
        setAlert(alertEl, "err", d.message || d.error || "提交失败，请检查信息后重试（未开通不扣次）。");
        return;
      }

      setAlert(alertEl, "ok", d.message || "提交成功！已进入 3 个月代开队列，右侧将自动同步进度。");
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
      btn.disabled = false;
      btn.textContent = "⚡ 立即核销卡密 · 提交 3 个月代开 →";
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
          appendBatchRow(item.email, "err", d.message || d.error || "提交失败");
        }
      } catch (err) {
        failCount++;
        appendBatchRow(item.email, "err", err.message || "网络异常");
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
    $("batchSubmitBtn").disabled = false;
    $("batchSubmitBtn").textContent = "⚡ 批量核销卡密 · 提交 3 个月代开";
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

  function applyConfig(cfg) {
    if (!cfg || typeof cfg !== "object") return;
    state.channelEnabled = cfg.enabled !== false;
    state.maintenanceMode = Boolean(cfg.maintenanceMode || cfg.autoMaintenance);

    var waiting = cfg.upstreamQueue && cfg.upstreamQueue.waiting;
    var processing = cfg.upstreamQueue && cfg.upstreamQueue.processing;
    if (waiting != null) $("waitingCount").textContent = formatNumber(waiting);
    if (processing != null) $("processingCount").textContent = formatNumber(processing);

    var badge = $("announceBadge");
    if (state.maintenanceMode || !state.channelEnabled) {
      badge.textContent = "通道维护中";
    } else if (Number(waiting) >= 500) {
      badge.textContent = "高峰期排队中";
    } else {
      badge.textContent = "通道运行正常";
    }

    if (typeof cfg.announcement === "string" && cfg.announcement.trim()) {
      var lines = cfg.announcement.trim().split(/\\r?\\n/);
      $("announceTitle").textContent = lines[0];
      $("announceBody").textContent = lines.slice(1).join("\\n");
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
  function statusMeta(status) {
    switch (status) {
      case "Pending":
        return { label: "排队中", cls: "chip-amber" };
      case "Running":
        return { label: "开通中", cls: "chip-sky" };
      case "Submitting":
        return { label: "待确认", cls: "chip-indigo" };
      case "Success":
        return { label: "开通成功", cls: "chip-emerald" };
      case "Failed":
        return { label: "失败已退回", cls: "chip-rose" };
      default:
        return { label: status || "未知状态", cls: "chip" };
    }
  }

  function isActiveStatus(status) {
    return status === "Pending" || status === "Running" || status === "Submitting";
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

  function renderOrders() {
    var list = getDisplayedOrders();
    var emptyEl = $("ordersEmpty");
    var listEl = $("ordersList");
    var toolbar = $("ordersToolbar");
    var summary = $("ordersSummary");
    var backBtn = $("exitSearchBtn");
    var clearBtn = $("clearTrackedBtn");

    if (state.searchMode) {
      toolbar.hidden = false;
      summary.textContent = "查询「" + state.searchQuery + "」命中 " + list.length + " 条记录";
      backBtn.hidden = false;
      clearBtn.hidden = true;
    } else if (list.length > 0) {
      toolbar.hidden = false;
      summary.textContent = "本地追踪 " + list.length + " 条任务（仅存单号与卡密，不存密码）";
      backBtn.hidden = true;
      clearBtn.hidden = false;
    } else {
      toolbar.hidden = true;
    }

    if (list.length === 0) {
      emptyEl.hidden = false;
      listEl.hidden = true;
      $("emptyTitle").textContent = state.searchMode ? "未查到匹配订单" : "等待提交 3 个月代开任务";
      $("emptyDesc").textContent = state.searchMode
        ? "未找到与「" + state.searchQuery + "」关联的 3 个月代开记录，请核对邮箱、卡密或单号。"
        : "在左侧填入卡密、Google 账号邮箱、密码和 2FA 密钥后提交，此处将自动同步排队与开通结果。";
      return;
    }

    emptyEl.hidden = true;
    listEl.hidden = false;

    listEl.innerHTML = list.map(function (o) {
      var st = statusMeta(o.status);
      var canCancel = o.status === "Pending" && Boolean(o.upstreamTaskId || o.id);
      var queueHtml = "";
      if (o.status === "Pending") {
        var qParts = [];
        if (o.queueCount != null) qParts.push("前方排队 " + formatNumber(o.queueCount) + " 人");
        if (o.queueWaitText) qParts.push(o.queueWaitText);
        if (qParts.length > 0) {
          queueHtml = '<div class="order-queue-box"><span>' + escapeHtml(qParts.join(" · ")) + '</span><span>排队中可自助取消</span></div>';
        }
      }

      var extraNote = "";
      if (o.status === "Running") {
        extraNote = '<div class="order-msg">上游节点正在登录并开通 3 个月订阅，请勿重复提交或修改密码。</div>';
      } else if (o.status === "Submitting") {
        extraNote = '<div class="order-msg">上游通道确认中，如未接单系统将自动退回卡密额度。</div>';
      } else if (o.status === "Success") {
        extraNote = '<div class="order-msg" style="color:var(--emerald-text);font-weight:700;">已开通 3 个月 Pro！请前往 <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer" style="text-decoration:underline;">Google Play 订阅页 ↗</a> 核实到期时间，并及时修改密码与 2FA。</div>';
      } else if (o.status === "Failed") {
        var refundTag = Number(o.refunded) === 1 ? '<span class="chip chip-emerald">已自动退回卡密额度</span> ' : "";
        extraNote = '<div class="order-msg">' + refundTag + '<a href="/sub3-guide#messages" style="color:var(--indigo-text);font-weight:700;text-decoration:underline;">查看常见报错排查 ↗</a></div>';
      }

      return '<article class="order-card" data-order-id="' + escapeHtml(o.id) + '">' +
        '<div class="order-top">' +
          '<span class="order-email">' + escapeHtml(o.email || o.orderNo || o.id) + '</span>' +
          '<span class="chip ' + st.cls + '">' + escapeHtml(st.label) + '</span>' +
        '</div>' +
        '<div class="order-meta mono">' +
          (o.orderNo ? '<span>单号：' + escapeHtml(o.orderNo) + '</span>' : '') +
          (o.upstreamTaskId ? '<span>任务：' + escapeHtml(o.upstreamTaskId) + '</span>' : '') +
        '</div>' +
        queueHtml +
        (o.message ? '<div class="order-msg">' + escapeHtml(o.message) + '</div>' : '') +
        extraNote +
        '<div class="order-actions">' +
          '<button type="button" class="copy-mini-btn" data-copy="' + escapeHtml(o.orderNo || o.id) + '">复制单号</button>' +
          (canCancel ? '<button type="button" class="cancel-btn" data-cancel-id="' + escapeHtml(o.id) + '">取消排队并退回额度</button>' : '') +
        '</div>' +
      '</article>';
    }).join("");
  }

  $("ordersList").addEventListener("click", async function (e) {
    var copyBtn = e.target.closest("[data-copy]");
    if (copyBtn) {
      var val = copyBtn.getAttribute("data-copy");
      try {
        await navigator.clipboard.writeText(val);
        copyBtn.textContent = "已复制";
        setTimeout(function () { copyBtn.textContent = "复制单号"; }, 1400);
      } catch (err) {}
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
          window.alert(d.message || d.error || "取消失败，任务可能已进入开通中状态。");
          cancelBtn.disabled = false;
          cancelBtn.textContent = "取消排队并退回额度";
          return;
        }
        state.pollSeq += 1;
        if (d.order) {
          state.ordersMap[orderId] = Object.assign({}, order, d.order, { id: orderId });
        } else {
          state.ordersMap[orderId] = Object.assign({}, order, { id: orderId, status: "Failed", refunded: 1, message: d.message || "任务已取消，卡密额度已退回" });
        }
        if (state.searchMode) {
          state.searchResults = state.searchResults.map(function (item) {
            return normalizeOrderId(item.id) === orderId ? state.ordersMap[orderId] : item;
          });
        }
        renderOrders();
      } catch (err) {
        window.alert(err.message || "取消请求失败，请稍后刷新查看。");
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
      await pollTrackedOrders();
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
        if (!silent) window.alert(d.error || d.message || "查询失败，请稍后重试");
        return;
      }
      applyConfig(d);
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
      if (!silent && myQuerySeq === state.querySeq) window.alert(err.message || "查询失败，请稍后重试");
    } finally {
      if (!silent && myQuerySeq === state.querySeq) {
        btn.disabled = false;
        btn.textContent = "↻ 刷新";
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
    state.tickerIdx = (state.tickerIdx + 1) % TICKER_MESSAGES.length;
    var el = $("liveTickerText");
    if (el) el.textContent = TICKER_MESSAGES[state.tickerIdx];
  }, 3600);

  setInterval(refreshTelemetry, 20000);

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
    <div class="topbar-accent"></div>
    <div class="topbar-inner">
      <a class="brand" href="/">
        <span class="brand-icon">${BRAND_MARK_SVG}</span>
        <span class="brand-title">ESMORANG AI 自助核销中心</span>
        <span class="brand-badge"><span class="brand-dot"></span>Gemini 3个月全自动</span>
      </a>
      <div class="topbar-actions">
        <a class="nav-btn nav-btn-primary" href="${safeShopUrl}" target="_blank" rel="noopener noreferrer">购买卡密</a>
        <a class="nav-btn" href="/sub3-guide">图文教程</a>
        <button id="themeToggle" class="nav-btn icon-btn" type="button" aria-label="切换深色/浅色模式" title="切换深色/浅色模式">◐</button>
      </div>
    </div>
  </header>

  <main class="container">
    <section class="hero">
      <div class="hero-pill">Gemini Pro 会员直充 · 自动开通 3 个月高级会员订阅（个人号可用）</div>
      <h1><span class="gemini-gradient">Gemini Advanced</span> 三个月高级会员代开</h1>
      <p class="hero-sub">开通即享 3 个月 Gemini Advanced 高级会员订阅 · 畅享满血推理模型 + 5TB 云端空间 + Pro 全部权益</p>
      <div class="trust-pills">
        <span class="trust-pill">⚡ 24H 自动排队开通</span>
        <span class="trust-pill">🛡️ 失败自动退次（不开通不扣次）</span>
        <span class="trust-pill">🔒 直传加密处理 · 密码与 2FA 不落库</span>
      </div>
    </section>

    <section class="card telemetry" aria-label="通道实时状态">
      <div class="card-pad">
        <div class="telemetry-top">
          <div class="telemetry-rate">
            <span class="pulse-dot" aria-hidden="true"></span>
            <span>通道实时通过率</span>
            <span id="passRateValue" class="rate-value tabular">--.-%</span>
          </div>
          <div class="telemetry-right">
            <span class="queue-pill tabular">
              <span>排队 <strong id="waitingCount">--</strong></span>
              <span class="queue-sep">|</span>
              <span class="processing-text">处理中 <strong id="processingCount">--</strong></span>
            </span>
            <span class="ticker-pill mono">
              <span class="live-tag">LIVE</span>
              <span id="liveTickerText">[Live] Sub3 -&gt; Processing</span>
            </span>
          </div>
        </div>
        <div class="matrix-wrap">
          <div id="statusMatrix" class="matrix" role="img" aria-label="近期通道任务通过率状态矩阵"></div>
        </div>
      </div>
    </section>

    <section id="announceBanner" class="announce" aria-label="通道公告">
      <div class="announce-main">
        <div class="announce-icon" aria-hidden="true">📢</div>
        <div style="min-width:0;flex:1;">
          <div class="announce-head">
            <h2 id="announceTitle" class="announce-title">【Gemini 3个月会员代开通道】正在同步实时公告与排队状态...</h2>
            <span id="announceBadge" class="announce-badge">状态同步中</span>
          </div>
          <p id="announceBody" class="announce-body">提交前请确认：关闭 Google 付款资料、退出所有家庭群组、账号位于支持地区且已完成年龄验证，并填写 32 位 2FA 密钥（非 6 位验证码），优先使用可信老号。
排队期间请勿修改密码或手动登录；未成功开通或排队中主动取消均自动全额退回卡密额度。</p>
        </div>
      </div>
      <div class="announce-guard">🛡️ 额度永久有效 · 零扣次保障</div>
    </section>

    <section class="card checklist-card" aria-label="兑换前核对清单">
      <div class="card-bar card-bar-pink"></div>
      <div class="checklist-header">
        <div class="checklist-title-wrap">
          <span>📖 兑换前请确认 · 3个月会员代开核对清单</span>
          <span class="chip chip-indigo">6 项必查</span>
        </div>
        <div class="checklist-actions">
          <a class="pill-link chip-emerald" href="https://payments.google.com/gp/w/home/settings" target="_blank" rel="noopener noreferrer">关闭付款资料 ↗</a>
          <a class="pill-link chip-amber" href="https://myaccount.google.com/family/details" target="_blank" rel="noopener noreferrer">退出家庭组 ↗</a>
          <a class="pill-link chip-indigo" href="/sub3-guide">完整图文教程 ↗</a>
          <button id="checklistToggle" class="pill-link" type="button" aria-expanded="false">展开教程 ⌄</button>
        </div>
      </div>
      <div id="checklistBody" class="checklist-body" hidden>
        <div class="checklist-tip">
          <span>兑换前请确认：大多数激活失败都源于以下某一项，请提交前逐条核对。</span>
          <a href="/sub3-guide" style="font-weight:800;text-decoration:underline;">查看详细图文与报错排查 ↗</a>
        </div>
        <div class="checklist-grid">
          <div class="check-item">
            <span class="check-num">1</span>
            <div>
              <h4>关闭付款资料 &amp; 退出家庭组</h4>
              <p>关闭付款资料，并退出所有 Google 家庭群组。</p>
              <div class="inline-links">
                <a href="https://payments.google.com/gp/w/home/settings" target="_blank" rel="noopener noreferrer">▶ 前往：付款资料</a>
                <a href="https://myaccount.google.com/family/details" target="_blank" rel="noopener noreferrer">▶ 前往：家庭组</a>
              </div>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">2</span>
            <div>
              <h4>无正在生效的订阅</h4>
              <p>账号当前没有正在生效的 Google One 或 Gemini 订阅（Jio 订阅过的账号不可用）。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">3</span>
            <div>
              <h4>地区支持 &amp; 年龄验证</h4>
              <p>账号位于支持的地区，并已完成年龄验证（仅支持个人普通 Gmail，组织 / 企业号不可用）。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">4</span>
            <div>
              <h4>优先使用可信老号</h4>
              <p>老的、可信的 Gmail 账号效果最好，新注册的 Gmail 账号可能会触发风控或被封号。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">5</span>
            <div>
              <h4>填写 32 位 2FA 密钥</h4>
              <p>用身份验证器开启两步验证，并填写 32 位密钥，而不是 6 位动态验证码（也支持 2～3 个 8 位备用码）。</p>
            </div>
          </div>
          <div class="check-item">
            <span class="check-num">6</span>
            <div>
              <h4>提交前不要改密码</h4>
              <p>提交前与排队期间不要修改密码；待开通成功后再修改密码和 2FA 密钥。</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="workspace">
      <!-- Left: Redemption Form -->
      <div class="card">
        <div class="card-bar"></div>
        <div class="card-pad">
          <div class="panel-head">
            <div class="panel-title">✨ 3个月代开</div>
            <span class="chip chip-indigo">Gemini Pro · SUB3</span>
          </div>

          <div class="segment-row">
            <div class="segment" role="tablist" aria-label="提交方式">
              <button id="tabSingle" class="active" type="button" role="tab">单个提交</button>
              <button id="tabBatch" type="button" role="tab">批量提交</button>
            </div>
            <span id="modeHelper" class="helper-muted">单账号快速提交</span>
          </div>

          <!-- Single Mode -->
          <div id="singleFormWrap">
            <form id="singleForm" novalidate>
              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">1</span>🔑 填写代开卡密</span>
                  <div class="step-actions">
                    <button id="pasteCardBtn" class="text-btn" type="button">粘贴卡密</button>
                  </div>
                </div>
                <div class="input-row">
                  <input id="singleCardCode" class="input mono" type="text" autocomplete="off" spellcheck="false" placeholder="请输入或粘贴 3 个月代开卡密" required />
                  <button id="checkCardBtn" class="check-card-btn" type="button">预检卡密</button>
                </div>
                <div id="cardCheckStatus" class="card-status" hidden></div>
                <div class="step-foot">
                  <span>验证失败自动返还额度</span>
                  <span>还没有卡密？<a href="${safeShopUrl}" target="_blank" rel="noopener noreferrer" style="color:var(--indigo-text);font-weight:700;">前往购买 ↗</a></span>
                </div>
              </div>

              <div class="step-box">
                <div class="step-head">
                  <span class="step-label"><span class="step-num">2</span>填写账号、密码与 2FA</span>
                  <div class="step-actions">
                    <a class="text-btn" href="/sub3-guide">代开教程</a>
                    <span class="helper-muted">不落库</span>
                  </div>
                </div>
                <div class="field-stack">
                  <input id="singleEmail" class="input" type="email" autocomplete="off" placeholder="Google 账号邮箱（必填，例如 example@gmail.com）" required />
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
                    <input id="singleTwofa" class="input mono" type="text" autocomplete="off" spellcheck="false" placeholder="xxxx xxxx xxxx xxxx xxxx xxxx xxxx xxxx" />
                  </div>

                  <div id="singleBackupWrap" hidden>
                    <div class="backup-grid backup-grid-3">
                      <input id="backupCode1" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="12345678" />
                      <input id="backupCode2" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="87654321" />
                      <input id="backupCode3" class="input mono" type="text" inputmode="numeric" maxlength="10" placeholder="第3个备用码(可选)" />
                    </div>
                  </div>

                  <details class="optional-details">
                    <summary>＋ 填写辅助邮箱（可选）</summary>
                    <input id="singleRecoveryEmail" class="input" type="email" autocomplete="off" placeholder="Google 辅助邮箱（选填）" />
                  </details>
                </div>
              </div>

              <button id="singleSubmitBtn" class="submit-btn" type="submit">⚡ 立即核销卡密 · 提交 3 个月代开 →</button>
              <div id="singleAlert" class="alert-box" hidden role="alert"></div>

              <div class="micro-features">
                <span>⚡ 24H 极速代开</span>
                <span>🛡️ 失败退还额度</span>
                <span>🔒 不存密码 2FA</span>
              </div>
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

              <div style="display:flex;gap:10px;">
                <button id="batchSubmitBtn" class="submit-btn" type="submit">⚡ 批量核销卡密 · 提交 3 个月代开</button>
                <button id="batchStopBtn" class="cancel-btn" type="button" hidden style="white-space:nowrap;">停止剩余提交</button>
              </div>
              <div id="batchAlert" class="alert-box" hidden role="alert"></div>
              <div id="batchLog" class="batch-log" hidden></div>
            </form>
          </div>
        </div>
        <div class="panel-footer-bar">🛡️ 开通即享 3 个月 Gemini 高级会员权益 · 密码与 2FA 不落库</div>
      </div>

      <!-- Right: Live Progress & Query -->
      <div class="card">
        <div class="card-bar card-bar-emerald"></div>
        <div class="card-pad">
          <div class="panel-head">
            <div class="panel-title">
              <span>📊 3个月代开进度</span>
              <span id="syncBadge" class="chip chip-emerald tabular">读秒同步</span>
            </div>
            <form id="queryForm" class="search-bar">
              <input id="queryInput" class="search-input mono" type="text" placeholder="按邮箱/卡密/单号" aria-label="按邮箱、卡密或单号查询进度" />
              <button id="refreshOrdersBtn" class="refresh-btn" type="submit">↻ 刷新</button>
            </form>
          </div>

          <div id="ordersToolbar" class="orders-toolbar" hidden>
            <span id="ordersSummary"></span>
            <div>
              <button id="exitSearchBtn" class="text-btn" type="button" hidden>返回本地追踪</button>
              <button id="clearTrackedBtn" class="text-btn" type="button" hidden>清空本地记录</button>
            </div>
          </div>

          <div id="ordersEmpty" class="empty-state">
            <div class="empty-icon" aria-hidden="true">〰️</div>
            <h3 id="emptyTitle">等待提交 3 个月代开任务</h3>
            <p id="emptyDesc">在左侧填入卡密、Google 账号邮箱、密码和 2FA 密钥后提交，此处将自动同步排队与开通结果。</p>
          </div>

          <div id="ordersList" class="orders-list" hidden></div>

          <div class="guarantee-box">
            <span>🛡️</span>
            <span>仅支持 3 个月套餐（sub3）· 排队中支持自助取消并退回卡密</span>
          </div>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-row">
        <span>✦ © 2026 ESMORANG AI 自助核销中心 · Gemini 3个月会员代开服务</span>
        <span>密码与 2FA 仅加密直传通道 · 本站不落库 · 失败自动退还卡密额度</span>
      </div>
      <div class="footer-disclaimer">
        免责声明：本站为独立第三方卡密自助核销前端，与 Google 或任何官方机构无隶属、授权或合作关系。提交的账号密码与 2FA 仅在本次开通时加密透传至上游通道，不在本站落库；开通完成后请及时修改账号密码与两步验证密钥。
      </div>
    </div>
  </footer>

  <script${nonceAttr}>${CLIENT_SCRIPT}</script>
</body>
</html>`;
}

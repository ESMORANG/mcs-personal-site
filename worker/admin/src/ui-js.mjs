export const DASHBOARD_JS = `const state = {
  days: 7,
  loading: false,
  loadSeq: 0,
  abortCtrl: null,
  importing: false,
  data: null,
};

function isSafeHttpsUrl(raw) {
  try {
    const u = new URL(String(raw || ""));
    return u.protocol === "https:" && (u.hostname === "esmorang.dev" || u.hostname.endsWith(".esmorang.dev"));
  } catch {
    return false;
  }
}

const $ = (sel) => document.querySelector(sel);

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "text") node.textContent = v;
    else if (k === "style" && v && typeof v === "object") {
      for (const [prop, val] of Object.entries(v)) {
        if (val !== null && val !== undefined) node.style[prop] = String(val);
      }
    } else if (k === "style" && typeof v === "string") {
      for (const decl of v.split(";")) {
        const idx = decl.indexOf(":");
        if (idx === -1) continue;
        const prop = decl.slice(0, idx).trim();
        const val = decl.slice(idx + 1).trim();
        if (prop && val) node.style.setProperty(prop, val);
      }
    } else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (v !== null && v !== undefined) node.setAttribute(k, String(v));
  }
  for (const c of children) {
    if (typeof c === "string") node.appendChild(document.createTextNode(c));
    else if (c) node.appendChild(c);
  }
  return node;
}

function clampPct(raw) {
  if (raw === null || raw === undefined || raw === "") return 0;
  const n = Number(raw);
  if (!Number.isFinite(n)) return 0;
  return Math.min(100, Math.max(0, Math.round(n * 10) / 10));
}

function fmtNum(n) {
  const v = Number(n) || 0;
  return v.toLocaleString("zh-CN");
}

function fmtMoney(n) {
  const v = Number(n) || 0;
  return "¥" + v.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtMoneyCompact(n) {
  const v = Number(n) || 0;
  const isInt = Math.abs(v - Math.round(v)) < 0.005;
  return "¥" + v.toLocaleString("zh-CN", {
    minimumFractionDigits: isInt ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function fmtRelTime(ms) {
  if (!ms) return "—";
  const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diff < 60) return diff + "秒前";
  if (diff < 3600) return Math.floor(diff / 60) + "分钟前";
  if (diff < 86400) return Math.floor(diff / 3600) + "小时前";
  return Math.floor(diff / 86400) + "天前";
}

function isAccountFrozen(acc) {
  return Boolean(acc && (acc.frozen || acc.healthStatus === "frozen" || acc.quotaTier === "frozen"));
}

function fmtShortDateTime(ms) {
  const ts = Number(ms);
  if (!Number.isFinite(ts) || ts <= 0) return "";
  const dt = new Date(ts);
  const mm = String(dt.getMonth() + 1).padStart(2, "0");
  const dd = String(dt.getDate()).padStart(2, "0");
  const hh = String(dt.getHours()).padStart(2, "0");
  const mi = String(dt.getMinutes()).padStart(2, "0");
  return \`\${mm}-\${dd} \${hh}:\${mi}\`;
}

function quotaBarClass(pct) {
  if (pct === null || pct === undefined) return "bar-fill";
  if (pct <= 10) return "bar-fill bar-fill-bad";
  if (pct <= 30) return "bar-fill bar-fill-warn";
  return "bar-fill";
}

function niceAxisTop(maxVal) {
  const raw = Math.max(8, Number(maxVal) || 0);
  const step = Math.pow(10, Math.floor(Math.log10(raw / 4 || 1)));
  const candidates = [1, 2, 2.5, 5, 10].map((m) => m * step);
  const chosenStep = candidates.find((s) => s * 4 >= raw) || Math.ceil(raw / 4);
  return { max: chosenStep * 4, step: chosenStep };
}

function renderTrendChart(container, daily) {
  container.replaceChildren();
  if (!Array.isArray(daily) || daily.length === 0) {
    container.appendChild(el("div", { class: "empty-hint", text: "暂无访客趋势数据" }));
    return;
  }

  const W = 620;
  const H = 178;
  const pad = { top: 14, right: 16, bottom: 28, left: 40 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const maxY = Math.max(
    1,
    ...daily.map((d) => Math.max(Number(d.views) || 0, Number(d.visits) || 0))
  );
  const axis = niceAxisTop(maxY);

  const xAt = (i) =>
    daily.length === 1 ? pad.left + plotW / 2 : pad.left + (i / (daily.length - 1)) * plotW;
  const yAt = (v) => pad.top + plotH - (Math.max(0, Number(v) || 0) / axis.max) * plotH;

  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", \`0 0 \${W} \${H}\`);
  svg.setAttribute("class", "chart-svg");

  const defs = document.createElementNS(ns, "defs");
  const grad = document.createElementNS(ns, "linearGradient");
  grad.setAttribute("id", "cobaltArea");
  grad.setAttribute("x1", "0");
  grad.setAttribute("y1", "0");
  grad.setAttribute("x2", "0");
  grad.setAttribute("y2", "1");
  const s1 = document.createElementNS(ns, "stop");
  s1.setAttribute("offset", "0%");
  s1.setAttribute("stop-color", "#1E4D8C");
  s1.setAttribute("stop-opacity", "0.20");
  const s2 = document.createElementNS(ns, "stop");
  s2.setAttribute("offset", "100%");
  s2.setAttribute("stop-color", "#1E4D8C");
  s2.setAttribute("stop-opacity", "0.01");
  grad.append(s1, s2);
  defs.appendChild(grad);
  svg.appendChild(defs);

  // Horizontal grid lines (4 clean intervals)
  for (let t = 0; t <= 4; t++) {
    const val = Math.round(axis.step * t);
    const y = yAt(val);
    const line = document.createElementNS(ns, "line");
    line.setAttribute("x1", pad.left);
    line.setAttribute("x2", W - pad.right);
    line.setAttribute("y1", y);
    line.setAttribute("y2", y);
    line.setAttribute("stroke", t === 0 ? "#D5D2C8" : "#EAE8DF");
    line.setAttribute("stroke-width", "1");
    svg.appendChild(line);

    const lbl = document.createElementNS(ns, "text");
    lbl.setAttribute("x", pad.left - 7);
    lbl.setAttribute("y", y + 3.5);
    lbl.setAttribute("text-anchor", "end");
    lbl.setAttribute("font-size", "11.5");
    lbl.setAttribute("fill", "#6B7684");
    lbl.textContent = String(val);
    svg.appendChild(lbl);
  }

  const pvPts = daily.map((d, i) => [xAt(i), yAt(d.views)]);
  const visPts = daily.map((d, i) => [xAt(i), yAt(d.visits)]);

  const areaD =
    \`M \${pvPts[0][0]} \${pad.top + plotH} \` +
    pvPts.map((p) => \`L \${p[0]} \${p[1]}\`).join(" ") +
    \` L \${pvPts[pvPts.length - 1][0]} \${pad.top + plotH} Z\`;
  const area = document.createElementNS(ns, "path");
  area.setAttribute("d", areaD);
  area.setAttribute("fill", "url(#cobaltArea)");
  svg.appendChild(area);

  const visLine = document.createElementNS(ns, "polyline");
  visLine.setAttribute("fill", "none");
  visLine.setAttribute("stroke", "#9A7230");
  visLine.setAttribute("stroke-width", "1.75");
  visLine.setAttribute("stroke-dasharray", "4 3");
  visLine.setAttribute("points", visPts.map((p) => p.join(",")).join(" "));
  svg.appendChild(visLine);

  const pvLine = document.createElementNS(ns, "polyline");
  pvLine.setAttribute("fill", "none");
  pvLine.setAttribute("stroke", "#1E4D8C");
  pvLine.setAttribute("stroke-width", "2.25");
  pvLine.setAttribute("points", pvPts.map((p) => p.join(",")).join(" "));
  svg.appendChild(pvLine);

  const step = Math.max(1, Math.ceil(daily.length / 7));
  daily.forEach((d, i) => {
    const cx = pvPts[i][0];
    const cy = pvPts[i][1];
    const dot = document.createElementNS(ns, "circle");
    dot.setAttribute("cx", cx);
    dot.setAttribute("cy", cy);
    dot.setAttribute("r", daily.length <= 10 ? "3.4" : "2.2");
    dot.setAttribute("fill", "#1E4D8C");
    dot.setAttribute("stroke", "#FFFFFF");
    dot.setAttribute("stroke-width", "1.2");
    const tip = document.createElementNS(ns, "title");
    tip.textContent = \`\${d.date} · PV \${fmtNum(d.views)} · 访次 \${fmtNum(d.visits)}\`;
    dot.appendChild(tip);
    svg.appendChild(dot);

    if (i % step === 0 || i === daily.length - 1) {
      const tx = document.createElementNS(ns, "text");
      tx.setAttribute("x", cx);
      tx.setAttribute("y", H - 6);
      tx.setAttribute("text-anchor", "middle");
      tx.setAttribute("font-size", "11.5");
      tx.setAttribute("fill", "#6B7684");
      tx.textContent = d.date.slice(5);
      svg.appendChild(tx);
    }
  });

  container.appendChild(svg);
  const peak = daily.reduce((best, cur) => (cur.views > best.views ? cur : best), daily[0]);
  const legend = el("div", { class: "chart-legend" }, [
    el("div", { class: "chart-legend-items" }, [
      el("span", {}, [el("i", { class: "legend-dot legend-dot-cobalt" }), "页面浏览 PV"]),
      el("span", {}, [el("i", { class: "legend-dot legend-dot-gilt" }), "独立访次 Visits"]),
    ]),
    peak && peak.views > 0
      ? el("span", { text: \`峰值 \${peak.date.slice(5)} · \${fmtNum(peak.views)} PV\` })
      : null,
  ]);
  container.appendChild(legend);
}

function renderAnalytics(cf) {
  const chip = $("#cf-status-chip");
  const notice = $("#cf-notice");
  const topList = $("#cf-top-pages");
  const hostsWrap = $("#cf-hosts-summary");

  $("#kpi-cf-tag").textContent = \`近 \${cf.days} 天\`;

  if (cf.status === "ok") {
    chip.className = "status-chip status-ok";
    chip.textContent = "已连接";
    notice.hidden = true;
    $("#kpi-cf-views").textContent = fmtNum(cf.totals.views);
    $("#kpi-cf-sub").textContent = \`独立访次 \${fmtNum(cf.totals.visits)} · \${cf.hosts.length || 1} 个域\`;
    renderTrendChart($("#cf-chart-wrap"), cf.daily);

    hostsWrap.replaceChildren();
    if (Array.isArray(cf.hosts) && cf.hosts.length > 0) {
      hostsWrap.hidden = false;
      cf.hosts.forEach((h) => {
        const shortHost = h.host.replace(/\.esmorang\.dev$/, "") || "esmorang.dev";
        hostsWrap.appendChild(
          el("span", { class: "host-pill" }, [
            shortHost === "esmorang.dev" ? "主站" : shortHost,
            " ",
            el("strong", { text: fmtNum(h.views) }),
          ])
        );
      });
    } else {
      hostsWrap.hidden = true;
    }
  } else {
    chip.className = cf.status === "unconfigured" ? "status-chip status-warn" : "status-chip status-bad";
    chip.textContent = cf.status === "unconfigured" ? "待配 Token" : "拉取失败";
    notice.hidden = false;
    notice.textContent = cf.message || "Cloudflare Web Analytics 暂不可用";
    $("#kpi-cf-views").textContent = "—";
    $("#kpi-cf-sub").textContent = cf.status === "unconfigured" ? "配置只读 Token 后自动点亮" : cf.message;
    $("#cf-chart-wrap").replaceChildren(
      el("div", { class: "empty-hint", text: "配置只读 Analytics Token 后显示近 7/30 天趋势图" })
    );
    hostsWrap.hidden = true;
  }

  topList.replaceChildren();
  const pages = Array.isArray(cf.topPages) ? cf.topPages.slice(0, 8) : [];
  if (pages.length === 0) {
    topList.appendChild(el("li", { class: "empty-hint", text: "暂无热门路径记录" }));
    return;
  }
  const maxViews = Math.max(1, ...pages.map((p) => p.views));
  pages.forEach((p, idx) => {
    const pct = Math.max(4, Math.round((p.views / maxViews) * 100));
    const shortHost = p.host === "esmorang.dev" ? "主站" : p.host.replace(/\.esmorang\.dev$/, "");
    const item = el("li", { class: "rank-item" }, [
      el("span", { class: idx < 3 ? "rank-num is-top" : "rank-num", text: String(idx + 1) }),
      el("div", { class: "rank-main" }, [
        el("div", { class: "rank-title-row" }, [
          shortHost ? el("span", { class: "rank-host", text: shortHost }) : null,
          el("span", { class: "rank-title", text: p.path, title: p.host + p.path }),
        ]),
        el("div", { class: "bar-track" }, [el("div", { class: "bar-fill", style: { width: \`\${pct}%\` } })]),
      ]),
      el("div", { class: "rank-count" }, [
        fmtNum(p.views),
        el("span", { class: "rank-subcount", text: \`\${fmtNum(p.visits)} 访\` }),
      ]),
    ]);
    topList.appendChild(item);
  });
}

function renderKb(kb) {
  const list = $("#kb-ranking");
  list.replaceChildren();

  if (kb.status !== "ok") {
    $("#kpi-kb-views").textContent = "—";
    $("#kpi-kb-sub").textContent = kb.message || "kb-api 拉取失败";
    list.appendChild(el("li", { class: "empty-hint", text: kb.message || "无法连接 kb-api.esmorang.dev" }));
    return;
  }

  $("#kpi-kb-tag").textContent = \`\${kb.articleCount} 篇\`;
  $("#kpi-kb-views").textContent = fmtNum(kb.totalViews);
  const top1 = kb.ranking[0];
  $("#kpi-kb-sub").textContent = top1 ? \`榜首：\${top1.title}\` : "暂无文章";

  const maxV = Math.max(1, ...kb.ranking.map((r) => r.views));
  kb.ranking.slice(0, 10).forEach((art, idx) => {
    const pct = art.views > 0 ? Math.max(5, Math.round((art.views / maxV) * 100)) : 2;
    const item = el("li", { class: "rank-item" }, [
      el("span", { class: idx < 3 ? "rank-num is-top" : "rank-num", text: String(idx + 1) }),
      el("div", { class: "rank-main" }, [
        el("div", { class: "rank-title-row" }, [
          el("a", {
            class: "rank-title",
            href: isSafeHttpsUrl(art.url) ? art.url : "https://esmorang.dev/kb/",
            target: "_blank",
            rel: "noopener noreferrer",
            text: art.title,
            title: art.title,
          }),
          el("span", { class: "rank-cat", text: art.category }),
        ]),
        el("div", { class: "bar-track" }, [el("div", { class: "bar-fill bar-fill-gilt", style: { width: \`\${pct}%\` } })]),
      ]),
      el("div", { class: "rank-count", text: fmtNum(art.views) }),
    ]);
    list.appendChild(item);
  });
}

function renderHub(hub) {
  const notice = $("#hub-notice");
  const nodesWrap = $("#hub-nodes");
  const poolWrap = $("#hub-pool");
  const tasksList = $("#hub-tasks");
  nodesWrap.replaceChildren();
  poolWrap.replaceChildren();
  tasksList.replaceChildren();

  if (hub.status !== "ok") {
    notice.hidden = false;
    notice.textContent = hub.message || "Hub 暂不可用";
    $("#kpi-hub-val").textContent = "—";
    $("#kpi-hub-sub").textContent = hub.message || "连接异常";
    return;
  }
  notice.hidden = true;

  const activeTotal = hub.tasksSummary.running + hub.tasksSummary.queued + hub.tasksSummary.waitingApproval;
  $("#kpi-hub-tag").textContent = \`\${hub.onlineNodesCount}/\${hub.nodes.length} 在线\`;
  const hubVal = $("#kpi-hub-val");
  hubVal.replaceChildren(
    document.createTextNode(String(activeTotal)),
    el("span", { class: "kpi-unit", text: "进行中" })
  );

  const usablePool = hub.accountPool.filter((a) => !isAccountFrozen(a));
  const frozenCount = hub.accountPool.length - usablePool.length;
  const activePool = usablePool.find((a) => a.active) || usablePool[0];
  const roundPct = (v) => (v === null || v === undefined ? "—" : Math.round(Number(v)) + "%");
  if (hub.accountPool.length > 0 && usablePool.length === 0) {
    $("#kpi-hub-sub").textContent = \`共享池 \${hub.accountPool.length} 个账号已全部冻结\`;
  } else if (activePool) {
    $("#kpi-hub-sub").textContent =
      \`\${activePool.alias} · 5h \${roundPct(activePool.gemini5hPct)} / 周 \${roundPct(activePool.geminiWeeklyPct)}\`;
  } else {
    $("#kpi-hub-sub").textContent = \`近 30 条完成 \${hub.tasksSummary.succeeded}\`;
  }

  hub.nodes.forEach((n) => {
    const nodeFrozen = Boolean(n.frozen || n.healthStatus === "frozen" || n.quotaTier === "frozen");
    const nodeMeta = !n.online
      ? \`离线 · \${fmtRelTime(n.lastSeenMs)}\`
      : nodeFrozen
        ? \`\${n.activeAccountAlias || "账号"} · 已冻结\`
        : \`\${n.activeAccountAlias || "就绪"} · \${n.os}\`;
    const pill = el("div", { class: n.online && nodeFrozen ? "node-pill is-frozen" : "node-pill" }, [
      el("div", { class: "node-left" }, [
        el("span", { class: n.online ? "dot is-online" : "dot" }),
        el("div", {}, [
          el("div", { class: "node-name", text: n.name }),
          el("div", { class: "node-meta", text: nodeMeta }),
        ]),
      ]),
      el("div", { class: "node-meta", text: \`槽位 \${n.activeCount}/\${n.maxConcurrency}\` }),
    ]);
    nodesWrap.appendChild(pill);
  });

  $("#hub-pool-summary").textContent = frozenCount > 0
    ? \`\${usablePool.length}/\${hub.accountPool.length} 可用 · \${frozenCount} 冻结\`
    : \`\${hub.accountPool.length} 个隔离账号\`;
  if (hub.accountPool.length === 0) {
    poolWrap.appendChild(el("div", { class: "empty-hint", text: "暂无共享池额度记录" }));
  } else {
    hub.accountPool.forEach((acc) => {
      if (isAccountFrozen(acc)) {
        const frozenReason = String(acc.frozenReason || "").trim();
        const noteText = frozenReason || "已暂停选号与切换";
        const frozenAt = fmtShortDateTime(acc.frozenAtMs);
        const tipParts = [
          acc.alias,
          acc.maskedHint,
          "已冻结（已暂停选号与切换）",
          frozenReason,
          frozenAt ? \`冻结于 \${frozenAt}\` : "",
        ].filter(Boolean);
        const card = el("div", { class: "pool-card is-frozen", title: tipParts.join(" · ") }, [
          el("div", { class: "pool-top" }, [
            el("span", { class: "pool-name", text: acc.alias }),
            el("span", { class: "pool-badge pool-badge-frozen", text: "已冻结" }),
          ]),
          el("div", { class: "pool-row is-frozen" }, [
            el("span", { text: "Gemini 5h" }),
            el("strong", { text: "冻结" }),
          ]),
          el("div", { class: "bar-track is-frozen" }, [
            el("div", { class: "bar-fill bar-fill-frozen" }),
          ]),
          el("div", { class: "pool-row is-frozen" }, [
            el("span", { text: "Gemini 周" }),
            el("strong", { text: "禁用" }),
          ]),
          el("div", { class: "bar-track is-frozen" }, [
            el("div", { class: "bar-fill bar-fill-frozen" }),
          ]),
          el("div", { class: "pool-frozen-note", text: noteText, title: noteText }),
        ]);
        poolWrap.appendChild(card);
        return;
      }

      const g5 = clampPct(acc.gemini5hPct);
      const gw = clampPct(acc.geminiWeeklyPct);
      const tierSuffix = acc.planTier && acc.planTier !== "Unknown" ? \` (\${acc.planTier})\` : "";
      const card = el("div", { class: acc.active ? "pool-card is-active" : "pool-card" }, [
        el("div", { class: "pool-top" }, [
          el("span", { class: "pool-name", text: \`\${acc.alias}\${tierSuffix}\` }),
          acc.active
            ? el("span", { class: "pool-badge", text: "使用中" })
            : el("span", { class: "pool-hint", text: acc.maskedHint }),
        ]),
        el("div", { class: "pool-row" }, [el("span", { text: "Gemini 5h" }), el("strong", { text: \`\${acc.gemini5hPct ?? "—"}%\` })]),
        el("div", { class: "bar-track" }, [el("div", { class: quotaBarClass(acc.gemini5hPct), style: { width: \`\${g5}%\` } })]),
        el("div", { class: "pool-row" }, [el("span", { text: "Gemini 周" }), el("strong", { text: \`\${acc.geminiWeeklyPct ?? "—"}%\` })]),
        el("div", { class: "bar-track" }, [el("div", { class: quotaBarClass(acc.geminiWeeklyPct), style: { width: \`\${gw}%\` } })]),
      ]);
      poolWrap.appendChild(card);
    });
  }

  $("#hub-tasks-summary").textContent = \`运行 \${hub.tasksSummary.running} · 待审 \${hub.tasksSummary.waitingApproval} · 完成 \${hub.tasksSummary.succeeded}\`;
  if (hub.recentTasks.length === 0) {
    tasksList.appendChild(el("li", { class: "empty-hint", text: "暂无近期任务" }));
  } else {
    hub.recentTasks.slice(0, 6).forEach((t) => {
      const item = el("li", { class: "task-item" }, [
        el("span", { class: \`task-badge task-\${String(t.status || "").toUpperCase()}\`, text: String(t.status || "").toUpperCase() }),
        el("a", {
          class: "task-title",
          href: isSafeHttpsUrl(t.url) ? t.url : "https://hub.esmorang.dev/",
          target: "_blank",
          rel: "noopener noreferrer",
          text: t.title,
          title: t.title,
        }),
        el("span", { class: "task-time", text: \`\${t.node || "auto"} · \${fmtRelTime(t.updatedMs)}\` }),
      ]);
      tasksList.appendChild(item);
    });
  }
}

function renderLedger(ledger, redeem) {
  const chip = $("#redeem-chip");
  if (redeem && redeem.status === "ok" && redeem.passRate !== null) {
    chip.className = redeem.passRate >= 75 ? "status-chip status-ok" : "status-chip status-warn";
    chip.textContent = \`sub3 通过率 \${redeem.passRate}%\`;
    const strip = $("#redeem-strip");
    const blocks = $("#redeem-blocks");
    blocks.replaceChildren();
    const okCount = redeem.blocks.filter((b) => b === "success").length;
    $("#redeem-ratio").textContent = \`\${okCount} / \${redeem.blocks.length} 成功\`;
    redeem.blocks.forEach((b) => {
      blocks.appendChild(el("span", { class: b === "success" ? "r-blk ok" : "r-blk fail", title: b }));
    });
    strip.hidden = redeem.blocks.length === 0;
  } else {
    chip.className = "status-chip status-gilt";
    chip.textContent = "订单账本";
    $("#redeem-strip").hidden = true;
  }

  const s = ledger?.summary || {
    thisMonth: { orders: 0, gross: 0, net: 0 },
    last30d: { orders: 0, gross: 0, net: 0 },
    allTime: { orders: 0, gross: 0, net: 0 },
  };

  $("#kpi-ledger-tag").textContent = ledger?.month || "本月";
  const netEl = $("#kpi-ledger-net");
  const netFormatted = (Number(s.thisMonth.net) || 0).toLocaleString("zh-CN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  netEl.replaceChildren(
    el("span", { class: "kpi-currency", text: "¥" }),
    document.createTextNode(netFormatted)
  );
  $("#kpi-ledger-sub").textContent =
    \`\${fmtNum(s.thisMonth.orders)} 单 · 销 \${fmtMoneyCompact(s.thisMonth.gross)}\`;

  $("#lm-month-net").textContent = fmtMoneyCompact(s.thisMonth.net);
  $("#lm-month-sub").textContent = \`\${fmtNum(s.thisMonth.orders)}单 · 销\${fmtMoneyCompact(s.thisMonth.gross)}\`;
  $("#lm-30d-net").textContent = fmtMoneyCompact(s.last30d.net);
  $("#lm-30d-sub").textContent = \`\${fmtNum(s.last30d.orders)}单 · 销\${fmtMoneyCompact(s.last30d.gross)}\`;
  $("#lm-all-net").textContent = fmtMoneyCompact(s.allTime.net);
  $("#lm-all-sub").textContent = \`\${fmtNum(s.allTime.orders)}单 · 销\${fmtMoneyCompact(s.allTime.gross)}\`;

  const entries = Array.isArray(ledger?.entries) ? ledger.entries : [];
  $("#ledger-count").textContent = \`\${entries.length} 条\`;
  const list = $("#ledger-list");
  list.replaceChildren();

  if (entries.length === 0) {
    list.appendChild(el("li", { class: "empty-hint", text: "暂无记账流水，可在上方快速记一笔或粘贴 CSV" }));
    return;
  }

  entries.forEach((entry) => {
    const delBtn = el("button", {
      type: "button",
      class: "del-btn",
      title: "删除此条记录",
      text: "×",
      onclick: async () => {
        if (!confirm(\`确定删除 \${entry.entryDate} 的记账记录？\`)) return;
        const r = await fetch(\`/api/linlin/ledger/\${entry.id}\`, { method: "DELETE" });
        if (r.status === 401) {
          location.reload();
          return;
        }
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) {
          renderLedger(j, state.data?.redeem);
          showLedgerMsg("已删除记录", false);
        } else {
          showLedgerMsg(j.error || "删除失败", true);
        }
      },
    });
    const detail = \`销 \${fmtMoney(entry.grossAmount)}\${entry.note ? " · " + entry.note : ""}\`;
    list.appendChild(
      el("li", { class: "ledger-item" }, [
        el("div", { class: "ledger-left" }, [
          el("div", { class: "ledger-top-line" }, [
            el("span", { class: "ledger-date", text: entry.entryDate }),
            el("span", { class: "ledger-qty", text: \`\${entry.ordersCount} 单\` }),
          ]),
          el("div", { class: "ledger-note", text: detail, title: detail }),
        ]),
        el("div", { class: "ledger-right" }, [
          el("span", { class: "ledger-amt", text: \`+\${fmtMoney(entry.netProfit)}\` }),
          delBtn,
        ]),
      ])
    );
  });
}

function showLedgerMsg(text, isErr) {
  const box = $("#ledger-msg");
  box.textContent = text;
  box.className = isErr ? "form-msg is-err" : "form-msg";
}

async function loadOverview() {
  if (state.abortCtrl) {
    try { state.abortCtrl.abort(); } catch {}
  }
  const mySeq = ++state.loadSeq;
  const ctrl = new AbortController();
  state.abortCtrl = ctrl;
  state.loading = true;
  const btn = $("#refresh-btn");
  btn.textContent = "同步中…";
  btn.disabled = true;

  try {
    const res = await fetch(\`/api/overview?days=\${state.days}\`, {
      headers: { Accept: "application/json" },
      signal: ctrl.signal,
    });
    if (mySeq !== state.loadSeq) return;
    if (res.status === 401) {
      location.reload();
      return;
    }
    const data = await res.json();
    if (mySeq !== state.loadSeq) return;
    state.data = data;
    renderAnalytics(data.analytics);
    renderKb(data.kb);
    renderHub(data.hub);
    renderLedger(data.linlin, data.redeem);
    const ts = new Date(data.generatedAt || Date.now());
    $("#last-updated").textContent = \`最近同步：\${ts.toLocaleTimeString("zh-CN", { hour12: false })}\`;
  } catch (err) {
    if (err && err.name === "AbortError") return;
    if (mySeq !== state.loadSeq) return;
    $("#last-updated").textContent = "同步失败：" + String(err?.message || err);
  } finally {
    if (mySeq === state.loadSeq) {
      state.loading = false;
      state.abortCtrl = null;
      btn.textContent = "刷新";
      btn.disabled = false;
    }
  }
}

function init() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  $("#f-date").value = \`\${y}-\${m}-\${d}\`;

  document.querySelectorAll(".seg-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const nextDays = Number(btn.dataset.days) === 30 ? 30 : 7;
      if (nextDays === state.days) return;
      state.days = nextDays;
      document.querySelectorAll(".seg-btn").forEach((b) => b.classList.toggle("is-active", b === btn));
      loadOverview();
    });
  });

  $("#refresh-btn").addEventListener("click", () => loadOverview());

  $("#ledger-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = {
      entryDate: $("#f-date").value,
      ordersCount: Number($("#f-orders").value),
      grossAmount: Number($("#f-gross").value),
      netProfit: Number($("#f-net").value),
      note: $("#f-note").value.trim(),
    };
    const submitBtn = $("#f-submit");
    submitBtn.disabled = true;
    try {
      const r = await fetch("/api/linlin/ledger", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (r.status === 401) {
        location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        $("#f-gross").value = "";
        $("#f-net").value = "";
        $("#f-note").value = "";
        renderLedger(j, state.data?.redeem);
        showLedgerMsg("已记录 1 条流水", false);
      } else {
        showLedgerMsg(j.error || "保存失败", true);
      }
    } catch (err) {
      showLedgerMsg("网络错误：" + String(err?.message || err), true);
    } finally {
      submitBtn.disabled = false;
    }
  });

  $("#bulk-import-btn").addEventListener("click", async () => {
    if (state.importing) return;
    const text = $("#bulk-text").value.trim();
    if (!text) {
      showLedgerMsg("请先粘贴 CSV/表格行", true);
      return;
    }
    const importBtn = $("#bulk-import-btn");
    state.importing = true;
    importBtn.disabled = true;
    try {
      const r = await fetch("/api/linlin/ledger/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (r.status === 401) {
        location.reload();
        return;
      }
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) {
        $("#bulk-text").value = "";
        renderLedger(j, state.data?.redeem);
        showLedgerMsg(\`成功导入 \${j.inserted} 条流水\`, false);
      } else {
        showLedgerMsg(j.error || "导入失败", true);
      }
    } catch (err) {
      showLedgerMsg("网络错误：" + String(err?.message || err), true);
    } finally {
      state.importing = false;
      importBtn.disabled = false;
    }
  });

  loadOverview();
}

init();
`;

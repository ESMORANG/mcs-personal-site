export function renderDashboardHtml({
  email = "",
  authMethod = "",
  linlinMerchantUrl = "https://linlinai.com",
  linlinStoreUrl = "https://ai.esmorang.dev",
  hubUrl = "https://hub.esmorang.dev",
} = {}) {
  const esc = (s) =>
    String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  const authLabel =
    authMethod === "cloudflare_access"
      ? `Zero Trust · ${email || "管理员"}`
      : `管理员 · ${email || "已验证"}`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <meta name="robots" content="noindex, nofollow" />
  <title>ESMORANG · 站务总览</title>
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/app.css" />
</head>
<body>
  <div class="shell">
    <header class="masthead">
      <div class="brand-row">
        <div class="brand">
          <span class="brand-seal" aria-hidden="true">M</span>
          <div class="brand-copy">
            <h1 class="brand-title">ESMORANG <span class="brand-sep">/</span> 站务总览</h1>
            <p class="brand-sub">个人站流量 · 知识库排行 · Hub 算力 · 订单账本</p>
          </div>
        </div>
        <a class="btn btn-ghost btn-logout-mobile" href="/cdn-cgi/access/logout" title="退出登录">退出</a>
      </div>

      <div class="toolbar">
        <div class="segmented" role="group" aria-label="统计周期">
          <button type="button" class="seg-btn is-active" data-days="7">近 7 天</button>
          <button type="button" class="seg-btn" data-days="30">近 30 天</button>
        </div>
        <button type="button" id="refresh-btn" class="btn btn-ghost">刷新</button>
        <span class="auth-pill" title="${esc(authLabel)}">${esc(authLabel)}</span>
        <a class="btn btn-ghost btn-logout-desktop" href="/cdn-cgi/access/logout" title="退出 Zero Trust 登录">退出</a>
      </div>
    </header>

    <section class="kpi-grid" aria-label="核心指标">
      <article class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">网站访客</span>
          <span class="kpi-tag" id="kpi-cf-tag">近 7 天</span>
        </div>
        <div class="kpi-val" id="kpi-cf-views">—</div>
        <div class="kpi-meta" id="kpi-cf-sub">加载中…</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-head">
          <span class="kpi-label">知识库阅读</span>
          <span class="kpi-tag" id="kpi-kb-tag">KB</span>
        </div>
        <div class="kpi-val" id="kpi-kb-views">—</div>
        <div class="kpi-meta" id="kpi-kb-sub">加载中…</div>
      </article>

      <article class="kpi-card kpi-card-cobalt">
        <div class="kpi-head">
          <span class="kpi-label">Hub 算力</span>
          <span class="kpi-tag kpi-tag-cobalt" id="kpi-hub-tag">HUB</span>
        </div>
        <div class="kpi-val" id="kpi-hub-val">—</div>
        <div class="kpi-meta" id="kpi-hub-sub">加载中…</div>
      </article>

      <article class="kpi-card kpi-card-gilt">
        <div class="kpi-head">
          <span class="kpi-label">本月净收益</span>
          <span class="kpi-tag kpi-tag-gilt" id="kpi-ledger-tag">本月</span>
        </div>
        <div class="kpi-val" id="kpi-ledger-net">—</div>
        <div class="kpi-meta" id="kpi-ledger-sub">加载中…</div>
      </article>
    </section>

    <main class="bento-grid">
      <!-- 1. Cloudflare Web Analytics -->
      <section class="panel span-7" aria-labelledby="sec-analytics">
        <div class="panel-head">
          <div class="panel-title-group">
            <h2 id="sec-analytics" class="panel-title">访客趋势与 Top 页面</h2>
            <p class="panel-desc">Cloudflare Web Analytics · 实线为 PV，金虚线为访次</p>
          </div>
          <span class="status-chip" id="cf-status-chip">同步中</span>
        </div>

        <div id="cf-notice" class="notice-box" hidden></div>

        <div class="chart-wrap" id="cf-chart-wrap">
          <div class="empty-hint">正在读取 Cloudflare Analytics…</div>
        </div>

        <div class="subhead">
          <span class="subhead-title">热门路径 Top 8</span>
        </div>
        <div class="host-pills" id="cf-hosts-summary" hidden></div>
        <ul class="rank-list" id="cf-top-pages"></ul>
      </section>

      <!-- 2. Knowledge Vault Ranking -->
      <section class="panel span-5" aria-labelledby="sec-kb">
        <div class="panel-head">
          <div class="panel-title-group">
            <h2 id="sec-kb" class="panel-title">文章阅读量排行</h2>
            <p class="panel-desc">数据源：kb-api.esmorang.dev</p>
          </div>
          <a class="panel-link" href="https://esmorang.dev/kb/" target="_blank" rel="noopener noreferrer">知识库 ↗</a>
        </div>
        <ul class="rank-list kb-list" id="kb-ranking"></ul>
      </section>

      <!-- 3. Hub Nodes, Tasks & Account Quotas -->
      <section class="panel span-7" aria-labelledby="sec-hub">
        <div class="panel-head">
          <div class="panel-title-group">
            <h2 id="sec-hub" class="panel-title">Hub 节点、任务与账号额度</h2>
            <p class="panel-desc">只读令牌聚合 · 共享池 5h 与周限额实时监控</p>
          </div>
          <a class="panel-link" href="${esc(hubUrl)}" target="_blank" rel="noopener noreferrer">打开 Hub 看板 ↗</a>
        </div>

        <div id="hub-notice" class="notice-box" hidden></div>

        <div class="hub-nodes" id="hub-nodes"></div>

        <div class="subhead">
          <span class="subhead-title">共享账号池额度</span>
          <span class="subhead-right" id="hub-pool-summary"></span>
        </div>
        <div class="pool-grid" id="hub-pool"></div>

        <div class="subhead">
          <span class="subhead-title">近期任务</span>
          <span class="subhead-right" id="hub-tasks-summary"></span>
        </div>
        <ul class="task-list" id="hub-tasks"></ul>
      </section>

      <!-- 4. Order & Revenue Ledger -->
      <section class="panel span-5 panel-gilt-accent" aria-labelledby="sec-ledger">
        <div class="panel-head">
          <div class="panel-title-group">
            <h2 id="sec-ledger" class="panel-title">订单与收益账本</h2>
            <p class="panel-desc">商户后台暂未开放接口 · 支持单笔或 CSV 批量记账</p>
          </div>
          <span class="status-chip status-gilt" id="redeem-chip">通道 —</span>
        </div>

        <div class="merchant-actions">
          <a class="btn btn-primary btn-merchant-main" href="${esc(linlinMerchantUrl)}" target="_blank" rel="noopener noreferrer">打开商户后台 ↗</a>
          <a class="btn btn-secondary" href="${esc(linlinStoreUrl)}" target="_blank" rel="noopener noreferrer">店铺首页 ↗</a>
          <a class="btn btn-ghost" href="https://redeem.esmorang.dev/" target="_blank" rel="noopener noreferrer">核销页 ↗</a>
        </div>

        <div class="redeem-strip" id="redeem-strip" hidden>
          <div class="redeem-head">
            <span class="redeem-label">sub3 通道近 24 单脉搏</span>
            <span class="redeem-ratio" id="redeem-ratio"></span>
          </div>
          <div class="redeem-blocks" id="redeem-blocks"></div>
        </div>

        <div class="ledger-metrics">
          <div class="lm-cell">
            <span class="lm-label">本月净收益</span>
            <strong class="lm-val" id="lm-month-net">—</strong>
            <span class="lm-sub" id="lm-month-sub">—</span>
          </div>
          <div class="lm-cell">
            <span class="lm-label">近 30 天</span>
            <strong class="lm-val" id="lm-30d-net">—</strong>
            <span class="lm-sub" id="lm-30d-sub">—</span>
          </div>
          <div class="lm-cell">
            <span class="lm-label">累计净收益</span>
            <strong class="lm-val" id="lm-all-net">—</strong>
            <span class="lm-sub" id="lm-all-sub">—</span>
          </div>
        </div>

        <form id="ledger-form" class="ledger-form">
          <div class="form-grid">
            <label class="field field-date">
              <span>日期</span>
              <input type="date" name="entryDate" id="f-date" required />
            </label>
            <label class="field field-orders">
              <span>订单数</span>
              <input type="number" name="ordersCount" id="f-orders" min="0" step="1" value="1" inputmode="numeric" required />
            </label>
            <label class="field field-gross">
              <span>销售额 (¥)</span>
              <input type="number" name="grossAmount" id="f-gross" min="0" step="0.01" inputmode="decimal" placeholder="0.00" required />
            </label>
            <label class="field field-net">
              <span>净收益 (¥)</span>
              <input type="number" name="netProfit" id="f-net" step="0.01" inputmode="decimal" placeholder="0.00" required />
            </label>
            <label class="field field-note">
              <span>备注（可选）</span>
              <input type="text" name="note" id="f-note" maxlength="120" placeholder="如：Plus月付 / 3个月代开" />
            </label>
            <button type="submit" class="btn btn-gilt field-submit" id="f-submit">记一笔</button>
          </div>
          <div class="form-msg" id="ledger-msg" role="status" aria-live="polite"></div>
        </form>

        <details class="bulk-box">
          <summary>批量粘贴 CSV / 表格导入</summary>
          <p class="bulk-hint">每行格式：<code>YYYY-MM-DD,订单数,销售额,净收益,备注</code>（逗号或 Tab 分隔，可含表头）</p>
          <textarea id="bulk-text" rows="4" placeholder="2026-12-20,1,136,26,Plus月付&#10;2026-12-21,1,132,22,Plus月付"></textarea>
          <div class="bulk-actions">
            <button type="button" class="btn btn-secondary" id="bulk-import-btn">导入账本</button>
          </div>
        </details>

        <div class="subhead">
          <span class="subhead-title">近期流水</span>
          <span class="subhead-right" id="ledger-count">0 条</span>
        </div>
        <ul class="ledger-list" id="ledger-list"></ul>
      </section>
    </main>

    <footer class="foot">
      <span id="last-updated">等待首次同步…</span>
      <span class="foot-meta">${esc(authLabel)} · admin.esmorang.dev</span>
    </footer>
  </div>
  <script type="module" src="/app.js"></script>
</body>
</html>`;
}

export const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#F6F5F0" stroke="#DEDCD3" stroke-width="2"/>
  <rect x="6" y="6" width="52" height="52" rx="10" fill="none" stroke="#9A7230" stroke-width="1.5" stroke-opacity="0.65"/>
  <text x="32" y="42" text-anchor="middle" font-family="Georgia, serif" font-size="30" font-weight="700" fill="#1E4D8C">M</text>
</svg>`;

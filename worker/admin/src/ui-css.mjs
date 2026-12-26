export const DASHBOARD_CSS = `/* ESMORANG Admin Dashboard — Paper + Cobalt + Bronze Gold Editorial Aesthetic */
:root {
  --paper: #F6F5F0;
  --surface: #FFFFFF;
  --surface-tint: #FAF9F5;
  --ink: #161B22;
  --muted: #55606E;
  --cobalt: #1E4D8C;
  --cobalt-dark: #153A6B;
  --cobalt-soft: #EBF1F9;
  --cobalt-rule: #C7D7EE;
  --gilt: #9A7230;
  --gilt-ink: #7A581F;
  --gilt-soft: #F7F1E3;
  --gilt-rule: #E4D5B2;
  --rule: #DEDCD3;
  --ok: #1E6E47;
  --ok-soft: #EAF5EF;
  --ok-rule: #BFE2CE;
  --warn: #9A6700;
  --warn-soft: #FDF3DF;
  --warn-rule: #ECD39C;
  --bad: #B42318;
  --bad-soft: #FDECEB;
  --bad-rule: #F4C3BE;
  --font-serif: Georgia, "Songti SC", "STSong", "Source Han Serif SC", "Noto Serif SC", serif;
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --radius: 12px;
  --radius-sm: 8px;
}

*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

html { overflow-x: clip; }

body {
  margin: 0;
  background-color: var(--paper);
  background-image: radial-gradient(rgba(30, 77, 140, 0.035) 1px, transparent 1px);
  background-size: 20px 20px;
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
}

a { color: var(--cobalt); text-decoration: none; }
a:hover { text-decoration: underline; }

.shell {
  max-width: 1320px;
  margin: 0 auto;
  padding: 20px 24px 36px;
}

/* Masthead */
.masthead {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding-bottom: 16px;
  margin-bottom: 18px;
  border-bottom: 1px solid var(--rule);
}

.brand-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-width: 0;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
}

.brand-copy { min-width: 0; }

.brand-seal {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--gilt-rule);
  color: var(--cobalt);
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  box-shadow: inset 0 0 0 2px var(--paper);
}

.brand-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--ink);
  line-height: 1.25;
}

.brand-sep { color: var(--gilt); font-weight: 400; margin: 0 4px; }

.brand-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.brand-row .btn-logout-mobile { display: none; }

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.segmented {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius-sm);
  padding: 2px;
}

.seg-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  min-height: 30px;
  padding: 4px 12px;
  border-radius: 6px;
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s, color 0.15s;
}

.seg-btn.is-active {
  background: var(--cobalt);
  color: #fff;
}

.auth-pill {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--gilt-ink);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-rule);
  padding: 0 11px;
  border-radius: 999px;
  max-width: 280px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font: inherit;
  font-size: 13px;
  font-weight: 500;
  min-height: 36px;
  padding: 0 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  cursor: pointer;
  white-space: nowrap;
  text-decoration: none !important;
  transition: background 0.15s, border-color 0.15s, transform 0.1s;
}

.btn:active { transform: translateY(1px); }
.btn-ghost { background: var(--surface); color: var(--ink); }
.btn-ghost:hover { border-color: var(--cobalt); color: var(--cobalt); }
.btn-primary { background: var(--cobalt); border-color: var(--cobalt); color: #fff; }
.btn-primary:hover { background: var(--cobalt-dark); border-color: var(--cobalt-dark); }
.btn-secondary { background: var(--cobalt-soft); border-color: var(--cobalt-rule); color: var(--cobalt-dark); }
.btn-secondary:hover { background: #DCE7F5; }
.btn-gilt { background: var(--gilt); border-color: var(--gilt); color: #fff; }
.btn-gilt:hover { background: var(--gilt-ink); border-color: var(--gilt-ink); }

/* KPI Grid */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 18px;
}

.kpi-card {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  padding: 16px 18px;
  box-shadow: 0 2px 8px rgba(22, 27, 34, 0.03);
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  min-width: 0;
}

.kpi-card-cobalt {
  border-top: 2px solid var(--cobalt);
}

.kpi-card-gilt {
  border-color: var(--gilt-rule);
  border-top: 2px solid var(--gilt);
  background: linear-gradient(180deg, #FFFDF8 0%, #FFFFFF 100%);
}

.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 10px;
}

.kpi-label {
  font-size: 12.5px;
  color: var(--muted);
  font-weight: 500;
  white-space: nowrap;
}

.kpi-tag {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--muted);
  background: var(--paper);
  border: 1px solid var(--rule);
  padding: 1px 7px;
  border-radius: 999px;
  white-space: nowrap;
}

.kpi-tag-cobalt { color: var(--cobalt); background: var(--cobalt-soft); border-color: var(--cobalt-rule); }
.kpi-tag-gilt { color: var(--gilt-ink); background: var(--gilt-soft); border-color: var(--gilt-rule); }

.kpi-val {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 28px;
  font-weight: 700;
  letter-spacing: -0.025em;
  color: var(--ink);
  line-height: 1.15;
  display: flex;
  align-items: baseline;
  gap: 4px;
  flex-wrap: wrap;
}

.kpi-currency {
  font-size: 18px;
  font-weight: 600;
  color: var(--gilt-ink);
  margin-right: 1px;
}

.kpi-unit {
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 600;
  color: var(--muted);
}

.kpi-meta {
  margin-top: 8px;
  font-size: 12px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* Bento Grid */
.bento-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 18px;
}

.span-7 { grid-column: span 7; }
.span-5 { grid-column: span 5; }

.panel {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  padding: 20px 22px;
  box-shadow: 0 2px 10px rgba(22, 27, 34, 0.03);
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.panel-gilt-accent {
  border-top: 3px solid var(--gilt);
}

.panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 14px;
}

.panel-title-group { min-width: 0; }

.panel-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 16.5px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.3;
}

.panel-desc {
  margin: 3px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.panel-link {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--cobalt);
  white-space: nowrap;
  flex-shrink: 0;
  padding-top: 2px;
}

.status-chip {
  font-family: var(--font-mono);
  font-size: 11px;
  padding: 3px 9px;
  border-radius: 999px;
  background: var(--paper);
  border: 1px solid var(--rule);
  color: var(--muted);
  white-space: nowrap;
  flex-shrink: 0;
}

.status-ok { background: var(--ok-soft); border-color: var(--ok-rule); color: var(--ok); }
.status-warn { background: var(--warn-soft); border-color: var(--warn-rule); color: var(--warn); }
.status-bad { background: var(--bad-soft); border-color: var(--bad-rule); color: var(--bad); }
.status-gilt { background: var(--gilt-soft); border-color: var(--gilt-rule); color: var(--gilt-ink); }

.notice-box {
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-rule);
  color: var(--gilt-ink);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  font-size: 12.5px;
  margin-bottom: 12px;
  line-height: 1.55;
}

.subhead {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  margin: 16px 0 8px;
  padding-top: 12px;
  border-top: 1px dashed var(--rule);
}

.subhead-title { white-space: nowrap; flex-shrink: 0; }

.subhead-right {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: 11.5px;
  text-align: right;
}

/* Host Pills */
.host-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 10px;
}

.host-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
  background: var(--surface-tint);
  border: 1px solid var(--rule);
  border-radius: 999px;
  padding: 2px 9px;
}

.host-pill strong { color: var(--ink); font-weight: 600; }

/* Chart */
.chart-wrap {
  position: relative;
  width: 100%;
  min-height: 184px;
  background: var(--surface-tint);
  border: 1px solid var(--rule);
  border-radius: var(--radius-sm);
  padding: 12px 12px 8px;
}

.chart-svg {
  width: 100%;
  height: 178px;
  display: block;
}

.chart-legend {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 11.5px;
  color: var(--muted);
  margin-top: 6px;
  padding: 0 2px;
}

.chart-legend-items {
  display: flex;
  gap: 14px;
}

.legend-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: middle;
}

.legend-dot-cobalt { background: var(--cobalt); }
.legend-dot-gilt { background: var(--gilt); }

.empty-hint {
  text-align: center;
  color: var(--muted);
  font-size: 12.5px;
  padding: 24px 12px;
}

/* Subtle loading stability so panels do not violently jump before first paint */
.rank-list:empty,
.hub-nodes:empty,
.pool-grid:empty,
.task-list:empty,
.ledger-list:empty {
  min-height: 72px;
  border-radius: var(--radius-sm);
  background: var(--surface-tint);
  border: 1px dashed rgba(222, 220, 211, 0.72);
}

/* Rank Lists (Top Pages & KB) */
.rank-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.rank-item {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr) auto;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--surface-tint);
  border: 1px solid transparent;
  transition: border-color 0.15s;
}

.rank-item:hover { border-color: var(--rule); }

.rank-num {
  width: 22px;
  height: 22px;
  border-radius: 6px;
  display: grid;
  place-items: center;
  font-family: var(--font-mono);
  font-size: 11px;
  font-weight: 700;
  background: var(--paper);
  color: var(--muted);
}

.rank-num.is-top {
  background: var(--gilt-soft);
  color: var(--gilt-ink);
  border: 1px solid var(--gilt-rule);
}

.rank-main { min-width: 0; }

.rank-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.rank-title {
  font-size: 13px;
  font-weight: 500;
  color: var(--ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rank-host {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--cobalt);
  background: var(--cobalt-soft);
  padding: 1px 6px;
  border-radius: 4px;
  flex-shrink: 0;
}

.rank-cat {
  font-size: 10.5px;
  color: var(--muted);
  background: var(--paper);
  border: 1px solid #E9E7DF;
  padding: 0 6px;
  border-radius: 4px;
  flex-shrink: 0;
}

.bar-track {
  margin-top: 5px;
  height: 5px;
  background: #ECEAE2;
  border-radius: 999px;
  overflow: hidden;
}

.bar-fill {
  width: 0;
  height: 100%;
  border-radius: 999px;
  background: var(--cobalt);
  transition: width 0.25s ease;
}

.bar-fill-gilt { background: var(--gilt); }
.bar-fill-ok { background: var(--ok); }
.bar-fill-warn { background: var(--warn); }
.bar-fill-bad { background: var(--bad); }

.rank-count {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--ink);
  text-align: right;
  white-space: nowrap;
  line-height: 1.2;
}

.rank-subcount {
  display: block;
  margin-top: 2px;
  font-size: 10.5px;
  font-weight: 400;
  color: var(--muted);
}

/* Hub Nodes & Pool */
.hub-nodes {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.node-pill {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  background: var(--surface-tint);
  min-width: 0;
}

.node-left {
  display: flex;
  align-items: center;
  gap: 9px;
  min-width: 0;
}

.dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
  background: #A0AAB5;
}

.dot.is-online { background: var(--ok); box-shadow: 0 0 0 3px var(--ok-soft); }

.node-pill.is-frozen {
  border-style: dashed;
  border-color: #CFCFD4;
  background: #F3F2ED;
  opacity: 0.85;
}

.node-name { font-weight: 600; font-size: 13.5px; line-height: 1.25; }
.node-meta { font-size: 11.5px; color: var(--muted); font-family: var(--font-mono); white-space: nowrap; }

.pool-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.pool-card {
  padding: 11px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  background: var(--surface-tint);
  min-width: 0;
}

.pool-card.is-active {
  border-color: var(--cobalt);
  background: #F5F9FE;
}

.pool-card.is-frozen {
  border-style: dashed;
  border-color: #C7C9CE;
  background: #F2F1EC;
  opacity: 0.82;
}

.pool-card.is-frozen .pool-name { color: var(--muted); }

.pool-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
}

.pool-name { font-size: 12.5px; font-weight: 600; white-space: nowrap; }

.pool-badge {
  font-size: 10px;
  font-family: var(--font-mono);
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cobalt);
  color: #fff;
  flex-shrink: 0;
}

.pool-badge-frozen {
  background: #E5E7EB;
  color: #4B5563;
  border: 1px solid #D1D5DB;
}

.pool-hint {
  font-size: 10.5px;
  color: var(--muted);
  font-family: var(--font-mono);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.pool-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  margin-top: 6px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

.pool-row strong { color: var(--ink); font-weight: 600; }
.pool-row.is-frozen strong { color: var(--muted); font-weight: 500; }

.bar-track.is-frozen {
  background: repeating-linear-gradient(-45deg, #E5E4DF, #E5E4DF 4px, #EFECE6 4px, #EFECE6 8px);
  border: 1px solid #D9D8D1;
}

.bar-fill-frozen {
  width: 0;
  background: #9CA3AF;
}

.pool-frozen-note {
  margin-top: 7px;
  padding-top: 5px;
  border-top: 1px dashed #D5D4CD;
  font-size: 10.5px;
  line-height: 1.35;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.task-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.task-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 9px;
  padding: 8px 10px;
  border-radius: 7px;
  background: var(--surface-tint);
  font-size: 12.5px;
}

.task-badge {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: 4px;
  white-space: nowrap;
}

.task-RUNNING, .task-running { background: var(--cobalt-soft); color: var(--cobalt); }
.task-QUEUED, .task-queued, .task-WAITING_APPROVAL, .task-waiting_approval { background: var(--warn-soft); color: var(--warn); }
.task-SUCCEEDED, .task-succeeded { background: var(--ok-soft); color: var(--ok); }
.task-FAILED, .task-failed, .task-CANCELED, .task-canceled { background: var(--bad-soft); color: var(--bad); }

.task-title {
  color: var(--ink);
  font-weight: 500;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.task-time {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
  white-space: nowrap;
}

/* Order & Revenue Ledger Panel */
.merchant-actions {
  display: grid;
  grid-template-columns: 1.35fr 1fr 0.9fr;
  gap: 8px;
  margin-bottom: 12px;
}

.redeem-strip {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 9px 11px;
  border-radius: var(--radius-sm);
  background: var(--surface-tint);
  border: 1px solid var(--rule);
  margin-bottom: 12px;
}

.redeem-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.redeem-label { font-size: 11.5px; color: var(--muted); }
.redeem-ratio { font-family: var(--font-mono); font-size: 11px; color: var(--ink); font-weight: 600; }

.redeem-blocks {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 3px;
  width: 100%;
}

.r-blk {
  height: 12px;
  border-radius: 2px;
  background: var(--rule);
}

.r-blk.ok { background: var(--ok); }
.r-blk.fail { background: var(--bad); }

.ledger-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  border-radius: var(--radius-sm);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-rule);
  margin-bottom: 12px;
  overflow: hidden;
}

.lm-cell {
  padding: 10px 11px;
  min-width: 0;
}

.lm-cell + .lm-cell {
  border-left: 1px solid var(--gilt-rule);
}

.lm-label {
  display: block;
  font-size: 11px;
  color: var(--gilt-ink);
  white-space: nowrap;
}

.lm-val {
  display: block;
  margin-top: 3px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
  line-height: 1.2;
}

.lm-sub {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ledger-form {
  padding: 13px;
  border-radius: var(--radius-sm);
  background: var(--surface-tint);
  border: 1px solid var(--rule);
}

.form-grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 9px;
  align-items: end;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 11.5px;
  color: var(--muted);
  min-width: 0;
}

.field-date { grid-column: span 7; }
.field-orders { grid-column: span 5; }
.field-gross { grid-column: span 6; }
.field-net { grid-column: span 6; }
.field-note { grid-column: span 8; }
.field-submit { grid-column: span 4; height: 38px; }

.ledger-form input, .bulk-box textarea {
  width: 100%;
  min-width: 0;
  font-family: var(--font-mono);
  font-size: 13.5px;
  line-height: 1.3;
  height: 38px;
  padding: 0 10px;
  border-radius: 6px;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
  -webkit-appearance: none;
  appearance: none;
}

.bulk-box textarea {
  height: auto;
  padding: 8px 10px;
  line-height: 1.5;
}

.ledger-form input:focus, .bulk-box textarea:focus {
  outline: none;
  border-color: var(--cobalt);
  box-shadow: 0 0 0 2px var(--cobalt-soft);
}

.form-msg {
  margin-top: 6px;
  font-size: 12px;
  min-height: 16px;
  color: var(--ok);
}

.form-msg.is-err { color: var(--bad); }

.bulk-box {
  margin-top: 10px;
  border: 1px dashed var(--rule);
  border-radius: var(--radius-sm);
  padding: 9px 11px;
  font-size: 12px;
}

.bulk-box summary {
  cursor: pointer;
  color: var(--cobalt);
  font-weight: 500;
}

.bulk-hint { margin: 8px 0 6px; color: var(--muted); font-size: 11.5px; line-height: 1.5; }
.bulk-actions { margin-top: 8px; display: flex; justify-content: flex-end; }

.ledger-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
  max-height: 260px;
  overflow-y: auto;
}

.ledger-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--surface-tint);
  border: 1px solid transparent;
}

.ledger-item:hover { border-color: var(--rule); }

.ledger-left { min-width: 0; flex: 1; }

.ledger-top-line {
  display: flex;
  align-items: center;
  gap: 6px;
}

.ledger-date {
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  color: var(--ink);
}

.ledger-qty {
  font-family: var(--font-mono);
  font-size: 10.5px;
  color: var(--cobalt);
  background: var(--cobalt-soft);
  padding: 0 6px;
  border-radius: 4px;
}

.ledger-note {
  margin-top: 2px;
  font-size: 11.5px;
  color: var(--muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.ledger-right {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}

.ledger-amt {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--gilt-ink);
  white-space: nowrap;
}

.del-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 16px;
  line-height: 1;
  width: 26px;
  height: 26px;
  display: grid;
  place-items: center;
  border-radius: 6px;
}

.del-btn:hover { background: var(--bad-soft); color: var(--bad); }

.foot {
  margin-top: 20px;
  padding-top: 14px;
  border-top: 1px solid var(--rule);
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px 14px;
  font-size: 11.5px;
  color: var(--muted);
  font-family: var(--font-mono);
}

@media (max-width: 1080px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .span-7, .span-5 { grid-column: span 12; }
  .pool-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .shell { padding: 14px 14px 28px; }

  .masthead {
    flex-direction: column;
    align-items: stretch;
    gap: 10px;
    padding-bottom: 12px;
    margin-bottom: 14px;
  }

  .brand-seal { width: 34px; height: 34px; font-size: 17px; border-radius: 9px; }
  .brand-title { font-size: 18px; }
  .brand-sub { font-size: 11.5px; }

  .brand-row .btn-logout-mobile { display: inline-flex; min-height: 32px; padding: 0 10px; font-size: 12px; flex-shrink: 0; }
  .btn-logout-desktop, .auth-pill { display: none; }

  .toolbar {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 8px;
    align-items: center;
  }

  .segmented { width: 100%; display: grid; grid-template-columns: 1fr 1fr; }
  .seg-btn { text-align: center; padding: 6px 8px; }

  /* 2x2 KPI grid so all 4 KPIs fit cleanly above the fold on mobile */
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    margin-bottom: 14px;
  }

  .kpi-card { padding: 13px 13px 12px; border-radius: 11px; }
  .kpi-head { margin-bottom: 7px; }
  .kpi-label { font-size: 12px; }
  .kpi-tag { font-size: 10px; padding: 1px 6px; }
  .kpi-val { font-size: 22px; }
  .kpi-currency { font-size: 15px; }
  .kpi-unit { font-size: 12.5px; }
  .kpi-meta { margin-top: 6px; font-size: 11px; }

  .bento-grid { gap: 14px; }
  .panel { padding: 16px 15px; border-radius: 11px; }
  .panel-head {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 10px;
    row-gap: 3px;
    align-items: center;
    margin-bottom: 12px;
  }
  .panel-title-group { display: contents; }
  .panel-title { grid-column: 1; grid-row: 1; font-size: 15.5px; }
  .panel-head > .status-chip,
  .panel-head > .panel-link { grid-column: 2; grid-row: 1; justify-self: end; padding-top: 0; }
  .panel-desc { grid-column: 1 / -1; grid-row: 2; margin-top: 1px; line-height: 1.45; }

  .chart-wrap { padding: 10px 8px 6px; min-height: 170px; }
  .chart-svg { height: 158px; }

  .hub-nodes { grid-template-columns: 1fr; gap: 8px; }
  .pool-grid { grid-template-columns: 1fr; gap: 8px; }

  .task-item {
    grid-template-columns: auto minmax(0, 1fr);
    gap: 4px 8px;
    padding: 8px 9px;
  }
  .task-time { grid-column: 2; font-size: 10.5px; }

  /* Merchant actions: Row 1 full-width primary, Row 2 balanced 2-col */
  .merchant-actions {
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .btn-merchant-main { grid-column: 1 / -1; min-height: 42px; font-size: 14px; }

  /* Keep 3-col horizontal ledger metrics compact & untruncated on mobile */
  .lm-cell { padding: 9px 7px; }
  .lm-label { font-size: 10.5px; }
  .lm-val { font-size: 14.5px; }
  .lm-sub {
    font-size: 10px;
    line-height: 1.35;
    white-space: normal;
    overflow: visible;
    text-overflow: clip;
  }

  /* Balanced 12-col mobile form (zero gaps, zero iOS focus zoom) */
  .ledger-form { padding: 12px; }
  .form-grid { gap: 10px 8px; }
  .field-date { grid-column: span 8; }
  .field-orders { grid-column: span 4; }
  .field-gross { grid-column: span 6; }
  .field-net { grid-column: span 6; }
  .field-note { grid-column: span 12; }
  .field-submit { grid-column: span 12; height: 42px; font-size: 14px; }

  .ledger-form input, .bulk-box textarea {
    font-size: 16px;
    height: 42px;
  }
  .bulk-box textarea { height: auto; }

  .ledger-list { max-height: 300px; }
  .foot { flex-direction: column; gap: 4px; font-size: 11px; }
}
`;

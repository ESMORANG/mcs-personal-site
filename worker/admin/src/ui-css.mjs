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
  --gilt: #9A7230;
  --gilt-ink: #7A581F;
  --gilt-soft: #F7F1E3;
  --gilt-rule: #E4D5B2;
  --rule: #DEDCD3;
  --ok: #1E6E47;
  --ok-soft: #EAF5EF;
  --warn: #9A6700;
  --warn-soft: #FDF3DF;
  --bad: #B42318;
  --bad-soft: #FDECEB;
  --font-serif: Georgia, "Songti SC", "STSong", "Source Han Serif SC", "Noto Serif SC", serif;
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  --radius: 12px;
  --radius-sm: 8px;
}

*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }

body {
  margin: 0;
  background-color: var(--paper);
  background-image:
    radial-gradient(rgba(30, 77, 140, 0.035) 1px, transparent 1px);
  background-size: 20px 20px;
  color: var(--ink);
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.5;
  -webkit-font-smoothing: antialiased;
}

a { color: var(--cobalt); text-decoration: none; }
a:hover { text-decoration: underline; }

.shell {
  max-width: 1320px;
  margin: 0 auto;
  padding: 20px 22px 32px;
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

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.brand-seal {
  width: 38px;
  height: 38px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--gilt-rule);
  color: var(--cobalt);
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 700;
  display: grid;
  place-items: center;
  box-shadow: inset 0 0 0 2px var(--paper);
}

.brand-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 19px;
  font-weight: 700;
  letter-spacing: 0.02em;
  color: var(--ink);
}

.brand-sep { color: var(--gilt); font-weight: 400; margin: 0 4px; }

.brand-sub {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.segmented {
  display: inline-flex;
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
  padding: 5px 11px;
  border-radius: 6px;
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.seg-btn.is-active {
  background: var(--cobalt);
  color: #fff;
  font-weight: 500;
}

.auth-pill {
  font-family: var(--font-mono);
  font-size: 11.5px;
  color: var(--gilt-ink);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-rule);
  padding: 5px 10px;
  border-radius: 999px;
}

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  font: inherit;
  font-size: 12.5px;
  font-weight: 500;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  cursor: pointer;
  text-decoration: none !important;
  transition: background 0.15s, border-color 0.15s, transform 0.1s;
}

.btn:active { transform: translateY(1px); }
.btn-ghost { background: var(--surface); color: var(--ink); }
.btn-ghost:hover { border-color: var(--cobalt); color: var(--cobalt); }
.btn-primary { background: var(--cobalt); border-color: var(--cobalt); color: #fff; }
.btn-primary:hover { background: var(--cobalt-dark); border-color: var(--cobalt-dark); }
.btn-secondary { background: var(--cobalt-soft); border-color: #C7D7EE; color: var(--cobalt-dark); }
.btn-secondary:hover { background: #DCE7F5; }
.btn-gilt { background: var(--gilt); border-color: var(--gilt); color: #fff; }
.btn-gilt:hover { background: var(--gilt-ink); border-color: var(--gilt-ink); }

/* KPI Grid */
.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 14px;
  margin-bottom: 16px;
}

.kpi-card {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  padding: 15px 17px;
  box-shadow: 0 2px 8px rgba(22, 27, 34, 0.03);
}

.kpi-card-gilt {
  border-color: var(--gilt-rule);
  background: linear-gradient(180deg, #FFFDF8 0%, #FFFFFF 100%);
}

.kpi-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
}

.kpi-label {
  font-size: 12.5px;
  color: var(--muted);
  font-weight: 500;
}

.kpi-tag {
  font-family: var(--font-mono);
  font-size: 11px;
  color: var(--muted);
  background: var(--paper);
  border: 1px solid var(--rule);
  padding: 1px 7px;
  border-radius: 999px;
}

.kpi-tag-cobalt { color: var(--cobalt); background: var(--cobalt-soft); border-color: #C7D7EE; }
.kpi-tag-gilt { color: var(--gilt-ink); background: var(--gilt-soft); border-color: var(--gilt-rule); }

.kpi-val {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 25px;
  font-weight: 700;
  letter-spacing: -0.02em;
  color: var(--ink);
  line-height: 1.2;
}

.kpi-meta {
  margin-top: 6px;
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
  gap: 16px;
}

.span-7 { grid-column: span 7; }
.span-5 { grid-column: span 5; }

.panel {
  background: var(--surface);
  border: 1px solid var(--rule);
  border-radius: var(--radius);
  padding: 18px 20px;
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
  margin-bottom: 12px;
}

.panel-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.panel-desc {
  margin: 2px 0 0;
  font-size: 12px;
  color: var(--muted);
}

.panel-link {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--cobalt);
  white-space: nowrap;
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
}

.status-ok { background: var(--ok-soft); border-color: #BFE2CE; color: var(--ok); }
.status-warn { background: var(--warn-soft); border-color: #ECD39C; color: var(--warn); }
.status-bad { background: var(--bad-soft); border-color: #F4C3BE; color: var(--bad); }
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
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  margin: 14px 0 8px;
  padding-top: 10px;
  border-top: 1px dashed var(--rule);
}

.subhead-right {
  font-family: var(--font-mono);
  font-weight: 400;
  font-size: 11.5px;
}

/* Chart */
.chart-wrap {
  position: relative;
  width: 100%;
  min-height: 175px;
  background: var(--surface-tint);
  border: 1px solid var(--rule);
  border-radius: var(--radius-sm);
  padding: 10px 10px 6px;
}

.chart-svg {
  width: 100%;
  height: 165px;
  display: block;
}

.chart-legend {
  display: flex;
  gap: 14px;
  font-size: 11.5px;
  color: var(--muted);
  margin-top: 4px;
  padding: 0 4px;
}

.legend-dot {
  display: inline-block;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: middle;
}

.empty-hint {
  text-align: center;
  color: var(--muted);
  font-size: 12.5px;
  padding: 28px 12px;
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
  padding: 6px 8px;
  border-radius: 7px;
  background: var(--surface-tint);
  border: 1px solid transparent;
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
  padding: 1px 6px;
  border-radius: 4px;
  flex-shrink: 0;
}

.bar-track {
  margin-top: 4px;
  height: 5px;
  background: #ECEAE2;
  border-radius: 999px;
  overflow: hidden;
}

.bar-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--cobalt);
}

.bar-fill-gilt { background: var(--gilt); }
.bar-fill-ok { background: var(--ok); }
.bar-fill-warn { background: var(--warn); }
.bar-fill-bad { background: var(--bad); }

.rank-count {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  font-weight: 600;
  color: var(--ink);
  text-align: right;
  white-space: nowrap;
}

.rank-subcount {
  display: block;
  font-size: 10.5px;
  font-weight: 400;
  color: var(--muted);
}

/* Hub Nodes & Pool */
.hub-nodes {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.node-pill {
  flex: 1 1 200px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  background: var(--surface-tint);
}

.node-left {
  display: flex;
  align-items: center;
  gap: 8px;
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

.node-name { font-weight: 600; font-size: 13px; }
.node-meta { font-size: 11.5px; color: var(--muted); font-family: var(--font-mono); }

.pool-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(175px, 1fr));
  gap: 10px;
}

.pool-card {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--rule);
  background: var(--surface-tint);
}

.pool-card.is-active {
  border-color: var(--cobalt);
  background: #F6F9FE;
}

.pool-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 6px;
}

.pool-name { font-size: 12.5px; font-weight: 600; }

.pool-badge {
  font-size: 10px;
  font-family: var(--font-mono);
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--cobalt);
  color: #fff;
}

.pool-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 11px;
  color: var(--muted);
  margin-top: 5px;
  font-family: var(--font-mono);
}

.task-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.task-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--surface-tint);
  font-size: 12.5px;
}

.task-badge {
  font-family: var(--font-mono);
  font-size: 10px;
  font-weight: 600;
  padding: 2px 6px;
  border-radius: 4px;
}

.task-RUNNING { background: var(--cobalt-soft); color: var(--cobalt); }
.task-QUEUED, .task-WAITING_APPROVAL { background: var(--warn-soft); color: var(--warn); }
.task-SUCCEEDED { background: var(--ok-soft); color: var(--ok); }
.task-FAILED, .task-CANCELED { background: var(--bad-soft); color: var(--bad); }

.task-title {
  color: var(--ink);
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

/* LinLin Panel */
.linlin-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}

.redeem-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-tint);
  border: 1px solid var(--rule);
  margin-bottom: 12px;
}

.redeem-label { font-size: 11.5px; color: var(--muted); white-space: nowrap; }

.redeem-blocks {
  display: flex;
  gap: 3px;
  align-items: center;
}

.r-blk {
  width: 6px;
  height: 14px;
  border-radius: 2px;
  background: var(--rule);
}

.r-blk.ok { background: var(--ok); }
.r-blk.fail { background: var(--bad); }

.ledger-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  padding: 10px;
  border-radius: var(--radius-sm);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-rule);
  margin-bottom: 12px;
}

.lm-label {
  display: block;
  font-size: 11px;
  color: var(--gilt-ink);
}

.lm-val {
  display: block;
  margin-top: 2px;
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
  font-size: 13px;
  color: var(--ink);
}

.ledger-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-tint);
  border: 1px solid var(--rule);
}

.form-row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.form-row-note {
  display: flex;
  align-items: flex-end;
  gap: 8px;
}

.grow { flex: 1; }

.ledger-form label {
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: 11.5px;
  color: var(--muted);
}

.ledger-form input, .bulk-box textarea {
  width: 100%;
  font: inherit;
  font-size: 13px;
  font-family: var(--font-mono);
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--rule);
  background: var(--surface);
  color: var(--ink);
}

.ledger-form input:focus, .bulk-box textarea:focus {
  outline: none;
  border-color: var(--cobalt);
  box-shadow: 0 0 0 2px var(--cobalt-soft);
}

.form-msg {
  font-size: 12px;
  min-height: 16px;
  color: var(--ok);
}

.form-msg.is-err { color: var(--bad); }

.bulk-box {
  margin-top: 10px;
  border: 1px dashed var(--rule);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-size: 12px;
}

.bulk-box summary {
  cursor: pointer;
  color: var(--cobalt);
  font-weight: 500;
}

.bulk-hint { margin: 8px 0 6px; color: var(--muted); font-size: 11.5px; }
.bulk-actions { margin-top: 8px; display: flex; justify-content: flex-end; }

.ledger-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 220px;
  overflow-y: auto;
}

.ledger-item {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto auto;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--surface-tint);
  font-size: 12px;
}

.ledger-date { font-family: var(--font-mono); color: var(--muted); }
.ledger-note { color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ledger-amt { font-family: var(--font-mono); font-weight: 600; color: var(--gilt-ink); white-space: nowrap; }

.del-btn {
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
  font-size: 15px;
  line-height: 1;
  padding: 2px 5px;
  border-radius: 4px;
}

.del-btn:hover { background: var(--bad-soft); color: var(--bad); }

.foot {
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px solid var(--rule);
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--muted);
  font-family: var(--font-mono);
}

@media (max-width: 1024px) {
  .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .span-7, .span-5 { grid-column: span 12; }
}

@media (max-width: 600px) {
  .shell { padding: 14px 12px 24px; }
  .kpi-grid { grid-template-columns: 1fr; }
  .ledger-metrics { grid-template-columns: 1fr; }
}
`;

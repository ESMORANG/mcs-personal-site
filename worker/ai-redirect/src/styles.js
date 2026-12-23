export const SHARED_STYLES = `
/* ESMORANG Redeem Center — Unified Editorial Engineer Aesthetic
 * Synced with esmorang.dev palette:
 *   --paper:  #F6F5F0 (drafting paper neutral)
 *   --surface:#FFFFFF (clean print sheet)
 *   --ink:    #161B22 (blueprint charcoal ink)
 *   --muted:  #55606E (graphite secondary)
 *   --cobalt: #1E4D8C (precision engineering cobalt)
 *   --gilt:   #9A7230 (restrained card-foil gold accent)
 *   --rule:   #DEDCD3 (1px drafting hairline)
 */

:root {
  --paper: #F6F5F0;
  --bg: #F6F5F0;
  --surface: #FFFFFF;
  --surface-muted: #FAF9F6;
  --surface-subtle: #F1EFE8;
  --header-bg: rgba(246, 245, 240, 0.92);
  --rule: #DEDCD3;
  --border: #DEDCD3;
  --border-strong: #C7C4B8;
  --ink: #161B22;
  --text: #161B22;
  --text-secondary: #434D59;
  --text-muted: #55606E;
  --cobalt: #1E4D8C;
  --cobalt-dark: #153A6B;
  --cobalt-btn: #1E4D8C;
  --cobalt-btn-hover: #153A6B;
  --gilt: #9A7230;
  --gilt-soft: #F7F1E3;
  --gilt-border: #DFC99B;
  --gilt-ink: #6B4E1B;
  --font-serif: Georgia, "Songti SC", "STSong", "Source Han Serif SC", "Noto Serif SC", "SimSun", serif;
  --font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace;
  --radius-sm: 8px;
  --radius-md: 10px;
  --radius-lg: 12px;
  --ease-out: cubic-bezier(0.22, 1, 0.36, 1);
  --shadow-card: none;
  --shadow-soft: none;
  --indigo-soft: #EDF2F8;
  --indigo-border: #C5D5EA;
  --indigo-text: #1E4D8C;
  --emerald-soft: #EEF6F1;
  --emerald-border: #BFE0CC;
  --emerald-text: #1F6B45;
  --amber-soft: #F7F1E3;
  --amber-bg-end: #FBF8F1;
  --amber-border: #DFC99B;
  --amber-text: #6B4E1B;
  --rose-soft: #FDF2F2;
  --rose-border: #EAC5C5;
  --rose-text: #9F2B2B;
  --sky-soft: #EDF2F8;
  --sky-border: #C5D5EA;
  --sky-text: #1E4D8C;
  --input-bg: #FFFFFF;
  --matrix-ok: #2E7D54;
  --matrix-fail: #C24B4B;
  --matrix-proc: #B8862D;
  --matrix-pend: #B8B5AA;
}

[data-theme="dark"] {
  --paper: #12161C;
  --bg: #12161C;
  --surface: #191F27;
  --surface-muted: #1F2631;
  --surface-subtle: #262F3C;
  --header-bg: rgba(18, 22, 28, 0.92);
  --rule: #2D3644;
  --border: #2D3644;
  --border-strong: #414E61;
  --ink: #ECEAE4;
  --text: #ECEAE4;
  --text-secondary: #BCC4CF;
  --text-muted: #8E98A6;
  --cobalt: #6DA2E6;
  --cobalt-dark: #588FD6;
  --cobalt-btn: #245AA3;
  --cobalt-btn-hover: #1D4B8A;
  --gilt: #C9A35B;
  --gilt-soft: rgba(154, 114, 48, 0.16);
  --gilt-border: rgba(201, 163, 91, 0.36);
  --gilt-ink: #E5C787;
  --shadow-card: none;
  --shadow-soft: none;
  --indigo-soft: rgba(93, 144, 212, 0.14);
  --indigo-border: rgba(93, 144, 212, 0.34);
  --indigo-text: #8CB8EE;
  --emerald-soft: rgba(46, 125, 84, 0.16);
  --emerald-border: rgba(102, 186, 139, 0.34);
  --emerald-text: #80D2A5;
  --amber-soft: rgba(154, 114, 48, 0.16);
  --amber-bg-end: rgba(154, 114, 48, 0.12);
  --amber-border: rgba(201, 163, 91, 0.36);
  --amber-text: #E5C787;
  --rose-soft: rgba(194, 75, 75, 0.16);
  --rose-border: rgba(226, 124, 124, 0.34);
  --rose-text: #F09C9C;
  --sky-soft: rgba(93, 144, 212, 0.14);
  --sky-border: rgba(93, 144, 212, 0.34);
  --sky-text: #8CB8EE;
  --input-bg: #141920;
  --matrix-ok: #4EA375;
  --matrix-fail: #D46A6A;
  --matrix-proc: #C9A35B;
  --matrix-pend: #505B6B;
}

*, *::before, *::after { box-sizing: border-box; }
[hidden] { display: none !important; }
html {
  scroll-behavior: smooth;
  overflow-x: clip;
}
@media (prefers-reduced-motion: reduce) {
  html { scroll-behavior: auto; }
  .pulse-dot,
  .order-step-bar.is-active,
  .order-status-dot.is-active,
  .timeline-dot.is-active { animation: none !important; }
}

body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  font-family: var(--font-sans);
  font-size: 14px;
  line-height: 1.6;
  background-color: var(--bg);
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  overflow-x: clip;
  transition: background-color 0.2s ease, color 0.2s ease;
}

a { color: inherit; text-decoration: none; }
a:focus-visible,
button:focus-visible {
  outline: 2px solid var(--cobalt);
  outline-offset: 2px;
}
button, input, textarea { font: inherit; }
.mono { font-family: var(--font-mono); }
.tabular { font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }

/* Header */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  background: var(--header-bg);
  border-bottom: 1px solid var(--border);
}
.topbar-accent {
  display: none;
}
.topbar-inner {
  max-width: 780px;
  margin: 0 auto;
  padding: 0 20px;
  min-height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
  flex: 1;
  color: var(--text);
}
.brand-icon {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-sm);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  color: var(--text);
}
.brand-title {
  font-family: var(--font-serif);
  font-weight: 700;
  font-size: 14px;
  letter-spacing: 0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.brand-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  background: var(--gilt-soft);
  color: var(--gilt-ink);
  border: 1px solid var(--gilt-border);
  white-space: nowrap;
  flex-shrink: 0;
}
.brand-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--gilt);
}
.topbar-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.nav-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition: background-color 0.18s ease, border-color 0.18s ease, color 0.18s ease;
  white-space: nowrap;
}
.nav-btn:hover {
  border-color: var(--border-strong);
  background: var(--surface-muted);
  color: var(--text);
}
.nav-btn:active {
  transform: translateY(1px);
}
.nav-btn-primary {
  background: var(--surface);
  border-color: var(--border-strong);
  color: var(--cobalt);
}
.nav-btn-primary:hover {
  background: var(--surface-muted);
  border-color: var(--cobalt);
  color: var(--cobalt);
}
.nav-btn-cta {
  background: var(--cobalt-btn);
  border-color: var(--cobalt-btn);
  color: #FFFFFF;
}
.nav-btn-cta:hover {
  background: var(--cobalt-btn-hover);
  border-color: var(--cobalt-btn-hover);
  color: #FFFFFF;
}
.icon-btn {
  width: 34px;
  padding: 0;
  justify-content: center;
  color: var(--text-muted);
}

/* Main container: narrow editorial single column */
.container {
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 28px 20px 56px;
  flex: 1;
}

/* Compact editorial hero */
.hero {
  margin: 0 0 22px;
  text-align: left;
}
.hero h1 {
  margin: 0 0 6px;
  font-family: var(--font-serif);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: -0.015em;
  line-height: 1.3;
  color: var(--text);
}
.gemini-gradient {
  color: var(--text);
}
.hero-sub {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-muted);
}

/* Cards: flat hairline paper sheets */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  overflow: hidden;
  min-width: 0;
}
.card-bar,
.card-bar-pink,
.card-bar-emerald {
  display: none;
}
.card-pad { padding: 20px 22px; }

/* Unified Status & Telemetry card */
.telemetry { margin-bottom: 18px; }
.telemetry-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
  margin-bottom: 14px;
}
.telemetry-status-group {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  white-space: nowrap;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-secondary);
}
.status-pill.is-ok {
  background: var(--emerald-soft);
  border-color: var(--emerald-border);
  color: var(--emerald-text);
}
.status-pill.is-gilt {
  background: var(--gilt-soft);
  border-color: var(--gilt-border);
  color: var(--gilt-ink);
}
.status-pill.is-err {
  background: var(--rose-soft);
  border-color: var(--rose-border);
  color: var(--rose-text);
}
.status-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: currentColor;
  flex-shrink: 0;
}
.sync-source-note {
  font-size: 12px;
  color: var(--text-muted);
  white-space: nowrap;
}
.telemetry-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin-bottom: 12px;
}
.telemetry-kpi {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.telemetry-kpi.is-emphasis {
  border-color: var(--indigo-border);
  background: var(--indigo-soft);
}
.telemetry-kpi.is-paused {
  border-color: var(--gilt-border);
  background: var(--gilt-soft);
}
.telemetry-kpi-label {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.telemetry-kpi-value {
  font-family: var(--font-mono);
  font-size: 18px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--text);
}
.telemetry-kpi.is-emphasis .telemetry-kpi-value {
  color: var(--cobalt);
}
.telemetry-kpi.is-paused .telemetry-kpi-value {
  color: var(--gilt-ink);
}
.telemetry-kpi-sub {
  font-size: 11px;
  line-height: 1.4;
  color: var(--text-muted);
}
.telemetry-sample-note {
  margin: 0 0 12px;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-muted);
}
.rate-value {
  font-family: var(--font-mono);
  font-size: 17px;
  font-weight: 700;
  color: var(--text);
}
.matrix-wrap {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
}
.matrix {
  display: grid;
  grid-template-columns: repeat(44, minmax(0, 1fr));
  gap: 3px;
}
.matrix-cell {
  height: 10px;
  border-radius: 2px;
  background: var(--matrix-ok);
  transition: transform 0.15s ease;
}
.matrix-cell:hover { transform: scaleY(1.2); }
.matrix-cell.failed { background: var(--matrix-fail); }
.matrix-cell.processing { background: var(--matrix-proc); }
.matrix-cell.pending { background: var(--matrix-pend); opacity: 0.4; }
.telemetry-foot {
  margin-top: 10px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  font-size: 12px;
  color: var(--text-muted);
}
.ticker-line {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  max-width: 100%;
  overflow: hidden;
}
.ticker-line > span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.live-tag {
  padding: 1px 6px;
  border-radius: 4px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-weight: 600;
  font-size: 12px;
  flex-shrink: 0;
}

/* Channel status notice (paused / temporary channel maintenance) */
.channel-banner {
  margin-top: 12px;
  margin-bottom: 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  border-left: 3px solid var(--gilt);
  background: var(--surface-muted);
  color: var(--text);
  padding: 12px 14px;
}
.channel-banner-main {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
}
.channel-banner-icon {
  width: 24px;
  height: 24px;
  border-radius: 6px;
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-border);
  color: var(--gilt-ink);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}
.channel-banner-copy {
  min-width: 0;
  flex: 1;
}
.channel-banner-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
}
.channel-banner-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  line-height: 1.4;
  color: var(--text);
}
.channel-banner-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
  background: var(--surface);
  border: 1px solid var(--border);
  color: var(--text-muted);
  white-space: nowrap;
}
.channel-banner-body {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--text-secondary);
}

/* Collapsible Channel Announcement row */
.announce-details {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--border);
}
.announce-summary {
  list-style: none;
  cursor: pointer;
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 14px;
  color: var(--text);
  user-select: none;
}
.announce-summary::-webkit-details-marker { display: none; }
.announce-summary-title {
  flex: 1;
  min-width: 0;
  font-size: 14px;
  font-weight: 500;
  color: var(--text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.announce-details[open] .announce-summary-title {
  white-space: normal;
  color: var(--text);
}
.announce-toggle-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--cobalt);
  white-space: nowrap;
  flex-shrink: 0;
}
.announce-details[open] .announce-toggle-label::before {
  content: "收起";
}
.announce-details:not([open]) .announce-toggle-label::before {
  content: "展开公告";
}
.announce-body {
  margin: 10px 0 0;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-size: 14px;
  line-height: 1.65;
  white-space: pre-line;
  color: var(--text-secondary);
}

.pause-submit-note {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  border-left: 3px solid var(--gilt);
  color: var(--text-secondary);
  font-size: 12px;
  line-height: 1.6;
}
.pause-submit-note strong {
  color: var(--gilt-ink);
  font-weight: 700;
}

/* Checklist card (moved below workspace, collapsed by default) */
.checklist-card { margin-top: 18px; }
.checklist-header {
  padding: 14px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
}
.checklist-title-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 11.5px;
  font-weight: 600;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-secondary);
}
.chip-indigo { background: var(--indigo-soft); border-color: var(--indigo-border); color: var(--indigo-text); }
.chip-emerald { background: var(--emerald-soft); border-color: var(--emerald-border); color: var(--emerald-text); }
.chip-amber { background: var(--amber-soft); border-color: var(--amber-border); color: var(--amber-text); }
.chip-rose { background: var(--rose-soft); border-color: var(--rose-border); color: var(--rose-text); }
.chip-sky { background: var(--sky-soft); border-color: var(--sky-border); color: var(--sky-text); }

.checklist-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.pill-link {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  gap: 5px;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  font-weight: 600;
  white-space: nowrap;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-secondary);
  cursor: pointer;
  transition: border-color 0.18s ease, background-color 0.18s ease, color 0.18s ease;
}
.pill-link:hover {
  border-color: var(--border-strong);
  color: var(--text);
}
.pill-link.chip-emerald { background: var(--emerald-soft); border-color: var(--emerald-border); color: var(--emerald-text); }
.pill-link.chip-amber { background: var(--amber-soft); border-color: var(--amber-border); color: var(--amber-text); }
.pill-link.chip-indigo { background: var(--indigo-soft); border-color: var(--indigo-border); color: var(--indigo-text); }

.checklist-body {
  padding: 0 20px 20px;
  border-top: 1px solid var(--border);
}
.checklist-body[hidden] { display: none; }
.checklist-tip {
  margin: 14px 0;
  padding: 11px 14px;
  border-radius: var(--radius-sm);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-border);
  color: var(--gilt-ink);
  font-size: 12.5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.checklist-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.check-item {
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  gap: 10px;
  min-width: 0;
}
.check-num {
  width: 24px;
  height: 24px;
  border-radius: 50%;
  background: var(--surface);
  border: 1px solid var(--cobalt);
  color: var(--cobalt);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}
.check-item h4 {
  margin: 0 0 4px;
  font-size: 13.5px;
  font-weight: 700;
  color: var(--text);
}
.check-item p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-muted);
}
.inline-links {
  margin-top: 7px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.inline-links a {
  font-size: 12px;
  font-weight: 600;
  color: var(--cobalt);
}
.inline-links a:hover { text-decoration: underline; text-underline-offset: 3px; }

/* Workspace: single narrow editorial column */
.workspace {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.panel-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 14px;
  margin-bottom: 16px;
  border-bottom: 1px solid var(--border);
}
.panel-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
}

/* Segmented control */
.segment {
  display: inline-flex;
  padding: 2px;
  border-radius: var(--radius-sm);
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  gap: 2px;
}
.segment button {
  min-height: 32px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.segment button:hover {
  color: var(--text);
}
.segment button.active {
  background: var(--cobalt-btn);
  color: #FFFFFF;
}
.helper-muted {
  font-size: 12px;
  color: var(--text-muted);
}

/* Flat hairline form sections (no nested grey boxes) */
.step-box {
  padding: 0 0 16px;
  border-bottom: 1px solid var(--border);
  margin-bottom: 16px;
}
.step-box:last-of-type {
  padding-bottom: 0;
  border-bottom: 0;
}
.step-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.step-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.step-num {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--surface-muted);
  border: 1px solid var(--border-strong);
  color: var(--text-secondary);
  font-family: var(--font-mono);
  font-size: 12px;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.step-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.text-btn {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  border: 0;
  background: transparent;
  color: var(--cobalt);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 6px 8px;
  border-radius: 6px;
}
.text-btn:hover { text-decoration: underline; text-underline-offset: 3px; }

.field-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.input-row {
  position: relative;
  display: flex;
  gap: 8px;
  min-width: 0;
}
.input-row .input {
  flex: 1;
  min-width: 0;
}
.input, .textarea {
  width: 100%;
  min-width: 0;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  padding: 10px 12px;
  font-size: 14px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.input:focus, .textarea:focus {
  border-color: var(--cobalt);
  box-shadow: 0 0 0 3px rgba(30, 77, 140, 0.14);
}
.textarea {
  resize: vertical;
  line-height: 1.55;
  min-height: 104px;
}
.input-with-btn { padding-right: 48px; }
.input-inline-btn {
  position: absolute;
  right: 6px;
  top: 50%;
  transform: translateY(-50%);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-height: 36px;
  min-width: 40px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 8px;
}
.input-inline-btn:hover { color: var(--cobalt); }

.check-card-btn {
  flex-shrink: 0;
  min-height: 40px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--cobalt);
  background: var(--surface);
  color: var(--cobalt);
  font-size: 12.5px;
  font-weight: 600;
  padding: 0 13px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.check-card-btn:hover:not(:disabled) {
  background: var(--indigo-soft);
}
.check-card-btn:disabled { opacity: 0.55; cursor: not-allowed; }

.step-foot {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--text-muted);
}
.card-status {
  font-size: 12px;
  font-weight: 600;
  padding: 7px 10px;
  border-radius: var(--radius-sm);
  margin-top: 8px;
}
.card-status[hidden] { display: none; }
.card-status.ok {
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
}
.card-status.err {
  background: var(--rose-soft);
  border: 1px solid var(--rose-border);
  color: var(--rose-text);
}

/* Toggle switch */
.switch-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: 2px;
}
.switch-label-meta {
  font-size: 12px;
  color: var(--text-secondary);
}
.switch-label-meta strong { color: var(--cobalt); }
.switch-btn {
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  gap: 8px;
  border: 0;
  background: transparent;
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  padding: 4px 0;
}
.switch-track {
  width: 36px;
  height: 20px;
  border-radius: 999px;
  background: var(--border-strong);
  position: relative;
  transition: background-color 0.2s ease;
  flex-shrink: 0;
}
.switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #FFFFFF;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: transform 0.2s ease;
  box-shadow: 0 1px 3px rgba(22, 27, 34, 0.22);
}
.switch-btn[aria-pressed="true"] .switch-track { background: var(--cobalt); }
.switch-btn[aria-pressed="true"] .switch-thumb { transform: translateX(16px); }

.backup-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}
.backup-grid-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.optional-details {
  font-size: 12px;
  color: var(--text-muted);
}
.optional-details summary {
  cursor: pointer;
  font-weight: 600;
  color: var(--text-secondary);
  list-style: none;
  display: inline-flex;
  align-items: center;
  min-height: 36px;
  gap: 5px;
  padding: 4px 0;
}
.optional-details summary::-webkit-details-marker { display: none; }
.optional-details[open] .input { margin-top: 8px; }

/* Primary submit CTA */
.submit-btn {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--cobalt-btn);
  border-radius: var(--radius-sm);
  padding: 10px 16px;
  font-size: 14px;
  font-weight: 600;
  color: #FFFFFF;
  background: var(--cobalt-btn);
  cursor: pointer;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  transition: background-color 0.18s ease, border-color 0.18s ease;
}
.submit-btn:hover:not(:disabled) {
  background: var(--cobalt-btn-hover);
  border-color: var(--cobalt-btn-hover);
}
.submit-btn:active:not(:disabled) {
  transform: translateY(1px);
}
.submit-btn:disabled { opacity: 0.58; cursor: not-allowed; }

.micro-features {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--text-muted);
}
.panel-footer-bar {
  margin-top: 16px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  background: var(--surface-muted);
  font-size: 12px;
  color: var(--text-muted);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-align: center;
  text-wrap: balance;
}

.alert-box {
  margin-top: 12px;
  padding: 11px 14px;
  border-radius: var(--radius-sm);
  font-size: 12.5px;
  line-height: 1.55;
  font-weight: 600;
}
.alert-box[hidden] { display: none; }
.alert-box.ok {
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
}
.alert-box.err {
  background: var(--rose-soft);
  border: 1px solid var(--rose-border);
  color: var(--rose-text);
}
.alert-box.info {
  background: var(--indigo-soft);
  border: 1px solid var(--indigo-border);
  color: var(--indigo-text);
}

/* Batch progress log & precheck report */
.batch-actions-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}
.batch-actions-row .submit-btn {
  flex: 1 1 220px;
}
.batch-precheck-btn {
  min-height: 44px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--cobalt);
  background: var(--surface);
  color: var(--cobalt);
  font-size: 13.5px;
  font-weight: 600;
  padding: 0 16px;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, color 0.16s ease;
}
.batch-precheck-btn:hover:not(:disabled) {
  background: var(--indigo-soft);
}
.batch-precheck-btn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.batch-precheck-panel {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.batch-precheck-panel.is-ok {
  border-color: var(--emerald-border);
  background: var(--emerald-soft);
}
.batch-precheck-panel.is-err {
  border-color: var(--rose-border);
  background: var(--rose-soft);
}
.batch-precheck-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 700;
  color: var(--text);
}
.batch-precheck-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 200px;
  overflow-y: auto;
}
.batch-precheck-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  padding: 7px 10px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  font-size: 12px;
}
.batch-precheck-code {
  font-weight: 700;
  color: var(--text);
  word-break: break-all;
}
.batch-precheck-meta {
  color: var(--text-secondary);
}

/* One-stop card summary & balance proof panel */
.card-summary-panel {
  margin-bottom: 14px;
  padding: 14px 16px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--indigo-border);
  background: var(--surface-muted);
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.card-summary-panel.is-err {
  border-color: var(--rose-border);
  background: var(--rose-soft);
}
.card-summary-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.card-summary-id {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text);
  word-break: break-all;
}
.card-summary-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.card-summary-grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 8px;
}
.card-summary-stat {
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.card-summary-stat span {
  font-size: 11px;
  color: var(--text-muted);
}
.card-summary-stat strong {
  font-family: var(--font-mono);
  font-size: 15px;
  font-weight: 700;
  color: var(--text);
}
.card-summary-stat.is-ok strong { color: var(--emerald-text); }
.card-summary-stat.is-cobalt strong { color: var(--cobalt); }
.card-summary-stat.is-gilt strong { color: var(--gilt-ink); }
.card-summary-stat.is-err strong { color: var(--rose-text); }
.card-balance-proof {
  padding: 8px 10px;
  border-radius: 6px;
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
  font-size: 12px;
  font-weight: 600;
  line-height: 1.5;
}

/* Completion notification settings & live alert bar */
.notify-bar {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  font-size: 12px;
  color: var(--text-secondary);
}
.notify-bar-copy {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 240px;
}
.notify-bar-actions {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex-shrink: 0;
}
.notify-btn {
  min-height: 32px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}
.notify-btn:hover:not(:disabled) {
  border-color: var(--cobalt);
  color: var(--cobalt);
}
.notify-btn.is-active {
  background: var(--indigo-soft);
  border-color: var(--indigo-border);
  color: var(--cobalt);
}
.notify-event-banner {
  margin-bottom: 12px;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-border);
  color: var(--gilt-ink);
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.notify-event-banner.is-ok {
  background: var(--emerald-soft);
  border-color: var(--emerald-border);
  color: var(--emerald-text);
}
.notify-event-banner.is-err {
  background: var(--rose-soft);
  border-color: var(--rose-border);
  color: var(--rose-text);
}
.order-wait-tag {
  font-size: 11.5px;
  color: var(--text-muted);
  font-weight: 600;
}

.batch-log {
  margin-top: 12px;
  padding: 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  max-height: 220px;
  overflow-y: auto;
  font-size: 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.batch-log[hidden] { display: none; }
.batch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  min-width: 0;
}
.batch-row > span:first-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  min-width: 0;
}

/* Right panel: Search & Orders */
.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex: 1 1 240px;
  width: 100%;
  max-width: 100%;
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 38px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  padding: 0 11px;
  font-size: 12.5px;
  outline: none;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.search-input:focus {
  border-color: var(--cobalt);
  box-shadow: 0 0 0 3px rgba(30, 77, 140, 0.14);
}
.refresh-btn {
  height: 38px;
  padding: 0 13px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
  transition: border-color 0.16s ease, background-color 0.16s ease, color 0.16s ease;
}
.refresh-btn:hover {
  border-color: var(--border-strong);
  background: var(--surface-muted);
  color: var(--cobalt);
}

.orders-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--text-muted);
}
.orders-toolbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.orders-summary-wrap {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.empty-state {
  min-height: 112px;
  border-radius: var(--radius-sm);
  border: 1px dashed var(--border-strong);
  background: var(--surface-muted);
  padding: 22px 20px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 6px;
}
.empty-state h3 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.empty-state p {
  margin: 0;
  max-width: 420px;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-muted);
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-height: 680px;
  overflow-y: auto;
  padding-right: 2px;
}
.order-card {
  padding: 16px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border);
  background: var(--surface);
  display: flex;
  flex-direction: column;
  gap: 12px;
  transition: border-color 0.18s ease;
}
.order-card.tone-pending {
  border-color: var(--gilt-border);
}
.order-card.tone-running {
  border-color: var(--indigo-border);
}
.order-card.tone-success {
  border-color: var(--emerald-border);
}
.order-card.tone-failed {
  border-color: var(--rose-border);
}
.order-card.tone-uncertain {
  border-color: var(--amber-border);
}

.order-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 10px;
}
.order-id-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  min-width: 0;
}
.order-no-pill {
  display: inline-flex;
  align-items: center;
  padding: 4px 10px;
  border-radius: 7px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 12.5px;
  font-weight: 700;
  letter-spacing: 0.01em;
  word-break: break-all;
}
.order-task-tag {
  font-size: 12px;
  color: var(--text-muted);
  word-break: break-all;
}
.order-status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 11px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}
.order-status-pill.chip-amber {
  background: var(--amber-soft);
  border-color: var(--amber-border);
  color: var(--amber-text);
}
.order-status-pill.chip-sky,
.order-status-pill.chip-indigo {
  background: var(--indigo-soft);
  border-color: var(--indigo-border);
  color: var(--indigo-text);
}
.order-status-pill.chip-emerald {
  background: var(--emerald-soft);
  border-color: var(--emerald-border);
  color: var(--emerald-text);
}
.order-status-pill.chip-rose {
  background: var(--rose-soft);
  border-color: var(--rose-border);
  color: var(--rose-text);
}
.order-status-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: currentColor;
  flex-shrink: 0;
}
.order-status-dot.is-active {
  animation: stepPulse 1.8s ease-in-out infinite;
}

/* 4-step segmented progress bar */
.order-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.order-step {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
}
.order-step-bar {
  height: 6px;
  border-radius: 999px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  transition: background-color 0.2s ease, border-color 0.2s ease;
}
.order-step-bar.is-done {
  background: var(--cobalt);
  border-color: var(--cobalt);
}
.order-step-bar.is-success {
  background: var(--matrix-ok);
  border-color: var(--matrix-ok);
}
.order-step-bar.is-active {
  background: var(--cobalt);
  border-color: var(--cobalt);
  animation: stepPulse 1.8s ease-in-out infinite;
}
.order-step-bar.is-waiting {
  background: var(--gilt);
  border-color: var(--gilt);
  animation: stepPulse 2.2s ease-in-out infinite;
}
.order-step-bar.is-warn {
  background: var(--matrix-proc);
  border-color: var(--matrix-proc);
}
.order-step-bar.is-error {
  background: var(--matrix-fail);
  border-color: var(--matrix-fail);
}
.order-step-bar.is-skipped {
  background: var(--surface-subtle);
  border-color: var(--border);
  opacity: 0.65;
}
@keyframes stepPulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.45; }
}
.order-step-title {
  font-size: 12px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.order-step.is-done .order-step-title {
  color: var(--text);
}
.order-step.is-success .order-step-title {
  color: var(--emerald-text);
}
.order-step.is-active .order-step-title {
  color: var(--cobalt);
}
.order-step.is-waiting .order-step-title {
  color: var(--gilt-ink);
}
.order-step.is-warn .order-step-title {
  color: var(--amber-text);
}
.order-step.is-error .order-step-title {
  color: var(--rose-text);
}
.order-step-sub {
  font-size: 11px;
  line-height: 1.3;
  color: var(--text-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.order-step.is-active .order-step-sub {
  color: var(--cobalt);
  font-weight: 600;
}
.order-step.is-waiting .order-step-sub {
  color: var(--gilt-ink);
  font-weight: 600;
}
.order-step.is-success .order-step-sub {
  color: var(--emerald-text);
  font-weight: 600;
}
.order-step.is-error .order-step-sub {
  color: var(--rose-text);
  font-weight: 600;
}
.order-step.is-warn .order-step-sub {
  color: var(--amber-text);
  font-weight: 600;
}

/* Account & result detail panel */
.order-detail-box {
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-muted);
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.order-detail-box.tone-pending {
  background: var(--gilt-soft);
  border-color: var(--gilt-border);
}
.order-detail-box.tone-running {
  background: var(--indigo-soft);
  border-color: var(--indigo-border);
}
.order-detail-box.tone-success {
  background: var(--emerald-soft);
  border-color: var(--emerald-border);
}
.order-detail-box.tone-failed {
  background: var(--rose-soft);
  border-color: var(--rose-border);
}
.order-detail-box.tone-uncertain {
  background: var(--amber-soft);
  border-color: var(--amber-border);
}
.order-detail-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}
.order-email {
  font-weight: 700;
  font-size: 13.5px;
  color: var(--text);
  word-break: break-all;
}
.order-detail-box.tone-failed .order-email {
  color: var(--rose-text);
}
.order-detail-box.tone-success .order-email {
  color: var(--emerald-text);
}
.order-detail-box.tone-running .order-email {
  color: var(--indigo-text);
}
.order-detail-box.tone-pending .order-email {
  color: var(--gilt-ink);
}
.order-detail-tags {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.order-detail-main {
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--text-secondary);
}
.order-detail-box.tone-failed .order-detail-main {
  color: var(--rose-text);
}
.order-detail-box.tone-success .order-detail-main {
  color: var(--emerald-text);
}
.order-detail-box.tone-pending .order-detail-main {
  color: var(--gilt-ink);
}
.order-detail-box.tone-running .order-detail-main {
  color: var(--indigo-text);
}
.order-error-code {
  display: inline-flex;
  align-items: center;
  padding: 1px 7px;
  border-radius: 5px;
  background: var(--surface);
  border: 1px solid var(--rose-border);
  color: var(--rose-text);
  font-size: 11.5px;
  font-weight: 600;
  margin-left: 6px;
  vertical-align: baseline;
  word-break: break-all;
}
.order-detail-hint {
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-secondary);
}
.order-detail-link {
  color: var(--cobalt);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 2px;
}

/* Detailed process timeline */
.order-timeline {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.order-timeline-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  font-size: 11.5px;
  font-weight: 700;
  color: var(--text-muted);
  padding-bottom: 6px;
  border-bottom: 1px solid var(--border);
}
.order-timeline-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.order-timeline-item {
  display: grid;
  grid-template-columns: 18px minmax(0, 1fr) auto;
  align-items: start;
  gap: 8px;
  font-size: 12px;
  line-height: 1.45;
}
.timeline-dot {
  width: 18px;
  height: 18px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10.5px;
  font-weight: 700;
  margin-top: 1px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-muted);
  flex-shrink: 0;
}
.timeline-dot.is-done {
  background: var(--indigo-soft);
  border-color: var(--indigo-border);
  color: var(--cobalt);
}
.timeline-dot.is-success {
  background: var(--emerald-soft);
  border-color: var(--emerald-border);
  color: var(--emerald-text);
}
.timeline-dot.is-active {
  background: var(--cobalt);
  border-color: var(--cobalt);
  color: #FFFFFF;
  animation: stepPulse 1.8s ease-in-out infinite;
}
.timeline-dot.is-waiting {
  background: var(--gilt-soft);
  border-color: var(--gilt-border);
  color: var(--gilt-ink);
}
.timeline-dot.is-error {
  background: var(--rose-soft);
  border-color: var(--rose-border);
  color: var(--rose-text);
}
.timeline-dot.is-warn {
  background: var(--amber-soft);
  border-color: var(--amber-border);
  color: var(--amber-text);
}
.timeline-content {
  min-width: 0;
  color: var(--text-secondary);
}
.timeline-content strong {
  color: var(--text);
  margin-right: 6px;
}
.order-timeline-item.is-error .timeline-content strong,
.order-timeline-item.is-error .timeline-content {
  color: var(--rose-text);
}
.order-timeline-item.is-success .timeline-content strong {
  color: var(--emerald-text);
}
.order-timeline-item.is-skipped .timeline-content,
.order-timeline-item.is-idle .timeline-content {
  color: var(--text-muted);
}
.timeline-time {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  padding-top: 1px;
}

.order-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 12px;
  font-size: 11.5px;
  color: var(--text-muted);
}
.order-queue-box {
  padding: 9px 11px;
  border-radius: var(--radius-sm);
  background: var(--gilt-soft);
  border: 1px solid var(--gilt-border);
  color: var(--gilt-ink);
  font-size: 12px;
  font-weight: 600;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.order-msg {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--text-secondary);
}
.order-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 2px;
}
.order-actions-left,
.order-actions-right {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.cancel-btn {
  border-radius: var(--radius-sm);
  border: 1px solid var(--rose-border);
  background: var(--rose-soft);
  color: var(--rose-text);
  font-size: 12px;
  font-weight: 600;
  padding: 6px 11px;
  cursor: pointer;
}
.cancel-btn:hover:not(:disabled) { opacity: 0.9; }
.cancel-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.copy-mini-btn {
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 10px;
  cursor: pointer;
}
.copy-mini-btn:hover { border-color: var(--cobalt); color: var(--cobalt); }
.retry-mini-btn {
  border-radius: 6px;
  border: 1px solid var(--indigo-border);
  background: var(--indigo-soft);
  color: var(--indigo-text);
  font-size: 11.5px;
  font-weight: 600;
  padding: 5px 10px;
  cursor: pointer;
}
.retry-mini-btn:hover { border-color: var(--cobalt); }

.guarantee-box {
  margin-top: 14px;
  padding: 11px 14px;
  border-radius: var(--radius-sm);
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
  font-size: 12.5px;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Support contact entry */
.support-bar {
  padding: 13px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  font-size: 12px;
  color: var(--text-secondary);
}
.support-bar-links {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}
.support-inline {
  margin-top: 10px;
  padding: 10px 13px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-secondary);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}
.support-inline-link {
  color: var(--cobalt);
  font-weight: 700;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.support-inline-link:hover {
  color: var(--cobalt-dark);
}
.support-inline-sep {
  color: var(--text-muted);
}
.support-inline-copy {
  border-radius: 6px;
  border: 1px solid var(--border-strong);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 600;
  padding: 3px 9px;
  cursor: pointer;
  transition: border-color 0.16s ease, color 0.16s ease;
}
.support-inline-copy:hover {
  border-color: var(--cobalt);
  color: var(--cobalt);
}
.support-card-wrap {
  margin-top: 20px;
}
.support-card-inner {
  padding: 18px 22px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 14px 20px;
}
.support-card-copy {
  min-width: 0;
  flex: 1 1 320px;
}
.support-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
}
.support-card-title {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 17px;
  font-weight: 600;
  color: var(--text);
}
.support-card-desc {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--text-secondary);
}
.support-card-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
  flex-shrink: 0;
}
.support-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}
.support-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 40px;
  padding: 0 15px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  font-weight: 700;
  border: 1px solid var(--border-strong);
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.14s var(--ease-out);
}
.support-btn:active {
  transform: translateY(1px);
}
.support-btn-tg {
  background: var(--cobalt-btn);
  border-color: var(--cobalt-btn);
  color: #FFFFFF;
}
.support-btn-tg:hover {
  background: var(--cobalt-btn-hover);
  border-color: var(--cobalt-btn-hover);
  color: #FFFFFF;
}
.support-btn-qq {
  background: var(--surface-muted);
  border-color: var(--border-strong);
  color: var(--text);
}
.support-btn-qq:hover {
  border-color: var(--cobalt);
  color: var(--cobalt);
}
.support-copy-status {
  font-size: 12px;
  font-weight: 600;
  color: var(--emerald-text);
}
.footer-support-link {
  color: var(--cobalt);
  font-weight: 600;
  text-decoration: underline;
  text-underline-offset: 2px;
}
.footer-support-link:hover {
  color: var(--cobalt-dark);
}

/* Guide page */
.guide-container {
  width: 100%;
  max-width: 780px;
  margin: 0 auto;
  padding: 28px 20px 52px;
  display: flex;
  flex-direction: column;
  gap: 20px;
  flex: 1;
}
.guide-steps-nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}
.guide-step-link {
  padding: 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  transition: border-color 0.18s ease, background-color 0.18s ease, transform 0.14s var(--ease-out);
}
.guide-step-link:hover {
  border-color: var(--cobalt);
  background: var(--surface);
  transform: translateY(-1px);
}
.guide-section {
  padding: 24px;
  scroll-margin-top: 78px;
}
.guide-section h1,
.guide-hero-title {
  margin: 0 0 10px;
  font-family: var(--font-serif);
  font-size: clamp(24px, 3.4vw, 31px);
  line-height: 1.28;
  letter-spacing: -0.015em;
  font-weight: 600;
  color: var(--text);
  text-wrap: balance;
}
.guide-section h2 {
  margin: 0;
  font-family: var(--font-serif);
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
}
.guide-section h3 {
  margin: 18px 0 10px;
  font-size: 15.5px;
  font-weight: 700;
  color: var(--text);
}
.guide-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}
.guide-ol {
  margin: 0;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text-secondary);
}
.guide-ol a {
  color: var(--cobalt);
  font-weight: 600;
}
.guide-ol a:hover { text-decoration: underline; text-underline-offset: 3px; }
.guide-img {
  display: block;
  width: 100%;
  max-width: 720px;
  height: auto;
  margin-top: 10px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--surface-muted);
}
.guide-note {
  margin-top: 14px;
  padding: 13px 15px;
  border-radius: var(--radius-sm);
  font-size: 13px;
  line-height: 1.65;
}
.guide-table-wrap {
  margin-top: 14px;
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
}
.guide-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13px;
}
.guide-table th, .guide-table td {
  padding: 11px 14px;
  text-align: left;
  border-bottom: 1px solid var(--border);
}
.guide-table tr:last-child td { border-bottom: 0; }
.guide-table th {
  background: var(--surface-muted);
  color: var(--text-muted);
  font-weight: 600;
}
.code-pill {
  padding: 2px 6px;
  border-radius: 5px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--cobalt);
  font-size: 12px;
  word-break: break-all;
}
.guide-dual {
  margin-top: 14px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

/* Footer */
.footer {
  border-top: 1px solid var(--border);
  background: var(--paper);
  padding: 24px 20px 32px;
  font-size: 12.5px;
  color: var(--text-muted);
}
.footer-inner {
  max-width: 780px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.footer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}
.footer-disclaimer {
  font-size: 12px;
  line-height: 1.65;
  color: var(--text-muted);
  opacity: 0.9;
}

@media (max-width: 960px) {
  .checklist-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .guide-steps-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}

@media (max-width: 640px) {
  .topbar-inner {
    flex-wrap: wrap;
    padding: 10px 14px;
    min-height: 0;
    gap: 8px 10px;
  }
  .brand {
    flex: 1 1 100%;
    gap: 8px;
  }
  .brand-icon { width: 28px; height: 28px; }
  .brand-title { font-size: 15px; }
  .brand-badge { display: none; }
  .topbar-actions {
    width: 100%;
    gap: 8px;
  }
  .nav-btn {
    flex: 1 1 0;
    height: 38px;
    padding: 0 12px;
    font-size: 13px;
  }
  .icon-btn {
    flex: 0 0 38px;
    width: 38px;
    padding: 0;
  }
  .container { padding: 18px 14px 36px; }
  .hero { margin-bottom: 16px; }
  .hero h1 {
    font-size: 22px;
    line-height: 1.32;
    margin-bottom: 6px;
  }
  .hero-sub {
    font-size: 14px;
    line-height: 1.6;
  }
  .guide-container { padding: 18px 14px 36px; gap: 16px; }
  .guide-section { padding: 18px 16px; }
  .guide-section h1,
  .guide-hero-title { font-size: 24px; line-height: 1.3; }
  .guide-section h2 { font-size: 18px; line-height: 1.38; }
  .guide-ol { padding-left: 16px; gap: 12px; font-size: 13.5px; }
  .guide-table-wrap {
    overflow-x: visible;
    border: 0;
    border-radius: 0;
    background: transparent;
  }
  .guide-table {
    position: relative;
    overflow: hidden;
    display: block;
    border-collapse: separate;
  }
  .guide-table thead {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
  }
  .guide-table tbody {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .guide-table tbody tr {
    display: block;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface-muted);
    overflow: hidden;
  }
  .guide-table tbody td {
    display: block;
    width: 100%;
    padding: 10px 13px;
    border-bottom: 1px solid var(--border);
    overflow-wrap: anywhere;
    word-break: break-word;
    line-height: 1.65;
  }
  .guide-table tbody td:first-child {
    background: var(--surface-subtle);
    font-weight: 700;
    color: var(--text);
  }
  .guide-table tbody td:last-child {
    border-bottom: 0;
    color: var(--text-secondary);
  }
  .card-pad { padding: 16px; }
  .telemetry-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .telemetry-kpi-value { font-size: 16px; }
  .card-summary-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .batch-actions-row { flex-direction: column; }
  .batch-precheck-btn { width: 100%; }
  .notify-bar-actions { width: 100%; }
  .notify-btn { flex: 1 1 0; }
  .channel-banner { padding: 12px; }
  .channel-banner-title { font-size: 14px; }
  .channel-banner-body { font-size: 14px; line-height: 1.6; }
  .announce-summary { flex-wrap: wrap; }
  .announce-summary-title { flex-basis: 100%; order: 3; white-space: normal; }
  .announce-toggle-label { margin-left: auto; }
  .support-bar { padding: 12px 16px; }
  .checklist-header { padding: 14px 15px; gap: 10px; }
  .checklist-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    width: 100%;
    gap: 8px;
  }
  .checklist-actions .pill-link {
    width: 100%;
    padding: 6px 8px;
    font-size: 12px;
  }
  .checklist-body { padding: 0 15px 16px; }
  .panel-footer-bar {
    padding: 10px 14px;
    font-size: 12px;
    text-wrap: balance;
  }
  .matrix { grid-template-columns: repeat(22, minmax(0, 1fr)); gap: 3px; }
  .checklist-grid { grid-template-columns: 1fr; }
  .backup-grid, .backup-grid-3 { grid-template-columns: 1fr; }
  .guide-dual { grid-template-columns: 1fr; }
  .search-bar { max-width: 100%; }
  .order-card { padding: 14px; }
  .order-stepper { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 8px; }
  .order-timeline-item { grid-template-columns: 18px minmax(0, 1fr); }
  .timeline-time { grid-column: 2; padding-top: 0; }
  .support-card-inner { padding: 16px; }
  .support-card-right { width: 100%; align-items: stretch; }
  .support-actions { flex-direction: column; width: 100%; }
  .support-btn { width: 100%; white-space: normal; text-align: center; }
  .footer { padding: 20px 14px 28px; }
}

@media (max-width: 400px) {
  .topbar-inner { padding: 10px 12px; gap: 8px; }
  .brand-title { font-size: 14.5px; }
  .topbar-actions { gap: 6px; }
  .nav-btn { padding: 0 10px; font-size: 12.5px; }
}
`;

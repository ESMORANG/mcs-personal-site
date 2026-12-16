export const SHARED_STYLES = `
:root {
  --bg: #f5f8ff;
  --grid-line: rgba(99, 102, 241, 0.065);
  --surface: #ffffff;
  --surface-muted: #f8fafc;
  --surface-subtle: #f1f5f9;
  --header-bg: rgba(255, 255, 255, 0.86);
  --border: rgba(203, 213, 225, 0.85);
  --border-strong: #cbd5e1;
  --text: #0f172a;
  --text-secondary: #475569;
  --text-muted: #64748b;
  --shadow-card: 0 12px 32px rgba(37, 99, 235, 0.055);
  --shadow-soft: 0 6px 20px rgba(37, 99, 235, 0.045);
  --indigo-soft: #eef2ff;
  --indigo-border: #c7d2fe;
  --indigo-text: #4338ca;
  --emerald-soft: #ecfdf5;
  --emerald-border: #a7f3d0;
  --emerald-text: #047857;
  --amber-soft: #fffbeb;
  --amber-bg-end: #fef3c7;
  --amber-border: #fcd34d;
  --amber-text: #78350f;
  --rose-soft: #fff1f2;
  --rose-border: #fecdd3;
  --rose-text: #be123c;
  --sky-soft: #f0f9ff;
  --sky-border: #bae6fd;
  --sky-text: #0369a1;
  --input-bg: #ffffff;
}

[data-theme="dark"] {
  --bg: #0b1120;
  --grid-line: rgba(148, 163, 184, 0.075);
  --surface: #111827;
  --surface-muted: #162033;
  --surface-subtle: #1e293b;
  --header-bg: rgba(15, 23, 42, 0.86);
  --border: rgba(51, 65, 85, 0.9);
  --border-strong: #475569;
  --text: #f1f5f9;
  --text-secondary: #cbd5e1;
  --text-muted: #94a3b8;
  --shadow-card: 0 14px 36px rgba(2, 6, 23, 0.45);
  --shadow-soft: 0 8px 24px rgba(2, 6, 23, 0.35);
  --indigo-soft: rgba(79, 70, 229, 0.16);
  --indigo-border: rgba(129, 140, 248, 0.35);
  --indigo-text: #a5b4fc;
  --emerald-soft: rgba(16, 185, 129, 0.14);
  --emerald-border: rgba(52, 211, 153, 0.32);
  --emerald-text: #6ee7b7;
  --amber-soft: rgba(245, 158, 11, 0.14);
  --amber-bg-end: rgba(217, 119, 6, 0.18);
  --amber-border: rgba(251, 191, 36, 0.38);
  --amber-text: #fde68a;
  --rose-soft: rgba(244, 63, 94, 0.15);
  --rose-border: rgba(251, 113, 133, 0.35);
  --rose-text: #fda4af;
  --sky-soft: rgba(14, 165, 233, 0.15);
  --sky-border: rgba(56, 189, 248, 0.35);
  --sky-text: #7dd3fc;
  --input-bg: #0f172a;
}

*, *::before, *::after { box-sizing: border-box; }
html { scroll-behavior: smooth; }
body {
  margin: 0;
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", Roboto, sans-serif;
  background-color: var(--bg);
  background-image:
    linear-gradient(to right, var(--grid-line) 1px, transparent 1px),
    linear-gradient(to bottom, var(--grid-line) 1px, transparent 1px);
  background-size: 28px 28px;
  color: var(--text);
  -webkit-font-smoothing: antialiased;
  transition: background-color 0.25s ease, color 0.25s ease;
}

a { color: inherit; text-decoration: none; }
button, input, textarea { font: inherit; }
.mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
.tabular { font-variant-numeric: tabular-nums; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0,0,0,0); border: 0; }

/* Header */
.topbar {
  position: sticky;
  top: 0;
  z-index: 30;
  backdrop-filter: blur(18px);
  -webkit-backdrop-filter: blur(18px);
  background: var(--header-bg);
  border-bottom: 1px solid var(--border);
}
.topbar-accent {
  height: 3px;
  background: linear-gradient(90deg, #3b82f6, #6366f1, #a855f7, #ec4899);
}
.topbar-inner {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 18px;
  height: 58px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.brand {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}
.brand-icon {
  width: 36px;
  height: 36px;
  border-radius: 12px;
  background: linear-gradient(135deg, rgba(59,130,246,0.14), rgba(139,92,246,0.14), rgba(236,72,153,0.14));
  border: 1px solid var(--indigo-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.brand-title {
  font-weight: 800;
  font-size: 15px;
  letter-spacing: -0.01em;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.brand-badge {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
  background: var(--indigo-soft);
  color: var(--indigo-text);
  border: 1px solid var(--indigo-border);
  white-space: nowrap;
}
.brand-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #6366f1;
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
  gap: 6px;
  height: 34px;
  padding: 0 12px;
  border-radius: 11px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  cursor: pointer;
  transition: transform 0.15s ease, border-color 0.15s ease, background-color 0.15s ease;
  white-space: nowrap;
}
.nav-btn:hover {
  border-color: var(--indigo-border);
  color: var(--indigo-text);
}
.nav-btn-primary {
  background: var(--indigo-soft);
  border-color: var(--indigo-border);
  color: var(--indigo-text);
}
.nav-btn-cta {
  background: linear-gradient(90deg, #2563eb, #4f46e5, #7c3aed);
  border-color: transparent;
  color: #ffffff;
}
.nav-btn-cta:hover { color: #ffffff; opacity: 0.94; }
.icon-btn {
  width: 34px;
  padding: 0;
  justify-content: center;
}

/* Main container */
.container {
  width: 100%;
  max-width: 1180px;
  margin: 0 auto;
  padding: 26px 18px 44px;
  flex: 1;
}

/* Hero */
.hero {
  max-width: 860px;
  margin: 0 auto 24px;
  text-align: center;
}
.hero-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 6px 14px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  background: linear-gradient(90deg, rgba(59,130,246,0.11), rgba(139,92,246,0.11), rgba(236,72,153,0.11));
  border: 1px solid var(--indigo-border);
  color: var(--indigo-text);
  margin-bottom: 14px;
}
.hero h1 {
  margin: 0 0 10px;
  font-size: clamp(28px, 4.4vw, 44px);
  font-weight: 900;
  letter-spacing: -0.025em;
  line-height: 1.18;
}
.gemini-gradient {
  background: linear-gradient(90deg, #2563eb 0%, #7c3aed 52%, #ec4899 100%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.hero-sub {
  margin: 0 auto 16px;
  font-size: 15px;
  line-height: 1.6;
  color: var(--text-secondary);
}
.trust-pills {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px;
}
.trust-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 6px 13px;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--border);
  font-size: 12px;
  font-weight: 600;
  color: var(--text-secondary);
  box-shadow: var(--shadow-soft);
}

/* Cards */
.card {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 22px;
  box-shadow: var(--shadow-card);
  overflow: hidden;
}
.card-bar {
  height: 4px;
  background: linear-gradient(90deg, #3b82f6, #6366f1, #a855f7);
}
.card-bar-pink {
  background: linear-gradient(90deg, #3b82f6, #a855f7, #ec4899);
}
.card-bar-emerald {
  background: linear-gradient(90deg, #8b5cf6, #ec4899, #10b981);
}
.card-pad { padding: 20px 22px; }

/* Telemetry */
.telemetry { margin-bottom: 18px; }
.telemetry-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 12px;
}
.telemetry-rate {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  font-weight: 700;
  color: var(--text-secondary);
}
.pulse-dot {
  width: 9px;
  height: 9px;
  border-radius: 999px;
  background: #10b981;
  box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.55);
  animation: pulseRing 2s infinite;
}
@keyframes pulseRing {
  0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.55); }
  70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0); }
  100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0); }
}
.rate-value {
  font-size: 18px;
  font-weight: 900;
  color: var(--emerald-text);
}
.telemetry-right {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.queue-pill {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 5px 12px;
  border-radius: 12px;
  font-size: 12px;
  font-weight: 700;
  background: var(--amber-soft);
  border: 1px solid var(--amber-border);
  color: var(--amber-text);
}
.queue-sep { opacity: 0.45; }
.processing-text { color: var(--sky-text); }
.ticker-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  padding: 5px 11px;
  border-radius: 12px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  font-size: 11px;
  color: var(--text-secondary);
}
.live-tag {
  padding: 1px 6px;
  border-radius: 5px;
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
  font-weight: 800;
  font-size: 10px;
}
.matrix-wrap {
  padding: 10px;
  border-radius: 14px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
}
.matrix {
  display: grid;
  grid-template-columns: repeat(44, minmax(0, 1fr));
  gap: 4px;
}
.matrix-cell {
  height: 14px;
  border-radius: 4px;
  background: #10b981;
  transition: transform 0.15s ease;
}
.matrix-cell:hover { transform: scaleY(1.2); }
.matrix-cell.failed { background: #fb7185; }
.matrix-cell.processing { background: #fbbf24; }
.matrix-cell.pending { background: #94a3b8; opacity: 0.4; }

/* Announcement */
.announce {
  margin-bottom: 18px;
  border-radius: 22px;
  border: 1px solid var(--amber-border);
  background: linear-gradient(120deg, var(--amber-soft), var(--amber-bg-end));
  color: var(--amber-text);
  padding: 18px 22px;
  box-shadow: var(--shadow-soft);
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
}
.announce-main {
  display: flex;
  align-items: flex-start;
  gap: 14px;
  min-width: 0;
  flex: 1;
}
.announce-icon {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.18);
  border: 1px solid var(--amber-border);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 2px;
}
.announce-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}
.announce-title {
  margin: 0;
  font-size: 15px;
  font-weight: 800;
  line-height: 1.45;
}
.announce-badge {
  display: inline-flex;
  align-items: center;
  padding: 2px 9px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 800;
  background: rgba(245, 158, 11, 0.22);
  border: 1px solid var(--amber-border);
}
.announce-body {
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  white-space: pre-line;
  opacity: 0.94;
}
.announce-guard {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 13px;
  border-radius: 999px;
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
  font-size: 12px;
  font-weight: 700;
  white-space: nowrap;
  align-self: center;
}

/* Checklist card */
.checklist-card { margin-bottom: 22px; }
.checklist-header {
  padding: 15px 20px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.checklist-title-wrap {
  display: flex;
  align-items: center;
  gap: 9px;
  font-size: 15px;
  font-weight: 800;
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  font-size: 11px;
  font-weight: 700;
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
  gap: 5px;
  padding: 6px 12px;
  border-radius: 11px;
  font-size: 12px;
  font-weight: 700;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  cursor: pointer;
  transition: opacity 0.15s ease, transform 0.15s ease;
}
.pill-link:hover { opacity: 0.88; }
.checklist-body {
  padding: 0 20px 20px;
  border-top: 1px solid var(--border);
}
.checklist-body[hidden] { display: none; }
.checklist-tip {
  margin: 14px 0;
  padding: 11px 14px;
  border-radius: 14px;
  background: var(--amber-soft);
  border: 1px solid var(--amber-border);
  color: var(--amber-text);
  font-size: 12.5px;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.checklist-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}
.check-item {
  padding: 14px;
  border-radius: 16px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  gap: 10px;
}
.check-num {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: linear-gradient(135deg, #2563eb, #7c3aed);
  color: #ffffff;
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  margin-top: 1px;
}
.check-item h4 {
  margin: 0 0 4px;
  font-size: 13.5px;
  font-weight: 800;
}
.check-item p {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--text-secondary);
}
.inline-links {
  margin-top: 7px;
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.inline-links a {
  font-size: 11.5px;
  font-weight: 700;
  color: var(--indigo-text);
}
.inline-links a:hover { text-decoration: underline; }

/* Workspace 2-column grid */
.workspace {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 20px;
  align-items: start;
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
  font-size: 17px;
  font-weight: 900;
}

/* Segmented control */
.segment-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 14px;
}
.segment {
  display: inline-flex;
  padding: 4px;
  border-radius: 13px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  gap: 4px;
}
.segment button {
  border: 0;
  background: transparent;
  color: var(--text-muted);
  padding: 6px 14px;
  border-radius: 9px;
  font-size: 12.5px;
  font-weight: 700;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
}
.segment button.active {
  background: var(--surface);
  color: var(--indigo-text);
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08);
}
.helper-muted {
  font-size: 12px;
  color: var(--text-muted);
}

/* Form step boxes */
.step-box {
  padding: 15px;
  border-radius: 16px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  margin-bottom: 14px;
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
  font-size: 13.5px;
  font-weight: 800;
}
.step-num {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: var(--indigo-soft);
  border: 1px solid var(--indigo-border);
  color: var(--indigo-text);
  font-size: 12px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.step-actions {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
}
.text-btn {
  border: 0;
  background: transparent;
  color: var(--indigo-text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 2px 4px;
}
.text-btn:hover { text-decoration: underline; }

.field-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.input-row {
  position: relative;
  display: flex;
  gap: 8px;
}
.input, .textarea {
  width: 100%;
  border-radius: 12px;
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  padding: 10px 13px;
  font-size: 13.5px;
  outline: none;
  transition: border-color 0.15s ease, box-shadow 0.15s ease;
}
.input:focus, .textarea:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.15);
}
.textarea {
  resize: vertical;
  line-height: 1.55;
  min-height: 104px;
}
.input-with-btn { padding-right: 46px; }
.input-inline-btn {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 4px 6px;
}
.input-inline-btn:hover { color: var(--indigo-text); }

.check-card-btn {
  flex-shrink: 0;
  border-radius: 12px;
  border: 1px solid var(--indigo-border);
  background: var(--indigo-soft);
  color: var(--indigo-text);
  font-size: 12px;
  font-weight: 700;
  padding: 0 12px;
  cursor: pointer;
  white-space: nowrap;
}
.check-card-btn:hover { opacity: 0.9; }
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
  font-weight: 700;
  padding: 6px 10px;
  border-radius: 10px;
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
.switch-label-meta strong { color: var(--indigo-text); }
.switch-btn {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  border: 0;
  background: transparent;
  color: var(--text);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  padding: 0;
}
.switch-track {
  width: 36px;
  height: 20px;
  border-radius: 999px;
  background: var(--border-strong);
  position: relative;
  transition: background-color 0.2s ease;
}
.switch-thumb {
  width: 16px;
  height: 16px;
  border-radius: 999px;
  background: #ffffff;
  position: absolute;
  top: 2px;
  left: 2px;
  transition: transform 0.2s ease;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.22);
}
.switch-btn[aria-pressed="true"] .switch-track { background: #4f46e5; }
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
  font-weight: 700;
  color: var(--text-secondary);
  list-style: none;
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.optional-details summary::-webkit-details-marker { display: none; }
.optional-details[open] .input { margin-top: 8px; }

/* Primary submit CTA */
.submit-btn {
  width: 100%;
  border: 0;
  border-radius: 15px;
  padding: 13px 18px;
  font-size: 14.5px;
  font-weight: 800;
  color: #ffffff;
  background: linear-gradient(90deg, #2563eb, #4f46e5, #7c3aed);
  box-shadow: 0 10px 24px rgba(79, 70, 229, 0.26);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  transition: transform 0.15s ease, opacity 0.15s ease;
}
.submit-btn:hover:not(:disabled) { transform: translateY(-1px); opacity: 0.96; }
.submit-btn:disabled { opacity: 0.58; cursor: not-allowed; }

.micro-features {
  margin-top: 12px;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 14px;
  font-size: 11.5px;
  font-weight: 600;
  color: var(--text-muted);
}
.panel-footer-bar {
  margin-top: 16px;
  padding: 12px 18px;
  border-top: 1px solid var(--border);
  background: var(--surface-muted);
  font-size: 12px;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  text-align: center;
}

.alert-box {
  margin-top: 12px;
  padding: 11px 14px;
  border-radius: 13px;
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

/* Batch progress log */
.batch-log {
  margin-top: 12px;
  padding: 12px;
  border-radius: 14px;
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
  border-radius: 9px;
  background: var(--surface);
  border: 1px solid var(--border);
}

/* Right panel: Search & Orders */
.search-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}
.search-input {
  flex: 1;
  min-width: 0;
  height: 36px;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--input-bg);
  color: var(--text);
  padding: 0 12px;
  font-size: 12.5px;
  outline: none;
}
.search-input:focus {
  border-color: #6366f1;
  box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.14);
}
.refresh-btn {
  height: 36px;
  padding: 0 13px;
  border-radius: 11px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  color: var(--text-secondary);
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  white-space: nowrap;
}
.refresh-btn:hover { border-color: var(--indigo-border); color: var(--indigo-text); }

.orders-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 12px;
  color: var(--text-muted);
}

.empty-state {
  min-height: 320px;
  border-radius: 18px;
  border: 1.5px dashed var(--border-strong);
  background: var(--surface-muted);
  padding: 32px 24px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: 10px;
}
.empty-icon {
  width: 46px;
  height: 46px;
  border-radius: 14px;
  background: var(--indigo-soft);
  color: var(--indigo-text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.empty-state h3 { margin: 0; font-size: 15px; font-weight: 800; }
.empty-state p {
  margin: 0;
  max-width: 340px;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--text-muted);
}

.orders-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 540px;
  overflow-y: auto;
  padding-right: 2px;
}
.order-card {
  padding: 14px 15px;
  border-radius: 16px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
  display: flex;
  flex-direction: column;
  gap: 9px;
}
.order-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.order-email {
  font-weight: 800;
  font-size: 13.5px;
  word-break: break-all;
}
.order-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 14px;
  font-size: 11.5px;
  color: var(--text-muted);
}
.order-queue-box {
  padding: 9px 11px;
  border-radius: 11px;
  background: var(--amber-soft);
  border: 1px solid var(--amber-border);
  color: var(--amber-text);
  font-size: 12px;
  font-weight: 700;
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
  padding-top: 4px;
}
.cancel-btn {
  border-radius: 10px;
  border: 1px solid var(--rose-border);
  background: var(--rose-soft);
  color: var(--rose-text);
  font-size: 12px;
  font-weight: 700;
  padding: 6px 11px;
  cursor: pointer;
}
.cancel-btn:hover:not(:disabled) { opacity: 0.9; }
.cancel-btn:disabled { opacity: 0.55; cursor: not-allowed; }
.copy-mini-btn {
  border-radius: 9px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text-secondary);
  font-size: 11.5px;
  font-weight: 700;
  padding: 5px 10px;
  cursor: pointer;
}
.copy-mini-btn:hover { border-color: var(--indigo-border); color: var(--indigo-text); }

.guarantee-box {
  margin-top: 14px;
  padding: 11px 14px;
  border-radius: 14px;
  background: var(--emerald-soft);
  border: 1px solid var(--emerald-border);
  color: var(--emerald-text);
  font-size: 12.5px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 8px;
}

/* Guide page */
.guide-container {
  max-width: 960px;
  margin: 0 auto;
  padding: 26px 18px 48px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.guide-steps-nav {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-top: 16px;
}
.guide-step-link {
  padding: 14px;
  border-radius: 16px;
  background: var(--surface-muted);
  border: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  gap: 5px;
  transition: border-color 0.15s ease, transform 0.15s ease;
}
.guide-step-link:hover {
  border-color: var(--indigo-border);
  transform: translateY(-1px);
}
.guide-section {
  padding: 24px;
  scroll-margin-top: 78px;
}
.guide-section h2 {
  margin: 0;
  font-size: 19px;
  font-weight: 900;
}
.guide-section h3 {
  margin: 18px 0 10px;
  font-size: 15.5px;
  font-weight: 800;
}
.guide-head {
  display: flex;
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
  line-height: 1.7;
  color: var(--text-secondary);
}
.guide-ol a {
  color: var(--indigo-text);
  font-weight: 700;
}
.guide-ol a:hover { text-decoration: underline; }
.guide-img {
  display: block;
  width: 100%;
  max-width: 720px;
  height: auto;
  margin-top: 10px;
  border-radius: 14px;
  border: 1px solid var(--border);
  background: var(--surface-muted);
}
.guide-note {
  margin-top: 14px;
  padding: 13px 15px;
  border-radius: 15px;
  font-size: 13px;
  line-height: 1.65;
}
.guide-table-wrap {
  margin-top: 14px;
  overflow-x: auto;
  border-radius: 15px;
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
  font-weight: 800;
}
.code-pill {
  padding: 2px 6px;
  border-radius: 6px;
  background: var(--surface-subtle);
  border: 1px solid var(--border);
  color: var(--indigo-text);
  font-size: 12px;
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
  background: var(--header-bg);
  padding: 20px 18px 26px;
  font-size: 12px;
  color: var(--text-muted);
}
.footer-inner {
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.footer-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.footer-disclaimer {
  font-size: 11.5px;
  line-height: 1.6;
  opacity: 0.85;
}

@media (max-width: 960px) {
  .workspace { grid-template-columns: 1fr; }
  .checklist-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .guide-steps-nav { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .announce { flex-direction: column; }
  .announce-guard { align-self: flex-start; }
}

@media (max-width: 640px) {
  .topbar-inner { padding: 0 12px; }
  .brand-badge { display: none; }
  .container { padding: 18px 12px 34px; }
  .card-pad { padding: 16px; }
  .matrix { grid-template-columns: repeat(22, minmax(0, 1fr)); }
  .checklist-grid { grid-template-columns: 1fr; }
  .backup-grid, .backup-grid-3 { grid-template-columns: 1fr; }
  .guide-dual { grid-template-columns: 1fr; }
}
`;

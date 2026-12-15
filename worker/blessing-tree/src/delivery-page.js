/**
 * Dedicated standalone immersive HTML renderer for https://tree.esmorang.dev/<8-char-code>
 * Zero main-site navigation clutter, dynamic owner title/OG metadata, strict noindex privacy.
 */

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderNotFoundPage(publicBase) {
  const studioUrl = `${publicBase}/workshop/christmas-tree/`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta name="robots" content="noindex, nofollow" />
  <title>未找到这棵圣诞树</title>
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(publicBase)}/favicon.svg" />
  <style>
    body { margin: 0; min-height: 100dvh; display: flex; align-items: center; justify-content: center; padding: 24px; background: linear-gradient(180deg, #131B45 0%, #2B2563 55%, #1D254D 100%); color: #FFFDF7; font-family: "Plus Jakarta Sans", "Noto Sans SC", -apple-system, sans-serif; }
    .card { max-width: 420px; width: 100%; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.2); border-radius: 18px; padding: 32px 26px; text-align: center; backdrop-filter: blur(10px); }
    h1 { margin: 0 0 10px; font-size: 1.45rem; }
    p { margin: 0 0 22px; color: rgba(255,255,255,0.8); font-size: 0.94rem; line-height: 1.65; }
    a { display: inline-block; padding: 10px 20px; border-radius: 999px; background: #F7E09E; color: #221B10; font-weight: 700; text-decoration: none; font-size: 0.92rem; }
  </style>
</head>
<body>
  <main class="card">
    <h1>🎄 没有找到这棵圣诞树</h1>
    <p>请确认专属短码链接是否完整，或直接前往个人工坊种一棵属于自己的圣诞祝福树。</p>
    <a href="${escapeHtml(studioUrl)}">去种一棵我的圣诞树</a>
  </main>
</body>
</html>`;
}

function firstGrapheme(text, fallback = "🎄") {
  const trimmed = String(text || "").trim();
  if (!trimmed) return fallback;
  let first = "";
  if (typeof Intl !== "undefined" && typeof Intl.Segmenter === "function") {
    const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    const step = seg.segment(trimmed)[Symbol.iterator]().next();
    if (!step.done && step.value && step.value.segment) first = step.value.segment;
  }
  if (!first) first = Array.from(trimmed)[0] || fallback;
  return /^[a-z]$/.test(first) ? first.toUpperCase() : first;
}

export function renderStandaloneTreePage({ tree, publicBase, deliveryBase }) {
  const code = escapeHtml(tree.code);
  const ownerName = escapeHtml(tree.ownerName);
  const ownerAvatar = escapeHtml(firstGrapheme(tree.ownerAvatar || tree.ownerName, "🎄"));
  const titleText = escapeHtml(tree.title || "来给我的圣诞树挂个祝福吧");
  const theme = escapeHtml(tree.theme || "twilight-lake");
  const pageTitle = `来给 ${ownerName} 的圣诞树挂个祝福吧`;
  const canonical = `${deliveryBase}/${encodeURIComponent(tree.code)}`;
  const studioUrl = `${publicBase}/workshop/christmas-tree/`;
  const standaloneConfig = JSON.stringify({
    code: tree.code,
    apiBase: deliveryBase,
    deliveryBase,
    publicBase,
  }).replace(/</g, "\\u003c");

  const avatarInner = tree.ownerAvatarDataUrl
    ? `<img class="owner-avatar-img" src="${escapeHtml(tree.ownerAvatarDataUrl)}" alt="${ownerName}" />`
    : ownerAvatar;

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="referrer" content="strict-origin-when-cross-origin" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${pageTitle}</title>
  <meta name="description" content="给 ${ownerName} 的圣诞树挂上一份祝福：留言先保密，到点一起拆开。" />
  <meta property="og:type" content="website" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:title" content="${pageTitle}" />
  <meta property="og:description" content="留言先保密，到点才能拆开。点开链接即可给 ${ownerName} 的圣诞树挂上挂件与祝福。" />
  <link rel="icon" type="image/svg+xml" href="${escapeHtml(publicBase)}/favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Noto+Sans+SC:wght@400;500;600;700&family=Noto+Serif+SC:wght@500;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="${escapeHtml(publicBase)}/styles.css" />
  <link rel="stylesheet" href="${escapeHtml(publicBase)}/workshop/christmas-tree/tree-wall.css" />
</head>
<body class="standalone-tree-body" data-theme="${theme}">
  <main class="standalone-shell">
    <section id="tree-stage-card" class="tree-stage-card standalone-stage-card" data-theme="${theme}" aria-label="${ownerName} 的圣诞祝福树">
      <button type="button" class="standalone-owner-btn" id="btn-open-manage" title="树主管理">🔑 树主管理</button>

      <!-- 雪夜湖畔山峦背景 SVG -->
      <svg class="stage-backdrop-svg" viewBox="0 0 460 760" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <defs>
          <radialGradient id="skyHalo" cx="50%" cy="22%" r="54%">
            <stop offset="0%" stop-color="#FFF5D6" stop-opacity="0.22" />
            <stop offset="55%" stop-color="#C8B6FF" stop-opacity="0.08" />
            <stop offset="100%" stop-color="#131B45" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="lakeReflection" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#E7A78F" stop-opacity="0.52" />
            <stop offset="45%" stop-color="#7B6FA4" stop-opacity="0.46" />
            <stop offset="100%" stop-color="#1C2650" stop-opacity="0.92" />
          </linearGradient>
          <linearGradient id="snowNear" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#F3F7FE" />
            <stop offset="100%" stop-color="#DCE6F7" />
          </linearGradient>
        </defs>
        <rect x="0" y="0" width="460" height="440" fill="url(#skyHalo)" />
        <circle cx="58" cy="72" r="2" fill="#FFF8DB" opacity="0.88" />
        <circle cx="116" cy="46" r="1.4" fill="#FFF8DB" opacity="0.62" />
        <circle cx="182" cy="84" r="1.2" fill="#FFF8DB" opacity="0.52" />
        <circle cx="322" cy="56" r="1.5" fill="#FFF8DB" opacity="0.72" />
        <circle cx="386" cy="94" r="2.2" fill="#FFF8DB" opacity="0.92" />
        <circle cx="414" cy="148" r="1.4" fill="#FFF8DB" opacity="0.65" />
        <circle cx="44" cy="194" r="1.6" fill="#FFF8DB" opacity="0.74" />
        <circle cx="88" cy="146" r="1.1" fill="#E2EEFF" opacity="0.58" />
        <path d="M398 124 L402 138 L416 142 L402 146 L398 160 L394 146 L380 142 L394 138 Z" fill="#FFF9E0" opacity="0.88" />
        <path d="M74 114 L76 121 L83 123 L76 125 L74 132 L72 125 L65 123 L72 121 Z" fill="#FFF6D6" opacity="0.68" />
        <g transform="translate(26 244) scale(0.75)" fill="#241C48" opacity="0.65">
          <path d="M0 10 Q14 18 28 12 L34 6 L24 6 L20 0 L12 4 Z" />
          <line x1="28" y1="10" x2="82" y2="4" stroke="#241C48" stroke-width="1.2" />
          <circle cx="46" cy="7" r="3" /><circle cx="62" cy="5" r="3" /><circle cx="78" cy="3" r="3" />
        </g>
        <path d="M0 412 L78 346 L142 384 L214 334 L290 382 L362 338 L460 398 L460 440 L0 440 Z" fill="#5D4D88" opacity="0.46" />
        <path d="M0 406 L52 332 L108 380 L158 316 L220 378 L286 314 L348 372 L408 326 L460 390 L460 440 L0 440 Z" fill="#3F3268" opacity="0.78" />
        <path d="M52 332 L68 352 L54 348 L42 356 Z M158 316 L176 340 L160 335 L146 342 Z M286 314 L305 339 L288 334 L272 341 Z M408 326 L422 346 L406 342 L394 348 Z" fill="#EDF0FF" opacity="0.82" />
        <path d="M0 425 L10 416 L18 425 L26 414 L34 425 L88 425 L96 415 L104 425 L112 417 L120 425 L368 425 L376 414 L384 425 L392 416 L400 425 L438 425 L446 415 L460 425 L460 446 L0 446 Z" fill="#25224B" opacity="0.92" />
        <g fill="#231D40">
          <polygon points="18,426 36,410 54,426" /><rect x="22" y="426" width="28" height="16" />
          <polygon points="62,428 76,416 90,428" /><rect x="65" y="428" width="22" height="14" />
          <polygon points="396,426 414,410 432,426" /><rect x="400" y="426" width="28" height="16" />
        </g>
        <g fill="#FFE49C">
          <rect x="31" y="431" width="10" height="7" rx="1" />
          <rect x="72" y="432" width="8" height="6" rx="1" />
          <rect x="409" y="431" width="10" height="7" rx="1" />
        </g>
        <rect x="0" y="442" width="460" height="190" fill="url(#lakeReflection)" />
        <g fill="#FFD584" opacity="0.38">
          <ellipse cx="36" cy="466" rx="9" ry="20" />
          <ellipse cx="76" cy="462" rx="6" ry="15" />
          <ellipse cx="414" cy="466" rx="9" ry="20" />
        </g>
        <g stroke="#FFFFFF" stroke-opacity="0.18" stroke-width="1.2" stroke-linecap="round">
          <line x1="22" y1="494" x2="62" y2="494" />
          <line x1="382" y1="504" x2="432" y2="504" />
          <line x1="110" y1="530" x2="165" y2="530" />
        </g>
        <path d="M0 606 Q125 570 235 592 T460 580 L460 760 L0 760 Z" fill="#CFDDF3" />
        <path d="M0 626 Q160 594 310 616 T460 606 L460 760 L0 760 Z" fill="url(#snowNear)" />
      </svg>

      <div id="snow-layer" class="snow-layer" aria-hidden="true"></div>

      <div class="stage-header">
        <div class="owner-pill">
          <span id="stage-owner-avatar" class="owner-avatar">${avatarInner}</span>
          <span id="stage-owner-name" class="owner-name">${ownerName}</span>
        </div>
        <h1 id="stage-title" class="stage-title">${titleText}</h1>
        <div id="stage-unlock-badge" class="unlock-badge">
          <span id="stage-lock-icon" aria-hidden="true">🔒</span>
          <span id="stage-unlock-text">平安夜 20:00 一起拆开</span>
        </div>
        <p id="stage-countdown" class="countdown-sub">正在加载祝福树…</p>
      </div>

      <div class="tree-canvas-wrap">
        <svg class="tree-illustration-svg" viewBox="0 0 420 460" aria-hidden="true">
          <defs>
            <radialGradient id="topperGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#FFFDF0" stop-opacity="0.98" />
              <stop offset="45%" stop-color="#FFE6A3" stop-opacity="0.46" />
              <stop offset="100%" stop-color="#C8E6FF" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="treeBody" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#58A4C4" />
              <stop offset="50%" stop-color="#2E6F8E" />
              <stop offset="100%" stop-color="#19445E" />
            </linearGradient>
            <linearGradient id="treeShade" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="#0E2C42" stop-opacity="0.35" />
              <stop offset="50%" stop-color="#0E2C42" stop-opacity="0" />
              <stop offset="100%" stop-color="#0E2C42" stop-opacity="0.28" />
            </linearGradient>
          </defs>
          <ellipse cx="210" cy="428" rx="134" ry="18" fill="#1E355A" opacity="0.24" />
          <circle cx="210" cy="40" r="52" fill="url(#topperGlow)" />
          <g transform="translate(210 40)" stroke="#FFFDF5" stroke-width="3" stroke-linecap="round">
            <line x1="0" y1="-24" x2="0" y2="24" />
            <line x1="-20" y1="-12" x2="20" y2="12" />
            <line x1="-20" y1="12" x2="20" y2="-12" />
            <circle cx="0" cy="0" r="6.5" fill="#FFF7D6" stroke="#FFFFFF" stroke-width="2" />
          </g>
          <rect x="192" y="388" width="36" height="44" rx="5" fill="#684532" />
          <rect x="208" y="388" width="20" height="44" rx="4" fill="#4E3122" opacity="0.45" />
          <path d="M210 304 L382 404 Q210 426 38 404 Z" fill="url(#treeBody)" />
          <path d="M210 304 L382 404 Q210 426 38 404 Z" fill="url(#treeShade)" />
          <path d="M210 246 L356 356 Q210 376 64 356 Z" fill="#102C42" opacity="0.26" />
          <path d="M210 240 L356 350 Q210 370 64 350 Z" fill="url(#treeBody)" />
          <path d="M210 180 L324 286 Q210 304 96 286 Z" fill="#102C42" opacity="0.24" />
          <path d="M210 174 L324 280 Q210 298 96 280 Z" fill="url(#treeBody)" />
          <path d="M210 114 L294 210 Q210 226 126 210 Z" fill="#102C42" opacity="0.22" />
          <path d="M210 108 L294 204 Q210 220 126 204 Z" fill="url(#treeBody)" />
          <path d="M210 62 L266 140 Q210 154 154 140 Z" fill="#102C42" opacity="0.2" />
          <path d="M210 56 L266 134 Q210 148 154 134 Z" fill="url(#treeBody)" />
          <path d="M210 56 L252 118 Q242 122 234 114 L210 74 L186 114 Q178 122 168 118 Z" fill="#F0F7FF" opacity="0.78" />
          <path d="M150 146 Q135 170 126 196 Q142 198 154 184 Z M270 146 Q285 170 294 196 Q278 198 266 184 Z" fill="#F0F7FF" opacity="0.7" />
          <path d="M118 222 Q104 252 96 276 Q116 278 128 262 Z M302 222 Q316 252 324 276 Q304 278 292 262 Z" fill="#F0F7FF" opacity="0.66" />
          <path d="M84 300 Q68 332 62 350 Q84 352 96 336 Z M336 300 Q352 332 358 350 Q336 352 324 336 Z" fill="#F0F7FF" opacity="0.62" />
          <path d="M58 370 Q44 392 38 404 Q60 408 74 392 Z M362 370 Q376 392 382 404 Q360 408 346 392 Z" fill="#F0F7FF" opacity="0.56" />
          <g fill="none" stroke="#BCE9FF" stroke-width="1.5" stroke-dasharray="2 10" stroke-linecap="round" opacity="0.88">
            <path d="M166 128 Q210 148 254 128" />
            <path d="M136 194 Q210 220 284 194" />
            <path d="M106 268 Q210 298 314 268" />
            <path d="M78 342 Q210 376 342 342" />
          </g>
          <g fill="#FFE699" opacity="0.92">
            <circle cx="182" cy="134" r="2.6" /><circle cx="236" cy="136" r="2.6" />
            <circle cx="158" cy="204" r="2.8" /><circle cx="210" cy="212" r="3" /><circle cx="264" cy="204" r="2.8" />
            <circle cx="132" cy="278" r="2.8" /><circle cx="186" cy="288" r="3" /><circle cx="242" cy="288" r="2.8" /><circle cx="290" cy="278" r="2.8" />
            <circle cx="108" cy="354" r="3" /><circle cx="166" cy="364" r="2.8" /><circle cx="256" cy="364" r="3" /><circle cx="314" cy="354" r="2.8" />
          </g>
          <g transform="translate(116 390)">
            <rect x="0" y="10" width="40" height="32" rx="4" fill="#D14334" />
            <rect x="17" y="10" width="6" height="32" fill="#F9D976" />
            <rect x="0" y="22" width="40" height="6" fill="#F9D976" />
          </g>
          <g transform="translate(164 400)">
            <rect x="0" y="6" width="32" height="26" rx="4" fill="#2E74B5" />
            <rect x="13" y="6" width="6" height="26" fill="#FFFFFF" />
            <rect x="0" y="16" width="32" height="5" fill="#FFFFFF" />
          </g>
          <g transform="translate(244 395)">
            <rect x="0" y="8" width="36" height="29" rx="4" fill="#E39D3B" />
            <rect x="15" y="8" width="6" height="29" fill="#B82C25" />
            <rect x="0" y="19" width="36" height="5" fill="#B82C25" />
          </g>
        </svg>
        <div id="ornament-slots" class="ornament-slots"></div>
      </div>

      <div class="stage-bottom-bar">
        <div id="tree-pager" class="tree-pager" hidden>
          <button type="button" class="pager-btn" id="btn-prev-page">← 上一棵</button>
          <span id="pager-label" class="pager-label">第 1 棵 / 共 1 棵</span>
          <button type="button" class="pager-btn" id="btn-next-page">下一棵 →</button>
        </div>

        <div class="stage-share-card">
          <svg class="stage-mascot" viewBox="0 0 64 64" aria-hidden="true">
            <rect x="10" y="24" width="44" height="30" rx="8" fill="#FFFDF7" stroke="#5A3E2B" stroke-width="2.5" />
            <path d="M12 28 L32 42 L52 28" fill="none" stroke="#5A3E2B" stroke-width="2.5" stroke-linejoin="round" />
            <path d="M29 36 C29 34 32 34 32 36 C32 34 35 34 35 36 C35 38 32 40 32 40 C32 40 29 38 29 36 Z" fill="#D9453A" />
            <path d="M18 24 C20 10 38 8 46 22 Z" fill="#D9453A" stroke="#5A3E2B" stroke-width="2" />
            <rect x="16" y="20" width="32" height="7" rx="3.5" fill="#FFFFFF" stroke="#5A3E2B" stroke-width="2" />
            <circle cx="47" cy="18" r="4.5" fill="#FFFFFF" stroke="#5A3E2B" stroke-width="2" />
          </svg>
          <div class="stage-share-copy">
            <strong id="share-card-heading">给 ${ownerName} 挂个祝福</strong>
            <small id="share-card-sub">留言先保密，到点才能拆开</small>
          </div>
          <div class="standalone-cta-group">
            <button type="button" class="btn btn-primary btn-sm" id="btn-hang-blessing">挂个祝福</button>
            <button type="button" class="btn btn-secondary btn-sm" id="btn-open-poster">海报</button>
          </div>
        </div>
      </div>
    </section>

    <p class="standalone-footer-cta">
      <a href="${escapeHtml(studioUrl)}" target="_blank" rel="noopener noreferrer">我也想种一棵同款圣诞祝福树 →</a>
    </p>
  </main>

  <!-- Modal 1: 挂个祝福 -->
  <div id="modal-hang" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="modal-hang-title">
    <div class="modal-dialog">
      <div class="modal-head">
        <h3 id="modal-hang-title">挑选挂件，写下你的祝福</h3>
        <button type="button" class="modal-close" data-close-modal="modal-hang" aria-label="关闭">×</button>
      </div>
      <form id="hang-form" class="modal-form">
        <div class="field">
          <span>1. 选择一个圣诞挂件（12 款）</span>
          <div id="ornament-picker-grid" class="ornament-picker-grid" role="radiogroup" aria-label="选择圣诞挂件"></div>
        </div>
        <label class="field">
          <span>2. 写给树主的祝福语（<span id="hang-char-count">0</span> / 200 字）</span>
          <textarea id="hang-message" rows="4" maxlength="200" required placeholder="写下想对 TA 说的话，留言会先保密封存，到点再拆开…"></textarea>
          <div class="quick-ideas" aria-label="快捷祝福灵感">
            <button type="button" class="idea-chip" data-idea="平安夜快乐！愿今年冬天所有好消息都如约而至，新的一年顺顺利利。">平安夜快乐</button>
            <button type="button" class="idea-chip" data-idea="这一年辛苦啦！不管忙到多晚，记得照顾好自己，祝你永远有热汤和好梦。">辛苦啦暖心版</button>
            <button type="button" class="idea-chip" data-idea="偷偷在你的圣诞树上挂一份好运，拆开的时候记得笑一下呀！">神秘好运</button>
            <button type="button" class="idea-chip" data-idea="很开心今年认识你，祝你圣诞快乐，明年我们一起解锁更多新成就！">朋友致谢</button>
          </div>
        </label>
        <label class="field">
          <span>3. 你的昵称 / 署名</span>
          <input id="hang-sender" type="text" maxlength="16" placeholder="例如：小宇 / 你的老朋友" />
        </label>
        <div class="check-row">
          <label><input type="checkbox" id="hang-anonymous" /> 匿名寄出（显示为「神秘圣诞老人」）</label>
          <label><input type="checkbox" id="hang-private" /> 悄悄话（拆开后也仅树主验证可见）</label>
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn-secondary" data-close-modal="modal-hang">取消</button>
          <button type="submit" class="btn btn-primary" id="btn-submit-hang">封存并挂上圣诞树</button>
        </div>
      </form>
    </div>
  </div>

  <!-- Modal 2: 查看/拆开祝福 -->
  <div id="modal-view" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="modal-view-title">
    <div class="modal-dialog">
      <div class="modal-head">
        <h3 id="modal-view-title">挂件祝福详情</h3>
        <button type="button" class="modal-close" data-close-modal="modal-view" aria-label="关闭">×</button>
      </div>
      <div id="view-letter-body"></div>
      <div id="view-owner-actions" hidden style="margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--rule);">
        <form id="owner-reply-form" class="modal-form">
          <label class="field">
            <span>树主回复这条祝福</span>
            <input id="owner-reply-input" type="text" maxlength="120" placeholder="写一句暖心回复…" />
          </label>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="btn-delete-ornament">移除此挂件</button>
            <button type="submit" class="btn btn-primary">保存回复</button>
          </div>
        </form>
      </div>
    </div>
  </div>

  <!-- Modal 4: 分享海报 -->
  <div id="modal-poster" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="modal-poster-title">
    <div class="modal-dialog">
      <div class="modal-head">
        <h3 id="modal-poster-title">专属圣诞祝福树分享海报（9:16）</h3>
        <button type="button" class="modal-close" data-close-modal="modal-poster" aria-label="关闭">×</button>
      </div>
      <div class="poster-preview-wrap">
        <canvas id="poster-canvas" width="1080" height="1920"></canvas>
      </div>
      <div class="modal-actions" style="justify-content: center;">
        <button type="button" class="btn btn-primary" id="btn-download-poster">下载高清海报 PNG</button>
        <button type="button" class="btn btn-secondary" id="btn-copy-share-text">复制邀请文案 + 链接</button>
      </div>
    </div>
  </div>

  <!-- Modal 5: 树主管理 -->
  <div id="modal-manage" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="modal-manage-title">
    <div class="modal-dialog">
      <div class="modal-head">
        <h3 id="modal-manage-title">树主管理中心（${code}）</h3>
        <button type="button" class="modal-close" data-close-modal="modal-manage" aria-label="关闭">×</button>
      </div>
      <div id="manage-auth-panel">
        <p class="panel-desc">输入种树时保存的树主管理口令，可更换头像、调整拆开时间、阅读悄悄话、回复或移除挂件。</p>
        <form id="manage-auth-form" class="modal-form">
          <label class="field">
            <span>树主管理口令</span>
            <input id="manage-passcode-input" type="text" autocomplete="off" placeholder="例如：TREE-XXXX-XXXX" required />
          </label>
          <div class="modal-actions">
            <button type="submit" class="btn btn-primary">验证树主身份</button>
          </div>
        </form>
      </div>
      <div id="manage-controls-panel" hidden>
        <p class="panel-desc" style="color: #1A6B41; font-weight: 600;">已验证树主身份！现在点击任意已拆开挂件可回复或删除。</p>
        <form id="manage-settings-form" class="modal-form">
          <div class="field">
            <span>更换树主头像图片（可选）</span>
            <div class="avatar-upload-widget">
              <div id="manage-avatar-preview" class="avatar-upload-preview">${avatarInner}</div>
              <div class="avatar-upload-controls">
                <input id="manage-avatar-file" type="file" accept="image/jpeg,image/png,image/webp" />
                <button type="button" class="btn-inline-clear" id="btn-clear-manage-avatar" hidden>移除头像图片</button>
              </div>
            </div>
          </div>
          <label class="field">
            <span>树标题</span>
            <input id="manage-title-input" type="text" maxlength="28" required />
          </label>
          <label class="field">
            <span>拆开时间</span>
            <input id="manage-unlock-input" type="datetime-local" required />
          </label>
          <div class="check-row">
            <label><input type="checkbox" id="manage-accepting" /> 开启接收新祝福</label>
            <label><input type="checkbox" id="manage-allow-anon" /> 允许匿名祝福</label>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="btn-logout-owner">退出管理态</button>
            <button type="submit" class="btn btn-primary">保存设置</button>
          </div>
        </form>
      </div>
    </div>
  </div>

  <div id="toast" class="toast" role="status" aria-live="polite"></div>
  <script id="tree-standalone-config" type="application/json">${standaloneConfig}</script>
  <script src="${escapeHtml(publicBase)}/app.js"></script>
  <script src="${escapeHtml(publicBase)}/workshop/christmas-tree/qr-lite.js"></script>
  <script src="${escapeHtml(publicBase)}/workshop/christmas-tree/tree-wall.js"></script>
</body>
</html>`;
}

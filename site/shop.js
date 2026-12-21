(() => {
  const ui = window.ESMORANG_UI || {
    showToast: () => {},
    copyText: async () => {},
  };

  const CARD_API_BASE = "https://card-api.esmorang.dev";
  const LEGACY_STORAGE_KEY = "esmorang_card_experience_v1";
  const HISTORY_STORAGE_KEY = "esmorang_card_history_v2";

  const stageFrame = document.getElementById("studio-stage-frame");
  const stagePoster = document.getElementById("stage-poster");
  const stagePosterImg = document.getElementById("stage-poster-img");
  const stagePosterBadge = document.getElementById("stage-poster-badge");
  const stageLabel = document.getElementById("stage-current-label");
  const stageOpenLink = document.getElementById("stage-open-link");
  const btnShowAll = document.getElementById("btn-show-all-cards");

  // Studio & Customizer controls
  const lockedNotice = document.getElementById("customizer-locked-notice");
  const custForm = document.getElementById("card-customizer-form");
  const stylePickerGrid = document.getElementById("style-picker-grid");
  const fontPickerGrid = document.getElementById("font-picker-grid");
  const custTemplateSelect = document.getElementById("cust-template");
  const custFontSelect = document.getElementById("cust-font");
  const custPhoto = document.getElementById("cust-photo");
  const btnClearPhoto = document.getElementById("btn-clear-photo");
  const custPhotoHint = document.getElementById("cust-photo-hint");
  const custMessage = document.getElementById("cust-message");
  const custSignature = document.getElementById("cust-signature");
  const custFoil = document.getElementById("cust-foil");
  const effSnow = document.getElementById("eff-snow");
  const effHearts = document.getElementById("eff-hearts");
  const effStars = document.getElementById("eff-stars");
  const effFireflies = document.getElementById("eff-fireflies");
  const effSparkle = document.getElementById("eff-sparkle");
  const btnLivePreview = document.getElementById("btn-live-preview");
  const btnRedeemSubmit = document.getElementById("btn-redeem-submit");

  // Invite gate & link output controls
  const inviteForm = document.getElementById("invite-verify-form");
  const inviteInput = document.getElementById("invite-code-input");
  const btnVerifyInvite = document.getElementById("btn-verify-invite");
  const inviteStatus = document.getElementById("invite-status");
  const recoveredBox = document.getElementById("recovered-link-box");
  const recoveredMsg = document.getElementById("recovered-link-msg");
  const recoveredUrlInput = document.getElementById("recovered-link-url");
  const btnCopyRecovered = document.getElementById("btn-copy-recovered");
  const btnOpenRecovered = document.getElementById("btn-open-recovered");
  const generatedResult = document.getElementById("generated-link-result");
  const generatedTitle = document.getElementById("generated-result-title");
  const generatedStatus = document.getElementById("generated-result-status");
  const generatedUrlInput = document.getElementById("generated-link-url");
  const btnCopyGenerated = document.getElementById("btn-copy-generated");
  const btnOpenGenerated = document.getElementById("btn-open-generated");

  const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
  const templateCache = new Map();
  const fontB64Cache = new Map();

  let catalogItems = [];
  let fontItems = [];
  let selectedSlug = "";
  let selectedFontId = "lxgw-wenkai";
  let userEditedMessage = false;
  let userSelectedFont = false;
  let uploadedPhotoDataUrl = null;
  let uploadedPhotoName = "";
  let verifiedInviteCode = "";
  let verifiedToken = "";
  let verifiedReusable = false;
  let pollTimer = null;
  let posterHideTimer = null;

  function showStagePoster(posterSrc, badgeText) {
    if (!stagePoster) return;
    clearTimeout(posterHideTimer);
    if (stagePosterImg && posterSrc) {
      stagePosterImg.src = posterSrc;
    }
    if (stagePosterBadge) {
      stagePosterBadge.textContent = badgeText || "正在展开 3D 贺卡…";
    }
    stagePoster.classList.remove("is-hidden");
  }

  function hideStagePoster() {
    if (!stagePoster) return;
    clearTimeout(posterHideTimer);
    stagePoster.classList.add("is-hidden");
  }

  if (stageFrame) {
    const expectedOrigin =
      window.location.origin && window.location.origin !== "null" ? window.location.origin : "*";
    window.addEventListener("message", (event) => {
      if (expectedOrigin !== "*" && event.origin !== expectedOrigin) return;
      if (event.data && event.data.type === "gc-ready" && event.source === stageFrame.contentWindow) {
        hideStagePoster();
      }
    });
    stageFrame.addEventListener("load", () => {
      try {
        stageFrame.contentWindow && stageFrame.contentWindow.postMessage({ type: "gc-ping" }, expectedOrigin);
      } catch {}
      clearTimeout(posterHideTimer);
      posterHideTimer = setTimeout(hideStagePoster, 1800);
    });
    try {
      stageFrame.contentWindow && stageFrame.contentWindow.postMessage({ type: "gc-ping" }, expectedOrigin);
    } catch {}
    posterHideTimer = setTimeout(hideStagePoster, 2400);
  }

  const ALLOWED_CARD_HOSTS = new Set(["cards.esmorang.dev", "card.esmorang.dev"]);

  function isSafeCardUrl(url) {
    if (typeof url !== "string") return false;
    const trimmed = url.trim();
    if (!trimmed || trimmed.length > 240) return false;
    try {
      const u = new URL(trimmed);
      if (u.protocol !== "https:") return false;
      if (!ALLOWED_CARD_HOSTS.has(u.hostname)) return false;
      if (u.username || u.password || u.port) return false;
      if (u.pathname.includes("..") || !/^\/[a-zA-Z0-9._/-]+$/.test(u.pathname)) return false;
      return true;
    } catch {
      return false;
    }
  }

  function isSafeFontMeta(f) {
    if (!f || typeof f !== "object") return false;
    if (typeof f.id !== "string" || !/^[a-z0-9-]+$/.test(f.id)) return false;
    if (typeof f.family !== "string" || !/^[A-Za-z0-9 _-]+$/.test(f.family)) return false;
    if (typeof f.fallback !== "string" || /[;{}<>\\]|url\s*\(/i.test(f.fallback)) return false;
    return true;
  }

  function sanitizeHistoryRecord(rec) {
    if (!rec || typeof rec !== "object" || !isSafeCardUrl(rec.cardUrl)) return null;
    const slug = typeof rec.slug === "string" && /^[a-zA-Z0-9_-]{1,32}$/.test(rec.slug) ? rec.slug : "";
    return { slug, cardUrl: rec.cardUrl.trim(), ready: Boolean(rec.ready) };
  }

  function readHistory() {
    const items = [];
    try {
      const rawV2 = localStorage.getItem(HISTORY_STORAGE_KEY);
      if (rawV2) {
        const parsed = JSON.parse(rawV2);
        if (Array.isArray(parsed)) {
          parsed.forEach((it) => {
            const clean = sanitizeHistoryRecord(it);
            if (clean && !items.some((x) => x.cardUrl === clean.cardUrl)) {
              items.push(clean);
            }
          });
        }
      }
      const rawV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (rawV1) {
        const clean = sanitizeHistoryRecord(JSON.parse(rawV1));
        if (clean && !items.some((x) => x.cardUrl === clean.cardUrl)) {
          items.push(clean);
        }
      }
    } catch {}
    return items;
  }

  function saveHistoryItem(rec) {
    const clean = sanitizeHistoryRecord(rec);
    if (!clean) return;
    try {
      const list = readHistory().filter((it) => it.cardUrl !== clean.cardUrl);
      list.unshift(clean);
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(list.slice(0, 20)));
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {}
  }

  function showRecoveredBanner(cardUrl, customMsg) {
    if (!recoveredBox || !recoveredUrlInput || !btnOpenRecovered) return;
    if (!isSafeCardUrl(cardUrl)) return;
    if (recoveredMsg) {
      recoveredMsg.textContent = customMsg || "上次生成的贺卡链接：";
    }
    recoveredUrlInput.value = cardUrl;
    btnOpenRecovered.href = cardUrl;
    recoveredBox.hidden = false;
  }

  function lockCustomizer() {
    verifiedInviteCode = "";
    verifiedToken = "";
    verifiedReusable = false;
    if (custForm) custForm.hidden = false;
    if (lockedNotice) lockedNotice.hidden = false;
    if (btnRedeemSubmit) {
      btnRedeemSubmit.disabled = false;
      btnRedeemSubmit.textContent = "验证邀请码后生成独立链接";
    }
  }

  function unlockCustomizer() {
    if (lockedNotice) lockedNotice.hidden = true;
    if (custForm) custForm.hidden = false;
    if (generatedResult) generatedResult.hidden = true;
    if (btnRedeemSubmit) {
      btnRedeemSubmit.disabled = false;
      btnRedeemSubmit.textContent = "提交并生成我的独立贺卡链接";
    }
  }

  async function safeParseJson(res, fallbackMsg = "服务响应异常，请稍后重试") {
    try {
      return await res.json();
    } catch {
      return { ok: false, message: fallbackMsg };
    }
  }

  // Scheme B Invite Adapter connected to Cloudflare Worker + Durable Objects
  const INVITE_ADAPTER = {
    mode: "scheme_b_worker",
    async verifyCode(code) {
      const res = await fetch(`${CARD_API_BASE}/api/invite/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await safeParseJson(res, "校验服务返回异常，请稍后重试");
      if (!res.ok || !data.ok) {
        return { ok: false, status: res.status, message: data.message || "邀请码无效或已失效，请核对后重试" };
      }
      return data;
    },
    async redeemAndGenerate(payload) {
      const res = await fetch(`${CARD_API_BASE}/api/invite/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await safeParseJson(res, "发卡服务返回异常，请稍后重试");
      if (!res.ok || !data.ok) {
        return { ok: false, status: res.status, ...data };
      }
      return data;
    },
    async fetchOrderStatus(slug, token) {
      const url = `${CARD_API_BASE}/api/order/status?slug=${encodeURIComponent(slug)}`;
      const res = await fetch(url, {
        cache: "no-store",
        headers: { "X-Poll-Token": String(token || "") },
      });
      return safeParseJson(res, "查询订单状态异常");
    },
  };
  window.ESMORANG_INVITE_ADAPTER = INVITE_ADAPTER;

  function isSafeRelativePath(url, prefix, ext) {
    if (typeof url !== "string") return false;
    const trimmed = url.trim();
    if (trimmed.includes("..")) return false;
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const re = new RegExp(`^${escapedPrefix}[a-zA-Z0-9._/-]+\\.${ext}$`);
    return re.test(trimmed);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function getSelectedItem() {
    return catalogItems.find((it) => it.slug === selectedSlug) || catalogItems[0] || null;
  }

  function getSelectedFont() {
    return fontItems.find((f) => f.id === selectedFontId) || fontItems[0] || null;
  }

  async function fetchCardTemplateHtml(url) {
    if (!isSafeRelativePath(url, "/cards/", "html")) {
      throw new Error("Invalid card template URL");
    }
    if (templateCache.has(url)) return templateCache.get(url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    templateCache.set(url, html);
    return html;
  }

  function arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = "";
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  async function fetchFontPreviewBase64(fontMeta) {
    if (!fontMeta || !isSafeRelativePath(fontMeta.previewUrl, "/assets/fonts/preview/", "woff2")) {
      return null;
    }
    if (fontB64Cache.has(fontMeta.id)) return fontB64Cache.get(fontMeta.id);
    const res = await fetch(fontMeta.previewUrl);
    if (!res.ok) throw new Error(`Font fetch HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const b64 = arrayBufferToBase64(buf);
    fontB64Cache.set(fontMeta.id, b64);
    return b64;
  }

  function injectSampleFontStyles(fonts) {
    const existing = document.getElementById("dynamic-font-samples");
    if (existing) existing.remove();
    const rules = fonts
      .filter((f) => isSafeFontMeta(f) && isSafeRelativePath(f.sampleUrl, "/assets/fonts/samples/", "woff2"))
      .map(
        (f) =>
          `@font-face { font-family: 'Sample_${f.id}'; font-style: normal; font-weight: 400; font-display: swap; src: url('${f.sampleUrl}') format('woff2'); }`
      )
      .join("\n");
    if (!rules) return;
    const style = document.createElement("style");
    style.id = "dynamic-font-samples";
    style.textContent = rules;
    document.head.appendChild(style);
  }

  function buildEffectsConfig() {
    const fx = {};
    if (effSnow && effSnow.checked) fx.snow = { count: 28 };
    if (effHearts && effHearts.checked) fx.hearts = true;
    if (effStars && effStars.checked) fx.shootingStars = true;
    if (effFireflies && effFireflies.checked) fx.fireflies = true;
    if (effSparkle && effSparkle.checked) fx.sparkle = { count: 14 };
    return fx;
  }

  function applyStyleDefaults(item) {
    if (!item) return;
    if (!userEditedMessage && custMessage && item.defaultMessage) {
      custMessage.value = item.defaultMessage;
    }
    if (custFoil && item.defaultFoil) {
      custFoil.value = item.defaultFoil;
    }
    const fx = item.defaultEffects || {};
    if (effSnow) effSnow.checked = Boolean(fx.snow);
    if (effHearts) effHearts.checked = Boolean(fx.hearts);
    if (effStars) effStars.checked = Boolean(fx.shootingStars);
    if (effFireflies) effFireflies.checked = Boolean(fx.fireflies);
    if (effSparkle) effSparkle.checked = Boolean(fx.sparkle);
  }

  function patchTemplateFont(html, fontMeta) {
    if (!isSafeFontMeta(fontMeta) || !isSafeRelativePath(fontMeta.previewUrl, "/assets/fonts/preview/", "woff2")) {
      return html;
    }
    let out = html;
    const newFace = `@font-face { font-family: '${fontMeta.family}'; font-style: normal; font-weight: 400 700; font-display: block; src: url('${fontMeta.previewUrl}') format('woff2'); }`;
    const firstFaceRe = /@font-face\s*\{\s*font-family:\s*'([^']+)'[^}]*\}/;
    const firstFaceMatch = out.match(firstFaceRe);
    if (firstFaceMatch && firstFaceMatch[1] !== "Caveat") {
      out = out.replace(firstFaceRe, () => newFace);
    } else {
      out = out.replace("@font-face {", () => `${newFace}\n@font-face {`);
    }
    return out;
  }

  function injectBaseHref(html) {
    const origin = window.location.origin;
    if (!/^https?:\/\//i.test(origin)) return html;
    const baseTag = `<base href="${escapeHtml(origin)}/">`;
    if (/<base\s/i.test(html)) return html;
    return html.replace(/<head>/i, `<head>\n${baseTag}`);
  }

  let renderSeq = 0;
  async function renderLiveCustomPreview(showConfirmToast = false) {
    if (!stageFrame) return;
    const item = getSelectedItem();
    const fontMeta = getSelectedFont();
    if (!item) return;

    const mySeq = ++renderSeq;
    showStagePoster(uploadedPhotoDataUrl || item.thumbnailUrl, `正在渲染 ${item.name}…`);
    if (btnLivePreview) {
      btnLivePreview.disabled = true;
      btnLivePreview.textContent = "正在同步 3D 预览…";
    }

    try {
      const rawHtml = await fetchCardTemplateHtml(item.standaloneUrl);
      if (mySeq !== renderSeq) return;

      const re = /(<script id="card-data" type="application\/json">)([\s\S]*?)(<\/script>)/;
      const match = rawHtml.match(re);
      if (!match) throw new Error("Template card-data tag not found");

      const data = JSON.parse(match[2]);
      const card = Array.isArray(data.cards) && data.cards[0] ? data.cards[0] : data;

      const msgVal = (custMessage ? custMessage.value : "").trim() || item.defaultMessage || "祝你平安喜乐，万事胜意。";
      card.message = msgVal;
      const sig = (custSignature ? custSignature.value : "").trim() || "ESMORANG";
      card.signature = ["Made with care by", sig];

      const foilCol = custFoil ? custFoil.value : item.defaultFoil || "gold";
      if (uploadedPhotoDataUrl) {
        card.image = uploadedPhotoDataUrl;
        card.finish = "print";
        card.foil = { colour: foilCol, on: "none", border: true };
        delete card.live;
        delete card.inside;
      } else {
        if (typeof card.foil === "object" && card.foil !== null) {
          card.foil.colour = foilCol;
        } else {
          card.foil = { colour: foilCol, on: "details", amount: 0.14 };
        }
      }

      const fx = buildEffectsConfig();
      if (Object.keys(fx).length > 0) card.effects = fx;
      else delete card.effects;

      if (fontMeta && isSafeFontMeta(fontMeta)) {
        const sampleMatch = String(msgVal || "").match(/[\u4e00-\u9fff]/);
        const sampleChar = sampleMatch ? sampleMatch[0] : "生";
        const typo = {
          fontId: fontMeta.id,
          family: fontMeta.family,
          stack: `'${fontMeta.family}', ${fontMeta.fallback}`,
          sampleChar,
          lineHeight: Number(fontMeta.lineHeight) || 1.54,
          letterSpacing: Number(fontMeta.letterSpacing) || 0.05,
        };
        card.typography = typo;
        if (data.page && typeof data.page === "object") {
          data.page.typography = typo;
        }
      }

      const safeJson = JSON.stringify(data)
        .replace(/</g, "\\u003c")
        .replace(/>/g, "\\u003e")
        .replace(/&/g, "\\u0026")
        .replace(/\u2028/g, "\\u2028")
        .replace(/\u2029/g, "\\u2029");
      let patchedHtml = rawHtml.replace(re, () => `${match[1]}${safeJson}${match[3]}`);
      if (fontMeta) {
        patchedHtml = patchTemplateFont(patchedHtml, fontMeta);
      }
      if (uploadedPhotoDataUrl && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(uploadedPhotoDataUrl)) {
        patchedHtml = patchedHtml.replace(
          /(<div class="gc-poster"[^>]*><img src=")([^"]*)(")/,
          (_, p1, _p2, p3) => `${p1}${uploadedPhotoDataUrl}${p3}`
        );
      }
      patchedHtml = injectBaseHref(patchedHtml);

      if (mySeq !== renderSeq) return;
      stageFrame.srcdoc = patchedHtml;

      if (btnShowAll) btnShowAll.classList.remove("is-active");
      if (stageOpenLink && isSafeRelativePath(item.standaloneUrl, "/cards/", "html")) {
        stageOpenLink.setAttribute("href", item.standaloneUrl);
      }
      if (stageLabel) {
        const coverText = uploadedPhotoDataUrl ? `自选照片（${uploadedPhotoName}）` : item.name;
        const fontText = fontMeta ? fontMeta.name : "默认字体";
        stageLabel.textContent = `实时预览 · ${coverText} · ${fontText}（点击卡片翻开看内页）`;
      }
      if (showConfirmToast) {
        ui.showToast("已刷新 3D 实时预览，轻点左侧卡片翻开内页");
      }
    } catch {
      hideStagePoster();
      ui.showToast("预览加载失败，请通过正式网址访问使用");
    } finally {
      if (btnLivePreview && mySeq === renderSeq) {
        btnLivePreview.disabled = false;
        btnLivePreview.textContent = "刷新 3D 实时预览";
      }
    }
  }

  function updatePickerSelectionUI() {
    if (stylePickerGrid) {
      stylePickerGrid.querySelectorAll(".style-chip").forEach((btn) => {
        const active = btn.dataset.slug === selectedSlug;
        btn.classList.toggle("is-selected", active);
        btn.setAttribute("aria-checked", active ? "true" : "false");
      });
    }
    if (custTemplateSelect) custTemplateSelect.value = selectedSlug;

    if (fontPickerGrid) {
      fontPickerGrid.querySelectorAll(".font-chip").forEach((btn) => {
        const active = btn.dataset.fontId === selectedFontId;
        btn.classList.toggle("is-selected", active);
        btn.setAttribute("aria-checked", active ? "true" : "false");
      });
    }
    if (custFontSelect) custFontSelect.value = selectedFontId;
  }

  function previewSampleCardOnStage(item) {
    if (!stageFrame || !item) return;
    showStagePoster(item.thumbnailUrl, `正在展开 ${item.name}…`);
    stageFrame.removeAttribute("srcdoc");
    stageFrame.setAttribute("src", item.standaloneUrl);
    if (btnShowAll) btnShowAll.classList.remove("is-active");
    if (stageOpenLink) stageOpenLink.setAttribute("href", item.standaloneUrl);
    if (stageLabel) stageLabel.textContent = `展厅样品 · ${item.name}（点击卡片或灯笼体验互动）`;
  }

  function selectStyle(slug, triggerPreview = true) {
    const item = catalogItems.find((it) => it.slug === slug);
    if (!item) return;
    selectedSlug = slug;
    if (!userSelectedFont && item.defaultFont && fontItems.some((f) => f.id === item.defaultFont)) {
      selectedFontId = item.defaultFont;
    }
    applyStyleDefaults(item);
    updatePickerSelectionUI();
    if (triggerPreview) {
      const sig = (custSignature ? custSignature.value : "").trim() || "ESMORANG";
      const isDefaultState =
        !uploadedPhotoDataUrl &&
        !userEditedMessage &&
        !userSelectedFont &&
        sig === (item.defaultSignature || "ESMORANG");
      if (isDefaultState) {
        previewSampleCardOnStage(item);
      } else {
        renderLiveCustomPreview(false);
      }
    }
  }

  function selectFont(fontId, triggerPreview = true) {
    const fontMeta = fontItems.find((f) => f.id === fontId);
    if (!fontMeta) return;
    selectedFontId = fontId;
    userSelectedFont = true;
    updatePickerSelectionUI();
    if (triggerPreview) {
      renderLiveCustomPreview(false);
    }
  }

  function renderStylePicker() {
    if (!stylePickerGrid || catalogItems.length === 0) return;
    stylePickerGrid.innerHTML = catalogItems
      .map(
        (item) => `
      <button type="button" class="style-chip" role="radio" aria-checked="false" data-slug="${escapeHtml(item.slug)}">
        <img src="${escapeHtml(item.thumbnailUrl)}" alt="${escapeHtml(item.name)}" loading="lazy" />
        <span class="style-chip-name">${escapeHtml(item.name)}</span>
      </button>`
      )
      .join("");

    if (custTemplateSelect) {
      custTemplateSelect.innerHTML = catalogItems
        .map((item) => `<option value="${escapeHtml(item.slug)}">${escapeHtml(item.name)}</option>`)
        .join("");
    }
  }

  function renderFontPicker() {
    if (!fontPickerGrid || fontItems.length === 0) return;
    fontPickerGrid.innerHTML = fontItems
      .map(
        (f) => `
      <button type="button" class="font-chip" role="radio" aria-checked="false" data-font-id="${escapeHtml(f.id)}">
        <span class="font-chip-sample" style="font-family: 'Sample_${escapeHtml(f.id)}', ${escapeHtml(f.fallback)};">${escapeHtml(f.sampleText || "生日快乐")}</span>
        <span class="font-chip-meta">
          <strong style="font-family: 'Sample_${escapeHtml(f.id)}', ${escapeHtml(f.fallback)};">${escapeHtml(f.name)}</strong>
          <small>${escapeHtml(f.styleDesc || "")}</small>
        </span>
      </button>`
      )
      .join("");

    if (custFontSelect) {
      custFontSelect.innerHTML = fontItems
        .map((f) => `<option value="${escapeHtml(f.id)}">${escapeHtml(f.name)}（${escapeHtml(f.styleDesc)}）</option>`)
        .join("");
    }
  }

  function startOrderPolling(slug, pollToken, cardUrl) {
    clearInterval(pollTimer);
    if (!slug || !pollToken) return;
    let attempts = 0;
    let pollInFlight = false;
    pollTimer = setInterval(async () => {
      if (pollInFlight) return;
      pollInFlight = true;
      attempts += 1;
      try {
        const st = await INVITE_ADAPTER.fetchOrderStatus(slug, pollToken);
        if (st.ok && st.orderStatus === "ready") {
          clearInterval(pollTimer);
          const candidateUrl = st.cardUrl || cardUrl;
          const readyUrl = isSafeCardUrl(candidateUrl) ? candidateUrl : (isSafeCardUrl(cardUrl) ? cardUrl : "");
          if (generatedTitle) generatedTitle.textContent = "第 3 步：贺卡链接已就绪";
          if (generatedStatus) generatedStatus.textContent = "已可复制或打开分享。";
          if (readyUrl) {
            if (btnOpenGenerated) btnOpenGenerated.href = readyUrl;
            if (generatedUrlInput) generatedUrlInput.value = readyUrl;
            saveHistoryItem({ slug, cardUrl: readyUrl, ready: true });
            showRecoveredBanner(readyUrl, "上次生成的贺卡链接：");
          }
          ui.showToast("专属 3D 贺卡已就绪！");
        } else if (st.ok && st.orderStatus === "failed") {
          clearInterval(pollTimer);
          if (generatedStatus) generatedStatus.textContent = `生成失败：${st.errorMsg || "请稍后重试"}`;
        } else if (attempts >= 24) {
          clearInterval(pollTimer);
          if (generatedStatus) generatedStatus.textContent = "正在收尾，可先复制链接，稍等几秒打开。";
        }
      } catch {} finally {
        pollInFlight = false;
      }
    }, 3000);
  }

  // Event bindings
  if (btnShowAll && stageFrame) {
    btnShowAll.addEventListener("click", () => {
      const firstThumb = catalogItems[0] ? catalogItems[0].thumbnailUrl : "/assets/thumbs/christmas-vintage.webp";
      showStagePoster(firstThumb, "正在展开 3D 贺卡展厅…");
      stageFrame.removeAttribute("srcdoc");
      stageFrame.setAttribute("src", "/cards/showcase.html");
      btnShowAll.classList.add("is-active");
      if (stageOpenLink) stageOpenLink.setAttribute("href", "/cards/showcase.html");
      if (stageLabel) stageLabel.textContent = "全部样品合集 · 轻点卡片翻开内页";
      const studioEl = document.getElementById("card-studio");
      if (studioEl) studioEl.scrollIntoView({ behavior: "smooth" });
    });
  }

  if (stylePickerGrid) {
    stylePickerGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".style-chip");
      if (btn) selectStyle(btn.dataset.slug, true);
    });
  }

  if (custTemplateSelect) {
    custTemplateSelect.addEventListener("change", () => {
      selectStyle(custTemplateSelect.value, true);
    });
  }

  if (fontPickerGrid) {
    fontPickerGrid.addEventListener("click", (e) => {
      const btn = e.target.closest(".font-chip");
      if (btn) selectFont(btn.dataset.fontId, true);
    });
  }

  if (custFontSelect) {
    custFontSelect.addEventListener("change", () => {
      selectFont(custFontSelect.value, true);
    });
  }

  if (custMessage) {
    custMessage.addEventListener("input", () => {
      userEditedMessage = true;
    });
  }

  [custFoil, effSnow, effHearts, effStars, effFireflies, effSparkle].forEach((el) => {
    if (el) {
      el.addEventListener("change", () => {
        if (custForm && !custForm.hidden) renderLiveCustomPreview(false);
      });
    }
  });

  if (custPhoto) {
    custPhoto.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        if (btnClearPhoto) btnClearPhoto.hidden = true;
        if (custPhotoHint) custPhotoHint.textContent = "";
        return;
      }
      if (!file.type || !file.type.startsWith("image/")) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        custPhoto.value = "";
        if (btnClearPhoto) btnClearPhoto.hidden = true;
        if (custPhotoHint) custPhotoHint.textContent = "仅支持图片文件（JPG / PNG / WebP）";
        ui.showToast("请选择有效的图片文件");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        custPhoto.value = "";
        if (btnClearPhoto) btnClearPhoto.hidden = true;
        if (custPhotoHint) custPhotoHint.textContent = "图片体积需在 15MB 以内，请压缩后重试";
        ui.showToast("图片超过 15MB 上限，请换一张小一点的照片");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        if (custPhotoHint) custPhotoHint.textContent = "图片读取失败，请重新选择";
        ui.showToast("图片读取失败，请重试");
      };
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          uploadedPhotoDataUrl = null;
          uploadedPhotoName = "";
          if (custPhotoHint) custPhotoHint.textContent = "无法解析该图片格式，请改用 JPG 或 PNG";
          ui.showToast("无法解析该图片，请换一张常见格式图片");
        };
        img.onload = () => {
          const maxSide = 1100;
          let w = img.width;
          let h = img.height;
          if (Math.max(w, h) > maxSide) {
            const scale = maxSide / Math.max(w, h);
            w = Math.round(w * scale);
            h = Math.round(h * scale);
          }
          const c = document.createElement("canvas");
          c.width = w;
          c.height = h;
          const ctx = c.getContext("2d");
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          let encodedPhoto = c.toDataURL("image/jpeg", 0.85);
          if (encodedPhoto.length > 3.6 * 1024 * 1024) {
            encodedPhoto = c.toDataURL("image/jpeg", 0.72);
          }
          if (encodedPhoto.length > 3.9 * 1024 * 1024) {
            uploadedPhotoDataUrl = null;
            uploadedPhotoName = "";
            custPhoto.value = "";
            if (btnClearPhoto) btnClearPhoto.hidden = true;
            if (custPhotoHint) custPhotoHint.textContent = "压缩后的照片体积仍超过 3MB 上限，请换一张照片";
            ui.showToast("照片压缩后仍过大，请换一张小一点的图片");
            return;
          }
          uploadedPhotoDataUrl = encodedPhoto;
          uploadedPhotoName = file.name;
          if (btnClearPhoto) btnClearPhoto.hidden = false;
          if (custPhotoHint) custPhotoHint.textContent = `已加载自选照片：${file.name}`;
          renderLiveCustomPreview(false);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  if (btnClearPhoto) {
    btnClearPhoto.addEventListener("click", () => {
      uploadedPhotoDataUrl = null;
      uploadedPhotoName = "";
      if (custPhoto) custPhoto.value = "";
      btnClearPhoto.hidden = true;
      if (custPhotoHint) custPhotoHint.textContent = "";
      renderLiveCustomPreview(false);
    });
  }

  if (custForm) {
    custForm.addEventListener("submit", (e) => {
      e.preventDefault();
      renderLiveCustomPreview(true);
    });
  }

  if (inviteForm) {
    inviteForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const raw = (inviteInput ? inviteInput.value : "").trim().toUpperCase();
      if (!raw) {
        ui.showToast("请先输入体验邀请码");
        return;
      }
      if (btnVerifyInvite) {
        btnVerifyInvite.disabled = true;
        btnVerifyInvite.textContent = "验证中…";
      }
      try {
        const res = await INVITE_ADAPTER.verifyCode(raw);
        if (!res.ok) {
          lockCustomizer();
          if (inviteStatus) inviteStatus.textContent = res.message || "邀请码无效或已失效，请核对后重试";
          ui.showToast(res.message || "邀请码无效或已失效");
          return;
        }
        if (res.alreadyRedeemed && isSafeCardUrl(res.cardUrl)) {
          lockCustomizer();
          if (inviteStatus) {
            inviteStatus.textContent = "该邀请码已使用过，下方为你上次生成的专属链接。";
          }
          saveHistoryItem({ slug: res.slug || "", cardUrl: res.cardUrl, ready: res.orderStatus === "ready" });
          showRecoveredBanner(res.cardUrl, "该邀请码上次生成的链接：");
          ui.showToast("已为你找回上次生成的链接");
          return;
        }

        verifiedInviteCode = raw;
        verifiedToken = res.verifyToken || "";
        verifiedReusable = Boolean(res.reusable);
        if (inviteStatus) {
          inviteStatus.textContent = res.message || "验证通过，填写下方信息即可生成分享链接。";
        }
        unlockCustomizer();
        renderLiveCustomPreview(false);
        ui.showToast("验证通过，可以生成链接啦");
      } catch {
        ui.showToast("校验服务暂时不可达，请稍后再试");
      } finally {
        if (btnVerifyInvite) {
          btnVerifyInvite.disabled = false;
          btnVerifyInvite.textContent = "验证邀请码";
        }
      }
    });
  }

  if (inviteInput) {
    inviteInput.addEventListener("input", () => {
      const currentRaw = inviteInput.value.trim().toUpperCase();
      if (verifiedInviteCode && currentRaw !== verifiedInviteCode) {
        lockCustomizer();
        if (inviteStatus) {
          inviteStatus.textContent = "邀请码已更改，请重新点击「验证邀请码」。";
        }
      }
    });
  }

  if (btnRedeemSubmit) {
    btnRedeemSubmit.addEventListener("click", async () => {
      if (!verifiedInviteCode || !verifiedToken) {
        const gateEl = document.getElementById("invite-gate");
        if (gateEl) gateEl.scrollIntoView({ behavior: "smooth", block: "center" });
        if (inviteInput) inviteInput.focus();
        ui.showToast("请先在第 1 步验证邀请码");
        return;
      }
      const msgVal = (custMessage ? custMessage.value : "").trim();
      if (!msgVal) {
        ui.showToast("请先写下祝福语");
        return;
      }
      if (msgVal.length > 500) {
        ui.showToast("祝福语请控制在 500 字以内");
        return;
      }
      const sigVal = (custSignature ? custSignature.value : "").trim() || "ESMORANG";
      if (sigVal.length > 24) {
        ui.showToast("背面署名请控制在 24 字以内");
        return;
      }

      btnRedeemSubmit.disabled = true;
      btnRedeemSubmit.textContent = "正在生成链接…";
      try {
        const res = await INVITE_ADAPTER.redeemAndGenerate({
          code: verifiedInviteCode,
          verifyToken: verifiedToken,
          style: selectedSlug,
          fontId: selectedFontId,
          message: msgVal,
          signature: sigVal,
          foil: custFoil ? custFoil.value : "gold",
          effects: buildEffectsConfig(),
          photoDataUrl: uploadedPhotoDataUrl,
        });
        if (!res.ok) {
          if (res.alreadyRedeemed && isSafeCardUrl(res.cardUrl)) {
            saveHistoryItem({ slug: res.slug || "", cardUrl: res.cardUrl, ready: true });
            showRecoveredBanner(res.cardUrl, "该邀请码已使用，上次生成的链接：");
            lockCustomizer();
          } else if (res.status === 403) {
            lockCustomizer();
            if (inviteStatus) inviteStatus.textContent = res.message || "验证会话已过期，请重新验证邀请码。";
            if (inviteInput) inviteInput.focus();
          } else {
            btnRedeemSubmit.disabled = false;
            btnRedeemSubmit.textContent = "提交并生成我的独立贺卡链接";
          }
          ui.showToast(res.message || "提交失败，请稍后重试");
          return;
        }

        if (!isSafeCardUrl(res.cardUrl)) {
          btnRedeemSubmit.disabled = false;
          btnRedeemSubmit.textContent = "提交并生成我的独立贺卡链接";
          ui.showToast("服务端返回链接格式异常，请稍后重试");
          return;
        }

        const isInstantReady = res.orderStatus === "ready" || Boolean(res.instant);
        saveHistoryItem({ slug: res.slug, cardUrl: res.cardUrl, ready: isInstantReady });
        showRecoveredBanner(res.cardUrl, "上次生成的贺卡链接：");
        if (generatedResult && generatedUrlInput) {
          generatedUrlInput.value = res.cardUrl;
          if (btnOpenGenerated) btnOpenGenerated.href = res.cardUrl;
          if (isInstantReady) {
            clearInterval(pollTimer);
            if (generatedTitle) generatedTitle.textContent = "第 3 步：贺卡链接已就绪";
            if (generatedStatus) generatedStatus.textContent = "已生效，可直接复制或打开分享。";
          } else {
            if (generatedTitle) generatedTitle.textContent = "第 3 步：正在生成链接…";
            if (generatedStatus) generatedStatus.textContent = "正在完成生成，请稍候，可先复制链接。";
          }
          generatedResult.hidden = false;
        }

        if (res.reusable) {
          // Universal code remains valid; allow crafting another card right away
          btnRedeemSubmit.disabled = false;
          btnRedeemSubmit.textContent = "再生成一张";
          if (inviteStatus) {
            inviteStatus.textContent = isInstantReady
              ? "链接已生成，可继续制作下一张。"
              : "已提交生成，可继续制作下一张。";
          }
        } else {
          // Single-use code is now consumed; return button to preview-only prompt so visitor can enter a new code
          verifiedInviteCode = "";
          verifiedToken = "";
          verifiedReusable = false;
          if (lockedNotice) lockedNotice.hidden = false;
          btnRedeemSubmit.disabled = false;
          btnRedeemSubmit.textContent = "输入新邀请码再生成一张";
          if (inviteStatus) {
            inviteStatus.textContent = "当前邀请码已使用，换新码可继续制作。";
          }
        }

        if (isInstantReady) {
          ui.showToast("专属 3D 贺卡链接已生成，可直接打开！");
        } else {
          startOrderPolling(res.slug, res.pollToken, res.cardUrl);
          ui.showToast("已提交，正在生成贺卡链接");
        }
      } catch {
        btnRedeemSubmit.disabled = false;
        btnRedeemSubmit.textContent = "提交并生成我的独立贺卡链接";
        ui.showToast("网络请求失败，请检查网络后重试");
      }
    });
  }

  if (btnCopyRecovered && recoveredUrlInput) {
    btnCopyRecovered.addEventListener("click", () => {
      if (recoveredUrlInput.value) ui.copyText(recoveredUrlInput.value, "已复制专属贺卡链接");
    });
  }

  if (btnCopyGenerated && generatedUrlInput) {
    btnCopyGenerated.addEventListener("click", () => {
      if (generatedUrlInput.value) ui.copyText(generatedUrlInput.value, "专属贺卡链接已复制，发给 TA 即可打开");
    });
  }

  async function init() {
    const history = readHistory();
    if (history.length > 0) {
      showRecoveredBanner(
        history[0].cardUrl,
        "上次生成的贺卡链接："
      );
    }

    try {
      const [manifestRes, fontsRes] = await Promise.all([
        fetch("/cards/manifest.json", { cache: "no-store" }),
        fetch("/assets/fonts/fonts.json", { cache: "no-store" }),
      ]);
      if (manifestRes.ok) {
        const manifest = await manifestRes.json();
        if (Array.isArray(manifest.items)) {
          catalogItems = manifest.items.filter((it) => it && isSafeRelativePath(it.standaloneUrl, "/cards/", "html"));
        }
      }
      if (fontsRes.ok) {
        const fontsData = await fontsRes.json();
        if (Array.isArray(fontsData.fonts)) {
          fontItems = fontsData.fonts.filter(isSafeFontMeta);
        }
      }
      injectSampleFontStyles(fontItems);
      renderStylePicker();
      renderFontPicker();

      if (catalogItems.length > 0) {
        selectedSlug = catalogItems[0].slug;
        applyStyleDefaults(catalogItems[0]);
      }
      if (fontItems.length > 0) {
        selectedFontId = fontItems[0].id;
      }
      updatePickerSelectionUI();
    } catch {
      // Offline / file:// fallback silently keeps static gallery cards
    }
  }

  init();
})();

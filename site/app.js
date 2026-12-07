(() => {
  const stageFrame = document.getElementById("studio-stage-frame");
  const stageLabel = document.getElementById("stage-current-label");
  const stageOpenLink = document.getElementById("stage-open-link");
  const switcher = document.querySelector(".studio-switcher");
  const catalogEl = document.getElementById("card-catalog");
  const copyOrderBtn = document.getElementById("copy-order-btn");
  const orderTextEl = document.getElementById("order-template-text");
  const toastEl = document.getElementById("toast");

  // Online Live Customizer elements
  const custForm = document.getElementById("card-customizer-form");
  const custTemplate = document.getElementById("cust-template");
  const custPhoto = document.getElementById("cust-photo");
  const custPhotoHint = document.getElementById("cust-photo-hint");
  const custMessage = document.getElementById("cust-message");
  const custSignature = document.getElementById("cust-signature");
  const custFoil = document.getElementById("cust-foil");
  const effSnow = document.getElementById("eff-snow");
  const effHearts = document.getElementById("eff-hearts");
  const effStars = document.getElementById("eff-stars");
  const effSparkle = document.getElementById("eff-sparkle");
  const btnLivePreview = document.getElementById("btn-live-preview");
  const btnSyncOrder = document.getElementById("btn-sync-order");

  const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
  const templateCache = new Map();
  let uploadedPhotoDataUrl = null;
  let uploadedPhotoName = "";

  function isSafeCardUrl(url) {
    if (typeof url !== "string") return false;
    const trimmed = url.trim();
    if (!/^cards\/[a-zA-Z0-9._/-]+\.html$/.test(trimmed)) return false;
    return !trimmed.includes("..");
  }

  // Graceful QR image fallback without inline onerror handlers
  document.querySelectorAll(".qr-frame img").forEach((img) => {
    const showFallback = () => {
      img.style.display = "none";
      const placeholder = img.nextElementSibling;
      if (placeholder && placeholder.classList.contains("qr-placeholder")) {
        placeholder.style.display = "flex";
      }
    };
    img.addEventListener("error", showFallback);
    if (img.complete && img.naturalWidth === 0) {
      showFallback();
    }
  });

  let toastTimer = null;
  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 2400);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function activateTab(btn) {
    if (!switcher || !stageFrame || !btn) return;
    switcher.querySelectorAll(".tab-btn").forEach((el) => {
      el.classList.remove("is-active");
      el.setAttribute("aria-selected", "false");
    });
    btn.classList.add("is-active");
    btn.setAttribute("aria-selected", "true");

    const src = btn.dataset.cardSrc;
    const standalone = btn.dataset.standalone || src;
    if (src && isSafeCardUrl(src)) {
      stageFrame.removeAttribute("srcdoc");
      if (stageFrame.getAttribute("src") !== src) {
        stageFrame.setAttribute("src", src);
      }
    }
    if (stageOpenLink && isSafeCardUrl(standalone)) {
      stageOpenLink.setAttribute("href", standalone);
    }
    if (stageLabel) {
      const name = btn.textContent.trim();
      stageLabel.textContent = `${name} · 移动光标感受烫金反光，点击卡片翻开内页`;
    }
  }

  if (switcher) {
    switcher.addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (btn) activateTab(btn);
    });
  }

  // Handle optional user photo upload -> downscale cleanly to portrait JPEG dataURL in browser
  if (custPhoto) {
    custPhoto.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        if (custPhotoHint) custPhotoHint.textContent = "留空则使用上面选中的复古烫金原画";
        return;
      }
      if (!file.type || !file.type.startsWith("image/")) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        custPhoto.value = "";
        if (custPhotoHint) custPhotoHint.textContent = "仅支持图片文件（JPG / PNG / WebP）";
        showToast("请选择有效的图片文件");
        return;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        custPhoto.value = "";
        if (custPhotoHint) custPhotoHint.textContent = "图片体积需在 15MB 以内，请压缩后重试";
        showToast("图片超过 15MB 上限，请换一张小一点的照片");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () => {
        uploadedPhotoDataUrl = null;
        uploadedPhotoName = "";
        if (custPhotoHint) custPhotoHint.textContent = "图片读取失败，请重新选择";
        showToast("图片读取失败，请重试");
      };
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => {
          uploadedPhotoDataUrl = null;
          uploadedPhotoName = "";
          if (custPhotoHint) custPhotoHint.textContent = "无法解析该图片格式，请改用 JPG 或 PNG";
          showToast("无法解析该图片，请换一张常见格式图片");
        };
        img.onload = () => {
          const maxSide = 1200;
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
          uploadedPhotoDataUrl = c.toDataURL("image/jpeg", 0.88);
          uploadedPhotoName = file.name;
          if (custPhotoHint) custPhotoHint.textContent = `已加载自选照片：${file.name}（点击下方生成实时预览）`;
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function fetchCardTemplateHtml(url) {
    if (!isSafeCardUrl(url)) throw new Error("Invalid card template URL");
    if (templateCache.has(url)) return templateCache.get(url);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const html = await res.text();
    templateCache.set(url, html);
    return html;
  }

  function buildEffectsConfig() {
    const fx = {};
    if (effSnow && effSnow.checked) fx.snow = { count: 28 };
    if (effHearts && effHearts.checked) fx.hearts = true;
    if (effStars && effStars.checked) fx.shootingStars = true;
    if (effSparkle && effSparkle.checked) fx.sparkle = { count: 14 };
    return fx;
  }

  async function renderLiveCustomPreview() {
    if (!stageFrame || !custTemplate) return;
    const baseUrl = custTemplate.value;
    if (btnLivePreview) {
      btnLivePreview.disabled = true;
      btnLivePreview.textContent = "正在渲染你的专属 3D 贺卡…";
    }
    try {
      const rawHtml = await fetchCardTemplateHtml(baseUrl);
      const re = /(<script id="card-data" type="application\/json">)([\s\S]*?)(<\/script>)/;
      const match = rawHtml.match(re);
      if (!match) throw new Error("Template card-data tag not found");

      const data = JSON.parse(match[2]);
      const card = Array.isArray(data.cards) && data.cards[0] ? data.cards[0] : data;

      card.message = (custMessage ? custMessage.value : "").trim() || "祝你平安喜乐，万事胜意。";
      const sig = (custSignature ? custSignature.value : "").trim() || "ESMORANG";
      card.signature = ["Made with care by", sig];

      const foilCol = custFoil ? custFoil.value : "gold";
      if (uploadedPhotoDataUrl) {
        card.image = uploadedPhotoDataUrl;
        card.finish = "print";
        card.foil = { colour: foilCol, on: "none", border: true };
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

      // Escape closing script tags safely inside JSON
      const safeJson = JSON.stringify(data).replace(/<\/script>/gi, "<\\/script>");
      const patchedHtml = rawHtml.replace(re, () => `${match[1]}${safeJson}${match[3]}`);

      stageFrame.srcdoc = patchedHtml;
      if (stageLabel) {
        const modeDesc = uploadedPhotoDataUrl ? `自选照片（${uploadedPhotoName}）` : custTemplate.options[custTemplate.selectedIndex].text;
        stageLabel.textContent = `实时定制预览 · ${modeDesc} · 点卡片翻开看你的祝福语`;
      }
      if (switcher) {
        switcher.querySelectorAll(".tab-btn").forEach((el) => {
          el.classList.remove("is-active");
          el.setAttribute("aria-selected", "false");
        });
      }
      showToast("专属 3D 贺卡已生成！轻点左侧卡片翻开看内页");
    } catch {
      showToast("本地 file:// 打开受限，请通过网址访问使用实时定制台");
    } finally {
      if (btnLivePreview) {
        btnLivePreview.disabled = false;
        btnLivePreview.textContent = "立即生成我的 3D 预览";
      }
    }
  }

  if (custForm) {
    custForm.addEventListener("submit", (e) => {
      e.preventDefault();
      renderLiveCustomPreview();
    });
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      showToast(successMsg);
    }
  }

  if (btnSyncOrder && orderTextEl) {
    btnSyncOrder.addEventListener("click", () => {
      const themeName = uploadedPhotoDataUrl
        ? `自定义照片封面（${uploadedPhotoName}）`
        : (custTemplate ? custTemplate.options[custTemplate.selectedIndex].text : "雪夜复古烫金");
      const foilName = custFoil ? custFoil.options[custFoil.selectedIndex].text : "经典烫金";
      const fxList = [];
      if (effSnow && effSnow.checked) fxList.push("飘雪");
      if (effHearts && effHearts.checked) fxList.push("飘心");
      if (effStars && effStars.checked) fxList.push("流星");
      if (effSparkle && effSparkle.checked) fxList.push("烫金星芒");
      const tier = uploadedPhotoDataUrl ? "39.9 照片与插画精修款" : "19.9 专属祝福定制款";
      const msg = (custMessage ? custMessage.value : "").trim();
      const sig = (custSignature ? custSignature.value : "").trim() || "ESMORANG";

      const composed = `【3D 贺卡定制】
档位：${tier}
封面：${themeName}
烫金色系：${foilName}
动态特效：${fxList.length ? fxList.join(" + ") : "无"}
背面署名：${sig}
内页祝福语：
${msg}`;

      orderTextEl.textContent = composed;
      copyText(composed, "已同步当前配置并复制，扫码发给 ESMORANG 即可出正式链接");
      const pricingEl = document.getElementById("pricing");
      if (pricingEl) pricingEl.scrollIntoView({ behavior: "smooth" });
    });
  }

  if (copyOrderBtn && orderTextEl) {
    copyOrderBtn.addEventListener("click", () => {
      copyText(orderTextEl.textContent.trim(), "下单模板已复制，直接粘贴发给 ESMORANG 即可");
    });
  }

  // 动态加载由 card-studio/build_cards.py 自动生成的贺卡清单
  async function syncCatalogFromManifest() {
    try {
      const res = await fetch("cards/manifest.json", { cache: "no-store" });
      if (!res.ok) return;
      const manifest = await res.json();
      if (!Array.isArray(manifest.items) || manifest.items.length === 0) return;

      const validItems = manifest.items.filter((item) => item && isSafeCardUrl(item.standaloneUrl));
      if (validItems.length === 0) return;
      const safeShowcaseUrl = isSafeCardUrl(manifest.showcaseUrl) ? manifest.showcaseUrl : "cards/showcase.html";

      if (switcher) {
        switcher.innerHTML = "";
        const allBtn = document.createElement("button");
        allBtn.type = "button";
        allBtn.className = "tab-btn is-active";
        allBtn.dataset.cardSrc = safeShowcaseUrl;
        allBtn.dataset.standalone = safeShowcaseUrl;
        allBtn.setAttribute("role", "tab");
        allBtn.setAttribute("aria-selected", "true");
        allBtn.textContent = "全部样品合集";
        switcher.appendChild(allBtn);

        validItems.forEach((item) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "tab-btn";
          b.dataset.cardSrc = item.standaloneUrl;
          b.dataset.standalone = item.standaloneUrl;
          b.setAttribute("role", "tab");
          b.setAttribute("aria-selected", "false");
          b.textContent = item.name;
          switcher.appendChild(b);
        });
      }

      if (custTemplate) {
        custTemplate.innerHTML = validItems
          .map(
            (item) =>
              `<option value="${escapeHtml(item.standaloneUrl)}">${escapeHtml(item.name)}${
                item.occasion ? `（${escapeHtml(item.occasion)}）` : ""
              }</option>`
          )
          .join("");
      }

      if (catalogEl) {
        catalogEl.innerHTML = validItems
          .map(
            (item) => `
          <article class="catalog-row">
            <div class="catalog-info">
              <h3>${escapeHtml(item.name)}${item.occasion ? ` · ${escapeHtml(item.occasion)}` : ""}</h3>
              <p>${escapeHtml(item.summary || "")}</p>
            </div>
            <div class="catalog-meta">
              ${item.finishLabel ? `<span class="meta-tag">${escapeHtml(item.finishLabel)}</span>` : ""}
              <a class="text-link" href="${escapeHtml(item.standaloneUrl)}" target="_blank" rel="noopener noreferrer">打开单卡链接</a>
            </div>
          </article>`
          )
          .join("");
      }
    } catch {
      // file:// 本地直接打开时 fetch 可能受限，静默保留静态降级内容
    }
  }

  syncCatalogFromManifest();
})();

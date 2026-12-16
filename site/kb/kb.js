(() => {
  const ui = window.ESMORANG_UI || {
    showToast: () => {},
    copyText: async () => {},
  };

  // 1. Category filter & live keyword search on /kb/
  const filterBar = document.getElementById("kb-filter-bar");
  const searchInput = document.getElementById("kb-search-input");
  const kbGrid = document.getElementById("kb-grid");
  const emptyState = document.getElementById("kb-empty-state");
  let activeCat = "all";

  function applyFilter() {
    if (!kbGrid) return;
    const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const cards = kbGrid.querySelectorAll(".kb-card");
    let visible = 0;
    cards.forEach((card) => {
      const cat = card.dataset.kbCategory || "";
      const hay = card.dataset.kbSearch || "";
      const catMatch = activeCat === "all" || cat === activeCat;
      const queryMatch = !query || hay.includes(query);
      const show = catMatch && queryMatch;
      card.hidden = !show;
      if (show) visible += 1;
    });
    if (emptyState) emptyState.hidden = visible > 0;
  }

  if (filterBar) {
    filterBar.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-kb-cat]");
      if (!btn) return;
      activeCat = btn.dataset.kbCat || "all";
      filterBar.querySelectorAll("[data-kb-cat]").forEach((b) => {
        b.classList.toggle("is-active", b === btn);
      });
      applyFilter();
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", applyFilter);
  }

  // 2. Code block one-click copy on article pages
  document.querySelectorAll(".btn-copy-code").forEach((btn) => {
    btn.addEventListener("click", () => {
      const wrap = btn.closest(".code-block-wrap");
      const code = wrap ? wrap.querySelector("pre code") : null;
      if (!code) return;
      ui.copyText(code.textContent || "", "代码已复制到剪贴板");
    });
  });

  // 2.5 Defensive mobile table data-label fallback for any hand-written tables
  document.querySelectorAll(".kb-prose table").forEach((table) => {
    const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
      (th.textContent || "").trim()
    );
    if (!headers.length) return;
    table.querySelectorAll("tbody tr").forEach((tr) => {
      Array.from(tr.children).forEach((td, idx) => {
        if (td.tagName === "TD" && !td.hasAttribute("data-label") && headers[idx]) {
          td.setAttribute("data-label", headers[idx]);
        }
      });
    });
  });

  // 3. Image click-to-zoom Lightbox on KB article pages
  const zoomImages = Array.from(
    document.querySelectorAll(".kb-prose .kb-figure:not(.kb-figure-icon) img")
  );

  function isSafeLightboxSrc(src) {
    if (typeof src !== "string" || !src.trim()) return false;
    try {
      const parsed = new URL(src, window.location.origin);
      return parsed.origin === window.location.origin || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  if (zoomImages.length > 0) {
    const overlay = document.createElement("div");
    overlay.id = "kb-lightbox";
    overlay.className = "kb-lightbox";
    overlay.hidden = true;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "图片放大预览");

    const topbar = document.createElement("div");
    topbar.className = "kb-lightbox-topbar";

    const counterEl = document.createElement("span");
    counterEl.className = "kb-lightbox-counter";

    const actionsEl = document.createElement("div");
    actionsEl.className = "kb-lightbox-actions";

    const btnZoom = document.createElement("button");
    btnZoom.type = "button";
    btnZoom.className = "kb-lightbox-btn";
    btnZoom.textContent = "原图尺寸";

    const btnClose = document.createElement("button");
    btnClose.type = "button";
    btnClose.className = "kb-lightbox-btn kb-lightbox-close";
    btnClose.setAttribute("aria-label", "关闭放大预览");
    btnClose.textContent = "× 关闭";

    actionsEl.append(btnZoom, btnClose);
    topbar.append(counterEl, actionsEl);

    const stage = document.createElement("div");
    stage.className = "kb-lightbox-stage";

    const btnPrev = document.createElement("button");
    btnPrev.type = "button";
    btnPrev.className = "kb-lightbox-nav kb-lightbox-prev";
    btnPrev.setAttribute("aria-label", "上一张图片");
    btnPrev.textContent = "‹";

    const imgWrap = document.createElement("div");
    imgWrap.className = "kb-lightbox-img-wrap";

    const lbImg = document.createElement("img");
    lbImg.className = "kb-lightbox-img";
    lbImg.alt = "";
    imgWrap.appendChild(lbImg);

    const btnNext = document.createElement("button");
    btnNext.type = "button";
    btnNext.className = "kb-lightbox-nav kb-lightbox-next";
    btnNext.setAttribute("aria-label", "下一张图片");
    btnNext.textContent = "›";

    stage.append(btnPrev, imgWrap, btnNext);

    const captionEl = document.createElement("p");
    captionEl.className = "kb-lightbox-caption";

    overlay.append(topbar, stage, captionEl);
    document.body.appendChild(overlay);

    let currentIdx = -1;
    let zoomed = false;
    let lastTriggerEl = null;

    function applyZoomState() {
      overlay.classList.toggle("is-zoomed", zoomed);
      btnZoom.textContent = zoomed ? "适应屏幕" : "原图尺寸";
      btnZoom.setAttribute("aria-pressed", zoomed ? "true" : "false");
    }

    function showAt(idx) {
      if (idx < 0 || idx >= zoomImages.length) return;
      const target = zoomImages[idx];
      const src = target.currentSrc || target.getAttribute("src") || "";
      if (!isSafeLightboxSrc(src)) return;
      currentIdx = idx;
      zoomed = false;
      applyZoomState();
      lbImg.src = src;
      lbImg.alt = target.alt || "教程配图预览";
      captionEl.textContent = target.alt || "";
      captionEl.hidden = !target.alt;
      counterEl.textContent = `${idx + 1} / ${zoomImages.length}`;
      const multi = zoomImages.length > 1;
      btnPrev.hidden = !multi;
      btnNext.hidden = !multi;
      btnPrev.disabled = idx === 0;
      btnNext.disabled = idx === zoomImages.length - 1;
      imgWrap.scrollTop = 0;
      imgWrap.scrollLeft = 0;
    }

    function openLightbox(idx, trigger) {
      lastTriggerEl = trigger || null;
      showAt(idx);
      overlay.hidden = false;
      document.body.classList.add("kb-lightbox-open");
      btnClose.focus();
    }

    function closeLightbox() {
      if (overlay.hidden) return;
      overlay.hidden = true;
      document.body.classList.remove("kb-lightbox-open");
      zoomed = false;
      applyZoomState();
      if (lastTriggerEl && typeof lastTriggerEl.focus === "function") {
        lastTriggerEl.focus();
      }
      lastTriggerEl = null;
    }

    zoomImages.forEach((img, idx) => {
      img.classList.add("kb-zoomable");
      if (!img.hasAttribute("tabindex")) img.setAttribute("tabindex", "0");
      img.addEventListener("click", () => openLightbox(idx, img));
      img.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openLightbox(idx, img);
        }
      });
    });

    btnZoom.addEventListener("click", () => {
      zoomed = !zoomed;
      applyZoomState();
    });
    lbImg.addEventListener("click", (e) => {
      e.stopPropagation();
      zoomed = !zoomed;
      applyZoomState();
    });
    btnClose.addEventListener("click", closeLightbox);
    btnPrev.addEventListener("click", (e) => {
      e.stopPropagation();
      if (currentIdx > 0) showAt(currentIdx - 1);
    });
    btnNext.addEventListener("click", (e) => {
      e.stopPropagation();
      if (currentIdx < zoomImages.length - 1) showAt(currentIdx + 1);
    });
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay || e.target === stage || e.target === imgWrap) {
        closeLightbox();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (overlay.hidden) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeLightbox();
      } else if (e.key === "ArrowLeft" && currentIdx > 0) {
        e.preventDefault();
        showAt(currentIdx - 1);
      } else if (e.key === "ArrowRight" && currentIdx < zoomImages.length - 1) {
        e.preventDefault();
        showAt(currentIdx + 1);
      }
    });
  }
})();

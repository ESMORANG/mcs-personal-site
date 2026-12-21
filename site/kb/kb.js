(() => {
  const ui = window.ESMORANG_UI || {
    showToast: () => {},
    copyText: async () => {},
  };

  const KB_VIEWS_API = "https://kb-api.esmorang.dev";
  const CLIENT_COOLDOWN_MS = 6 * 60 * 60 * 1000;
  const REQUIRED_VISIBLE_DWELL_MS = 3000;

  // 1. Category filter & live full-text keyword search on /kb/
  const filterBar = document.getElementById("kb-filter-bar");
  const searchInput = document.getElementById("kb-search-input");
  const kbGrid = document.getElementById("kb-grid");
  const emptyState = document.getElementById("kb-empty-state");
  let activeCat = "all";
  let fullTextBySlug = null;
  let fullTextLoading = false;

  async function ensureFullTextIndex() {
    if (fullTextBySlug || fullTextLoading) return fullTextBySlug;
    const engine = window.ESMORANG_SEARCH;
    if (!engine || typeof engine.loadIndex !== "function") return null;
    fullTextLoading = true;
    try {
      const posts = await engine.loadIndex();
      if (Array.isArray(posts) && posts.length > 0) {
        fullTextBySlug = new Map(posts.map((p) => [p.slug, p]));
        applyFilter();
      }
    } finally {
      fullTextLoading = false;
    }
    return fullTextBySlug;
  }

  function applyFilter() {
    if (!kbGrid) return;
    const rawQuery = searchInput ? searchInput.value : "";
    const query = rawQuery.trim().toLowerCase();
    const engine = window.ESMORANG_SEARCH;
    const tokens = engine ? engine.tokenizeQuery(rawQuery) : query ? query.split(/\s+/).filter(Boolean) : [];
    const cards = Array.from(kbGrid.querySelectorAll(".kb-card"));

    if (query && !fullTextBySlug && !fullTextLoading) {
      ensureFullTextIndex();
    }

    let visible = 0;
    cards.forEach((card) => {
      const cat = card.dataset.kbCategory || "";
      const slug = card.dataset.kbSlug || "";
      const fallbackHay = card.dataset.kbSearch || "";
      const snippetEl = card.querySelector(".kb-match-snippet");
      const catMatch = activeCat === "all" || cat === activeCat;

      let queryMatch = true;
      let bodySnippet = "";

      if (tokens.length > 0) {
        const indexed = fullTextBySlug ? fullTextBySlug.get(slug) : null;
        if (indexed && engine) {
          const hits = engine.searchPosts([indexed], rawQuery);
          if (hits.length > 0) {
            queryMatch = true;
            if (hits[0].matchedInBody) {
              bodySnippet = hits[0].snippet;
            }
          } else {
            queryMatch = false;
          }
        } else {
          queryMatch = tokens.every((tok) => fallbackHay.includes(tok));
        }
      }

      if (snippetEl) {
        snippetEl.textContent = "";
        if (queryMatch && bodySnippet && engine) {
          snippetEl.appendChild(engine.buildHighlightedFragment(bodySnippet, tokens));
          snippetEl.hidden = false;
        } else {
          snippetEl.hidden = true;
        }
      }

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
    searchInput.addEventListener("focus", () => {
      ensureFullTextIndex();
    });
    searchInput.addEventListener("input", applyFilter);
    const initialQ = new URLSearchParams(window.location.search).get("q");
    if (initialQ) {
      searchInput.value = initialQ;
      ensureFullTextIndex();
      applyFilter();
    }
  }

  // 2. Real View Counts & Popular Ranking (kb-api.esmorang.dev)
  function formatViews(count) {
    const n = Number(count);
    if (!Number.isFinite(n) || n < 0) return "";
    return `${n.toLocaleString("zh-CN")} 阅读`;
  }

  function renderPopularList(popularEntries) {
    const popularList = document.getElementById("kb-popular-list");
    if (!popularList || !kbGrid || !Array.isArray(popularEntries)) return;

    const cardMetaBySlug = new Map();
    kbGrid.querySelectorAll(".kb-card").forEach((card, orderIdx) => {
      const slug = card.dataset.kbSlug || "";
      const link = card.querySelector("h2 a");
      if (slug && link) {
        cardMetaBySlug.set(slug, {
          slug,
          title: (link.textContent || "").trim(),
          url: link.getAttribute("href") || `/kb/${slug}.html`,
          orderIdx,
        });
      }
    });

    const ranked = popularEntries
      .filter((item) => item && typeof item.slug === "string" && cardMetaBySlug.has(item.slug))
      .map((item) => ({
        ...cardMetaBySlug.get(item.slug),
        views: Math.max(0, Number(item.views) || 0),
      }))
      .sort((a, b) => b.views - a.views || a.orderIdx - b.orderIdx)
      .slice(0, 5);

    if (ranked.length === 0) return;

    popularList.textContent = "";
    ranked.forEach((item, idx) => {
      const li = document.createElement("li");
      li.className = "kb-popular-item";
      li.dataset.kbPopSlug = item.slug;

      const rankEl = document.createElement("span");
      rankEl.className = idx < 3 ? "kb-popular-rank is-top" : "kb-popular-rank";
      rankEl.textContent = String(idx + 1).padStart(2, "0");

      const a = document.createElement("a");
      a.className = "kb-popular-link";
      a.href = item.url;
      a.textContent = item.title;

      const viewsEl = document.createElement("span");
      viewsEl.className = "kb-popular-views";
      viewsEl.dataset.kbPopViews = item.slug;
      viewsEl.textContent = formatViews(item.views);

      li.append(rankEl, a, viewsEl);
      popularList.appendChild(li);
    });
  }

  async function initKbListViews() {
    if (!kbGrid) return;
    try {
      const res = await fetch(`${KB_VIEWS_API}/api/views`, {
        method: "GET",
        mode: "cors",
      });
      if (!res.ok) return;
      const data = await res.json();
      if (!data || !data.ok || !data.views) return;

      document.querySelectorAll("[data-kb-views]").forEach((badge) => {
        const slug = badge.getAttribute("data-kb-views") || "";
        if (Object.prototype.hasOwnProperty.call(data.views, slug)) {
          badge.textContent = formatViews(data.views[slug]);
          badge.hidden = false;
        }
      });

      if (Array.isArray(data.popular)) {
        renderPopularList(data.popular);
      }
    } catch {
      // Fail quietly; static KB index remains clean
    }
  }

  function initArticleViewTracking() {
    const mainEl = document.querySelector("main[data-kb-article-slug]");
    const slug = mainEl ? (mainEl.getAttribute("data-kb-article-slug") || "").trim() : "";
    if (!slug) return;

    const viewsEl = document.querySelector(`[data-kb-article-views="${slug}"]`);

    const renderCount = (count) => {
      if (!viewsEl) return;
      const n = Number(count);
      if (!Number.isFinite(n) || n < 0) return;
      viewsEl.textContent = `阅读：${n.toLocaleString("zh-CN")}`;
      viewsEl.hidden = false;
    };

    // Fetch current count immediately for display
    fetch(`${KB_VIEWS_API}/api/views/${encodeURIComponent(slug)}`, {
      method: "GET",
      mode: "cors",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && data.ok) renderCount(data.views);
      })
      .catch(() => {});

    // Skip automated browsers on client side (server enforces independent checks too)
    if (navigator.webdriver === true) return;

    const cooldownKey = `kb_viewed_v1:${slug}`;
    try {
      const lastTs = Number(localStorage.getItem(cooldownKey) || "0");
      if (lastTs > 0 && Date.now() - lastTs < CLIENT_COOLDOWN_MS) {
        return;
      }
    } catch {}

    let visibleAccumMs = 0;
    let visibleSince = document.visibilityState === "visible" ? Date.now() : 0;
    let sent = false;
    let timerId = null;

    const stopTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        timerId = null;
      }
    };

    const sendHit = async () => {
      if (sent) return;
      sent = true;
      stopTimer();
      document.removeEventListener("visibilitychange", onVisibility);

      const dwellMs = visibleAccumMs + (visibleSince ? Date.now() - visibleSince : 0);
      try {
        const res = await fetch(`${KB_VIEWS_API}/api/views/${encodeURIComponent(slug)}`, {
          method: "POST",
          mode: "cors",
          headers: {
            "Content-Type": "application/json",
            "X-KB-View": "1",
          },
          body: JSON.stringify({
            dwellMs: Math.max(REQUIRED_VISIBLE_DWELL_MS, Math.round(dwellMs)),
          }),
        });
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.ok) {
          renderCount(data.views);
          try {
            localStorage.setItem(cooldownKey, String(Date.now()));
          } catch {}
        }
      } catch {
        // Ignore network errors cleanly
      }
    };

    const scheduleCheck = () => {
      stopTimer();
      if (sent || document.visibilityState !== "visible") return;
      const remaining = Math.max(0, REQUIRED_VISIBLE_DWELL_MS - visibleAccumMs);
      timerId = setTimeout(sendHit, remaining);
    };

    const onVisibility = () => {
      if (sent) return;
      if (document.visibilityState === "visible") {
        visibleSince = Date.now();
        scheduleCheck();
      } else {
        if (visibleSince > 0) {
          visibleAccumMs += Date.now() - visibleSince;
          visibleSince = 0;
        }
        stopTimer();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);
    if (document.visibilityState === "visible") {
      scheduleCheck();
    }
  }

  initKbListViews();
  initArticleViewTracking();

  // 3. Giscus Comments (GitHub Discussions) on tutorial article pages
  const commentsSection = document.getElementById("kb-comments");
  const giscusMount = document.getElementById("kb-giscus-mount");
  const commentsFallback = document.getElementById("kb-comments-fallback");

  if (commentsSection && giscusMount) {
    const repo = commentsSection.dataset.giscusRepo || "";
    const repoId = commentsSection.dataset.giscusRepoId || "";
    const category = commentsSection.dataset.giscusCategory || "";
    const categoryId = commentsSection.dataset.giscusCategoryId || "";
    const mapping = commentsSection.dataset.giscusMapping || "specific";
    const term = commentsSection.dataset.giscusTerm || "";
    const theme = commentsSection.dataset.giscusTheme || "light";
    const lang = commentsSection.dataset.giscusLang || "zh-CN";

    let giscusLoaded = false;
    let giscusReady = false;
    let giscusFailed = false;
    let fallbackTimer = null;

    const showCommentsFallback = () => {
      giscusFailed = true;
      giscusMount.hidden = true;
      if (commentsFallback) commentsFallback.hidden = false;
    };

    window.addEventListener("message", (event) => {
      if (event.origin !== "https://giscus.app") return;
      const payload = event.data && event.data.giscus;
      if (!payload || typeof payload !== "object") return;

      if (typeof payload.error === "string" && payload.error) {
        // "Discussion not found" is normal before the first comment on an article
        if (!payload.error.includes("Discussion not found")) {
          if (fallbackTimer) clearTimeout(fallbackTimer);
          showCommentsFallback();
          return;
        }
      }

      if (payload.resizeHeight && !giscusFailed) {
        giscusReady = true;
        if (fallbackTimer) clearTimeout(fallbackTimer);
        giscusMount.hidden = false;
        if (commentsFallback) commentsFallback.hidden = true;
      }
    });

    const mountGiscus = () => {
      if (giscusLoaded) return;
      giscusLoaded = true;
      if (!repo || !repoId || !categoryId) {
        showCommentsFallback();
        return;
      }

      const script = document.createElement("script");
      script.src = "https://giscus.app/client.js";
      script.async = true;
      script.crossOrigin = "anonymous";
      script.setAttribute("data-repo", repo);
      script.setAttribute("data-repo-id", repoId);
      script.setAttribute("data-category", category);
      script.setAttribute("data-category-id", categoryId);
      script.setAttribute("data-mapping", mapping);
      if (term) script.setAttribute("data-term", term);
      script.setAttribute("data-strict", "1");
      script.setAttribute("data-reactions-enabled", "1");
      script.setAttribute("data-emit-metadata", "0");
      script.setAttribute("data-input-position", "top");
      script.setAttribute("data-theme", theme);
      script.setAttribute("data-lang", lang);
      script.setAttribute("data-loading", "lazy");
      script.addEventListener("error", showCommentsFallback);

      giscusMount.appendChild(script);

      fallbackTimer = setTimeout(() => {
        if (!giscusReady) {
          showCommentsFallback();
        }
      }, 12000);
    };

    if ("IntersectionObserver" in window) {
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer.disconnect();
            mountGiscus();
          }
        },
        { rootMargin: "420px 0px" }
      );
      observer.observe(commentsSection);
    } else {
      mountGiscus();
    }
  }

  // 4. Code block one-click copy on article pages
  document.querySelectorAll(".btn-copy-code").forEach((btn) => {
    btn.addEventListener("click", () => {
      const wrap = btn.closest(".code-block-wrap");
      const code = wrap ? wrap.querySelector("pre code") : null;
      if (!code) return;
      ui.copyText(code.textContent || "", "代码已复制到剪贴板");
    });
  });

  // 4.5 Defensive mobile table data-label fallback for any hand-written tables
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

  // 5. Image click-to-zoom Lightbox on KB article pages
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

(() => {
  // 1. Legacy URL & single-page anchor redirects so old shared URLs never dead-end
  const path = window.location.pathname;
  if (path === "/shop" || path === "/shop/" || path === "/shop/index.html") {
    const target = "/workshop/" + (window.location.search || "") + (window.location.hash || "");
    window.location.replace(target);
    return;
  }
  if (path === "/" || path === "/index.html") {
    const hash = (window.location.hash || "").toLowerCase();
    const redirectMap = {
      "#card-studio": "/workshop/#card-studio",
      "#pricing": "/workshop/",
      "#workshop": "/workshop/",
      "#christmas-tree": "/workshop/christmas-tree/",
      "#kb": "/kb/",
      "#work": "/profile/",
    };
    if (redirectMap[hash]) {
      window.location.replace(redirectMap[hash]);
      return;
    }
  }

  // 2. Graceful QR image fallback without inline onerror handlers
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

  // 3. Shared Toast + Clipboard helper
  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("is-visible"), 2600);
  }

  async function copyText(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg);
    } catch {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      showToast(successMsg);
    }
  }

  window.ESMORANG_UI = { showToast, copyText };

  // 4. Declarative clipboard copy triggers (CSP-safe, no inline handlers)
  document.querySelectorAll("[data-copy-text]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const text = btn.getAttribute("data-copy-text");
      if (!text) return;
      const msg = btn.getAttribute("data-copy-msg") || "已复制到剪贴板";
      copyText(text, msg);
    });
  });

  // 5. Touch & keyboard tap-to-expand for AI shop deck cards (desktop hover stays pure CSS)
  const aiDeckCards = Array.from(document.querySelectorAll(".ai-product-card"));
  if (aiDeckCards.length > 0) {
    const syncExpanded = (targetCard, nextExpanded) => {
      aiDeckCards.forEach((card) => {
        const isOpen = card === targetCard ? nextExpanded : false;
        card.classList.toggle("is-expanded", isOpen);
        const stage = card.querySelector(".ai-deck-stage");
        if (stage) {
          stage.setAttribute("aria-expanded", isOpen ? "true" : "false");
        }
        if (!isOpen && card.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
    };

    const collapseAllCards = () => {
      aiDeckCards.forEach((card) => {
        card.classList.remove("is-expanded");
        const stage = card.querySelector(".ai-deck-stage");
        if (stage) {
          stage.setAttribute("aria-expanded", "false");
        }
        if (card.contains(document.activeElement) && document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
    };

    aiDeckCards.forEach((card) => {
      card.addEventListener("click", (event) => {
        if (event.target.closest("a, button, input, select, textarea")) return;
        const willExpand = !card.classList.contains("is-expanded");
        syncExpanded(card, willExpand);
      });

      const stage = card.querySelector(".ai-deck-stage");
      if (stage) {
        stage.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            const willExpand = !card.classList.contains("is-expanded");
            syncExpanded(card, willExpand);
          }
        });
      }
    });

    const handleOutsideCollapse = (event) => {
      if (!event.target.closest(".ai-product-card")) {
        collapseAllCards();
      }
    };
    document.addEventListener("click", handleOutsideCollapse);
    document.addEventListener("pointerdown", handleOutsideCollapse, { passive: true });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        collapseAllCards();
      }
    });
  }

  // 6. Shared Full-Text Tutorial Search Engine + Site-Wide Search Modal
  let searchIndexPromise = null;

  function loadSearchIndex() {
    if (!searchIndexPromise) {
      searchIndexPromise = fetch("/kb/search-index.json", {
        credentials: "same-origin",
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json();
        })
        .then((data) => {
          const posts = Array.isArray(data && data.posts) ? data.posts : [];
          return posts.map((p) => {
            const title = String(p.title || "");
            const summary = String(p.summary || "");
            const category = String(p.category || "");
            const tags = Array.isArray(p.tags) ? p.tags.map(String) : [];
            const headings = Array.isArray(p.headings) ? p.headings.map(String) : [];
            const body = String(p.body || "");
            return {
              slug: String(p.slug || ""),
              title,
              summary,
              category,
              tags,
              headings,
              date: String(p.date || ""),
              url: String(p.url || ""),
              body,
              _titleL: title.toLowerCase(),
              _summaryL: summary.toLowerCase(),
              _catL: category.toLowerCase(),
              _tagsL: tags.join(" ").toLowerCase(),
              _headingsL: headings.join(" ").toLowerCase(),
              _bodyL: body.toLowerCase(),
            };
          });
        })
        .catch(() => {
          searchIndexPromise = null;
          return [];
        });
    }
    return searchIndexPromise;
  }

  function tokenizeQuery(rawQuery) {
    return String(rawQuery || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 6);
  }

  function extractSnippet(text, tokens, maxLen = 116) {
    if (!text) return "";
    const lower = text.toLowerCase();
    let bestIdx = -1;
    for (const tok of tokens) {
      const idx = lower.indexOf(tok);
      if (idx !== -1 && (bestIdx === -1 || idx < bestIdx)) {
        bestIdx = idx;
      }
    }
    if (bestIdx === -1) {
      return text.length > maxLen ? `${text.slice(0, maxLen).trim()}…` : text;
    }
    const lead = Math.max(0, bestIdx - 32);
    const tail = Math.min(text.length, lead + maxLen);
    const prefix = lead > 0 ? "…" : "";
    const suffix = tail < text.length ? "…" : "";
    return `${prefix}${text.slice(lead, tail).trim()}${suffix}`;
  }

  function buildHighlightedFragment(text, tokens) {
    const frag = document.createDocumentFragment();
    const source = String(text || "");
    if (!source || !tokens || tokens.length === 0) {
      frag.appendChild(document.createTextNode(source));
      return frag;
    }
    const lower = source.toLowerCase();
    const ranges = [];
    for (const tok of tokens) {
      if (!tok) continue;
      let start = 0;
      while (start < lower.length) {
        const idx = lower.indexOf(tok, start);
        if (idx === -1) break;
        ranges.push([idx, idx + tok.length]);
        start = idx + tok.length;
      }
    }
    if (ranges.length === 0) {
      frag.appendChild(document.createTextNode(source));
      return frag;
    }
    ranges.sort((a, b) => a[0] - b[0] || b[1] - a[1]);
    const merged = [];
    for (const [s, e] of ranges) {
      if (merged.length === 0 || s > merged[merged.length - 1][1]) {
        merged.push([s, e]);
      } else if (e > merged[merged.length - 1][1]) {
        merged[merged.length - 1][1] = e;
      }
    }
    let cursor = 0;
    for (const [s, e] of merged) {
      if (s > cursor) {
        frag.appendChild(document.createTextNode(source.slice(cursor, s)));
      }
      const mark = document.createElement("mark");
      mark.className = "search-hl";
      mark.textContent = source.slice(s, e);
      frag.appendChild(mark);
      cursor = e;
    }
    if (cursor < source.length) {
      frag.appendChild(document.createTextNode(source.slice(cursor)));
    }
    return frag;
  }

  function searchPosts(posts, rawQuery) {
    const tokens = tokenizeQuery(rawQuery);
    const joined = tokens.join(" ");
    if (tokens.length === 0) {
      return posts.map((post) => ({
        post,
        score: 0,
        snippet: post.summary,
        matchedInBody: false,
        tokens: [],
      }));
    }

    const results = [];
    for (const post of posts) {
      let score = 0;
      let allMatched = true;
      let matchedInBody = false;

      for (const tok of tokens) {
        const inTitle = post._titleL.includes(tok);
        const inHeadings = post._headingsL.includes(tok);
        const inTags = post._tagsL.includes(tok) || post._catL.includes(tok);
        const inSummary = post._summaryL.includes(tok);
        const inBody = post._bodyL.includes(tok);

        if (!inTitle && !inHeadings && !inTags && !inSummary && !inBody) {
          allMatched = false;
          break;
        }
        if (inTitle) score += 45;
        if (inHeadings) score += 26;
        if (inTags) score += 20;
        if (inSummary) score += 16;
        if (inBody) {
          score += 9;
          matchedInBody = true;
        }
      }

      if (!allMatched) continue;
      if (joined && post._titleL.includes(joined)) score += 60;
      else if (joined && post._bodyL.includes(joined)) score += 14;

      const bodyHit = tokens.some((tok) => post._bodyL.includes(tok));
      const summaryHit = tokens.some((tok) => post._summaryL.includes(tok));
      const snippetSource = bodyHit && !summaryHit ? post.body : summaryHit ? post.summary : post.body || post.summary;
      const snippet = extractSnippet(snippetSource, tokens);

      results.push({
        post,
        score,
        snippet,
        matchedInBody: bodyHit && !summaryHit,
        tokens,
      });
    }

    results.sort((a, b) => b.score - a.score || b.post.date.localeCompare(a.post.date));
    return results;
  }

  function isSafeInternalUrl(rawUrl) {
    return typeof rawUrl === "string" && rawUrl.startsWith("/") && !rawUrl.startsWith("//");
  }

  window.ESMORANG_SEARCH = {
    loadIndex: loadSearchIndex,
    tokenizeQuery,
    searchPosts,
    buildHighlightedFragment,
  };

  // Mount Site-Wide Search Modal when header trigger exists
  const searchTriggers = Array.from(document.querySelectorAll("[data-site-search-open]"));
  if (searchTriggers.length > 0) {
    const backdrop = document.createElement("div");
    backdrop.id = "site-search-modal";
    backdrop.className = "site-search-modal";
    backdrop.hidden = true;
    backdrop.setAttribute("role", "dialog");
    backdrop.setAttribute("aria-modal", "true");
    backdrop.setAttribute("aria-label", "站内搜索教程");

    const panel = document.createElement("div");
    panel.className = "site-search-panel";

    const head = document.createElement("div");
    head.className = "site-search-head";

    const input = document.createElement("input");
    input.id = "site-search-input";
    input.type = "search";
    input.className = "site-search-input";
    input.placeholder = "搜索教程标题或正文关键词…";
    input.setAttribute("aria-label", "搜索教程标题和正文");
    input.setAttribute("autocomplete", "off");

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "site-search-close";
    closeBtn.setAttribute("aria-label", "关闭搜索");
    closeBtn.textContent = "Esc";

    head.append(input, closeBtn);

    const resultsList = document.createElement("ul");
    resultsList.id = "site-search-results";
    resultsList.className = "site-search-results";
    resultsList.setAttribute("role", "listbox");

    const emptyMsg = document.createElement("p");
    emptyMsg.className = "site-search-empty";
    emptyMsg.hidden = true;
    emptyMsg.textContent = "没有匹配到相关教程，换个关键词试试。";

    panel.append(head, resultsList, emptyMsg);
    backdrop.appendChild(panel);
    document.body.appendChild(backdrop);

    let cachedPosts = null;
    let activeIdx = -1;
    let lastFocusedEl = null;

    function setActiveResult(nextIdx) {
      const items = Array.from(resultsList.querySelectorAll(".site-search-item"));
      if (items.length === 0) {
        activeIdx = -1;
        return;
      }
      activeIdx = ((nextIdx % items.length) + items.length) % items.length;
      items.forEach((item, idx) => {
        const isCurrent = idx === activeIdx;
        item.classList.toggle("is-active", isCurrent);
        item.setAttribute("aria-selected", isCurrent ? "true" : "false");
        if (isCurrent) {
          item.scrollIntoView({ block: "nearest" });
        }
      });
    }

    function renderModalResults(rawQuery) {
      if (!cachedPosts) return;
      const matches = searchPosts(cachedPosts, rawQuery);
      resultsList.textContent = "";
      activeIdx = -1;

      if (matches.length === 0) {
        emptyMsg.hidden = false;
        return;
      }
      emptyMsg.hidden = true;

      let renderedIdx = 0;
      matches.forEach((entry) => {
        const { post, snippet, tokens } = entry;
        if (!isSafeInternalUrl(post.url)) return;
        const itemIdx = renderedIdx++;

        const li = document.createElement("li");
        li.className = "site-search-item";
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", itemIdx === 0 ? "true" : "false");

        const link = document.createElement("a");
        link.className = "site-search-link";
        link.href = post.url;

        const topRow = document.createElement("div");
        topRow.className = "site-search-item-top";

        const titleEl = document.createElement("span");
        titleEl.className = "site-search-item-title";
        titleEl.appendChild(buildHighlightedFragment(post.title, tokens));

        const catEl = document.createElement("span");
        catEl.className = "kb-cat-badge";
        catEl.textContent = post.category;

        topRow.append(titleEl, catEl);

        const snippetEl = document.createElement("p");
        snippetEl.className = "site-search-item-snippet";
        snippetEl.appendChild(buildHighlightedFragment(snippet, tokens));

        link.append(topRow, snippetEl);
        li.appendChild(link);
        li.addEventListener("mouseenter", () => setActiveResult(itemIdx));
        resultsList.appendChild(li);
      });

      if (resultsList.children.length > 0) {
        setActiveResult(0);
      }
    }

    async function openModal(trigger) {
      lastFocusedEl = trigger || document.activeElement;
      backdrop.hidden = false;
      document.body.classList.add("site-search-open");
      input.focus();
      input.select();

      if (!cachedPosts) {
        resultsList.textContent = "";
        emptyMsg.hidden = true;
        cachedPosts = await loadSearchIndex();
      }
      renderModalResults(input.value);
    }

    function closeModal() {
      if (backdrop.hidden) return;
      backdrop.hidden = true;
      document.body.classList.remove("site-search-open");
      if (lastFocusedEl && typeof lastFocusedEl.focus === "function") {
        lastFocusedEl.focus();
      }
      lastFocusedEl = null;
    }

    searchTriggers.forEach((btn) => {
      btn.addEventListener("click", () => openModal(btn));
    });

    closeBtn.addEventListener("click", closeModal);
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeModal();
    });

    input.addEventListener("input", () => {
      renderModalResults(input.value);
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveResult(activeIdx + 1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveResult(activeIdx - 1);
      } else if (event.key === "Enter" && activeIdx >= 0) {
        const activeLink = resultsList.querySelector(".site-search-item.is-active .site-search-link");
        if (activeLink) {
          event.preventDefault();
          window.location.assign(activeLink.getAttribute("href") || "/kb/");
        }
      }
    });

    document.addEventListener("keydown", (event) => {
      if (!backdrop.hidden && event.key === "Escape") {
        event.preventDefault();
        closeModal();
        return;
      }

      const isCmdK = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k";
      if (isCmdK) {
        event.preventDefault();
        if (backdrop.hidden) openModal(document.activeElement);
        else closeModal();
        return;
      }

      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        backdrop.hidden
      ) {
        const target = event.target;
        const isTyping =
          target instanceof HTMLElement &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable);
        if (!isTyping) {
          event.preventDefault();
          openModal(searchTriggers[0]);
        }
      }
    });
  }
})();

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
})();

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
})();

// intentional syntax break for PR BLOCKED verification
const broken = ;

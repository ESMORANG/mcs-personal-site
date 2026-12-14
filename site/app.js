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
})();

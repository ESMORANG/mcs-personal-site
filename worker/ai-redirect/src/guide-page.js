import { SHARED_STYLES } from "./styles.js";

const BRAND_MARK_SVG = `<svg width="26" height="26" viewBox="0 0 100 100" fill="none" aria-hidden="true">
  <defs>
    <path id="esmoMarkGuide" d="M 33 43 C 44 43.8 55 43.5 64 42 C 73 40.4 75 30 69 22.5 C 63.5 15.8 52.5 17 52 28 C 51.5 39.5 53 52 51 63.5 C 48.5 76.5 36.5 83.5 25.5 80 C 16.5 77 16 64 25.5 60.2 C 36 56 46.5 63.2 58.5 69.2 C 68.5 74.2 77.5 78.2 86.5 78.5" />
  </defs>
  <use href="#esmoMarkGuide" transform="translate(-2.2, -1.1)" stroke="currentColor" stroke-width="13.8" stroke-linecap="round" stroke-linejoin="round" opacity="0.22" />
  <use href="#esmoMarkGuide" transform="translate(-1.0, -0.4)" stroke="currentColor" stroke-width="9.0" stroke-linecap="round" stroke-linejoin="round" opacity="0.45" />
  <use href="#esmoMarkGuide" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" />
</svg>`;

const THEME_ICON_SVG = `<svg width="15" height="15" viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.4"/><path d="M8 2a6 6 0 0 1 0 12V2z" fill="currentColor"/></svg>`;

const FAVICON_DATA_URI = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Crect width='64' height='64' rx='14' fill='%23F6F5F0' stroke='%23DEDCD3' stroke-width='2'/%3E%3Ctext x='50%25' y='54%25' text-anchor='middle' dominant-baseline='middle' font-family='Georgia,serif' font-size='34' font-weight='700' fill='%231E4D8C'%3EE%3C/text%3E%3C/svg%3E";

function escapeHtmlAttr(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function renderGuidePage({ shopUrl = "https://esmorang.dev/workshop/gemini-3m/", cspNonce = "" } = {}) {
  const safeShopUrl = escapeHtmlAttr(shopUrl);
  const nonceAttr = cspNonce ? ` nonce="${escapeHtmlAttr(cspNonce)}"` : "";
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Gemini 3个月会员代开图文教程 | ESMORANG AI</title>
  <meta name="description" content="Gemini Pro 3个月（sub3）会员代开前准备、关闭付款资料、获取 32 位 2FA 密钥或 8 位备用码以及常见报错排查指南。" />
  <meta name="robots" content="noindex, nofollow" />
  <link rel="icon" type="image/svg+xml" href="${FAVICON_DATA_URI}" />
  <style>${SHARED_STYLES}</style>
  <script${nonceAttr}>
    (function () {
      try {
        if (localStorage.getItem("esmo_sub3_theme") === "dark") {
          document.documentElement.setAttribute("data-theme", "dark");
        }
      } catch (e) {}
    })();
  </script>
</head>
<body>
  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" href="/">
        <span class="brand-icon">${BRAND_MARK_SVG}</span>
        <span class="brand-title">Gemini 3个月会员代开教程</span>
      </a>
      <div class="topbar-actions">
        <a class="nav-btn" href="${safeShopUrl}" target="_blank" rel="noopener noreferrer">购买卡密</a>
        <a class="nav-btn nav-btn-cta" href="/">返回兑换页</a>
        <button id="themeToggle" class="nav-btn icon-btn" type="button" aria-label="切换深色/浅色模式" title="切换深色/浅色模式">${THEME_ICON_SVG}</button>
      </div>
    </div>
  </header>

  <main class="guide-container">
    <section class="card">
      <div class="card-bar"></div>
      <div class="guide-section">
        <span class="chip chip-indigo" style="margin-bottom:10px;">Gemini Pro 3个月（sub3）代开指南</span>
        <h1 class="guide-hero-title">4 步完成 Gemini Pro 3 个月激活</h1>
        <p style="margin:0;font-size:14px;line-height:1.65;color:var(--text-secondary);">
          绝大多数失败都是第 1 步或第 2 步未设置好导致，请务必逐项确认完成后再提交。
        </p>
        <div class="guide-steps-nav">
          <a class="guide-step-link" href="#prepare">
            <span class="check-num">1</span>
            <strong style="font-size:14px;">关闭付款资料</strong>
            <span class="helper-muted">未关闭会提示拦截</span>
          </a>
          <a class="guide-step-link" href="#twofa">
            <span class="check-num">2</span>
            <strong style="font-size:14px;">准备 2FA 密钥</strong>
            <span class="helper-muted">或 8 位备用码</span>
          </a>
          <a class="guide-step-link" href="#submit">
            <span class="check-num">3</span>
            <strong style="font-size:14px;">提交代开任务</strong>
            <span class="helper-muted">使用 3 个月专用卡密</span>
          </a>
          <a class="guide-step-link" href="#verify">
            <span class="check-num">4</span>
            <strong style="font-size:14px;">核实订阅到期</strong>
            <span class="helper-muted">Google Play 查看</span>
          </a>
        </div>
      </div>
    </section>

    <section id="prepare" class="card guide-section">
      <div class="guide-head">
        <span class="chip chip-indigo">第 1 步</span>
        <h2>关闭 Google 付款资料 &amp; 退出家庭组</h2>
      </div>
      <ol class="guide-ol">
        <li>
          使用准备开通的 Google 账号登录并打开
          <a href="https://payments.google.com/gp/w/home/settings" target="_blank" rel="noopener noreferrer">payments.google.com 设置页 ↗</a>。
          <img class="guide-img" src="/assets/sub3-guide/01-payment-settings.png" width="640" height="395" alt="Google 付款设置" decoding="async" />
        </li>
        <li>进入「<strong>设置</strong>」，拉到页面最底部，点击「<strong>关闭支付资料</strong>」并按提示确认关闭。</li>
        <li>
          打开 <a href="https://myaccount.google.com/family/details" target="_blank" rel="noopener noreferrer">Google 家庭组管理页 ↗</a>，确保已退出所有家庭群组；如账号之前有过 Google One / Gemini 订阅，需先<strong>完全取消</strong>后再提交。
        </li>
      </ol>
      <div class="guide-note" style="background:var(--amber-soft);border:1px solid var(--amber-border);color:var(--amber-text);">
        <strong>以下账号类型无法开通：</strong>
        已通过 <strong>Jio</strong> 订阅过的账号（会提示「已在 Jio 订阅，无法订阅」），以及<strong>组织 / 企业 / 教育账号</strong>（Google Workspace）。请更换普通个人 Gmail 老号。
      </div>
    </section>

    <section id="twofa" class="card guide-section">
      <div class="guide-head">
        <span class="chip chip-indigo">第 2 步</span>
        <h2>准备 2FA 密钥（或 8 位备用码）</h2>
      </div>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.7;color:var(--text-secondary);">
        2FA 密钥是一串 16～32 位的字母数字（例如 <code class="code-pill mono">ABCDEFGHIJKLMNOPQRSTUVWXYZ234567</code>），<strong>不是</strong> 6 位动态数字验证码。也可以使用 Google 的 8 位备用码，多个备用码用 <code class="code-pill mono">/</code> 分隔。
      </p>
      <div class="guide-note" style="background:var(--indigo-soft);border:1px solid var(--indigo-border);color:var(--indigo-text);margin-top:0;margin-bottom:14px;">
        <div><strong>如果是购买的成品号：</strong>发货信息最后一段通常就是 2FA 密钥，直接复制使用，可跳过本步前往 <a href="#submit" style="text-decoration:underline;font-weight:800;">第 3 步</a>。</div>
        <div><strong>如果是自己的账号：</strong>按下面方法 A 重新绑定身份验证器，或使用方法 B 获取备用码。</div>
      </div>

      <h3>方法 A：设置新的身份验证器（推荐）</h3>
      <ol class="guide-ol">
        <li>
          打开 <a href="https://myaccount.google.com/" target="_blank" rel="noopener noreferrer">myaccount.google.com ↗</a>，左侧点击「<strong>安全性与登录</strong>（Security &amp; sign-in）」，再点击「<strong>两步验证</strong>（2-Step Verification）」。
          <img class="guide-img" src="/assets/sub3-guide/02-2sv-entry.png" width="640" height="304" alt="两步验证入口" decoding="async" />
        </li>
        <li>
          点击「<strong>身份验证器</strong>（Authenticator）」。
          <img class="guide-img" src="/assets/sub3-guide/03-authenticator.png" width="640" height="439" alt="选择身份验证器" loading="lazy" />
        </li>
        <li>
          如果已有旧验证器，点击右侧<strong>垃圾桶图标</strong>删掉；没有则跳过。
          <img class="guide-img" src="/assets/sub3-guide/04-delete-old-auth.png" width="640" height="350" alt="删除旧验证器" loading="lazy" />
        </li>
        <li>
          点击「<strong>+ 设置身份验证器</strong>」。
          <img class="guide-img" src="/assets/sub3-guide/05-setup-auth.png" width="640" height="327" alt="设置身份验证器" loading="lazy" />
        </li>
        <li>
          弹出二维码时，点击下方「<strong>无法扫描？</strong>」，页面会显示一串密钥。
          <img class="guide-img" src="/assets/sub3-guide/06-cant-scan.png" width="640" height="327" alt="无法扫描查看密钥" loading="lazy" />
        </li>
        <li>
          用身份验证器（或 <a href="https://2fa.run" target="_blank" rel="noopener noreferrer">2fa.run ↗</a>）输入密钥生成 6 位动态码，并将<strong>去掉空格</strong>后的密钥保存好（第 3 步提交时使用）。
          <img class="guide-img" src="/assets/sub3-guide/07-totp-code.png" width="640" height="315" alt="获取 6 位动态码" loading="lazy" />
        </li>
        <li>
          回到 Google 点击「下一步」，填入刚刚生成的 <strong>6 位验证码</strong> 并点击「<strong>验证</strong>」。
          <img class="guide-img" src="/assets/sub3-guide/08-verify-code.png" width="640" height="327" alt="验证 6 位验证码" loading="lazy" />
        </li>
        <li>
          回到「两步验证」页面，<strong>确认两步验证已开启</strong>：底部显示「关闭两步验证」说明已开启，<strong>不要点击它</strong>；若显示「开启」，请点击开启。
          <img class="guide-img" src="/assets/sub3-guide/09-confirm-2sv.png" width="640" height="304" alt="确认两步验证已开启" loading="lazy" />
        </li>
      </ol>
      <div class="guide-note" style="background:var(--amber-soft);border:1px solid var(--amber-border);color:var(--amber-text);">
        <strong>重要提示：</strong>必须完成「验证」且保持两步验证为开启状态，否则会报错「未找到身份验证器选项」。
      </div>

      <h3>方法 B：使用 8 位备用码</h3>
      <ol class="guide-ol">
        <li>在「两步验证」页面找到「<strong>备用码</strong>（Backup codes）」，点击「获取备用码」。</li>
        <li>复制 2～3 个<strong>未使用过</strong>的 8 位数字备用码，在兑换页开启「改用备用验证码」后依次填入（程序会自动以 <code class="code-pill mono">/</code> 拼接）。</li>
      </ol>
    </section>

    <section id="submit" class="card guide-section">
      <div class="guide-head">
        <span class="chip chip-indigo">第 3 步</span>
        <h2>在兑换页提交 3 个月代开</h2>
      </div>
      <ol class="guide-ol">
        <li>打开 <a href="/">redeem.esmorang.dev</a>（或 <a href="/sub3">/sub3</a>），输入购买的 <strong>3 个月代开专用卡密</strong>（可点击「预检卡密」查看剩余次数，不消耗额度）。</li>
        <li>按提示填入 Google 账号邮箱、密码与 2FA 密钥（或 8 位备用码），点击「<strong>核销卡密 · 提交 3 个月代开</strong>」：</li>
      </ol>
      <div class="guide-table-wrap">
        <table class="guide-table">
          <thead>
            <tr>
              <th style="width:32%;">输入框</th>
              <th>填写说明</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Google 账号邮箱</strong></td>
              <td>需要开通 3 个月 Gemini Pro 的个人普通 Gmail 账号。</td>
            </tr>
            <tr>
              <td><strong>账号密码</strong></td>
              <td>当前可直接登录的密码。提交后排队期间请勿改密或手动登录（密码与 2FA 仅直传通道，不在本站落库）。</td>
            </tr>
            <tr>
              <td><strong>2FA 密钥 / 8 位备用码</strong></td>
              <td>第 2 步准备的 16～32 位密钥，或 2～3 个 8 位数字备用码。</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="guide-dual">
        <div class="guide-note" style="margin-top:0;background:var(--indigo-soft);border:1px solid var(--indigo-border);color:var(--indigo-text);">
          <strong>排队中 / 开通中 = 一切正常</strong>
          <div>高峰期可能需要较长时间排队，<strong>请勿重复提交</strong>。排队中如需取消，可在右侧进度卡片点击「取消排队并退回额度」。</div>
        </div>
        <div class="guide-note" style="margin-top:0;background:var(--emerald-soft);border:1px solid var(--emerald-border);color:var(--emerald-text);">
          <strong>手机弹出登录确认提示？无需操作</strong>
          <div>如手机出现「匹配数字」或「可疑登录已被阻止」，<strong>不要点击任何按钮也不要改密码</strong>，等待自动完成即可。</div>
        </div>
      </div>
    </section>

    <section id="verify" class="card guide-section">
      <div class="guide-head">
        <span class="chip chip-emerald">第 4 步</span>
        <h2>核实订阅状态</h2>
      </div>
      <ol class="guide-ol">
        <li>
          右侧卡片显示「<strong>开通成功</strong>」后，打开
          <a href="https://play.google.com/store/account/subscriptions" target="_blank" rel="noopener noreferrer">Google Play 订阅页 ↗</a>
          查看 Gemini 订阅与到期时间。
        </li>
        <li>确认到账后，请及时修改账号密码与 2FA 密钥，保障账号安全。</li>
      </ol>
      <div class="guide-note" style="background:var(--emerald-soft);border:1px solid var(--emerald-border);color:var(--emerald-text);">
        <strong>收到「订阅已取消」邮件或显示 Canceled？属正常到账</strong>
        <div>Google 按月展示续订周期，以 <strong>Google AI Pro</strong> 那一行显示的到期时间（例如 Ending on …）为准，到期前均可正常使用。</div>
      </div>
    </section>

    <section id="messages" class="card guide-section">
      <div class="guide-head">
        <span class="chip chip-amber">排查指南</span>
        <h2>常见报错排查</h2>
      </div>
      <p style="margin:0;font-size:13.5px;color:var(--text-secondary);">
        若任务失败且显示已退回，卡密额度会自动返还。请按下方原因修复后再重新提交：
      </p>
      <div class="guide-table-wrap">
        <table class="guide-table">
          <thead>
            <tr>
              <th style="width:38%;">页面提示</th>
              <th>解决办法</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>未找到身份验证器选项</strong></td>
              <td>绑定验证器时没点「验证」或两步验证未开启，回到第 2 步方法 A 第 7、8 条。</td>
            </tr>
            <tr>
              <td><strong>2FA 密钥错误 / 验证码不匹配</strong></td>
              <td>填成了 6 位动态码或密钥有误，请填 16～32 位密钥并去掉空格。</td>
            </tr>
            <tr>
              <td><strong>备用码错误 / 已用尽</strong></td>
              <td>重新生成一组未使用的 8 位备用码，或改用 2FA 密钥。</td>
            </tr>
            <tr>
              <td><strong>请关闭所有付款资料后重试</strong></td>
              <td>按第 1 步关闭付款资料并取消旧订阅；组织 / 企业账号无法开通。</td>
            </tr>
            <tr>
              <td><strong>执行超时 / 支付授权超时</strong></td>
              <td>打开 <a href="https://myaccount.google.com/security" target="_blank" rel="noopener noreferrer" style="color:var(--indigo-text);font-weight:700;text-decoration:underline;">myaccount.google.com/security</a> 删除全部「通行密钥（Passkey）」，稍后再试。</td>
            </tr>
            <tr>
              <td><strong>无法验证归属 / 密码页验证码 / 已在 Jio 订阅 / 拒收账号</strong></td>
              <td>账号已被风控或已走过 Jio 渠道（未扣额度），请更换普通个人老号再提交。</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div style="margin-top:20px;display:flex;justify-content:center;">
        <a class="submit-btn" style="max-width:340px;" href="/">我已准备好，返回兑换页提交代开 →</a>
      </div>
    </section>

    <section id="support" class="card" aria-label="人工客服">
      <div class="card-bar card-bar-pink"></div>
      <div class="support-card-inner">
        <div class="support-card-copy">
          <div class="support-card-head">
            <h2 class="support-card-title">按步骤排查仍未解决？联系客服</h2>
            <span class="chip chip-indigo">Telegram 优先</span>
          </div>
          <p class="support-card-desc">
            附上你的单号、邮箱和页面报错提示，优先联系 Telegram 客服，QQ 作为备用（切勿发送明文密码）。
          </p>
        </div>
        <div class="support-card-right">
          <div class="support-actions">
            <a class="support-btn support-btn-tg" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">Telegram @ESMORANG ↗</a>
            <button type="button" class="support-btn support-btn-qq" data-copy-text="68510766" data-copy-msg="已复制客服 QQ：68510766">复制 QQ：68510766（备用）</button>
          </div>
          <span id="supportCopyStatus" class="support-copy-status" aria-live="polite" hidden></span>
        </div>
      </div>
    </section>
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-row">
        <span>© 2026 ESMORANG AI 自助核销中心 · Gemini 3个月会员代开服务</span>
        <span>客服：<a class="footer-support-link" href="https://t.me/ESMORANG" target="_blank" rel="noopener noreferrer">Telegram @ESMORANG ↗</a>（优先） / QQ <span class="mono">68510766</span></span>
      </div>
      <div class="footer-row">
        <span>密码与 2FA 仅加密直传通道 · 本站不落库 · 失败自动退还卡密额度</span>
      </div>
      <div class="footer-disclaimer">
        免责声明：本站为独立第三方卡密自助核销前端，与 Google 或任何官方机构无隶属、授权或合作关系。开通完成后请及时修改您的 Google 账号密码与两步验证密钥。
      </div>
    </div>
  </footer>

  <script${nonceAttr}>
    (function () {
      document.querySelectorAll("img.guide-img").forEach(function (img) {
        function hideBroken() { img.style.display = "none"; }
        img.addEventListener("error", hideBroken);
        if (img.complete && img.naturalWidth === 0) hideBroken();
      });
      function fallbackCopyText(text) {
        try {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.setAttribute("readonly", "");
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          var ok = document.execCommand && document.execCommand("copy");
          document.body.removeChild(ta);
          return Boolean(ok);
        } catch (e) {
          return false;
        }
      }
      function showCopyStatus(msg) {
        var el = document.getElementById("supportCopyStatus");
        if (!el) return;
        el.hidden = false;
        el.textContent = msg;
        if (showCopyStatus._timer) clearTimeout(showCopyStatus._timer);
        showCopyStatus._timer = setTimeout(function () {
          el.hidden = true;
          el.textContent = "";
        }, 2600);
      }
      document.addEventListener("click", async function (e) {
        var targetBtn = e.target && e.target.closest ? e.target.closest("[data-copy-text]") : null;
        if (!targetBtn) return;
        var text = targetBtn.getAttribute("data-copy-text") || "";
        if (!text) return;
        var msg = targetBtn.getAttribute("data-copy-msg") || ("已复制：" + text);
        var origLabel = targetBtn.getAttribute("data-orig-label") || targetBtn.textContent;
        targetBtn.setAttribute("data-orig-label", origLabel);
        var copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch (err) {}
        if (!copied) copied = fallbackCopyText(text);
        if (copied) {
          targetBtn.textContent = "已复制";
          showCopyStatus(msg);
        } else {
          targetBtn.textContent = "请手动复制";
          showCopyStatus("复制失败，请手动复制：" + text);
        }
        if (targetBtn._copyTimer) clearTimeout(targetBtn._copyTimer);
        targetBtn._copyTimer = setTimeout(function () {
          targetBtn.textContent = origLabel;
        }, 1800);
      });
      var btn = document.getElementById("themeToggle");
      if (!btn) return;
      btn.addEventListener("click", function () {
        var root = document.documentElement;
        var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
        if (next === "dark") {
          root.setAttribute("data-theme", "dark");
        } else {
          root.removeAttribute("data-theme");
        }
        try { localStorage.setItem("esmo_sub3_theme", next); } catch (e) {}
      });
    })();
  </script>
</body>
</html>`;
}

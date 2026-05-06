/**
 * First-run install tutorial.
 *
 * Shows up to MAX_SHOWS times (across page visits), each time the user
 * dismisses it the counter ticks up. After MAX_SHOWS it's gone for good,
 * as is the case once the app is actually installed.
 *
 * Platform handling:
 *   - Chromium (Android Chrome, desktop Chrome/Edge): captures the
 *     `beforeinstallprompt` event and triggers the native dialog on tap.
 *   - iOS Safari: no install API exists, so we render the
 *     Share → Add to Home Screen instructions instead.
 *   - Already installed (standalone display mode): we do not show.
 */
(function () {
  const KEY_COUNT = "curiosa.installPromptDismissCount";
  const KEY_DONE = "curiosa.installPromptDone";
  const KEY_SESSION = "curiosa.installPromptShownThisSession";
  const MAX_SHOWS = 3;
  const SHOW_DELAY_MS = 5000;

  // ---------- Detection ----------
  function isStandalone() {
    return (
      window.matchMedia("(display-mode: standalone)").matches ||
      window.matchMedia("(display-mode: window-controls-overlay)").matches ||
      window.navigator.standalone === true
    );
  }

  function isIOS() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (/Mac/.test(navigator.platform || "") && navigator.maxTouchPoints > 1);
  }

  // ---------- Counter helpers ----------
  function readCount() {
    try { return parseInt(localStorage.getItem(KEY_COUNT) || "0", 10) || 0; }
    catch (e) { return 0; }
  }
  function bumpCount() {
    try { localStorage.setItem(KEY_COUNT, String(readCount() + 1)); }
    catch (e) {}
  }
  function markDone() {
    try { localStorage.setItem(KEY_DONE, "1"); } catch (e) {}
  }
  function isDone() {
    try { return localStorage.getItem(KEY_DONE) === "1"; }
    catch (e) { return false; }
  }
  function shownThisSession() {
    try { return sessionStorage.getItem(KEY_SESSION) === "1"; }
    catch (e) { return false; }
  }
  function markShownThisSession() {
    try { sessionStorage.setItem(KEY_SESSION, "1"); } catch (e) {}
  }

  // ---------- Capture native install event for Chromium ----------
  let deferredPrompt = null;
  window.addEventListener("beforeinstallprompt", (ev) => {
    ev.preventDefault();
    deferredPrompt = ev;
  });
  window.addEventListener("appinstalled", () => {
    markDone();
    deferredPrompt = null;
    hide();
  });

  // ---------- Render ----------
  let root = null;

  function build() {
    const ios = isIOS();
    const remaining = MAX_SHOWS - readCount();
    const lastTime = remaining <= 1;

    const wrap = document.createElement("div");
    wrap.id = "install-prompt";
    wrap.className = "install-prompt";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-modal", "false");
    wrap.setAttribute("aria-labelledby", "install-prompt-title");

    wrap.innerHTML = `
      <div class="install-prompt-backdrop" data-install-dismiss></div>
      <div class="install-prompt-card">
        <button class="install-prompt-close" data-install-dismiss aria-label="Dismiss">✕</button>
        <div class="install-prompt-icon">
          <img src="/icons/icon.svg" alt="" width="64" height="64" />
        </div>
        <h2 id="install-prompt-title" class="install-prompt-title">
          Curiosa lives best on your home screen
        </h2>
        <p class="install-prompt-body">
          ${ios
            ? `Install it as an app for the cleanest read — no browser chrome,
               works offline, opens in a tap.`
            : `Install it as an app — opens instantly, reads offline,
               no browser chrome to distract you.`
          }
        </p>
        ${ios ? renderIosSteps() : ""}
        <div class="install-prompt-actions">
          ${ios
            ? `<button class="btn btn-primary" data-install-dismiss>Got it</button>`
            : `<button class="btn btn-primary" id="install-prompt-action">Install</button>
               <button class="btn btn-ghost" data-install-dismiss>Maybe later</button>`
          }
        </div>
        <p class="install-prompt-counter">${
          lastTime
            ? "Last reminder."
            : `You'll see this ${remaining} more time${remaining === 1 ? "" : "s"}.`
        }</p>
      </div>
    `;
    return wrap;
  }

  function renderIosSteps() {
    return `
      <ol class="install-prompt-steps">
        <li>Tap the <em>Share</em> icon at the bottom of Safari.</li>
        <li>Choose <em>Add to Home Screen</em>.</li>
        <li>Tap <em>Add</em>. Curiosa will appear like any other app.</li>
      </ol>
    `;
  }

  function show() {
    if (root) return;
    root = build();
    document.body.appendChild(root);
    requestAnimationFrame(() => root.classList.add("is-visible"));
    markShownThisSession();

    root.addEventListener("click", (ev) => {
      if (ev.target.matches("[data-install-dismiss]")) {
        dismiss();
      }
    });
    const action = root.querySelector("#install-prompt-action");
    if (action) action.addEventListener("click", triggerInstall);

    document.addEventListener("keydown", onKeydown);
  }

  function hide() {
    if (!root) return;
    root.classList.remove("is-visible");
    document.removeEventListener("keydown", onKeydown);
    setTimeout(() => {
      if (root && root.parentNode) root.parentNode.removeChild(root);
      root = null;
    }, 280);
  }

  function dismiss() {
    bumpCount();
    hide();
  }

  function onKeydown(ev) {
    if (ev.key === "Escape") dismiss();
  }

  async function triggerInstall() {
    if (!deferredPrompt) return;
    try {
      deferredPrompt.prompt();
      const result = await deferredPrompt.userChoice;
      if (result.outcome === "accepted") {
        markDone();
      } else {
        bumpCount();
      }
    } catch (e) {
      bumpCount();
    } finally {
      deferredPrompt = null;
      hide();
    }
  }

  // ---------- Boot ----------
  function maybeShow() {
    if (isStandalone()) return;
    if (isDone()) return;
    if (readCount() >= MAX_SHOWS) return;
    if (shownThisSession()) return;
    setTimeout(show, SHOW_DELAY_MS);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", maybeShow);
  } else {
    maybeShow();
  }
})();

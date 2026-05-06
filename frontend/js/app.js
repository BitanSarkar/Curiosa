/**
 * Curiosa app: boots the page, fetches the manifest, picks a story,
 * wires events. All story content comes from the S3-hosted manifest
 * via CuriosaApi.
 */
(function () {
  const Api     = window.CuriosaApi;
  const Storage = window.CuriosaStorage;
  const UI      = window.CuriosaUI;
  const Article = window.CuriosaArticle;
  const Reader  = window.CuriosaReader;

  const els = {
    article:       document.getElementById("article"),
    pinnedList:    document.getElementById("pinned-list"),
    pinnedEmpty:   document.getElementById("pinned-empty"),
    pinnedCount:   document.getElementById("pinned-count"),
    viewLoading:   document.getElementById("view-loading"),
    viewError:     document.getElementById("view-error"),
    viewToday:     document.getElementById("view-today"),
    viewPinned:    document.getElementById("view-pinned"),
    navToday:      document.getElementById("nav-today"),
    navPinned:     document.getElementById("nav-pinned"),
    modal:         document.getElementById("modal"),
    modalBody:     document.getElementById("modal-body"),
    errorRetry:    document.getElementById("error-retry"),
    errorText:     document.getElementById("error-text"),
    footerMeta:    document.getElementById("footer-meta"),
    themeToggle:   document.getElementById("theme-toggle"),
    themeFlash:    document.getElementById("theme-flash"),
    readerBar:     document.getElementById("reader-bar"),
    readerPauseBtn:document.getElementById("reader-pause-btn"),
    readerStopBtn: document.getElementById("reader-stop-btn"),
    readerLabel:   document.getElementById("reader-bar-label"),
    readerWave:    document.getElementById("reader-bar-wave"),
  };

  // ---------- Theme cycle: ember → vellum → astral ----------
  const THEMES = [
    { id: "ember",  label: "Ember",  meta: "#0a0a0f" },
    { id: "vellum", label: "Vellum", meta: "#f1e9d8" },
    { id: "astral", label: "Astral", meta: "#060914" }
  ];

  function currentTheme() {
    const id = document.documentElement.getAttribute("data-theme") || "ember";
    return THEMES.find((t) => t.id === id) || THEMES[0];
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme.id);
    try { localStorage.setItem("curiosa.theme", theme.id); } catch (e) {}
    document
      .querySelectorAll('meta[name="theme-color"]')
      .forEach((el) => el.setAttribute("content", theme.meta));
  }

  function flashTheme(theme) {
    const el = els.themeFlash;
    if (!el) return;
    el.textContent = theme.label;
    el.classList.add("is-visible");
    clearTimeout(flashTheme._t);
    flashTheme._t = setTimeout(() => el.classList.remove("is-visible"), 1400);
  }

  function cycleTheme() {
    const idx  = THEMES.findIndex((t) => t.id === currentTheme().id);
    const next = THEMES[(idx + 1) % THEMES.length];
    applyTheme(next);
    flashTheme(next);
  }

  applyTheme(currentTheme());

  // ---------- Text size scaler ----------
  const TEXT_SCALES = [0.85, 0.92, 1, 1.1, 1.22];
  let _textScaleIdx = 2; // default = 1.0 (middle)

  function applyTextScale(idx) {
    _textScaleIdx = Math.max(0, Math.min(TEXT_SCALES.length - 1, idx));
    const scale = TEXT_SCALES[_textScaleIdx];
    document.documentElement.style.setProperty("--article-scale", scale);
    try { localStorage.setItem("curiosa.textscale", _textScaleIdx); } catch (_) {}
  }

  // Init from saved preference
  try {
    const saved = parseInt(localStorage.getItem("curiosa.textscale"), 10);
    if (!isNaN(saved) && saved >= 0 && saved < TEXT_SCALES.length) {
      applyTextScale(saved);
    }
  } catch (_) {}

  const navBtns = [els.navToday, els.navPinned];
  const views   = [els.viewLoading, els.viewError, els.viewToday, els.viewPinned];

  const state = {
    index:        null,
    currentStory: null,
  };

  // ---------- Story selection ----------
  function pickStoryId(index) {
    if (!index || !index.stories || !index.stories.length) return null;
    const recent = new Set(Storage.getRecent());
    const fresh  = index.stories.filter((s) => !recent.has(s.id));
    const pool   = fresh.length ? fresh : index.stories;
    return pool[Math.floor(Math.random() * pool.length)].id;
  }

  // ---------- Load and show a story ----------
  async function loadAndShowStory() {
    if (Reader) Reader.stop();
    UI.showView(els.viewLoading, views);

    try {
      if (!state.index) state.index = await Api.getIndex();

      const id = pickStoryId(state.index);
      if (!id) throw new Error("No stories available yet.");

      const story = await Api.getStory(id);
      state.currentStory = story;
      Storage.pushRecent(story.id);

      UI.renderArticle(story, els.article, { pinned: Storage.isPinned(story.id) });
      syncVoiceSelect();
      UI.showView(els.viewToday, views);
      window.scrollTo({ top: 0, behavior: "instant" });
      if (Article) Article.refreshProgress();
      updateFooter();
    } catch (err) {
      console.error("Curiosa load error:", err);
      els.errorText.textContent = err && err.message
        ? err.message
        : "Couldn't reach the story library.";
      UI.showView(els.viewError, views);
    }
  }

  function updateFooter() {
    const count   = state.index && state.index.stories ? state.index.stories.length : 0;
    const updated = state.index && state.index.updated
      ? new Date(state.index.updated).toLocaleDateString(undefined, { month: "short", day: "numeric" })
      : "";
    els.footerMeta.textContent = updated
      ? `Curiosa · ${count.toLocaleString()} stories · updated ${updated}`
      : `Curiosa · ${count.toLocaleString()} stories`;
  }

  function refreshPinnedView() {
    const pinned = Storage.getPinned();
    UI.renderPinnedList(pinned, els.pinnedList, els.pinnedEmpty);
    UI.setPinnedCount(els.pinnedCount, pinned.length);
  }

  function openModal(story) {
    UI.renderModal(story, els.modalBody);
    els.modal.hidden = false;
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    els.modal.hidden = true;
    document.body.style.overflow = "";
  }

  function switchView(target) {
    if (target === "today") {
      if (!state.currentStory) {
        loadAndShowStory();
      } else {
        UI.showView(els.viewToday, views);
      }
      UI.setActiveNav(els.navToday, navBtns);
    } else {
      UI.showView(els.viewPinned, views);
      UI.setActiveNav(els.navPinned, navBtns);
      refreshPinnedView();
    }
  }

  // ---------- Reader / narration ----------
  let _savedVoice = "Joanna";

  function syncVoiceSelect() {
    const sel = els.article.querySelector(".reader-voice-select");
    if (!sel) return;
    sel.value = _savedVoice;
    if (Reader) Reader.setVoice(_savedVoice);
  }

  function updateListenBtns(readerState) {
    els.article.querySelectorAll('[data-action="listen"]').forEach((btn) => {
      if (readerState === "loading") {
        btn.textContent = "… Loading";
        btn.setAttribute("aria-label", "Generating narration…");
        btn.classList.add("is-listening");
        btn.disabled = true;
      } else if (readerState === "playing") {
        btn.textContent = "⏸ Pause";
        btn.setAttribute("aria-label", "Pause narration");
        btn.classList.add("is-listening");
        btn.disabled = false;
      } else if (readerState === "paused") {
        btn.textContent = "▶ Resume";
        btn.setAttribute("aria-label", "Resume narration");
        btn.classList.add("is-listening");
        btn.disabled = false;
      } else {
        btn.textContent = "◎ Listen";
        btn.setAttribute("aria-label", "Listen to this story");
        btn.classList.remove("is-listening");
        btn.disabled = false;
      }
    });
  }

  if (Reader) {
    Reader.onStateChange = function (readerState) {
      updateListenBtns(readerState);

      if (!els.readerBar) return;
      const active = readerState === "loading" || readerState === "playing" || readerState === "paused";
      els.readerBar.hidden = !active;

      if (active) {
        if (els.readerWave) {
          els.readerWave.classList.toggle("is-paused",
            readerState === "paused" || readerState === "loading");
        }
        if (els.readerPauseBtn) {
          els.readerPauseBtn.textContent  = readerState === "paused" ? "▶" : "⏸";
          els.readerPauseBtn.disabled     = readerState === "loading";
          els.readerPauseBtn.setAttribute("aria-label",
            readerState === "paused" ? "Resume narration" : "Pause narration");
        }
        if (els.readerLabel) {
          els.readerLabel.textContent =
            readerState === "loading" ? "Generating narration…" : "Now playing";
        }
      } else {
        if (els.readerWave) els.readerWave.classList.remove("is-paused");
      }
    };

    Reader.onError = function () {
      if (els.readerLabel) els.readerLabel.textContent = "Narration failed";
      setTimeout(() => { if (els.readerBar) els.readerBar.hidden = true; }, 2500);
    };
  }

  // ---------- Event wiring ----------
  els.article.addEventListener("click", (ev) => {
    const btn    = ev.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;

    if (action === "pin" && state.currentStory) {
      const story = state.currentStory;
      if (Storage.isPinned(story.id)) Storage.unpin(story.id);
      else Storage.pin(story);
      UI.renderArticle(story, els.article, { pinned: Storage.isPinned(story.id) });
      syncVoiceSelect();
      if (Reader) updateListenBtns(Reader.getState());
      UI.setPinnedCount(els.pinnedCount, Storage.getPinned().length);
    }

    if (action === "listen" && Reader && state.currentStory) {
      const rs = Reader.getState();
      if (rs === "idle")    Reader.play(state.currentStory);
      else if (rs === "playing") Reader.pause();
      else if (rs === "paused")  Reader.resume();
    }

    if (action === "text-smaller") applyTextScale(_textScaleIdx - 1);
    if (action === "text-larger")  applyTextScale(_textScaleIdx + 1);

    if (action === "reroll") {
      if (Reader) Reader.stop();
      loadAndShowStory();
    }
  });

  els.pinnedList.addEventListener("click", (ev) => {
    const removeBtn = ev.target.closest('[data-action="unpin"]');
    if (removeBtn) {
      ev.stopPropagation();
      Storage.unpin(removeBtn.dataset.id);
      refreshPinnedView();
      return;
    }
    const card = ev.target.closest(".pinned-card");
    if (card) {
      const story = Storage.getPinned().find((s) => s.id === card.dataset.id);
      if (story) openModal(story);
    }
  });

  els.navToday.addEventListener("click",  () => switchView("today"));
  els.navPinned.addEventListener("click", () => {
    if (Reader) Reader.stop();
    switchView("pinned");
  });
  els.errorRetry.addEventListener("click", () => loadAndShowStory());
  els.themeToggle.addEventListener("click", () => cycleTheme());

  els.modal.addEventListener("click", (ev) => {
    if (ev.target.matches("[data-modal-close]")) closeModal();
  });

  if (els.readerPauseBtn && Reader) {
    els.readerPauseBtn.addEventListener("click", () => {
      const rs = Reader.getState();
      if (rs === "playing") Reader.pause();
      else if (rs === "paused") Reader.resume();
    });
  }
  if (els.readerStopBtn && Reader) {
    els.readerStopBtn.addEventListener("click", () => Reader.stop());
  }

  els.article.addEventListener("change", (ev) => {
    const sel = ev.target.closest(".reader-voice-select");
    if (sel && Reader) {
      _savedVoice = sel.value;
      Reader.setVoice(sel.value);
    }
  });

  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !els.modal.hidden) closeModal();
  });

  // ---------- Service Worker (PWA) ----------
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker
        .register("/sw.js")
        .catch((err) => console.warn("SW registration failed:", err));
    });
  }

  // ---------- Boot ----------
  UI.setPinnedCount(els.pinnedCount, Storage.getPinned().length);
  loadAndShowStory();
})();

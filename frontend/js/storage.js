/**
 * localStorage abstraction for Curiosa.
 * Pinned stories live in `curiosa.pinned` as an array of full story objects
 * (so that even if the bundled story bank changes later, pinned ones survive).
 * Recent IDs (so we don't repeat the same story across reloads in a session
 * window) live in `curiosa.recent` as an array, capped at 12.
 */
(function () {
  const PIN_KEY = "curiosa.pinned";
  const RECENT_KEY = "curiosa.recent";
  const RECENT_CAP = 100;

  function safeRead(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) {
      return fallback;
    }
  }

  function safeWrite(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (e) {
      return false;
    }
  }

  const Storage = {
    getPinned() {
      const pinned = safeRead(PIN_KEY, []);
      return Array.isArray(pinned) ? pinned : [];
    },

    isPinned(id) {
      return this.getPinned().some((s) => s.id === id);
    },

    pin(story) {
      const pinned = this.getPinned();
      if (pinned.some((s) => s.id === story.id)) return pinned;
      const entry = { ...story, pinnedAt: Date.now() };
      const next = [entry, ...pinned];
      safeWrite(PIN_KEY, next);
      return next;
    },

    unpin(id) {
      const next = this.getPinned().filter((s) => s.id !== id);
      safeWrite(PIN_KEY, next);
      return next;
    },

    getRecent() {
      const recent = safeRead(RECENT_KEY, []);
      return Array.isArray(recent) ? recent : [];
    },

    pushRecent(id) {
      const recent = this.getRecent().filter((r) => r !== id);
      recent.unshift(id);
      const trimmed = recent.slice(0, RECENT_CAP);
      safeWrite(RECENT_KEY, trimmed);
      return trimmed;
    }
  };

  window.CuriosaStorage = Storage;
})();

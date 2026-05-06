/**
 * CuriosaReader — natural audiobook narration powered by Amazon Polly Neural TTS.
 *
 * Public API:
 *   CuriosaReader.play(story)
 *   CuriosaReader.pause()
 *   CuriosaReader.resume()
 *   CuriosaReader.stop()
 *   CuriosaReader.getState()          → "idle" | "loading" | "playing" | "paused"
 *   CuriosaReader.setVoice(voiceId)   Polly VoiceId; takes effect on next play()
 *   CuriosaReader.getVoice()          → current VoiceId string
 *   CuriosaReader.onStateChange       fn(state)  — set before calling play()
 */
(function () {
  "use strict";

  const NARRATE_URL = "https://narrator-curiosa.bitsar.net/narrate";

  // ── state ──────────────────────────────────────────────────────────────────
  let _state    = "idle";     // "idle" | "loading" | "playing" | "paused"
  let _voice    = "Joanna";   // Polly VoiceId
  let _audio    = null;       // HTMLAudioElement
  let _wakeLock = null;

  // ── wake lock ──────────────────────────────────────────────────────────────
  async function acquireWakeLock() {
    if (!("wakeLock" in navigator)) return;
    try {
      _wakeLock = await navigator.wakeLock.request("screen");
      _wakeLock.addEventListener("release", () => { _wakeLock = null; });
    } catch (_) {}
  }
  function releaseWakeLock() {
    if (_wakeLock) { _wakeLock.release().catch(() => {}); _wakeLock = null; }
  }
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && _state === "playing") acquireWakeLock();
  });

  // ── media session ─────────────────────────────────────────────────────────
  function registerMediaSession(story) {
    if (!("mediaSession" in navigator)) return;
    const artwork = story.image?.url
      ? [{ src: story.image.url, sizes: "512x512", type: "image/jpeg" }] : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title:  story.title    || "Curiosa",
      artist: "Curiosa",
      album:  story.subtitle || "",
      artwork,
    });
    navigator.mediaSession.setActionHandler("play",  () => Reader.resume());
    navigator.mediaSession.setActionHandler("pause", () => Reader.pause());
    navigator.mediaSession.setActionHandler("stop",  () => Reader.stop());
    navigator.mediaSession.setActionHandler("nexttrack",     null);
    navigator.mediaSession.setActionHandler("previoustrack", null);
  }
  function clearMediaSession() {
    if (!("mediaSession" in navigator)) return;
    navigator.mediaSession.metadata = null;
    ["play","pause","stop","nexttrack","previoustrack"].forEach((a) => {
      try { navigator.mediaSession.setActionHandler(a, null); } catch (_) {}
    });
  }

  // ── helpers ────────────────────────────────────────────────────────────────
  function storyToText(story) {
    const parts = [];
    if (story.title)    parts.push(story.title);
    if (story.subtitle) parts.push(story.subtitle);
    const body = Array.isArray(story.body) ? story.body : [String(story.body || "")];
    for (const para of body) {
      const t = String(para).trim();
      if (!t || t === "***" || t === "---") continue;
      if (t.startsWith("## ")) parts.push(t.slice(3));
      else if (t.startsWith("> ")) parts.push(t.slice(2));
      else parts.push(t);
    }
    return parts.join("\n\n");
  }

  function setState(s) {
    _state = s;
    if ("mediaSession" in navigator) {
      navigator.mediaSession.playbackState =
        s === "playing" ? "playing" : s === "paused" ? "paused" : "none";
    }
    if (typeof Reader.onStateChange === "function") Reader.onStateChange(s);
  }

  function teardownAudio() {
    if (!_audio) return;
    _audio.pause();
    _audio.src = "";
    _audio.onended = _audio.onerror = _audio.oncanplay = null;
    _audio = null;
  }

  // ── Reader ─────────────────────────────────────────────────────────────────
  const Reader = {
    onStateChange: null,

    getState() { return _state; },
    getVoice()  { return _voice; },
    setVoice(id) { if (id) _voice = id; },

    async play(story) {
      this.stop();
      setState("loading");
      acquireWakeLock();
      registerMediaSession(story);

      let audioUrl;
      try {
        const resp = await fetch(NARRATE_URL, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            storyId: story.id,
            text:    storyToText(story),
            voice:   _voice,
          }),
        });
        if (!resp.ok) throw new Error(`Narrate API ${resp.status}`);
        ({ url: audioUrl } = await resp.json());
      } catch (err) {
        console.error("[CuriosaReader] Polly error:", err);
        releaseWakeLock();
        clearMediaSession();
        setState("idle");
        if (typeof Reader.onError === "function") Reader.onError(err);
        return;
      }

      _audio = new Audio(audioUrl);
      _audio.preload = "auto";

      _audio.onended = () => {
        teardownAudio();
        releaseWakeLock();
        clearMediaSession();
        setState("idle");
      };
      _audio.onerror = (e) => {
        console.error("[CuriosaReader] audio error", e);
        teardownAudio();
        releaseWakeLock();
        clearMediaSession();
        setState("idle");
        if (typeof Reader.onError === "function") Reader.onError(e);
      };

      _audio.oncanplay = () => {
        _audio.oncanplay = null;
        if (_state === "loading") {
          _audio.play().catch((e) => {
            console.warn("[CuriosaReader] play() blocked:", e);
            setState("paused"); // user must tap resume
          });
          setState("playing");
        }
      };

      _audio.load();
    },

    pause() {
      if (_state !== "playing" || !_audio) return;
      _audio.pause();
      setState("paused");
    },

    resume() {
      if (_state !== "paused" || !_audio) return;
      _audio.play().catch(() => {});
      setState("playing");
    },

    stop() {
      teardownAudio();
      releaseWakeLock();
      clearMediaSession();
      if (_state !== "idle") setState("idle");
    },

    /** onError: fn(err) — called when Polly request or audio fails */
    onError: null,
  };

  window.CuriosaReader = Reader;
})();

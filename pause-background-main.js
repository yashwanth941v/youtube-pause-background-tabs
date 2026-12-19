// Main-world half of the extension.
//
// This runs in the page's own JavaScript world at document_start, BEFORE
// YouTube's player code. It wraps HTMLMediaElement.prototype.play so a blocked
// play() never starts: not even for a fraction of a second. The isolated-world
// half (pause-background.js) supplies settings and relays popup messages with
// window.postMessage.

(() => {
  const VERSION = "1.7.0";
  const DEFAULTS = {
    enabled: true,
    blockBackground: true,
    blockResumeOnSwitch: true,
    pauseOtherTabs: true,
    pauseOnLeave: false,
  };
  const RESUME_WINDOW_MS = 6000;
  const GESTURE_EVENTS = ["pointerdown", "mousedown", "touchstart", "keydown"];

  let settings = { ...DEFAULTS };

  // Browser tab-model state from the service worker (sender.tab.active). This
  // is more reliable than document.visibilityState, which CEF-based browsers
  // such as Radian do not always update for background tabs.
  let tabStateKnown = false;
  let tabActive = document.visibilityState !== "hidden";

  // A tab that is hidden before it ever visibly played something was opened in
  // the background (cmd+click, middle click, "Open in new tab").
  let everHiddenBeforePlayback = document.visibilityState === "hidden";
  let playedWhileVisible = false;
  let userGestured = false;
  let becameVisibleAt = -Infinity;

  function markVersion() {
    if (document.documentElement) {
      document.documentElement.setAttribute("data-ytbg-version", VERSION);
    }
  }
  markVersion();
  document.addEventListener("DOMContentLoaded", markVersion);

  function onUserGesture(event) {
    if (event && event.isTrusted) userGestured = true;
  }
  for (const type of GESTURE_EVENTS) {
    window.addEventListener(type, onUserGesture, true);
  }

  function isHidden() {
    if (document.visibilityState === "hidden") return true;
    if (tabStateKnown) return !tabActive;
    return false;
  }

  function setTabActive(active, initial, openedInBackground) {
    const wasHidden = isHidden();
    tabActive = !!active;
    tabStateKnown = true;
    const nowHidden = isHidden();

    if (initial) {
      if (openedInBackground) everHiddenBeforePlayback = true;
      if (nowHidden && !playedWhileVisible) everHiddenBeforePlayback = true;
      return;
    }
    if (nowHidden) {
      if (!playedWhileVisible) everHiddenBeforePlayback = true;
      becameVisibleAt = -Infinity;
      if (settings.enabled && settings.pauseOnLeave) pauseAll();
    } else if (wasHidden) {
      becameVisibleAt = performance.now();
    }
  }

  function hasActivation() {
    try {
      return !!(navigator.userActivation && navigator.userActivation.isActive);
    } catch (_) {
      return false;
    }
  }

  const nativePlay = HTMLMediaElement.prototype.play;
  const nativePause = HTMLMediaElement.prototype.pause;

  function pauseElement(el) {
    try {
      if (el && !el.paused) nativePause.call(el);
    } catch (_) {
      /* ignore */
    }
  }

  function pauseAll() {
    for (const el of document.querySelectorAll("video, audio")) pauseElement(el);
  }

  function notifyTabPlaying() {
    if (!settings.enabled || !settings.pauseOtherTabs) return;
    if (isHidden()) return;
    if (window.top !== window) return;
    window.postMessage({ source: "ytbg-main", type: "playing" }, "*");
  }

  function shouldBlock() {
    if (!settings.enabled) return false;
    if (isHidden()) {
      // Nobody can see the tab. A user who started something keeps it only when
      // "pause when I leave a tab" is off; a background-loaded tab never starts.
      if (userGestured) return !!settings.pauseOnLeave;
      return !!(settings.blockBackground || settings.pauseOnLeave);
    }
    if (userGestured) return false;
    if (settings.blockBackground && everHiddenBeforePlayback) return true;
    if (
      settings.blockResumeOnSwitch &&
      performance.now() - becameVisibleAt < RESUME_WINDOW_MS &&
      !hasActivation()
    ) {
      return true;
    }
    return false;
  }

  // Wrap play() so blocked playback never begins. Returning a rejected promise
  // with NotAllowedError is the same thing the browser's own autoplay blocker
  // does, and YouTube knows how to handle it (it stays paused).
  HTMLMediaElement.prototype.play = function () {
    if (this instanceof HTMLMediaElement && shouldBlock()) {
      pauseElement(this);
      return Promise.reject(
        new DOMException("Autoplay is paused until you interact with the page", "NotAllowedError")
      );
    }
    if (this instanceof HTMLMediaElement && !isHidden()) playedWhileVisible = true;
    return nativePlay.apply(this, arguments);
  };

  // Belt and braces for media that starts without going through play() (for
  // example the autoplay attribute). This still catches it immediately.
  document.addEventListener(
    "play",
    (event) => {
      const el = event.target;
      if (el instanceof HTMLMediaElement && !el.paused && shouldBlock()) {
        pauseElement(el);
      }
    },
    true
  );

  // Playback actually began. If this tab is visible and the user has enabled
  // it, tell the service worker to pause every other YouTube tab.
  document.addEventListener(
    "playing",
    (event) => {
      const el = event.target;
      if (!(el instanceof HTMLMediaElement) || el.paused) return;
      if (shouldBlock()) {
        pauseElement(el);
        return;
      }
      notifyTabPlaying();
    },
    true
  );

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") {
      if (!playedWhileVisible) everHiddenBeforePlayback = true;
      becameVisibleAt = -Infinity;
      if (settings.enabled && settings.pauseOnLeave) pauseAll();
    } else if (!tabStateKnown || tabActive) {
      becameVisibleAt = performance.now();
    }
  });

  function describe() {
    const video = document.querySelector("video");
    return {
      ok: true,
      enabled: settings.enabled,
      video: !!video,
      playing: !!(video && !video.paused),
      paused: video ? video.paused : null,
      muted: video ? video.muted : null,
      userGestured,
      everHiddenBeforePlayback,
      blocked: !!(video && settings.enabled && shouldBlock()),
    };
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== "ytbg-bridge") return;

    if (data.type === "settings" && data.settings) {
      settings = { ...DEFAULTS, ...data.settings };
      if (settings.enabled && settings.pauseOnLeave && isHidden()) pauseAll();
      return;
    }

    if (data.type === "tab-state") {
      setTabActive(!!data.active, !!data.initial, !!data.openedInBackground);
      return;
    }

    if (!data.id) return;
    const reply = (status) => {
      window.postMessage({ source: "ytbg-main", type: "status", id: data.id, status }, "*");
    };

    if (data.type === "query") {
      reply(describe());
    } else if (data.type === "pause") {
      pauseAll();
      reply(describe());
    } else if (data.type === "pause-other") {
      if (settings.enabled && settings.pauseOtherTabs) pauseAll();
      reply(describe());
    } else if (data.type === "play") {
      userGestured = true;
      const video = document.querySelector("video");
      if (!video) {
        reply(describe());
        return;
      }
      let result;
      try {
        result = nativePlay.call(video);
        playedWhileVisible = !isHidden();
      } catch (_) {
        /* ignore */
      }
      Promise.resolve(result)
        .then(() => reply(describe()))
        .catch(() => reply(describe()));
    }
  });
})();

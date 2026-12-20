// Isolated-world half of the extension (content script).
//
// Gives this content script access to chrome.storage and chrome.runtime for the
// popup, and relays those to the main-world script (pause-background-main.js)
// over window.postMessage.

(() => {
  const DEFAULTS = {
    enabled: true,
    blockAutoplay: true,
    pauseOtherTabs: true,
    pauseOnLeave: false,
  };

  let seq = 0;
  const pending = new Map();

  function sendToMain(message) {
    return new Promise((resolve) => {
      const id = ++seq;
      const timer = setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          resolve(null);
        }
      }, 800);
      pending.set(id, (status) => {
        clearTimeout(timer);
        resolve(status);
      });
      window.postMessage({ source: "ytbg-bridge", id, ...message }, "*");
    });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || data.source !== "ytbg-main") return;
    if (data.type === "playing") {
      if (window.top !== window) return;
      try {
        chrome.runtime.sendMessage({ type: "ytbg:tab-playing" }).catch(() => {});
      } catch (_) {
        /* extension context invalidated */
      }
      return;
    }
    if (!data.id) return;
    const done = pending.get(data.id);
    if (done) {
      pending.delete(data.id);
      done(data.status);
    }
  });

  function applyPreviewFit(enabled) {
    const root = document.documentElement;
    if (!root) return;
    if (enabled) root.removeAttribute("data-ytbg-off");
    else root.setAttribute("data-ytbg-off", "");
  }

  function pushSettings() {
    chrome.storage.local.get(DEFAULTS, (stored) => {
      const settings = { ...DEFAULTS, ...stored };
      applyPreviewFit(!!settings.enabled);
      sendToMain({ type: "settings", settings });
    });
  }

  function askTabState() {
    if (window.top !== window) return;
    try {
      chrome.runtime.sendMessage({ type: "ytbg:hello" }, (response) => {
        if (chrome.runtime.lastError) return;
        if (response && typeof response.active === "boolean") {
          sendToMain({
            type: "tab-state",
            active: response.active,
            openedInBackground: !!response.openedInBackground,
            initial: true,
          });
        }
      });
    } catch (_) {
      /* extension context invalidated */
    }
  }

  pushSettings();
  askTabState();
  setTimeout(pushSettings, 0);
  document.addEventListener("DOMContentLoaded", pushSettings, { once: true });
  window.addEventListener("load", pushSettings);

  chrome.storage.onChanged.addListener((_changes, area) => {
    if (area === "local") pushSettings();
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || typeof message.type !== "string") return;
    if (message.type === "ytbg:tab-active") {
      sendToMain({ type: "tab-state", active: !!message.active, initial: false });
      return;
    }
    if (message.type === "ytbg:status") {
      sendToMain({ type: "query" }).then(sendResponse);
      return true;
    }
    if (message.type === "ytbg:pause") {
      sendToMain({ type: "pause" }).then(sendResponse);
      return true;
    }
    if (message.type === "ytbg:play") {
      sendToMain({ type: "play" }).then(sendResponse);
      return true;
    }
    if (message.type === "ytbg:pause-other") {
      sendToMain({ type: "pause-other" });
      return;
    }
  });
})();

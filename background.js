// Service worker: tab activity coordination and "pause other tabs".
//
// Radian (CEF) and some Chromium forks do not always update the Page
// Visibility API for background tabs, so we do not trust document.visibilityState
// as the only signal. The browser's own tab model (sender.tab.active and
// tabs.onActivated) tells us reliably whether a tab is in the foreground.

const YT_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && YT_HOSTS.includes(u.hostname) && u.hostname !== "music.youtube.com";
  } catch (_) {
    return false;
  }
}

function sendToTab(tabId, message) {
  try {
    chrome.tabs.sendMessage(tabId, message, { frameId: 0 }, () => {
      void chrome.runtime.lastError;
    });
  } catch (_) {
    /* tab closed or not scriptable */
  }
}

function broadcastTabActivity() {
  const query = (focusedWindowId) => {
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs) {
        if (tab.id == null || !isYouTubeUrl(tab.url)) continue;
        const active = !!tab.active && (focusedWindowId == null || tab.windowId === focusedWindowId);
        sendToTab(tab.id, { type: "ytbg:tab-active", active });
      }
    });
  };
  try {
    chrome.windows.getLastFocused({}, (win) => {
      void chrome.runtime.lastError;
      query(win && win.id != null ? win.id : null);
    });
  } catch (_) {
    query(null);
  }
}

chrome.tabs.onActivated.addListener(broadcastTabActivity);
chrome.windows.onFocusChanged.addListener(broadcastTabActivity);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "ytbg:hello") {
    const tab = sender.tab;
    sendResponse({ active: !!(tab && tab.active) });
    return;
  }

  if (message.type === "ytbg:tab-playing") {
    const senderTabId = sender.tab && sender.tab.id;
    if (senderTabId == null) return;
    chrome.tabs.query({}, (tabs) => {
      for (const tab of tabs) {
        if (tab.id == null || tab.id === senderTabId) continue;
        if (!isYouTubeUrl(tab.url)) continue;
        sendToTab(tab.id, { type: "ytbg:pause-other" });
      }
    });
  }
});

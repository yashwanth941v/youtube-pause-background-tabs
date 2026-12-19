// Service worker: tab activity coordination, lazy/restored tab detection, and
// "pause other tabs".
//
// Radian (CEF) does not always update the Page Visibility API for background
// tabs, and it restores YouTube tabs lazily: a restored tab may not load until
// you click it, at which point it is already the active tab. So we track, from
// the browser tab model:
// - tabs created in the background (not active)
// - tabs that existed at browser startup (restored tabs)
// - a tab that navigates right after being activated (a lazy tab being loaded
//   because the user clicked its tab in the tab strip)
// Those tabs are reported to the page script as "opened in background", so
// autoplay stays blocked until the user interacts with the page.

const YT_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];
const ACTIVATED_NAVIGATION_WINDOW_MS = 6000;
const SESSION_KEY = "ytbgBackgroundTabs";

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

// Tab ids that count as "opened in the background" for this browser session.
const backgroundTabs = new Set();
const activatedAt = new Map();
let stateLoaded = false;
const stateWaiters = [];

function loadState(done) {
  if (stateLoaded) {
    done();
    return;
  }
  stateWaiters.push(done);
  if (stateWaiters.length > 1) return;
  try {
    chrome.storage.session.get({ [SESSION_KEY]: [] }, (stored) => {
      void chrome.runtime.lastError;
      const ids = (stored && stored[SESSION_KEY]) || [];
      for (const id of ids) backgroundTabs.add(id);
      stateLoaded = true;
      for (const fn of stateWaiters.splice(0)) fn();
    });
  } catch (_) {
    stateLoaded = true;
    for (const fn of stateWaiters.splice(0)) fn();
  }
}

function persistState() {
  try {
    chrome.storage.session.set({ [SESSION_KEY]: [...backgroundTabs] });
  } catch (_) {
    /* storage.session unavailable */
  }
}

function markBackground(tabId) {
  if (tabId == null) return;
  loadState(() => {
    if (!backgroundTabs.has(tabId)) {
      backgroundTabs.add(tabId);
      persistState();
    }
  });
}

function clearTabState(tabId) {
  activatedAt.delete(tabId);
  loadState(() => {
    if (backgroundTabs.delete(tabId)) persistState();
  });
}

function sendActivityToTab(tab, focusedWindowId) {
  if (tab.id == null || !isYouTubeUrl(tab.url)) return;
  loadState(() => {
    const active = !!tab.active && (focusedWindowId == null || tab.windowId === focusedWindowId);
    sendToTab(tab.id, { type: "ytbg:tab-active", active });
  });
}

function broadcastTabActivity() {
  const query = (focusedWindowId) => {
    chrome.tabs.query({}, (tabs) => {
      if (!tabs) return;
      for (const tab of tabs) sendActivityToTab(tab, focusedWindowId);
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

// A tab that existed when the browser started was restored by the browser, not
// opened by a gesture on that page. Block its autoplay too.
chrome.runtime.onStartup.addListener(() => {
  chrome.tabs.query({}, (tabs) => {
    if (!tabs) return;
    for (const tab of tabs) {
      if (tab.id != null && isYouTubeUrl(tab.url)) markBackground(tab.id);
    }
  });
});

chrome.tabs.onCreated.addListener((tab) => {
  if (tab && tab.id != null && !tab.active) markBackground(tab.id);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  clearTabState(tabId);
});

chrome.tabs.onActivated.addListener((activeInfo) => {
  chrome.tabs.get(activeInfo.tabId, (tab) => {
    void chrome.runtime.lastError;
    if (tab && tab.id != null && isYouTubeUrl(tab.url)) {
      // If this tab is lazy/restored, the browser is about to load it. A
      // main-frame navigation within the next few seconds is a tab-switch
      // load, not a link the user clicked inside the page.
      activatedAt.set(tab.id, Date.now());
      // Very old entries are not useful.
      const cutoff = Date.now() - ACTIVATED_NAVIGATION_WINDOW_MS * 4;
      for (const [id, at] of activatedAt) {
        if (at < cutoff) activatedAt.delete(id);
      }
    }
  });
  broadcastTabActivity();
});

chrome.windows.onFocusChanged.addListener(broadcastTabActivity);

chrome.webNavigation.onBeforeNavigate.addListener((details) => {
  if (details.frameId !== 0) return;
  if (!isYouTubeUrl(details.url)) return;
  const at = activatedAt.get(details.tabId);
  if (at && Date.now() - at < ACTIVATED_NAVIGATION_WINDOW_MS) {
    markBackground(details.tabId);
    activatedAt.delete(details.tabId);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || typeof message.type !== "string") return;

  if (message.type === "ytbg:hello") {
    const tab = sender.tab;
    const tabId = tab && tab.id;
    loadState(() => {
      const openedInBackground = !!(
        tab && (tab.active === false || (tabId != null && backgroundTabs.has(tabId)))
      );
      sendResponse({ active: !!(tab && tab.active), openedInBackground });
    });
    return true;
  }

  if (message.type === "ytbg:tab-playing") {
    const senderTabId = sender.tab && sender.tab.id;
    if (senderTabId == null) return;
    chrome.tabs.query({}, (tabs) => {
      if (!tabs) return;
      for (const tab of tabs) {
        if (tab.id == null || tab.id === senderTabId) continue;
        if (!isYouTubeUrl(tab.url)) continue;
        sendToTab(tab.id, { type: "ytbg:pause-other" });
      }
    });
  }
});

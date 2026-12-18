const DEFAULTS = {
  enabled: true,
  blockBackground: true,
  blockResumeOnSwitch: true,
  pauseOtherTabs: true,
  pauseOnLeave: false,
};

const $ = (id) => document.getElementById(id);
const stateEl = $("state");
const stateText = $("state-text");
const tabDot = $("tab-dot");
const tabTitle = $("tab-title");
const tabSub = $("tab-sub");
const actionBtn = $("tab-action");
const settingsBox = $("settings");

let activeTab = null;
let currentStatus = null;
let currentSettings = { ...DEFAULTS };

const SVG_PAUSE =
  '<svg viewBox="0 0 12 12" aria-hidden="true"><rect x="2" y="1.5" width="3" height="9" rx="1"/><rect x="7" y="1.5" width="3" height="9" rx="1"/></svg>';
const SVG_PLAY =
  '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 1.6c0-.55.6-.9 1.08-.62l7 4.4c.44.28.44.92 0 1.2l-7 4.4A.72.72 0 0 1 2.5 10.4V1.6z"/></svg>';

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return (
      (u.protocol === "https:" || u.protocol === "http:") &&
      (u.hostname === "youtube.com" ||
        u.hostname.endsWith(".youtube.com") ||
        u.hostname === "youtube-nocookie.com" ||
        u.hostname.endsWith(".youtube-nocookie.com")) &&
      u.hostname !== "music.youtube.com"
    );
  } catch (_) {
    return false;
  }
}

async function loadSettings() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  currentSettings = { ...DEFAULTS, ...stored };
  for (const key of Object.keys(DEFAULTS)) {
    $(key).checked = !!currentSettings[key];
  }
  document.body.classList.toggle("off", !currentSettings.enabled);
  stateEl.classList.toggle("off", !currentSettings.enabled);
  stateText.textContent = currentSettings.enabled ? "Active on YouTube" : "Off";
}

for (const key of Object.keys(DEFAULTS)) {
  $(key).addEventListener("change", async (event) => {
    currentSettings[key] = event.target.checked;
    await chrome.storage.local.set({ [key]: event.target.checked });
    document.body.classList.toggle("off", !currentSettings.enabled);
    stateEl.classList.toggle("off", !currentSettings.enabled);
    stateText.textContent = currentSettings.enabled ? "Active on YouTube" : "Off";
    window.setTimeout(refreshStatus, 60);
  });
}

function showTabCard(dotClass, title, sub, action) {
  tabDot.className = "tab-dot" + (dotClass ? " " + dotClass : "");
  tabTitle.textContent = title;
  tabSub.textContent = sub;
  if (action) {
    actionBtn.hidden = false;
    actionBtn.innerHTML = action.icon + "<span>" + action.label + "</span>";
    actionBtn.dataset.action = action.type;
  } else {
    actionBtn.hidden = true;
    actionBtn.dataset.action = "";
    actionBtn.innerHTML = "";
  }
}

function renderTabCard() {
  if (!activeTab || !isYouTubeUrl(activeTab.url)) {
    showTabCard("", "Not a YouTube tab", "Open a YouTube video tab to see and control it here.");
    return;
  }
  if (!currentStatus) {
    showTabCard("", "YouTube tab needs a reload", "Reload this tab once so the extension can attach to it.");
    return;
  }

  const s = currentStatus;
  if (!s.enabled) {
    showTabCard("", "Extension is off", "YouTube plays normally on all tabs right now.");
    return;
  }
  if (!s.video) {
    showTabCard("", "No video on this tab", "Open a video to see its playback state here.");
    return;
  }
  if (s.playing) {
    showTabCard("playing", "Playing on this tab", "Playback is running.", {
      type: "pause",
      label: "Pause video",
      icon: SVG_PAUSE,
    });
    return;
  }
  if (s.blocked) {
    showTabCard(
      "blocked",
      "Paused, waiting for you",
      "Autoplay was blocked on this tab. Press play when you actually want it.",
      { type: "play", label: "Play video", icon: SVG_PLAY }
    );
    return;
  }
  showTabCard("", "Paused", "Nothing is playing on this tab.", {
    type: "play",
    label: "Play video",
    icon: SVG_PLAY,
  });
}

async function refreshStatus() {
  if (!activeTab || !isYouTubeUrl(activeTab.url)) {
    currentStatus = null;
    renderTabCard();
    return;
  }
  try {
    const status = await chrome.tabs.sendMessage(
      activeTab.id,
      { type: "ytbg:status" },
      { frameId: 0 }
    );
    currentStatus = status || null;
  } catch (_) {
    currentStatus = null;
  }
  renderTabCard();
}

actionBtn.addEventListener("click", async () => {
  if (!activeTab || !actionBtn.dataset.action) return;
  const msg = actionBtn.dataset.action === "pause" ? { type: "ytbg:pause" } : { type: "ytbg:play" };
  try {
    currentStatus = await chrome.tabs.sendMessage(activeTab.id, msg, { frameId: 0 });
  } catch (_) {
    /* ignore */
  }
  renderTabCard();
});

async function init() {
  const [tabs] = await Promise.all([
    chrome.tabs.query({ active: true, currentWindow: true }),
    loadSettings(),
  ]);
  activeTab = tabs && tabs[0] ? tabs[0] : null;
  await refreshStatus();
  window.setInterval(refreshStatus, 1000);
}

init();

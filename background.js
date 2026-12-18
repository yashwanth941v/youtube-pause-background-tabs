// Service worker: coordinates YouTube tabs for the "pause other tabs" option.
//
// When a YouTube tab starts playing, it tells us. We relay that to every other
// YouTube tab, and each of those tabs pauses itself if its own settings have
// "Pause other YouTube tabs" enabled.

const YT_HOSTS = ["youtube.com", "www.youtube.com", "m.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"];

function isYouTubeUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && YT_HOSTS.includes(u.hostname) && u.hostname !== "music.youtube.com";
  } catch (_) {
    return false;
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!message || message.type !== "ytbg:tab-playing") return;
  const senderTabId = sender.tab && sender.tab.id;
  if (senderTabId == null) return;

  chrome.tabs.query({}, (tabs) => {
    for (const tab of tabs) {
      if (tab.id == null || tab.id === senderTabId) continue;
      if (!isYouTubeUrl(tab.url)) continue;
      try {
        chrome.tabs.sendMessage(tab.id, { type: "ytbg:pause-other" }, { frameId: 0 }, () => {
          void chrome.runtime.lastError;
        });
      } catch (_) {
        /* tab closed or not scriptable */
      }
    }
  });
});

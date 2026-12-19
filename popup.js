const DEFAULTS = {
  enabled: true,
  blockAutoplay: true,
  pauseOtherTabs: true,
  pauseOnLeave: false,
};

const $ = (id) => document.getElementById(id);

async function init() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  const settings = { ...DEFAULTS, ...stored };

  for (const key of Object.keys(DEFAULTS)) {
    const input = $(key);
    input.checked = !!settings[key];
    input.addEventListener("change", () => {
      chrome.storage.local.set({ [key]: input.checked });
    });
  }
}

init();

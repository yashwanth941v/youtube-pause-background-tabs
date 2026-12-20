# Pause YouTube in background tabs

A small Helium / Chromium extension for one thing: YouTube should never start
playing on its own in a tab you did not ask to play, especially tabs you open
with cmd+click from a feed or search result.

## What it does

- Blocks `play()` before playback starts. Nothing plays for even a fraction of a
  second: the play call is rejected the same way Chromium's own autoplay blocker
  rejects it, so YouTube simply stays paused.
- Recognises tabs opened in the background (hidden before they ever played).
  Those stay paused until you actually click or press a key on the page,
  even if you switch to the tab a minute later.
- Also blocks playback that starts within 6 seconds of switching to a tab
  without any gesture from you (covers YouTube resuming by itself on tab
  switch).
- Pressing play, space, or clicking the page marks the tab as user-driven, so
  normal playback works from then on.
- When a YouTube tab starts playing, pauses every other YouTube tab
  ("Pause other YouTube tabs", on by default). Controlled by a small service
  worker that relays the playing event to the other YouTube tabs.
- Does not touch `music.youtube.com`, so background music keeps working.
- Shows the paused preview thumbnail at the video's own aspect ratio
  (`background-size: contain`) instead of cropping it to fill a player wider
  than 16:9 (theater mode / ultrawide), so the preview matches the playing
  video's letterboxed frame. Turns off with the master switch.
- Minimal toolbar popup with a master switch and three toggles:
  - Block autoplay (background tabs + tab-switch resume)
  - Pause other tabs when one plays (on by default)
  - Pause when I leave (off by default)
- Icon: SF Symbol `pause.fill` as a liquid-glass layer in Icon Composer
  (`icon/AppIcon.icon`), exported with `ictool`.

## Files

- `manifest.json` - MV3 manifest, version 1.8.4
- `pause-background-main.js` - runs in the page's MAIN world at document_start,
  before YouTube's player code. Wraps `HTMLMediaElement.prototype.play()` so
  blocked playback never starts. Relays state over `window.postMessage`.
- `pause-background.js` - isolated-world content script. Reads
  `chrome.storage.local` settings and relays popup messages to the main-world
  script. Also mirrors the master switch onto `<html data-ytbg-off>` for the
  preview CSS.
- `preview-fit.css` - content stylesheet. Makes
  `#movie_player .ytp-cued-thumbnail-overlay-image` use `background-size:
  contain` so the cued preview is letterboxed like the playing video.
- `background.js` - MV3 service worker. Tracks foreground/background tab state
  from the browser tab model (`sender.tab.active`, `tabs.onActivated`) so
  blocking works in browsers such as Radian where `document.visibilityState`
  does not update for background tabs. Also detects tabs restored lazily at
  startup (and lazy tabs loaded by clicking them in the tab strip via
  `webNavigation.onBeforeNavigate` right after `tabs.onActivated`), so they do
  not autoplay either. Relays the playing event to other YouTube tabs so they
  pause (when "Pause other YouTube tabs" is on).
- `popup.html`, `popup.js`, `icons/` - toolbar UI.
- `../helium-pause-background-youtube.crx` - packed build
- `../helium-pause-background-youtube.pem` - signing key (keep it; same key =
  same extension ID `fdicfnaccpcbhjmcgkkdnjoeaegnocpb`)

## Install / update

### Helium (already installed as an external extension)

Helium loads it from `~/Library/Application Support/net.imput.helium/External Extensions/fdicfnaccpcbhjmcgkkdnjoeaegnocpb.json`.
When a new crx is packed with a higher version, launch Helium again (a normal
restart applies the update).

Or by hand: open `helium://extensions`, turn on Developer mode, Load unpacked,
pick this folder.

### Radian

Menu bar: `Extensions` -> `Add Extension...`, pick
`~/Developer/helium-pause-background-youtube.crx`. To update an already
installed copy, remove the old one (or reload it if installed unpacked) and add
the new crx again.

If you loaded the unpacked folder in Radian, Radian keeps the manifest it saw at
load time. After pulling or editing files, open `Extensions` -> `Manage
Extensions` and press Reload on the extension card (or restart Radian);
otherwise an old manifest without `world: "MAIN"` or `background.js` stays in
memory.

## Rebuild the crx

```
/Applications/Helium.app/Contents/MacOS/Helium \
  --pack-extension=/Users/yashwanth941v/Developer/helium-pause-background-youtube \
  --pack-extension-key=/Users/yashwanth941v/Developer/helium-pause-background-youtube.pem
```

## How to tell it is working

Open a YouTube video tab; in DevTools the `<html>` element has
`data-ytbg-version="1.8.4"`. From the console:

```
const v = document.querySelector('video'); v.play().catch(e => console.log(e.name, e.message))
```

With blocking active it rejects with
`NotAllowedError: Autoplay is paused until you interact with the page` and the
video never plays. Clicking the play button afterwards plays normally.

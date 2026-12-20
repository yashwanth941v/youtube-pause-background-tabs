# Pause YouTube in background tabs

Keeps YouTube from playing on its own in tabs you did not ask to play.

Helium, Chrome, Chromium, and Radian. Manifest V3, no build step.

<div align="center">

<br>

<img src="icons/icon128.png" alt="" width="128" height="128" />

<h2>Pause YouTube in background tabs</h2>

Background tabs stay quiet until you press play.

</div>

## Install

### Helium, Chrome, or Chromium (unpacked)

1. Clone the repo:

   ```sh
   git clone https://github.com/yashwanth941v/youtube-pause-background-tabs.git
   ```

2. Open `helium://extensions` (or `chrome://extensions` / `chromium://extensions`).
3. Turn on **Developer mode**.
4. Click **Load unpacked** and choose the cloned folder.
5. Optional: pin the extension from the toolbar's puzzle menu.

### Radian

Radian menu bar: **Extensions > Add Extension...** and pick a packed `.crx` (see below), or load the folder unpacked under **Extensions > Manage Extensions** and press **Reload** after pulling changes.

### Pack a CRX (optional)

```sh
/Applications/Helium.app/Contents/MacOS/Helium \
  --pack-extension="$PWD" \
  --pack-extension-key="/path/to/key.pem"
```

Omit `--pack-extension-key` on the first pack to generate a new `.pem`; reuse the same key to keep the extension ID stable across updates.

## For AI agents

Copy this prompt to your agent:

> Install the "Pause YouTube in background tabs" extension from https://github.com/yashwanth941v/youtube-pause-background-tabs on this Mac. Follow `AGENTS.md` to clone the repo, load it unpacked in Helium (or my Chromium browser), and verify on YouTube that a background tab stays paused until I press play.

Or point your agent at this repo and tell it to follow [`AGENTS.md`](AGENTS.md).

## What it does

- Blocks `play()` before playback starts, so YouTube never plays even briefly in a tab you did not start.
- Keeps tabs opened in the background paused until you click or press a key on the page.
- Blocks YouTube resuming by itself within 6 seconds of switching to a tab without a gesture.
- Pressing play, space, or clicking the page allows normal playback from then on.
- Pauses other YouTube tabs when one starts playing (**Pause other tabs when one plays**, on by default).
- Leaves `music.youtube.com` untouched.
- Shows the paused preview thumbnail at the video's own aspect ratio instead of cropping it in theater or ultrawide mode.
- Runs locally with no telemetry.

## Popup settings

- **Enabled** (on)
- **Block autoplay** (on)
- **Pause other tabs when one plays** (on)
- **Pause when I leave** (off)

## Verify

1. Open YouTube and cmd-click a video to open it in a background tab.
2. Wait a few seconds and switch to it: it should still be paused until you press play.
3. Optional DevTools check: `<html>` has a `data-ytbg-version` attribute matching the version in `manifest.json` (currently `1.8.4`), and `document.querySelector('video').play()` rejects with `NotAllowedError: Autoplay is paused until you interact with the page`.

## Updating

Pull the repo, then press **Reload** on the extension card in the extensions page (or restart the browser). In Radian, reload it under **Manage Extensions**; if an old manifest is cached, remove and re-add the extension.

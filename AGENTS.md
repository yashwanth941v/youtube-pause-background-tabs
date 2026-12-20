# AGENTS.md

Instructions for AI agents asked to install **Pause YouTube in background tabs**.

## Goal

Install this Manifest V3 extension for the current user in Helium (or another Chromium browser: Chrome, Chromium, Radian) from this repository. There is no build step.

## Steps

1. **Preflight**

   Check which browser is installed:

   ```sh
   ls -d /Applications/Helium.app /Applications/Google\ Chrome.app /Applications/Chromium.app /Applications/Radian.app 2>/dev/null
   ```

   If more than one is installed and the user's choice is unclear, ask which browser to use. Check that `git` is available.

2. **Get the repo**

   ```sh
   mkdir -p "$HOME/Developer"
   if [ -d "$HOME/Developer/youtube-pause-background-tabs/.git" ]; then
     git -C "$HOME/Developer/youtube-pause-background-tabs" pull --ff-only
   else
     git clone https://github.com/yashwanth941v/youtube-pause-background-tabs.git "$HOME/Developer/youtube-pause-background-tabs"
   fi
   ```

   Keep the folder in place: the browser loads it directly when installed unpacked.

3. **Load the extension**

   - **Helium:** open `helium://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose the cloned folder. Drive the file picker with desktop/browser automation if available; otherwise ask the user to click **Load unpacked** and select the folder.
   - **Chrome / Chromium:** the same steps at `chrome://extensions` or `chromium://extensions`.
   - **Radian:** menu bar **Extensions > Add Extension...** with a packed `.crx`, or load the folder unpacked under **Extensions > Manage Extensions**.
   - After code or manifest changes, press **Reload** on the extension card (or restart the browser). Radian can cache the old manifest; remove and re-add the extension if needed.

4. **Verify**

   Ask the user, or use browser automation, to open YouTube, cmd-click a video to open it in a background tab, wait about 5 seconds, then switch to it. It must remain paused until the user presses play.

   Optional DevTools check: `document.documentElement.dataset.ytbgVersion` is defined, and `document.querySelector('video').play()` rejects with `NotAllowedError: Autoplay is paused until you interact with the page`.

   Do not claim success without a successful check or explicit user confirmation.

## Do not

- Do not edit source files, change the manifest version, or commit unless asked.
- Do not upload or publish the extension to a store.
- Do not disable browser security settings or remove other extensions.

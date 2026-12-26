# AuraPlay IPTV — LG webOS build

This folder is a separate webOS packaged-app target. It does not change the Android APK project.

## Target device
- LG 32LH592U-TC
- Firmware reported by owner: 05.70.50
- webOS TV family: LH592U (confirm exact webOS TV version in Settings > General > TV Information)
- Designed conservatively for webOS TV 3.x / Chromium 38.

## Compatibility choices
- Plain ES5 JavaScript (no optional chaining, modules, async/await, or modern syntax).
- Plain CSS and HTML; no React 19, Vite 8, Tailwind v4, or hls.js bundle on the legacy TV.
- Uses the TV's HTML5 video element for supported native streams.
- D-pad and LG Back key handling.
- M3U URL import, channel groups, channel selection, favorites, and localStorage persistence.

## Package with webOS CLI
Install the current webOS CLI from the official LG webOS Studio/CLI tools. From the repository root:

```sh
ares-package ./webos
```

This creates an IPK package in the current working directory. Configure Developer Mode on the TV, pair it with the CLI, then install and launch:

```sh
ares-setup-device
ares-install -d <device-name> ./com.auraplay.iptv_1.0.0_all.ipk
ares-launch -d <device-name> com.auraplay.iptv
```

## Important status
This is the first compatibility port, not yet feature parity with the Android/web app. XMLTV EPG, Xtream login, recordings, timeshift, multi-view, advanced audio/subtitle selection, and the movie catalogue are not implemented in this initial webOS target. The existing app's Express proxy cannot run inside a packaged TV app by itself. M3U endpoints must allow cross-origin requests, and stream formats/codecs must be supported by the TV. Test playback on the actual LH592U; simulator media behavior is not identical to a physical TV.

## Official references
- https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine
- https://webostv.developer.lge.com/develop/tools/cli-dev-guide
- https://webostv.developer.lge.com/develop/getting-started/app-debugging

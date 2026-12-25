# IPTV Pro Android port — implementation checklist

## Preserve from the React reference
- Near-black (#050505) background, charcoal panels, blue (#0878F9) selection accent.
- Sidebar order and Azerbaijani labels; remote-first navigation and landscape layout.
- Playlist, channel, EPG, VOD, favorites, watchlist and recent-viewing concepts.

## Native implementation sequence
1. Android TV shell and build configuration.
2. M3U URL/file import, parser, playlist persistence (Room).
3. Media3 ExoPlayer live playback, HLS support, channel switching and preview.
4. XMLTV EPG parsing and channel/programme matching.
5. Xtream API integration with credentials stored securely.
6. Movies/VOD catalogue and explicitly configured provider URLs.
7. Favorites, watchlist, history, search, settings and backup/restore.
8. Multiview only after device decoder limits are measured.
9. Recording and timeshift only where the source provides supported DVR/catch-up or the device permits a real recording path.

## Safety and reliability
- Never embed sample streams as if they were real channels.
- Never report recording as complete unless media bytes were actually written and verified.
- Do not bypass DRM, login requirements, paywalls, or provider access controls.
- Keep provider domains configurable; do not guess a Kinogo domain.
- Verify playback and memory/decoder use on the target Taube Android TV before release.

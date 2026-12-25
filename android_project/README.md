# IPTV Pro — Native Android TV

This folder is the native Android application workstream. The original React/Vite application remains in the repository unchanged as the visual and behavior reference.

## Target
- Android TV / Taube Android TV (Android 15)
- Kotlin, Jetpack Compose, AndroidX TV Material
- Media3 ExoPlayer with HLS support
- Package: com.iptvpro.app
- UI: near-black background, blue focus accent, landscape, remote-first navigation

## Build
Open this folder in Android Studio. Use JDK 17 and Android SDK Platform 35. The Gradle wrapper is not included yet; Android Studio can create/sync the wrapper after opening the Gradle project.

## Porting status
This is the initial native shell only. Playlist import, M3U/XMLTV parsing, persistence, player screens, VOD sources and recording/timeshift must be ported and tested before calling the APK feature-complete.

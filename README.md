# AuraPlay IPTV

React 19 + TypeScript + Vite IPTV application with a Capacitor Android TV wrapper.

## Web development

```bash
npm install
npm run dev
```

## Android TV APK

```bash
npm install
npm run lint
npm run build
npx cap add android
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is generated at `android/app/build/outputs/apk/debug/app-debug.apk`.

The GitHub Actions workflow **Android TV APK** performs the TypeScript check, web build, Android project generation, Android TV manifest configuration and APK build. It uploads both the APK and the updated project ZIP as workflow artifacts.

Package ID: `com.auraplay.iptv`  
App name: `AuraPlay IPTV`

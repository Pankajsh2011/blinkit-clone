# Building the TazaMart Android APK

The customer-app is now wrapped with **Capacitor** as a full native Android
project at `android/`. I could not produce the final `.apk` file myself —
this sandbox has no internet access to Google's Android SDK / Gradle
distribution servers (only npm/pypi-type registries are reachable here), so
the build has to run on your machine. Everything else — the Gradle project,
manifest, app icon slots, `MainActivity`, Capacitor bridge — is already
generated and ready.

## What you need installed

- **Android Studio** (includes the Android SDK) — https://developer.android.com/studio
- **JDK 17** (Android Studio bundles one, so usually nothing extra to install)

## Steps

1. Point the app at your real API gateway (not `localhost` — a phone can't
   reach your laptop's localhost). Create `.env` in `frontend/customer-app/`:
   ```
   VITE_API_GATEWAY_URL=https://your-server-domain-or-ip:8000
   ```
   Your backend must be reachable from the phone's network (same Wi-Fi, or
   deployed publicly) and served over HTTPS for a release build.

2. Rebuild the web assets and sync into the Android project:
   ```bash
   cd frontend/customer-app
   npm install
   npm run build
   npx cap sync android
   ```

3. Build the APK:
   - **Easiest:** open `frontend/customer-app/android` in Android Studio →
     `Build → Build Bundle(s) / APK(s) → Build APK(s)`. The APK lands in
     `android/app/build/outputs/apk/debug/app-debug.apk`.
   - **Command line:** `cd android && ./gradlew assembleDebug` (needs the
     Android SDK path set in `local.properties` or `ANDROID_HOME` env var,
     which Android Studio sets up for you automatically on first open).

4. For a **release** (Play Store–ready, signed) build instead of debug:
   `./gradlew assembleRelease`, then sign it with your own keystore
   (`keytool` + `jarsigner`, or configure signing in
   `android/app/build.gradle`). Android Studio's Build menu also has a
   guided "Generate Signed Bundle / APK" wizard.

5. Install on a device for testing: `adb install app-debug.apk`, or just
   drag the APK onto an emulator.

## Notes

- App ID: `com.tazamart.customer` — change this in `capacitor.config.json`
  and `android/app/build.gradle` before publishing (must be unique on Play Store).
- Icon/splash screen are Capacitor defaults right now — replace
  `android/app/src/main/res/mipmap-*` and use
  `npx @capacitor/assets generate` with your own logo before shipping.
- The admin-dashboard and delivery-app aren't wrapped yet — same steps apply
  if you want APKs for those too (`npm install @capacitor/core @capacitor/cli
  @capacitor/android` in that folder, then `npx cap init` + `npx cap add android`).

# Tennis Draft for Android

This wraps the same web app as the parent folder (`../`) in a Capacitor Android project. It does not ship a store listing, a signing key, or an ad SDK.

The banner at the bottom of the game is an empty placeholder. The in-app **Remove ads** switch only hides that placeholder. There is no purchase flow and no full-screen ad slot.

## What you need later

- Node.js 20 or newer
- JDK 17
- Android Studio, or the Android SDK command-line tools with `ANDROID_HOME` set (platform 35 and build-tools)

No secrets belong in this folder. `local.properties` (it contains the SDK path) and `*.keystore` / `*.jks` are gitignored. Create the upload key on your own machine when you are ready for Play.

## Debug APK

From this folder:

```bash
npm install
npm run copy-web
npx cap add android
npm run sync
cd android
./gradlew assembleDebug
```

The debug APK is `android/app/build/outputs/apk/debug/app-debug.apk`.

`npx cap add android` is only needed the first time. After that, `npm run sync` refreshes the web assets and the native project.

## Release bundle

Create a keystore outside the repo, then in Android Studio use **Build > Generate Signed Bundle / APK** and choose **Android App Bundle**. Or, with the signing config in your local Gradle file (not committed):

```bash
cd android
./gradlew bundleRelease
```

The AAB is `android/app/build/outputs/bundle/release/app-release.aab`.

The app id is `com.bokigames.tennisdraft`. Change it in `capacitor.config.json` before `cap add android` if you want a different id. Changing it later means editing `android/app/build.gradle` as well.

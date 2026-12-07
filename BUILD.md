# Building Pet Life

The Android app lives in `android-app/`. It wraps the web app (`index.html`, `js/` and the icons in the repo root) with [Capacitor](https://capacitorjs.com) 8. The web app itself is not changed: each build copies it into the Android project.

| | |
| --- | --- |
| App ID (package name) | `systems.victis.petlife` (permanent once the app is published) |
| Target and compile SDK | Android 16 (API 36) |
| Minimum Android version | 7.0 (API 24) |
| Permissions | Internet (only for Report a bug, when the person taps Send), notifications (only the reminders the person turns on; Android asks first), start at boot (only to set those reminders again after a restart). No exact alarms, wake locks or background service. |

## What you need

- Node.js 22 or newer
- JDK 21
- Android Studio, or the Android SDK command-line tools with API 36 installed

## Build a debug APK

```
cd android-app
npm ci
npm run sync
cd android
./gradlew assembleDebug
```

On Windows, type `gradlew.bat` instead of `./gradlew` (here and below).

The APK is at `android-app/android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install -r app-debug.apk`, or open `android-app/android` in Android Studio and press Run.

Run `npm run sync` again whenever `index.html` or anything in `js/` changes, so the app gets the new version.

GitHub also checks pull requests to main (the "Android debug build" check, run by hand too). It builds a debug APK and an unsigned release bundle, proves the release signing setup with a throwaway key, checks the app asks only for the permissions in `android-app/allowed-permissions.txt`, then opens the APK on a silent emulator and checks that the Today screen loads and Back sends the app to the background.

## The computer version

Open `index.html` in any web browser (or serve the folder with any static web server). It's the same app; reminders pop up only in the Android app, and printing uses the browser's print screen. Move pets between the phone and the computer with More > Save a backup and Add from another phone.

## Tests

```
npm ci
npm test
```

Runs the core tests and a walk-through of the real `index.html` in jsdom, including junk saved data, the pet questions library and its vet card, and checks that nothing goes online unless Send on Report a bug is tapped. No browser, no network. `tests/report-bug.test.cjs` runs Report a bug in headless, muted Edge with the intake faked (skipped where Edge or `LegacyLife/node_modules/playwright` isn't there).

## Icons

`node scripts/make-icons.mjs` draws the icon (a cream paw with a small heart on warm orange) with no image libraries and writes the web icons, the F-Droid icon and feature graphic, and the Android launcher PNGs. The Android vector icons in `android-app/android/app/src/main/res/drawable/` draw the same shapes.

## F-Droid listing

F-Droid reads the app's listing from `fastlane/metadata/android/en-US/`: `title.txt`, `short_description.txt`, `full_description.txt`, `changelogs/<versionCode>.txt` and `images/`. The app makes no network calls, so the listing needs no online disclosure and the recipe needs no anti-features. Each new release needs a `changelogs/<versionCode>.txt` and a git tag such as `v1.0.1`, because F-Droid builds from the tag. F-Droid takes an app only once its source has been public for 3 months. Nothing in `fastlane/` ships in the app.

Before filing, search F-Droid for similar pet apps and add a dated "What makes it different" paragraph like the other Victis apps have.

## Build a signed release

The release signing setup is the same as the other Victis apps: `app/build.gradle` reads `android-app/android/keystore.properties` (or the file named by `VICTIS_KEYSTORE_PROPERTIES`), which is never committed. Make and keep the key only on the owner's own PC.

```
cd android-app/android
./gradlew assembleRelease
```

## How the Android app differs from the website

- **The internet permission is optional and is only ever used to send a bug report you write. Nothing else in the app goes online, and your data stays on your phone.** Report a bug sends your words, the app version and the Android version to the Victis bug intake (bugs.victis.systems), only when you tap Send. A report written with no connection waits on the phone and goes when it's back online. The page loads and fetches nothing else from outside.
- **Reminders** are worked out by the page for the next 10 days and handed to the app's own code (`PetPlugin.java`, `PetStore.java`), which keeps one inexact alarm for the next one and sets it again after a restart. The last reminder asks the person to open the app so reminders keep coming. The lock screen shows only "Pet care reminder".
- **Printing** opens Android's print screen (with Save as PDF) through `PrintPlugin.java`, which renders the page offline with JavaScript and network turned off.
- **Saving files.** Backups and saved pages open Android's "Save to" screen. Restoring a backup and picking a pet photo use Android's file picker.
- **Links** (pet question sources, the YouTube videos, phone numbers) are handed to the phone's browser or dialer, which needs no permission in the app.
- **Data** is kept in the app's private storage on the phone. Google cloud backup is turned off for the app.
- **Back button.** It first asks the page's own `window.petLifeBack()` to close the top screen (a form, an open pet or an open pet question). If nothing is open, it sends the app to the background.

## Don't change these later

- The app ID.
- `server.hostname` (`localhost`) and `server.androidScheme` (`https`) in `android-app/capacitor.config.json`. The app's saved data belongs to that address, so changing either one makes existing data look gone.

## Files

- `index.html`: layout and styles. `js/core/*.js`: the plain code, also used by the tests. `js/app.js`: the screens.
- `android-app/capacitor.config.json`: app ID, name and Capacitor settings.
- `android-app/scripts/copy-web.mjs`: copies the web app into `android-app/www/` and adds `web-extra/victis-android.js`.
- `android-app/web-extra/victis-android.js`: the small Android-only script (file saves, Back, keeping a half-typed form, TalkBack names).
- `.github/workflows/android-debug.yml` and `.github/scripts/smoke-test.sh`: the debug build and emulator check.
- `.github/workflows/tests.yml`: the tests. `.github/workflows/fdroid-check.yml`: the F-Droid check.

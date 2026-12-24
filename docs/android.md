# Android app

`android/` is a native Android app (Kotlin, Jetpack Compose) for any Moodle site. It has its own screens and uses the Moodle mobile web service, the interface the official Moodle app uses. It shares no code with the extension; only the version number comes from `extension/manifest.json`.

The site must have its mobile service enabled (most do). No school domain is built in, and only HTTPS addresses are accepted.

## Screens

| Tab | What it has |
| --- | --- |
| Kezdőlap | The courses as textbooks on a shelf with the number of open deadlines, then what is overdue, due today, tomorrow and later, and a bell with the unread notifications |
| Naptár | Month view, with the chosen day's events |
| Feladatok | Every assignment of every course with the user's own state: overdue, coming, undated, not open yet, done |
| Kurzusok | Courses with progress; inside a course its material and grades |
| Profil | All grades, downloaded files, the Moodle website, theme, developer settings, sign-out |

**Fejlesztői beállítások** has one setting, **Kinézet**: **Tankönyv** (the default) or **Eredeti**, the look from before the textbooks. The original look is in `ui/Original.kt` and `ui/screens/Original.kt`; the screens ask `Bm.original` which one to draw.

**Feladatok** (`core/Tasks.kt`, `data/TaskLoader.kt`) reads the assignments of all courses in one call, then the state of each one separately, five at a time, because Moodle has no call for all states. Answers about finished work are kept for six hours; the rest is asked again after a minute. Pulling the list down asks for everything.

Assignments, videos (SuperVideo and video files), files, folders, pages and forums have native screens. Everything else (quizzes, workshops, messages) opens on the Moodle website inside the app, already signed in when the site allows it.

Drive videos play in Google's embedded player. Google does not allow signing in to an account inside an app's web page, so a video shared only with school accounts does not play there; **Megnyitás a Google Drive-ban** opens it in the Drive app or the browser, where you are signed in.

## Handing in an assignment

1. Uploading puts files into a draft area on the server. The submission does not change yet.
2. After the confirmation the app calls `mod_assign_save_submission`. Moodle replaces the submission's files with the draft's, so files that stay are uploaded again together with the new ones.

Because everything is replaced, the app reads the submission again before the upload and before saving. If it is not the one the user started from (`Edit.rebase`), nothing is saved: the new state is merged into the editor and the user is told. Files go up one per request, because Moodle holds the size of a whole request against its limit for one file.

If the assignment does not use drafts, saving also hands the work in, and the dialog says so. The app never presses the final **submit for grading**: that opens on the website. A submission that already has online text, or files in folders, is edited on the website too, so nothing of it is lost.

## Sign-in and what is stored

- With a username and password: the app gets a token from `login/token.php`.
- With a school account (Microsoft, Google, ...): the site's sign-in page opens in the browser and returns to the app through `bettermoodle://`. Sites that force another app's address for this cannot be used this way.
- The site address and the username are remembered, also after signing out.
- **Jelszó megjegyzése** (on by default) keeps the password, encrypted with an AES key in the Android key store. When Moodle refuses the token, the app signs in again once with it and repeats the request. If Moodle refuses the password, the app deletes it and asks for it. Signing out deletes it too.
- Backup and phone-to-phone transfer are turned off for all app data.
- The token is sent only to the chosen site. The Moodle website inside the app is signed in with Moodle's one-time key (`tool_mobile_get_autologin_key`). Moodle gives that key only to clients that name themselves `MoodleMobile`, so the app does so for that one request.

## Build

Requirements: JDK 17+ and an Android SDK with platform 36 (`ANDROID_HOME` set, or `sdk.dir` in `android/local.properties`).

```powershell
cd android
.\gradlew.bat assembleDebug
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. A debug build scrolls less smoothly than the released one. It is called **BetterMoodle teszt** and installs next to a released app, with its own sign-in.

## Test

```powershell
.\gradlew.bat testDebugUnitTest
```

The tests run on the computer, without a phone: `CoreTest` covers the Moodle client and its rules, and `ScreensTest` walks through the real screens against `FakeMoodle`, a small Moodle on localhost. It saves a picture of each screen to `android/app/build/screens/`.

They do not cover the WebView screens, video playback, the camera, the file picker, `DownloadManager` or the key store. Those need a phone.

## Install

Download `BetterMoodle-android.apk` from the [latest release](https://github.com/CsPS0/BetterMoodle/releases/latest) and open it on the phone. Android asks you to allow installs from your browser or file manager the first time.

Release APKs are signed with a throwaway key until a release key is stored in the repository secrets ([development.md](development.md#release)). A newer APK then cannot update an older one: uninstall the app first, which also deletes the remembered sign-in.

To install a local build over USB:

1. On the phone: **Settings > About phone > Software information**, tap **Build number** seven times, then turn on **Developer options > USB debugging**.
2. Plug it in and accept the "Allow USB debugging" prompt.
3. Install:

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

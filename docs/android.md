# Android app

`android/` is a native Android app (Kotlin, Jetpack Compose) for any Moodle site. It has its own screens and uses the Moodle mobile web service, the interface the official Moodle app uses. It shares no code with the extension: the version number comes from `extension/manifest.json`, and `scripts/covers.mjs` writes the drawings, themes and icons that both have.

The site must have its mobile service enabled (most do). No school domain is built in, and only HTTPS addresses are accepted.

## Screens

| Tab | What it has |
| --- | --- |
| Kezdőlap | The courses as textbooks on a shelf with the number of open deadlines, then the first assignments that wait for the user's grade, what is overdue, due today, tomorrow and later, and a bell with the unread notifications, which can be deleted one by one or all at once |
| Naptár | Month view, with the chosen day's events. Moodle sorts them into days of the time zone in the user's profile; the app goes by the phone's (`CalendarMonth` in `core/Models.kt`), and asks for the months beside it where the two differ |
| Feladatok | Every assignment of every course with the user's own state: waiting for the user's grade, overdue, coming, undated, not open yet, done |
| Kurzusok | Courses with progress; inside a course its material and grades |
| Profil | All grades, downloaded files, the Moodle website, settings, developer settings, reporting a problem (`core/Report.kt`, also on the sign-in page), sign-out |

**Beállítások** (`ui/screens/Settings.kt`) has the theme (one, or one for day and one for night), an editor for own themes, the drawing style and colours of the covers, a different cover for a course, which tab the app opens with, what **Kezdőlap** and the lists show, downloads only on Wi-Fi, the launcher icon, and codes. All of it is one value, `core/Settings.kt`, kept as JSON with the extension's names, so codes from the extension and the web app work here. Plugins, fonts, patterns and wallpapers are the extension's own; the app leaves them out of a code.

- **Nevek** (`ui/screens/Names.kt`) gives courses, teachers and other texts a shorter name; the pencil on a course's page does the same for that one. The rules are in `core/Names.kt` ([architecture.md](architecture.md#shorter-names)). Every screen uses the `Text` of `ui/Components.kt`, which knows the names; only `Names.kt` has Material's own, as the long ones have to stay there. Where a course's number is known, use `app.names.course(id, name)`.
- When two courses have the same picture, **Kezdőlap** says so and leads to them (`settings/same`); **Maradjon így** hides the message until another course gets that picture too.
- A course's own name and cover are kept by its number, and another Moodle has other courses under the same ones. So signing in to another site puts them aside (`moveCourses()`, the last five sites); they come back with it.
- `core/Aside.kt` is what an account has put aside: deleted notifications, and courses that may have the same picture. It is not in `Settings`, so a code never carries it, and signing out deletes it. Why notifications are only hidden: [architecture.md](architecture.md#notifications).
- `core/Themes.kt` and `ui/CoverStyles.kt` do what `themes.js` and `covers-draw.js` do in the extension. `CoreTest` compares them with results that `scripts/covers.mjs` writes from the JavaScript.
- Each launcher icon is an `activity-alias` in the manifest, and one of them is on. The real activity is `AppActivity`; the usual icon is still called `.MainActivity`, so it stays on home screens after an update. Android closes a task that was opened through an icon that is turned off, so `AppActivity.changeIcon()` first starts one that does not depend on any.

**Fejlesztői beállítások** has one setting, **Kinézet**: **Tankönyv** (the default) or **Eredeti**, the look from before the textbooks. The original look is in `ui/Original.kt` and `ui/screens/Original.kt`; the screens ask `Bm.original` which one to draw.

**Feladatok** (`core/Tasks.kt`, `data/TaskLoader.kt`) reads the assignments of all courses in one call, then the state of each one separately, five at a time, because Moodle has no call for all states. Answers about finished work are kept for six hours; the rest is asked again after a minute. Pulling the list down asks for everything.

Moodle's answer about an assignment has an attempt (`lastattempt`) for those who can hand it in, and numbers (`gradingsummary`) for those who grade it. The app goes by that and never by the name of a role, because the same person can teach one course and learn in another. For those who grade, the list and the assignment's page say how many works came in and how many wait for a grade; **Leadott munkák** opens the works on the website, where they are graded. **Kezdőlap** shows the first of those that wait for a grade, courses that have ended last. One question tells it in which courses the user grades (`Queries.gradable()`), and it reads the states of the assignments there only. Where the answer is none, it asks again after six hours, because somebody can start to teach at any time. Moodle does not count somebody who may grade in a single activity alone: they find its works under **Feladatok**. Those who can neither hand in nor grade see the assignment under **Mind**, with its deadline only.

The numbers come from the overview of the course (`core_courseformat_get_overview_information`, Moodle 5.1 and newer), one call for each course where the user grades something. It has the same ones as the website: works of a team, who is in which group, and whether the user may grade at all. An older Moodle has only `gradingsummary`, which counts works that a team handed in as never waiting, counts a person in two groups twice, and also comes to whoever may only look. In separate groups it is empty until Moodle is asked about one group, so `TaskLoader` asks about each group that the user may see and adds them up. `Parse.grading` and `gradingOf()` in `webapp/js/api.js` read both the same way.

**A refusal is not trouble.** When Moodle itself says no to one question, such as the numbers of a course, that stands: the app shows what it may, says nothing about it, and does not ask again for six hours. Everything else is trouble that passes: no connection, an HTTP error, a web page in place of an answer, maintenance, an update, or something that the user has to do on the website first. Then the older answers stay, what has none is unknown and never "nothing to do", and a line above the list says what is wrong (`MoodleException.refused` in `core/MoodleApi.kt`; the web app has the same in `webapp/js/api.js`).

**What is late** on **Kezdőlap** is only what can still be done (`Event.open()` in `core/Models.kt`). Moodle's list of deadlines also has what has opened, what it takes nothing for (`actionable`: work on paper, or a closed assignment), and grading that is finished. Two things are not in that list, so `data/Deadlines.kt` asks for them:

- **More time for one student.** The list still has the old day. Moodle 4.5 and newer keeps the new one among the user's own events (`core_calendar_get_calendar_events`), without a time to sort by, and the list leaves out what has none. It stays there when the work is handed in; it then has no `action`, and the app leaves it out. The app asks at most every ten minutes which of these there are, and for each of them as often as for the list itself. An older Moodle tells the new day only with the state of the assignment, so there the start page learns it once the old day is over. The later of the two days counts, as on the website: a teacher can still put the deadline off for everybody. **Naptár** has both days, as Moodle's own calendar does, the new one under Moodle's name for it.
- **A grade for work that was never handed in.** Its state tells that. The app asks for the state of the user's own assignments that are late, at most every ten minutes, and of no others.

A section inside a section (Moodle 4.5 and newer) comes at the end of Moodle's answer, and `Parse.sections` puts it where its row is. A locked section says what opens it. Moodle sends its description, but not what is in it. What the teacher made available without showing it on the course's page is not listed there, nor announced as new; a link still opens it (`Module.listed`). Those who may change the course see it all the same, as on the website. Moodle does not say who they are where conditions for activities are turned off (`enableavailability`), so there it is missing for them too.

Assignments, videos (SuperVideo and video files), files, folders, pages and forums have native screens. Everything else (quizzes, workshops, messages) opens on the Moodle website inside the app, already signed in when the site allows it.

A forum shows 50 topics at a time, and **Régebbiek** gets the next ones. **An answer is not posted twice.** When the connection breaks off, nobody can tell whether it got there, so `send()` in `ui/screens/Forum.kt` looks for it: right away, and if that does not work either, before anything is sent there again. It is known by being a new one of the user's under the same post, and not by its words, because Moodle can add something of its own to them. If the user has changed the text meanwhile, the app says that the first one is there, and sends the second only when they tap once more.

Drive videos play in Google's embedded player. Google does not allow signing in to an account inside an app's web page, so a video shared only with school accounts does not play there; **Megnyitás a Google Drive-ban** opens it in the Drive app or the browser, where you are signed in.

## Notifications on the phone

There is no server that could push, so the phone asks. `data/Watch.kt` plans it, `core/News.kt` decides what is new, `data/Notices.kt` shows it, and `ui/screens/Notify.kt` has the settings. All off until the user turns it on.

- **When:** a `JobService` about every 15 minutes with a network, kept over a restart of the phone. Android moves it to save battery and may skip it for apps that are rarely opened. The bell and the messages are asked for each time, deadlines and results every hour, new material every three hours (`core_course_get_updates_since`, at most 12 courses). Reminders before a deadline do not need the network: an alarm wakes the app for the next one.
- **More time for one student** is a question of its own, with the deadlines. Where Moodle does not tell it (before 4.5, or because of an entry that a deleted course left behind), the reminders go by the old day. When it only cannot answer at the moment, what is known stays.
- **What is new:** `News` keeps, for one account, what it has already seen, as JSON in its own preferences. The first look only learns, so turning it on does not send twenty notifications. It never decides from an answer that failed or was cut short, and what was seen counts only after everything that needed Moodle has worked.
- Looking does not count as a visit in Moodle and marks nothing as read. A notification that is opened is marked as read, like in the list.
- **Signing in:** the watcher uses the saved token and never the password. When Moodle refuses the token, it says once that the user has to sign in again. Signing out stops it and removes what is on the phone's list.
- Every kind is an Android notification channel, so its sound and vibration are set in the phone's settings. More than four of a kind become one.
- The intents of the notifications carry a random key of this installation, so another app cannot make BetterMoodle open an address.

## New versions

`data/Updates.kt` asks GitHub's API for the latest release once a day when the app is opened, or with the watcher; `core/Version.kt` compares the numbers. The card on **Kezdőlap** shows the version (and the APK size when known), with **Frissítés** and **Most nem**. Nothing is downloaded before the user taps **Frissítés**. Tapping the update notification opens **Kezdőlap**, where the card is.

On tap, `data/Updater.kt` and `core/UpdateCheck.kt` ask GitHub's latest-release API again, pick the asset named exactly `BetterMoodle-android.apk` (never `.idsig` or ZIPs), and download it with `HttpURLConnection` into the app's private cache (`cacheDir/update/`, never `DownloadManager` or public Downloads) so no other app can alter the file between checking and installing. Only `https` asset URLs are accepted (or the same scheme, host and port as `Updates.address` in tests), including after redirects.

Before installing, `UpdateCheck.verifyApk()` checks all of:

- SHA-256 equals the asset's `digest` field (`sha256:<hex>`), or, if missing, the matching line in the release's `SHA256SUMS.txt` asset (with no hash at all, it refuses),
- the APK's application id equals this app's,
- its `versionCode` is higher than the installed one,
- its signing certificates equal the installed app's (read with `GET_SIGNING_CERTIFICATES` and `GET_SIGNATURES` together; if no certificate can be read, it refuses).

If any check fails, nothing is installed, the file is deleted, the card shows why, and it offers the GitHub release page (`Updates.PAGE`) as the way out. Leftover files in `cacheDir/update/` are deleted and stale installer sessions of this app are abandoned when a download starts and when the app starts.

Installation uses a `PackageInstaller` session reading from that private file, with a non-exported `UpdateReceiver` reached through an explicit mutable `PendingIntent`. `STATUS_PENDING_USER_ACTION` opens Android's confirmation dialog; an abort or failure shows a message and keeps **Újra** possible.

The manifest requests `REQUEST_INSTALL_PACKAGES` for this. If Android has not allowed installs from BetterMoodle yet (`canRequestPackageInstalls()` is false), the card explains why in one sentence, opens Android's **Install unknown apps** screen for BetterMoodle (`Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES`), and continues by itself when the user returns with the permission granted. Google Play forbids apps from self-updating, so a Google Play build would have to leave in-app updating and `REQUEST_INSTALL_PACKAGES` out.

An app that is signed with a throwaway key ([Install](#install)) cannot be updated in place; it keeps the explanation that it has to be removed first and the button that opens the GitHub release page.

## Languages

`core/Lang.kt` has `tr("…")`; the Hungarian text is the key to `core/Words.kt`, where every text has its English and German. `|` separates the form for one from the form for more in a translation, and a key from its meaning where one Hungarian word stands for two (`"Téma|fórum"`). `Lang` holds the language as Compose state, so the screens change at once. It is the setting `language` (`auto`, `hu`, `en`, `de`), chosen under **Beállítások → Nyelv (Language)** or on the sign-in screen, and a code from someone else never changes it. Whoever used the app before it had languages keeps Hungarian. Error texts that Moodle sends are shown as they come, except for the common ones.

## Handing in an assignment

1. Uploading puts files into a draft area on the server. The submission does not change yet.
2. After the confirmation the app calls `mod_assign_save_submission`. Moodle replaces the submission's files with the draft's, so files that stay are uploaded again together with the new ones.

Because everything is replaced, the app reads the submission again before the upload and before saving. If it is not the one the user started from (`Edit.rebase`), nothing is saved: the new state is merged into the editor and the user is told. Files go up one per request, because Moodle holds the size of a whole request against its limit for one file.

If the assignment does not use drafts, saving also hands the work in, and the dialog says so. Where that means agreeing to a statement, the dialog has its text. The app never presses the final **submit for grading**: that opens on the website. A submission that already has online text, or files in folders, is edited on the website too, so nothing of it is lost.

What the app cannot do whole it leaves to the website (`Assignment.onSiteOnly`): an assignment with a time limit, because only the website lets the clock run, and one that wants another kind of answer than files or text.

Typed text is sent as HTML, which drops the spaces in front of a line. `Html.fromPlain()` writes them as ones that stay, so a program keeps its indentation.

## Sign-in and what is stored

- With a username and password: the app gets a token from `login/token.php`.
- With a school account (Microsoft, Google, ...): the site's sign-in page opens in the browser and returns to the app through `bettermoodle://`. Sites that force another app's address for this cannot be used this way.
- The site address and the username are remembered, also after signing out.
- **Jelszó megjegyzése** (on by default) keeps the password, encrypted with an AES key in the Android key store. When Moodle refuses the token, the app signs in again once with it and repeats the request. If Moodle refuses the password, the app deletes it and asks for it. Signing out deletes it too.
- Moodle may want a new password, missing details or the policies accepted before anything else. Only its website can do that, so the app says which one it is and has a button that opens the website (`onSite` in `core/MoodleApi.kt`). For a new password and missing details Moodle still gives its one-time key, so the page is there at once; for policies it refuses the key too, and the user signs in on the website first. The token stays; if Moodle deletes it because the password was changed, the app asks for the new one.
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

The tests run on the computer, without a phone: `CoreTest` covers the Moodle client and its rules, `NewsTest` what counts as news and when the phone says so, `UpdateTest` covers choosing the update APK and every refusal, `LangTest` checks that every text is translated, and `ScreensTest` walks through the real screens, also in English and German, against `FakeMoodle`, a small Moodle on localhost. It saves a picture of each screen to `android/app/build/screens/`.

They do not cover when Android really runs the watcher, the WebView screens, video playback, the camera, the file picker, `DownloadManager`, `PackageInstaller` or the key store. Those need a phone.

## Install

Download `BetterMoodle-android.apk` from the [latest release](https://github.com/CsPS0/BetterMoodle/releases/latest) and open it on the phone. Android asks you to allow installs from your browser or file manager the first time.

Release APKs are signed with the project's release key ([development.md](development.md#release)), so a newer one installs over an older one. Up to 1.4.0 they were signed with a throwaway key: uninstall such an app first, which also deletes the remembered sign-in.

To install a local build over USB:

1. On the phone: **Settings > About phone > Software information**, tap **Build number** seven times, then turn on **Developer options > USB debugging**.
2. Plug it in and accept the "Allow USB debugging" prompt.
3. Install:

```powershell
adb install -r android\app\build\outputs\apk\debug\app-debug.apk
```

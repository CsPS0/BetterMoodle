<p align="left">
  <img src="extension/icons/logo.svg" width="48" height="48" alt="BetterMoodle logo" />
</p>

# BetterMoodle

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-3b82f6.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-10b981.svg)](#)
[![Website](https://img.shields.io/badge/Website-GitHub%20Pages-3b82f6.svg)](https://csps0.github.io/BetterMoodle/)

**BetterMoodle** is a browser extension, a native Android app and a web app (for iPhone, iPad and any other browser) for the Moodle site of any school. All of them list the assignments of all your courses in one place. The extension also gives Moodle's pages a new look and saves lecture videos and files. There is no BetterMoodle server and no tracking: your settings and sign-in stay on your device ([privacy](https://csps0.github.io/BetterMoodle/en/privacy.html)).

## Key Features

- **Android app**: Deadlines, course material, files, videos, grades, forums and handing in assignments, with your sign-in remembered (optional, encrypted on the phone).
- **Web app**: The same on an iPhone, an iPad and in any other browser. On a phone it looks like the Android app, in a large window like the extension. Without a connection it shows what it knew last, and from when that is ([docs/webapp.md](docs/webapp.md)).
- **Hungarian, English and German**: The extension, the web app, the Android app and the website follow the language of the browser or phone, or the one you choose. A welcome page asks for it after installing, together with the school's address, and shows where things are.
- **Any Moodle site**: The extension detects any Moodle site automatically via runtime tokens (`M.cfg`, login forms, standard Moodle assets) and stays inactive everywhere else.
- **Videos and downloads**: Shows `mod/supervideo` and HTML5 videos in a wide cinema view and downloads videos, PDFs and other files. Google Drive videos you can watch can be saved with sound even when downloading is turned off.
- **Settings (`Testreszabás`)**: A window over the page with 18 themes and an editor for your own, four sets of pictures, 11 drawing styles and 10 colour sets for the course covers, patterns and pictures behind the page, animations, 15 icons, a different cover or name for each course, shortcuts, and a switch for every part of the page. Search finds any of them.
- **For teachers**: Moodle's edit mode and blocks in BetterMoodle's look, a grading button with the number of works that wait, and everything to grade in one list. It goes by course, so it also fits those who teach in one and learn in another.
- **For administrators**: The site administration, the course management and Moodle's updates work with the extension on, for managers and course creators too, and a line at the top says when you are signed in as another user.
- **Shorter names (`Nevek`)**: Give courses, teachers and any other long text a short name that only you see, everywhere in the extension, the web app and the Android app. The original stays in Moodle, in file names and in the search.
- **Plugins (`Kiegészítők`)**: 14 come with the extension: quick search, own to-dos, weekly timetable, focus timer, notes, flash cards, grade average, reminders, saving every file of a course and more. Anyone can write another as one JavaScript file; it runs in a sandbox and sees only what it asked for ([docs/plugins.md](docs/plugins.md)).
- **Sharing**: Your theme, cover pack or whole look becomes a code. The extension, the web app and the Android app read the same codes ([docs/themes.md](docs/themes.md)).
- **No flash of the old page**: While a page loads you see a small animation with a loading bar, not the original Moodle.
- **Feladatok (all assignments)**: Every assignment of every course on one page with deadline and submission state: overdue, upcoming, undated and done, with search and filters.
- **Notifications**: Moodle's notifications behind a bell, in the extension, the web app and the Android app: read them, mark them as read, or take them off the list, with undo. The Android app can also notify you while it is closed, about deadlines, results, new material, messages and more; it asks your school's Moodle itself, about every 15 minutes.
- **New versions**: The app and the extension ask GitHub once a day whether there is a newer BetterMoodle and tell you. This can be switched off.
- **Action Popup, Side Panel & Options**: Compact 360px popup with instant sign-out and quick filter, and a persistent side panel for active media, courses and deadlines.
- **Login & Session Relogin Overhaul**: Modernizes `/login/index.php` (without the stock picture that Moodle 5.2 puts beside the form), expired-session prompts, `/login/logout.php`, and timeout warning modals.
- **Consistent Sub-Pages (Moodle 4.x & 5.x)**: Participants, grades, activities overview, assignments, forums and folders share the dashboard theme. Dark-mode extensions such as Dark Reader are told to stand down on overhauled pages so they don't fight the theme.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Shift + K` | Open the settings window |
| `Ctrl + K` | Quick search (plugin, on by default) |
| `Alt + Shift + D` | Download primary detected media file |
| `Alt + Shift + M` | Turn the BetterMoodle look on or off (original Moodle) |
| `Esc` | Close the settings window or the lightbox |

The first four can be changed under **Testreszabás → Gyorsbillentyűk**.

## Installation

> **Availability:** The extension works in desktop Chrome and Edge. A Firefox build (`BetterMoodle-firefox.zip`, experimental, load it via `about:debugging`) is attached to each release. On Android phones, install the BetterMoodle app (`BetterMoodle-android.apk` from the [latest release](https://github.com/CsPS0/BetterMoodle/releases/latest)), a native app with its own screens ([docs/android.md](docs/android.md)). On an iPhone or iPad, and in any other browser, use the [web app](https://csps0.github.io/BetterMoodle/app/), which you can put on your home screen ([docs/webapp.md](docs/webapp.md)).

1. Download `BetterMoodle.zip` from the [latest GitHub release](https://github.com/CsPS0/BetterMoodle/releases/latest) (or via the [website](https://csps0.github.io/BetterMoodle/)) and extract it.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `BetterMoodle` folder (the one containing `manifest.json`).

**Updating:** when there is a new version, the extension says so and leads you through it under **Testreszabás → Névjegy**: extract the new ZIP over the old folder and press **Újratöltés** there. If the folder stays the same, so do your settings.

Working from a clone? Load the [`extension/`](extension/) folder directly.

## Project Structure

```text
BetterMoodle/
├── extension/           # The unpacked MV3 extension (manifest, content, settings, plugins, popup, sidepanel, icons)
├── android/             # Native Android app (Kotlin, Compose) on the Moodle mobile API
├── webapp/              # Installable web app (PWA) on the Moodle mobile API (see docs/webapp.md)
├── website/             # GitHub Pages site (index.html at the site root, previews)
├── examples/            # Plugins, a theme and a cover pack to start from
├── docs/                # Architecture, development, plugins and themes
├── scripts/             # verify.mjs, package.mjs, covers.mjs and the tests (zero-dependency Node scripts)
├── .github/workflows/   # ci.yml (verify), release.yml (tag v* -> Chrome/Firefox ZIPs, web app ZIP, APK) and pages.yml (website + /app/)
├── LICENSE
└── README.md
```

## Development

```bash
node scripts/verify.mjs             # syntax, manifest, integrity and CSS-scope checks
node scripts/package.mjs           # local test build -> dist/BetterMoodle.zip
```

Releases are built by CI: push a tag like `v1.1.0` and the release workflow builds the Chrome and Firefox extensions, the web app and the Android app with that version, attaches them to the GitHub release, and uses that version's section of [CHANGELOG.md](CHANGELOG.md) as the release notes.

See [docs/development.md](docs/development.md), [docs/architecture.md](docs/architecture.md) and [docs/android.md](docs/android.md). How to put the extension in the stores of Chrome and Firefox is in [docs/store.md](docs/store.md). To make something for BetterMoodle without a fork, see [docs/plugins.md](docs/plugins.md) and [docs/themes.md](docs/themes.md).

## License

MIT License — see [LICENSE](LICENSE).

<p align="left">
  <img src="extension/icons/logo.svg" width="48" height="48" alt="BetterMoodle logo" />
</p>

# BetterMoodle

[![Manifest V3](https://img.shields.io/badge/Manifest-V3-3b82f6.svg)](https://developer.chrome.com/docs/extensions/mv3/intro/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981.svg)](LICENSE)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-Zero-10b981.svg)](#)
[![Website](https://img.shields.io/badge/Website-GitHub%20Pages-3b82f6.svg)](https://csps0.github.io/BetterMoodle/)

**BetterMoodle** is a native Android app and a browser extension for the Moodle site of any school. Both list the assignments of all your courses in one place. The extension also gives Moodle's pages a new look and saves lecture videos and files. There is no BetterMoodle server and no tracking: your settings and sign-in stay on your device.

## Key Features

- **Android app**: Deadlines, course material, files, videos, grades, forums and handing in assignments, with your sign-in remembered (optional, encrypted on the phone).
- **Any Moodle site**: The extension detects any Moodle site automatically via runtime tokens (`M.cfg`, login forms, standard Moodle assets) and stays inactive everywhere else.
- **Videos and downloads**: Shows `mod/supervideo` and HTML5 videos in a wide cinema view and downloads videos, PDFs and other files. Google Drive videos you can watch can be saved with sound even when downloading is turned off.
- **Shadow DOM Customizer & Themes (`Testreszabás`)**: Switch between `Éjfél` (midnight), `Fekete (OLED)`, `Catppuccin`, and `Világos` (light), set custom hex colors, or scale the UI from `85%` to `125%`.
- **Feladatok (all assignments)**: Every assignment of every course on one page with deadline and submission state: overdue, upcoming, undated and done, with search and filters.
- **Action Popup, Side Panel & Options**: Compact 360px popup with instant sign-out and quick filter, persistent side panel for active media/courses/deadlines, and grouped settings.
- **Login & Session Relogin Overhaul**: Modernizes `/login/index.php` (including Moodle 5's split layout), expired-session prompts, `/login/logout.php`, and timeout warning modals.
- **Consistent Sub-Pages (Moodle 4.x & 5.x)**: Participants, grades, activities overview, assignments, forums and folders share the dashboard theme. Dark-mode extensions such as Dark Reader are told to stand down on overhauled pages so they don't fight the theme.

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + Shift + K` | Toggle Shadow DOM customizer drawer |
| `Alt + Shift + D` | Download primary detected media file |
| `Alt + Shift + M` | Turn the BetterMoodle look on or off (original Moodle) |
| `Esc` | Close customizer drawer or lightbox |

## Installation

> **Availability:** The extension works in desktop Chrome and Edge. A Firefox build (`BetterMoodle-firefox.zip`, experimental, load it via `about:debugging`) is attached to each release. On Android phones, install the BetterMoodle app (`BetterMoodle-android.apk` from the [latest release](https://github.com/CsPS0/BetterMoodle/releases/latest)), a native app with its own screens ([docs/android.md](docs/android.md)). On any phone you can also use the installable [web app](https://csps0.github.io/BetterMoodle/app/) ([docs/webapp.md](docs/webapp.md)).

1. Download `BetterMoodle.zip` from the [latest GitHub release](https://github.com/CsPS0/BetterMoodle/releases/latest) (or via the [website](https://csps0.github.io/BetterMoodle/)) and extract it.
2. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `BetterMoodle` folder (the one containing `manifest.json`).

Working from a clone? Load the [`extension/`](extension/) folder directly.

## Project Structure

```text
BetterMoodle/
├── extension/           # The unpacked MV3 extension (manifest, content, popup, sidepanel, options, icons)
├── android/             # Native Android app (Kotlin, Compose) on the Moodle mobile API
├── webapp/              # Installable web app (PWA) on the Moodle mobile API (see docs/webapp.md)
├── website/             # GitHub Pages site (index.html at the site root, previews)
├── docs/                # Architecture and development documentation
├── scripts/             # verify.mjs, package.mjs, test-video.mjs and test-tasks.mjs (zero-dependency Node scripts)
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

See [docs/development.md](docs/development.md), [docs/architecture.md](docs/architecture.md) and [docs/android.md](docs/android.md).

## License

MIT License — see [LICENSE](LICENSE).

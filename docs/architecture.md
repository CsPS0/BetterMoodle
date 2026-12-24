# Architecture

## Repository layout

```text
BetterMoodle/
├── extension/              # The unpacked Manifest V3 extension (load this folder in chrome://extensions)
│   ├── manifest.json
│   ├── background.js       # Service worker: downloads, side panel, Drive stream lists
│   ├── content/
│   │   ├── covers.js       # The course covers, written by scripts/covers.mjs
│   │   ├── tasks.js        # Reading and sorting the assignments of every course (no DOM, no network)
│   │   ├── content.js      # Moodle detection, DOM overhaul, calendar, media, Shadow DOM UI
│   │   ├── content.css     # Page styles, every selector scoped under html[data-mp-active="true"]
│   │   ├── eredeti.css     # The original look: only what differs from content.css
│   │   ├── drive-player.js # Embedded Drive player only (MAIN world): passes on its stream list
│   │   └── drive-relay.js  # Same frame, extension side: sends the list to the background
│   ├── download/           # Video download window: streams.js (choices), mp4.js (joiner), download.js
│   ├── popup/              # Action popup (320-400px wide, < 580px tall)
│   ├── sidepanel/          # Side panel (fluid 280-420px)
│   ├── options/            # Options page (max 680px)
│   ├── eredeti.css         # The original look: what the popup, side panel, options and download page share
│   └── icons/
├── website/                # GitHub Pages site; index.html is the site root
│   ├── index.html, styles.css, script.js
│   └── assets/             # Logo and preview screenshots
├── docs/                   # This documentation
├── scripts/
│   ├── verify.mjs          # Syntax, manifest, integrity and CSS-scope checks
│   ├── covers-art.mjs      # The drawings and colours of the course covers
│   ├── covers.mjs          # Writes the covers into the extension, web app, website and Android app
│   └── package.mjs         # Reproducible ZIP build (version stamped from the release tag)
└── .github/workflows/
    ├── release.yml         # Tag v* -> GitHub Release with BetterMoodle.zip
    └── pages.yml           # main -> deploy website/ to GitHub Pages
```

The version lives only in `extension/manifest.json`; UI surfaces read it at runtime with `chrome.runtime.getManifest().version`, and release builds overwrite it from the git tag.

The project has no build step and no runtime dependencies: `extension/` is exactly what the browser loads, and `scripts/` only use Node built-ins.

## Runtime flow (content script)

1. `isMoodlePage()` checks generic Moodle markers (keywords meta, `body[id^="page-"][class*="path-"]`, login form, core asset URLs). Non-Moodle pages are left untouched.
2. Settings load from `chrome.storage.local`; `applyVisualSettings()` sets `html[data-mp-active="true"]`, the theme preset, UI scale and, while the overhaul is active, a `darkreader-lock` meta so dark-mode extensions do not re-colour the page.
3. The app shell (sidebar, mobile top bar, Shadow DOM customizer) is built, then the route-specific overhaul runs:
   - `/my/` → calendar dashboard, or with `#bm-feladatok` the assignments of every course; where the page is at least 820px wide, a preview reads the picked assignment's page (never one that was not picked: Moodle counts it as a view) and shows it through `cleanDescription()`, an attribute allowlist
   - `/course/view.php`, `/course/section.php` → course workspace (`body[data-mp-page="course"]`)
   - `/mod/*` → module header and file pills; `/mod/supervideo/` → cinema view
   - `/login/*` → login card (keeps Moodle 5's split layout when present)
4. A requestAnimationFrame-coalesced `MutationObserver` re-applies enhancements when Moodle renders new content; it ignores BetterMoodle's own nodes and is disconnected on cleanup.

Moodle can live under a sub-path (`https://host/moodle/`); all URLs are built from `getWwwroot()`, never from `/`.

## Styling rules

- Every selector in `content.css` starts with `html[data-mp-active="true"]` or `:where(html[data-mp-active="true"])` (the latter adds no specificity), and in `eredeti.css` it also asks for `[data-mp-look="eredeti"]`. `scripts/verify.mjs` enforces this.
- The colours are the Android app's (`Theme.kt`). Every surface and the website carry their own copy, and `scripts/verify.mjs` fails when one differs.
- Courses look like school textbooks. The picture on a cover follows the subject in the course's name (a set square for maths, a quill for literature); a name that says no subject gets one of a few neutral pictures. The colours come from the course id, eight sets in all. Because the picture needs the name, a page looks the name up in the stored course list first, so a course has the same cover everywhere.
- The covers are drawn once, in `scripts/covers-art.mjs`. After changing one, run `node scripts/covers.mjs`, which writes `covers.js`, the app's `CoverArt.kt` and the blocks in the stylesheets. `scripts/verify.mjs` fails when a copy is out of date. `scripts/covers-names.txt` lists course names with the picture each should get.
- **The original look** (from before the textbooks) can be chosen in the developer settings of the extension, the web app and the Android app. The setting is `look`: `tankonyv` (default) or `eredeti`. On a Moodle page it is `html[data-mp-look]`, on the extension's own pages and in the web app `html[data-look="eredeti"]`. Its colours are in the app's `Original.kt`, and `scripts/verify.mjs` compares every copy with them. A style that only the textbooks may use is written with `[data-mp-look="tankonyv"]` in `content.css`.
- The top of the app, the extension's side menu and the top of the website are a dark band in every theme (`--bg-shell`, `--text-shell`). What stands on it uses the band's own text colours, never the page's.
- Rows sit together in one card with thin lines between them. A deadline's row is the cover, the name and course, and on the right the day over the time; `dueSide()` in `tasks.js` and `Format.dueSide()` in the app write the same words.
- The typeface is Gabarito (OFL), bundled in `extension/fonts/`, `website/assets/`, `webapp/` and the app's `res/font/`; nothing is loaded from another server. The system font takes over if a page refuses it.
- Theme presets define tokens (`--mp-bg`, `--mp-surface`, `--mp-text`, `--mp-accent`, ...) on `<html>`. Moodle 5 / Bootstrap 5 components are themed by mapping `--bs-*` variables to those tokens, not by overriding each component.
- Injected floating UI (customizer drawer, toasts, modals, the "Testreszabás" trigger) lives in open Shadow DOM roots with `:host { all: initial; }`. Their palette is written onto the host element, so they never depend on inherited page variables.
- UI scale uses a single `zoom` root (`#topofscroll`); sidebar, top bar, cinema header and login card scale on their own.

## Message contracts

| `type` | From | To | Payload | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET_PAGE_CONTEXT` | popup / side panel | content script | – | `{ ok, origin, wwwroot, hostname, siteTitle, path, overhaulMode, logoutUrl, isLogin, media }` |
| `PERFORM_SIGN_OUT` | popup / side panel | content script | – | `{ ok: true }` |
| `TRIGGER_PRIMARY_DOWNLOAD` | popup | content script | – | `{ ok }` |
| `DOWNLOAD_FILE` | any | background | `{ url, filename }` | `{ ok }` |
| `DOWNLOAD_DRIVE_VIDEO` | popup / side panel | content script | `{ url, title }` | `{ ok }` |
| `DOWNLOAD_DRIVE_VIDEO` | content script | background | `{ id, title, original }` | `{ ok, original?, needsPlayer? }` |
| `DRIVE_STREAMS` | `drive-relay.js` | background | `{ id, title, streams }` | – |
| `OPEN_SIDE_PANEL` | popup | background | `{ windowId }` | – |

## Google Drive video download

A Drive file whose owner turned off downloading has no download link, but its player still receives the video. The download button saves what the player is allowed to play:

1. The background asks Drive for the original file. If the owner allows downloading, that is what gets saved.
2. Otherwise it needs the player's stream list. The embedded player requests this list when it loads; `drive-player.js` copies the **answer** (never the request, which carries the sign-in), and the background keeps it in `chrome.storage.session` for at most 3 hours. If no player is open on the page, `content.js` loads one out of sight.
3. `download/download.html` opens with the best quality selected. Up to 360p or 720p Google usually has a finished file with sound. Higher qualities come as separate picture and sound, which `mp4.js` joins without re-encoding into one ordinary MP4 with a full index.
4. Data is written to the extension's private file storage while it downloads (a lecture does not fit in memory), then handed to the browser's download list and deleted from the private storage.

Limits: only videos the user can already play; copy-protected (encrypted) streams are refused; a video Google is still processing has no streams yet. YouTube is not covered: its button still points to outside tools. The capture depends on how Google's player works today and may need changes when Google changes it.

# Development

Requirements: a Chromium browser and Node.js 24+ (only for the scripts; the extension itself has no build step).

## Load the extension

1. Open `chrome://extensions` (or `edge://extensions`) and enable **Developer mode**.
2. Click **Load unpacked** and select the `extension/` folder.
3. After editing files, press the reload button on the BetterMoodle card and refresh the Moodle tab.

## Verify

```bash
node scripts/verify.mjs
```

Runs `node --check` on every JS file, validates `extension/manifest.json` (and that every file it references exists), scans for branding leaks and raw emoji, checks that every `content.css` selector is scoped under `html[data-mp-active="true"]`, makes sure no `vX.Y.Z` version strings are hardcoded outside the manifest, compares every copy of the colour palettes with the app's `Theme.kt` and every copy of the course covers, themes and icons with their source (`node scripts/covers.mjs` rewrites them), checks that every setting is read somewhere and has a control, that the sandbox of the plugins cannot load anything, and that the website has a single download linking the latest release. CI runs the same script.

The video joiner has its own test, which needs ffmpeg and ffprobe on the PATH:

```bash
node scripts/test-video.mjs

# Reading and sorting assignments, what is late, and more time for one student (extension/content/tasks.js)
node scripts/test-tasks.mjs

# What stands in the header of a teacher's page (extension/content/teacher.js)
node scripts/test-teacher.mjs

# What a student can do with an assignment (extension/content/student.js)
node scripts/test-student.mjs
node scripts/test-downloads.mjs

# Which cover a course gets (extension/content/covers.js)
node scripts/test-covers.mjs

# Themes: readable texts, codes, what a bad code may do (extension/core/themes.js)
node scripts/test-themes.mjs

# Plugins: descriptions, tools, permissions, and each official one (extension/plugins/)
node scripts/test-plugins.mjs

# Notifications: pages, deleting, undo, what a bad one may do (extension/content/notices.js)
node scripts/test-notices.mjs

# The loading screen: when it comes, and that it always goes (extension/content/loader.js)
node scripts/test-loader.mjs

# What administrators see
node scripts/test-admin.mjs

# Shorter names: what is replaced and what is not (extension/core/names.js); --write also writes the list for the Android app
node scripts/test-names.mjs

# Whose courses the short names, covers and pins are for (extension/core/state.js)
node scripts/test-state.mjs

# New versions: which one is later, when GitHub is asked, who is told (extension/background.js)
node scripts/test-updates.mjs

# The packages: what is in all four of them, and whose copy the browser updates (scripts/package.mjs)
node scripts/test-packages.mjs

# Reports of a problem: what they say about the browser, and that they say nothing about the user (extension/core/report.js)
node scripts/test-report.mjs

# The web app: what it makes of Moodle's answers and refusals, what it keeps and for whom, how assignments are sorted,
# what is handed in, and what is left of a formatted text (webapp/js/)
node scripts/test-webapp.mjs

# Languages: every text of the extension and the web app in English and German
node scripts/test-i18n.mjs
```

The video test makes separate picture and sound streams, joins them with `extension/download/mp4.js`, and checks that every packet comes out unchanged, at the right time, in a file ffmpeg reads without a warning.

The Android app's tests are described in [android.md](android.md#test).

## A new text, a new cover

- **Text in the extension or the web app:** write it in Hungarian inside `tr('…')` and add it with its English and German to `extension/core/words.js` (pages, popup, side panel), `words-settings.js`, `words-plugins.js`, `extension/welcome/words.js` or `webapp/js/words.js`. A text that both have must be the same in both.
- **Text in the Android app:** the same with `tr("…")` and `core/Words.kt`. `LangTest` finds what is missing.
- **Text on the website:** change `website/index.html` or `website/privacy.html`, add the translation to `scripts/site-words.mjs` and run `node scripts/covers.mjs`. Never edit `website/en/` and `website/de/` by hand.
- **Anything in `webapp/`:** run `node scripts/covers.mjs` afterwards. It writes a mark of all these files into `webapp/sw.js`, so that the copy which a phone keeps for the times without a connection is renewed.
- **README or a file in `docs/`:** run `node scripts/covers.mjs` afterwards. They are also in `website/llms-full.txt`, which AI assistants read.
- **Cover of a subject:** add it to `SUBJECTS` in `scripts/covers-art.mjs` with the beginnings of the words that mean it, its name to the word tables of the extension, the web app and the Android app, a few course names to `scripts/covers-names.txt`, and run `node scripts/covers.mjs`. Order matters: the first subject that fits wins.

## Versioning

`extension/manifest.json` is the only place a version is written (it is the local default; keep it at the latest release so local and Android builds match). The popup, options page and customizer read it at runtime via `chrome.runtime.getManifest().version`. Release builds take the version from the git tag, so the repository never needs a version bump commit.

## Local build

```bash
node scripts/package.mjs                  # dist/BetterMoodle.zip (+ dist/BetterMoodle-v<version>.zip)
node scripts/package.mjs --version 1.2.3  # same, with 1.2.3 stamped into the packaged manifest
```

The ZIP contains a single `BetterMoodle/` folder (extension files plus `LICENSE` and `README.md`).

```bash
node scripts/package.mjs --target firefox  # dist/BetterMoodle-firefox.zip (+ versioned copy)
```

The Firefox build is generated from the same sources. The packager rewrites the Chrome manifest: `background.service_worker` becomes `background.scripts` (Firefox has no extension service workers), `side_panel` becomes `sidebar_action` (the popup and background open it with `sidebarAction.open()` when `chrome.sidePanel` is missing), the `sidePanel` permission is dropped, and a Gecko add-on id is added (`bettermoodle@csps0.github.io`, Firefox 128+). Firefox has no sandboxed extension pages, so that build only has the official plugins. Firefox's default content security policy turns every `http` request of the extension's own pages into `https`, so the packager writes Chrome's default instead: some schools have no `https`. Firefox also takes the name of a download from its address and not from the server's answer; `core/download-name.js` gives it the right one. Its files sit at the ZIP root, the layout Firefox and addons.mozilla.org expect. To try it: `about:debugging` -> **This Firefox** -> **Load Temporary Add-on…** -> pick the ZIP. Temporary add-ons are removed when Firefox restarts; a permanent install needs the add-on signed on addons.mozilla.org. It was last tested in Firefox 162, with a script and a temporary profile.

```bash
node scripts/package.mjs --target store          # dist/BetterMoodle-store.zip (+ versioned copy)
node scripts/package.mjs --target firefox-store  # dist/BetterMoodle-firefox-store.zip (+ versioned copy)
```

The packages for the stores of Chrome and Firefox. How they differ from the ones above, and everything about publishing there, is in [store.md](store.md). With `--out <folder>` every package goes to another folder than `dist/`.

Builds are reproducible: the same sources and version give a byte-identical ZIP. `dist/` is git-ignored; builds are never committed.

## Release

```bash
git tag v1.0.0
git push origin v1.0.0
```

Before tagging, add a `## 1.1.0`-style section for the new version to [`CHANGELOG.md`](../CHANGELOG.md): the release workflow uses it as the release notes, followed by GitHub's generated list of changes.

`release.yml` verifies, then builds everything with the tag's version (`v1.0.0` -> `1.0.0`) and publishes it to the GitHub release:

| Asset | What it is |
| :--- | :--- |
| `BetterMoodle.zip`, `BetterMoodle-v1.0.0.zip` | Chrome / Edge extension |
| `BetterMoodle-firefox.zip`, `BetterMoodle-firefox-v1.0.0.zip` | Firefox extension |
| `BetterMoodle-webapp.zip` | The web app (`webapp/`) as static files |
| `BetterMoodle-android.apk` | Android app (`android/`) |
| `SHA256SUMS.txt` | Checksums of the above |

The Android APK is signed with the release key when the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD` are set. Without them (a fork, for example) it is signed with a throwaway key, so each new APK must replace the old one by uninstalling first. The file name is the same either way, so the website's download link keeps working.

`ci.yml` runs `verify.mjs` and packages both extension builds on every push and pull request. The website's download button always points at `https://github.com/CsPS0/BetterMoodle/releases/latest/download/BetterMoodle.zip`, so it picks up each new release automatically.

## Website (GitHub Pages)

`pages.yml` publishes the `website/` folder as the site root and the web app (`webapp/`) under `/app/` on every push to `main` that touches either folder. The site only links to release assets; it does not host extension builds.

One-time setup: **Settings -> Pages -> Build and deployment -> Source: GitHub Actions**. The site is then served at `https://csps0.github.io/BetterMoodle/`.

`scripts/covers.mjs` also writes `robots.txt`, `sitemap.txt`, `sitemap.xml`, `llms.txt` (a short guide for AI assistants) and `llms-full.txt` (the README and the docs in one file). Crawlers read `robots.txt` only at the root of a domain, so under `/BetterMoodle/` it is there for people and for the day the site gets its own domain; everything is allowed without it. The sitemap can be given to a search engine by hand, for example in Google Search Console.

The picture that Discord and other chats show for a link is `website/assets/link-<language>.png`, made by `node scripts/link-pictures.mjs`. Chats keep it for weeks, so after a change raise the number after `?v=` in the page.

To preview locally: `python -m http.server -d website` (or `npx serve website`). To preview the web app at its published path, copy `webapp/` to `app/` inside a copy of `website/` and serve that.

The pictures in `website/assets/` show a made-up school in both colour modes. The app's come from its screen tests (`android/app/build/screens/`); the extension's, and those for the store in `docs/store/`, are 1280x800 screenshots on a simulated Moodle with the same courses. Never use pictures from a real Moodle.

# Architecture

## Repository layout

```text
BetterMoodle/
├── extension/              # The unpacked Manifest V3 extension (load this folder in chrome://extensions)
│   ├── manifest.json
│   ├── background.js       # Service worker: downloads, side panel, Drive stream lists, reminders, new versions
│   ├── core/               # Shared by every page of the extension
│   │   ├── state.js        # Every setting with its default and what it accepts; reading and writing them
│   │   ├── themes.js       # The themes, working out a theme's colours, codes (BM1-...)
│   │   ├── i18n.js         # tr(): the texts in English and German, dates and numbers
│   │   ├── words*.js       # The translations; the Hungarian text is the key
│   │   ├── names.js        # The user's shorter names for courses, teachers and other texts
│   │   ├── download-name.js # Names of downloaded files, for Firefox
│   │   ├── report.js       # The text of a bug report, and GitHub's address with it
│   │   ├── ui.js           # Building elements, line icons, the BetterMoodle icons
│   │   ├── settings*.js    # The settings window: frame, chapters, plugins, styles
│   │   ├── plugin*.js      # Plugins: list and description, running them, drawing what they show
│   │   └── dress.js        # The chosen colours on the extension's own pages
│   ├── plugins/            # official/ (one file each), api.js (what a plugin gets), sandbox.html (other people's)
│   ├── content/
│   │   ├── loader.js       # Loading screen, before the page is drawn
│   │   ├── covers.js       # The course covers and drawing styles, written by scripts/covers.mjs
│   │   ├── moves.js        # Animations
│   │   ├── admin.js        # What only those see who run the site; its styling is in admin.css
│   │   ├── notices.js      # Moodle's notifications: reading, marking, taking off the list (no page needed)
│   │   ├── notices-panel.js # The panel that shows them
│   │   ├── tasks.js        # Reading and sorting the assignments of every course (no DOM, no network)
│   │   ├── teacher.js      # What stands in the header of a teacher's page (no DOM, no network)
│   │   ├── student.js      # Messages and account menu, an activity's own blocks and buttons, state of an assignment
│   │   ├── content.js      # Moodle detection, DOM overhaul, calendar, media, Shadow DOM UI
│   │   ├── content.css     # Page styles, every selector scoped under html[data-mp-active="true"]
│   │   ├── student.css     # What everybody meets: activities, messages, dialogs, blocks, the bar at the bottom, the text editor
│   │   ├── eredeti.css     # The original look: only what differs from content.css
│   │   ├── teacher.css     # The pages of teachers, every rule under body[data-mp-teacher]
│   │   ├── print.css       # What comes out of the printer, for every look, theme and role
│   │   ├── drive-player.js # Embedded Drive player only (MAIN world): passes on its stream list
│   │   └── drive-relay.js  # Same frame, extension side: sends the list to the background
│   ├── download/           # Video download window: streams.js (choices), mp4.js (joiner), download.js
│   ├── welcome/            # Opens after installing: language, school, looks, a short tour
│   ├── popup/              # Action popup (320-400px wide, < 580px tall)
│   ├── sidepanel/          # Side panel (fluid 280-420px)
│   ├── options/            # The settings window as a page of its own
│   ├── eredeti.css         # The original look: what the popup, side panel, options and download page share
│   └── icons/
├── website/                # GitHub Pages site; index.html is the site root
│   ├── index.html, privacy.html, 404.html, styles.css, script.js
│   ├── en/, de/, words.js  # The English and German pages, written by scripts/covers.mjs
│   ├── robots.txt, sitemap.*, llms*.txt # For search engines and AI assistants, written by scripts/covers.mjs
│   └── assets/             # Logo and preview screenshots
├── examples/               # Plugins, a theme and a cover pack to start from
├── docs/                   # This documentation
├── scripts/
│   ├── verify.mjs          # Syntax, manifest, integrity and CSS-scope checks
│   ├── covers-art.mjs      # The drawings and colours of the course covers
│   ├── covers-sets.mjs     # The other pictures: animals, space, shapes
│   ├── covers-draw.js      # The drawing styles
│   ├── covers.mjs          # Writes covers, themes and icons into the extension, web app, website and Android app
│   ├── site-words.mjs      # The website's texts in English and German
│   ├── site-pages.mjs      # Makes the other languages' pages from the Hungarian ones
│   ├── site-files.mjs      # robots.txt, the sitemaps, llms.txt and llms-full.txt
│   ├── link-pictures.mjs   # The picture a link shows in chats, and the store's small picture
│   ├── test-*.mjs          # Tests (see development.md)
│   └── package.mjs         # Reproducible ZIP build (version stamped from the release tag)
└── .github/workflows/
    ├── release.yml         # Tag v* -> GitHub Release with BetterMoodle.zip
    └── pages.yml           # main -> deploy website/ to GitHub Pages
```

The version lives only in `extension/manifest.json`; UI surfaces read it at runtime with `chrome.runtime.getManifest().version`, and release builds overwrite it from the git tag.

The project has no build step and no runtime dependencies: `extension/` is exactly what the browser loads, and `scripts/` only use Node built-ins.

## Runtime flow (content script)

1. `loader.js` runs at `document_start`. If the site's own `localStorage` has the colours that the last visit left there (`bm_boot`), it covers the page with the loading animation. `content.js` takes the cover away when the page is dressed; without that it goes by itself after 6 seconds. It never covers a site for the first time.
2. `isMoodlePage()` checks generic Moodle markers (keywords meta, `body[id^="page-"][class*="path-"]`, login form, core asset URLs). Non-Moodle pages are left untouched.
3. Settings load from `chrome.storage.local`; `applyVisualSettings()` sets `html[data-mp-active="true"]`, the theme preset, UI scale and, while the overhaul is active, a `darkreader-lock` meta so dark-mode extensions do not re-colour the page.
4. The app shell (sidebar, mobile top bar, trigger of the settings window) is built, then the route-specific overhaul runs:
   - `/my/` → calendar dashboard, or with `#bm-feladatok` the assignments of every course; where the page is at least 820px wide, a preview reads the page of the assignment it shows: the one that was picked, or once, when the list is ready, the one due next (`openNextTask()`; not in the Eredeti look). It reads no others, because Moodle counts each as a view, and shows it through `cleanDescription()`, an attribute allowlist
   - `/course/view.php`, `/course/section.php` → course workspace (`body[data-mp-page="course"]`)
   - `/grade/report/user/` → the course's book and name in place of Moodle's header (not in the Eredeti look)
   - `/mod/*` → module header and file pills; `/mod/supervideo/` → cinema view
   - `/login/*` → login card. Moodle 5.2 splits the page and puts a stock picture beside the form; the picture is left out, already before the page is drawn (`data-mp-login`, set by `loader.js`). A school's own text in that panel (no `.login-layout-stats`) goes under the form. The pages around it (a new password, a forgotten one, a new account) get the same card, see [Visitors, guests and the first day](#visitors-guests-and-the-first-day).
   - Every page that the user may edit or grade → `showTeacherTools()` ([Teachers](#teachers))
5. The settings window and the plugins are not part of every page: `content.js` loads their scripts when the window is opened or a plugin is on.
6. A requestAnimationFrame-coalesced `MutationObserver` re-applies enhancements when Moodle renders new content; it ignores BetterMoodle's own nodes and is disconnected on cleanup.

Moodle can live under a sub-path (`https://host/moodle/`); all URLs are built from `getWwwroot()`, never from `/`.

## Styling rules

- Every selector in `content.css` starts with `html[data-mp-active="true"]` or `:where(html[data-mp-active="true"])` (the latter adds no specificity), the same in `admin.css` and `print.css`, and in `eredeti.css` it also asks for `[data-mp-look="eredeti"]`. `scripts/verify.mjs` enforces this.
- The four base palettes are the Android app's (`Theme.kt`). Every surface and the website carry their own copy, and `scripts/verify.mjs` fails when one differs. The other themes are in `extension/core/themes.js` with five colours each; `derive()` works out the fifteen that the pages use, with readable texts. `core/Themes.kt` does the same in the app, and its test compares the two.
- Courses look like school textbooks. The picture on a cover follows the subject in the course's name (a set square for maths, a quill for literature); a name that says no subject gets one of a few neutral pictures. The colours come from the course id, eight sets in all. Because the picture needs the name, a page looks the name up in the stored course list first, so a course has the same cover everywhere.
- The covers are drawn once, in `scripts/covers-art.mjs`. The other sets of pictures (animals, space, shapes) are in `scripts/covers-sets.mjs`; a Moodle page never loads them all, the settings window saves the chosen one as `coverArt`. The drawing styles are in `scripts/covers-draw.js`, and `ui/CoverStyles.kt` does the same in the app. After changing a drawing, a style, a theme or an icon, run `node scripts/covers.mjs`, which writes `covers.js`, `cover-sets.js`, the web app's and the website's `themes.js`, the plugin list on the website, the app's `CoverArt.kt`, `ThemeList.kt`, `AppIcon.kt` and launcher icons, the files its tests compare with, and the blocks in the stylesheets. `scripts/verify.mjs` fails when a copy is out of date. `scripts/covers-names.txt` lists course names with the picture each should get.
- Courses with the same picture are found by `twins()` in `scripts/covers-draw.js` and `Cover.twins()` in the app. They compare what is drawn, not the picture's name and not the colour: in the smaller sets several subjects share a picture. A group that the user leaves as it is, is saved (`sameCovers`) and only comes back when another course joins it. Only the courses on the shelf count. The original look has no covers, so it has no message either.
- **The original look** (from before the textbooks) can be chosen in the developer settings of the extension, the web app and the Android app. The setting is `look`: `tankonyv` (default) or `eredeti`. On a Moodle page it is `html[data-mp-look]`, on the extension's own pages and in the web app `html[data-look="eredeti"]`. It has the same colours as the textbooks; what differs is the typeface, the sizes and the layout. A style that only the textbooks may use is written with `[data-mp-look="tankonyv"]` in `content.css`.
- The top of the app, the extension's side menu and the top of the website are a band in the colour of a card (`--bg-surface`).
- On the website, visitors can try the themes and covers on a small page and copy the look as a code (`website/look.js`). Its files load only when that section comes near.
- Rows sit together in one card with thin lines between them. A deadline's row is the cover, the name and course, and on the right the day over the time; `dueSide()` in `tasks.js` and `Format.dueSide()` in the app write the same words.
- The typeface is Gabarito (OFL), bundled in `extension/fonts/`, `website/assets/`, `webapp/` and the app's `res/font/`; nothing is loaded from another server. The system font takes over if a page refuses it.
- A theme defines tokens (`--bg-canvas`, `--bg-surface`, `--text-primary`, `--accent`, ...) on `<html>`. Moodle 5 / Bootstrap 5 components are themed by mapping `--bs-*` variables to those tokens, not by overriding each component.
- Injected floating UI (settings window, plugin cards, toasts, modals, the "Testreszabás" trigger) lives in closed Shadow DOM roots (a page must not press the buttons in them or read what the user writes there) with `:host { all: initial; }`. Their palette is written onto the host element, so they never depend on inherited page variables.
- UI scale uses a single `zoom` root (`#topofscroll`); sidebar, top bar, cinema header and login card scale on their own.
- Moodle has two themes of its own. Nearly everything is built on Boost. Classic has columns of blocks beside the page (`.blockcolumn`) instead of a drawer, no tabs, a button instead of the switch for editing, and the course's name at the top of an activity: see its part in `student.css`, `editSwitch()` and `initModulePageOverhaul()`. To try it: `php admin/cli/cfg.php --name=theme --set=classic`, then purge the caches.
- `print.css` is for paper, whatever the theme and the look: its own dark colours on white, no menus, bars or buttons, and lines around boxes, because most printers get no backgrounds. Its rules are in a cascade layer. An `!important` in a layer is stronger than any outside of it, so a rule there needs no long selector. A new bar or button that BetterMoodle puts on a page belongs in its list of what stays off the paper.
- `:has()` is for the element it stands on: `li:has(> input) { ... }`. When something follows it (`x:has(y) z`), the browser looks through everything below `x` at every change of the page, so `x` has to be a small box and `z` needs a class or an id. With `body` or `#region-main` there, a long page of the administration stood still for minutes. Use a class of Moodle's instead, or let the script mark the box, as with `#region-main[data-mp-own-blocks]` and `#page-header[data-mp-buttons]`. `scripts/verify.mjs` finds the slow ones.

## Teachers

- Nobody is "a teacher": the same person can teach one course and learn in another. So it is decided for each page and each assignment, by what Moodle itself puts on the page, never by a role's name.
- `body[data-mp-teacher]` stands on the pages where Moodle has its edit switch, the course's or activity's settings, or a page for grading. The styles of edit mode, grading tables and the gradebook are in the section "Teachers" of `content.css` and all ask for it, so a student's page cannot change with them. Dialogs, the drawer with the blocks and the bar at the bottom are for everybody, so they are in `student.css`.
- Moodle's edit switch and the button of its blocks are in the bar that BetterMoodle hides. The buttons beside the bell press the hidden ones: **Szerkesztés** submits Moodle's own form, **Blokkok** opens Moodle's own drawer (`body[data-mp-blocks]`).
- An assignment that the user grades has `grading: { submitted, total, waiting, url }` in `tasks.js`; a student's has no such field. Moodle 5.1 and newer send the numbers with the overview of a course. On older ones they are read from the course's list of assignments, where `total` is 0, because Moodle does not say how many could hand it in.
- On a course's page **Javítás** is there when the assignment's own page links to the grading page. Links in the description do not count, those are the teacher's text. The numbers come from one request for the whole course, sent only then.
- Plugins do not get the assignments that the user grades (`bm.tasks()`), as they are about one's own work.

### The pages of teachers

- `teacher.css` draws them, in one block under `body[data-mp-teacher]`. It comes after `eredeti.css`, so it holds for both looks; what is only for the textbook look stands under `html[data-mp-look="tankonyv"] &`. What makes edit mode work at all is still in `content.css`.
- In the textbook look every one of these pages has the same low header: the cover, the way back to the course, and the name of the page. `syncTeacherHeader()` in `content.js` builds it where the page has none (`data-page="teacher"`), and `titleOf()` in `teacher.js` says what to call the page. A heading that would say the same again gets `mp-said` and is hidden. The page of an activity itself keeps the tall header that students see (`isWorkPage()`).
- Moodle grades an assignment on a page of its own, and a whole forum in a layer over the page (`.layout.fullscreen`). Both fill the window, so BetterMoodle's bars are hidden while they are open. Whoever may grade a forum without editing it is known by the button that opens that layer.
- Rows that belong together are one card with thin lines between them: a form's sections, a table, a list of questions. Selectors and buttons above a table stand in one line and are equally high. Only the main button of a page has the accent colour.
- The table of works, the gradebook and the list of the question bank may be wider than the window, everything else has to fit. A scrolling box around them would cut off the menus of their rows. Below 768 px a table scrolls inside its own box, and lists that stand beside each other come under each other.
- Moodle moves tabs that do not fit in one row under "Tovább". In Firefox its script can run before the page is dressed, and it then measured its own, lower row. `unfoldTabs()` lets it measure again.

## Students, and what everybody shares

- BetterMoodle hides Moodle's top bar, its drawers, its footer and, on activity pages, its page header. What a user needs from them is taken from the page by `content/student.js`; it asks Moodle for nothing more. As with teachers, it goes by what Moodle put on the page.
- **Nothing that somebody wrote may get into the menu or the buttons.** Moodle leaves classes and links in posts, descriptions and messages, so a post can be made to look like Moodle's own bar, with a "sign out" that leads to another site. Whoever takes something from Moodle's bar, tabs or footer asks `BetterMoodleUI.partsOfMoodle()`, and for a link `linkOfMoodle()`, which also has to stay on this site. The link of a course's activity is `linkOfActivity()`: a row can also link to what has to be done first. `scripts/verify.mjs` finds scripts that look for these parts themselves.
- **Üzenetek** in the menu is there when Moodle's bar has its messages button; the number is that button's, and it changes with it. The user's name at the bottom of the menu opens the pages of Moodle's user menu (with the languages) and the links that the school put into its bar and footer. Logging out, switching roles, administration and links to moodle.com are left out.
- A quiz's questions, a book's contents, a lesson's menu and clock are blocks that the activity adds itself (`.block_fake`). `arrange(true)` moves them into `#mp-page-blocks`: beside the page from 1200px, above it on smaller screens. It also moves **Késznek jelölés** and the other buttons of Moodle's page header into BetterMoodle's. They are moved, not copied, so Moodle's scripts keep working. A comment keeps each one's place, and `arrange(false)` puts them back. The other blocks stay in Moodle's drawer, behind **Blokkok**.
- The text in Moodle's editor is a page in a frame. It gets the theme's colours in a `<style>` of its own, which is never part of what is saved. The page changes often (some quiz questions do it ten times a second), so a change only looks for new editors.
- On a course's page, what an assignment's row says comes from the assignment's own page (`handInOf()`): Moodle has a button there only for what is possible. When there is none, the row shows what Moodle's table says of the state: Moodle marks an oral exam and a closed assignment alike, only its sentence is different. If the page has no table of states, the row stays as it was.
- The list of courses comes from Moodle's answer in `fetchMoodleData()`. The links on a page stand in for it only when Moodle answers without a list (`mayHarvest`). No answer at all changes nothing: in Firefox every request fails when its page is left.
- **What is over is called late only while something can be done about it.** That is not so for an event that says when something opens or when an online lesson begins, for work on paper, for what is closed (Moodle says `actionable: false`), and for an assignment that has its grade although nothing was handed in. `deadlines()` in `tasks.js` marks these with `passes`. They stay among what is coming until their time is over, and then `stillDue()` leaves them out of the start page, the popup and the side panel. **Feladatok** puts such an assignment among the past ones.
- **Whoever got more time sees the new day.** Moodle's lists have only the day of the whole class. The new one is an event of its own (`extension`), without the field that Moodle's list of deadlines goes by, so it is only found with a search. `fetchMoodleData()` searches for the words that Moodle puts into its name (`MORE_TIME`), which are in the language of the teacher who gave the time. Of the two days the later one counts, because the teacher can still put it off for everybody.
- What would be late even so is looked up by its own name (`lookUp()`). That finds more time in any language, and tells for older work whether it is closed. The start page also asks Moodle's overview whether there is a grade. The answers stay in `sessionStorage` (`bm_said`) for ten minutes, bound to the sign-in: the next person at the computer may have no more time for the same assignment.
- Moodle stops at the first question that fails, and a search can fail every time: when the user once had more time in a course that was deleted since, that event stays behind. So the searches come last, the Hungarian words at the very end, and `lookUp()` asks the rest again. For such a user the new day is found once the old one is over, not before. An older Moodle knows less: before 4.5 it has no events of more time, and before 5.1 the start page does not learn of a grade without an answer.
- The lists of courses and deadlines belong to one Moodle and one user. `content.js` drops them on another site or for another user, so two Moodles in two tabs do not mix: the address in `lastMoodleWwwroot` is saved with them and says whose they are, also when they are empty. A list whose entries lead to another site is dropped as well: that address can already be the next Moodle's.
- What the user gave to courses goes by their number, and every Moodle numbers its courses from one on. So `courseStyles`, `pinnedCourses` and `sameCovers` are stored for each Moodle in `byMoodle`, under its address without the protocol. `BetterMoodleState.at()` puts those of the page's own Moodle into its state, and the popup, the side panel and the settings take those of the last one that was open. Store them only with `saveState()` or `BetterMoodleDress.save()`. Up to 1.4.0 the three were stored once for all Moodles; as long as there is no `byMoodle`, they belong to the last one that was open. A school that moves to another address counts as another Moodle.
- `content/student.css` has the styles. None of them ask for `body[data-mp-teacher]`, so they apply to everybody. A rule for one role only belongs in that role's file; one for everybody stands here once, never again in the others. Rubrics and marking guides are here too: the student sees the result.
- Moodle's small pictures are black. `student.css` finds them by their address and turns those of one colour into a grey that shows on a light and on a dark page. The kinds of files, questions and database fields also have white in them, so they are inverted, in the dark themes only.
- What sticks to an edge of the window keeps clear of the menu with three values on `body`: `--mp-beside` (its width when it stands on the left, otherwise 0), `--mp-above` (its height when it is on top, otherwise 0) and `--mp-bar` (the height of the bar on top). Multiply them by `--mp-ui-scale`. The numbers of the original look are in `eredeti.css`.

## Substitutes

- Who grades but may not edit has no edit switch and no settings among the tabs. `onStaffPage()` (section 8A of `content.js`) looks for the tabs that they do have and a student never has: reports, the log, the works, the results of a quiz, the permissions. So `body[data-mp-teacher]` means "looks after this course", not "may edit it". For editing, ask `editSwitch()`.
- Rights can be given and taken one by one, in one course or one activity. So a button follows what the assignment's own page offers: a link to the grader (`action=grader`) means **Javítás**, only the list of works (`action=grading`) means **Leadott munkák**, and nothing at all means no button (`limitAssignmentButton()`). A student's **Beadás** is never taken away by this: it asks for the staff's tabs first, on the page itself or on the assignment's, because the page of one section has no tabs.
- In Moodle's overview, `submissions` is there for whoever may grade and `submissionstatus` for whoever may hand in. An assignment with neither is nobody's to-do and is left out. A locked one comes with neither too (its name says `available: false`), but it still has to be handed in once it opens: it stays, marked **zárolt**, unless another assignment of the course shows that the user only looks at it. One with `haserror` is closed to the user, who is in no group while the groups are separate: `closedIn()` keeps it, with Moodle's reason, for the line above the list in Feladatok.
- Moodle's overview says "0 of 22" of an oral exam too, where nobody hands in anything, and nothing in it tells the two apart. So without works the text is **Nincs leadott munka**, which is true of both (`handedIn()`). On the course's page the assignment's own page tells it, and there is no text at all (`takesWorks()`).
- The numbers are Moodle's own. With separate groups they are of one's own group. With visible groups they are of the whole course, while the list of works opens on one's own group, so it can hold fewer.
- Small windows (`body.pagelayout-popup`) have no menu and no buttons on top, whoever opens them: one answer of a quiz, an activity that its teacher lets open in a window, the policies of the school.

## Administrators

- `content/admin.js` decides everything, `content/admin.css` styles it. `content.js` only asks it in the places where an administrator's page differs. `scripts/test-admin.mjs` tests the decisions.
- It goes by what Moodle put on the page, never by a role's name: whoever has `siteadminnode` in Moodle's own menu gets **Webhely kezelése**, with Moodle's own address. A manager of a single category has no such link, so a few pages (course management, cohorts, roles) are known by their id.
- `mark()` puts attributes on `<body>`: `data-mp-admin` (may open the administration), `data-mp-admin-page` (a page of it), `data-mp-admin-default` (the dashboard or profile that everybody starts with), `data-mp-bare` (Moodle left its own menu away: while it is being updated, and in a quiz's secure window), `data-mp-other` (signed in as another user). Every rule in `admin.css` asks for one of them, or for an element that only administrators get.
- A page of the administration stays Moodle's own, also when its address is under `/mod/` or `/my/`. The same page for the rights in a course belongs to the course.
- In a quiz's secure window (`body.pagelayout-secure`) there is no menu, no header with a way back, no bell and no plugin, whoever is there. Its layout is in `student.css`.
- While Moodle is being updated there is no menu, no loading screen (`loader.js`), no plugin and no request: the page grows line by line, and the site cannot answer yet.
- Signed in as another user, `saveState()` leaves out that user's courses, deadlines, teachers and notifications, no plugin runs, and neither **Feladatok** nor a course's page opens anything by itself. Moodle has no way back without signing in again, and the button says so.
- Moodle's footer is hidden, but two things in it are not for everybody to miss: the failed sign-ins (shown once, `notice()`) and what Moodle writes for developers.

## Visitors, guests and the first day

- A visitor is somebody whom Moodle still offers to sign in: nobody is signed in, or only as a guest. `here().visitor` in `content/admin.js` goes by Moodle's own link to `/login/index.php`, in its bar or footer.
- Their menu has **Bejelentkezés**, **Kezdőlap** (the school's front page) and, under **Továbbiak**, the languages and the links of the school. `homePage()` is where "back" leads: `/my/` for whoever is signed in, the front page for a visitor.
- Nothing is saved for a visitor (`toKeep()`), so the courses and deadlines of whoever signs in here are still there afterwards. Plugins rest. They also rest on every `/login/` page, where somebody may be typing a password.
- A form for signing in does not make a page the sign-in page: Moodle's "Login" block puts one beside the front page, and some themes put one in their bar. `isLoginRoute()` leaves those out.
- "Munkamenet lejárt" on the sign-in page is only for those who had a session: `bm_visitor` in `sessionStorage` remembers that this tab was only looking around, or that its user signed out. After a wrong password the page comes from itself, so Moodle's own message is enough.
- Moodle may want something before it lets a new user in: another password (`/login/change_password.php`), their missing details (`/user/edit.php`) or the policies (`/admin/tool/policy/`). It leads there from every page, also after an old session. BetterMoodle hides the menu of Moodle there, so the header of the card has the way out, **Kijelentkezés**.
- The apps cannot do this for the user: Moodle refuses their questions with the same code. They say what is missing and open the website (`onSite` in `core/MoodleApi.kt` and `webapp/js/api.js`). A few questions are not refused but answered with an empty list of courses, which would look like a user without courses and replace what is saved. Both apps ask the calendar then, which tells the truth (`askCalendar()`).

## Languages

- The texts in the code are Hungarian, and the Hungarian text is the key: `tr('{1} fájl letöltve', n)`. An entry is `[English, German]`, and each of them is one text or `[for one, for more]`. A text without a translation stays Hungarian, and `scripts/test-i18n.mjs` fails.
- The setting `language` is `auto`, `hu`, `en` or `de`. `auto` takes the first language of the browser that BetterMoodle speaks, otherwise English. The background script gives `hu` to those who had the extension before it spoke anything else.
- The language is fixed for the life of a page. Whoever changes it loads the page again; `BetterMoodleI18n.page()` translates what is written in the HTML files.
- Moodle's own texts are never translated. `content.js` recognises Moodle's pages by their ids and addresses first, and by Hungarian, English and German words only where there is nothing else.
- The web app has the same `i18n.js` (a copy) and its own `js/words.js`. The Android app has `core/Lang.kt` and `core/Words.kt` ([android.md](android.md#languages)). The website is written in Hungarian; `scripts/covers.mjs` makes `en/` and `de/` from it and stops when a text has no translation in `scripts/site-words.mjs`.

## Shorter names

- A course's name is `courseStyles[id].name`, everything else is in `names` (`{ 'what stands in Moodle': 'what to show' }`). `core/names.js` has the rules: `say(text)` gives a text as the user wants to see it.
- **A short name is only shown, never stored or compared.** Pictures of covers, sorting, deadlines, file names and what is sent to Moodle go by the original. Whoever reads a text from the page has to use `textOf()` or `pageTitle()`, which give what Moodle wrote.
- `watch(root)` shows the names in a part of the page, also in what is added later. It changes text nodes only, so links and Moodle's own scripts keep working, and it can take everything back. It leaves out what is typed, code, and parts marked `data-names="own"`, such as the settings.
- A name counts only as a whole: "Kiss Anna" is not replaced in "Kiss Annának". A course title may be an ordinary word, so it is replaced only where nothing else stands beside it. Two courses with the same title, or one called what another one is short for, can only be told apart where their number is known; elsewhere they stay as they are.
- The extension gets the teachers from each course's information page (`/course/info.php`), and only when **Nevek** is opened; Moodle does not count that as a visit to the course. The web app and the Android app ask `core_course_get_courses_by_field`.
- `webapp/js/names.js` is a copy, written by `scripts/covers.mjs`. The Android app has the same rules in `core/Names.kt`; `scripts/test-names.mjs --write` writes the list that both have to pass.
- The names are not in a shared look, because they may be other people's names. They are in the full backup, with the Moodle that each course belongs to. A backup from an older version or from the apps does not say it, so its courses are those of the Moodle that is open.

## Notifications

- Moodle's own bell is hidden with the rest of its header, so BetterMoodle draws one. The number comes from Moodle's bell, which the page has already; the list is only asked for when the panel opens. Where a site has no notifications, there is no bell.
- `content/notices.js` has no page and no `fetch` in it: it gets a function that asks Moodle. The extension gives it the page's own AJAX service, the web app its token client (`webapp/js/notices.js` is a copy, written by `scripts/covers.mjs`). The Android app does the same in `core/Aside.kt` and `NotificationsScreen`.
- **Moodle's API cannot delete a notification.** Moodle clears them away itself, by default those that were read after a week and all of them after a month. So deleting marks it as read in Moodle and saves here that it is gone: `{ to, ids }`, everything up to the notification `to` and the single `ids`, by site and user. **Összes törlése** moves `to` to the newest one on the list; whatever arrived after the list was read stays and stays unread. When Moodle refuses to mark one as read, it stays on the list.
- What is in a notification is not trusted: it is shown as text, and only links to the same Moodle open.

## New versions

- The browser updates only what came from a store. Chrome's store writes an `update_url` into the manifest of its copies. Mozilla's writes nothing, but only the packages for the stores name a `default_locale`, so either of the two marks such a copy (`updatesItself()` in `core/state.js`). For a copy from the ZIP `background.js` asks GitHub's API for the latest release: at the start of the browser and with the half-hourly alarm, but at most once a day, and after a failed try again in four hours. The request carries no cookies and nothing about the user. `updateCheck` turns it off.
- The number is saved as `updateFound`. `newVersion()` compares it with the manifest, so the notice goes away by itself after the update. The dashboard says it once (`updateLeft` is the version the user waved away), the popup and **Névjegy** as long as it is there.
- After the new files are in the folder, **Újratöltés** calls `chrome.runtime.reload()`, which reads them from the disk. The id of an unpacked extension comes from its folder, so the settings stay as long as the folder does.

## Settings, plugins and codes

- Everything is in `chrome.storage.local`; nothing is synchronised. A new setting needs a line in `SETTINGS` in `core/state.js` and a control in `core/settings-pages.js`; `scripts/verify.mjs` fails when one of the two is missing, or when nothing reads it. `LOOK` lists the settings that go into a shared look; habits stay out of it.
- What a plugin stores is under its own key, `bm_plugin:<id>`, so that no one else's reading brings it along. Reminders are in `bm_reminders`, and the background script shows them; what was done on which day is in `bm_activity`, for the streak.
- Any website can look like a Moodle, and the plugins hold personal things. So they only run on the Moodles in `pluginSites`: the first one where the user is signed in goes in by itself, another one needs a real click in **Kiegészítők**.
- An official plugin runs in the content script. Everyone else's runs in a worker inside `plugins/sandbox.html`, which has its own origin, no extension APIs and a CSP without network access. It talks to `plugin-host.js` through messages, gets only the data named in its `needs`, and never touches the page: it sends a tree of pieces, and `plugin-view.js` draws those it knows. The frame stands in a closed shadow root and answers only on the ports it is given: a script of the Moodle page that got hold of its window could put its own page there and be sent the plugins with their data.
- A code or a backup never switches on a plugin from someone else. That always takes a click in the settings, after the list of what it can see.
- Codes are read by `decode()` in `core/themes.js` (extension and web app) and `core/ShareCode.kt` (Android), and what comes out is checked field by field.

## Message contracts

| `type` | From | To | Payload | Response |
| :--- | :--- | :--- | :--- | :--- |
| `GET_PAGE_CONTEXT` | popup / side panel / background | content script | – | `{ ok, origin, wwwroot, hostname, siteTitle, path, overhaulMode, logoutUrl, isLogin, media }` |
| `PERFORM_SIGN_OUT` | popup / side panel | content script | – | `{ ok: true }` |
| `TRIGGER_PRIMARY_DOWNLOAD` | popup | content script | – | `{ ok }` |
| `DOWNLOAD_FILE` | any | background | `{ url, filename }` | `{ ok }` |
| `DOWNLOAD_DRIVE_VIDEO` | popup / side panel | content script | `{ url, title }` | `{ ok }` |
| `DOWNLOAD_DRIVE_VIDEO` | content script | background | `{ id, title, original }` | `{ ok, original?, needsPlayer? }` |
| `DRIVE_STREAMS` | `drive-relay.js` | background | `{ id, title, streams }` | – |
| `OPEN_SIDE_PANEL` | popup | background | `{ windowId }` | – |
| `LOOK_FOR_UPDATE` | settings window | background | – | `{ ok, newer }` |
| `RELOAD_EXTENSION` | settings window | background | – | – |

## Google Drive video download

A Drive file whose owner turned off downloading has no download link, but its player still receives the video. The download button saves what the player is allowed to play:

1. The background asks Drive for the original file. If the owner allows downloading, that is what gets saved.
2. Otherwise it needs the player's stream list. The embedded player requests this list when it loads; `drive-player.js` copies the **answer** (never the request, which carries the sign-in), and the background keeps it in `chrome.storage.session`, where it goes when the browser is closed; after 3 hours it is not used any more. Drive's player stands in other websites too, so the background first asks the page around it (`GET_PAGE_CONTEXT`): only `content.js` in a Moodle answers, and without an answer nothing is kept. If no player is open on the page, `content.js` loads one out of sight.
3. `download/download.html` opens with the best quality selected. Up to 360p or 720p Google usually has a finished file with sound. Higher qualities come as separate picture and sound, which `mp4.js` joins without re-encoding into one ordinary MP4 with a full index.
4. Data is written to the extension's private file storage while it downloads (a lecture does not fit in memory), then handed to the browser's download list and deleted from the private storage.
5. After an error, **Újra** starts again. When the stream list is missing or its links have died, it first reads `chrome.storage.session` again, so it works once the player on the Moodle page has loaded a new one. A format that cannot be saved offers no **Újra**.

Limits: only videos the user can already play; copy-protected (encrypted) streams are refused; a video Google is still processing has no streams yet. YouTube is not covered: its button still points to outside tools. The capture depends on how Google's player works today and may need changes when Google changes it.

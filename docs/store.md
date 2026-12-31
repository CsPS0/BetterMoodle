# Publishing in the stores of Chrome and Firefox

How to put the extension in the [Chrome Web Store](https://chromewebstore.google.com/) and on [addons.mozilla.org](https://addons.mozilla.org/), the store of Firefox, with every text that their forms ask for. Edge, Brave, Opera and Vivaldi install from Chrome's store too. The rules were read on the stores' own pages on 29 December 2026; links are at the end.

In a store the browser keeps the extension up to date by itself, nobody needs developer mode, and Firefox no longer forgets it when it closes. A copy from a store does not look for new versions on GitHub.

Read [What may go wrong](#what-may-go-wrong) before you pay or accept anything.

## What you do once

Only you can do these. They need no package, so you can do them before the release.

**For Chrome**

1. **A Google account for this.** Google recommends a separate one, because its email address can never be changed later. Turn on 2-step verification: nobody can publish without it. The agreement is a contract, so the account has to belong to somebody of legal age; if you are younger, a parent can open it.
2. **Register** at the [developer dashboard](https://chrome.google.com/webstore/devconsole): accept the agreement and pay the one-time fee. Google's pages do not say how much it is. In 2020 it was [5 US dollars](https://blog.chromium.org/2020/03/new-developer-dashboard-and.html), so look at the screen before you pay.
3. **On the Account page** write a publisher name and a contact email, and confirm the email with the link that arrives. **Everybody can see both** on the store page, so do not use your private address or, if you do not want it there, your full name.
4. **Say that you are a non-trader**, if this stays a free hobby project. The European Union asks this. The verified details of a trader are public.

**For Firefox**

1. **A Mozilla account:** press **Register** at the top of [addons.mozilla.org](https://addons.mozilla.org/). It costs nothing. Addresses of throwaway mail services are not accepted.
2. **A display name**, in your profile on that site. Everybody can see it. The name in the Mozilla account itself does not appear there.
3. **The agreement.** At the first upload you accept Mozilla's [distribution agreement](https://extensionworkshop.com/documentation/publish/firefox-add-on-distribution-agreement/). In it you promise that you have the rights to everything in the add-on, its name too. It is a contract, so ask a parent if you are not of legal age.

**For both:** the website must be live with the [privacy page](https://csps0.github.io/BetterMoodle/en/privacy.html).

## The packages

The release workflow makes them for every tag. Open its run under [Actions](https://github.com/CsPS0/BetterMoodle/actions/workflows/release.yml) and download **BetterMoodle-stores** at the bottom of the page. That is a ZIP with these three files in it, which GitHub keeps for 90 days.

| File | For |
| :--- | :--- |
| `BetterMoodle-store.zip` | Chrome Web Store |
| `BetterMoodle-firefox-store.zip` | addons.mozilla.org |
| `BetterMoodle-source.zip` | addons.mozilla.org, where it asks for the source code |

To make them by hand, start from the tag and not from a branch:

```bash
git archive --format zip --output BetterMoodle-source.zip vX.Y.Z
# extract it to a new folder, and in there:
node scripts/package.mjs --target store --version X.Y.Z
node scripts/package.mjs --target firefox-store --version X.Y.Z
```

They differ from the ZIPs on GitHub in this: the files are at the root of the ZIP, the short description is in it in English, Hungarian and German, so that the stores let you write the page in all three, and they do not ask for `activeTab`, which the access to every site already covers. Each upload needs a higher number than the last.

Try them first. Chrome: extract the ZIP to a new folder and load that at `chrome://extensions`. Firefox: `about:debugging` → **This Firefox** → **Load Temporary Add-on…** → the ZIP.

## Chrome Web Store

**Add new item** → choose `BetterMoodle-store.zip` → go through the tabs on the left. Nothing is public until you press **Submit for review**.

### Store listing

| Field | What to give |
| :--- | :--- |
| Description | [below](#description), one for each language at the top of the page |
| Category | Education |
| Language | English |
| Store icon | `extension/icons/icon-128.png` |
| Screenshots | the five for each language in [`docs/store/`](store/), 1280×800: `en-1-dashboard.png` and so on. They show a made-up school, in version 1.4.0; look whether they are still right |
| Small promo tile | [`docs/store/tile.png`](store/tile.png), 440×280 |
| Marquee promo tile | leave empty |
| Homepage URL | `https://csps0.github.io/BetterMoodle/` |
| Support URL | `https://github.com/CsPS0/BetterMoodle/issues` |
| Mature content | No |

### Privacy

**Single purpose**

```text
Makes the user's own Moodle learning site easier to use: it restyles its pages and gathers the assignments, deadlines, notifications and files of the user's courses in one place.
```

**Why each permission is needed**

| Permission | Text for the form |
| :--- | :--- |
| `storage` | Keeps the user's settings, the names, deadlines and teachers of their courses, and the shorter names the user gave them, so that the popup and the side panel can show them. Everything stays in the browser. |
| `downloads` | Saves a course file or video when the user presses its download button. |
| `sidePanel` | Shows the deadlines, courses and media of the open Moodle page in the browser's side panel when the user opens it. |
| `scripting` | Loads parts of the extension's own packaged code (the settings window, the notification list, a plugin) into the Moodle page only when the user opens them, so that pages load faster. No code from the internet. |
| `alarms` | Updates the number of tasks due soon on the toolbar button, and wakes the extension for a reminder that the user set. |
| `notifications` (optional) | Shows the reminders of the Deadline reminder plugin. Asked for only when the user turns that on. |
| Host permission `*://*/*` | Every school runs Moodle at its own address, and there is no list of them, so the extension cannot name the sites in advance. On each page a small script looks for the marks of Moodle and does nothing if they are missing. In embedded players of drive.google.com a second script reads the links of the video, so that the user can save it; they are kept only if the page around the player is a Moodle. |

**Remote code:** choose **No, I am not using remote code**. The extension loads no code from the internet. Code that a user pastes in as a plugin runs only in a sandboxed page, which Google's [rule](https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements) exempts as long as a reviewer can see what the extension does. The test instructions say it.

**Data usage:** tick **Personally identifiable information** and **Website content**, and leave the others empty. Nothing is sent to you, but Google also counts [what stays on the user's computer](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq), and saying "nothing" while something is stored is on its list of common reasons for refusal. The extension keeps the names of teachers (personal information) and the names, deadlines and files of courses (website content). Tick the three statements below the list. They are true: nothing is sold, used for anything else, or used to decide about credit.

**Privacy policy:** `https://csps0.github.io/BetterMoodle/en/privacy.html`

### Distribution

Free, all regions. For the first weeks **Unlisted** is a good choice: whoever has the link can install it, but the search does not show it. The review is the same. Later choose **Public** here and submit again.

### Test instructions

The reviewers need a Moodle to try it on. Moodle runs a public demo school whose accounts are printed on its sign-in page, so you never give anyone your own.

```text
1. Open https://school.moodledemo.net/ and sign in as "Student". The username and password are printed on the sign-in page. (This is Moodle's public demo. It is reset every hour.)
2. The dashboard has the new look. "Assignments" in the menu on the left lists the assignments of every course.
3. Open a course. Files have "Open" and "Download" buttons.
4. "Customise" at the top right opens the settings. The BetterMoodle switch in the popup turns the new look off.

Videos: courses embed videos from Google Drive and YouTube. The download button of a Drive video saves the file or, if its owner turned off downloading, the picture and sound that Drive's player loads for this user. The one of a YouTube video opens a window with a link to cobalt.tools and a command for yt-dlp; the extension itself saves nothing from YouTube.

Plugins: those in the settings are part of the package. A user may also paste the code of a plugin that they wrote. That code is never downloaded by the extension. It runs in a sandboxed page (plugins/sandbox.html) whose policy is default-src 'none', so it cannot reach the network, extension APIs or the page. It can only ask for the few things listed in docs/plugins.md, which the user has to allow.
```

If the field takes only 500 characters:

```text
Open https://school.moodledemo.net/ (Moodle's public demo) and sign in as "Student"; the password is printed there. The dashboard has the new look, "Assignments" lists those of every course. In a course, files have "Open" and "Download". Drive videos can be saved even if their owner turned that off; for YouTube a window links to cobalt.tools and names yt-dlp. Plugins that a user pastes in run only in plugins/sandbox.html, without network and extension APIs. All details: docs/store.md on GitHub.
```

Try these steps yourself once before you send them: the demo may have changed.

### Submit

**Submit for review**. In the window that opens you can untick automatic publishing; then you press the button yourself when the review is done, within 30 days. The review usually takes a few days, and with access to every site it may take weeks. The answer comes by email.

## Firefox: addons.mozilla.org

1. [Submit a New Add-on](https://addons.mozilla.org/developers/addon/submit/) → **On this site** → choose `BetterMoodle-firefox-store.zip`. The check finds no errors and about sixty warnings. The notes for the reviewers explain them, and you can continue.
2. **Platform:** Firefox. Not Firefox for Android: the package is not made for it, and phones have the app.
3. **Source code: Yes**, and upload `BetterMoodle-source.zip`. Mozilla wants it when a script writes a file of the package, and ours writes two: the drawings of the covers. It has to be added to every later version too.
4. The form:

| Field | What to give |
| :--- | :--- |
| Name | BetterMoodle |
| Add-on URL | `bettermoodle`, or another one if that is taken |
| Summary | below, at most 250 characters |
| Description | [below](#description), the same as in Chrome's store |
| This add-on is experimental | No. With a tick it is shown less |
| This add-on requires payment | No |
| Categories | Appearance, and Alerts & Updates. There is none for education |
| Support email | leave it empty if the form lets you, because it is public |
| Support website | `https://github.com/CsPS0/BetterMoodle/issues` |
| License | MIT |
| This add-on has a privacy policy | tick it, and give the text below |
| Notes for Reviewers | below. Write the version in place of X.Y.Z |

5. **Submit Version**. It is signed and published within about a day, or later if a person looks at it first. A person may also look at it at any time after that.
6. Then open the add-on's **Edit Product Page** and add the icon (`extension/icons/icon-128.png`), the pictures, the homepage `https://csps0.github.io/BetterMoodle/`, the tags `dark mode` and `download`, and the texts in Hungarian and German. The pictures are the same for every language, so take the English ones; only their captions are translated.

**Summary**

```text
Assignments of every course in one list, a calendar, a new look, and buttons that save files and videos, for any Moodle site. No server, no ads, no tracking. An independent project, not made by Moodle.
```

```text
Minden kurzusod feladatai egy listában, naptár, új kinézet, és gombok a fájlok és videók mentéséhez, bármelyik Moodle-oldalon. Nincs szervere, hirdetése, követése. Független projekt, nem a Moodle készíti.
```

```text
Die Aufgaben aller Kurse in einer Liste, ein Kalender, ein neues Aussehen und Knöpfe zum Speichern von Dateien und Videos, für jedes Moodle. Kein Server, keine Werbung, kein Tracking. Unabhängiges Projekt, nicht von Moodle.
```

**Privacy policy**

```text
BetterMoodle has no server. Its makers receive nothing of what you do, and there are no statistics, ads or tracking in it.

What it stores, only in your browser: your settings, the address of your school's Moodle, the names of your courses and teachers, your deadlines, and what the plugins keep, such as your notes or the days you studied on. Also the titles and links of the Google Drive videos in your Moodle, but only until you close the browser. Removing the extension deletes all of it. Only the colours of the loading screen stay, in the storage of your Moodle's own page.

What it connects to: your school's Moodle, with your sign-in, and Google for videos on Google Drive. Videos on YouTube and Vimeo play in their own players. If you give the address of a picture for the background, it is loaded from there. "Report a problem" opens a page of GitHub that gets the version, the type of the browser, the language, the theme and the names of the plugins, and the cobalt.tools button for a YouTube video opens that site with the address of the video. Both happen only when you press the button.

The data is used only to show it to you. Nobody sells it.

In English, Hungarian and German: https://csps0.github.io/BetterMoodle/en/privacy.html
```

**Notes for Reviewers**

```text
HOW TO TRY IT
1. Open https://school.moodledemo.net/ (Moodle's public demo, reset every hour) and sign in as "Student". The username and password are printed on the sign-in page.
2. The dashboard has the new look. "Assignments" in the menu lists the assignments of every course.
3. Open a course: files have "Open" and "Download" buttons. "Customise" at the top right opens the settings.
The toolbar button opens the popup, which switches the new look off and opens the sidebar.

SOURCE CODE
Plain JavaScript: nothing is minified or bundled, and there are no libraries. A script of ours writes two files, content/covers.js and core/cover-sets.js (the drawings of the covers), and scripts/package.mjs adapts the manifest to Firefox. To build the package from the source ZIP, with Node 24 and nothing to install:
  node scripts/covers.mjs
  node scripts/package.mjs --target firefox-store --version X.Y.Z
Result: dist/BetterMoodle-firefox-store.zip

PERMISSIONS
*://*/*: every school runs Moodle at its own address. isMoodlePage() in content/content.js looks for the marks of Moodle, and nothing else happens on other pages. The two content/drive-*.js files run in embedded Drive players; background.js keeps the list of streams only if the page around the player is a Moodle.
scripting: puts packaged files (settings window, notifications, plugins) into the Moodle page when they are needed.
downloads: saves a file or video when the user presses its button.
storage, alarms: the user's settings, courses, deadlines and reminders, all in the browser.

DATA
Nothing goes to us. Requests go to the user's own Moodle, to Google or YouTube when the user plays a video in a course, to Google when the user saves a Drive video, and to the address of a background picture if the user sets one.

VIDEOS
The download button of a Drive video saves the file or, if its owner turned off downloading, the picture and sound that Drive's player loads for this user. The one of a YouTube video opens a window with a link to cobalt.tools and a command for yt-dlp; the extension itself saves nothing from YouTube.

WARNINGS OF THE VALIDATOR
innerHTML: text from Moodle goes through escapeHtml() first. The description of an assignment is HTML that a teacher wrote; cleanDescription() in content/content.js removes scripts, styles, forms and every attribute that is not on its list.
sidePanel.open: called only where it exists, in Chrome. In Firefox the same code calls sidebarAction.open().
data_collection_permissions: older versions of Firefox ignore it.
content_security_policy: Firefox's default would turn the requests of the extension's own pages into https, and some schools have no https.
```

**Captions of the pictures**

| Picture | English | Hungarian | German |
| :--- | :--- | :--- | :--- |
| 1 | The dashboard with the calendar and your deadlines | Az irányítópult a naptárral és a határidőiddel | Das Dashboard mit Kalender und Terminen |
| 2 | Assignments of every course in one list | Minden kurzus feladatai egy listában | Die Aufgaben aller Kurse in einer Liste |
| 3 | A course with its files and videos | Egy kurzus a fájljaival és a videóival | Ein Kurs mit seinen Dateien und Videos |
| 4 | Choose a theme or make your own | Válassz témát, vagy készíts sajátot | Wähle ein Design oder mach dein eigenes |
| 5 | Plugins: a timetable, to-dos, flashcards and more | Kiegészítők: órarend, teendők, tanulókártyák és mások | Plugins: Stundenplan, To-dos, Lernkarten und mehr |

## Description

For both stores. The part about what is stored has to stay in it: Google wants people to be told before they install.

**English**

```text
BetterMoodle gives your school's Moodle a new look and puts what you have to do in one place.

• All assignments in one list: every course, sorted by deadline, with what is overdue on top. Click one to read the task and see your files without opening it.
• A calendar and your deadlines on the first page.
• Every course gets a drawn textbook cover, so you find it at a glance. More than fifty subjects have their own drawing, and you can choose another one or another colour.
• Light and dark themes, or your own. Fonts, sizes, backgrounds, icons, keyboard shortcuts.
• Notifications you can delete, not only mark as read.
• Buttons to open and download the files and videos of a course.
• Plugins: a timetable, your own to-dos, a focus timer, flashcards, a countdown and more. Turn on only what you want.
• For teachers too: the works that wait for a grade are in the same list, and editing and grading have the same look.
• In English, Hungarian and German.

It works with any Moodle site where you can sign in. Turn it off with one switch and you see Moodle as it was.

To do this, it reads the pages of your Moodle and keeps your settings, the names of your courses and teachers, and your deadlines in your browser. None of it is sent to us: there is no server, no ads and no tracking. It is free and open source: https://github.com/CsPS0/BetterMoodle

BetterMoodle is an independent project. It is not made or endorsed by Moodle Pty Ltd. Moodle is a registered trademark of Moodle Pty Ltd.
```

**Hungarian**

```text
A BetterMoodle új kinézetet ad az iskolád Moodle-oldalának, és egy helyre teszi, amit meg kell csinálnod.

• Minden feladat egy listában: az összes kurzusodé, határidő szerint, legfelül azzal, ami lejárt. Egy kattintással elolvasod a feladatot és látod a fájljait, anélkül hogy megnyitnád.
• Naptár és határidők rögtön a kezdőlapon.
• Minden kurzus kap egy rajzolt tankönyvborítót, így egy pillantással megtalálod. Több mint ötven tantárgynak van saját rajza, és választhatsz másikat vagy más színt.
• Világos és sötét témák, vagy a sajátod. Betűk, méretek, hátterek, ikonok, gyorsbillentyűk.
• Értesítések, amiket törölni is lehet, nem csak olvasottnak jelölni.
• Gombok a kurzus fájljainak és videóinak megnyitásához és letöltéséhez.
• Kiegészítők: órarend, saját teendők, fókuszidő, tanulókártyák, visszaszámláló és mások. Csak azt kapcsolod be, ami kell.
• Tanároknak is: a javításra váró munkák ugyanabban a listában vannak, a szerkesztés és az értékelés pedig ugyanígy néz ki.
• Magyarul, angolul és németül.

Bármelyik Moodle-oldalon működik, ahová be tudsz jelentkezni. Egy kapcsolóval kikapcsolod, és a Moodle olyan, mint volt.

Ehhez elolvassa a Moodle-od oldalait, és a böngésződben megőrzi a beállításaidat, a kurzusaid és a tanáraid nevét és a határidőidet. Ebből semmi sem jut el hozzánk: nincs szervere, nincs benne hirdetés és követés. Ingyenes és nyílt forráskódú: https://github.com/CsPS0/BetterMoodle

A BetterMoodle független projekt. Nem a Moodle Pty Ltd készíti, és nem is támogatja. A Moodle a Moodle Pty Ltd bejegyzett védjegye.
```

**German**

```text
BetterMoodle gibt dem Moodle deiner Schule ein neues Aussehen und bringt alles, was du tun musst, an einen Ort.

• Alle Aufgaben in einer Liste: aus jedem Kurs, nach Termin sortiert, Überfälliges ganz oben. Ein Klick zeigt den Aufgabentext und deine Dateien, ohne die Seite zu öffnen.
• Kalender und Abgabetermine gleich auf der ersten Seite.
• Jeder Kurs bekommt ein gezeichnetes Schulbuchcover, damit du ihn auf einen Blick findest. Über fünfzig Fächer haben ein eigenes Bild, und du kannst ein anderes Bild oder eine andere Farbe wählen.
• Helle und dunkle Designs oder dein eigenes. Schriften, Größen, Hintergründe, Symbole, Tastenkürzel.
• Benachrichtigungen, die du auch löschen kannst, nicht nur als gelesen markieren.
• Knöpfe zum Öffnen und Herunterladen der Dateien und Videos eines Kurses.
• Plugins: Stundenplan, eigene To-dos, Fokuszeit, Lernkarten, Countdown und mehr. Du schaltest nur ein, was du brauchst.
• Auch für Lehrkräfte: Was auf eine Bewertung wartet, steht in derselben Liste, und Bearbeiten und Bewerten sehen genauso aus.
• Auf Deutsch, Englisch und Ungarisch.

Es funktioniert mit jedem Moodle, bei dem du dich anmelden kannst. Ein Schalter, und Moodle sieht wieder aus wie vorher.

Dafür liest es die Seiten deines Moodle und behält deine Einstellungen, die Namen deiner Kurse und Lehrkräfte und deine Termine in deinem Browser. Nichts davon geht an uns: kein Server, keine Werbung, kein Tracking. Kostenlos und quelloffen: https://github.com/CsPS0/BetterMoodle

BetterMoodle ist ein unabhängiges Projekt. Es wird nicht von Moodle Pty Ltd hergestellt oder unterstützt. Moodle ist eine eingetragene Marke von Moodle Pty Ltd.
```

## When it is published

Put the store links on the website and in the README, in place of the steps with the ZIP.

**Every new version:** push the release tag as usual and download the packages of that release.

- Chrome: the item's **Package** tab → **Upload new package** → **Submit for review**.
- Firefox: the add-on's page → **Upload New Version**, with `BetterMoodle-source.zip` again. Always on that page, or Mozilla takes it for another add-on.

People get it by themselves within a day or so.

**People who have it from the ZIP** should first save their settings in the settings window (**Save and share**), install from the store, load the settings there, and then remove the old one. To Chrome these are two extensions, and with both on the pages would be changed twice.

## What may go wrong

These are not certain. They are what a reviewer, or Moodle, may object to.

1. **The name.** Moodle's [trademark rules](https://moodle.com/trademarks/) do not allow "Moodle" in the name of other software without permission. They can ask a store to take the extension down at any time. Describing software that works with Moodle is allowed. The safe way is to ask first, at the address given there (trademarks@moodle.com).
2. **Saving videos that the owner did not let people download.** The extension can save a Google Drive video even if its owner turned downloading off (`downloadDriveVideo()` in `background.js`, the two `content/drive-*.js` files and `download/`). Google's rules forbid helping with the unauthorized download of copyrighted content.
3. **YouTube.** The window behind the download button of a YouTube video links to cobalt.tools and names yt-dlp (`openDownloadOptionsModal()` in `content/content.js`). "The extension is facilitating download of YouTube videos" is on Google's list of [common reasons](https://developer.chrome.com/docs/webstore/troubleshooting) for refusal, so in Chrome's store this is the likeliest one.
4. **Access to every site.** The review is longer, and the browser warns at the installation: "Read and change all your data on all websites". The way out would be to ask for each school's address when it is first used.
5. **Plugins that people paste in** (Chrome only). See **Remote code** above. A reviewer may see it differently. Then the store build has to go without them, as the Firefox build does.

### If a store says no

- The email says which rule it was. Take out or change that, and send a new version **of the same item**. Do not send the same package again: serious or repeated violations can cost the developer account, and with Google that goes for copyright too.
- If you think that they are wrong, appeal. Google allows one appeal for each decision, Mozilla's email has a link.
- **Another name:** change `name` in `extension/manifest.json` and in the texts, and for Firefox also in the form, and send that as a new version. People who already have the extension keep it.
- **Never upload it as a second item or from a second account** to get around a refusal or a removal. Google closes accounts [for that](https://developer.chrome.com/docs/webstore/program-policies/enforcement) at once.
- Answer Mozilla's emails soon. An add-on whose developer does not react can be turned off in every Firefox.

## The stores' own pages

Chrome:

- [Register](https://developer.chrome.com/docs/webstore/register), [publish](https://developer.chrome.com/docs/webstore/publish), [update](https://developer.chrome.com/docs/webstore/update), [review](https://developer.chrome.com/docs/webstore/review-process)
- [Listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [pictures](https://developer.chrome.com/docs/webstore/images), [privacy tab](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), [distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution)
- [Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies), [reasons for refusal](https://developer.chrome.com/docs/webstore/troubleshooting)

Firefox:

- [Submitting an add-on](https://extensionworkshop.com/documentation/publish/submitting-an-add-on/), [source code](https://extensionworkshop.com/documentation/publish/source-code-submission/), [a good listing](https://extensionworkshop.com/documentation/develop/create-an-appealing-listing/)
- [Add-on policies](https://extensionworkshop.com/documentation/publish/add-on-policies/), [what a refusal means](https://extensionworkshop.com/documentation/publish/what-does-review-rejection-mean-to-users/), [when an add-on is blocked](https://extensionworkshop.com/documentation/publish/add-ons-blocking-process/)

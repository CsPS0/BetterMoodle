# Publishing in the Chrome Web Store

How to put the extension in the [Chrome Web Store](https://chromewebstore.google.com/), with every text that its form asks for. Edge, Brave, Opera and Vivaldi install from the same page. The rules were read on Google's pages in December 2026; links are at the end.

In the store the browser keeps the extension up to date by itself, nobody needs developer mode, and there is no folder that must stay in its place. A copy from the store does not look for new versions on GitHub.

## Before the first upload

You need these once, and only you can do them:

1. **A Google account for this.** Google recommends a separate one, because its email address can never be changed later. Turn on 2-step verification. The agreement is a contract, so the account has to belong to somebody of legal age; if you are younger, a parent can open it.
2. **Register** at the [developer dashboard](https://chrome.google.com/webstore/devconsole): accept the agreement and pay the one-time fee (5 US dollars).
3. **On the Account page** write a publisher name and a contact email, and confirm the email with the link that arrives. **Everybody can see both** on the store page, so do not use your private address or, if you do not want it there, your full name.
4. **Say that you are a non-trader**, if this stays a free hobby project. The European Union asks this. The verified details of a trader are public.
5. **The website must be live** with the privacy page, because the form asks for its address: <https://csps0.github.io/BetterMoodle/en/privacy.html>.

Read [What may go wrong](#what-may-go-wrong) before you pay.

## Make the package

```bash
node scripts/package.mjs --target store --version 1.4.0
```

This writes `dist/BetterMoodle-store.zip`. Use the number of the release you are making; each upload needs a higher one than the last. It differs from the ZIP on GitHub in this: the files are at the root of the ZIP, the short description is in it in English, Hungarian and German, so the store lets you write the page in all three, and it does not ask for `activeTab`, which it does not need.

Try it first: extract it to a new folder and load that at `chrome://extensions`.

## Upload

**Add new item** → choose `dist/BetterMoodle-store.zip` → go through the tabs on the left. Nothing is public until you press **Submit for review**.

### Store listing

| Field | What to give |
| :--- | :--- |
| Description | below, one for each language at the top of the page |
| Category | Education |
| Language | English |
| Store icon | `extension/icons/icon-128.png` |
| Screenshots | the five for each language in [`docs/store/`](store/), 1280×800: `en-1-dashboard.png` and so on. They show a made-up school |
| Small promo tile | [`docs/store/tile.png`](store/tile.png), 440×280 |
| Marquee promo tile | leave empty |
| Homepage URL | `https://csps0.github.io/BetterMoodle/` |
| Support URL | `https://github.com/CsPS0/BetterMoodle/issues` |
| Mature content | No |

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
• In English, Hungarian and German.

It works with any Moodle site where you can sign in. Turn it off with one switch and you see Moodle as it was.

It has no server, no ads and no tracking. Your settings stay in your browser. It is free and open source: https://github.com/CsPS0/BetterMoodle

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
• Magyarul, angolul és németül.

Bármelyik Moodle-oldalon működik, ahová be tudsz jelentkezni. Egy kapcsolóval kikapcsolod, és a Moodle olyan, mint volt.

Nincs szervere, nincs benne hirdetés és követés. A beállításaid a böngésződben maradnak. Ingyenes és nyílt forráskódú: https://github.com/CsPS0/BetterMoodle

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
• Auf Deutsch, Englisch und Ungarisch.

Es funktioniert mit jedem Moodle, bei dem du dich anmelden kannst. Ein Schalter, und Moodle sieht wieder aus wie vorher.

Kein Server, keine Werbung, kein Tracking. Deine Einstellungen bleiben in deinem Browser. Kostenlos und quelloffen: https://github.com/CsPS0/BetterMoodle

BetterMoodle ist ein unabhängiges Projekt. Es wird nicht von Moodle Pty Ltd hergestellt oder unterstützt. Moodle ist eine eingetragene Marke von Moodle Pty Ltd.
```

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
| Host permission `*://*/*` | Every school runs Moodle at its own address, and there is no list of them, so the extension cannot name the sites in advance. On each page a small script looks for the marks of Moodle and does nothing if they are missing. On drive.google.com it reads the address of a video that a course embeds, so that the user can save it. |

**Remote code:** choose **No, I am not using remote code**. Everything that runs is in the package.

**Data usage:** leave every kind of data unticked, because nothing is collected: no data reaches you or anyone else. Tick the three statements below it. They are true: nothing is sold, used for anything else, or used to decide about credit.

**Privacy policy:** `https://csps0.github.io/BetterMoodle/en/privacy.html`

### Distribution

Free, all regions. For the first weeks **Unlisted** is a good choice: whoever has the link can install it, but the search does not show it. The review is the same, and you can change it to **Public** later.

### Test instructions

The reviewers need a Moodle to try it on. Moodle runs a public demo school whose accounts are printed on its sign-in page, so you never give anyone your own.

```text
1. Open https://school.moodledemo.net/ and sign in as "Student". The username and password are printed on the sign-in page. (This is Moodle's public demo. It is reset regularly.)
2. The dashboard has the new look. "Assignments" in the menu on the left lists the assignments of every course.
3. Open a course. Files have "Open" and "Download" buttons.
4. "Customise" at the top right opens the settings. The BetterMoodle switch in the popup turns the new look off.

About "Plugins" in the settings: the plugins listed there are part of the package. A user may also paste the code of a plugin that they wrote. That code is never downloaded by the extension. It runs in a sandboxed page (plugins/sandbox.html) whose policy is default-src 'none', so it cannot reach the network, extension APIs or the page. It can only ask for the few things listed in docs/plugins.md, which the user has to allow.
```

Try these steps yourself once before you send them: the demo may have changed.

## Submit, and after

**Submit for review**. In the window that opens you can untick automatic publishing; then you press the button yourself when the review is done, within 30 days. The review usually takes a few days, and with access to every site it may take weeks. The answer comes by email.

When it is published, put the store link on the website and in the README, in place of the steps with the ZIP.

**Every new version:** push the release tag as usual, run the command above with the same number, and on the **Package** tab choose **Upload new package** → **Submit for review**. Users get it by themselves within a day or so.

**People who have it from the ZIP** should first save their settings in the settings window (**Save and share**), install from the store, load the settings there, and then remove the old one. To the browser these are two extensions, and with both on the pages would be changed twice.

## What may go wrong

These are not certain. They are the things that a reviewer, or Moodle, may object to. You have to decide about them; nothing was changed because of them.

1. **The name.** Moodle's [trademark rules](https://moodle.com/trademarks/) do not allow "Moodle" in the name of other software. They can ask Google to take the item down. Describing software that works with Moodle is allowed. Ask first at the address given there (trademarks@moodle.com), or publish under another name and say in the description that it is for Moodle.
2. **Saving videos that the owner did not let people download.** The extension can save a Google Drive video even if its owner turned downloading off. The store forbids helping to get around access limits, so this is the likeliest reason for a refusal. If it happens, a store build that saves only downloadable videos is a small change.
3. **Access to every site.** The review is longer, and the browser warns at the installation: "Read and change all your data on all websites". The way out would be to ask for each school's address when it is first used.
4. **Plugins that people paste in.** The store forbids code from outside the package. This code is written by the user and shut in a sandbox, and the test instructions say so, but a reviewer may see it differently. Then the store build has to go without them, as the Firefox build does.

A refusal names the rule and costs nothing: you change the package and send it again, or write an appeal.

## Google's own pages

- [Register](https://developer.chrome.com/docs/webstore/register), [publish](https://developer.chrome.com/docs/webstore/publish), [update](https://developer.chrome.com/docs/webstore/update)
- [Listing](https://developer.chrome.com/docs/webstore/cws-dashboard-listing), [pictures](https://developer.chrome.com/docs/webstore/images), [privacy tab](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy)
- [Program policies](https://developer.chrome.com/docs/webstore/program-policies/policies)

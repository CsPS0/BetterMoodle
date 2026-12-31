# Web app (PWA)

`webapp/` is an installable web app for BetterMoodle. It does not restyle Moodle pages like the extension does. It talks to your own Moodle through the **Moodle mobile web-service API**, the same one the official Moodle app uses, and draws its own interface with the extension's design tokens. It is the only version for iPhone and iPad.

It is plain static files: vanilla JS, no build step and no dependencies.

## Run it

Serve the folder as static files, for example:

```bash
npx serve webapp          # or any static server
```

Then open the printed address (for example `http://localhost:3000`). Service workers and installing need a secure context: `https://` or `http://localhost`. A LAN address over plain `http` loads the app, but it cannot work offline or be installed.

### On an Android phone over USB

```bash
adb reverse tcp:3000 tcp:3000   # the phone's localhost:3000 -> this computer's port 3000
adb shell am start -a android.intent.action.VIEW -d http://localhost:3000 com.android.chrome
```

To inspect it, open `chrome://inspect` on the desktop.

### Installing it

A web app is not downloaded like an APK: the browser installs it from the page, after which it has its own home-screen icon and window. The website's **Kezdőképernyőre** button opens `app/#/install`, which shows the start screen plus an install dialog:

- **Android Chrome, desktop Chrome and Edge** offer a one-tap install (`beforeinstallprompt`). The dialog shows a **Telepítés** button that opens the browser's install prompt.
- **iPhone (Safari)** and other browsers have no such prompt, so the dialog lists the steps for that platform (for example Megosztás → *Főképernyőhöz adás* on iPhone, or ⋮ → *Alkalmazás telepítése* in Chrome).

**Telepítés** under **Profil** (on a computer in the menu behind the user's name) opens the same help and stays there until the app runs installed (`display-mode: standalone`).

## Two layouts

Only the width of the window decides, so a tablet can have either, and a window that is made narrower changes at once.

| Window | Looks like | Where things are |
| :--- | :--- | :--- |
| From 1080 px | the extension | A side menu (250 px) with the pages, the user's courses and, at the bottom, the user's name with what belongs to it. The start page is the calendar (**Hónap**, **Hét**, **Nap**) with a column of deadlines. **Feladatok** and **Jegyek** show what is picked beside the list. |
| Narrower | the Android app | Five tabs at the bottom: **Kezdőlap** (the shelf, the deadlines by days), **Naptár**, **Feladatok**, **Kurzusok** and **Profil**. Every page further in has a bar with a way back. A tablet has the same in a column of 720 px. |

- The border is in one place, `room` in `js/app.js`. It sets `html[data-wide]`, and the pages ask `BMApp.wide`. The page for signing in is the same everywhere.
- What only one layout has leads to the nearest thing in the other: a computer shows the start page for `#/calendar`, `#/courses` and `#/profile`.
- Both follow the look: **Tankönyv** or **Eredeti** (`html[data-look="eredeti"]`, [architecture.md](architecture.md#styling-rules)).
- In `app.css` the rules for a layout or a look add no weight (`:where(…)`), so the order in the file decides.
- Moodle's own pages stay as they are. A web page cannot restyle another site; that is what the extension is for.

## What it does

| Page | Moodle functions |
| :--- | :--- |
| Sign-in | `POST <site>/login/token.php` with `service=moodle_mobile_app`, then `core_webservice_get_site_info` |
| Start page | `core_calendar_get_action_events_by_timesort` (what has a deadline, two weeks back), `core_calendar_get_calendar_events` and `core_calendar_get_calendar_event_by_id` (more time for one student), `core_enrol_get_users_courses`, for an assignment that is late the two questions of **Feladatok**, and for those who grade what waits for them |
| Calendar | `core_calendar_get_calendar_monthly_view` |
| **Feladatok** | `mod_assign_get_assignments` for all courses at once, then `mod_assign_get_submission_status` for each assignment |
| Course | `core_course_get_contents`: sections (also those inside a section), activities, files, what is locked and what opens it. `core_completion_update_activity_completion_status_manually` marks an activity as done |
| Assignment | The same two as **Feladatok**, and for handing in `<site>/webservice/upload.php`, `mod_assign_save_submission` and `core_files_get_unused_draft_itemid` |
| Works to grade | `core_courseformat_get_overview_information` (Moodle 5.1 and newer) has the numbers for a whole course. An older Moodle has only `gradingsummary` in the state of the submission, which counts works that a team handed in as never waiting, counts somebody in two groups twice, and is there for whoever may only look. Where groups are separate, `core_group_get_activity_allowed_groups` names the user's |
| Page, folder, several files | The text and files are in the contents of the course; a page's text is a file (`index.html`) |
| Forum | `mod_forum_get_forum_discussions` (50 topics, more on request), `mod_forum_get_discussion_posts`, `mod_forum_add_discussion_post` |
| Grades | `gradereport_overview_get_course_grades` for all courses, `gradereport_user_get_grade_items` for one |
| Notifications | `message_popup_get_popup_notifications`, `message_popup_get_unread_popup_notification_count`, `core_message_mark_notification_read`, `core_message_mark_all_notifications_as_read` |
| Video | SuperVideo activities: `mod_supervideo_get_playback_data` (the call the official app uses) gives the source and a player URL. Video files in plain file activities play the same way |
| File download | `GET <site>/webservice/pluginfile.php/...?token=` (fetched as a blob, then saved) |
| Links in texts | `core_course_get_course_module` tells which course an activity is in, so that it opens here. When Moodle does not tell, because the activity is gone or not for this user, its page on the website opens and says why |

- **A school's Moodle does not offer everything.** `core_webservice_get_site_info` lists the functions that it does (`BMApp.has()`). A page says what it needs (`offered()` in its file), and one that is not possible is in no menu.
- What is opened here counts as a visit in Moodle too (`mod_…_view_…`), because some activities are done when they have been looked at.
- **What is over stays on the start page only while something can be done about it.** Moodle tells that with each deadline (`actionable`). Work on paper, an assignment that takes nothing any more and a day for grading after which nothing is left to grade are not called late (`deadlinesOf()` in `js/api.js`). Moodle also lists work that has its grade although nothing was handed in, such as a talk in class, and does not say so. The app therefore asks for the state of each late assignment (`check()` in `js/tasks.js`). Moodle tells no more than 50 deadlines at once: then the number of them has a plus sign.
- **Whoever got more time sees only the new day,** on the start page and in the number of deadlines of a course (`due()` in `js/tasks.js`). Moodle's list has only the old one, before it is over and after it. Moodle 4.5 and newer keeps the new one among the user's own events. That list has little more than a number and a time for each, so the app asks for each entry by its number, as often as for the list of deadlines. An older Moodle tells the new day only with the state of the assignment, so there the app learns it once the old day is over. The same goes for whoever has such an event left from a course that was deleted, until two weeks after its day: Moodle then refuses the whole list of them. The later of the two days counts, because the teacher can still put it off for everybody. After handing in the event stays, but it has no `action` any more, and the app leaves it out. The page does not wait for these answers, and when one does not come, the last one stays. The calendar shows both days, as Moodle's does, the new one under Moodle's name for it.
- **Days and times are those of the device.** Moodle sorts the events of a month into the days of the time zone in the user's profile. Elsewhere midnight belongs to the day before, so the app sorts them itself (`onDay()`). A page that stays open over midnight is drawn again, because "tomorrow" is today then.
- What a teacher made available without showing it on the course page is not listed for students. A link to it works.
- All of these endpoints send `Access-Control-Allow-Origin: *`, so the app calls the Moodle site straight from the browser, with no proxy. Moodle does not answer CORS preflight requests, so every call is a "simple" request: a `URLSearchParams` or `FormData` POST body and no custom headers. The token goes in the POST body. Only file downloads carry it in the URL, because `pluginfile.php` reads it from there.
- All questions are written in one place, `questions()` in `js/api.js`, so two pages that need the same answer ask once.

### Site address

The address field accepts a bare host (`moodle.iskola.hu`), the site root, or any Moodle page link pasted from the browser. Links like `/my/`, `/course/view.php?id=5` and `/mod/...` are trimmed to the site root, including for sites installed under a path such as `https://iskola.hu/moodle`. Only `https://` is accepted. Plain `http` is allowed only for `localhost`, so a local test server works. The rules match `normaliseSite()` in the Android wrapper.

### Sign-in and sign-out

- The password goes only to the Moodle site's `token.php` and is never stored. The app stores `{ site, token, userid, site name, user name, Moodle version, what it offers }` in `localStorage`. The `privatetoken` that `token.php` also returns is thrown away. What Moodle says about itself (its name, its version and the functions it offers) is asked for again whenever the app starts.
- **Kijelentkezés** deletes the token from the device, with the answers and the unsent texts that are kept there. It asks first, and says when something is not handed in yet. The token itself stays valid on the Moodle server until it expires, as with the official app. To revoke it right away, use **Profile → Security keys** (*Biztonsági kulcsok*) on the Moodle website. The other open tabs of the app follow: they belong to the same person.
- Expired or revoked tokens: Moodle answers `invalidtoken`, or a generic `accessexception` when the token has expired. On `accessexception` the app re-checks with `core_webservice_get_site_info`. If that also fails, it drops the token and returns to the sign-in screen with a message. A text that was not handed in waits there for the same person.
- Moodle errors come in two shapes: `{ exception, errorcode, message }` from the REST server, and `{ error, errorcode }` from `token.php` and `upload.php`. Common codes get messages of our own (`invalidlogin`, `servicenotavailable`, `sitepolicynotagreed`, `passwordisexpired`, …). Three of them (`forcepasswordchangenotice`, `usernotfullysetup`, `sitepolicynotagreed`) stay until the user has done something on Moodle's website, so their message has a link there. The sign-in stays valid meanwhile.

### Themes and covers

**Megjelenés** (under **Profil**, or behind the user's name) has the themes, cover pictures, drawing styles and cover colours of the extension, a day and a night theme, and the original look. A code made in the extension or the Android app can be pasted there, and the app's own look can be copied as one ([themes.md](themes.md)). Codes need a browser from 2023 or newer (Safari 16.4); an older one says so. Plugins, fonts and backgrounds are for the extension only. The language is chosen there too: Hungarian, English, German, or the browser's. The choices stay in `localStorage` (`bm.style`, `bm.look`, `bm.language`). `js/covers.js`, `js/cover-sets.js`, `js/themes.js` and `js/i18n.js` are copies written by `scripts/covers.mjs`; `js/look.js` is the web app's own.

When two courses have the same picture on their covers, the start page says so. **Lecserélem** opens a list of them with the pictures to choose from; **Maradjon így** hides the message until another course gets that picture too (`bm.sameCovers`). Under **Megjelenés → Kurzusaid egyenként** each course can have another picture and colour at any time.

### Shorter names

The pencil on a course's page, or **Megjelenés → Nevek**, gives a course, a teacher or any other text a shorter name ([architecture.md](architecture.md#shorter-names)). The teachers come from `core_course_get_courses_by_field`; where the site does not allow it, they can be typed in. The names stay in `localStorage` with the look (`bm.style`), but not in the code of a look. A course is known by its number, so its name and cover belong to one site: `BMLook.useSite()` puts them aside while the user is signed in to another.

The search looks through the short and the original names, and a cover follows the original one.

### Notifications

The bell on the start page, on a computer **Értesítések** in the menu, opens `#/notifications`. On a site that does not allow `message_popup_get_popup_notifications` there is neither. Deleting works as in the extension ([architecture.md](architecture.md#notifications)): Moodle marks it as read, and that it is gone stays in `localStorage` (`bm.noticesGone`).

Nothing arrives while the app is closed. That would take a server of our own that knows every user's token.

## Assignments

`js/tasks.js` has the same rules as the Android app (`core/Tasks.kt`, `data/TaskLoader.kt`), and `extension/content/tasks.js` sorts in the same way.

- **One person can hand in and grade.** Each assignment says for itself which of the two the user does, never a role's name. Those that wait for the user's grades come first, then what is late, what is coming, what has no deadline, what opens later, and at the end what is done or over.
- Moodle has no call for all states, so each one is asked for by itself, five at a time. Answers about finished work are good for six hours, those about open work for a minute.
- **A refusal is not trouble.** When Moodle itself says no to one question, such as the numbers of a course, that stands: the app shows what it may, and does not ask again for six hours. Anything else (no connection, an HTTP error, maintenance) is trouble that passes: the older answers stay, the page says so and has a button that tries again. An assignment whose state is not known says that, and is never called undone.
- To find what waits for a grade, the start page asks only about the courses where the user grades (`capabilities`), not about every assignment.
- Works are graded on Moodle's website. **Leadott munkák** opens the list of them.

### Handing in

Files and a written answer are put together on the page and handed in with one button. `js/edit.js` holds what the user has so far, `js/pages/assign.js` sends it.

1. The app asks Moodle what it has now. If that is not what the user started from, for example because they handed in something on another device, nothing is saved: the page shows the new state, together with what the user has added.
2. The files go to a *draft area* on the server (`upload.php`, all with the same `itemid`). The submission itself does not change, and **Mégse** stops it.
3. Moodle is asked once more, because uploading can take long.
4. `mod_assign_save_submission` puts the draft area and the text into the submission.
5. Moodle is asked what it has now. If the connection breaks in the middle, this decides: what has arrived is not sent again.

What Moodle does, and what the app does about it:

- **Saving replaces everything.** Files that stay are downloaded and uploaded again into the same draft area. When only the text changes, `files_filemanager` is 0, which leaves the files alone. An assignment with a text gets the text back exactly as it was when only files change.
- **A text with a photo, a table or anything else that plain letters cannot hold is not touched.** The app then links to the website. The same goes for submissions with folders, for assignments with a time limit, and for those with a kind of answer that the app does not know (`why()` in `js/edit.js`).
- HTML drops the spaces in front of a line, and a program is worth nothing without them. The app sends them as spaces that stay (`fromPlain()` in `js/rich.js`).
- Moodle checks the number, size and type of files and the number of words too late or not at all, so the app does it before anything is sent (`problem()`).
- Moodle can answer "saved" with a warning in which it says that it did not save. That counts as a refusal.
- If the assignment has "require students to click the submit button" turned **off** (`submissiondrafts = 0`), Moodle marks the work *submitted* as soon as it is saved. The question before it says so and the button reads **Beadás**. Otherwise saving makes a draft, and the final submission for grading is done on the Moodle website: the app **never** calls `mod_assign_submit_for_grading`.
- Firefox sends the new content of a file that was changed after it was picked, with the length that it had before. Each file is therefore read once before it is sent (`isAsPicked()`).
- An iPhone calls every photo `image.jpg`, so a second one becomes `image-2.jpg`.

The text stays on the device while it is written (`bm.writing`): a tab that is closed, or that a phone throws away, does not take it along. Files cannot be kept like that, so the browser asks before such a tab is closed.

### Answers in a forum

They are written in a field under the post, kept on the device in the same way, and sent as plain text. When the connection breaks while sending, the app looks whether the post is there before it sends again. New topics are opened on the website.

## Texts from Moodle

Descriptions, pages and posts are HTML that a teacher or a classmate wrote, and the token lives on the app's origin. So nothing of it gets into the page. `js/rich.js` reads it with `DOMParser`, which runs nothing, and builds a new text out of the tags, attributes and kinds of links on its lists:

- Tags on the list are made anew, with only the few attributes that belong to them. Of any other tag only what is in it stays. Scripts, styles, frames and form fields go with all that is in them.
- Links may lead to `http(s)`, `mailto` and `tel`. One to a course, an activity or a topic of the same Moodle opens in the app where there is a page for it. What stands in a frame, such as a video, becomes a button that opens it.
- Pictures and players are shown only when they are a file of the same Moodle, or are written into the text themselves. A picture on another site becomes a link: loading it would tell that site who reads this.
- Colours, sizes and letters of the text are left out, because they were made for another page. Bold, italic, underlined and centred stay.
- Boxes in boxes in boxes stay up to a hundred (`DEEPEST`). A few hundred would bring the browser down.

Names and titles are shown as plain text everywhere.

## What stays on the device

| Where | What | Until |
| :--- | :--- | :--- |
| `localStorage` `bm.session` | the sign-in | signing out, or Moodle refuses it |
| `localStorage` `bm.writing` | texts that were not handed in or sent yet | they are, signing out, or 30 days |
| `localStorage` `bm.style`, `bm.look`, `bm.language`, `bm.calendar`, `bm.sameCovers`, `bm.noticesGone`, `bm.lastSite` | the choices of the user | the browser's data is deleted |
| IndexedDB `bettermoodle` | the last answers of Moodle, never the token and no files | signing out, somebody else signs in, or 30 days |
| Cache `bettermoodle-shell-…` | the files of the app itself | a newer version |

### Answers in memory and on the device

`createMemory()` in `js/api.js` holds the answers. They are good for five minutes, then the question is asked again. `js/keep.js` writes them into IndexedDB as well, for the next start.

- **An older answer always says so.** Without a connection, during maintenance or when Moodle takes longer than four seconds, the page shows what it had, with a line that says from when it is and a button that tries again. It also tries by itself when the connection is back or when the user returns to the tab.
- When Moodle itself refuses an answer, the older one is not used.
- What is not found in an older answer, such as a new assignment, is looked for once more in a fresh one.
- A page that shows part of a long answer, such as one assignment out of the list of all, takes it only while that answer is fresh (`fresh()`).
- After handing in, marking something as done or sending a post, the answers that this changes are marked as old (`expire()`), also for a next start.
- **Frissítés** and loading the page anew ask for everything. The older answers stay on the page until the new ones are there.
- The check before handing in never takes an older answer (`must`).
- Answers belong to one person at one Moodle. After signing out, an answer that was still on its way reaches no page and is not kept. Nothing is written when another tab has signed out or in meanwhile, and what is left of somebody else is deleted at the start.
- The database is allowed to fail. The app waits for it 1.5 seconds at most and works without it.

### Offline shell (service worker)

`sw.js` keeps a copy of the app's own files (HTML, CSS, JS, icons), so the app starts without a connection. It handles **only same-origin GET requests**. Moodle is a different origin, so API calls, uploads and file downloads, which all carry the token, never pass through the worker or its cache.

The files of a page must be of one version, or the page does not work. That takes care in three places:

- **The network comes first**, so a new version is there on the next visit. The worker always asks the server whether a file is still the same (`no-cache`): GitHub Pages lets the browser keep every file for ten minutes, each from another moment.
- **One copy is one version.** All files are fetched when a new `sw.js` is installed, and the copy does not change after that. `sw.js` carries a mark of all the files (`CACHE`), which `node scripts/covers.mjs` writes. **Run it after every change in `webapp/`**; `scripts/verify.mjs` fails otherwise.
- **A page that takes longer than three seconds** starts from the copy, and then all its files come from there.

Up to 1.4.0 the worker did not ask the server, so a browser can still hold old files for ten minutes after an update from there. The files that have the same name in both versions are therefore asked for as `app.css?2`, `js/app.js?2` and so on, and `js/app.js` loads the page once more when the parts that it needs are missing.

A new file has to be added to `index.html` and to `SHELL` in `sw.js`; `scripts/test-webapp.mjs` fails otherwise.

## Security

- The app never injects remote HTML (see [Texts from Moodle](#texts-from-moodle)). `scripts/verify.mjs` fails if `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` appears in `webapp/`.
- `index.html` sets a Content-Security-Policy: scripts only from the app itself, no inline script and no inline style, and connections only to `https:` (plus `http://localhost` for local testing).
- Links from Moodle are only used if they are `http(s)`, `mailto` or `tel`.
- The token is added to an address only when that address is a file of the user's own Moodle (`fileUrl()` in `js/api.js`).
- A downloaded web page or drawing (HTML, SVG, XML) is saved, and never opens at the app's address, where a script in it could read the token.

## Files

```text
webapp/
├── index.html             # Side menu, title bar, page, tabs, dialog; CSP meta tag; the scripts in their order
├── app.css                # Design tokens, the parts, the wide layout, the original look
├── manifest.webmanifest   # Installable PWA manifest (relative start_url/scope)
├── sw.js                  # Offline app shell
├── js/site.js             # normaliseSite(): address -> site root
├── js/api.js              # Moodle client, error mapping, the questions, what is kept in memory, what answers mean
├── js/keep.js             # The last answers in IndexedDB
├── js/tasks.js            # Assignments: whose turn it is, how they are sorted, how all of them are asked for
├── js/rich.js             # Formatted texts, built anew
├── js/edit.js             # An answer while it is put together, and what is kept of it
├── js/dates.js            # Dates and how long there is left, in words
├── js/look.js             # Theme, look, covers and short names
├── js/ui.js               # Small parts: elements, icons, lists, messages
├── js/app.js              # Session, routing, frame, layouts; what pages ask for
├── js/parts.js            # What several pages show: rows of deadlines, assignments and files, headers
├── js/dialogs.js          # Megjelenés, short names, installing, reports, signing out
├── js/pages/              # One file for each page
├── js/words.js            # The texts in English and German
├── js/covers.js, cover-sets.js, themes.js, i18n.js, names.js, report.js, notices.js   # Copies from the extension
└── icons/                 # logo.svg, logo-light.svg for light themes + PNG icons generated by scripts/webapp-icons.mjs
```

Each script puts one name on the page (`BMApi`, `BMTasks`, …) and a page tells `BMApp.page()` what it needs, how it is loaded and how it is drawn; the comment above that function in `js/app.js` lists all of it.

Three rules keep every page usable with the keyboard and with a screen reader:

- A button that is at work gets `aria-disabled` (`BMUi.rest()`), never `disabled`, which would take the focus from it.
- A part is drawn again with `redo()`, which gives the focus back to what has the same `id` or address. So whatever can be pressed and drawn again needs an `id`.
- What changes without a new page is said through `BMApp.announce()` (a message that everybody sees) or `BMApp.say()` (what can be seen anyway, such as the month that the calendar turned to).

Addresses:

| Address | Page |
| :--- | :--- |
| `#/` | start page |
| `#/calendar`, `#/tasks`, `#/courses`, `#/profile`, `#/grades`, `#/notifications` | the page of that name |
| `#/course/<course>`, `#/course/<course>/grades` | a course, and the user's grades in it |
| `#/assign/<course>/<activity>`, `#/page/…`, `#/video/…` | an activity |
| `#/forum/<course>/<activity>/<topic>/<post>` | a forum; the last two may be left out |
| `#/install` | the start page with the help for installing |

To regenerate the PNG icons from the logo geometry, run `node scripts/webapp-icons.mjs`.

The app uses relative paths throughout, so it works at a site root or under a subpath. `pages.yml` publishes it with the website at `https://csps0.github.io/BetterMoodle/app/` on every push to `main` that touches `webapp/`, and each release attaches it as `BetterMoodle-webapp.zip`.

## Testing

`node scripts/test-webapp.mjs` runs the rules in Node: what Moodle's answers and refusals mean, what is kept and for whom, which assignment stands where, what is sent when handing in, what of a text is left, that every file is in the shell and every text has its translations.

It has been tried in Brave (Chromium) and Firefox with a real Moodle, as a student and as a teacher. Safari cannot be tried on Windows or Linux, so after a bigger change somebody has to try it on an iPhone (Safari 15.4 or newer):

1. Sign in at the published address. Do the five tabs stand clear of the bar at the bottom of the screen, also when the phone is turned?
2. Open an assignment and write a few words into it. Is what you write in sight above the keyboard, and does the button come back into sight afterwards?
3. Add a photo from the camera and two from the library, and take them out again.
4. Go to another app for ten minutes and come back. Is the text still there?
5. Put the app on the home screen and open it from there. iOS keeps it apart from Safari, so it asks for signing in again.
6. In the installed app: download a file, play a video, open a link in a text, and go back.
7. Turn on airplane mode, close the app and open it again. Does it start, and does it say from when it is?

## Limits

- **Single sign-on only sites do not work.** `token.php` needs a Moodle username and password. Schools that only allow Microsoft, Google or other SSO logins hand tokens to the official app through `admin/tool/mobile/launch.php` and a custom URL scheme (`moodlemobile://`), which a web app cannot receive. Such sites show a sign-in error, and the page for signing in says so. A manual workaround (pasting a token from the Moodle website's *Security keys* page) is possible but not built.
- **The site must allow the mobile app.** If an administrator has turned off "Enable web services for mobile devices", sign-in fails with *servicenotavailable*. File downloads and uploads also depend on the service's "download files" and "upload files" settings. When these are off the app hides those buttons.
- **Videos** play in the app when the site has the SuperVideo plugin with its mobile API (`mod_supervideo_get_playback_data`): Google Drive, YouTube and Vimeo in their own embedded players, uploaded files directly. Google Drive videos only start when the browser is signed in to a Google account that can open the file, the same as on the Moodle website; their **Letöltés** button opens Google's download page, which refuses when the owner has turned downloading off. Other sources (for example Panda Video or OTTFlix) open on the Moodle website. Embedded players keep their own controls (they run on the provider's origin, so the app cannot restyle them); the **Teljes képernyő** button shows the player full screen in landscape, the layout those controls are designed for. An iPhone lets only its own video player do that, so the button is left out there. Drive videos are often `.mkv` screen recordings, which Chrome cannot play in its own `<video>` element, so they cannot be moved to a native player either. The CSP allows frames only from `drive.google.com` (plus `accounts.google.com`, which the Drive player frames to check the Google sign-in), `youtube.com`, `youtube-nocookie.com` and `player.vimeo.com`.
- **Quizzes, messages and every other activity** open on the Moodle website, where you need to be signed in separately. So do the final submission for grading and grading itself.
- Files and pictures inside texts are not kept, so without a connection a text is there but its pictures are not.
- **Safari forgets.** After seven days of use in which nobody opened the app, Safari deletes everything that it stored, the sign-in too ([WebKit's rule](https://webkit.org/blog/10218/full-third-party-cookie-blocking-and-more/)). This does not go for the app on the home screen.
- Moodle releases differ in which parameters they accept. The app sends only long-standing parameters, and `returnusercount` only to Moodle 3.11 or later.

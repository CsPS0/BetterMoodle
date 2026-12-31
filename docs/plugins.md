# Plugins

A plugin ("kiegészítő") adds something to BetterMoodle that Moodle cannot do, without a fork: one JavaScript file that anyone can write, send as a code, and switch on or off. The ones made by BetterMoodle itself use the same tools as yours.

Plugins run in the browser extension. The Android app and the web app do not have them.

## Your first one

Open **Testreszabás → Fejlesztői beállítások → Saját kiegészítő**. The editor starts with a plugin that works; **Mentés és futtatás** runs it on the page behind the window, and what it logs appears under the code.

```js
/* @bettermoodle
{
  "id": "hany-feladat",
  "name": "Hány feladat?",
  "version": "1.0",
  "author": "A neved",
  "description": "Megszámolja, hány feladatod van még.",
  "needs": ["tasks"],
  "places": ["dashboard"],
  "art": "lampa"
}
*/
BetterMoodle.plugin(async (bm) => {
  let open = null;

  bm.show('dashboard', (ui) => (open === null
    ? ui.text('Számolok…')
    : ui.row(ui.number(open), ui.text('feladat vár még rád'))));

  open = (await bm.tasks()).filter((task) => !task.done).length;
});
```

A plugin has two parts: a **description** in a comment at the top, and one call of `BetterMoodle.plugin()` with a function that gets `bm`. That function runs once on every Moodle page. More complete ones are in [`examples/plugins/`](../examples/plugins/).

## The description

JSON, in a comment that begins with `/* @bettermoodle`.

| Field | What it is |
| :--- | :--- |
| `id` | 3 to 40 small letters, digits and hyphens. Two plugins with the same `id` are the same plugin: installing the second one updates the first |
| `name` | What the user sees, up to 40 characters |
| `version`, `author`, `description` | Shown before installing and in the settings |
| `needs` | What it wants to know (below). The user reads this list before installing, and nothing outside it is answered |
| `places` | Where it shows something (below). The user can switch each place off |
| `settings` | Settings that BetterMoodle draws for you (below) |
| `art` | The picture on its cover: the name of a drawing, or a drawing of your own (below) |

| In `needs` | Lets you call |
| :--- | :--- |
| `courses` | `bm.courses()` |
| `tasks` | `bm.tasks()` |
| `calendar` | `bm.calendar(from, to)` |
| `page` | `bm.page()` |
| `notifications` | `bm.remind(list)` |

| In `places` | Where that is |
| :--- | :--- |
| `dashboard` | A card on the dashboard |
| `course` | A card above the content of a course |
| `activity` | A card on the page of an assignment or a material |
| `sidebar` | A small card at the bottom of the side bar |
| `panel` | A bookmark at the right edge of every page, which opens a panel. On a screen up to 700 px wide the name of the plugin in the page's menu opens it |

### Settings

```json
"settings": [
  { "id": "cel", "type": "number", "title": "Napi cél", "value": 8, "min": 3, "max": 15, "step": 1, "unit": " pohár" },
  { "id": "hang", "type": "switch", "title": "Hangjelzés", "desc": "Egy rövid mondat, ha kell.", "value": true },
  { "id": "nezet", "type": "choice", "title": "Nézet", "options": [["lista", "Lista"], ["kartya", "Kártyák"]], "value": "lista" },
  { "id": "nev", "type": "text", "title": "Megszólítás", "value": "" },
  { "id": "szin", "type": "colour", "title": "Szín", "value": "#2563eb" }
]
```

They are in `bm.settings.cel` and so on, always with a value that fits. When the user changes one, everything the plugin shows is drawn again by itself.

### A drawing of your own

`art` can be one of BetterMoodle's drawings:

- subjects: `mesterint`, `kontener`, `felho`, `biztonsag`, `jatekfejl`, `mobil`, `backend`, `frontend`, `adatbazis`, `verzio`, `python`, `java`, `tesztel`, `algoritmus`, `rendszer`, `adat`, `iroda`, `haromd`, `dizajn`, `testneveles`, `matek`, `tortenelem`, `foldrajz`, `nyelv`, `magyar`, `filozofia`, `hittan`, `pszicho`, `csillag`, `kozleked`, `konyha`, `egeszseg`, `jog`, `szinhaz`, `divat`, `asztalos`, `mezogazd`, `epites`, `logiszt`, `szepseg`, `biologia`, `kemia`, `fizika`, `elektro`, `halozat`, `robotika`, `informatika`, `muszaki`, `zene`, `media`, `muveszet`, `gazdasag`, `osztaly`, `projekt`
- others: `ceruza`, `repulo`, `taska`, `konyvek`, `lampa`

or a list of shapes, `[ink, path, line width]`, on a cover 100 wide and 132 high:

```json
"art": [
  ["shade", "M-10 118h120v60h-120z"],
  ["light", "M28 54h44l-6 64h-32z"],
  ["dark", "M60 40l12 -14", 5]
]
```

`ink` is `ground`, `shade`, `main`, `light` or `dark`, so the drawing takes the colours of the cover, whichever set the user chose. The path is an SVG path. With a line width it is a line, without one it is filled.

## Showing something

`bm.show(place, render, options)` puts something in a place. `render(ui)` returns pieces, and it runs again after every click, every change and every answer, so you only describe how things look now: change a variable, and the display follows. Outside those moments (your own `setTimeout`, for example) call `bm.redraw()`.

`options`: `{ title }` replaces the name in the heading, `{ wide: true }` takes the whole width of the dashboard. `bm.hide(place)` takes it away again.

There is no HTML and no CSS. The pieces look right in every theme, in both looks and on small screens by themselves.

| Piece | What it is |
| :--- | :--- |
| `ui.stack(…)`, `ui.row(…)` | Under each other, beside each other. First argument, if you want: `{ gap: 'none' \| 'small' \| 'large', align: 'between' \| 'center' \| 'end' \| 'top', wrap: false }` |
| `ui.grid({ columns: 3 }, …)` | Columns of the same width |
| `ui.box(…)` | A frame around things that belong together |
| `ui.list(…)`, `ui.item(title, props, …more)` | A list and its lines. `props`: `note`, `side`, `tone`, one of `course: courseId` / `art` / `icon` for the picture, `url` or `onClick`, `check` with `onCheck(on)`, `done`, `now`, `end: [buttons]`, `key` |
| `ui.title(text)`, `ui.text(text, { size, tone, strong, lines })`, `ui.number(n)` | Words. `lines: true` keeps line breaks |
| `ui.badge(text, { tone, colour })` | A small label |
| `ui.empty(text, { art, colour })` | What to show when there is nothing yet, with a picture |
| `ui.line()` | A thin line |
| `ui.button(label, onClick, props)` | `kind: 'main' \| 'quiet' \| 'danger'`, `icon`, `small`, `wide`, `hint`, `disabled`, `on`, `colour`, and `sure: 'Törlöd?'`, which asks once more in place |
| `ui.link(label, url, props)` | A link inside this Moodle |
| `ui.field(value, onChange, props)` | `type: 'text' \| 'number' \| 'date' \| 'time' \| 'area' \| 'colour'`, `label`, `placeholder`, `rows`, `max`, `onEnter(value)`, `short`. The value is always text |
| `ui.check(on, label, onChange)`, `ui.select(value, options, onChange, props)`, `ui.segment(value, options, onChange, props)`, `ui.slider(value, onChange, { min, max, step, label, show })` | Choices. `options` is `['a', 'b']` or `[['a', 'First'], …]` |
| `ui.bar(0.4, { label, side, colour })`, `ui.ring(0.4, { label, note, size, colour })` | How much of something is done, from 0 to 1 |
| `ui.bars([{ label, value, text, colour, now }], { max })` | Columns |
| `ui.days([{ level: 0–4, hint, now }])` | Small squares, seven to a column |
| `ui.cover(art, { course, colour, name, width })` | A cover, also that of a course |
| `ui.flip(front, back, turned, onClick, { frontLabel, backLabel, colour, key })` | A card that turns over |

`tone` is `muted`, `accent`, `success`, `warning` or `danger`. `colour` is 0 to 7, one of the eight cover colours. `icon` is a name from `ICONS` in [`extension/core/ui.js`](../extension/core/ui.js). Things that come and go or change places in a list need a `key`, so that what the user is typing in stays in its place.

## Keeping something

Everything in `bm.data` is still there the next time. It is saved by itself after every click, change and answer, up to 1 MB, and it is the same on every page; when another tab changes it, `bm.data` changes here too. It must be plain JSON.

```js
bm.data.count = (bm.data.count || 0) + 1;
```

## Everything on `bm`

| Call | What it does |
| :--- | :--- |
| `await bm.courses()` | `[{ id, name, title, url, colour }]` in the user's order. `name` is what the user calls it |
| `await bm.tasks()` | `[{ id, name, courseId, course, url, due, done, state, grade }]`, every assignment of every course, without those that the user grades as a teacher. `due` is in milliseconds, 0 when there is none. If the user got more time, it is the new day. It is an error when Moodle does not answer, so catch it, and keep what you had |
| `await bm.calendar(from, to)` | `[{ name, courseId, course, url, at }]` between two moments, 200 days at most |
| `await bm.page()` | `{ kind, type, courseId, course, title, url, text }` of the open page. `kind`: `dashboard`, `tasks`, `course`, `activity`, `other`; `type`: `assign`, `quiz`, `resource`, … |
| `await bm.remind([{ id, title, text, at, until, url }])` | Notifications at given moments, also when no Moodle page is open. After a sleep of the computer they come late, but not after `until`. A new list replaces the old one. Answers `{ allowed }`: the user has to allow notifications once |
| `bm.every(seconds, fn)`, `bm.after(seconds, fn)` | Timers. Both return a function that stops them |
| `bm.on(event, fn)` | `settings`, `data` (changed in another tab), `courses`, `tasks` (fresh ones arrived), `panel` (opened or closed) |
| `bm.command(id, title, fn, words)` | A line in the quick search (Ctrl+K). `words` are other words that find it |
| `bm.openPanel()`, `bm.closePanel()` | The panel behind the bookmark |
| `bm.toast(text)` | A short message in the corner |
| `bm.open(url)` | Goes to a page of this Moodle |
| `await bm.copy(text)`, `await bm.download(name, text)` | The clipboard, and a text file (`.txt`, `.md`, `.csv`, `.ics`, `.json`) |
| `bm.language` | The language BetterMoodle speaks here: `hu`, `en` or `de` |
| `bm.newId()` | A new random id for something in `bm.data` |
| `bm.log(…)` | A line in the log under the editor |
| `bm.onStop(fn)` | When the plugin is switched off |

Opening a page or a panel, copying and saving only work within five seconds of a click in the plugin.

## Sharing it

**Kiegészítők → (your plugin) → Megosztás** makes a code to send, or saves a file. The other person pastes it in **Kiegészítők → Telepítés kódból vagy fájlból**. The `.js` file itself works as well. To send a new version, raise `version` and send it again; what the user has written in the plugin stays.

If you think everyone could use it, open a pull request that adds it to `examples/plugins/`.

## What a plugin cannot do

Plugins from other people run in a worker, inside a page of the extension that has an origin of its own ([`extension/plugins/sandbox.html`](../extension/plugins/sandbox.html)). From there a plugin has no access to:

- the network: no `fetch`, no pictures, fonts or scripts from anywhere
- the Moodle page, its cookies and its session, or any other tab
- the settings of BetterMoodle and the data of other plugins

It can only send messages, and the extension checks each one: it answers what is in `needs`, draws the pieces from the table, and leaves out anything else. Pictures and links that point outside the Moodle site are dropped. A plugin that does not answer for nine seconds is stopped.

A shared setup or backup never switches on a plugin from another person, and an update that wants to see more than before says so.

A plugin that sends more than 400 messages in a second, or does not answer for about ten seconds, is stopped until the next page.

Firefox has no such sandbox for extensions, so there only BetterMoodle's own plugins run.

## The official ones

They are listed in [`extension/core/plugins.js`](../extension/core/plugins.js), and each has a file in [`extension/plugins/official/`](../extension/plugins/official/) that is loaded only when it is switched on. They run on the page itself, not in the sandbox, and get one thing more, `bm.host`, for what a page can do and a worker cannot: sound, the text of the page, downloads. `node scripts/test-plugins.mjs` tests them, the examples and the conversation between a plugin and the page.

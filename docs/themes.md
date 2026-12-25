# Themes and cover packs

Both can be made in the settings without writing anything, and both can be sent as a code: **Testreszabás → Témák → Új téma** and **Borítók → Új csomag**, then **Megosztás**. This page is for those who would rather write the file by hand, or want to read a code.

## A theme

```json
{
  "kind": "theme",
  "theme": {
    "name": "Mohazöld",
    "author": "A neved",
    "bg": "#10170f",
    "surface": "#1a2418",
    "text": "#eef4ea",
    "accent": "#a8d672",
    "fill": "#6fa53a"
  }
}
```

| Colour | What it is on |
| :--- | :--- |
| `bg` | The page behind everything. Needed |
| `accent` | Links and what is selected. Needed |
| `surface` | Cards |
| `text` | Text |
| `fill` | Buttons. The label on them is black or white, whichever is easier to read |
| `success`, `warning`, `danger` | Done, urgent, overdue |

Colours are `#rrggbb`. What is missing is worked out from `bg` and `accent`, and so are the lines, the lighter texts and the hover colours. `dark` (`true` or `false`) is worked out from `bg`. If one of the results is not what you want, `tokens` can set any of the fifteen final colours, such as `{ "--text-muted": "#93a58a" }`; their names are in `TOKENS` in [`extension/core/themes.js`](../extension/core/themes.js). If the colours in `tokens` would make a text impossible to see, all of them are left out and the worked-out ones are used.

Themes cannot contain CSS, pictures or addresses. The editor shows whether the texts are readable on them.

## A cover pack

A pack brings colours, pictures, or both.

```json
{
  "kind": "covers",
  "pack": {
    "name": "Zselés cukor",
    "author": "A neved",
    "style": "sik",
    "inks": [
      ["#ff8fab", "#f06d8f", "#7a1f3d", "#fff3f6", "#3d0f1f"],
      ["#ffd166", "#f2b93b", "#8a4b08", "#fffaf0", "#3d2407"]
    ],
    "art": {
      "matek": [
        ["light", "M20 50h60v60h-60z"],
        ["main", "M50 60v40M30 80h40", 8]
      ]
    }
  }
}
```

- `inks`: one to eight sets of five colours: `ground` (the cover itself), `shade`, `main`, `light`, `dark`. A course keeps its number from 0 to 7; with fewer sets they repeat.
- `art`: drawings that replace BetterMoodle's, by the name of the drawing. The names and the way to write a shape are in [Plugins](plugins.md#a-drawing-of-your-own).
- Limits of a drawing, so that a pack can never freeze a page or a phone: at most 60 shapes, 6000 characters in one path and 20,000 in all of them, and 40,000 units of line (BetterMoodle's own largest drawing has about 8,000; a cover is 100 wide). A shape that goes over a limit, or whose path has a mistake in it, is left out.
- `style`: how covers are drawn: `sik`, `papir`, `kontur`, `tus`, `fuzet`, `kreta`, `tervrajz`, `rizo`, `neon`, `pixel` or `ketszin`.

The two examples above are also files in [`examples/`](../examples/): `themes/mohazold.json` and `covers/zseles-cukor.json`. Open one with **Mentés és megosztás → Kaptam egy kódot** to see what it does.

## Codes

A code is `BM1-` followed by the JSON above, compressed with raw deflate and written in base64url. Anywhere a code can be pasted, the JSON itself can be pasted too, or opened as a file.

`kind` says what is in it: `theme`, `covers`, `plugin` (with its `code`), or `setup`, a whole look with its themes and packs. The browser extension, the web app and the Android app read the same codes; what one of them does not have, it leaves out and says so.

Everything that comes from a code is checked field by field before it is stored: only colours that are colours, paths that are paths, and settings that exist.

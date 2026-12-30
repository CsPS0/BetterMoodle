// The course covers are drawn in scripts/covers-art.mjs, and scripts/covers-draw.js draws them in the browser.
// This writes them where they are used, and copies what the web app and the Android app share with the extension:
// the themes (extension/core/themes.js) and the icons of BetterMoodle (extension/core/ui.js).
//   node scripts/covers.mjs
// It also writes the mark of the web app's files into its service worker, so run it after every change in webapp/.
// scripts/verify.mjs calls outputs() to check that no written file is out of date.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInThisContext } from 'node:vm';
import { SETS } from './covers-sets.mjs';
import { siteFiles } from './site-files.mjs';
import { FILES, original, siteWords, translate } from './site-pages.mjs';
import { PAGES } from './site-words.mjs';
import { BARE, BOX, EXTRAS, INK_SETS, INKS, OTHERS, STYLES, SUBJECTS, TITLES } from './covers-art.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => (existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : '');
const ROLES = ['ground', 'shade', 'main', 'light', 'dark'];
const APP = 'android/app/src/main';
const KT = `${APP}/kotlin/io/github/csps0/bettermoodle`;
const NOTE = 'Written by scripts/covers.mjs from scripts/covers-art.mjs. Do not edit by hand.';

const plainList = (list) => list.map(([name, art]) => `    ['${name}', '', ${JSON.stringify(shapes(art))}]`).join(',\n');
const shapes = (art) => art.map(([ink, path, width]) => [ROLES.indexOf(ink), path, ...(width ? [width] : [])]);

// ---- Extension and web app -------------------------------------------------------------------
const SCRIPT = `// ${NOTE}
'use strict';

globalThis.BetterMoodleCovers = (() => {
  const BOX = '${BOX.join(' ')}';
  const BARE = '${BARE.join(' ')}';
  // Sets of eight: paper, darker paper, main colour, light, dark.
  const INK_SETS = [
${INK_SETS.map(([id, name, inks]) => `    ['${id}', '${name}', ${JSON.stringify(inks.map((i) => ROLES.map((r) => i[r])))}]`).join(',\n')}
  ];
  const STYLES = ${JSON.stringify(STYLES)};
  const TITLES = ${JSON.stringify(TITLES)};
  // Name, words, shapes: [ink, path, line width].
  const SUBJECTS = [
${SUBJECTS.map(([name, words, art]) => `    ['${name}', '${words}', ${JSON.stringify(shapes(art))}]`).join(',\n')}
  ];
  const OTHERS = [
${plainList(OTHERS)}
  ];
  // The pages of the settings and the plugins.
  const EXTRAS = [
${plainList(EXTRAS)}
  ];

${read('scripts/covers-draw.js').replace(/\r\n/g, '\n')}`;

// The other pictures, for where they are chosen. A page of Moodle only gets the ones that were.
const setArt = (art) => Object.fromEntries(Object.entries(art).map(([name, list]) => [name, shapes(list)]));
const SET_SCRIPT = `// Written by scripts/covers.mjs from scripts/covers-sets.mjs. Do not edit by hand.
'use strict';

globalThis.BetterMoodleCoverSets = (() => {
  // Name -> shapes: [ink, path, line width], as in covers.js. The first set is the one that is in there.
  const SETS = [
    { id: 'tankonyv', name: 'Tankönyv', art: {} },
${SETS.map(({ id, name, art }) => `    { id: '${id}', name: '${name}', art: {\n${Object.entries(setArt(art)).map(([key, list]) => `      ${key}: ${JSON.stringify(list)}`).join(',\n')}\n    } }`).join(',\n')}
  ];
  const find = (id) => SETS.find((set) => set.id === id) || SETS[0];
  return { SETS, find, artOf: (id) => find(id).art };
})();
`;

// ---- Android ---------------------------------------------------------------------------------
const kotlinInks = (ink) => `listOf(${ROLES.map((r) => `0x${ink[r].slice(1).toUpperCase()}`).join(', ')})`;
const kotlinArt = (list) => list.map(([name, words, art]) => `    CoverArt(\n        "${name}", "${TITLES[name] || ''}", "${words}",\n${
  shapes(art).map(([ink, path, width]) => `        Shape(${ink}, "${path}"${width ? `, ${width}f` : ''}),`).join('\n')}\n    ),`).join('\n');
const unnamed = (list) => list.map(([name, art]) => [name, '', art]);
const KOTLIN = `// ${NOTE}
package io.github.csps0.bettermoodle.ui

import io.github.csps0.bettermoodle.core.Shape

val inkSets = listOf(
${INK_SETS.map(([id, name, inks]) => `    InkSet(\n        "${id}", "${name}",\n${inks.map((i) => `        ${kotlinInks(i)},`).join('\n')}\n    ),`).join('\n')}
)

val coverSubjects = listOf(
${kotlinArt(SUBJECTS)}
)

val otherCovers = listOf(
${kotlinArt(unnamed(OTHERS))}
)

/** For the settings' own pages. */
val pageCovers = listOf(
${kotlinArt(unnamed(EXTRAS))}
)
`;

// What covers-draw.js makes of two pictures in every style, for the test that the app paints the same.
runInThisContext(SCRIPT);
const drawnBy = (style, art, ink) => {
  const found = [];
  const collect = { setAttribute() {}, append: (...paths) => found.push(...paths) };
  globalThis.document = { createElement: () => ({ getContext: () => null }), createElementNS: (_, tag) => (tag === 'svg' ? collect : { setAttribute(name, value) { this[name] = value; } }) };
  globalThis.BetterMoodleCovers.picture(art, ink, { style });
  delete globalThis.document;
  const moved = (path) => (/translate\((\S+) (\S+)\)/.exec(path.transform || '') || [0, 0, 0]).slice(1).map(Number);
  return found.flatMap((path) => [
    ...(path.fill && path.fill !== 'none' ? [[path.d, path.fill, 0, Number(path.opacity ?? 1), ...moved(path), '']] : []),
    ...(path.stroke ? [[path.d, path.stroke, Number(path['stroke-width']), Number(path['stroke-opacity'] ?? path.opacity ?? 1), ...moved(path), path['stroke-dasharray'] || '']] : []),
  ]);
};
const longPaths = [];
const kept = ([d, ...rest]) => { if (!longPaths.includes(d)) longPaths.push(d); return [longPaths.indexOf(d), ...rest]; };
const drawnStyles = STYLES.map(([id, name]) => {
  const inks = ROLES.map((r) => INKS[3][r]);
  const { labelOf } = globalThis.BetterMoodleCovers;
  return { id, name, inks, plate: labelOf(id, inks), drawings: id === 'pixel' ? {} : Object.fromEntries(['kemia', 'nyelv', 'zene'].map((art) => [art, drawnBy(id, art, inks).map(kept)])) };
});
const COVER_TEST = `${JSON.stringify({ paths: longPaths, styles: drawnStyles })}\n`;

runInThisContext(read('extension/core/i18n.js'));
runInThisContext(read('extension/core/themes.js'));
runInThisContext(read('extension/core/ui.js'));
const { THEMES, TOKENS, derive } = globalThis.BetterMoodleThemes;
const kotlinColour = (hex) => `0x${hex.slice(1).toUpperCase()}`;
const KOTLIN_THEMES = `// Written by scripts/covers.mjs from extension/core/themes.js. Do not edit by hand.
package io.github.csps0.bettermoodle.core

val builtInThemes = listOf(
${THEMES.map((t) => `    ThemeSpec("${t.id}", "${t.name}", ${t.dark}, ${kotlinColour(t.bg)}, ${kotlinColour(t.accent)}${['surface', 'text', 'fill', 'success', 'warning', 'danger'].filter((k) => t[k]).map((k) => `, ${k} = ${kotlinColour(t[k])}`).join('')}${t.tokens ? `, tokens = mapOf(${Object.entries(t.tokens).map(([k, v]) => `"${k}" to ${kotlinColour(v)}`).join(', ')})` : ''}),`).join('\n')}
)
`;
// What the extension makes of every theme, and of some odd ones, for the test that the app makes the same of them.
const ODD = [{ bg: '#777777', accent: '#888888', dark: true }, { bg: '#ffffff', accent: '#ffff00', text: '#eeeeee', dark: false }, { bg: '#10170f', accent: '#a8d672', dark: true, danger: '#400000', tokens: { '--bg-hover': '#333333' } }];
const THEME_TEST = `${JSON.stringify([...THEMES, ...ODD].map((t) => ({ theme: t, tokens: TOKENS.map((k) => derive(t)[k]) })))}\n`;

// The icons the app can have, by their id: the colour behind, which of the shapes are left out in front of it (the
// phone cuts the outline itself), and how large 128 units become in the 108 dp of an adaptive icon.
const FULL = 72 / 112;
const LAUNCHERS = {
  vilagos: ['#ffffff', [0, 1]], kek: ['#2563eb', [0]], konyv: ['#ffe2a8', [], 0.47], sarga: ['#2746a6', [], 0.47], zold: ['#0f4452', [], 0.47],
  tabla: ['#1f4a3c', [0, 1, 5, 6]], fuzet: ['#fdfdf9', [0, 3]], tervrajz: ['#1c4a8f', [0]], neon: ['#12081f', [0]], pixel: ['#1b2a49', [0], 0.52],
  polc: ['#23262f', [0], 0.6], ceruza: ['#7cc7ea', [0], 0.6], bagoly: ['#8d6bd8', [0], 0.52], matrica: ['#e8326f', [0, 1]],
};
const icons = Object.entries(LAUNCHERS).map(([id, [back, without, scale = FULL]]) => {
  const [, name, all] = globalThis.BetterMoodleUI.LOGOS.find(([key]) => key === id);
  return { id, name, back, scale, shapes: all.filter((_, i) => !without.includes(i)), alias: `Icon${id[0].toUpperCase()}${id.slice(1)}` };
});
const XML = '<?xml version="1.0" encoding="utf-8"?>\n<!-- Written by scripts/covers.mjs from extension/core/ui.js. Do not edit by hand. -->\n';
const round = (n) => String(Math.round(n * 1000) / 1000);
const drawable = ({ scale, shapes: list }) => `${XML}<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <group
        android:scaleX="${round(scale)}"
        android:scaleY="${round(scale)}"
        android:translateX="${round(54 - 64 * scale)}"
        android:translateY="${round(54 - 64 * scale)}">
${list.map(([colour, d, width]) => (width
    ? `        <path android:pathData="${d}" android:strokeColor="${colour}" android:strokeWidth="${width}" android:strokeLineCap="round" android:strokeLineJoin="round" />`
    : `        <path android:pathData="${d}" android:fillColor="${colour}" />`)).join('\n')}
    </group>
</vector>
`;
const adaptive = ({ id, back }) => `${XML}<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background><color android:color="${back}" /></background>
    <foreground android:drawable="@drawable/icon_${id}" />
    <monochrome android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;
const KOTLIN_ICONS = `// Written by scripts/covers.mjs from extension/core/ui.js. Do not edit by hand.
package io.github.csps0.bettermoodle.ui

import androidx.annotation.DrawableRes
import androidx.compose.ui.graphics.Color
import io.github.csps0.bettermoodle.R

/** An icon the app can have in the launcher. Each is an activity-alias in the manifest, and one of them is on. */
enum class AppIcon(val label: String, val alias: String, @param:DrawableRes val drawing: Int, val back: Color) {
    Klasszikus("Klasszikus", "MainActivity", R.drawable.ic_launcher_foreground, Color(0xFF09090B)),
${icons.map(({ id, name, back, alias }) => `    ${alias.slice(4)}("${name}", "${alias}", R.drawable.icon_${id}, Color(0xFF${back.slice(1).toUpperCase()})),`).join('\n')}
}
`;
const aliases = icons.map(({ id, alias }) => `        <activity-alias
            android:name=".${alias}"
            android:targetActivity=".AppActivity"
            android:enabled="false"
            android:exported="true"
            android:icon="@mipmap/icon_${id}"
            android:roundIcon="@mipmap/icon_${id}">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity-alias>`).join('\n');

// ---- Website: the four books of its made-up school -------------------------------------------
const pathsOf = (art, inks) => art.map(([ink, d, width]) => (width
  ? `<path fill='none' stroke='${inks[ink]}' stroke-width='${width}' stroke-linecap='round' stroke-linejoin='round' d='${d}'/>`
  : `<path fill='${inks[ink]}' fill-rule='evenodd' d='${d}'/>`));
const picture = (art, inks) => `url("data:image/svg+xml,${[
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${BOX.join(' ')}'>`,
  ...pathsOf(art, inks),
  '</svg>',
].join('').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const BOOKS = ['halozat', 'matek', 'magyar', 'nyelv'];
const bookRules = BOOKS.map((subject, i) => `[data-colour="${i}"] { --course: ${INKS[i].ground}; --cover: ${picture(SUBJECTS.find(([name]) => name === subject)[2], INKS[i])}; }`).join('\n');

// The plugins on the website: names and texts from the extension, each with its book.
runInThisContext(read('extension/core/plugins.js'));
const pluginList = globalThis.BetterMoodlePlugins.OFFICIAL.map((plugin) => {
  const inks = INKS[globalThis.BetterMoodlePlugins.colourOf(plugin)];
  const art = EXTRAS.find(([name]) => name === plugin.art)[1];
  const book = `<svg viewBox='${BARE.join(' ')}' preserveAspectRatio='xMidYMid slice' aria-hidden='true'><path fill='${inks.ground}' d='M-20 -20h140v200h-140z'/>${pathsOf(art, inks).join('')}</svg>`;
  return `          <li>${book.replace(/'/g, '"')}<div><h3>${plugin.name}</h3><p>${plugin.description}</p></div></li>`;
}).join('\n');

// The website in the other languages, and the names of themes and covers for the script on it.
const words = new Map();
const { add } = globalThis.BetterMoodleI18n;
globalThis.BetterMoodleI18n.add = (table) => { for (const [text, translations] of Object.entries(table)) words.set(text, translations); };
for (const file of ['words', 'words-student', 'words-plugins', 'words-settings']) runInThisContext(read(`extension/core/${file}.js`));
globalThis.BetterMoodleI18n.add = add;
const nameList = [...globalThis.BetterMoodleThemes.THEMES.map(({ name }) => name), ...SETS.map(({ name }) => name), ...STYLES.map(([, name]) => name), ...INK_SETS.map(([, name]) => name)];
const sitePage = (file) => original(file === 'index.html' ? within('website/index.html', pluginList, HTML_BLOCK) : read(`website/${file}`).replace(/\r\n/g, '\n'), file);

// ---- Page of the extension: a colour for what is too small for a picture -----------------------
const pageRules = INKS.map((ink, i) => `:where(html[data-mp-active="true"]) [data-colour="${i}"] { --course: var(--bm-ink-${i}, ${ink.ground}); --on-course: var(--bm-on-ink-${i}, #12201f); }`).join('\n');

const CSS_BLOCK = /(\/\* covers: [^\n]*\*\/\n)[\s\S]*?(\/\* end of covers \*\/)/;
const XML_BLOCK = /( *<!-- icons: [^\n]*-->\n)[\s\S]*?( *<!-- end of icons -->)/;
const HTML_BLOCK = /( *<!-- plugins: [^\n]*-->\n)[\s\S]*?( *<!-- end of plugins -->)/;
const within = (file, rules, BLOCK = CSS_BLOCK) => {
  const css = read(file);
  if (!BLOCK.test(css.replace(/\r\n/g, '\n'))) throw new Error(`${file}: no place for what this script writes`);
  const next = css.replace(/\r\n/g, '\n').replace(BLOCK, (_, start, end) => `${start}${rules}\n${end}`);
  return css.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next;
};

/**
 * The service worker of the web app keeps a copy of all files for the times without a connection, and brings a new one only when it has
 * changed itself. So it carries a mark that changes with every one of them. `files`: what this script writes.
 */
function marked(files) {
  const SW = 'webapp/sw.js';
  const MARK = /(const CACHE = 'bettermoodle-shell-)[^']*/;
  const text = read(SW).replace(/\r\n/g, '\n');
  const hash = createHash('sha256').update(text.replace(MARK, '$1'));
  for (const [, name] of /const SHELL = \[([\s\S]*?)\];/.exec(text)[1].matchAll(/'\.\/([^']+)'/g)) {
    const file = `webapp/${name}`;
    const bytes = file in files ? Buffer.from(files[file]) : existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file)) : Buffer.alloc(0);
    hash.update(`\n${name}\n`).update(bytes.toString('latin1').replace(/\r\n/g, '\n'), 'latin1');
  }
  return { ...files, [SW]: text.replace(MARK, `$1${hash.digest('hex').slice(0, 8)}`) };
}

/** File -> what must be in it */
export const outputs = () => marked({
  'extension/content/covers.js': SCRIPT,
  'webapp/js/covers.js': SCRIPT,
  'extension/core/cover-sets.js': SET_SCRIPT,
  'webapp/js/cover-sets.js': SET_SCRIPT,
  'website/cover-sets.js': SET_SCRIPT,
  [`${APP}/res/raw/cover_sets.json`]: `${JSON.stringify(SETS.map(({ id, name, art }) => ({ id, name, art: setArt(art) })))}\n`,
  'webapp/js/i18n.js': read('extension/core/i18n.js'),
  'webapp/js/themes.js': read('extension/core/themes.js'),
  'webapp/js/names.js': read('extension/core/names.js'),
  'webapp/js/report.js': read('extension/core/report.js').replace("const VERSION = '';", `const VERSION = '${JSON.parse(read('extension/manifest.json')).version}';`),
  'webapp/js/notices.js': read('extension/content/notices.js'),
  [`${KT}/ui/CoverArt.kt`]: KOTLIN,
  [`${KT}/core/ThemeList.kt`]: KOTLIN_THEMES,
  [`${KT}/ui/AppIcon.kt`]: KOTLIN_ICONS,
  'android/app/src/test/resources/themes.json': THEME_TEST,
  'android/app/src/test/resources/covers.json': COVER_TEST,
  [`${APP}/AndroidManifest.xml`]: within(`${APP}/AndroidManifest.xml`, aliases, XML_BLOCK),
  ...Object.fromEntries(icons.flatMap((icon) => [[`${APP}/res/drawable/icon_${icon.id}.xml`, drawable(icon)], [`${APP}/res/mipmap-anydpi/icon_${icon.id}.xml`, adaptive(icon)]])),
  'website/covers.js': SCRIPT,
  'website/i18n.js': read('extension/core/i18n.js'),
  'website/themes.js': read('extension/core/themes.js'),
  ...Object.fromEntries(FILES.flatMap((file) => {
    const page = sitePage(file);
    return [[`website/${file}`, page], ...PAGES.slice(1).map((one) => [`website/${one.at}${file}`, translate(page, one, words, file)])];
  })),
  ...siteFiles(read),
  'website/words.js': siteWords(nameList, words),
  'website/styles.css': within('website/styles.css', bookRules),
  'extension/content/content.css': within('extension/content/content.css', pageRules),
});

const same = (a, b) => a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');
export const outdated = () => Object.entries(outputs()).filter(([file, text]) => !same(read(file), text)).map(([file]) => file);

if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  for (const [file, text] of Object.entries(outputs())) {
    if (!same(read(file), text)) { mkdirSync(dirname(join(ROOT, file)), { recursive: true }); writeFileSync(join(ROOT, file), text); console.log(`${file}: updated`); }
  }
}

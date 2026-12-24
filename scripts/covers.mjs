// The course covers are drawn in scripts/covers-art.mjs. This writes them where they are used:
//   node scripts/covers.mjs
// scripts/verify.mjs calls outputs() to check that no written file is out of date.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BARE, BOX, INKS, OTHERS, SUBJECTS } from './covers-art.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => (existsSync(join(ROOT, file)) ? readFileSync(join(ROOT, file), 'utf8') : '');
const ROLES = ['ground', 'shade', 'main', 'light', 'dark'];
const NOTE = 'Written by scripts/covers.mjs from scripts/covers-art.mjs. Do not edit by hand.';

const shapes = (art) => art.map(([ink, path, width]) => [ROLES.indexOf(ink), path, ...(width ? [width] : [])]);

// ---- Extension and web app -------------------------------------------------------------------
const SCRIPT = `// ${NOTE}
'use strict';

globalThis.BetterMoodleCovers = (() => {
  const BOX = '${BOX.join(' ')}';
  const BARE = '${BARE.join(' ')}';
  // Paper, darker paper, main colour, light, dark.
  const INKS = [
${INKS.map((i) => `    ${JSON.stringify(ROLES.map((r) => i[r]))}`).join(',\n')}
  ];
  // Name, words, shapes: [ink, path, line width].
  const SUBJECTS = [
${SUBJECTS.map(([name, words, art]) => `    ['${name}', '${words}', ${JSON.stringify(shapes(art))}]`).join(',\n')}
  ];
  const OTHERS = [
${OTHERS.map(([name, art]) => `    ['${name}', '', ${JSON.stringify(shapes(art))}]`).join(',\n')}
  ];

  // The id decides the colours, so they are the same on every device. As Cover.of() in the Android app.
  const spread = (courseId) => Math.floor((Number(courseId) * 2654435761) / 256);
  const colourOf = (courseId) => spread(courseId) % INKS.length;

  /** The subject a course's name speaks of, or ''. */
  function subjectOf(name) {
    const words = String(name || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
    const fits = (mark) => (mark[0] === '=' ? words.includes(mark.slice(1)) : words.some((w) => w.startsWith(mark)));
    return SUBJECTS.find(([, marks]) => marks.split(' ').some(fits))?.[0] || '';
  }

  /** The cover of a course as an SVG element. Without a name printed on it, it shows its picture closer. */
  function draw(courseId, name, labelled) {
    const make = (tag, attributes) => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
      for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
      return el;
    };
    const subject = subjectOf(name);
    const art = SUBJECTS.find(([key]) => key === subject) || OTHERS[Math.floor(spread(courseId) / INKS.length) % OTHERS.length];
    const inks = INKS[colourOf(courseId)];
    const svg = make('svg', { viewBox: labelled ? BOX : BARE, preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': 'true', focusable: 'false' });
    svg.append(make('path', { fill: inks[0], d: 'M-20 -20h140v200h-140z' }));
    for (const [ink, d, width] of art[2]) {
      svg.append(make('path', width
        ? { fill: 'none', stroke: inks[ink], 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', d }
        : { fill: inks[ink], 'fill-rule': 'evenodd', d }));
    }
    return svg;
  }

  return { colourOf, subjectOf, draw };
})();
`;

// ---- Android ---------------------------------------------------------------------------------
const kotlinShapes = (art) => art.map(([ink, path, width]) => `        Piece(Ink.${ink[0].toUpperCase()}${ink.slice(1)}, "${path}"${width ? `, ${width}f` : ''}),`).join('\n');
const KOTLIN = `// ${NOTE}
package io.github.csps0.bettermoodle.ui

internal val coverInks = listOf(
${INKS.map((i) => `    inks(${ROLES.map((r) => `0xFF${i[r].slice(1).toUpperCase()}`).join(', ')}),`).join('\n')}
)

internal val coverSubjects = listOf(
${SUBJECTS.map(([name, words, art]) => `    CoverArt(\n        "${name}", "${words}",\n${kotlinShapes(art)}\n    ),`).join('\n')}
)

internal val otherCovers = listOf(
${OTHERS.map(([name, art]) => `    CoverArt(\n        "${name}", "",\n${kotlinShapes(art)}\n    ),`).join('\n')}
)
`;

// ---- Website: the four books of its made-up school -------------------------------------------
const picture = (art, inks) => `url("data:image/svg+xml,${[
  `<svg xmlns='http://www.w3.org/2000/svg' viewBox='${BOX.join(' ')}'>`,
  ...art.map(([ink, d, width]) => (width
    ? `<path fill='none' stroke='${inks[ink]}' stroke-width='${width}' stroke-linecap='round' stroke-linejoin='round' d='${d}'/>`
    : `<path fill='${inks[ink]}' fill-rule='evenodd' d='${d}'/>`)),
  '</svg>',
].join('').replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E')}")`;
const BOOKS = ['halozat', 'matek', 'magyar', 'nyelv'];
const bookRules = BOOKS.map((subject, i) => `[data-colour="${i}"] { --course: ${INKS[i].ground}; --cover: ${picture(SUBJECTS.find(([name]) => name === subject)[2], INKS[i])}; }`).join('\n');

// ---- Page of the extension: a colour for what is too small for a picture -----------------------
const pageRules = INKS.map((ink, i) => `:where(html[data-mp-active="true"]) [data-colour="${i}"] { --course: ${ink.ground}; }`).join('\n');

const BLOCK = /(\/\* covers: [^\n]*\*\/\n)[\s\S]*?(\/\* end of covers \*\/)/;
const within = (file, rules) => {
  const css = read(file);
  if (!BLOCK.test(css.replace(/\r\n/g, '\n'))) throw new Error(`${file}: no place for the covers`);
  const next = css.replace(/\r\n/g, '\n').replace(BLOCK, (_, start, end) => `${start}${rules}\n${end}`);
  return css.includes('\r\n') ? next.replace(/\n/g, '\r\n') : next;
};

/** File -> what must be in it */
export const outputs = () => ({
  'extension/content/covers.js': SCRIPT,
  'webapp/js/covers.js': SCRIPT,
  'android/app/src/main/kotlin/io/github/csps0/bettermoodle/ui/CoverArt.kt': KOTLIN,
  'website/styles.css': within('website/styles.css', bookRules),
  'extension/content/content.css': within('extension/content/content.css', pageRules),
});

const same = (a, b) => a.replace(/\r\n/g, '\n') === b.replace(/\r\n/g, '\n');
export const outdated = () => Object.entries(outputs()).filter(([file, text]) => !same(read(file), text)).map(([file]) => file);

if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  for (const [file, text] of Object.entries(outputs())) {
    if (!same(read(file), text)) { writeFileSync(join(ROOT, file), text); console.log(`${file}: updated`); }
  }
}

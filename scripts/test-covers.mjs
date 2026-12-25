#!/usr/bin/env node
// Tests which picture a course gets (extension/content/covers.js). The Android app checks the same names in CoreTest.
// Usage: node scripts/test-covers.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../extension/content/covers.js';
import '../extension/core/cover-sets.js';
import '../extension/core/i18n.js';
import '../extension/core/themes.js';
import { OTHERS, SUBJECTS } from './covers-art.mjs';

const { subjectOf, colourOf } = globalThis.BetterMoodleCovers;

const names = readFileSync(new URL('covers-names.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((line) => line.includes('\t'));
assert.ok(names.length > 30);
for (const line of names) {
  const [name, subject] = line.split('\t');
  assert.equal(subjectOf(name) || '-', subject, name);
}

// The colours of a course are the same everywhere: CoreTest has the same numbers.
assert.deepEqual([24, 48, 49, 21].map(colourOf), [0, 1, 2, 3]);
const ids = [11, 12, 13, 14, 166, 641, 99999];
assert.deepEqual(ids.map(colourOf), ids.map((id) => Number(((BigInt(id) * 2654435761n) >> 8n) % 8n)));

// Every other set has all the pictures, and only shapes that would also be accepted from somebody else.
const { subjects, others, cleanShapes, cleanPack, travel } = globalThis.BetterMoodleCovers;
const { SETS, artOf } = globalThis.BetterMoodleCoverSets;
for (const { id, art } of SETS.slice(1)) {
  assert.deepEqual(Object.keys(art).sort(), [...subjects, ...others].sort(), id);
  for (const [name, shapes] of Object.entries(art)) assert.deepEqual(cleanShapes(shapes), shapes, `${id} ${name}`);
}
assert.deepEqual(artOf('nincs ilyen'), {});

// Every picture has a colour for each of its shapes, in every way of drawing.
const { STYLES, inksOf, picture } = globalThis.BetterMoodleCovers;
let drawn = 0;
globalThis.document = { createElementNS: (_, tag) => ({ tag, kids: [], given: {}, setAttribute(name, value) { this.given[name] = String(value); }, append(...kids) { this.kids.push(...kids); } }), createElement: () => ({ getContext: () => null }) };
for (const [style] of STYLES) for (const key of [...subjects, ...others]) {
  for (const { given } of picture(key, inksOf()[drawn++ % 8], { style }).kids) {
    assert.match(given.fill === 'none' ? given.stroke : given.fill, /^#[0-9a-f]{6}$/i, `${style} ${key}: ${JSON.stringify(given).slice(0, 200)}`);
  }
}
delete globalThis.document;

// The example files are what docs/themes.md says they are.
const example = (file) => JSON.parse(readFileSync(new URL(`../examples/${file}`, import.meta.url), 'utf8'));
const { cleanTheme } = globalThis.BetterMoodleThemes;
assert.equal(cleanTheme(example('themes/mohazold.json').theme).name, 'Mohazöld');
const { pack } = example('covers/zseles-cukor.json');
assert.deepEqual(Object.keys(cleanPack(pack).art), Object.keys(pack.art));

// Courses with the same picture on their covers, whatever the colour. CoreTest has the same courses.
const { use, twins, printOf } = globalThis.BetterMoodleCovers;
const own = [[21, 'Angol B2'], [48, 'Matematika 11.B'], [49, 'Magyar nyelv'], [51, 'Matek szakkör'], [52, 'Angol társalgás']].map(([id, title]) => ({ id, title }));
const twinIds = (...accepted) => twins(own, accepted).map((group) => group.map(({ id }) => id));
use({});
assert.deepEqual(twinIds(), [[21, 52], [48, 51]]);
assert.deepEqual(twinIds(['48', '51']), [[21, 52]]);
assert.deepEqual(twinIds(['21', '52'], ['51', '48', '60']), []);
assert.deepEqual(twinIds(['48', '21'], null, ['21', '48', '52']), [[48, 51]]);
use({ courseStyles: { 51: { art: 'fizika' }, 49: { art: 'fizika' } } });
assert.deepEqual(twinIds(), [[21, 52], [49, 51]]);
use({ courseStyles: { 51: { colour: 3 } } });
assert.deepEqual(twinIds(), [[21, 52], [48, 51]]);
use({});
// Our own pictures are all different ones. The other sets are smaller: there some of them are the same.
assert.equal(new Set([...subjects, ...others].map(printOf)).size, subjects.length + others.length);
for (const { id, art } of SETS.slice(1)) {
  use({ coverSet: id, coverArt: art });
  assert(new Set([...subjects, ...others].map(printOf)).size > 15, id);
}
use({});

// How far the pen goes. The app must come to the same numbers: codesThatWouldHarm in CoreTest.kt has the same list.
const near = (d, expected) => assert(Math.abs(travel(d) - expected) < 0.01 || travel(d) === expected, `${d.slice(0, 40)}: ${travel(d)}`);
near('M0 0h10v10z', 34.142);
near('m10 0-10 0 5,5', 27.071);
near('M0 0C0 10 10 10 10 0S20-10 20 0', 60);
near('M0 0Q5 5 10 0T20 0', 28.284);
near('M0 0a5 5 0 0110 0', 41.416);
near('M0 0A1000 .001 0 0 1 0 100', 314159365.359);
near(`M1000 0${'L0 0z'.repeat(1000)}`, 2001000);
near(`M0 0${'h999h-999'.repeat(500)}`, 999000);
for (const wrong of ['M0 0L5', 'M0 0a5 5 0 2 1 1 1', 'M0 0L5 5 .', 'M0 0z5']) near(wrong, Infinity);
// Dashes along a line of millions, or endless paths, would keep the page busy for seconds.
const heavy = cleanPack({ art: {
  matek: [['main', 'M0 0Q1500000 1 3000000 0'], ['main', `M0 0${'L999 0L0 0'.repeat(500)}`], ['main', `M1000 0${'L0 0z'.repeat(1000)}`], ['main', `M0 0${'h999'.repeat(900)}`], ['main', 'M0 0L-99.5-20.25']],
  fizika: Array.from({ length: 60 }, () => ['main', `M0 0${'L10 20'.repeat(900)}`])
} });
assert.deepEqual(heavy.art.matek, [[2, 'M0 0L-99.5-20.25']]);
assert.equal(heavy.art.fizika.length, 3);
// A pack may start from any of our own pictures.
for (const [name, , shapes] of [...SUBJECTS, ...OTHERS]) if (Array.isArray(shapes)) assert.equal(cleanShapes(shapes).length, shapes.length, name);

console.log('Covers: OK');

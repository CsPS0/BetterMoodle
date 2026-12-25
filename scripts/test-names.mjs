// The shorter names that the user gives to courses, teachers and other texts: node scripts/test-names.mjs
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.document = { title: '', body: null };
runInThisContext(file('extension/core/names.js'));
const { clean, use, say, pageTitle } = globalThis.BetterMoodleNames;
assert.equal(file('webapp/js/names.js'), file('extension/core/names.js'), 'the web app has the same file: node scripts/covers.mjs');

// What may be kept
assert.deepEqual(clean({ ' Minta  Tanárnő Dr. ': ' Tanárnő ', ab: 'x', 'Üres név': '', 'Ugyanaz': 'Ugyanaz', 'Szám': 5 }), { 'Minta Tanárnő Dr.': 'Tanárnő' });
assert.deepEqual([clean(null), clean('x'), clean(['abc'])], [{}, {}, {}]);
assert.equal(clean({ [`a${'b'.repeat(500)}`]: 'c'.repeat(500) })[`a${'b'.repeat(199)}`].length, 80);
assert.equal(Object.keys(clean(Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`Név ${i}`, 'x'])))).length, 300);

/** The app on the phone has the same rules in Kotlin (core/Names.kt), and CoreTest reads these. */
const settings = {
  names: { 'Minta Anna Mária': 'Anna', 'Minta Anna': 'Anna néni', 'Dr. Teszt-Próba Béla (oktató)': 'Béla bá', 'Beadandó feladat a harmadik modulhoz': '3. beadandó', 'C++': 'cpp', 'Kör': 'Kör és Kör', 'Nagy $&': '$1 maradt' },
  courseStyles: { 1: { name: 'Matek' }, 2: { art: 'atom' }, 3: { name: 'Töri' }, 4: { name: 'Egyik' }, 5: { name: 'Másik' }, 6: { name: 'Kémia' }, 7: { name: 'Régi kémia' } },
  cachedCourses: [{ id: '1', title: 'Matematika 11.B 2025/2026 (1. félév)' }, { id: '2', title: 'Fizika' }, { id: '3', title: 'Történelem' }, { id: '4', title: 'Osztályközösség' }, { id: '5', title: 'Osztályközösség' }, { id: '6', title: 'Kémia 11' }, { id: '7', title: 'Kémia' }]
};
const cases = [
  ['Minta Anna Mária', 'Anna'], // the longest one first
  ['Minta Anna, Minta Anna Mária', 'Anna néni, Anna'],
  ['Írta: Minta  Anna\u00a0Mária.', 'Írta: Anna.'],
  ['Minta Annának', 'Minta Annának'], // a part of a longer word stays
  ['XMinta Anna', 'XMinta Anna'],
  ['Dr. Teszt-Próba Béla (oktató) beküldte', 'Béla bá beküldte'],
  ['Lezárult: Beadandó feladat a harmadik modulhoz', 'Lezárult: 3. beadandó'],
  ['C++ és C+', 'cpp és C+'],
  ['A Kör az', 'A Kör és Kör az'], // once, though the short name has the long one in it
  ['Nagy $&!', '$1 maradt!'],
  ['Matematika 11.B 2025/2026 (1. félév)', 'Matek'],
  ['\n  Matematika 11.B  2025/2026 (1. félév) \n', '\n  Matek \n'],
  ['Fizika', 'Fizika'],
  ['Történelem', 'Töri'],
  ['A történelem és a Történelem', 'A történelem és a Történelem'], // a course only where nothing else stands beside it
  ['Osztályközösség', 'Osztályközösség'], // two of them: here nobody knows which one it is
  ['Kémia 11', 'Kémia'],
  ['Kémia', 'Kémia'], // the short name of one course and the title of another
  ['', '']
];
const check = () => { for (const [from, to] of cases) assert.equal(say(from), to, `"${from}"`); };
use(settings);
check();
assert.equal(say(null), '');

// The browser tab
const { title } = { title: 'Kurzus: Történelem | Iskola' };
document.title = title;
assert.equal(pageTitle(), title);

// Without names everything is as it was.
use({});
for (const [from] of cases) assert.equal(say(from), from);

const TEST = 'android/app/src/test/resources/names.json';
const wanted = `${JSON.stringify({ settings, cases }, null, 1)}\n`;
if (process.argv.includes('--write')) writeFileSync(new URL(`../${TEST}`, import.meta.url), wanted);
assert.equal(file(TEST).replace(/\r\n/g, '\n'), wanted, `${TEST}: node scripts/test-names.mjs --write`);

console.log(`Names OK: ${cases.length} texts`);

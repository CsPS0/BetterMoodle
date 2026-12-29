// Whose courses the short names, covers and pins are for (extension/core/state.js): node scripts/test-state.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

globalThis.document = { documentElement: null };
for (const file of ['state', 'dress']) runInThisContext(readFileSync(new URL(`../extension/core/${file}.js`, import.meta.url), 'utf8'));
const { complete, at, toStore, ofMoodle, moodleKey, KEYS } = globalThis.BetterMoodleState;

const SCHOOL = 'https://moodle.example.edu';
const OTHER = 'https://other.example.org/moodle';
const NOTHING = { courseStyles: {}, pinnedCourses: [], sameCovers: [] };
const own = ({ courseStyles, pinnedCourses, sameCovers }) => ({ courseStyles, pinnedCourses, sameCovers });
/** A browser: what is stored, and a page of the Moodle at [root] that reads it, changes something and stores that. */
const open = (store, root) => at(complete(store), root);
const change = (store, root, changed) => {
  const state = Object.assign(open(store, root), changed);
  return { ...store, ...toStore(changed, state, root) };
};

assert.ok(KEYS.includes('byMoodle'), 'is read with everything else');

// 1.4.0 stored them once for all Moodles. They stay with the one that was open last.
const before = { lastMoodleWwwroot: SCHOOL, theme: 'light', courseStyles: { 5: { name: 'Matek', hidden: true } }, pinnedCourses: ['5'], sameCovers: [['5', '6']] };
assert.deepEqual(own(open(before, SCHOOL)), { courseStyles: before.courseStyles, pinnedCourses: ['5'], sameCovers: [['5', '6']] });
assert.deepEqual(own(open(before, OTHER)), NOTHING, 'course 5 of another Moodle is another course');
assert.equal(open(before, OTHER).theme, 'light', 'the settings are the same everywhere');

// The other one is open now, and its address is stored as the last one. Nothing of the first is lost over that.
let store = { ...before, lastMoodleWwwroot: OTHER, byMoodle: open(before, OTHER).byMoodle };
assert.deepEqual(own(open(store, SCHOOL)).courseStyles, before.courseStyles);
assert.deepEqual(own(open(store, OTHER)), NOTHING);

// Two tabs, one after the other
store = change(store, OTHER, { courseStyles: { 5: { name: 'Kémia' } } });
store = change(store, SCHOOL, { pinnedCourses: ['5', '7'] });
store = change(store, OTHER, { pinnedCourses: ['9'], theme: 'midnight' });
assert.deepEqual(own(open(store, SCHOOL)), { courseStyles: { 5: { name: 'Matek', hidden: true } }, pinnedCourses: ['5', '7'], sameCovers: [['5', '6']] });
assert.deepEqual(own(open(store, OTHER)), { courseStyles: { 5: { name: 'Kémia' } }, pinnedCourses: ['9'], sameCovers: [] });
assert.equal(open(store, SCHOOL).theme, 'midnight');
assert.deepEqual(own(store), own(before), 'the old ones stay as they were, for whoever goes back to 1.4.0');

// A change that is not about courses is stored as it is.
assert.deepEqual(toStore({ theme: 'light' }, open(store, SCHOOL), SCHOOL), { theme: 'light' });
// What the last one had is taken away again.
assert.deepEqual(own(open(change(store, OTHER, { courseStyles: {} }), OTHER)).courseStyles, {});

// A school that goes over to https is still the same Moodle.
assert.equal(moodleKey('http://moodle.example.edu'), moodleKey(SCHOOL));
assert.notEqual(moodleKey(`${SCHOOL}/a`), moodleKey(`${SCHOOL}/b`), 'two Moodles at one address');
assert.deepEqual(own(open({ ...before, lastMoodleWwwroot: 'http://moodle.example.edu' }, SCHOOL)).pinnedCourses, ['5']);

// A backup that is loaded before any Moodle was open is for the first one, and only for that.
store = change({}, '', { courseStyles: { 3: { name: 'Töri' } } });
assert.equal(open(store, SCHOOL).courseStyles[3].name, 'Töri');
store = { ...store, lastMoodleWwwroot: SCHOOL, byMoodle: open(store, SCHOOL).byMoodle };
assert.deepEqual([open(store, SCHOOL).courseStyles[3]?.name, open(store, OTHER).courseStyles], ['Töri', {}]);

// Broken data is no reason to stop.
for (const byMoodle of [null, 5, [], { [moodleKey(SCHOOL)]: null }, { [moodleKey(SCHOOL)]: { courseStyles: [], pinnedCourses: 'x' } }]) {
  assert.deepEqual(own(open({ lastMoodleWwwroot: SCHOOL, byMoodle }, SCHOOL)), NOTHING, JSON.stringify(byMoodle));
}
assert.deepEqual(ofMoodle({}, SCHOOL), NOTHING);
assert.notEqual(ofMoodle({}, SCHOOL).courseStyles, ofMoodle({}, SCHOOL).courseStyles, 'never the same object twice');

// The settings and the side panel stay open while pages in other tabs store something (extension/core/dress.js).
const { take, save } = globalThis.BetterMoodleDress;
store = { lastMoodleWwwroot: SCHOOL, byMoodle: { [moodleKey(SCHOOL)]: { courseStyles: { 5: { name: 'Matek' } } }, [moodleKey(OTHER)]: { pinnedCourses: ['9'] } } };
globalThis.chrome = { storage: { local: { set: async (stored) => { Object.assign(store, structuredClone(stored)); } } } };
const panel = open(store, SCHOOL);
const typed = { courseStyles: { 5: { name: 'Mat' } } };
Object.assign(panel, typed); // shown at once, stored a moment later
take(panel, { cachedDeadlines: { newValue: [] } });
assert.equal(panel.courseStyles[5].name, 'Mat', 'what is being typed stays');
store.byMoodle = { ...store.byMoodle, [moodleKey(SCHOOL)]: { ...store.byMoodle[moodleKey(SCHOOL)], pinnedCourses: ['5'] } };
take(panel, { byMoodle: { newValue: structuredClone(store.byMoodle) } });
await save(panel, typed);
const both = { courseStyles: { 5: { name: 'Mat' } }, pinnedCourses: ['5'], sameCovers: [] };
assert.deepEqual([own(panel), own(open(store, SCHOOL))], [both, both], 'the name that was typed and the pin from the other tab');
take(panel, { lastMoodleWwwroot: { newValue: OTHER } });
assert.deepEqual(own(panel), { courseStyles: {}, pinnedCourses: ['9'], sameCovers: [] }, 'another Moodle was opened');

console.log('State: ok');

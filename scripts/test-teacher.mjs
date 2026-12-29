#!/usr/bin/env node
// Tests what stands in the header of a teacher's page (extension/content/teacher.js).
// Usage: node scripts/test-teacher.mjs

import assert from 'node:assert/strict';
import '../extension/content/teacher.js';

const { isWorkPage, titleOf } = globalThis.BetterMoodleTeacher;

// --- The low header: everywhere but on the page of the activity itself, which students see too ---
assert.equal(isWorkPage('/mod/assign/view.php', '?id=4'), false);
assert.equal(isWorkPage('/moodle/mod/quiz/view.php', ''), false);
assert.equal(isWorkPage('/mod/forum/discuss.php', '?d=2'), false);
assert.equal(isWorkPage('/mod/assign/view.php', '?id=4&action=grading'), true);
assert.equal(isWorkPage('/mod/quiz/edit.php', '?cmid=4'), true);
assert.equal(isWorkPage('/course/view.php', '?id=4'), true);
assert.equal(isWorkPage('/grade/report/grader/index.php', '?id=4'), true);

// --- The name of the page ---
const course = 'Fizika';
// An activity is called by its own name, whatever else stands there.
assert.deepEqual(titleOf({ activity: ' Első  dolgozat ', course, tab: 'Beállítások', heading: 'Beállítások szerkesztése' }), { title: 'Első dolgozat', said: false });
// With a selector under the tabs the tab is the name; the selector says which part of it.
assert.deepEqual(titleOf({ course, h1: course, tab: 'Értékelések', selector: 'Skálák', heading: 'Saját skálák' }), { title: 'Értékelések', said: false });
assert.deepEqual(titleOf({ course, h1: course, tab: '', selector: 'Naplók' }), { title: 'Naplók', said: false });
// Without one the heading is, and then it need not stand there twice.
assert.deepEqual(titleOf({ course, h1: course, tab: 'Beállítások', heading: 'Kurzusbeállítások szerkesztése' }), { title: 'Kurzusbeállítások szerkesztése', said: true });
assert.deepEqual(titleOf({ course, h1: `${course}: Lomtár`, heading: `${course}: Lomtár` }), { title: 'Lomtár', said: true });
// A page without a heading: the end of the breadcrumbs, then the tab, then Moodle's own title, then the course.
assert.deepEqual(titleOf({ course, h1: course, tab: 'Résztvevők', crumb: 'Csoport szerkesztése' }), { title: 'Csoport szerkesztése', said: false });
assert.deepEqual(titleOf({ course, h1: course, tab: 'Kérdésbankok', crumb: course }), { title: 'Kérdésbankok', said: false });
assert.deepEqual(titleOf({ course, h1: `${course}: Csoportok` }), { title: 'Csoportok', said: false });
assert.deepEqual(titleOf({ course, h1: course }), { title: course, said: false });
// A page that says its name only in the browser's tab, but not when that is the course's name again
assert.deepEqual(titleOf({ course, h1: course, tabOfBrowser: 'Teljesítési feltételek' }), { title: 'Teljesítési feltételek', said: false });
assert.deepEqual(titleOf({ course, h1: `${course}: Csoportok`, tabOfBrowser: 'Valami' }), { title: 'Csoportok', said: false });
assert.deepEqual(titleOf({ course, h1: course, tabOfBrowser: `Kurzus: ${course}` }), { title: course, said: false });
assert.deepEqual(titleOf({ h1: 'Ötletek' }), { title: 'Ötletek', said: false });
assert.deepEqual(titleOf({}), { title: '', said: false });

console.log('Teacher pages: header size and page names work.');

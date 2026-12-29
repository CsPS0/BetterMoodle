#!/usr/bin/env node
// Tests what the course page says about a student's assignments, and which events are deadlines (extension/content/student.js).
// Usage: node scripts/test-student.mjs

import assert from 'node:assert/strict';
import '../extension/core/i18n.js';
import '../extension/core/ui.js';
import '../extension/content/student.js';

const { handInOf, isDeadline, hasBlocks, KIND_ICONS } = globalThis.BetterMoodleStudent;

// As much of an assignment's page as handInOf() asks for: the classes in the table of states, the buttons, the first line of the feedback.
const comment = (textContent) => ({ textContent, querySelector: (s) => (s === '.plugincontentsummary' ? {} : null) }); // Moodle puts what a teacher wrote into this box
const row = (words) => ({ textContent: ' Graded ', closest: () => ({ previousElementSibling: words ? { querySelector: () => ({ textContent: words }) } : null }) });
const page = (states, buttons = [], grade = '', words = '') => ({
  querySelector(selector) {
    if (selector === '.submissionstatustable') return { querySelector: (s) => (states.includes(s.slice(1)) ? row(words) : null) };
    if (selector.startsWith('.feedback')) return grade.textContent ? grade : grade ? { textContent: grade, querySelector: () => null } : null;
    return buttons.some((action) => selector.includes(`"${action}"`)) ? {} : null;
  }
});
const said = (...args) => { const s = handInOf(page(...args)); return [s.label, s.action, s.note]; };

// --- Not handed in yet: a button when Moodle has one, otherwise a word on why there is none ---
assert.deepEqual(said(['submissionnotgraded'], ['editsubmission']), ['Beadás', 'editsubmission', '']);
assert.deepEqual(said(['submissionnotgraded']), ['', '', 'Most nem adható be']);
// An oral exam is not closed: it has nothing to hand in, and Moodle says so.
assert.deepEqual(said(['submissionnotgraded'], [], '', ' Nothing to submit\n online '), ['', '', 'Nothing to submit online']);
assert.deepEqual(said(['submissionstatussubmitted', 'submissionnotgraded'], [], '', 'Submitted for grading'), ['', '', 'Beadva']);
// --- A draft still has to be handed in, on the assignment's own page ---
assert.deepEqual(said(['submissionstatusdraft', 'submissionnotgraded'], ['editsubmission', 'submit']), ['Beadás', '', 'Piszkozat']);
assert.deepEqual(said(['submissionstatusdraft', 'submissionnotgraded'], ['editsubmission']), ['Szerkesztés', 'editsubmission', 'Piszkozat']);
// --- Handed in: it can be changed only while Moodle lets it ---
assert.deepEqual(said(['submissionstatussubmitted', 'submissionnotgraded'], ['editsubmission']), ['Szerkesztés', 'editsubmission', 'Beadva']);
assert.deepEqual(said(['submissionstatussubmitted', 'submissionnotgraded']), ['', '', 'Beadva']);
// --- Graded, and given back for another try ---
assert.deepEqual(said(['submissionstatussubmitted', 'submissiongraded'], [], ' 88,00 /  100,00 '), ['', '', '88,00 / 100,00']);
assert.deepEqual(said(['submissionstatusreopened', 'submissionnotgraded'], ['editsubmission'], '40,00 / 100,00'), ['Beadás', 'editsubmission', '40,00 / 100,00']);
// A grade can be a word. A dash is none.
assert.deepEqual(said(['submissionstatussubmitted', 'submissiongraded'], [], ' Kiválóan megfelelt '), ['', '', 'Kiválóan megfelelt']);
for (const none of ['-', ' – ', '—', '']) assert.deepEqual(said(['submissionstatussubmitted', 'submissiongraded'], [], none), ['', '', 'Beadva'], none);
// Where there are no grades, the feedback begins with the teacher's comment. That is no grade.
assert.deepEqual(said(['submissionstatussubmitted', 'submissiongraded'], [], comment('Szép munka, de hiányzik a forrás.')), ['', '', 'Beadva']);
assert.deepEqual(said(['submissiongraded'], [], comment('Szép munka, de hiányzik a forrás.')), ['', '', 'Graded']);
// --- A page without the table (a teacher's, or a site that says it differently) leaves the button as it was ---
assert.equal(handInOf({ querySelector: () => null }), null);

// --- "Opens" is not a deadline that is over, but one that is still to come is shown ---
assert.equal(isDeadline({ eventtype: 'open', timesort: 100 }, 200), false);
assert.equal(isDeadline({ eventtype: 'open', timesort: 300 }, 200), true);
assert.equal(isDeadline({ eventtype: 'close', timesort: 100 }, 200), true);
// An online lesson that has begun is going on, not late.
assert.equal(isDeadline({ eventtype: 'meeting_start', timesort: 100 }, 200), false);
assert.equal(isDeadline({ eventtype: 'meeting_start', timesort: 300 }, 200), true);
assert.equal(isDeadline({ eventtype: 'due', timesort: 100 }, 200), true);
assert.equal(isDeadline({ timesort: 100 }, 200), true);

// --- The button of the blocks is there for blocks of the site, not for those that are shown on the page anyway ---
const drawer = (...blocks) => ({ querySelectorAll: () => blocks.map((name) => ({ matches: (s) => s.includes(name) })) });
assert.equal(hasBlocks(null), false);
assert.equal(hasBlocks(drawer('block_fake')), false);
assert.equal(hasBlocks(drawer('block_fake', 'block_html')), true);

// --- Every kind of activity has an icon that exists ---
for (const [kind, name] of Object.entries(KIND_ICONS)) assert.ok(globalThis.BetterMoodleUI.ICONS[name], `${kind}: no icon called ${name}`);

console.log('Student: all checks passed');

#!/usr/bin/env node
// Tests how the "Feladatok" page reads and sorts assignments (extension/content/tasks.js).
// Usage: node scripts/test-tasks.mjs

import assert from 'node:assert/strict';
import '../extension/content/tasks.js';

const { stateNames, fromOverview, fromPage, readDate, partOf, parts, colourOf, dayOf, timeLeft } = globalThis.BetterMoodleTasks;

// Moodle's own sentences; a course can have another language than the user.
const names = stateNames([
  { stringid: 'submissionstatus_submitted', string: 'Értékelésre leadva' }, { stringid: 'submissionstatus_new', string: 'Nincs leadott munka' },
  { stringid: 'submissionstatus_submitted', string: 'Submitted for grading' }, { stringid: 'submissionstatus_draft', string: 'Draft (not submitted)' },
  { stringid: 'submissionstatus_reopened', string: 'Reopened' }, { stringid: 'other', string: 'x' }
]);

const text = (value) => String(value ?? '');

// --- Moodle 5.1 and later ---
const course = { id: 7, title: 'Fizika' };
const item = (key, content, name = 'x') => ({ key, name, contentjson: JSON.stringify(content) });
const activity = (cmid, due, state, grade) => ({
  cmid, name: `Feladat ${cmid}`, url: `https://moodle.example.edu/mod/assign/view.php?id=${cmid}`, haserror: false,
  items: [item('duedate', due ? { timestamp: due } : { value: null }), item('submissionstatus', { content: state }), item('Értékelés', grade ? { value: '5.0', content: grade } : { value: null, content: '-' }, 'Értékelés')]
});
const read = fromOverview(course, {
  activities: [
    activity(1, 900, 'Értékelésre leadva'), activity(2, 900, 'Submitted for grading', '5,00'), activity(3, 900, ' Nincs  leadott munka'),
    activity(4, 0, 'Draft (not submitted)'), activity(5, 900, 'Keine Abgabe'), activity(6, 2000, 'Reopened', '2,00'), activity(7, 1500, 'Nincs leadott munka'),
    { ...activity(8, 1, ''), haserror: true }
  ]
}, names, text);
assert.deepEqual(read.map((t) => t.state), ['submitted', 'graded', 'todo', 'draft', 'unknown', 'reopened', 'todo']);
assert.deepEqual([read[1].grade, read[0].grade, read[0].courseName, read[3].due], ['5,00', '', 'Fizika', 0]);
assert.deepEqual(fromOverview(course, { activities: [] }, names, text), []);

// --- Parts: open work first and soonest first, then what is over, newest first ---
assert.deepEqual(read.map((t) => partOf(t, 1000)), ['past', 'past', 'late', 'undated', 'past', 'coming', 'coming']);
assert.deepEqual(parts(read, 1000).map((p) => [p.key, ...p.tasks.map((t) => t.id)]), [['late', '3'], ['coming', '7', '6'], ['undated', '4'], ['past', '1', '2', '5']]);

// --- Older Moodle: written dates ---
const at = (...date) => new Date(...date).getTime() / 1000;
assert.equal(readDate('2027. március 5., péntek, 23:59', 'hu'), at(2027, 2, 5, 23, 59));
assert.equal(readDate('Friday, 5 March 2027, 11:59 PM', 'en'), at(2027, 2, 5, 23, 59));
assert.equal(readDate('Friday, March 5, 2027, 12:05 AM', 'en-us'), at(2027, 2, 5, 0, 5));
assert.equal(readDate('Freitag, 5. März 2027, 08:00', 'de'), at(2027, 2, 5, 8));
assert.equal(readDate('piątek, 5 marca 2027, 08:00', 'pl'), at(2027, 2, 5, 8));
assert.equal(readDate('sábado, 1 de mayo de 2027, 08:00', 'es'), at(2027, 4, 1, 8));
for (const none of ['-', '', undefined, 'holnap', '2027']) assert.equal(readDate(none, 'hu'), 0);

// --- Older Moodle: its page with a course's assignments ---
// Just enough of a page for fromPage(): cells with text and attributes, one of them holding the link.
const url = 'https://moodle.example.edu/mod/assign/view.php?id=';
const cell = (textContent, attributes = {}, link = null) => ({ textContent, contains: (node) => node === link, getAttribute: (name) => attributes[name] ?? null, link });
const linkCell = (id, name, attributes) => cell(name, attributes, { textContent: name, href: url + id, getAttribute: () => url + id });
const page = (...rows) => ({
  querySelectorAll: () => rows.map((cells) => ({
    children: cells,
    querySelector: () => cells.find((c) => c.link)?.link ?? null,
    querySelectorAll: () => cells.filter((c) => c.getAttribute('data-mdl-overview-item'))
  }))
});
const facts = (list) => list.map((t) => [t.id, t.name, t.due, t.state, t.grade]);

// Up to 4.5: a plain table, with or without a section column.
assert.deepEqual(facts(fromPage(course, page(
  [cell('Téma'), cell('Feladatok'), cell('Határidő'), cell('Leadott munka'), cell('Pont')],
  [cell('1. téma'), linkCell(21, 'Esszé'), cell('2027. március 5., péntek, 23:59'), cell('Nincs leadott munka'), cell('-')],
  [linkCell(22, 'Labor'), cell('-'), cell('Értékelésre leadva'), cell('5,00')]
), names, 'hu')), [['21', 'Esszé', at(2027, 2, 5, 23, 59), 'todo', ''], ['22', 'Labor', 0, 'graded', '5,00']]);

// 5.0: the same page leads to the course overview, whose cells carry the values.
const marked = (key, content, value = '') => cell(content, { 'data-mdl-overview-item': key, 'data-mdl-overview-value': String(value) });
assert.deepEqual(facts(fromPage(course, page(
  [linkCell(31, 'Projekt', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Projekt' }), marked('duedate', 'Holnap', 1500), marked('submissionstatus', 'Draft (not submitted)', 'x')],
  [linkCell(32, 'Kész', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Kész' }), marked('duedate', '-'), marked('submissionstatus', 'Submitted for grading', 'x')]
), names, 'hu')), [['31', 'Projekt', 1500, 'draft', ''], ['32', 'Kész', 0, 'submitted', '']]);

// --- The colours of the Android app: Palette.course() gives these for the same courses ---
assert.deepEqual([11, 12, 13, 14, 166, 641].map(colourOf), [11, 12, 13, 14, 166, 641].map((id) => Number(((BigInt(id) * 2654435761n) >> 8n) % 8n)));

// Where months are only numbers, Moodle's own text is shown instead of a guess.
assert.deepEqual(['zh', 'ja'].map((l) => readDate('2027年3月5日 星期五 23:59', l)), [0, 0]);

// --- Days and time left, in the words of the Android app (Format.kt) ---
const today = at(2026, 11, 24, 12);
assert.deepEqual([at(2026, 11, 23, 23), at(2026, 11, 24, 23), at(2026, 11, 25, 1), at(2026, 11, 22), at(2025, 10, 3), at(2027, 0, 1)].map((t) => dayOf(t, today)),
  ['Tegnap', 'Ma', 'Holnap', 'Dec. 22.', '2025. nov. 3.', '2027. jan. 1.']);
assert.deepEqual([59, 3600, 5400, 86400, 86400 + 18 * 3600 + 60, 6 * 86400 + 3600, 8 * 86400 + 7200].map(timeLeft),
  ['Még 0 perc', 'Még 1 óra', 'Még 1 óra 30 perc', 'Még 1 nap', 'Még 1 nap 18 óra', 'Még 6 nap 1 óra', 'Még 8 nap']);

console.log('Assignment page: all checks passed');

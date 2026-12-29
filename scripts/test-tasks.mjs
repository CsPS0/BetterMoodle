#!/usr/bin/env node
// Tests how the "Feladatok" page reads and sorts assignments (extension/content/tasks.js).
// Usage: node scripts/test-tasks.mjs

import assert from 'node:assert/strict';
import '../extension/core/i18n.js';
import '../extension/content/tasks.js';

const { stateNames, fromOverview, closedIn, fromPage, readDate, partOf, isOpen, parts, waiting, handedIn, toGrade, dayOf, timeLeft } = globalThis.BetterMoodleTasks;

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

// --- For whoever grades an assignment: how many handed it in, and how many of those wait for a grade ---
// As Moodle 5.2 answers a teacher; a student gets the state instead of the last two.
const taught = (cmid, due, submitted, sentence, waiting, hidden = false) => ({
  cmid, name: `Dolgozat ${cmid}`, url: `https://moodle.example.edu/mod/assign/view.php?id=${cmid}`, haserror: false,
  items: [
    item('name', { activityname: `Dolgozat ${cmid}`, hidden }, 'Név'), item('duedate', due ? { timestamp: due } : { value: null }, 'Határidő'),
    item('submissions', { value: submitted, datatype: 'integer', content: sentence }, 'Leadott munkák'),
    { ...item('actions', { content: 'Értékelés', linkurl: `https://moodle.example.edu/mod/assign/view.php?id=${cmid}&action=grading` }, 'Műveletek'), alertcount: waiting }
  ]
});
const teaching = fromOverview(course, {
  activities: [
    taught(41, 900, 20, '20, összesen 22', 5), taught(42, 900, 18, '18 of 22', 0), taught(43, 2000, 9, '9, összesen 22', 9), taught(44, 2000, 0, '0, összesen 22', 0, true),
    taught(45, 0, 4, '4, összesen 22', 4), taught(46, 800, 22, '22, összesen 22', 1), taught(47, 0, 3, 'három', 0), activity(48, 1500, 'Nincs leadott munka')
  ]
}, names, text);
assert.deepEqual(teaching.map((t) => t.grading && [t.grading.submitted, t.grading.total, t.grading.waiting]), [[20, 22, 5], [18, 22, 0], [9, 22, 9], [0, 22, 0], [4, 22, 4], [22, 22, 1], [3, 0, 0], undefined]);
assert.equal(teaching[0].grading.url, 'https://moodle.example.edu/mod/assign/view.php?id=41&action=grading');
assert.deepEqual(teaching.filter((t) => t.hidden).map((t) => t.id), ['44']);
assert.ok(read.every((t) => !('grading' in t) && !('hidden' in t)), 'nothing is added to the assignments of a student');
assert.deepEqual([handedIn(teaching[0].grading), toGrade(teaching[0].grading), handedIn(teaching[6].grading), toGrade(teaching[1].grading)], ['20 / 22 beadva', '5 javításra vár', '3 beadva', '']);
assert.equal(handedIn(teaching[3].grading), 'Nincs leadott munka', 'also right for an oral exam, which Moodle does not tell apart');
// What waits for a grade comes first, the oldest deadline first; without a deadline it is last. Somebody can teach one course and learn in another.
assert.deepEqual(parts(teaching, 1000).map((p) => [p.key, ...p.tasks.map((t) => t.id)]), [['grading', '46', '41', '43', '45'], ['coming', '48', '44'], ['undated', '47'], ['past', '42']]);
// On the start page the works of last year's courses come after this year's, however old they are.
assert.deepEqual([new Set(), new Set(['9'])].map((over) => waiting(teaching.map((t) => (t.id === '46' ? { ...t, courseId: '9' } : t)), 1000, over).map((t) => t.id)), [['46', '41', '43', '45'], ['41', '43', '45', '46']]);
assert.deepEqual(waiting(read, 1000, new Set()), [], 'a student has nothing to grade');
// An assignment of one's own that nobody waits for is nothing to do.
assert.deepEqual(teaching.filter((t) => isOpen(t, 1000)).map((t) => t.id), ['41', '43', '45', '46', '48']);
assert.deepEqual(read.map((t) => isOpen(t, 1000)), read.map((t) => partOf(t, 1000) !== 'past'));

// --- Substitutes ---
// Whoever may neither grade an assignment nor hand it in gets only its name and its date: that is nobody's to-do.
const looking = (cmid) => ({ ...taught(cmid, 2000, 9, '9, összesen 22', 9), items: taught(cmid, 2000, 9, '', 9).items.slice(0, 2) });
assert.deepEqual(fromOverview(course, { activities: [looking(51), taught(52, 2000, 1, '1, összesen 2', 1), activity(53, 1500, 'Nincs leadott munka')] }, names, text).map((t) => t.id), ['52', '53']);
// A locked assignment comes with nothing more either, but Moodle says that it is locked: it is still the student's to do.
const locked = (cmid) => ({ ...looking(cmid), items: [item('name', { activityname: `Zárolt ${cmid}`, available: false }, 'Név'), item('duedate', { timestamp: 2000 }, 'Határidő')] });
const waits = fromOverview(course, { activities: [activity(57, 1500, 'Nincs leadott munka'), locked(58)] }, names, text);
assert.deepEqual(waits.map((t) => [t.id, t.due, t.locked, partOf(t, 1000)]), [['57', 1500, undefined, 'coming'], ['58', 2000, true, 'coming']]);
assert.deepEqual(fromOverview(course, { activities: [locked(59)] }, names, text).map((t) => t.id), ['59']);
// Whoever only looks at the course has nothing to do with its locked ones.
assert.deepEqual(fromOverview(course, { activities: [locked(60), looking(61)] }, names, text), []);
// In separate groups Moodle names the assignments to somebody who is in no group, and says only why there is nothing more.
const shut = (cmid) => ({ cmid, name: `Zárt ${cmid}`, url: 'x', haserror: true, items: [item('name', { activityname: `Zárt ${cmid}`, errormessages: ['Ön nem tagja  egy csoportnak sem'] }, 'Név')] });
assert.deepEqual(fromOverview(course, { activities: [shut(54)] }, names, text), []);
assert.deepEqual(closedIn(course, { activities: [shut(54), taught(55, 2000, 1, '1, összesen 2', 1), { cmid: 56, haserror: true }] }, text), [
  { id: '54', courseId: '7', courseName: 'Fizika', reason: 'Ön nem tagja egy csoportnak sem' }, { id: '56', courseId: '7', courseName: 'Fizika', reason: '' }
]);
assert.deepEqual([closedIn(course, null, text), closedIn(course, { activities: [] }, text)], [[], []]);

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
const cell = (textContent, attributes = {}, link = null, grading = null) => ({ textContent, contains: (node) => node === link, getAttribute: (name) => attributes[name] ?? null, querySelector: () => grading, link });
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

// A teacher finds the number of works there, and a link to the ones without a grade.
const gradingCell = (textContent) => cell(textContent, {}, null, { textContent });
const numbersOf = (list) => list.map((t) => [t.id, t.grading?.submitted, t.grading?.total, t.grading?.waiting, t.grading?.url, t.state, t.grade]);
assert.deepEqual(numbersOf(fromPage(course, page(
  [cell('1. téma'), linkCell(23, 'Esszé'), cell('2027. március 5., péntek, 23:59'), cell('12'), gradingCell('Értékelésre vár: 5')],
  [linkCell(24, 'Labor'), cell('-'), cell('0'), gradingCell('Értékelésre vár: 0')]
), names, 'hu')), [['23', 12, 0, 5, `${url}23&action=grading`, 'unknown', ''], ['24', 0, 0, 0, `${url}24&action=grading`, 'unknown', '']]);

// 5.0: the same page leads to the course overview, whose cells carry the values.
const marked = (key, content, value = '') => cell(content, { 'data-mdl-overview-item': key, 'data-mdl-overview-value': String(value) });
assert.deepEqual(facts(fromPage(course, page(
  [linkCell(31, 'Projekt', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Projekt' }), marked('duedate', 'Holnap', 1500), marked('submissionstatus', 'Draft (not submitted)', 'x')],
  [linkCell(32, 'Kész', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Kész' }), marked('duedate', '-'), marked('submissionstatus', 'Submitted for grading', 'x')]
), names, 'hu')), [['31', 'Projekt', 1500, 'draft', ''], ['32', 'Kész', 0, 'submitted', '']]);

assert.deepEqual(numbersOf(fromPage(course, page(
  [linkCell(33, 'Teszt', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Teszt' }), marked('duedate', 'Holnap', 1500), marked('submissions', '20 / 22', 20), cell('Értékelés 5', { 'data-mdl-overview-item': 'actions', 'data-mdl-overview-value': 'Értékelés', 'data-mdl-overview-alertcount': '5' })],
  [linkCell(34, 'Új', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Új' }), marked('duedate', '-'), marked('submissions', '0 / 22', 0), marked('actions', 'Értékelés', 'Értékelés')]
), names, 'hu')), [['33', 20, 22, 5, `${url}33&action=grading`, 'unknown', ''], ['34', 0, 22, 0, `${url}34&action=grading`, 'unknown', '']]);

// 5.0 marks neither a state nor a number for whoever may only look.
assert.deepEqual(fromPage(course, page([linkCell(35, 'Nézni', { 'data-mdl-overview-item': 'name', 'data-mdl-overview-value': 'Nézni' }), marked('duedate', 'Holnap', 1500)]), names, 'hu'), []);

// Where months are only numbers, Moodle's own text is shown instead of a guess.
assert.deepEqual(['zh', 'ja'].map((l) => readDate('2027年3月5日 星期五 23:59', l)), [0, 0]);

// --- Days and time left, in the words of the Android app (Format.kt) ---
const today = at(2026, 11, 24, 12);
assert.deepEqual([at(2026, 11, 23, 23), at(2026, 11, 24, 23), at(2026, 11, 25, 1), at(2026, 11, 22), at(2025, 10, 3), at(2027, 0, 1)].map((t) => dayOf(t, today)),
  ['Tegnap', 'Ma', 'Holnap', 'Dec. 22.', '2025. nov. 3.', '2027. jan. 1.']);
assert.deepEqual([59, 3600, 5400, 86400, 86400 + 18 * 3600 + 60, 6 * 86400 + 3600, 8 * 86400 + 7200].map(timeLeft),
  ['Még 0 perc', 'Még 1 óra', 'Még 1 óra 30 perc', 'Még 1 nap', 'Még 1 nap 18 óra', 'Még 6 nap 1 óra', 'Még 8 nap']);

console.log('Assignment page: all checks passed');

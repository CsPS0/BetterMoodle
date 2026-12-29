// How the web app reads Moodle's answers and refusals, and what it keeps: node scripts/test-webapp.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.document = { documentElement: { lang: '', dataset: {}, style: { setProperty() {}, removeProperty() {} } }, querySelectorAll: () => [] };
const kept = new Map([['bm.lastSite', '"https://moodle.example"'], ['bm.style', JSON.stringify({ courseStyles: { 5: { name: 'Matek', art: 'matek' } }, names: { 'Teszt Tanárnő': 'Tanárnő' } })]]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) } });
for (const name of ['i18n', 'words', 'api', 'covers', 'cover-sets', 'themes', 'names', 'look']) runInThisContext(file(`webapp/js/${name}.js`));
const { createClient, createMemory, isOver, eventName, gradingOf, sectionsOf, isBlank, hasMore, answerOf, sameAnswer } = globalThis.BMApi;

// A small Moodle: what it answers to each question.
const refusal = (errorcode, message = '') => ({ exception: 'x', errorcode, message });
let answers = {};
let asked = [];
globalThis.fetch = async (url, { body }) => {
  const name = body.get('wsfunction');
  asked.push(name);
  return { ok: true, text: async () => JSON.stringify(answers[name] ?? refusal('accessexception')) };
};
const client = createClient('https://moodle.example', 'token');
const failure = (name) => client.call(name).then(() => assert.fail(`${name}: no error`), (err) => err);

const COURSES = 'core_enrol_get_users_courses';
const ASSIGNMENTS = 'mod_assign_get_assignments';
const CONTENTS = 'core_course_get_contents';
const CALENDAR = 'core_calendar_get_action_events_by_timesort';

// A user without courses, also where Moodle does not offer its calendar.
answers = { [COURSES]: [], [ASSIGNMENTS]: { courses: [], warnings: [] }, [CONTENTS]: refusal('errorcoursecontextnotvalid', 'Not in this course'), core_webservice_get_site_info: {} };
assert.deepEqual(await client.call(COURSES), []);
assert.deepEqual(await client.call(ASSIGNMENTS), { courses: [], warnings: [] });
assert.equal((await failure(CONTENTS)).message, 'Not in this course');

// The same answers while the user has something to do on the website first: now they are not believed.
for (const code of ['forcepasswordchangenotice', 'usernotfullysetup', 'sitepolicynotagreed']) {
  answers[CALENDAR] = refusal(code, `error/${code}`);
  for (const name of [COURSES, ASSIGNMENTS, CONTENTS, CALENDAR]) {
    const err = await failure(name);
    assert.ok(err.onSite && !err.auth && !err.message.includes(code), `${name}: ${err.message}`);
  }
}

// Who has courses is not asked again.
answers[COURSES] = [{ id: 1 }];
asked = [];
await client.call(COURSES);
assert.deepEqual(asked, [COURSES]);

// Only a refusal that also meets the question about the site is the end of the sign-in.
assert.ok(!(await failure('something')).auth);
delete answers.core_webservice_get_site_info;
assert.ok((await failure('something')).auth);

// Moodle's own "no" stands. Trouble on the way does not, and neither does a "not now" of Moodle.
answers.core_webservice_get_site_info = {};
answers.busy = refusal('sitemaintenance');
answers.broken = refusal('dmlreadexception');
answers.closed = refusal('nopermissions');
answers.first = refusal('sitepolicynotagreed');
assert.deepEqual(await Promise.all(['something', 'closed', 'busy', 'broken', 'first'].map(async (name) => (await failure(name)).refused)), [true, true, false, false, false]);
const works200 = globalThis.fetch;
const troubles = { network: async () => { throw new TypeError('offline'); }, http503: async () => ({ ok: false, status: 503 }), invalidresponse: async () => ({ ok: true, text: async () => '<html>' }) };
for (const [code, answer] of Object.entries(troubles)) {
  globalThis.fetch = answer;
  const err = await failure('something');
  assert.deepEqual([err.errorcode, err.refused, err.network], [code, false, code === 'network']);
}
globalThis.fetch = works200;

// What was asked is not asked again for a few minutes. Then it is, and the old answer only has to do while there is trouble: it says so.
const realNow = Date.now;
let clock = realNow();
Date.now = () => clock;
const olds = [];
const memory = createMemory((err) => olds.push(err.message));
let times = 0;
const ask = (answer, must) => memory.ask('courses', async () => { times++; if (answer instanceof Error) throw answer; return answer; }, must);
assert.deepEqual([await ask(1), await ask(2), times], [1, 1, 1]);
clock += 6 * 60000;
assert.deepEqual([await ask(3), times], [3, 2]);
clock += 6 * 60000;
const offline = Object.assign(new Error('no connection'), { network: true });
assert.deepEqual([await ask(offline), await ask(new Error('busy')), await ask(4), times], [3, 3, 4, 5]);
assert.deepEqual(olds.splice(0), ['no connection', 'busy']);
clock += 6 * 60000;
for (const kind of ['refused', 'auth', 'onSite']) await assert.rejects(ask(Object.assign(new Error(kind), { [kind]: true })), new RegExp(kind));
assert.deepEqual([await ask(5), olds.length], [5, 0]);
// Asking for everything again loses nothing without a connection.
memory.expire();
assert.deepEqual([await ask(offline), olds.splice(0).length, await ask(6), await ask(7)], [5, 1, 6, 6]);
memory.expire('people');
assert.equal(await ask(8), 6);
memory.expire('courses');
assert.equal(await ask(9), 9);
// Where only a fresh answer will do, an old one is no help, and it is not lost either.
await assert.rejects(ask(offline, true), /no connection/);
assert.deepEqual([await ask(10), await ask(11, true), olds.length], [9, 11, 0]);
await assert.rejects(createMemory().ask('courses', async () => { throw offline; }), /no connection/);
// What is not in an answer from memory can be new: it is asked again, once.
const look = (answer, wanted) => { times = 0; return memory.look('courses', async () => { times++; if (answer instanceof Error) throw answer; return answer; }, (known) => known === wanted && `found ${known}`); };
assert.deepEqual([await look(12, 11), times], ['found 11', 0]);
assert.deepEqual([await look(12, 12), times], ['found 12', 1]);
assert.deepEqual([await look(12, 13), times], [false, 1]);
await assert.rejects(look(offline, 13), /no connection/);
memory.expire();
assert.deepEqual([await look(offline, 12), olds.splice(0).length], ['found 12', 1]);
Date.now = realNow;

// What opens or begins is not late afterwards. "… is due" and half a sentence about a lesson are not names.
assert.deepEqual([['open', 100], ['openattempts', 100], ['meeting_start', 100], ['meeting_start', 300], ['due', 100], [undefined, 100]].map(([eventtype, timesort]) => isOver({ eventtype, timesort }, 200)), [true, true, true, false, false, false]);
const named = (eventtype) => eventName({ eventtype, activityname: 'Óra', name: 'Óra is scheduled for' });
assert.deepEqual(['due', 'close', 'meeting_start', '', undefined, 'gradingdue', 'open'].map(named), ['Óra', 'Óra', 'Óra', 'Óra', 'Óra', 'Óra is scheduled for', 'Óra is scheduled for']);

// A section inside a section comes at the end of the course and belongs to a row. Of a locked one Moodle sends only the description.
const row = (instance, uservisible = true) => ({ id: 10 + instance, modname: 'subsection', instance, uservisible });
const inner = (itemid) => ({ name: `inside ${itemid}`, component: 'mod_subsection', itemid, modules: [{ id: 90 + itemid, modname: 'page' }] });
const placed = sectionsOf([{ name: 'first', component: null, modules: [{ id: 1, modname: 'page', instance: 1 }, row(1), row(2, false)] }, { name: 'second', modules: [] }, inner(1), { ...inner(2), modules: [], uservisible: false, summary: 'Next week.' }, inner(3)]);
assert.deepEqual(placed.map((s) => s.name), ['first', 'second', 'inside 3']);
assert.deepEqual(placed[0].modules.map((m) => m.section?.name), [undefined, 'inside 1', 'inside 2']);

// Works to grade. The numbers of the course's overview win, and whoever may only look gets none.
const OVERVIEW = 'core_courseformat_get_overview_information';
const STATUS = 'mod_assign_get_submission_status';
const GROUPS = 'core_group_get_activity_allowed_groups';
const works = (cmid, content, alertcount) => ({ cmid, haserror: false, items: [{ key: 'submissions', contentjson: JSON.stringify(content) }, { key: 'actions', contentjson: '{}', alertcount }] });
const own = { gradingsummary: { participantcount: 9, submissionssubmittedcount: 3, submissionsneedgradingcount: 3 } };
const grade = (assignment, status, has = [OVERVIEW, GROUPS]) => { asked = []; return gradingOf(client, (name) => has.includes(name), 5, { id: 1, cmid: 76, grade: 100, ...assignment }, status); };
answers = {
  core_webservice_get_site_info: {},
  [OVERVIEW]: { activities: [works(76, { value: 2, content: '<strong>2</strong>, összesen 4' }, 2), works(79, { value: 0, content: '0 of 4' }, 0), works(80, { value: 3, content: 'három' }, 1), { cmid: 77, items: [{ key: 'name', contentjson: '{}' }] }, { ...works(78, { value: 1, content: '1 of 2' }, 1), haserror: true }] },
  [GROUPS]: { groups: [{ id: 1 }, { id: 2 }] }, [STATUS]: own
};
assert.deepEqual(await grade({}, own), { submitted: 2, total: 4, waiting: 2 });
assert.deepEqual(await grade({ cmid: 79 }, {}), { submitted: 0, total: 4, waiting: 0 });
assert.deepEqual(await grade({ cmid: 80 }, own), { submitted: 3, total: 9, waiting: 1 }); // a sentence without numbers
assert.deepEqual([await grade({ cmid: 77 }, own), await grade({ cmid: 78 }, own)], [null, null]);
assert.equal(await grade({}, { lastattempt: {} }), null);
assert.deepEqual(asked, []); // whoever hands it in is not asked about grading
// One that is not in the overview yet, and an older Moodle, which has none.
assert.deepEqual(await grade({ cmid: 90 }, own), { submitted: 3, total: 9, waiting: 3 });
assert.deepEqual(await grade({ grade: 0 }, own, []), { submitted: 3, total: 9, waiting: 0 });
assert.deepEqual(await grade({ grade: -2 }, {}, [GROUPS]), { submitted: 6, total: 18, waiting: 6 }); // two groups, and a scale
assert.equal(await grade({}, {}, []), null);
answers[GROUPS] = refusal('nopermissions');
assert.equal(await grade({}, {}, [GROUPS]), null);
// After trouble nothing is known, and that must not look like nothing to do.
for (const [code, answer] of Object.entries(troubles)) {
  globalThis.fetch = answer;
  await assert.rejects(grade({}, own), (err) => err.errorcode === code);
}
globalThis.fetch = works200;

// Another Moodle has other courses under the same numbers. The first one's names and covers come back with it.
const { courseName, useSite, renameCourse } = globalThis.BMLook;
useSite('https://moodle.example');
assert.equal(courseName(5, 'Matematika'), 'Matek');
useSite('https://other.example');
assert.equal(courseName(5, 'Angol'), 'Angol');
globalThis.BetterMoodleThemes.reveal = (draw) => draw();
globalThis.matchMedia = () => ({ matches: true });
renameCourse(5, 'Angol', 'Aliz', () => {});
useSite('https://moodle.example');
assert.equal(courseName(5, 'Matematika'), 'Matek');
assert.deepEqual(JSON.parse(kept.get('bm.style')).elsewhere, { 'https://other.example': { 5: { name: 'Aliz' } } });
assert.deepEqual(JSON.parse(kept.get('bm.style')).names, { 'Teszt Tanárnő': 'Tanárnő' });

// Saving replaces the whole answer, so what this app cannot show or send must not count as nothing.
for (const nothing of ['', null, undefined, '<p></p>', '<p>&nbsp;</p>\n<div><br /></div>', '<p dir="ltr"><span> </span></p>']) assert.ok(isBlank(nothing), JSON.stringify(nothing));
for (const something of ['<p>Kész</p>', 'x', '<p><img src="photo.jpg" alt=""></p>', '<table><tr><td></td></tr></table>', '<hr>', '<p><a href="https://example.org"></a></p>']) assert.ok(!isBlank(something), something);
assert.deepEqual(['<p>Kész</p>', '<p>Kész <IMG src="a.png"></p>', '<iframe src="x"></iframe>', null].map(hasMore), [false, true, true, false]);
const file1 = { filename: 'a.txt', filepath: '/', filesize: 4, timemodified: 10 };
const answer = (text, files) => ({ plugins: [{ type: 'comments' }, { type: 'onlinetext', editorfields: [{ text }] }, { type: 'file', fileareas: [{ area: 'other' }, { area: 'submission_files', files }] }] });
const seen = answerOf({}, { lastattempt: { submission: answer('<p>a</p>', [file1]) } });
assert.deepEqual([seen.text, seen.files], ['<p>a</p>', [file1]]);
assert.ok(sameAnswer(seen, answerOf({}, { lastattempt: { submission: answer('<p>a</p>', [{ ...file1 }]) } })));
assert.ok(!sameAnswer(seen, answerOf({}, { lastattempt: { submission: answer('<p>b</p>', [file1]) } })), 'another text');
assert.ok(!sameAnswer(seen, answerOf({}, { lastattempt: { submission: answer('<p>a</p>', [{ ...file1, timemodified: 11 }]) } })), 'the same name, another file');
assert.ok(!sameAnswer(seen, answerOf({}, {})), 'taken back');
assert.ok(sameAnswer(answerOf({}, {}), answerOf({}, { lastattempt: {} })), 'still nothing');
const both = { lastattempt: { submission: answer('own', []), teamsubmission: answer('group', []) } };
assert.deepEqual([answerOf({ teamsubmission: 1 }, both).text, answerOf({ teamsubmission: 0 }, both).text], ['group', 'own']);

console.log('Web app: all checks passed');

// How the web app reads Moodle's answers and refusals, and what it keeps: node scripts/test-webapp.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInNewContext, runInThisContext } from 'node:vm';

process.env.TZ = 'Europe/Budapest'; // for the days on which the clocks change
const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.document = { documentElement: { lang: '', dataset: {}, style: { setProperty() {}, removeProperty() {} } }, querySelectorAll: () => [] };
const kept = new Map([['bm.lastSite', '"https://moodle.example"'], ['bm.style', JSON.stringify({ courseStyles: { 5: { name: 'Matek', art: 'matek' } }, names: { 'Teszt Tanárnő': 'Tanárnő' } })]]);
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (key) => kept.get(key) ?? null, setItem: (key, value) => kept.set(key, String(value)), removeItem: (key) => kept.delete(key) } });
for (const name of ['i18n', 'words', 'dates', 'api', 'keep', 'tasks', 'rich', 'ui', 'edit', 'covers', 'cover-sets', 'themes', 'names', 'look']) runInThisContext(file(`webapp/js/${name}.js`));
BetterMoodleI18n.use('hu');
const { createClient, createMemory, deadlinesOf, eventName, sectionsOf, isBlank, hasMore, answerOf, sameAnswer } = globalThis.BMApi;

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
answers = { [COURSES]: [], [ASSIGNMENTS]: { courses: [], warnings: [] }, [CONTENTS]: refusal('errorcoursecontextnotvalid', 'You cannot execute functions in the course context (course id:4).'), core_webservice_get_site_info: {} };
assert.deepEqual(await client.call(COURSES), []);
assert.deepEqual(await client.call(ASSIGNMENTS), { courses: [], warnings: [] });
assert.equal((await failure(CONTENTS)).message, 'Ehhez a kurzushoz nincs hozzáférésed.'); // Moodle's own words for it help nobody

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
const onOld = (err) => olds.push(err.message);
const memory = createMemory();
let times = 0;
const ask = (answer, must) => memory.ask('courses', async () => { times++; if (answer instanceof Error) throw answer; return answer; }, { must, onOld });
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
// Unless one says how old it may be. Then an older one is no help either.
const within = (answer, age) => memory.ask('courses', async () => { if (answer instanceof Error) throw answer; return answer; }, { must: true, age, onOld });
clock += 1000;
assert.deepEqual([await within(12, 2000), await within(12, 1000), await ask(12, true)], [11, 12, 12]);
clock += 1000;
await assert.rejects(within(offline, 1000), /no connection/);
assert.deepEqual([await ask(11, true), olds.length], [11, 0]);
await assert.rejects(createMemory().ask('courses', async () => { throw offline; }), /no connection/);
// What is not in an answer from memory can be new: it is asked again, once.
const look = (answer, wanted) => { times = 0; return memory.look('courses', async () => { times++; if (answer instanceof Error) throw answer; return answer; }, (known) => known === wanted && `found ${known}`, { onOld }); };
assert.deepEqual([await look(12, 11), times], ['found 11', 0]);
assert.deepEqual([await look(12, 12), times], ['found 12', 1]);
assert.deepEqual([await look(12, 13), times], [false, 1]);
await assert.rejects(look(offline, 13), /no connection/);
memory.expire();
assert.deepEqual([await look(offline, 12), olds.splice(0).length], ['found 12', 1]);
Date.now = realNow;

// What opens or begins is not late afterwards. "… is due" and half a sentence about a lesson are not names.
{
  const entries = (list) => list.map(([eventtype, timesort, more], i) => ({ id: i + 1, eventtype, timesort, url: `https://moodle.example/mod/assign/view.php?id=${i + 1}`, ...more }));
  const left = (...list) => deadlinesOf({ events: entries(list) }, 200).map(({ id, time }) => [id, time]);
  assert.deepEqual(left(['open', 100], ['openattempts', 100], ['meeting_start', 100], ['meeting_start', 300], ['due', 100], [undefined, 90]), [[6, 90], [5, 100], [4, 300]]);
  // What is over stays only while something can be done about it: not for work on paper, and not after the last day for handing in. Before that day it is a date like others.
  const [can, cannot] = [true, false].map((actionable) => ({ action: { name: 'Add submission', actionable } }));
  assert.deepEqual(left(['due', 100, cannot], ['due', 110, can], ['due', 300, cannot]), [[2, 110], [3, 300]]);
  // Who got more time has only the old day in this list. The new one is an entry of its own (Moodle 4.5 or newer), and the later of the two counts.
  const longer = (time, more = can, ...list) => deadlinesOf({ events: entries(list) }, 200, String, [{ id: 9, name: 'Esszé esedékes (hosszabbítás)', activityname: 'Esszé', modulename: 'assign', eventtype: 'extension', timestart: time, url: 'https://moodle.example/mod/assign/view.php?id=1', ...more }]);
  const both = (...args) => longer(...args).map(({ id, time }) => [id, time]);
  assert.deepEqual(both(400, can, ['due', 100, can], ['due', 300, can]), [[2, 300], [9, 400]], 'the old day is over');
  assert.deepEqual(both(400, can, ['due', 250, can], ['due', 300, can]), [[2, 300], [9, 400]], 'it is still to come');
  assert.deepEqual(both(400), [[9, 400]], 'it was weeks ago, so Moodle does not list it any more');
  assert.deepEqual([both(150, can, ['due', 100, can]), both(150, cannot, ['due', 100, cannot])], [[[9, 150]], []], 'the new one is over as well');
  assert.deepEqual(both(400, can, ['due', 500, can]), [[1, 500]], 'the teacher has put it off for everybody since then');
  assert.equal(both(400, can, ['due', 400, can]).length, 1, 'to the same day');
  assert.deepEqual(both(400, cannot), [[9, 400]], 'nothing can be handed in yet, or at all');
  assert.deepEqual(both(400, can, ['gradingdue', 300, can], ['due', 100, { ...can, url: 'https://moodle.example/mod/assign/view.php?id=1' }]), [[1, 300], [9, 400]], 'only the day for handing in is another one');
  // What was handed in leaves the list. The other entry stays, but Moodle has nothing to do for it.
  assert.deepEqual(both(400, {}, ['due', 300, { ...can, url: 'https://moodle.example/mod/assign/view.php?id=2' }]), [[1, 300]]);
  assert.deepEqual(both(400, {}, ['due', 100, can], ['due', 300, can]), [[2, 300]], 'handed in since the list was told');
  assert.deepEqual(longer(400).map(({ name, own, cmid }) => [name, own, cmid]), [['Esszé', true, 1]], 'among the deadlines it is one like the others');
  assert.deepEqual(both(400, can, ['due', 100, can], ['extension', 400, { ...can, id: 9, url: 'https://moodle.example/mod/assign/view.php?id=1' }]), [[9, 400]], 'should a Moodle have it in the list too');
  // A day for grading is over for whoever has graded all of it.
  const works = (itemcount) => ({ action: { name: 'Grade', actionable: true, itemcount } });
  assert.deepEqual(left(['gradingdue', 100, works(0)], ['gradingdue', 110, works(3)], ['gradingdue', 300, works(0)]), [[2, 110], [3, 300]]);
  assert.deepEqual([deadlinesOf(null, 200), deadlinesOf({ events: [] }, 200)], [[], []]);
}
// The calendar has both days of whoever got more time, so the new one keeps what Moodle calls it.
const named = (eventtype) => eventName({ eventtype, activityname: 'Óra', name: 'Óra is scheduled for' });
assert.deepEqual(['due', 'close', 'meeting_start', '', undefined, 'extension', 'gradingdue', 'open'].map(named), ['Óra', 'Óra', 'Óra', 'Óra', 'Óra', 'Óra is scheduled for', 'Óra is scheduled for', 'Óra is scheduled for']);

// A section inside a section comes at the end of the course and belongs to a row. Of a locked one Moodle sends only the description.
const row = (instance, uservisible = true) => ({ id: 10 + instance, modname: 'subsection', instance, uservisible });
const inner = (itemid) => ({ name: `inside ${itemid}`, component: 'mod_subsection', itemid, modules: [{ id: 90 + itemid, modname: 'page' }] });
const placed = sectionsOf([{ name: 'first', component: null, modules: [{ id: 1, modname: 'page', instance: 1 }, row(1), row(2, false)] }, { name: 'second', modules: [] }, inner(1), { ...inner(2), modules: [], uservisible: false, summary: 'Next week.' }, inner(3)]);
assert.deepEqual(placed.map((s) => s.name), ['first', 'second', 'inside 3']);
assert.deepEqual(placed[0].modules.map((m) => m.section?.name), [undefined, 'inside 1', 'inside 2']);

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

// ---- What an answer kept in memory is good for ------------------------------------------------------
{
  let clock = realNow();
  Date.now = () => clock;
  const olds = [];
  const memory = createMemory();
  let times = 0;
  const ask = (key, answer, age) => memory.ask(key, async () => { times++; if (answer instanceof Error) throw answer; return answer; }, { age, onOld: (err, at) => olds.push([err.message, at]) });
  const began = clock;
  assert.equal(memory.peek('state {"id":1}'), null);
  assert.equal(await ask('state {"id":1}', 'new'), 'new');
  assert.deepEqual(memory.peek('state {"id":1}'), { at: began, answer: 'new' });
  // Each question can be kept for another time: finished work for hours, open work for a minute.
  clock += 60 * 60000;
  assert.deepEqual([await ask('state {"id":1}', 'later', 6 * 3600000), times], ['new', 1]);
  assert.deepEqual([await ask('state {"id":1}', 'later', 60000), times], ['later', 2]);
  // After trouble the older answer comes with its time, also one that was to be asked again.
  const answered = clock;
  clock += 10 * 60000;
  memory.expire('state');
  assert.equal(await ask('state {"id":1}', new Error('busy')), 'later');
  assert.deepEqual([olds.splice(0), memory.peek('state {"id":1}')], [[['busy', answered]], { at: answered, answer: 'later' }]);
  // All questions with one function: "state" is not "statement".
  await Promise.all([ask('state {"id":2}', 1), ask('statement', 1), ask('state', 1)]);
  memory.expire('state');
  times = 0;
  await Promise.all([ask('state {"id":2}', 2), ask('statement', 2), ask('state', 2)]);
  assert.deepEqual([times, ...['state {"id":2}', 'statement', 'state'].map((key) => memory.peek(key).answer)], [2, 2, 1, 2]);
  // What Moodle refuses is remembered for some hours, and forgotten when it answers.
  assert.equal(memory.refusedLately('groups'), false);
  await assert.rejects(ask('groups', Object.assign(new Error('no'), { refused: true })));
  await assert.rejects(ask('courses', new Error('busy')));
  assert.deepEqual([memory.refusedLately('groups'), memory.refusedLately('courses')], [true, false]);
  clock += 7 * 3600000;
  assert.equal(memory.refusedLately('groups'), false);
  await assert.rejects(ask('groups', Object.assign(new Error('no'), { refused: true })));
  await ask('groups', 'yes');
  assert.equal(memory.refusedLately('groups'), false);
  memory.forget('groups');
  assert.equal(memory.peek('groups'), null);
  // An answer that does without asking again: a few minutes old, not one that is to be asked again, and none while a new one is on its way.
  assert.equal(memory.fresh('list'), null);
  await ask('list', 'a');
  assert.equal(memory.fresh('list').answer, 'a');
  clock += 4 * 60000;
  assert.equal(memory.fresh('list').answer, 'a');
  memory.expire();
  assert.deepEqual([memory.fresh('list'), memory.peek('list').answer], [null, 'a']);
  const coming = ask('list', 'b');
  assert.equal(memory.fresh('list'), null);
  await coming;
  assert.equal(memory.fresh('list').answer, 'b');
  for (const change of [6 * 60000, -30 * 86400000]) { // later, and with a clock that was put back
    await ask('list', 'c', 0);
    clock += change;
    assert.equal(memory.fresh('list'), null, String(change));
  }
  Date.now = realNow;
}
// An error that Moodle has no name for is something that broke on the way: a full disk, a file that it could not write.
answers = { core_webservice_get_site_info: {}, broken: { exception: 'Exception', message: 'Failed to write cache file' } };
assert.deepEqual([(await failure('broken')).refused, (await failure('broken')).message], [false, 'Failed to write cache file']);
// The connection breaks in the middle of an answer.
globalThis.fetch = async () => ({ ok: true, text: async () => { throw new TypeError('network error'); } });
assert.deepEqual([(await failure('broken')).network, (await failure('broken')).refused], [true, false]);
// Reading has a time limit, so that a server that never answers gives way to the kept answer. Writing has none.
const limits = [];
globalThis.fetch = async (url, { signal }) => { limits.push(Boolean(signal)); return { ok: true, text: async () => '{}' }; };
await client.call('read', {}, { limit: 30000 });
await client.call('write');
assert.deepEqual(limits, [true, false]);
globalThis.fetch = works200;
// A file that is JSON itself is no refusal, whatever is in it. What Moodle says instead of a file is one, also with the status of a good answer.
{
  const json = (data, status = 200) => { globalThis.fetch = async () => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8' } }); };
  const bring = () => client.fetchFile('https://moodle.example/webservice/pluginfile.php/1/adat.json');
  for (const data of [{ a: 1 }, [1, 2], { error: 'part of the task' }, 'text', null]) {
    json(data);
    assert.equal(await (await bring()).text(), JSON.stringify(data));
  }
  for (const status of [200, 404]) {
    json({ error: 'File not found', errorcode: 'filenotfound', stacktrace: null }, status);
    await assert.rejects(bring(), { errorcode: 'filenotfound', message: 'File not found' });
  }
  json({ a: 1 }, 500);
  await assert.rejects(bring(), { errorcode: 'http500' });
  globalThis.fetch = works200;
}
// The token gets into the address of a file in the user's own Moodle, and into no other. js/rich.js looks at addresses before; this is the last look.
{
  const mine = createClient('https://suli.example/moodle', 'titok');
  const signed = 'https://suli.example/moodle/webservice/pluginfile.php/5/a.png?token=titok';
  for (const url of [
    'pluginfile.php/5/a.png',
    'https://suli.example/moodle/pluginfile.php/5/a.png',
    'https://suli.example/moodle/webservice/pluginfile.php/5/a.png',
  ]) assert.equal(mine.fileUrl(url), signed, url);
  for (const url of [
    'https://rossz.example/moodle/pluginfile.php/5/a.png',
    '//rossz.example/moodle/pluginfile.php/5/a.png',
    'https://suli.example@rossz.example/moodle/pluginfile.php/5/a.png',
    'https://suli.example.rossz.example/moodle/pluginfile.php/5/a.png',
    'https://suli.example:8443/moodle/pluginfile.php/5/a.png',
    'http://suli.example/moodle/pluginfile.php/5/a.png',
    'https://suli.example/moodle2/pluginfile.php/5/a.png',
    'https://suli.example/moodle/pluginfile.php/../../x/a.png',
    'https://suli.example/moodle/mod/page/view.php?id=2',
  ]) assert.equal(mine.fileUrl(url), null, url);
  globalThis.fetch = async (url) => assert.fail(`asked for ${url}`);
  await assert.rejects(mine.fetchFile('https://rossz.example/moodle/pluginfile.php/5/a.png'), { errorcode: 'badfileurl' });
  globalThis.fetch = works200;
}
// A file has been uploaded when Moodle says where it is, and only then. Its refusals come with the status of a good answer.
{
  const send = (answer) => {
    globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify(answer) });
    return client.upload([{ name: 'a?.txt', blob: new Blob(['a']) }]);
  };
  assert.deepEqual(await send([{ itemid: '7', filename: 'a.txt' }]), { itemid: 7, names: ['a.txt'] });
  assert.deepEqual(await send([{ itemid: 7 }]), { itemid: 7, names: ['a?.txt'] });
  await assert.rejects(send({ error: 'Quota', errorcode: 'userquotalimit' }), { errorcode: 'userquotalimit', message: 'Elfogyott a tárhelyed a Moodle-oldalon.' });
  await assert.rejects(send({ error: 'Vírus!', errorcode: 'virus' }), { errorcode: 'virus', message: 'Vírus!' }); // what is not known here is told in Moodle's words
  await assert.rejects(send([{ filename: 'a.txt', errortype: 'fileoversized', error: 'Too big' }]), { errorcode: 'fileoversized', message: 'a.txt: A fájl nagyobb a megengedettnél.' });
  for (const nothing of [[], {}, null, 'ok']) await assert.rejects(send(nothing), { errorcode: 'uploadfailed' });
  // The same goes for signing in.
  const enter = (answer) => {
    globalThis.fetch = async () => ({ ok: true, text: async () => JSON.stringify(answer) });
    return globalThis.BMApi.login('https://moodle.example', 'anna', 'x');
  };
  assert.equal(await enter({ token: 'abc', privatetoken: null }), 'abc');
  await assert.rejects(enter({ error: 'Invalid login', errorcode: 'invalidlogin' }), { errorcode: 'invalidlogin', message: 'Hibás felhasználónév vagy jelszó.' });
  for (const nothing of [{}, null, { token: '' }]) await assert.rejects(enter(nothing), { errorcode: 'notoken' });
  globalThis.fetch = works200;
}
// The clock of the device can be put back. An answer from the future is not a new one: before saving, Moodle is asked all the same.
{
  let clock = realNow();
  Date.now = () => clock;
  const memory = createMemory();
  const ask = (answer, options) => memory.ask('state', async () => answer, options);
  await ask('then');
  clock -= 2 * 60000;
  assert.deepEqual([await ask('now', { must: true, age: 0 }), await ask('later')], ['now', 'now']);
  clock -= 86400000;
  assert.equal(await ask('today'), 'today');
  Date.now = realNow;
}
// Somebody signs out while the app waits for something. Nothing of it gets to whoever comes next, and nothing more is asked with that sign-in.
{
  const one = createClient('https://moodle.example', 'token');
  let answerNow = null;
  let times = 0;
  globalThis.fetch = () => { times++; return new Promise((resolve) => { answerNow = () => resolve({ ok: true, headers: new Headers(), text: async () => '{}', blob: async () => new Blob(['x']) }); }); };
  const heard = [];
  const listen = (promise) => promise.then(() => heard.push('answer'), () => heard.push('trouble'));
  const memory = createMemory();
  for (const start of [() => one.call('read'), () => one.fetchFile('https://moodle.example/pluginfile.php/1/a.pdf'), () => one.upload([{ name: 'a', blob: new Blob(['x']) }])]) {
    listen(start());
    await new Promise((done) => setTimeout(done, 5));
    const last = answerNow;
    one.leave();
    last();
    listen(start());
    await new Promise((done) => setTimeout(done, 5));
    assert.deepEqual([heard, times], [[], 1]);
    [times, answerNow] = [0, null];
    Object.assign(one, createClient('https://moodle.example', 'token'));
  }
  // An older answer that would have to do after four seconds does not come either.
  await memory.ask('courses', async () => ['mine']);
  memory.expire();
  const { setTimeout: later } = globalThis;
  globalThis.setTimeout = (act, time, ...more) => later(act, 5, ...more); // the four seconds are over at once
  listen(memory.ask('courses', () => new Promise(() => {}), { onOld: () => heard.push('older') }));
  globalThis.setTimeout = later;
  memory.leave();
  await new Promise((done) => setTimeout(done, 30));
  assert.deepEqual(heard, []);
  globalThis.fetch = works200;
}
// The same question is always the same key.
const { questions, keyOf } = globalThis.BMApi;
const q = questions({ userid: 5, version: '2025041400' });
assert.deepEqual(q.courses(), ['core_enrol_get_users_courses', { userid: 5, returnusercount: false }]);
assert.deepEqual(questions({ userid: 5, version: '2020110900' }).courses(), ['core_enrol_get_users_courses', { userid: 5 }]);
assert.equal(keyOf(q.contents(3)), 'core_course_get_contents {"courseid":3}');
// More time has an entry in the calendar since Moodle 4.5. Where the version is not known, asking does no harm.
assert.deepEqual(['2024042200', '2024100700', '', undefined].map((version) => questions({ userid: 5, version }).ownEvents()?.[0]), [undefined, 'core_calendar_get_calendar_events', 'core_calendar_get_calendar_events', 'core_calendar_get_calendar_events']);
assert.deepEqual(Object.keys(q.ownEvents()[1].options), ['userevents', 'siteevents', 'timestart'], 'an end would hide the days after it');
assert.equal(keyOf(q.assignments()), 'mod_assign_get_assignments {}');

// ---- Assignments: where the user stands with each of them --------------------------------------------
// The same rules as in the Android app (CoreTest.kt and TaskLoaderTest.kt there).
const LISTS = 'mod_assign_get_assignments';
const STATUS = 'mod_assign_get_submission_status';
const OVERVIEW = 'core_courseformat_get_overview_information';
const GROUPS = 'core_group_get_activity_allowed_groups';
const [DAYS, OWN, ENTRY] = [CALENDAR, 'core_calendar_get_calendar_events', 'core_calendar_get_calendar_event_by_id'];
const T = globalThis.BMTasks;
const homework = (duedate, more) => ({ id: 1, cmid: 101, name: 'Dolgozat', duedate, allowsubmissionsfromdate: 0, cutoffdate: 0, nosubmissions: 0, grade: 100, course: 3, coursename: 'Matek', ...more });
const mine = (status, gradingstatus = 'notgraded', extensionduedate = 0, more = {}) => ({ lastattempt: { submission: { status }, gradingstatus, extensionduedate }, ...more });
const summary = (participantcount, submissionssubmittedcount, submissionsneedgradingcount, more = {}) => ({ gradingsummary: { participantcount, submissionssubmittedcount, submissionsneedgradingcount }, ...more });
const taskOf = (a, answer) => T.taskOf(a, answer && T.readOf(a, answer));
{
  const now = 1000;
  const part = (a, answer) => T.partOf(taskOf(a, answer), now);
  assert.equal(part(homework(900), mine('new')), 'late');
  assert.equal(part(homework(900), mine('draft')), 'late');
  assert.equal(part(homework(900), mine('submitted')), 'past');
  assert.equal(part(homework(2000), mine('submitted')), 'past');
  assert.equal(part(homework(900), mine('new', 'graded')), 'past');
  assert.equal(part(homework(900), mine('new', 'notgraded', 1500)), 'coming');
  assert.equal(part(homework(1500), mine('new', 'notgraded', 900)), 'coming', 'put off for everybody since then');
  assert.equal(part(homework(800, { cutoffdate: 900 }), mine('new')), 'past', 'closed for good');
  assert.equal(part(homework(800, { cutoffdate: 900 }), mine('new', 'notgraded', 1500)), 'coming', 'closed, but extended');
  assert.equal(part(homework(0), mine('new')), 'undated');
  assert.equal(part(homework(3000, { allowsubmissionsfromdate: 2000 }), mine('new')), 'later');
  assert.equal(part(homework(2000, { nosubmissions: 1 }), mine('new')), 'coming', 'a test on paper');
  assert.equal(part(homework(900, { nosubmissions: 1 }), mine('new')), 'past', 'a test on paper, written');
  assert.equal(part(homework(900), null), 'past', 'not known is not late');

  const check = (why, where, open, a, answer) => assert.deepEqual([part(a, answer), T.isOpen(taskOf(a, answer), now)], [where, open], why);
  check('works wait', 'grading', true, homework(900), summary(22, 20, 5));
  check('works wait before the deadline', 'grading', true, homework(2000), summary(22, 3, 1));
  check('works wait after it was closed', 'grading', true, homework(800, { cutoffdate: 900 }), summary(22, 20, 5));
  check('all graded', 'past', false, homework(900), summary(22, 20, 0));
  check('the class still has time', 'coming', false, homework(2000), summary(22, 3, 0));
  check('no deadline', 'undated', false, homework(0), summary(22, 3, 0));
  check('not open yet', 'later', false, homework(3000, { allowsubmissionsfromdate: 2000 }), summary(22, 0, 0));
  check('to hand in', 'late', true, homework(900), mine('new'));
  // Somebody can grade and learn in the same course. The numbers win.
  check('both', 'grading', true, homework(900), { ...summary(22, 20, 5), ...mine('submitted') });
  // Moodle answered, and there is nothing: whoever only looks at a course, or grades but is in none of its separate groups.
  check('neither', 'coming', false, homework(2000), {});
  check('neither, and over', 'past', false, homework(900), {});
  check('no answer', 'coming', true, homework(2000), null); // it may well be the user's own
  assert.deepEqual([summary(1, 1, 0), {}, null].map((answer) => taskOf(homework(900), answer).work), ['grading', 'none', 'unknown']);

  assert.deepEqual([[900, 22], [900, 0]].map(([due, total]) => T.handedIn(homework(due), { total, submitted: 20, waiting: 5 })), ['20 / 22 beadva', '20 beadva']);
  assert.equal(T.handedIn(homework(900, { nosubmissions: 1 }), { total: 22, submitted: 0, waiting: 0 }), 'Nem itt kell beadni', 'an oral exam');

  // What is over: the newest first. What waits: the oldest first, and what has no deadline last. Without a deadline: by course and name.
  const order = (tasks) => T.parts(tasks, now).map(({ key, tasks: some }) => [key, some.map(({ a }) => a.id)]);
  assert.deepEqual(order([
    taskOf(homework(0, { id: 1 }), summary(22, 20, 5)), taskOf(homework(900, { id: 2 }), summary(22, 20, 5)), taskOf(homework(800, { id: 3 }), summary(22, 20, 5)),
    taskOf(homework(700, { id: 4 }), mine('submitted')), taskOf(homework(800, { id: 5 }), mine('submitted')), taskOf(homework(0, { id: 6, allowsubmissionsfromdate: 750 }), mine('submitted')),
    taskOf(homework(2000, { id: 7 }), mine('new')), taskOf(homework(1500, { id: 8 }), mine('new')), taskOf(homework(900, { id: 9 }), mine('draft')),
    taskOf(homework(0, { id: 10, coursename: 'Zene' }), mine('new')), taskOf(homework(0, { id: 11, name: 'Ábra' }), mine('new')), taskOf(homework(0, { id: 12, name: 'Bábu' }), mine('new')),
    taskOf(homework(5000, { id: 13, allowsubmissionsfromdate: 4000 }), mine('new')), taskOf(homework(9000, { id: 14, allowsubmissionsfromdate: 3000 }), mine('new'))
  ]), [['grading', [3, 2, 1]], ['late', [9]], ['coming', [8, 7]], ['undated', [11, 12, 10]], ['later', [14, 13]], ['past', [5, 6, 4]]]);

  // With a scale, with points, without a grade, and from a Moodle that does not say it.
  assert.deepEqual([-2, 100, 0, undefined].map((grade) => T.givesGrade({ grade })), [true, true, false, true]);
  const text = (html) => html.replaceAll('&amp;', '&').replace(/<[^>]*>/g, '');
  const list = T.listOf({ courses: [{ id: 7, fullname: 'Fizika &amp; kémia', assignments: [{ id: 1, cmid: 2, name: 'Mérés &amp; jegyzőkönyv', course: 7 }] }, { id: 8, fullname: 'Üres' }] }, text);
  assert.deepEqual(list, [{ id: 1, cmid: 2, name: 'Mérés & jegyzőkönyv', course: 7, coursename: 'Fizika & kémia' }]);
  // What a teacher wrote about a work, in a comment and in a file of its own.
  const graded = T.readOf(homework(900), mine('submitted', 'graded', 0, { feedback: { gradefordisplay: '<b>5,00</b>', plugins: [{ type: 'comments', editorfields: [{ text: '<p>Szép!</p>' }], fileareas: [] }, { type: 'file', fileareas: [{ files: [{ filename: 'javitas.pdf' }] }] }] } }), text);
  assert.deepEqual([graded.grade, graded.feedback, graded.feedbackFiles.map((one) => one.filename), graded.graded, graded.own], ['5,00', ['<p>Szép!</p>'], ['javitas.pdf'], true, true]);
  // Up to Moodle 3.11 the whole table of a rubric or a marking guide stands before the grade.
  const rubric = '<div class="advancedgrade"><div class="gradingform_rubric"><table><tr><td>Tartalom</td><td><div class="definition">Hiányos</div>0 pont</td></tr></table></div></div>';
  const gradeOf = (gradefordisplay) => T.readOf(homework(900), mine('submitted', 'graded', 0, { feedback: { gradefordisplay } }), text).grade;
  assert.deepEqual([rubric + '4,00&nbsp;/&nbsp;5,00', rubric + '', '<div>4,00</div>', '-'].map(gradeOf), ['4,00&nbsp;/&nbsp;5,00', '', '4,00', '-']);
}

// The words at the end of a row: what counts most, and what goes with it.
{
  const at = (days, h = 12, min = 0) => Math.floor(new Date(2026, 11, 10 + days, h, min) / 1000);
  const now = at(0, 10);
  const side = (a, answer) => { const task = taskOf(a, answer); const { main, small, tone } = T.sideOf(task, T.partOf(task, now), now); return [main, small.join(' | '), tone]; };
  const day = (t) => globalThis.BMDates.listDay(t, now).toLowerCase();
  assert.deepEqual(side(homework(at(-2)), mine('new')), ['2 napja lejárt', day(at(-2)), 'late']);
  assert.deepEqual(side(homework(at(1, 20)), mine('new')), ['Holnap', '20:00', '']);
  assert.deepEqual(side(homework(at(0, 20)), mine('new')), ['Ma', '20:00', 'soon']);
  assert.deepEqual(side(homework(at(0, 20)), mine('draft')), ['Ma', '20:00, piszkozat', 'soon']);
  assert.deepEqual(side(homework(at(-2)), mine('reopened')), ['2 napja lejárt', `${day(at(-2))}, újranyitva`, 'late']);
  assert.deepEqual(side(homework(0), mine('new')), ['Még nincs beadva', '', '']);
  assert.deepEqual(side(homework(0), mine('draft')), ['Piszkozat', '', '']);
  assert.deepEqual(side(homework(at(9), { allowsubmissionsfromdate: at(1, 8) }), mine('new')), ['Holnap', globalThis.BMDates.time(at(1, 8)), '']);
  assert.deepEqual(side(homework(at(-6)), mine('submitted')), ['Beadva', day(at(-6)), '']);
  assert.deepEqual(side(homework(at(-1), { cutoffdate: at(-1) }), mine('new')), ['Nem adtad be', 'tegnap', 'late']);
  assert.deepEqual(side(homework(at(-6), { nosubmissions: 1 }), mine('new')), ['Nem itt kell beadni', day(at(-6)), '']);
  assert.deepEqual(side(homework(at(-6)), null), ['', day(at(-6)), '']);
  assert.deepEqual(side(homework(at(-6)), {}), ['', day(at(-6)), '']);
  // The hurry is the students'. Whoever grades sees how many are in.
  assert.deepEqual(side(homework(at(0, 20)), summary(22, 3, 0)), ['Ma', '20:00 | 3 / 22 beadva', '']);
  assert.deepEqual(side(homework(at(-6)), summary(22, 20, 5)), ['5 javításra vár', `20 / 22 beadva | ${day(at(-6))}`, 'soon']);
  assert.deepEqual(side(homework(at(-6)), summary(22, 20, 0)), ['20 / 22 beadva', day(at(-6)), '']);
  // A grade, where there is room for it with its word. A long one would leave no room for the name.
  const graded = (gradefordisplay) => { const task = taskOf(homework(at(-8)), mine('submitted', 'graded', 0, { feedback: { gradefordisplay } })); const { main, tight } = T.sideOf(task, 'past', now); return [main, tight]; };
  assert.deepEqual(graded('5,00 / 5,00'), ['Értékelve: 5,00 / 5,00', '5,00 / 5,00']);
  assert.deepEqual([graded('Kiválóan megfelelt'), graded('')], [['Értékelve', undefined], ['Értékelve', undefined]]);

  // The original look has the day over the state.
  const before = (a, answer) => { const task = taskOf(a, answer); const { when, state, tone } = T.stateSide(task, T.partOf(task, now), now); return [when, state.join(' | '), tone]; };
  const Day = (t) => globalThis.BMDates.listDay(t, now);
  assert.deepEqual(before(homework(at(-2)), mine('new')), [Day(at(-2)), 'Nincs beadva', 'late']);
  assert.deepEqual(before(homework(at(1, 20)), mine('new')), ['Holnap 20:00', 'Még 1 nap 10 óra', '']);
  assert.deepEqual(before(homework(at(0, 20)), mine('new')), ['Ma 20:00', 'Még 10 óra', 'soon']);
  assert.deepEqual(before(homework(at(3)), mine('draft')), [`${Day(at(3))} 12:00`, 'Piszkozat', 'soon']);
  assert.deepEqual(before(homework(0), mine('new')), ['', 'Nincs beadva', '']);
  assert.deepEqual(before(homework(at(9), { allowsubmissionsfromdate: at(1, 8) }), mine('new')), [`Holnap ${globalThis.BMDates.time(at(1, 8))}`, '', '']);
  assert.deepEqual(before(homework(at(-6)), mine('submitted')), [Day(at(-6)), 'Beadva', 'good']);
  assert.deepEqual(before(homework(at(-6), { cutoffdate: at(-5) }), mine('new')), [Day(at(-6)), 'Nem adtad be', 'late']);
  assert.deepEqual(before(homework(at(-6)), summary(22, 20, 5)), [Day(at(-6)), '20 / 22 beadva | 5 javításra vár', 'soon']);
  assert.deepEqual(before(homework(at(-6)), summary(22, 20, 0)), [Day(at(-6)), '20 / 22 beadva', '']);

  // Beside the list, and on top of the assignment's own page.
  const line = (a, answer) => { const { text, tone } = T.standing(taskOf(a, answer), now); return [text, tone]; };
  assert.deepEqual([line(homework(at(1)), mine('new')), line(homework(at(-1)), mine('new')), line(homework(at(-1), { cutoffdate: at(-1) }), mine('new'))], [['Még nincs beadva', ''], ['Még nincs beadva', 'late'], ['Nem adtad be', 'late']]);
  assert.deepEqual([line(homework(at(1)), mine('draft')), line(homework(at(1)), mine('reopened')), line(homework(at(1)), mine('submitted'))], [['Piszkozat, még nincs beadva', 'soon'], ['Újranyitva', 'soon'], ['Beadva', 'good']]);
  assert.deepEqual([line(homework(at(-1)), summary(22, 20, 5)), line(homework(at(-1)), summary(22, 20, 0)), line(homework(at(-1)), {}), line(homework(at(-1)), null)],
    [['20 / 22 beadva, 5 javításra vár', 'soon'], ['20 / 22 beadva', ''], ['Itt nincs mit beadnod', ''], ['Az állapot nem elérhető', '']]);
  const marked = (gradefordisplay) => line(homework(at(-8)), mine('submitted', 'graded', 0, { feedback: { gradefordisplay } }));
  assert.deepEqual([marked('Kiválóan megfelelt'), marked('')], [['Értékelve: Kiválóan megfelelt', 'good'], ['Értékelve', 'good']]);
  const head = (a, answer) => { const task = taskOf(a, answer); const { text, tone } = T.headline(task, now); return [text, tone, ...T.facts(task, now)]; };
  const full = (t) => globalThis.BMDates.full(t);
  assert.deepEqual(head(homework(at(1, 20)), mine('new')), ['Még 1 nap 10 óra', '', 'Még nincs beadva', `Határidő: ${full(at(1, 20))}`]);
  assert.deepEqual(head(homework(at(-5), { cutoffdate: at(4) }), mine('new', 'notgraded', at(0, 20))), ['Még 10 óra', 'soon', 'Még nincs beadva', `Határidő: ${full(at(0, 20))} (hosszabbítva)`, `Eddig fogadják el: ${full(at(4))}`]);
  // Of the two days the later one counts, and only the user's own is "hosszabbítva".
  assert.deepEqual(head(homework(at(1, 20)), mine('new', 'notgraded', at(0, 20))), ['Még 1 nap 10 óra', '', 'Még nincs beadva', `Határidő: ${full(at(1, 20))}`]);
  // An extension moves the last moment too, but never to an earlier time.
  assert.deepEqual(head(homework(at(-5), { cutoffdate: at(-3) }), mine('new', 'notgraded', at(0, 20))).slice(3), [`Határidő: ${full(at(0, 20))} (hosszabbítva)`, `Eddig fogadják el: ${full(at(0, 20))}`]);
  assert.deepEqual(head(homework(at(-2)), mine('new')), ['2 napja lejárt', 'late', 'Még nincs beadva', `Határidő: ${full(at(-2))}`]);
  assert.deepEqual(head(homework(0, { allowsubmissionsfromdate: at(3) }), mine('new')), ['Nincs beadva', '', 'Nincs határidő', `Beadható ettől: ${full(at(3))}`]);
  assert.deepEqual([head(homework(0), mine('reopened')), head(homework(0), mine('draft'))].map(([text, tone]) => [text, tone]), [['Újranyitva', 'soon'], ['Piszkozat, még nincs beadva', 'soon']]);
  assert.deepEqual([head(homework(0), mine('submitted')), head(homework(0), mine('submitted', 'graded')), head(homework(0, { nosubmissions: 1 }), mine('new')), head(homework(0), {}), head(homework(0), null)].map(([text, tone]) => [text, tone]),
    [['Beadva', 'good'], ['Értékelve', 'good'], ['Nem itt kell beadni', ''], ['Itt nincs mit beadnod', ''], ['Az állapot nem elérhető', '']]);
  assert.deepEqual(head(homework(at(-2)), summary(22, 20, 5)), ['5 javításra vár', 'soon', '20 / 22 beadva', `Határidő: ${full(at(-2))}`]);
  assert.deepEqual(head(homework(at(-2)), summary(22, 20, 0)), ['20 / 22 beadva', '', `Határidő: ${full(at(-2))}`]);
}

{ // The start page of those who teach: what waits for a grade, the longest wait first. What is left of last year's courses does not push out this year's.
  const now = Math.floor(new Date(2026, 11, 10, 10).getTime() / 1000);
  const work = (id, days, waiting, course = 24) => taskOf({ ...homework(days === null ? 0 : now + days * 86400, { id }), course }, summary(22, 20, waiting));
  const found = T.waiting([work(1, -2, 3), work(2, -9, 0), work(3, -400, 1, 7), work(4, 5, 1), work(5, -20, 2), work(6, null, 4), taskOf(homework(now - 86400, { id: 7 }), mine('new'))], now, new Set([7]));
  assert.deepEqual(found.map(({ a }) => a.id), [5, 1, 4, 6, 3]);
}

// What Moodle 5.2 answered to people who teach, with the parts that are not read left out.
const works = (cmid, value, waiting, content = `<strong>${value}</strong>, összesen 22`) => ({ cmid, haserror: false, items: [{ key: 'name', contentjson: '{"hidden":false}' }, { key: 'submissions', contentjson: JSON.stringify({ value, datatype: 'integer', content }) }, { key: 'actions', contentjson: '{}', alertcount: String(waiting) }] });
{
  const { inOverview } = globalThis.BMApi;
  const data = { activities: [
    works(76, 2, 2, '<strong>2</strong>, összesen 4'), works(78, 1, 1, '1 of 1'), works(79, 0, 0, '0 of 4'), works(80, 3, 1, 'három'),
    { cmid: 114, items: [{ key: 'duedate', contentjson: '{"timestamp":1798412340}' }, { key: 'Értékelés', contentjson: '{"value":"-"}' }] }, // whoever only looks
    { ...works(100, 1, 1), haserror: true }, { cmid: 120, items: [{ key: 'submissionstatus', contentjson: '{"value":"submitted"}' }] } // whoever hands it in
  ] };
  assert.deepEqual([76, 78, 79, 80].map((cmid) => inOverview(data, cmid)), [{ submitted: 2, total: 4, waiting: 2 }, { submitted: 1, total: 1, waiting: 1 }, { submitted: 0, total: 4, waiting: 0 }, { submitted: 3, total: 0, waiting: 1 }]);
  assert.deepEqual([114, 100, 120, 500].map((cmid) => inOverview(data, cmid)), [null, null, null, undefined], 'does not grade it, or a new one, which an old answer does not know');
  assert.equal(inOverview({ courseid: 8, hasintegration: false, activities: [] }, 76), undefined, 'without assignments');
}

// Asking about all of them. What Moodle refuses stands. After trouble the older answers stay, and what has none is unknown and not nothing.
{
  let clock = new Date(2026, 11, 10, 12).getTime();
  const realDate = Date;
  globalThis.Date = class extends realDate { constructor(...args) { super(...(args.length ? args : [clock])); } static now() { return clock; } };
  const { MoodleError, createMemory: newMemory, questions: ask, keyOf: key } = globalThis.BMApi;
  const fails = (code, more) => () => { throw new MoodleError(code, code, more); };
  const [broken, busy, refused, offline] = [fails('invalidresponse'), fails('sitemaintenance', { told: true }), fails('nopermissions', { told: true }), fails('network', { network: true })];
  const day = (days) => Math.floor(clock / 1000) + days * 86400;
  // Of course 24 the user can grade, course 7 is the user's own.
  const list = { courses: [
    { id: 24, fullname: 'Fizika', assignments: [homework(day(-3), { id: 2, cmid: 102 }), homework(day(-90), { id: 21, cmid: 121 }), homework(day(-90), { id: 22, cmid: 122 })] },
    { id: 7, fullname: 'Angol', assignments: [homework(day(2), { id: 4, cmid: 104 }), homework(day(-60), { id: 9, cmid: 109 })] }
  ] };
  /** A small school. `states`: what it says about an assignment, or about one of its groups ("22/7"). */
  function school(...offered) {
    const calls = [];
    const w = { list, states: { 2: summary(22, 20, 5), 21: summary(22, 20, 0), 22: {} }, overview: refused, groups: refused, calendar: {}, lacks: [], memory: newMemory(), questions: ask({ userid: 5, version: '2025041400' }) };
    w.asked = (name, id) => calls.filter(([one, params]) => one === name && (!id || (params.assignid === id && !params.groupid))).length;
    const say = (what, params) => (typeof what === 'function' ? what(params) : what);
    const call = w.call = async (name, params) => {
      calls.push([name, params]);
      if (name in w.calendar) return say(w.calendar[name], params);
      if (name === LISTS && params.capabilities) return { courses: say(w.list).courses.filter(({ id }) => id === 24) };
      if (name !== STATUS) return say({ [LISTS]: w.list, [OVERVIEW]: w.overview, [GROUPS]: w.groups }[name], params);
      return say(w.states[params.groupid ? `${params.assignid}/${params.groupid}` : params.assignid] ?? (params.groupid ? {} : mine('new')), params);
    };
    w.newLoader = () => T.createLoader({ client: { call }, memory: w.memory, questions: w.questions, text: (html) => html.replaceAll('&amp;', '&'), has: (name) => (name === STATUS || name === LISTS ? !w.lacks.includes(name) : offered.includes(name)) });
    w.loader = w.newLoader();
    const seen = (tasks, trouble, more) => ({ ...more, error: trouble?.errorcode || '', task: (id) => tasks.find(({ a }) => a.id === id) });
    w.look = async (options = {}) => {
      clock += 1000;
      let first = null;
      const { tasks, trouble, at } = await w.loader.load(options, (some) => { first = some; });
      return seen(tasks, trouble, { first, tasks, at });
    };
    w.open = async (id, force = false) => {
      clock += 1000;
      const { state, trouble } = await w.loader.one(list.courses.flatMap((course) => T.listOf({ courses: [course] })).find((a) => a.id === id), force);
      return { state, error: trouble?.errorcode || '' };
    };
    return w;
  }
  const overview = (waiting) => ({ courseid: 24, activities: [works(102, 20, waiting)] });

  /**
   * Somebody's deadlines, as Moodle 5.2.6 answers. In the list of them whoever got more time has only the old day. The new one is an entry of
   * their own: among those there is little in it, and all of it comes when it is asked for by its number. What was handed in (`done`) leaves
   * the list, and the entry stays without an `action`. `works`: { name: { id, due, longer, done } }, with days from now.
   */
  function diary(works, { version = '2026042006', offered = [OWN, ENTRY] } = {}) {
    const w = school(...offered);
    const noon = day(0);
    const at = (days) => noon + days * 86400;
    const all = () => Object.entries(works).map(([name, one]) => ({ name, ...one }));
    const entry = ({ id, name, done }, number, eventtype, days) => ({
      id: number, name: `${name} esedékes${eventtype === 'due' ? '' : ' (hosszabbítás)'}`, activityname: name, modulename: 'assign', instance: 100 + id, eventtype, timestart: at(days), timesort: at(days),
      url: `https://suli.example/mod/assign/view.php?id=${100 + id}`, course: { id: 7, fullname: 'Angol' }, ...(!done && { action: { name: 'Beadandó hozzáadása', itemcount: 1, actionable: true } })
    });
    w.works = works;
    w.list = () => ({ courses: [{ id: 7, fullname: 'Angol', assignments: all().map(({ id, name, due }) => homework(at(due), { id, cmid: 100 + id, name })) }] });
    w.calm = {
      [DAYS]: ({ timesortfrom }) => ({ events: all().filter(({ due, done }) => !done && at(due) >= timesortfrom).map((one) => entry(one, one.id, 'due', one.due)) }),
      [OWN]: ({ options }) => ({ warnings: [], events: [{ id: 99, name: 'Fogorvos', eventtype: 'user', courseid: 0, timestart: at(1) }, ...all().filter(({ longer }) => longer && at(longer) >= options.timestart).map((one) => {
        const { id, name, modulename, eventtype, timestart } = entry(one, 200 + one.id, 'extension', one.longer);
        return { id, name, modulename, eventtype, timestart, courseid: 7, instance: one.id };
      })] }),
      [ENTRY]: ({ eventid }) => ({ warnings: [], event: all().filter(({ id }) => id === eventid - 200).map((one) => entry(one, eventid, 'extension', one.longer))[0] })
    };
    w.calendar = { ...w.calm };
    w.questions = ask({ userid: 5, version });
    w.loader = w.newLoader();
    const told = () => w.loader.due().map(({ name, time }) => `${name} ${Math.round((time - noon) / 86400)}`);
    /** What the start page has at once, and what it has when all is asked. The same steps as in js/app.js. */
    w.start = async (seconds = 1) => {
      clock += seconds * 1000;
      const question = w.questions.events();
      await w.memory.ask(key(question), () => w.call(...question));
      const first = told();
      await w.loader.check();
      return [first, told()];
    };
    return w;
  }
  const twice = (...days) => [days, days];
  const [soon, tomorrow] = [5 * 60, 86400];
  const graded = { ...mine('new'), lastattempt: { ...mine('new').lastattempt, gradingstatus: 'graded' } };

  { // What has its grade although nothing was handed in is still in the list. Moodle does not say so there, only in its state.
    const w = diary({ Vers: { id: 9, due: -4 }, Kiselőadás: { id: 4, due: -3 }, Esszé: { id: 5, due: 2 } });
    w.states[4] = graded;
    assert.deepEqual(await w.start(), [['Vers -4', 'Kiselőadás -3', 'Esszé 2'], ['Vers -4', 'Esszé 2']]);
    assert.deepEqual([w.asked(LISTS), w.asked(STATUS), w.asked(STATUS, 4), w.asked(STATUS, 9)], [1, 2, 1, 1], 'only what is late is asked about');
    assert.deepEqual(await w.start(), twice('Vers -4', 'Esszé 2'), 'at once the next time');
    assert.deepEqual([w.asked(LISTS), w.asked(STATUS)], [1, 2], 'not again for some minutes');
    // The place of an assignment stays, so an old list will do. Its grade can be taken back.
    w.states[4] = mine('new');
    w.list = broken;
    assert.deepEqual((await w.start(tomorrow))[1], ['Vers -4', 'Kiselőadás -3', 'Esszé 2']);
    assert.deepEqual([w.asked(LISTS), w.asked(STATUS, 4)], [1, 2]);
    // What Moodle does not tell, or refuses, leaves everything as it is.
    w.states[4] = graded;
    await w.start(soon);
    let before = w.asked(STATUS, 4);
    for (const trouble of [offline, refused]) {
      w.states[4] = trouble;
      assert.deepEqual(await w.start(soon), twice('Vers -4', 'Esszé 2'));
      assert.equal(w.asked(STATUS, 4), ++before, 'once');
    }
    await w.start(soon);
    assert.equal(w.asked(STATUS, 4), before, 'refused a moment ago');
    // One that no list of assignments has stays, too.
    w.works.Rejtély = { id: 77, due: -1 };
    assert.deepEqual((await w.start(soon))[1], ['Vers -4', 'Rejtély -1', 'Esszé 2']);
  }
  { // Only the user's own assignments have such a state, and some schools do not offer it.
    const [w, other] = [diary({}), diary({ Esszé: { id: 4, due: -3 } })];
    w.calendar[DAYS] = () => ({ events: [['quiz', 'close'], ['forum', 'due'], ['assign', 'gradingdue']].map(([modulename, eventtype], i) => (
      { id: 50 + i, name: 'Más', modulename, eventtype, timesort: day(-1), url: `https://suli.example/mod/${modulename}/view.php?id=${150 + i}`, action: { actionable: true, itemcount: 2 } })) });
    assert.deepEqual([(await w.start())[1].length, w.asked(LISTS), w.asked(STATUS)], [3, 0, 0]);
    for (const name of [LISTS, STATUS]) {
      other.lacks = [name];
      assert.deepEqual([await other.start(), other.asked(LISTS), other.asked(STATUS)], [twice('Esszé -3'), 0, 0]);
    }
  }
  { // More time: of the two days only the new one is there, before the old one is over and after it.
    const w = diary({ Esszé: { id: 4, due: -3, longer: 5 }, Vázlat: { id: 5, due: 1, longer: 6 }, Vers: { id: 6, due: 4 }, Napló: { id: 9, due: -30, longer: 7 } });
    const asked = () => [DAYS, OWN, ENTRY].map((name) => w.asked(name));
    assert.deepEqual(await w.start(), [['Esszé -3', 'Vázlat 1', 'Vers 4'], ['Vers 4', 'Esszé 5', 'Vázlat 6', 'Napló 7']]);
    assert.deepEqual([asked(), w.asked(STATUS)], [[1, 1, 3], 1]);
    assert.deepEqual(await w.start(), twice('Vers 4', 'Esszé 5', 'Vázlat 6', 'Napló 7'), 'at once the next time');
    assert.deepEqual(asked(), [1, 1, 3], 'and nothing is asked twice');
    // The new days are as fresh as the list.
    Object.assign(w.works, { Esszé: { id: 4, due: -3, longer: 8 }, Napló: { id: 9, due: -30 } });
    assert.deepEqual((await w.start(soon))[1], ['Vers 4', 'Vázlat 6', 'Esszé 8']);
    assert.deepEqual(asked(), [2, 2, 5]);
    w.memory.expire(); // the button "Frissítés"
    await w.start();
    assert.deepEqual(asked(), [3, 3, 7]);
    // A question that fails does not bring the old day back. It is asked again the next time, also while the list is still good.
    for (const name of [OWN, ENTRY]) {
      for (const trouble of [busy, broken, offline]) {
        w.calendar = { ...w.calm, [name]: trouble };
        assert.deepEqual(await w.start(soon), twice('Vers 4', 'Vázlat 6', 'Esszé 8'), name);
      }
      w.calendar = { ...w.calm };
      const before = w.asked(name);
      await w.start();
      assert.ok(w.asked(name) > before, name);
    }
    // Nor does a day without a connection.
    w.calendar = { [DAYS]: offline, [OWN]: offline, [ENTRY]: offline };
    assert.deepEqual(await w.start(tomorrow), twice('Vers 4', 'Vázlat 6', 'Esszé 8'));
    w.calendar = { ...w.calm };
    // The teacher puts it off for everybody: the later day counts. Moodle leaves the other one as it was.
    w.works.Vázlat.due = 9;
    assert.deepEqual((await w.start(soon))[1], ['Vers 4', 'Esszé 8', 'Vázlat 9']);
    // The new day can be over too. Then its state tells whether it has its grade.
    w.works.Esszé.longer = -1;
    assert.deepEqual((await w.start(soon))[1], ['Esszé -1', 'Vers 4', 'Vázlat 9']);
    w.states[4] = graded;
    assert.deepEqual((await w.start(soon))[1], ['Vers 4', 'Vázlat 9']);
    const other = diary({ 'Rajz &amp; festés': { id: 4, due: -30, longer: -2 }, Napló: { id: 9, due: -30, longer: -1 } });
    other.states[9] = graded;
    assert.deepEqual(await other.start(), [[], ['Rajz & festés -2']], 'in the first look, too');
  }
  { // Handed in: gone.
    const w = diary({ Esszé: { id: 4, due: -3, longer: 5 }, Vázlat: { id: 5, due: 1, longer: 6 } });
    const page = async (id, status, more) => { // the assignment's own page, after the user has saved something there
      clock += 1000;
      w.states[id] = mine(status);
      Object.assign(w.states[id].lastattempt, more);
      await w.loader.one({ id, cmid: 100 + id, course: 7 }, true);
      w.memory.expire(DAYS);
    };
    await w.start();
    clock += 1000;
    await w.loader.one({ id: 5, cmid: 105, course: 7 }, true);
    assert.deepEqual([await w.start(), w.asked(OWN), w.asked(ENTRY)], [twice('Esszé 5', 'Vázlat 6'), 1, 2], 'a look at its page changes nothing');
    await page(5, 'draft');
    assert.deepEqual([await w.start(), w.asked(OWN), w.asked(ENTRY)], [twice('Esszé 5', 'Vázlat 6'), 2, 4], 'a draft is not handed in, and Moodle is asked again');
    // At once, also when Moodle does not answer one of the questions: the old list still has the old day.
    w.works.Esszé.done = true;
    await page(4, 'submitted');
    for (const name of [DAYS, ENTRY]) {
      w.calendar = { ...w.calm, [name]: offline };
      assert.deepEqual(await w.start(), twice('Vázlat 6'), name);
    }
    w.calendar = { ...w.calm };
    assert.deepEqual(await w.start(soon), twice('Vázlat 6'));
    // The teacher lets the user go on with it. The list tells of that first, and Moodle's newest word counts.
    w.works.Esszé.done = false;
    w.states[4] = mine('reopened');
    assert.deepEqual(await w.start(soon), twice('Esszé 5', 'Vázlat 6'));
    // Somebody of the group handed it in for all of them.
    w.works.Esszé.done = true;
    await page(4, 'new', { teamsubmission: { status: 'submitted' } });
    assert.deepEqual((await w.start())[0], ['Vázlat 6']);
    Object.assign(w.works.Esszé, { done: false });
    w.states[4] = mine('new');
    await w.start(soon);
    // On the website, or on another device.
    w.works.Vázlat.done = true;
    assert.deepEqual((await w.start(soon))[1], ['Esszé 5']);
  }
  { // When a whole course is deleted, Moodle leaves the entry behind and cannot tell anything about it any more. (That of a single assignment goes with it.)
    const w = diary({ Esszé: { id: 4, due: 1, longer: 5 }, Vázlat: { id: 5, due: 1, longer: 6 } });
    await w.start();
    w.calendar = { ...w.calm, [DAYS]: () => ({ events: [] }), [ENTRY]: (params) => (params.eventid === 204 ? fails('invalidrecordunknown', { told: true })() : w.calm[ENTRY](params)) };
    assert.deepEqual((await w.start(soon))[1], ['Vázlat 6']);
    const before = w.asked(ENTRY);
    assert.deepEqual(await w.start(soon), twice('Vázlat 6'));
    assert.equal(w.asked(ENTRY), before + 1, 'refused a moment ago');
    // It refuses even the list of them then, every time. The new days that are known stay, and what is done still leaves.
    w.calendar = { ...w.calm, [OWN]: fails('invalidrecordunknown', { told: true }) };
    const lists = w.asked(OWN);
    Object.assign(w.works, { Esszé: { id: 4, due: 1, longer: 5 }, Vázlat: { id: 5, due: 1, longer: 7 }, Vers: { id: 6, due: -1, longer: 4 } });
    w.states[6] = mine('new', 'notgraded', day(4));
    assert.deepEqual((await w.start(soon))[1], ['Esszé 1', 'Vers 4', 'Vázlat 7'], 'of the others only the state tells, once the old day is over');
    w.works.Vázlat.done = true;
    assert.deepEqual((await w.start(soon))[1], ['Esszé 1', 'Vers 4']);
    assert.equal(w.asked(OWN), lists + 1, 'refused a moment ago');
  }
  { // Before Moodle 4.5 there is no such entry, so nobody asks for it. The state of what is late has the new day in every version.
    const works = () => ({ Esszé: { id: 4, due: -3, longer: 5 }, Vers: { id: 6, due: 4 } });
    for (const w of [diary(works(), { version: '2024042200' }), diary(works(), { offered: [OWN] }), diary(works(), { offered: [ENTRY] })]) {
      w.states[4] = mine('new', 'notgraded', day(5));
      assert.deepEqual(await w.start(), [['Esszé -3', 'Vers 4'], ['Vers 4', 'Esszé 5']]);
      assert.deepEqual([w.asked(OWN), w.asked(ENTRY)], [0, 0]);
      assert.deepEqual(await w.start(), twice('Vers 4', 'Esszé 5'));
      // Put off for everybody since then, and that day is over as well.
      w.works.Esszé.due = -1;
      w.states[4] = mine('new', 'notgraded', day(-2));
      assert.deepEqual((await w.start(soon))[1], ['Esszé -1', 'Vers 4']);
    }
    // The same where Moodle does not want to tell. It is not asked again for hours.
    const w = diary(works());
    w.states[4] = mine('new', 'notgraded', day(5));
    w.calendar = { ...w.calm, [OWN]: refused };
    await w.start();
    assert.deepEqual([await w.start(soon), w.asked(OWN), w.asked(ENTRY)], [twice('Vers 4', 'Esszé 5'), 1, 0]);
  }
  { // Trouble leaves the old numbers, and says so.
    const w = school(OVERVIEW, GROUPS);
    w.overview = overview(2);
    assert.deepEqual([(await w.look()).task(2).waiting, (await w.look()).error], [2, '']);
    for (const trouble of [broken, busy]) {
      w.overview = trouble;
      const seen = await w.look({ force: true });
      assert.deepEqual([seen.task(2).waiting, Boolean(seen.error)], [2, true]);
    }
    w.overview = overview(1);
    const seen = await w.look({ force: true });
    assert.deepEqual([seen.task(2).waiting, seen.error, seen.task(2).state.grading], [1, '', { submitted: 20, total: 22, waiting: 1 }]);
    // Whoever may only look has numbers in an older answer of Moodle, and none here.
    w.overview = { activities: [{ cmid: 102, items: [{ key: 'name', contentjson: '{}' }] }] };
    assert.deepEqual([(await w.look({ force: true })).task(2)].map(({ work, waiting }) => [work, waiting]), [['none', 0]]);
  }
  { // A refused overview is forgotten: its numbers must not come back.
    const w = school(OVERVIEW, GROUPS);
    w.overview = overview(2);
    await w.look();
    w.states[2] = summary(22, 20, 4);
    w.overview = refused;
    const seen = await w.look({ force: true });
    assert.deepEqual([seen.task(2).waiting, seen.error], [4, '']);
    const before = w.asked(OVERVIEW);
    await w.look();
    assert.equal(w.asked(OVERVIEW), before, 'asked again at once');
    assert.equal(w.memory.peek(key(w.questions.overview(24))), null, 'what it told is gone for good');
  }
  { // Without the overview each assignment keeps its own time: one that waits, one that is long over, and one in separate groups.
    const w = school(OVERVIEW, GROUPS);
    w.groups = { groups: [{ id: 7, name: 'A' }] };
    w.states['22/7'] = summary(10, 9, 3);
    const seen = await w.look();
    assert.deepEqual([[2, 21, 22].map((id) => seen.task(id).waiting), seen.error], [[5, 0, 3], '']);
    assert.deepEqual([2, 21, 22].map((id) => w.asked(STATUS, id)), [1, 1, 1], 'the first look asks once');
    await w.look({ force: true });
    assert.deepEqual([2, 21, 22].map((id) => w.asked(STATUS, id)), [2, 2, 2], 'and so does asking for all anew');
    clock += 5 * 60000;
    await w.look();
    assert.deepEqual([2, 21].map((id) => w.asked(STATUS, id)), [3, 2]);
  }
  { // An older Moodle has no overview at all.
    const w = school(GROUPS);
    w.groups = { groups: [{ id: 7 }, { id: 8 }] };
    Object.assign(w.states, { '22/7': summary(10, 4, 1), '22/8': summary(12, 5, 2) });
    const seen = await w.look();
    assert.deepEqual([seen.task(22).state.grading, seen.task(2).waiting, w.asked(OVERVIEW)], [{ submitted: 9, total: 22, waiting: 3 }, 5, 0]);
    // Without a grade to give, nothing waits for one. Moodle counts it all the same.
    w.list = { courses: [{ id: 24, fullname: 'Fizika', assignments: [homework(day(-3), { id: 2, cmid: 102, grade: 0 }), homework(day(-3), { id: 22, cmid: 122, grade: -2 })] }] };
    const again = await w.look({ force: true });
    assert.deepEqual([2, 22].map((id) => again.task(id).state.grading), [{ submitted: 20, total: 22, waiting: 0 }, { submitted: 9, total: 22, waiting: 3 }]);
    // Nor any groups: nothing more can be known, so it is nothing.
    assert.deepEqual([(await school().look()).task(22)].map(({ work }) => work), ['none']);
  }
  { // What failed is asked again, what Moodle refuses only when all is asked anew.
    const w = school(OVERVIEW, GROUPS);
    w.overview = overview(5);
    w.states = Object.fromEntries([2, 21, 22, 4, 9].map((id) => [id, broken]));
    assert.equal((await w.look({ toGrade: true })).error, 'invalidresponse');
    assert.equal((await w.look()).task(2).work, 'unknown');
    w.states = { 2: summary(22, 20, 5), 9: refused };
    const seen = await w.look();
    assert.deepEqual([seen.task(2).waiting, seen.error], [5, '']);
    const before = w.asked(STATUS, 9);
    await w.look();
    assert.equal(w.asked(STATUS, 9), before, 'what Moodle refuses stands');
    await w.look({ force: true });
    assert.equal(w.asked(STATUS, 9), before + 1);
  }
  { // One broken answer stops nothing else. The list is whole all the same: coming back to it, it is there at once.
    const w = school();
    Object.assign(w.states, { 2: broken, 21: summary(22, 20, 5) });
    const seen = await w.look();
    assert.deepEqual([seen.task(21).waiting, seen.task(2).work, seen.error, seen.first], [5, 'unknown', 'invalidresponse', null]);
    assert.equal((await w.look()).first.length, 5);
  }
  { // An assignment opens without the overview, too.
    const w = school(OVERVIEW, GROUPS);
    w.overview = broken;
    const seen = await w.open(2);
    assert.deepEqual([seen.state.grading.waiting, seen.error], [5, 'invalidresponse']);
    // Nothing is known, which is not the same as nothing to do.
    assert.deepEqual(await w.open(22), { state: null, error: 'invalidresponse' });
    assert.equal((await w.look()).task(22).work, 'unknown');
    w.overview = overview(2);
    assert.deepEqual([(await w.open(2)).state.grading.waiting, (await w.open(2)).error], [2, '']);
    const nothing = await w.open(22);
    assert.deepEqual([nothing.state.own, nothing.state.grading, nothing.error], [false, null, '']);
    // The user's own is one question, and anew only when it has to be.
    const before = [w.asked(STATUS, 4), w.asked(OVERVIEW)];
    await w.open(4);
    await w.open(4);
    assert.deepEqual([w.asked(STATUS, 4), w.asked(OVERVIEW)], before);
    await w.open(4, true);
    assert.deepEqual([w.asked(STATUS, 4), w.asked(OVERVIEW)], [before[0] + 1, before[1]]);
  }
  { // For the start page: one question tells where the user grades, so that nobody else is asked about each assignment. The numbers come from those courses.
    const w = school(OVERVIEW, GROUPS);
    w.overview = overview(2);
    const seen = await w.look({ toGrade: true });
    assert.deepEqual([seen.tasks.map(({ a }) => a.id).sort(), seen.task(2).waiting, w.asked(LISTS)], [[2, 21, 22], 2, 1]);
    assert.deepEqual([4, 9].map((id) => w.asked(STATUS, id)), [0, 0]);
    const before = [w.asked(STATUS), w.asked(OVERVIEW)];
    w.overview = overview(1);
    assert.equal((await w.look({ force: true, toGrade: true })).task(2).waiting, 1);
    w.memory.expire(); // the button "Frissítés"
    await w.look({ force: true, toGrade: true });
    assert.deepEqual([w.asked(STATUS), w.asked(OVERVIEW)], [before[0], before[1] + 2]);
    assert.equal((await w.look()).first, null, 'the rest is still to be asked about, so Feladatok waits for it');
    // For whoever grades nothing it is that one question, and not again for hours.
    const student = school(OVERVIEW, GROUPS);
    student.list = { courses: [list.courses[1]] };
    await student.look({ toGrade: true });
    clock += 3600000;
    assert.deepEqual([(await student.look({ toGrade: true })).tasks.length, student.asked(LISTS), student.asked(STATUS)], [0, 1, 0]);
    clock += 6 * 3600000;
    await student.look({ toGrade: true });
    assert.deepEqual([student.asked(LISTS), student.asked(STATUS)], [2, 0]);
  }
  { // A group that is missing is not nothing. One that the user may not see does not hide the rest.
    const w = school(GROUPS);
    w.groups = { groups: [{ id: 7 }, { id: 8 }] };
    Object.assign(w.states, { '22/7': summary(10, 4, 1), '22/8': broken });
    assert.deepEqual([await w.look()].map((seen) => [seen.task(22).work, seen.error]), [['unknown', 'invalidresponse']]);
    w.states['22/8'] = summary(12, 5, 2);
    assert.deepEqual([await w.look()].map((seen) => [seen.task(22).waiting, seen.error]), [[3, '']]);
    w.states['22/8'] = broken;
    assert.deepEqual([await w.look({ force: true })].map((seen) => [seen.task(22).waiting, seen.error]), [[3, 'invalidresponse']]);
    const other = school(GROUPS);
    other.groups = w.groups;
    Object.assign(other.states, { '22/7': summary(10, 4, 1), '22/8': refused });
    assert.deepEqual([await other.look()].map((seen) => [seen.task(22).waiting, seen.error]), [[1, '']]);
  }
  { // Without a connection the rest is not even asked. The list that is there stays, with what is known of it.
    const w = school();
    await w.look();
    w.states = Object.fromEntries([2, 21, 22, 4, 9].map((id) => [id, offline]));
    const before = w.asked(STATUS);
    const seen = await w.look({ force: true });
    assert.deepEqual([seen.error, seen.at, seen.task(2).waiting, w.asked(STATUS) - before], ['network', undefined, 5, 5]); // the five that were on their way
    w.list = offline;
    const from = clock;
    clock += 5 * 60000;
    assert.deepEqual([await w.look()].map((again) => [again.error, again.at, again.tasks.length, again.first.length]), [['network', from, 5, 5]]);
    const none = school();
    none.list = offline;
    await assert.rejects(none.look(), (err) => err.network, 'nothing to show');
  }
  { // The end of the sign-in ends it at once, and so does what has to be done on the website first.
    for (const [code, more] of [['invalidtoken', { auth: true, told: true }], ['sitepolicynotagreed', { told: true }]]) {
      const w = school();
      w.list = { courses: [{ id: 7, fullname: 'Angol', assignments: Array.from({ length: 30 }, (_, i) => homework(day(2), { id: i + 1 })) }] };
      w.states = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, fails(code, more)]));
      await assert.rejects(w.look(), (err) => err.errorcode === code);
      assert.equal(w.asked(STATUS), 5);
    }
  }
  globalThis.Date = realDate;
}

// ---- Formatted texts ---------------------------------------------------------------------------------
// A teacher or a classmate wrote them. The sign-in is kept on the page's origin, so only what is on the list gets into the new text.
{
  const { rule, attributes, address, placeOf, openly, build, fromPlain } = globalThis.BMRich;
  const SITE = 'https://suli.example/moodle';
  const FILES = `${SITE}/webservice/pluginfile.php/57/mod_page/content/3`;
  const nodes = (kids) => kids.map((kid) => (typeof kid === 'string' ? { nodeType: 3, nodeValue: kid } : kid));
  const from = (namespaceURI) => (localName, given = {}, ...kids) => ({ nodeType: 1, namespaceURI, localName, attributes: Object.entries(given).map(([name, value]) => ({ name, value })), childNodes: nodes(kids) });
  const el = from('http://www.w3.org/1999/xhtml');
  const svg = from('http://www.w3.org/2000/svg');
  const list = (given) => Object.entries(given).filter(([, value]) => value).map(([name, value]) => ` ${name}=${value}`).join('');
  const make = {
    text: (value) => value,
    element: (tag, given, kids) => `<${tag}${list(given)}>${kids.join('')}</${tag}>`,
    link: ({ href, kind }, kids) => `[${kind} ${href} | ${kids.join('')}]`,
    opener: ({ href }, text) => `(${href} | ${text})`,
    picture: ({ src, alt, width, height }) => `{picture ${src}${list({ alt, width, height })}}`,
    player: ({ tag, src, name }) => `{${tag} ${src} ${name}}`
  };
  const whole = (kids, files) => build(nodes(kids), { site: SITE, make, files });
  const clean = (...kids) => whole(kids).parts.join('');

  // Whatever is not on the list goes. A container goes too, but what is in it stays; what runs, loads or asks for something goes with all of it.
  assert.equal(clean(el('p', { onclick: 'steal()', id: 'view', name: 'x', class: 'btn', style: 'position: fixed' }, 'Szia')), '<p>Szia</p>');
  assert.equal(clean(el('font', { color: 'red' }, 'piros ', el('blink', {}, 'szöveg'))), 'piros szöveg');
  assert.equal(clean(el('script', {}, 'steal()'), el('style', {}, 'body { display: none }'), el('template', {}, 'x'), el('textarea', {}, 'x'), el('noscript', {}, 'x'), el('title', {}, 'x'), 'marad'), 'marad');
  assert.equal(clean(el('form', { action: 'https://rossz.example' }, el('label', {}, 'Jelszó'), el('input', { type: 'password' }), el('select', {}, el('option', {}, 'x')), el('button', {}, 'Küldés'))), '<div>JelszóKüldés</div>');
  assert.equal(clean(svg('svg', { onload: 'steal()' }, svg('a', { href: 'javascript:steal()' }, 'x'), svg('script', {}, 'steal()'), el('p', {}, 'x')), 'marad'), 'marad');
  assert.equal(clean({ nodeType: 8, nodeValue: ' megjegyzés ' }, { nodeType: 7, nodeValue: 'x' }), '');
  assert.equal(clean(el('object', { data: 'x.swf' }, el('param', {}), el('embed', { src: 'x.swf' }), el('p', {}, 'helyette'))), '<p>helyette</p>');
  // The page has titles of its own above those of a text.
  assert.deepEqual(['h1', 'h2', 'h3', 'h6', 'section', 'center', 'menu', 'strike', 'p', 'span', 'x-own', 'constructor', '__proto__'].map(rule), ['h3', 'h3', 'h3', 'h6', 'div', 'div', 'ul', 's', 'p', '', '', '', '']);
  assert.deepEqual(['script', 'style', 'template', 'iframe', 'noembed', 'select', 'input', 'title'].map(rule), Array(8).fill(null));

  // What an editor writes as a style.
  assert.equal(clean(el('span', { style: 'text-decoration: underline;' }, 'a'), el('span', { style: 'FONT-WEIGHT:700; font-style : italic' }, 'b'), el('span', { style: 'text-decoration: line-through' }, 'c'), el('span', { style: 'font-weight: normal; color: red' }, 'd')), '<u>a</u><strong><em>b</em></strong><s>c</s>d');
  assert.equal(clean(el('p', { style: 'text-align: center' }, 'a'), el('p', { align: 'right' }, 'b'), el('center', {}, 'c'), el('p', { style: 'text-align: justify' }, 'd')), '<p class=is-center>a</p><p class=is-right>b</p><div class=is-center>c</div><p>d</p>');
  assert.equal(clean(el('tr', { style: 'font-weight: bold' }, el('td', {}, 'a'))), '<tr><td>a</td></tr>');

  // Boxes in boxes: hundreds of them can bring the browser down. From some depth on only the words stay. What a style adds counts too.
  const nest = (levels, style, kid) => { let one = kid; for (let i = 0; i < levels; i++) one = el('div', { style }, one); return one; };
  const depth = (text) => { let [now, most] = [0, 0]; for (const [tag] of text.matchAll(/<\/?\w/g)) { now += tag[1] === '/' ? -1 : 1; most = Math.max(most, now); } return most; };
  for (const style of ['', 'font-weight: bold', 'font-weight: bold; font-style: italic; text-decoration: underline line-through']) {
    const deep = clean(nest(400, style, el('p', {}, 'mélyen ', el('b', {}, 'lent'), el('script', {}, 'steal()'))), 'fent');
    assert.ok(depth(deep) > 50 && depth(deep) <= 105, `${depth(deep)} levels`);
    assert.match(deep, />mélyen lent\s*<.*fent$/);
  }
  assert.equal(clean(nest(40, '', el('b', {}, 'x'))), `${'<div>'.repeat(40)}<b>x</b>${'</div>'.repeat(40)}`);
  assert.equal(clean(...Array.from({ length: 300 }, () => el('p', {}, el('b', {}, 'x')))), '<p><b>x</b></p>'.repeat(300), 'beside each other they do not count');
  assert.match(clean(nest(150, '', el('ul', {}, el('li', {}, 'egy'), el('li', {}, 'kettő')))), />egy\s+kettő\s+</, 'without its boxes a word still ends');

  // Attributes: only those that a text needs, and only with a value that makes sense.
  const kept = (tag, given) => attributes(tag, new Map(Object.entries(given)));
  assert.deepEqual(kept('td', { colspan: '2', rowspan: '99999', scope: 'row', headers: 'x', width: '100%' }), { colspan: 2 });
  assert.deepEqual(kept('th', { colspan: '-1', rowspan: '3', scope: 'ROW' }), { rowspan: 3, scope: 'row' });
  assert.deepEqual(kept('ol', { start: '5', type: 'a', reversed: '' }), { start: 5, type: 'a', reversed: true });
  assert.deepEqual(kept('ol', { start: '5; x', type: 'disc' }), {});
  assert.deepEqual(kept('li', { value: '7' }), { value: 7 });
  assert.deepEqual(kept('p', { lang: 'en-GB', dir: 'RTL', start: '3', title: 'x' }), { lang: 'en-GB', dir: 'rtl' });
  assert.deepEqual(kept('p', { lang: '"><script>', dir: 'up' }), {});
  assert.deepEqual(kept('details', { open: '', ontoggle: 'steal()' }), { open: true });
  assert.deepEqual(kept('abbr', { title: 'Magyar Tudományos Akadémia' }), { title: 'Magyar Tudományos Akadémia' });

  // Addresses.
  const to = (url) => { const one = address(url, SITE); return one && [one.kind, one.href]; };
  for (const bad of ['', '   ', '#fent', 'javascript:alert(1)', ' java\nscript:alert(1)', '\u0001javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,<script>alert(1)</script>', 'vbscript:x', 'blob:https://suli.example/1', 'file:///C:/x', 'http://', 'https://[', null, undefined]) assert.equal(address(bad, SITE), null, String(bad));
  assert.deepEqual(to('https://mas.example/x?y=1#z'), ['out', 'https://mas.example/x?y=1#z']);
  assert.deepEqual(to('//mas.example/x'), ['out', 'https://mas.example/x']);
  assert.deepEqual(to('mailto:tanar@suli.example'), ['mail', 'mailto:tanar@suli.example']);
  assert.deepEqual(to('tel:+3612345678'), ['mail', 'tel:+3612345678']);
  assert.deepEqual(to(`${SITE}/mod/quiz/view.php?id=5`), ['site', `${SITE}/mod/quiz/view.php?id=5`]);
  assert.deepEqual(to('mod/quiz/view.php?id=5'), ['site', `${SITE}/mod/quiz/view.php?id=5`]);
  for (const file of ['pluginfile.php/5/a.png', 'webservice/pluginfile.php/5/a.png']) assert.deepEqual(to(`${SITE}/${file}`), ['file', `${SITE}/${file}`]);
  // Whatever only looks like the school's Moodle is another site: its files are never asked for with the user's token.
  for (const other of ['https://suli.example.rossz.example/moodle/pluginfile.php/5/a.png', 'http://suli.example/moodle/pluginfile.php/5/a.png', 'https://suli.example/moodle2/pluginfile.php/5/a.png', 'https://suli.example/pluginfile.php/5/a.png', `${SITE}/../rossz/pluginfile.php/5/a.png`, `${SITE}/%2e%2e/pluginfile.php/5/a.png`, 'https://suli.example:8443/moodle/pluginfile.php/5/a.png']) assert.equal(address(other, SITE).kind, 'out', other);
  assert.equal(address('https://suli.example@rossz.example/moodle/pluginfile.php/5/a.png', SITE).href, 'https://rossz.example/moodle/pluginfile.php/5/a.png');

  // Links keep their words. One without an address is no link, and one without words says where it leads.
  assert.equal(clean(el('a', { href: 'https://mas.example/x', target: '_self', onclick: 'steal()' }, 'ide ', el('b', {}, 'kattints'))), '[out https://mas.example/x | ide <b>kattints</b>]');
  assert.equal(clean(el('a', { href: 'javascript:steal()' }, 'ide')), 'ide');
  assert.equal(clean(el('a', { href: 'https://mas.example/x' }, svg('svg', {}), ' ')), '[out https://mas.example/x |  mas.example/x]');

  // Pictures of the school's Moodle are fetched, with the token, by this page. Others would tell another site who reads this: they are links.
  assert.equal(clean(el('img', { src: `${FILES}/abra.png`, alt: 'Egy ábra', width: '420', height: '9999999', onerror: 'steal()', srcset: 'https://rossz.example/x 2x' })), `{picture ${FILES}/abra.png alt=Egy ábra width=420}`);
  assert.equal(clean(el('img', { src: 'https://rossz.example/pixel.gif' }), el('img', { src: 'https://mas.example/kep.jpg', alt: 'Térkép' })), '[out https://rossz.example/pixel.gif | Kép megnyitása][out https://mas.example/kep.jpg | Térkép]');
  assert.equal(clean(el('a', { href: 'https://mas.example/' }, el('img', { src: 'https://mas.example/kep.jpg', alt: 'Térkép' }))), '[out https://mas.example/ | Térkép]');
  assert.equal(clean(el('img', { src: `${SITE}/theme/image.php/boost/core/1/s/smiley`, alt: 'mosoly' }), el('img', { src: 'javascript:steal()' }), el('img', {})), 'mosoly');
  assert.equal(clean(el('img', { src: 'data:image/png;base64,AAAA' }), el('img', { src: 'data:text/html,x', alt: '' })), '{picture data:image/png;base64,AAAA}');

  // Videos and frames.
  assert.equal(clean(el('video', { controls: '', poster: 'https://rossz.example/x', autoplay: '' }, el('source', { src: `${SITE}/pluginfile.php/5/a/1.%20%C3%B3ra.mp4` }), 'nem megy')), `{video ${SITE}/pluginfile.php/5/a/1.%20%C3%B3ra.mp4 1. óra.mp4}`);
  assert.equal(clean(el('audio', { src: 'https://mas.example/hang.mp3' })), '(https://mas.example/hang.mp3 | Megnyitás új lapon)');
  assert.equal(clean(el('video', {}, el('a', { href: 'https://www.youtube.com/watch?v=abc' }, 'Videó'))), '[out https://www.youtube.com/watch?v=abc | Videó]');
  assert.equal(clean(el('iframe', { src: 'https://www.youtube-nocookie.com/embed/abc_1?rel=0' }), el('iframe', { srcdoc: '<script>steal()</script>' }), el('iframe', { src: 'javascript:steal()' })), '(https://www.youtube.com/watch?v=abc_1 | Beágyazott tartalom megnyitása)');
  assert.deepEqual(['https://player.vimeo.com/video/123?h=9', 'https://drive.google.com/file/d/x_1/preview', 'https://docs.google.com/presentation/d/e/2/embed?start=false', 'https://mas.example/embed/1'].map(openly), ['https://vimeo.com/123', 'https://drive.google.com/file/d/x_1/view', 'https://docs.google.com/presentation/d/e/2/embed?start=false', 'https://mas.example/embed/1']);

  // The files of a page activity are named without their folder's address.
  const files = [{ type: 'file', filename: 'két gyök.png', filepath: '/képek/', fileurl: `${FILES}/k/ket.png` }, { type: 'file', filename: 'index.html', filepath: '/', fileurl: `${FILES}/index.html` }];
  for (const name of ['képek/két gyök.png', 'k%C3%A9pek/k%C3%A9t%20gy%C3%B6k.png', './képek/két%20gyök.png?forcedownload=1']) assert.equal(whole([el('img', { src: name })], files).parts.join(''), `{picture ${FILES}/k/ket.png}`, name);
  assert.equal(whole([el('img', { src: '100%.png' })], files).parts.join(''), ''); // not even a proper address

  // A text without anything to read or to look at is none.
  assert.deepEqual([[el('p', {}, ' \u00a0', el('br'))], [el('script', {}, 'x')], [el('p', {}, 'a')], [el('img', { src: `${FILES}/a.png` })], [el('iframe', { src: 'https://mas.example' })]].map((kids) => whole(kids).empty), [true, true, false, false, false]);

  // What an address of this Moodle leads to.
  const at = (path) => placeOf(`${SITE}/${path}`, SITE);
  assert.deepEqual(at('course/view.php?id=3#section-2'), { courseid: 3 });
  assert.deepEqual(at('grade/report/user/index.php?id=3'), { courseid: 3, grades: true });
  assert.deepEqual(at('mod/assign/view.php?id=103&action=view'), { type: 'assign', cmid: 103 });
  assert.deepEqual([at('mod/forum/discuss.php?d=12'), at('mod/forum/discuss.php?d=12#p1234567'), at('mod/forum/discuss.php?d=12&parent=41'), at('mod/forum/discuss.php?d=12#top')], [{ type: 'forum', discussion: 12 }, { type: 'forum', discussion: 12, post: 1234567 }, { type: 'forum', discussion: 12, post: 41 }, { type: 'forum', discussion: 12 }]);
  for (const other of ['course/view.php?id=1', 'course/view.php', 'mod/assign/view.php', 'mod/assign/index.php?id=3', 'my/', 'xcourse/view.php?id=3', 'mod/forum/discuss.php']) assert.equal(at(other), null, other);
  assert.equal(placeOf('https://mas.example/moodle/course/view.php?id=3', SITE), null);

  // What the user types is only ever text.
  assert.equal(fromPlain('\n \nSzia!\nEz <b>nem</b> kövér & "jó".\n\n\nÜdv,\r\nAnna  '), '<p>Szia!<br>Ez &lt;b&gt;nem&lt;/b&gt; kövér &amp; &quot;jó&quot;.</p><p>Üdv,<br>Anna</p>');
  assert.equal(fromPlain(' \n '), '');
}

// ---- An answer that is being put together ------------------------------------------------------------
{
  const { rulesOf, limits, why, create, problem, plan, isAsPicked, desk } = globalThis.BMEdit;
  const { toPlain, fromPlain } = globalThis.BMRich;
  const config = (plugin, name, value, subtype = 'assignsubmission') => ({ plugin, subtype, name, value });
  const FILES = [config('file', 'enabled', '1'), config('file', 'maxfilesubmissions', '3'), config('file', 'maxsubmissionsizebytes', '10485760'), config('file', 'filetypeslist', '.pdf, .jpg;.png')];
  const TEXT = [config('onlinetext', 'enabled', '1'), config('onlinetext', 'wordlimit', '5'), config('onlinetext', 'wordlimitenabled', '0')];
  const NOTES = [config('comments', 'enabled', '1'), config('comments', 'enabled', '1', 'assignfeedback'), config('editpdf', 'enabled', '1', 'assignfeedback')];
  const both = { id: 1, configs: [...FILES, ...TEXT, ...NOTES] };
  const onlyFiles = { id: 1, configs: [...FILES, config('onlinetext', 'enabled', '0')] };
  const onlyText = { id: 1, configs: [config('file', 'enabled', '0'), ...TEXT] };
  const old = (filename, more) => ({ filename, filepath: '/', filesize: 10, timemodified: 5, fileurl: `https://moodle.example/${filename}`, ...more });
  const fresh = (name, size = 10) => ({ name, size, type: '' });
  const has = (files = [], text = '') => ({ files, text });
  const clean = (html) => html.replace(/<[^>]*>/g, ' ').replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&nbsp;', ' ').replaceAll('&quot;', '"').replaceAll('&amp;', '&').replace(/[ \n]+/g, ' ').trim();
  const start = (answer) => create(answer, clean);
  const names = (edit) => edit.kept.map(({ name }) => name);

  // ---- a text that has nothing but lines in it can be written on here; from any other something would get lost
  assert.equal(toPlain('<p>Első &amp; más<br>második</p>\n<p>harmadik &lt; 3&nbsp;</p>', clean), 'Első & más\nmásodik\n\nharmadik < 3');
  for (const plain of ['', 'egy sor', 'egy\nkettő\n\nhárom <b> & "négy"']) assert.equal(toPlain(fromPlain(plain), clean), plain);
  assert.equal(toPlain('csak így<br />magában', clean), 'csak így\nmagában');
  // HTML makes one space of several. In a program they mean something, also in its first line.
  const program = '    for i in range(3):\n        print(i,   "x")\n\n    # vége';
  assert.equal(fromPlain(program), '<p>&nbsp;&nbsp;&nbsp;&nbsp;for i in range(3):<br>&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;print(i,&nbsp;&nbsp; &quot;x&quot;)</p><p>&nbsp;&nbsp;&nbsp;&nbsp;# vége</p>');
  assert.equal(toPlain(fromPlain(program), clean), program);
  assert.equal(toPlain(fromPlain('if a:\n\tb  \n \t\nc\n'), clean), 'if a:\n    b\n\nc'); // a tab is four of them, and those at the end of a line are nothing
  assert.equal(toPlain('<p>egy&nbsp;kettő&#160;három\u00a0négy</p><p>&nbsp;</p><p>öt</p>', clean), 'egy kettő három négy\n\nöt');
  assert.equal(toPlain('<p>egy\nsor</p>', (text) => text), 'egy sor'); // in HTML the end of a line is only a space
  for (const html of ['<p><b>vastag</b></p>', '<p style="text-align:center">közép</p>', '<p><img src="a.png"></p>', '<ul><li>egy</li></ul>', '<p>a</p><!-- b -->', '<pre>a</pre>', '<br class="x">']) assert.equal(toPlain(html, clean), null, html);

  // ---- what the teacher allows
  assert.deepEqual(rulesOf(both), { files: true, text: true, maxFiles: 3, maxBytes: 10485760, types: ['.pdf', '.jpg', '.png'], maxWords: 0, onSiteOnly: false });
  assert.equal(limits(both), 'Legfeljebb 3 fájl, fájlonként 10 MB, .pdf, .jpg, .png');
  assert.equal(limits(onlyText), '');
  assert.deepEqual([rulesOf({}).files, rulesOf({}).text, limits({})], [false, false, '']);
  const session = { uploadfiles: true };
  const all = () => true;
  const reason = (a, answer = has(), who = session, can = all) => why(a, answer, who, can, clean);
  assert.equal(reason(both), null);
  assert.match(reason({ configs: NOTES }), /nem az alkalmazásban/);
  assert.match(reason({ ...both, timelimit: 3600 }), /csak a weboldalon/); // there the time begins to run when the user begins
  assert.match(reason({ configs: [...both.configs, config('onenote', 'enabled', '1')] }), /csak a weboldalon/);
  assert.match(reason(both, has(), session, (name) => name !== 'mod_assign_save_submission'), /nem engedi/);
  assert.match(reason(both, has(), { uploadfiles: false }), /nem engedi/);
  assert.equal(reason(onlyText, has(), { uploadfiles: false }), null);
  assert.match(reason(both, has([], '<p><img src="a.png"></p>')), /szöveg is tartozik/);
  assert.equal(reason(both, has([], '<p>Csak ennyi.</p>')), null);
  assert.equal(reason(onlyFiles, has([], '<p><img src="a.png"></p>')), null); // Moodle does not touch it
  assert.match(reason(both, has([old('a.txt', { filepath: '/mappa/' })])), /mappák is vannak/);

  // ---- putting it together
  let edit = start(has([old('regi.pdf')]));
  assert.deepEqual([edit.changed, names(edit), edit.text], [false, ['regi.pdf'], '']);
  edit.add([fresh('uj.pdf')]);
  assert.deepEqual([edit.changed, names(edit), edit.items.map(({ added }) => added)], [true, ['regi.pdf', 'uj.pdf'], [false, true]]);
  edit.toggle(edit.items[0]); // one that is in Moodle is only marked, and can be brought back
  assert.deepEqual([names(edit), edit.items.length], [['uj.pdf'], 2]);
  edit.toggle(edit.items[0]);
  edit.toggle(edit.items[1]); // a picked one is just gone
  assert.deepEqual([edit.changed, names(edit), edit.items.length], [false, ['regi.pdf'], 1]);
  edit.write('  \n');
  assert.equal(edit.changed, false);
  edit.write('Megoldás');
  assert.equal(edit.changed, true);
  // An iPhone calls every photo image.jpg, and writes accents as two characters.
  edit = start(has([old('image.jpg')]));
  edit.add([fresh('image.jpg'), fresh('image.jpg'), fresh('a\u0301bra.pdf'), fresh('dolgozat.pdf'), fresh('dolgozat.pdf')]);
  assert.deepEqual(names(edit), ['image.jpg', 'image-2.jpg', 'image-3.jpg', 'ábra.pdf', 'dolgozat.pdf', 'dolgozat.pdf']);
  // .jpg and .jpeg are the same thing, but Moodle takes only the one that the teacher wrote down.
  edit = start(has());
  edit.add([fresh('IMG_1.jpeg'), fresh('IMG_2.JPG'), fresh('a.jpeg.pdf')], { allowed: ['.pdf', '.jpg'] });
  edit.add([fresh('b.jpg')], { allowed: ['.JPEG'] });
  edit.add([fresh('c.jpeg')], { allowed: ['.png'] });
  edit.add([fresh('image.jpg')], { named: () => 'foto_1.jpg' });
  assert.deepEqual(names(edit), ['IMG_1.jpg', 'IMG_2.JPG', 'a.jpeg.pdf', 'b.jpeg', 'c.jpeg', 'foto_1.jpg']);

  // ---- what stands in the way
  const wrong = (a, answer, files = [], text = '') => { const one = start(answer); one.add(files); if (text) one.write(text); return problem(a, one); };
  assert.equal(wrong(both, has(), [fresh('a.pdf')]), null);
  assert.equal(wrong(both, has(), [], 'Szöveg'), null);
  assert.equal(wrong(both, has()), 'Adj hozzá legalább egy fájlt.');
  assert.equal(wrong(onlyText, has()), 'Írd be a megoldásod.');
  assert.equal(wrong(both, has([old('1.pdf'), old('2.pdf')]), [fresh('3.pdf'), fresh('4.pdf')]), 'Legfeljebb 3 fájlt adhatsz be.');
  assert.equal(wrong(both, has([old('1.pdf')]), [fresh('1.pdf')]), 'Két fájlnak ugyanaz a neve: 1.pdf');
  assert.equal(wrong(both, has([old('nagy.pdf', { filesize: 99999999 })]), [fresh('1.pdf', 20971520)]), 'Túl nagy fájl: 1.pdf (legfeljebb 10 MB)');
  assert.equal(wrong(both, has([old('regi.zip')]), [fresh('A.PDF')]), null);
  assert.equal(wrong(both, has(), [fresh('a.exe')]), 'Nem megengedett fájltípus: a.exe (megengedett: .pdf, .jpg, .png)');
  assert.equal(wrong({ configs: [FILES[0], config('file', 'filetypeslist', 'document,.zip')] }, has(), [fresh('a.exe')]), null); // what "document" is, only the school's Moodle knows
  const short = { configs: [...onlyText.configs.slice(0, 3), config('onlinetext', 'wordlimitenabled', '1')] };
  assert.equal(rulesOf(short).maxWords, 5);
  assert.equal(wrong(short, has(), [], 'egy kettő – három\nnégy, öt'), null);
  assert.equal(wrong(short, has(), [], 'egy kettő három négy öt hat'), 'Legfeljebb 5 szót írhatsz, ez most 6.');

  // ---- somebody went on with it elsewhere meanwhile: what the user did here is put on top of what Moodle has now
  edit = start(has([old('egy.pdf'), old('ketto.pdf')]));
  assert.equal(edit.rebase(has([old('egy.pdf'), old('ketto.pdf')])), false);
  assert.equal(edit.rebase(has([old('egy.pdf'), old('ketto.pdf'), old('harom.pdf')])), true);
  assert.deepEqual([edit.moved, edit.changed, names(edit)], [false, false, ['egy.pdf', 'ketto.pdf', 'harom.pdf']]); // nothing of the user's own: nothing to say
  edit.toggle(edit.items[0]);
  edit.toggle(edit.items[1]);
  edit.add([fresh('uj.pdf')]);
  assert.equal(edit.rebase(has([old('egy.pdf'), old('ketto.pdf', { timemodified: 9 }), old('negy.pdf')])), true);
  assert.deepEqual([edit.moved, names(edit)], [true, ['ketto.pdf', 'negy.pdf', 'uj.pdf']]); // a newer version of what was taken out is another file
  // The text: untouched it follows Moodle, one that was changed here stays, and two different ones both stay.
  edit = start(has([], '<p>egy</p>'));
  edit.rebase(has([], '<p>kettő</p>'));
  assert.deepEqual([edit.text, edit.changed, edit.moved], ['kettő', false, false]);
  edit.write('kettő és fél');
  edit.rebase(has([old('a.pdf')], '<p>kettő</p>'));
  assert.deepEqual([edit.text, edit.moved], ['kettő és fél', true]);
  edit.rebase(has([old('a.pdf')], '<p>három</p>'));
  assert.equal(edit.text, 'három\n\nkettő és fél');
  edit = start(has());
  edit.write('ugyanaz');
  edit.rebase(has([], '<p>ugyanaz</p>')); // it was this very text that arrived
  assert.deepEqual([edit.text, edit.changed, edit.moved], ['ugyanaz', false, false]);
  edit = start(has());
  edit.write('az enyém');
  edit.rebase(has([], '<p><img src="a.png"></p>')); // one that cannot be shown here does not take away what was written
  assert.deepEqual([edit.text, edit.moved], ['az enyém', true]);
  // Whoever has emptied the field has not seen what somebody else wrote since. Once they have, it is theirs to take out.
  edit = start(has([], '<p>közös</p>'));
  edit.write('');
  edit.add([fresh('kesz.pdf')]);
  assert.equal(edit.rebase(has([], '<p>a társamé</p>')), true);
  assert.deepEqual([edit.text, edit.moved], ['a társamé', true]);
  edit.write('');
  edit.rebase(has([old('meg.pdf')], '<p>a társamé</p>'));
  assert.deepEqual([edit.text, names(edit)], ['', ['meg.pdf', 'kesz.pdf']]);
  // What stands in the user's text already does not come before it once more.
  edit = start(has());
  edit.write('Első. Második.');
  edit.rebase(has([], '<p>Első.</p>'));
  assert.equal(edit.text, 'Első. Második.');

  // ---- what is sent
  const sends = (a, answer, act) => { const one = start(answer); act(one); const { files, empty, html } = plan(a, one); return [files?.map(({ name }) => name), empty, html]; };
  const words = '<p>Megoldás &lt;1&gt;<br>és még</p>';
  assert.deepEqual(sends(both, has(), (one) => one.add([fresh('a.pdf')])), [['a.pdf'], false, '']);
  assert.deepEqual(sends(both, has(), (one) => one.write('Megoldás <1>\nés még')), [[], false, words]);
  assert.deepEqual(sends(onlyText, has(), (one) => one.write('Megoldás <1>\nés még')), [undefined, false, words]);
  assert.deepEqual(sends(onlyFiles, has([old('a.pdf')]), (one) => one.add([fresh('b.pdf')])), [['a.pdf', 'b.pdf'], false, undefined]); // Moodle replaces all files at once
  // Files that stay as they are need not travel again. But without a text Moodle would take such an answer for an empty one.
  assert.deepEqual(sends(both, has([old('a.pdf')]), (one) => one.write('Új')), [[], false, '<p>Új</p>']);
  assert.deepEqual(sends(both, has([old('a.pdf')], '<p>Volt</p>'), (one) => one.write('')), [['a.pdf'], false, '']);
  // A text that stays goes back just as it came.
  assert.deepEqual(sends(both, has([], '<p>Volt<br />így</p>'), (one) => one.add([fresh('a.pdf')])), [['a.pdf'], false, '<p>Volt<br />így</p>']);
  // All files are taken out: that takes an empty place for them. Sending none would leave them where they are.
  assert.deepEqual(sends(both, has([old('a.pdf')]), (one) => { one.toggle(one.items[0]); one.write('Inkább így'); }), [[], true, '<p>Inkább így</p>']);

  // A file that was changed after it was picked: Chrome and Safari do not read it any more. Firefox does, but announces the old length,
  // and then the server waits for the rest or gets one that is cut.
  const picked = (blob, size) => isAsPicked({ file: blob, size });
  assert.deepEqual([await picked(new Blob(['abc']), 3), await picked(new Blob([]), 0), await picked(new Blob(['x'.repeat(300000)]), 300000)], [true, true, true]);
  assert.equal(await picked(new Blob(['abc']), 0), true); // the app on a phone that a file comes from does not always say how long it is
  assert.deepEqual([await picked(new Blob(['longer']), 3), await picked(new Blob(['a']), 3), await picked(new Blob([]), 3)], [false, false, false]);
  assert.equal(await picked({ stream: () => new ReadableStream({ start(c) { c.enqueue(new Uint8Array(2)); c.error(new Error('NotReadableError')); } }) }, 2), false);

  // ---- whether it got there, when the connection broke while it was being saved
  edit = start(has([old('regi.pdf')]));
  edit.add([fresh('uj.pdf', 20)]);
  edit.write('Szöveg');
  assert.equal(edit.hasArrived(has([old('regi.pdf'), old('uj.pdf', { filesize: 20 })], '<p>Szöveg</p>')), false); // nothing was sent yet
  edit.sent = { files: [['regi.pdf', 10], ['uj.pdf', 20]], html: '<p>Szöveg</p>', text: edit.text };
  assert.equal(edit.hasArrived(edit.base), false);
  assert.equal(edit.hasArrived(has([old('uj.pdf', { filesize: 20, timemodified: 9 }), old('regi.pdf', { timemodified: 9 })], '<div><p>Szöveg</p></div>')), true);
  assert.equal(edit.hasArrived(has([old('uj.pdf', { filesize: 21 }), old('regi.pdf')], '<p>Szöveg</p>')), false);
  assert.equal(edit.hasArrived(has([old('uj.pdf', { filesize: 20 }), old('regi.pdf')], '')), false);
  assert.deepEqual(edit.lacking(has([old('regi.pdf')])), ['uj.pdf']);
  // The user has gone on since: then it is not all there. What did get there does not go twice.
  edit.add([fresh('meg.pdf')]);
  const later = has([old('regi.pdf', { timemodified: 9 }), old('uj.pdf', { filesize: 20, timemodified: 9 })], '<p>Szöveg</p>');
  assert.equal(edit.hasArrived(later), false);
  edit.rebase(later);
  assert.deepEqual([names(edit), edit.items.map(({ added }) => added), edit.text], [['regi.pdf', 'uj.pdf', 'meg.pdf'], [false, false, true], 'Szöveg']);
  // The same name and size again, in place of the one that was there: only its time tells that it is another file.
  edit = start(has([old('a.pdf')]));
  edit.toggle(edit.items[0]);
  edit.add([fresh('a.pdf')]);
  edit.sent = { files: [['a.pdf', 10]], html: '', text: '' };
  assert.deepEqual([edit.hasArrived(has([old('a.pdf')])), edit.hasArrived(has([old('a.pdf', { timemodified: 9 })]))], [false, true]);
  // It got there, but the user has gone on since: that is their own work and no surprise, and what they took out meanwhile stays out.
  edit = start(has([old('regi.pdf')]));
  edit.add([fresh('uj.pdf', 20), fresh('megse.pdf', 30)]);
  edit.write('Első. Harmadik.');
  edit.moved = true; // that was before, and they have agreed to it
  edit.sent = { files: [['regi.pdf', 10], ['uj.pdf', 20], ['megse.pdf', 30]], html: '<p>Első. Harmadik.</p>', text: edit.text };
  edit.write('Első. Második. Harmadik.');
  edit.toggle(edit.items[2]);
  edit.toggle(edit.items[0]);
  edit.add([fresh('meg.pdf')]);
  const arrived = has([old('regi.pdf', { timemodified: 9 }), old('uj.pdf', { filesize: 20, timemodified: 9 }), old('megse.pdf', { filesize: 30, timemodified: 9 })], '<p>Első. Harmadik.</p>');
  assert.deepEqual([edit.isSent(edit.base), edit.isSent(arrived), edit.isSent(has(arrived.files, '<p>Másé</p>')), edit.hasArrived(arrived)], [false, true, false, false]);
  assert.equal(edit.rebase(arrived), true);
  assert.deepEqual([edit.text, names(edit), edit.items.length, edit.moved, edit.changed], ['Első. Második. Harmadik.', ['uj.pdf', 'meg.pdf'], 4, false, true]);
  edit.rebase(has(arrived.files, '<p>Másé</p>')); // and then somebody else
  assert.deepEqual([edit.text, names(edit), edit.moved], ['Másé\n\nElső. Második. Harmadik.', ['uj.pdf', 'meg.pdf'], true]);
  // The field that was emptied after a lost answer stays empty.
  edit = start(has([], '<p>Volt</p>'));
  edit.sent = { files: [], html: '<p>Lett</p>', text: 'Lett' };
  edit.write('');
  edit.rebase(has([], '<p>Lett</p>'));
  assert.deepEqual([edit.text, edit.moved], ['', false]);

  // ---- what is written stays on the device until it is handed in
  const shelf = new Map();
  const store = { get: (key) => shelf.get(key) ?? null, set: (key, value) => shelf.set(key, JSON.parse(JSON.stringify(value))), remove: (key) => shelf.delete(key) };
  let mine = desk(store, 'anna', clean);
  mine.open(1, has());
  mine.write(1, 'Fél megoldás');
  assert.equal(mine.get(1).text, 'Fél megoldás');
  mine = desk(store, 'anna', clean); // the tab was closed
  assert.equal(mine.get(1), undefined);
  assert.deepEqual([mine.open(1, has()).text, mine.get(1).changed, mine.get(1).moved], ['Fél megoldás', true, false]);
  assert.equal(desk(store, 'anna', clean).open(2, has()).text, ''); // another assignment
  assert.deepEqual([desk(store, 'anna', clean).open(1, has([], '<p>Máshol írtam</p>')).text], ['Máshol írtam\n\nFél megoldás']);
  mine.write(1, '');
  assert.equal(shelf.size, 0);
  mine.write(1, 'Kész megoldás');
  assert.equal(mine.isEmpty(), false);
  mine.close(1);
  assert.deepEqual([shelf.size, mine.get(1), mine.isEmpty()], [0, undefined, true]);
  mine.open(1, has());
  mine.write(1, 'Régi');
  for (const one of Object.values(shelf.get('bm.writing'))) one.at -= 31 * 86400000;
  assert.equal(desk(store, 'anna', clean).open(1, has()).text, ''); // after a month it is no use any more
  mine.write(1, 'Titok');
  assert.equal(desk(store, 'bence', clean).open(1, has()).text, ''); // somebody else finds nothing
  assert.equal(shelf.size, 0); // and it does not stay either
  // The tab was gone before it was known that the text got there: then nothing is left to be kept.
  mine = desk(store, 'anna', clean);
  mine.open(1, has());
  mine.write(1, 'Beadott szöveg');
  mine = desk(store, 'anna', clean);
  assert.deepEqual([mine.open(1, has([], '<p>Beadott szöveg</p>')).changed, mine.isEmpty(), shelf.size], [false, true, 0]);
  // An older answer of Moodle, for want of a new one, does not push aside what is known better. Nor does any while the user hands in.
  mine = desk({ get: () => null, set() {}, remove() {} }, 'anna', clean);
  mine.open(3, has([old('uj.pdf')]));
  assert.deepEqual(names(mine.open(3, has(), false)), ['uj.pdf']);
  mine.get(3).work = {};
  assert.deepEqual(names(mine.open(3, has())), ['uj.pdf']);
  // It was saved after all, although nobody could tell at the time: nothing is left to be done.
  mine.get(3).work = null;
  Object.assign(mine.get(3), { trouble: 'Nem biztos', sent: { files: [['uj.pdf', 10], ['a.pdf', 10]], html: '', text: '' } });
  mine.get(3).add([fresh('a.pdf')]);
  assert.deepEqual([mine.open(3, has([old('uj.pdf')])).trouble, mine.get(3).changed], ['Nem biztos', true]);
  assert.deepEqual([mine.open(3, has([old('uj.pdf'), old('a.pdf')])).trouble, mine.get(3).changed, names(mine.get(3))], ['', false, ['uj.pdf', 'a.pdf']]);
  mine.get(3).work = {};
  // What would be lost with the tab: work on its way, files that are only picked, and a text on a device that keeps nothing.
  assert.equal(mine.atRisk(), true);
  mine.get(3).work = null;
  assert.equal(mine.atRisk(), false);
  mine.write(3, 'Szöveg');
  assert.equal(mine.atRisk(), true);
  mine = desk(store, 'anna', clean);
  mine.open(3, has());
  mine.write(3, 'Szöveg');
  assert.equal(mine.atRisk(), false);
  mine.get(3).add([fresh('a.pdf')]);
  assert.equal(mine.atRisk(), true);

  // ---- and so does what the user writes to others, until it is sent
  shelf.clear();
  mine = desk(store, 'anna', clean);
  assert.deepEqual([mine.note('post-5'), mine.isEmpty()], ['', true]);
  mine.jot('post-5', 'Szerintem');
  mine.jot('post-6', 'Igen');
  assert.deepEqual([mine.note('post-5'), mine.isEmpty(), mine.atRisk()], ['Szerintem', false, false]);
  mine = desk(store, 'anna', clean); // the tab was closed
  assert.deepEqual([mine.note('post-5'), mine.note('post-6'), mine.note('post-7'), mine.isEmpty()], ['Szerintem', 'Igen', '', false]);
  mine.jot('post-5', '');
  mine.jot('post-6', '  \n');
  assert.deepEqual([mine.note('post-5'), mine.isEmpty(), shelf.size], ['', true, 0]);
  mine.jot('post-5', 'Titok');
  assert.equal(desk(store, 'bence', clean).note('post-5'), ''); // somebody else finds nothing
  assert.equal(shelf.size, 0);
  mine = desk({ get: () => null, set() {}, remove() {} }, 'anna', clean); // a device that keeps nothing
  mine.jot('post-5', 'Szerintem');
  assert.deepEqual([mine.note('post-5'), mine.isEmpty(), mine.atRisk()], ['Szerintem', false, true]);
}

// ---- Words for days and times ------------------------------------------------------------------------
{
  const D = globalThis.BMDates;
  const at = (y, m, d, h = 12, min = 0) => Math.floor(new Date(y, m - 1, d, h, min) / 1000);
  const say = (t, options) => new Intl.DateTimeFormat('hu-HU', options).format(new Date(t * 1000)); // Node's own names of months and days
  const big = (text) => text.charAt(0).toUpperCase() + text.slice(1);
  const now = at(2026, 12, 10, 10, 30); // a Thursday
  const names = { month: 'long', day: 'numeric' };
  const short = { month: 'short', day: 'numeric' };
  assert.deepEqual([[10, 0], [11, 1], [9, 23]].map(([d, h]) => D.day(at(2026, 12, d, h), now)), ['Ma', 'Holnap', 'Tegnap']);
  assert.equal(D.day(at(2026, 12, 14), now), big(say(at(2026, 12, 14), { weekday: 'long' }))); // Hétfő
  assert.equal(D.day(at(2026, 12, 17), now), big(say(at(2026, 12, 17), names))); // a week later it could be another Thursday
  assert.equal(D.day(at(2026, 12, 8), now), big(say(at(2026, 12, 8), names)));
  assert.equal(D.day(at(2027, 1, 20), now), say(at(2027, 1, 20), { ...names, year: 'numeric' }));
  assert.deepEqual([D.shortDay(at(2026, 12, 11), now), D.shortDay(at(2026, 12, 22), now)], ['Holnap', big(say(at(2026, 12, 22), short))]);
  assert.deepEqual([D.listDay(at(2026, 9, 22), now), D.listDay(at(2025, 11, 3), now)], [big(say(at(2026, 9, 22), short)), say(at(2025, 11, 3), { ...short, year: 'numeric' })]);
  assert.deepEqual([D.longDay(at(2026, 12, 11), now), D.longDay(at(2026, 12, 25), now)], [`Holnap, ${say(at(2026, 12, 11), names)}`, big(say(at(2026, 12, 25), names))]);
  assert.equal(D.month(2026, 12), say(at(2026, 12, 1), { year: 'numeric', month: 'long' }));
  const side = (t) => { const s = D.dueSide(t, now); return [s.main, s.small, s.late ? 'late' : s.soon ? 'soon' : '']; };
  assert.deepEqual(side(at(2026, 12, 10, 8)), ['Ma lejárt', D.time(at(2026, 12, 10, 8)), 'late']);
  assert.deepEqual(side(at(2026, 12, 9, 23, 59)), ['Tegnap lejárt', '23:59', 'late']);
  assert.deepEqual(side(at(2026, 12, 8, 23, 59)), ['2 napja lejárt', say(at(2026, 12, 8), short), 'late']);
  assert.deepEqual(side(at(2025, 12, 10, 12)), ['365 napja lejárt', say(at(2025, 12, 10), { ...short, year: 'numeric' }), 'late']);
  assert.deepEqual(side(at(2026, 12, 10, 20)), ['Ma', '20:00', 'soon']);
  assert.deepEqual(side(at(2026, 12, 11, 10)), ['Holnap', '10:00', 'soon']);
  assert.deepEqual(side(at(2026, 12, 11, 20)), ['Holnap', '20:00', '']);
  assert.deepEqual(side(at(2026, 12, 14, 10, 15)), [big(say(at(2026, 12, 14), { weekday: 'long' })), '10:15', '']);
  assert.deepEqual([30, 60 * 5, 3600 * 3 + 59].map((s) => D.ago(now - s, now)), ['most', '5 perce', '3 órája']);
  assert.equal(D.ago(now - 86400, now), 'Tegnap');
  assert.deepEqual([7 * 86400 + 3600, 2 * 86400 + 3 * 3600, 86400 + 60, 3 * 3600 + 5 * 60, 3 * 3600, 5 * 60, 0].map(D.span), ['7 nap', '2 nap 3 óra', '1 nap', '3 óra 5 perc', '3 óra', '5 perc', '0 perc']);
  // The night with 23 hours, and the one with 25: the next day is still tomorrow.
  assert.equal(new Date(2026, 2, 29, 12).getTime() - new Date(2026, 2, 28, 12).getTime(), 23 * 3600000, 'the time zone of the test');
  assert.deepEqual([D.daysTo(at(2026, 3, 29, 0, 30), at(2026, 3, 28, 23)), D.daysTo(at(2026, 3, 30, 0), at(2026, 3, 28, 1)), D.daysTo(at(2026, 10, 26, 0), at(2026, 10, 25, 0)), D.daysTo(at(2026, 10, 24, 23), at(2026, 10, 26, 0))], [1, 2, 1, -2]);
}

// ---- What the answers mean: calendar, grades, forums -------------------------------------------------
{
  const { eventOf, onDay, gradesOf, totalsOf, threadOf, hasPosted, questions } = globalThis.BMApi;
  const site = 'https://moodle.example';
  const event = { id: 7, name: '1. dolgozat esedékes', activityname: '1. dolgozat', modulename: 'assign', eventtype: 'due', timesort: 100, timestart: 90, url: `${site}/mod/assign/view.php?id=12`, course: { id: 3, fullname: 'Matek &amp; más' } };
  const clean = (text) => text.replaceAll('&amp;', '&');
  assert.deepEqual(eventOf(event, clean), { id: 7, name: '1. dolgozat', time: 100, type: 'assign', opens: false, own: true, courseid: 3, course: 'Matek & más', url: event.url, cmid: 12 });
  // The user's own note in the calendar has no course and no activity. The front page of the site is no course either.
  assert.deepEqual(eventOf({ id: 8, name: 'Fogorvos', timestart: 90, eventtype: 'user', viewurl: `${site}/calendar/view.php?view=day&id=5`, course: { id: 1, fullname: 'A suli' } }, clean),
    { id: 8, name: 'Fogorvos', time: 90, type: '', opens: false, own: false, courseid: 0, course: '', url: `${site}/calendar/view.php?view=day&id=5`, cmid: 0 });
  assert.deepEqual(['due', 'extension', 'gradingdue', 'close', undefined].map((eventtype) => eventOf({ eventtype, modulename: 'assign' }).own), [true, true, false, false, false]);
  assert.deepEqual([eventOf({ eventtype: 'open' }).opens, eventOf({ eventtype: 'meeting_start', modulename: 'zoom' }).opens, eventOf({ modulename: 'quiz', url: 'nonsense' }).cmid], [true, true, 0]);
  // The month comes in weeks of days, and what takes several days stands on each of them.
  const when = (m, d, h = 0, min = 0) => Date.UTC(2026, m - 1, d, h - 1, min) / 1000; // in Budapest, in winter
  const [late, early, trip, midnight] = [{ id: 2, timestart: when(12, 2, 23, 59) }, { id: 1, timestart: when(12, 2, 8), timesort: when(12, 2, 8) }, { id: 3, timestart: when(12, 8, 9), timeduration: 86400 }, { id: 4, timestart: when(12, 11) }];
  const december = { weeks: [{ days: [{ mday: 1, events: [] }, { mday: 2, events: [late, early] }] }, { days: [{ mday: 8, events: [trip] }, { mday: 9, events: [trip] }, { mday: 11, events: [midnight] }] }] };
  const january = { weeks: [{ days: [{ mday: 1, events: [{ id: 5, timestart: when(13, 1) }] }] }] };
  const on = (m, d, answers = [december, january]) => onDay(answers, new Date(2026, m - 1, d, 12)).map(({ id }) => id);
  assert.deepEqual([[12, 1], [12, 2], [12, 3], [12, 8], [12, 9], [12, 10], [12, 11], [12, 31], [13, 1]].map(([m, d]) => on(m, d)), [[], [1, 2], [], [3], [3], [], [4], [], [5]]);
  assert.deepEqual([on(12, 2, []), on(12, 2, [null, {}, december])], [[], [1, 2]]);
  // On a device in another time zone the day has to go with the time beside it: midnight in Budapest is 23:00 of the day before in London, and 8:00 in Tokyo.
  process.env.TZ = 'Europe/London';
  assert.deepEqual([[12, 2], [12, 10], [12, 11], [12, 31], [13, 1]].map(([m, d]) => on(m, d)), [[1, 2], [4], [], [5], []]);
  process.env.TZ = 'Asia/Tokyo';
  assert.deepEqual([[12, 2], [12, 3], [12, 11], [13, 1]].map(([m, d]) => on(m, d)), [[1], [2], [4], [5]]);
  process.env.TZ = 'Europe/Budapest';

  // The totals of a course and of its categories stand apart from what was graded. "-" is no grade.
  const items = [
    { itemtype: 'mod', itemname: 'Első', gradeformatted: '5,00', rangeformatted: '1&ndash;5', feedback: '<p>Szép</p>' }, { itemtype: 'mod', itemname: 'Második', gradeformatted: '-', rangeformatted: '1&ndash;5' },
    { itemtype: 'category', itemname: '', gradeformatted: '4,80' }, { itemtype: 'course', itemname: '', gradeformatted: '4,50', percentageformatted: '90,00 %' }
  ];
  const { total, rows } = gradesOf({ usergrades: [{ gradeitems: items }] }, (text) => text.replaceAll('&ndash;', '–').replace(/<[^>]+>/g, ''));
  assert.deepEqual([total.name, total.grade, total.percentage], ['Kurzus összesen', '4,50', '90,00 %']);
  assert.deepEqual(rows.map((row) => [row.name, row.grade, row.range, row.feedback]), [['Első', '5,00', '1–5', 'Szép'], ['Második', '', '1–5', '']]);
  // Where the total is hidden from the user, a category has to do; nothing at all is nothing.
  assert.equal(gradesOf({ usergrades: [{ gradeitems: items.slice(0, 3) }] }, String).total.name, 'Kategória összesen');
  assert.deepEqual(gradesOf({ usergrades: [] }, String), { total: null, rows: [] });
  assert.deepEqual([...totalsOf({ grades: [{ courseid: 3, grade: '4,50' }, { courseid: 4, grade: '-' }, { courseid: 5, grade: '' }] }, String)], [[3, '4,50']]);

  // Each reply stands after what it answers, the older one first, with how deep it is. What was deleted leaves its replies behind.
  const post = (id, parentid, timecreated, more) => ({ id, parentid, timecreated, ...more });
  const thread = threadOf({ posts: [post(5, 2, 50), post(1, null, 10), post(4, 1, 40), post(2, 1, 20), post(6, 99, 60), post(3, 2, 30), post(7, 1, 25, { isdeleted: true }), post(8, 7, 26)] });
  assert.deepEqual(thread.map(({ post: { id }, depth }) => [id, depth]), [[1, 0], [2, 1], [3, 2], [5, 2], [4, 1], [8, 0], [6, 0]]);
  // Two that answer each other would go round for ever.
  assert.deepEqual(threadOf({ posts: [post(1, 2, 10), post(2, 1, 20)] }).map(({ post: { id } }) => id).sort(), [1, 2]);
  // In a forum of questions and answers the others' answers stay hidden for a while. Moodle does not say when those were written.
  assert.deepEqual(threadOf({ posts: [post(2, 1, null, { timemodified: 30 }), post(1, null, 10), post(3, 1, 20)] }).map(({ post: { id } }) => id), [1, 3, 2]);

  // Whether an answer got there although the connection was lost: Moodle lays the text out anew, so only its words count.
  const sent = { parentid: 1, userid: 7, text: 'Sziasztok!\n\nHolnap  jövök & hozom.' };
  const posted = (more) => hasPosted({ posts: [{ id: 9, parentid: 1, author: { id: 7 }, message: '<p>Sziasztok!</p>\n<p>Holnap jövök &amp; hozom.</p>', ...more }] }, sent, (text) => text.replace(/<[^>]+>/g, '').replaceAll('&amp;', '&'));
  assert.deepEqual([posted(), posted({ parentid: 2 }), posted({ author: { id: 8 } }), posted({ author: null }), posted({ message: '<p>Sziasztok!</p>' }), hasPosted({}, sent, String)], [true, false, false, false, false, false]);
  // Fifty topics at a time.
  assert.deepEqual([questions({ userid: 7 }).forum(3)[1].page, questions({ userid: 7 }).forum(3, 2)[1].page], [0, 2]);
}

// ---- What this device keeps for the times without a connection ---------------------------------------
{
  const { open } = globalThis.BMKeep;
  const DAY = 86400000;
  let clock = realNow();
  Date.now = () => clock;
  const settle = () => new Promise(setImmediate); // whatever is on its way
  /** The browser's database, as js/keep.js sees it. */
  const pretend = (rows = new Map()) => ({
    rows, all: async () => [...rows.values()], put: async (row) => { rows.set(row.key, row); }, remove: async (keys) => { keys.forEach((key) => rows.delete(key)); }, clear: async () => { rows.clear(); }
  });
  const ANNA = 'https://moodle.example 7';

  // What was answered is there again the next time, with the time when it was asked.
  const database = pretend();
  let kept = await open(database, ANNA);
  assert.deepEqual([kept.answers.size, kept.marks.size], [0, 0]);
  kept.save('courses {}', { at: clock, answer: [{ id: 3 }] });
  kept.save('contents {"courseid":3}', { at: clock - 60000, answer: ['one'] });
  kept.save('contents {"courseid":4}', { at: clock, answer: ['two'] });
  kept.drop('contents {"courseid":4}');
  await settle();
  kept.close();
  clock += DAY;
  kept = await open(database, ANNA);
  assert.deepEqual([...kept.answers], [['courses {}', { at: clock - DAY, answer: [{ id: 3 }] }], ['contents {"courseid":3}', { at: clock - DAY - 60000, answer: ['one'] }]]);

  // Somebody else on the same device, or the same number at another school, finds nothing, and it is gone.
  for (const other of ['https://moodle.example 8', 'https://other.example 7']) {
    const mixed = pretend(new Map(database.rows));
    mixed.rows.set('own', { key: 'own', who: other, at: clock, answer: 1 });
    assert.deepEqual([...(await open(mixed, other)).answers.keys()], ['own']);
    await settle();
    assert.deepEqual([...mixed.rows.keys()], ['own']);
  }

  // Signing out leaves nothing, also of an answer that comes after it, in this tab or in another one.
  let isHere = true;
  const beside = await open(database, ANNA, () => isHere);
  isHere = false;
  kept.save('grades', { at: clock, answer: 5 });
  await kept.clear();
  kept.save('grades', { at: clock, answer: 5 });
  kept.mark('grades');
  beside.save('grades', { at: clock, answer: 5 });
  beside.mark('');
  await settle();
  assert.equal(database.rows.size, 0);

  // Nothing is kept for ever. What is from tomorrow is from a clock that was wrong: it would count as new until then.
  const aged = pretend();
  kept = await open(aged, ANNA);
  for (const [key, at] of [['old', clock - 31 * DAY], ['older than a week', clock - 29 * DAY], ['tomorrow', clock + DAY]]) kept.save(key, { at, answer: key });
  await settle();
  assert.deepEqual([...(await open(aged, ANNA)).answers.keys()], ['older than a week']);
  await settle();
  assert.deepEqual([...aged.rows.keys()], ['older than a week']);

  // A database that is broken, full, or never answers does no harm.
  const no = async () => { throw new Error('no database'); };
  const thrown = () => { throw new Error('no database at all'); };
  const [realWait, waits] = [globalThis.setTimeout, []];
  globalThis.setTimeout = (run, ms, ...rest) => { waits.push(ms); return realWait(run, 0, ...rest); };
  for (const bad of [no, thrown, () => new Promise(() => {})]) {
    kept = await open({ all: bad, put: bad, remove: bad, clear: bad }, ANNA);
    assert.equal(kept.answers.size, 0);
    kept.save('courses {}', { at: clock, answer: 1 });
    kept.drop('courses {}');
    kept.mark('');
    kept.clear();
    await settle();
  }
  assert.ok(waits.every((ms) => ms <= 2000), 'the app does not wait long for it');
  globalThis.setTimeout = realWait;

  // ---- together with the memory
  const disk = pretend();
  const begin = async () => createMemory(await open(disk, ANNA));
  const [olds, sent] = [[], []];
  const ask = (memory, key, answer, more = {}) => memory.ask(key, async () => { sent.push(key); if (answer instanceof Error) throw answer; return answer; }, { onOld: (err, at) => olds.push([err?.message, at]), ...more });
  let memory = await begin();
  const first = clock;
  await ask(memory, 'courses {}', 'a');
  await ask(memory, 'contents {"courseid":3}', 'b');
  await settle();
  // The app is closed and opened again: what is new enough is not asked again.
  clock += 60000;
  memory = await begin();
  sent.length = 0;
  assert.deepEqual([memory.peek('courses {}'), await ask(memory, 'courses {}', 'later'), sent.length], [{ at: first, answer: 'a' }, 'a', 0]);
  // Hours later it is asked again. Without a connection the page says from when it is.
  clock += 7 * 3600000;
  memory = await begin();
  assert.deepEqual([await ask(memory, 'courses {}', offline), olds.splice(0)], ['a', [['no connection', first]]]);
  await assert.rejects(ask(memory, 'courses {}', offline, { must: true }), /no connection/);
  // What was to be asked again still is after the next start: a tick must not go away because the app was closed.
  await ask(memory, 'courses {}', 'c');
  await ask(memory, 'contents {"courseid":3}', 'not ticked');
  await ask(memory, 'contentsofall', 'd');
  clock += 1000;
  memory.expire('contents');
  await settle();
  clock += 1000;
  memory = await begin();
  sent.length = 0;
  assert.deepEqual([await ask(memory, 'courses {}', 'new'), await ask(memory, 'contents {"courseid":3}', 'ticked'), await ask(memory, 'contentsofall', 'new')], ['c', 'ticked', 'd']);
  assert.deepEqual(sent, ['contents {"courseid":3}']);
  await settle();
  // The answer that was asked for after that is a new one.
  memory = await begin();
  assert.equal(await ask(memory, 'contents {"courseid":3}', 'even newer'), 'ticked');
  clock += 1000;
  memory.expire();
  await settle();
  memory = await begin();
  assert.deepEqual([await ask(memory, 'courses {}', 'x'), await ask(memory, 'contentsofall', 'y')], ['x', 'y']);
  // One that was on its way at that moment does not know yet what was changed.
  let arrive;
  const slow = memory.ask('grades', () => new Promise((resolve) => { arrive = resolve; }));
  clock += 1000;
  memory.expire('grades');
  clock += 1000;
  arrive('before the change');
  assert.equal(await slow, 'before the change');
  await settle();
  memory = await begin();
  assert.equal(await ask(memory, 'grades', 'after it'), 'after it');
  // What is to be forgotten does not come back, not even when it was on its way.
  const late = memory.ask('overview', () => new Promise((resolve) => { arrive = resolve; }));
  memory.forget('overview');
  memory.forget('grades');
  arrive('numbers');
  assert.equal(await late, 'numbers');
  await settle();
  assert.deepEqual([[...disk.rows.keys()].filter((key) => /^(overview|grades)$/.test(key)), (await begin()).peek('grades')], [[], null]);
  // The questions about the deadlines and about the user's own entries have the day in them. Tomorrow the answers of today have to do.
  const { questions, keyOf } = globalThis.BMApi;
  const daily = () => ['events', 'ownEvents'].map((name) => keyOf(questions({ userid: 7 })[name]()));
  const today = daily();
  const realDate = globalThis.Date;
  globalThis.Date = class extends realDate { constructor(...args) { super(...(args.length ? args : [clock + DAY])); } static now() { return clock + DAY; } };
  assert.deepEqual(daily(), today);
  globalThis.Date = realDate;
  assert.notEqual(keyOf(questions({ userid: 7 }).contents(3)), keyOf(questions({ userid: 7 }).contents(4)));
  Date.now = realNow;
}

// ---- Moodle takes long ------------------------------------------------------------------------------
{
  let clock = realNow();
  Date.now = () => clock;
  const realWait = globalThis.setTimeout;
  let ring = [];
  globalThis.setTimeout = (run, ms, ...rest) => { ring.push([ms, () => run(...rest)]); return ring.length; };
  const memory = createMemory();
  const told = [];
  const onOld = (err, at, later) => told.push([err, at, later]);
  let arrive, fail;
  const ask = (more = {}) => memory.ask('courses', () => new Promise((resolve, reject) => { [arrive, fail] = [resolve, reject]; }), { onOld, ...more });
  const settle = () => new Promise(setImmediate);
  const state = async (promise) => { let is = 'waiting'; promise.then((answer) => { is = answer; }, (err) => { is = err.message; }); await settle(); return is; };
  // Where there is nothing older, one has to wait.
  const began = clock;
  const only = ask();
  assert.deepEqual([await state(only), ring.length], ['waiting', 0]);
  arrive('old');
  assert.equal(await only, 'old');
  // With an older answer nobody waits for long, and the page hears when the new one has come after all.
  clock += 10 * 60000;
  const patient = ask();
  const strict = ask({ must: true, age: 60000 });
  assert.deepEqual([await state(patient), ring.map(([ms]) => ms)], ['waiting', [4000]]);
  clock += 1000;
  const second = ask();
  assert.deepEqual(ring.map(([ms]) => ms), [4000, 3000], 'it is the same question');
  ring.splice(0).forEach(([, run]) => run());
  assert.deepEqual([await patient, await second, await state(strict)], ['old', 'old', 'waiting']);
  assert.deepEqual(told.map(([err, at]) => [err, at]), [[null, began], [null, began]]);
  arrive('new');
  assert.deepEqual([await told[0][2], await strict, await ask()], ['new', 'new', 'new']);
  // An answer in time: no word about it, and nothing keeps on waiting.
  told.length = 0;
  clock += 10 * 60000;
  const quick = ask();
  arrive('newest');
  assert.deepEqual([await quick, told.length], ['newest', 0]);
  // Whoever needs a new one hears of trouble, also when the question was somebody else's who is content with an older one.
  clock += 10 * 60000;
  const [content, needs] = [ask(), ask({ must: true, age: 60000 })];
  fail(offline);
  assert.deepEqual([await content, await state(needs), told.map(([err]) => err.message)], ['newest', 'no connection', ['no connection']]);
  globalThis.setTimeout = realWait;
  Date.now = realNow;
}

// ---- The copy of the app for the times without a connection -------------------------------------------
{
  const APP = 'https://app.example/app/';
  /** The service worker with a browser around it: what is online, what it has kept, and what it was asked. */
  function worker({ online, caches: boxes = new Map() }) {
    const world = { online, boxes, asked: [], timers: [], claimed: false };
    const at = (one) => new URL(one.url ?? one, APP).href;
    const box = (name) => {
      if (!boxes.has(name)) boxes.set(name, new Map());
      const files = boxes.get(name);
      return {
        match: async (one, { ignoreSearch = false } = {}) => (files.has(ignoreSearch ? at(one).split('?')[0] : at(one)) ? new Response(files.get(ignoreSearch ? at(one).split('?')[0] : at(one))) : undefined),
        put: async (one, response) => { files.set(at(one), await response.text()); },
        addAll: async (list) => { // all or nothing
          const got = await Promise.all(list.map(async (one) => { const response = await scope.fetch(one); if (!response.ok) throw new TypeError(at(one)); return [at(one), await response.text()]; }));
          for (const [url, text] of got) files.set(url, text);
        }
      };
    };
    const listeners = {};
    const scope = {
      URL, Response, Set, Map, Promise, console,
      Request: class { constructor(url, init = {}) { Object.assign(this, { url: new URL(url, APP).href, method: 'GET', mode: 'cors', ...init }); } },
      setTimeout: (act) => { world.timers.push(act); return world.timers.length; },
      fetch: async (one, init = {}) => {
        const path = at(one).split('?')[0].slice(APP.length) || 'index.html';
        world.asked.push([path, init.cache || one.cache]);
        const text = await world.online(path);
        return Object.defineProperty(new Response(text ?? '', { status: text === undefined ? 404 : 200 }), 'type', { value: 'basic' });
      },
      caches: { open: async (name) => box(name), keys: async () => [...boxes.keys()], delete: async (name) => boxes.delete(name), has: async (name) => boxes.has(name), match: async (one, how) => { for (const name of boxes.keys()) { const hit = await box(name).match(one, how); if (hit) return hit; } return undefined; } },
      addEventListener: (name, act) => { listeners[name] = act; },
      skipWaiting: async () => {},
      clients: { claim: async () => { world.claimed = true; } },
      location: new URL(`${APP}sw.js`)
    };
    scope.self = scope;
    runInNewContext(file('webapp/sw.js'), scope);
    const run = async (name, event = {}) => {
      const jobs = [];
      let reply;
      listeners[name]({ waitUntil: (job) => jobs.push(job), respondWith: (job) => { reply = job; jobs.push(job); }, ...event });
      const response = await reply;
      return { response, text: response && await response.clone().text(), rest: Promise.all(jobs) };
    };
    return {
      ...world, world,
      start: async () => { for (const name of ['install', 'activate']) await (await run(name)).rest; },
      ask: (path, more = {}) => run('fetch', { clientId: 'page', request: { url: new URL(path, APP).href, method: 'GET', mode: 'cors' }, ...more }),
      open: (path = '', id = 'page') => run('fetch', { clientId: '', resultingClientId: id, request: { url: new URL(path, APP).href, method: 'GET', mode: 'navigate' } })
    };
  }
  const NAME = /const CACHE = '([^']+)'/.exec(file('webapp/sw.js'))[1];
  const version = (n) => async (path) => `${path} ${n}`;
  const offline = async () => { throw new TypeError('offline'); };
  const kept = (one) => [...new Set([...one.boxes.get(NAME)].map(([url, text]) => text.split(' ')[1]))];

  // All files, asked for past the browser's own cache. What older versions kept goes.
  const boxes = new Map([['bettermoodle-shell-5', new Map([[`${APP}index.html`, 'index.html 0']])], ['something else', new Map()]]);
  const one = worker({ online: version(1), caches: boxes });
  await one.start();
  assert.deepEqual([[...boxes.keys()], kept(one), one.world.claimed], [['something else', NAME], ['1'], true]);
  assert.ok(one.asked.length > 40 && one.asked.every(([, how]) => how === 'no-cache'));

  // Another version is online. It is shown at once, and the connection breaks in the middle: what is kept is still of one version.
  one.world.online = version(2);
  assert.equal((await one.open()).text, 'index.html 2');
  for (const path of ['js/app.js?2', 'js/words.js']) assert.equal((await one.ask(path)).text, `${path.split('?')[0]} 2`);
  assert.ok(one.asked.slice(-3).every(([, how]) => how === 'no-cache'));
  one.world.online = offline;
  await new Promise((done) => setTimeout(done, 5));
  assert.deepEqual(kept(one), ['1']);
  // Without a connection every address of the app is the app, and all of it comes from there, also when the connection is back.
  for (const path of ['', '?source=pwa', 'index.html', 'somewhere']) assert.equal((await one.open(path, 'other')).text, 'index.html 1');
  one.world.online = version(2);
  assert.deepEqual([(await one.ask('js/app.js?2', { clientId: 'other' })).text, (await one.ask('js/app.js?2')).text], ['js/app.js 1', 'js/app.js 2']);

  // The network takes long: a page waits three seconds for it.
  one.world.online = () => new Promise(() => {});
  const slow = one.open('', 'slow');
  await new Promise((done) => setTimeout(done, 5));
  one.world.timers.at(-1)();
  assert.equal((await slow).text, 'index.html 1');
  assert.equal((await one.ask('js/api.js', { clientId: 'slow' })).text, 'js/api.js 1');

  // The browser has thrown the copy away. It is brought again, as a whole or not at all.
  one.boxes.delete(NAME);
  one.world.online = async (path) => { if (path === 'js/rich.js') throw new TypeError('offline'); return `${path} 3`; };
  const again = await one.open();
  assert.equal(again.text, 'index.html 3');
  await again.rest;
  assert.equal(one.boxes.get(NAME)?.size || 0, 0);
  one.world.online = version(3);
  await (await one.open()).rest;
  assert.deepEqual(kept(one), ['3']);
  // Nothing kept and no connection is an error, as without a service worker.
  const bare = worker({ online: offline });
  assert.equal((await bare.open()).response.type, 'error');

  // Moodle's answers and everything with a token are not its business.
  for (const [path, more] of [['https://moodle.example/webservice/rest/server.php', {}], ['js/app.js?token=x', {}], ['js/app.js?wstoken=x', {}], ['js/app.js', { method: 'POST' }]]) {
    const { response } = await one.ask(path, { request: { url: new URL(path, APP).href, method: 'GET', mode: 'cors', ...more } });
    assert.equal(response, undefined, path);
  }
}

// ---- The frame of the page --------------------------------------------------------------------------
{
  const page = file('webapp/index.html');
  const scripts = [...page.matchAll(/<script src="([^"?]+)(?:\?\d+)?"/g)].map(([, src]) => src);
  const shell = [.../const SHELL = \[([\s\S]*?)\];/.exec(file('webapp/sw.js'))[1].matchAll(/'\.\/(js\/[^']+)'/g)].map(([, src]) => src);
  const there = readdirSync(new URL('../webapp/js/', import.meta.url), { recursive: true }).map((name) => `js/${name.replaceAll('\\', '/')}`).filter((name) => name.endsWith('.js'));
  assert.deepEqual([...scripts].sort(), there.sort(), 'index.html has every script');
  assert.deepEqual([...shell].sort(), there, 'and so has the shell for use without a connection');
  const texts = new Set();
  const table = globalThis.BetterMoodleI18n.add;
  globalThis.BetterMoodleI18n.add = (words) => Object.keys(words).forEach((text) => texts.add(text));
  runInThisContext(file('webapp/js/words.js'));
  globalThis.BetterMoodleI18n.add = table;
  BetterMoodleI18n.use('hu');
  const missing = [];
  for (const src of there.filter((src) => !/\/(i18n|words|covers|cover-sets|themes|names|notices)\.js$/.test(src))) {
    for (const [, literal] of file(`webapp/${src}`).matchAll(/\btr\(\s*('(?:[^'\\\n]|\\.)*')/g)) if (!texts.has(runInThisContext(literal))) missing.push(`${src}: ${literal}`);
  }
  assert.deepEqual(missing, [], 'every text has its translation in webapp/js/words.js');
}

console.log('Web app: all checks passed');

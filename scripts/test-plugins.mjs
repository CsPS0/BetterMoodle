#!/usr/bin/env node
// Tests the plugins without a browser: what a description may contain (extension/core/plugins.js), how a
// plugin and the page talk (extension/plugins/api.js), the examples, and what the official plugins work out.
// Usage: node scripts/test-plugins.mjs

import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { runInThisContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

const file = (path) => readFileSync(fileURLToPath(new URL(`../${path}`, import.meta.url)), 'utf8');
const run = (path) => runInThisContext(file(path), { filename: path });
/** At least ms, and some turns of the event loop: on a busy machine the time alone is over before a plugin got to its work. */
const tick = async (ms = 0) => {
  const end = performance.now() + ms;
  for (let turn = 0; turn < (ms < 10 ? 1 : 10) || performance.now() < end; turn++) await new Promise((resolve) => setTimeout(resolve));
};

const stored = {};
const heard = new Set();
globalThis.chrome = {
  runtime: { getManifest: () => ({ sandbox: {} }) },
  storage: {
    local: {
      get: async (key) => structuredClone(key in stored ? { [key]: stored[key] } : {}),
      set: async (values) => { Object.assign(stored, structuredClone(values)); for (const listen of heard) listen(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, { newValue: v }])), 'local'); }
    },
    onChanged: { addListener: (f) => heard.add(f), removeListener: (f) => heard.delete(f) }
  }
};
globalThis.document = { hidden: false };
runInThisContext(`${file('extension/content/covers.js')};globalThis.BetterMoodleCovers = BetterMoodleCovers;`);
run('extension/core/i18n.js');
run('extension/core/plugins.js');
run('extension/plugins/api.js');
const Plugins = globalThis.BetterMoodlePlugins;
let tests = 0;
const test = async (name, work) => {
  try { await work(); tests++; } catch (err) { console.error(`FAILED: ${name}\n${err.stack}`); process.exitCode = 1; }
};

/** A page for a plugin: keeps what it shows, answers what it asks. */
function play(start, { data = {}, settings = {}, answers = {}, host } = {}) {
  const page = { shown: {}, saved: null, toasts: [], errors: [], commands: {}, calls: [], n: {} };
  const api = globalThis.BetterMoodleApi((message) => {
    const [kind, ...rest] = structuredClone(message);
    if (kind === 'show') { page.shown[rest[0]] = rest[2]; page.n[rest[0]] = rest[1]; }
    if (kind === 'hide') delete page.shown[rest[0]];
    if (kind === 'save') [page.saved] = rest;
    if (kind === 'toast') page.toasts.push(rest[0]);
    if (kind === 'error') page.errors.push(rest[0]);
    if (kind === 'command') page.commands[rest[0]] = rest[1];
    if (kind === 'call') {
      const [n, name, args] = rest;
      page.calls.push([name, args]);
      setTimeout(() => {
        const answer = answers[name];
        api.receive(answer instanceof Error ? ['answer', n, false, answer.message] : ['answer', n, true, typeof answer === 'function' ? answer(...args) : answer]);
      });
    }
  }, host);
  start(api);
  api.receive(['start', { id: 'proba', version: '1', settings, data }]);
  page.api = api;
  /** Every piece on a place, also the ones inside others. */
  page.all = (place) => {
    const list = [];
    const walk = (nodes) => { for (const node of nodes || []) { if (node && typeof node === 'object') { list.push(node); walk(node.kids); walk(Array.isArray(node.end) ? node.end : []); } } };
    walk(page.shown[place]);
    return list;
  };
  page.find = (place, piece, text) => page.all(place).find((node) => node.$ === piece && (text === undefined || String(node.text || node.label || node.placeholder || node.hint || '').includes(text)));
  page.does = async (place, node, event, value) => { assert(node, `nothing to ${event} in ${place}`); assert(node[event], `no ${event} on ${node.$} ${node.text || ''}`); api.receive(['run', place, page.n[place], node[event].fn, value]); await tick(2); };
  page.press = (place, text) => page.does(place, page.all(place).find((n) => n.$ === 'button' && (n.text.startsWith(text) || n.hint === text)), 'onClick');
  page.write = (place, text, value) => page.does(place, page.find(place, 'field', text), 'onChange', value);
  page.text = (place) => page.all(place).map((n) => [n.text, n.note, n.side, n.label].filter((v) => typeof v === 'string').join(' ')).join(' | ');
  page.stop = () => api.receive(['stop']);
  return page;
}
const community = (code, options) => play((api) => { new Function('BetterMoodle', code)({ plugin: api.plugin }); }, options);

// ---- Descriptions --------------------------------------------------------------------------------------
const head = (more = {}, code = 'BetterMoodle.plugin(() => {});') => `/* @bettermoodle\n${JSON.stringify({ id: 'proba-1', name: 'Próba', ...more })}\n*/\n${code}`;
await test('a description is read and cleaned', () => {
  const plugin = Plugins.read(head({ name: '  Pró\u202eba\u0000 ', needs: ['tasks', 'passwords'], places: ['panel', 'popup', 'dashboard'], art: 'nincs-ilyen', author: 'x'.repeat(99), settings: [{ id: 'a', type: 'number', title: 'A', value: 900, max: 10 }, { id: 'b', type: 'choice', title: 'B', options: ['egy'] }, { id: 'c-c', type: 'switch', title: 'C' }, { id: 'd', type: 'choice', title: 'D', options: [['x', 'Iksz'], 'y'], value: 'y' }] }));
  assert.equal(plugin.name, 'Pró ba');
  assert.deepEqual(plugin.needs, ['tasks']);
  assert.deepEqual(plugin.places, ['dashboard', 'panel']);
  assert.equal(plugin.art, 'kiegeszitok');
  assert.equal(plugin.author.length, 40);
  assert.deepEqual(plugin.settings.map((s) => [s.id, s.value]), [['a', 10], ['d', 'y']]);
  assert.equal(plugin.official, false);
});
await test('what is not a plugin is refused with a sentence', () => {
  for (const [code, says] of [['', /üres/], ['alert(1)', /hiányzik/], ['/* @bettermoodle { "id": } */', /Hibás/], [head({ id: 'X' }), /azonosítója/], [head({ id: 'fokusz' }), /hivatalos/], [head({ name: ' ' }), /nincs neve/], [head({}, 'x'.repeat(300_001)), /túl nagy/]]) assert.throws(() => Plugins.read(code), says);
  assert.equal(Plugins.tryRead('alert(1)'), null);
});
await test('a shared setup cannot switch on or bring a community plugin', () => {
  const clean = Plugins.cleanStates({ fokusz: { on: true, settings: { tanulas: 40, szunet: 'sok' }, hide: ['dashboard', 'x'] }, 'proba-1': { on: true }, constructor: { on: true } });
  assert.deepEqual(Object.keys(clean), ['fokusz']);
  assert.equal(clean.fokusz.settings.tanulas, 40);
  assert.equal(clean.fokusz.settings.szunet, undefined);
  assert.deepEqual(clean.fokusz.hide, ['dashboard']);
});
await test('settings fall back to their defaults', () => {
  const fokusz = Plugins.OFFICIAL.find((p) => p.id === 'fokusz');
  assert.equal(Plugins.settingsOf({ plugins: { fokusz: { settings: { tanulas: 4000 } } } }, fokusz).tanulas, 25);
  assert.equal(Plugins.settingsOf({ plugins: { fokusz: { settings: { tanulas: 50 } } } }, fokusz).tanulas, 50);
});
await test('Firefox runs only the official ones', () => {
  const plugin = Plugins.read(head());
  assert.equal(Plugins.isOn({ plugins: { 'proba-1': { on: true } } }, plugin), true);
  const { getManifest } = chrome.runtime;
  chrome.runtime.getManifest = () => ({});
  assert.equal(Plugins.isOn({ plugins: { 'proba-1': { on: true } } }, plugin), false);
  chrome.runtime.getManifest = getManifest;
});

// ---- The conversation ------------------------------------------------------------------------------------
await test('a button runs, data is kept, the same display is not sent twice', async () => {
  const page = community('BetterMoodle.plugin((bm) => { bm.data.n ??= 0; bm.show("panel", (ui) => ui.button(`${Math.min(bm.data.n, 2)}`, () => { bm.data.n++; })); });');
  await tick(2);
  for (let i = 0; i < 4; i++) await page.press('panel', '');
  assert.equal(page.saved.n, 4);
  assert.equal(page.shown.panel[0].text, '2');
  assert.equal(page.n.panel, 3);
  assert.deepEqual(page.errors, []);
});
await test('a click on a display that has just changed still counts', async () => {
  const page = community('BetterMoodle.plugin((bm) => { bm.data.n = 0; bm.show("panel", (ui) => ui.button(String(bm.data.n), () => { bm.data.n++; })); });');
  await tick(2);
  const [old, node] = [page.n.panel, page.shown.panel[0]];
  await page.press('panel', '0');
  page.api.receive(['run', 'panel', old, node.onClick.fn]);
  await tick(2);
  assert.equal(page.saved.n, 2);
});
await test('errors are told, and the rest goes on', async () => {
  const page = community('BetterMoodle.plugin((bm) => { let n = 0; bm.show("panel", (ui) => { if (n === 1) throw new Error("baj"); return ui.button(`gomb ${n}`, () => { n++; }); }); bm.show("dashboard", (ui) => ui.text(`${n}`)); });');
  await tick(2);
  await page.press('panel', 'gomb');
  assert.match(page.errors[0], /baj/);
  assert.equal(page.shown.dashboard[0].text, '1');
});
await test('questions are answered, also with a no', async () => {
  const page = community('BetterMoodle.plugin(async (bm) => { bm.data.courses = await bm.courses(); try { await bm.tasks(); } catch (err) { bm.data.no = err.message; } });', { answers: { courses: [{ id: '1' }], tasks: new Error('nem szabad') } });
  await tick(20);
  assert.deepEqual(page.saved, { courses: [{ id: '1' }], no: 'nem szabad' });
});
await test('nothing goes on after a stop', async () => {
  const page = community('BetterMoodle.plugin((bm) => { bm.data.n = 0; bm.every(0.2, () => { bm.data.n++; }); bm.onStop(() => bm.toast("vége")); });');
  await tick(260);
  page.stop();
  const n = page.saved.n;
  await tick(300);
  assert.equal(page.saved.n, n);
  assert.deepEqual(page.toasts, ['vége']);
});

// ---- The examples -----------------------------------------------------------------------------------------
const day = 86_400_000;
const courses = [{ id: '1', name: 'Matematika', url: 'https://moodle.test/course/view.php?id=1' }, { id: '2', name: 'Angol', url: 'https://moodle.test/course/view.php?id=2' }];
const tasks = [
  { id: '11', name: 'Házi, 3. rész; másodfokú', courseId: '1', course: 'Matematika', url: 'https://moodle.test/mod/assign/view.php?id=11', due: Date.now() + 2 * day, done: false, state: 'new', grade: '' },
  { id: '12', name: 'Esszé', courseId: '2', course: 'Angol', url: 'https://moodle.test/mod/assign/view.php?id=12', due: Date.now() - day, done: true, state: 'graded', grade: '4,00' },
  { id: '13', name: 'Dolgozat', courseId: '2', course: 'Angol', url: 'https://moodle.test/mod/assign/view.php?id=13', due: 0, done: true, state: 'graded', grade: '87,00 / 100,00' }
];
const answers = { courses, tasks, page: { kind: 'dashboard', courseId: '' }, copy: undefined, remind: { allowed: true } };
for (const name of readdirSync(fileURLToPath(new URL('../examples/plugins', import.meta.url)))) {
  await test(`example ${name}`, async () => {
    const code = file(`examples/plugins/${name}`);
    const plugin = Plugins.read(code);
    assert.equal(`${plugin.id}.js`, name);
    assert.notEqual(plugin.art, 'kiegeszitok');
    const page = community(code, { answers, settings: Object.fromEntries(plugin.settings.map((s) => [s.id, s.value])) });
    await tick(30);
    assert.deepEqual(page.errors, []);
    assert(Object.keys(page.shown).length > 0 && Object.keys(page.shown).every((place) => plugin.places.includes(place)));
    for (const [call] of page.calls) if (call in Plugins.NEEDS) assert(plugin.needs.includes(call), `${call} is missing from needs`);
    page.stop();
  });
}
await test('the pieces a plugin can use are the ones the page can draw', () => {
  const api = file('extension/plugins/api.js');
  const view = file('extension/core/plugin-view.js').split('const PIECES = {')[1].split('\n  };')[0];
  for (const [, piece] of api.matchAll(/\$: '([a-z]+)'/g)) assert.match(view, new RegExp(`^    ${piece}[:(]`, 'm'), piece);
  for (const [, piece] of api.matchAll(/holder\('([a-z]+)'\)/g)) assert.match(view, new RegExp(`^    ${piece}[:(]`, 'm'), piece);
  const guide = file('docs/plugins.md');
  const pieces = [...api.matchAll(/\$: '([a-z]+)'|holder\('([a-z]+)'\)/g)].map(([, one, other]) => one || other);
  assert(pieces.length > 20);
  for (const piece of pieces) assert.match(guide, new RegExp(`ui\\.${piece}\\(`), `docs/plugins.md does not describe ui.${piece}`);
  const calls = api.split('const bm = {')[1].split('\n  };')[0];
  for (const [, call] of calls.matchAll(/^    ([a-zA-Z]+)[:(]/gm)) if (!['id', 'version'].includes(call)) assert.match(guide, new RegExp(`bm\\.${call}\\b`), `docs/plugins.md does not describe bm.${call}`);
});

// ---- The official ones ---------------------------------------------------------------------------------------
const did = [];
const host = { whole: true, tasksAreWhole: () => host.whole, did: async (...what) => { did.push(what); }, host: () => ({ colourOf: () => 0 }) };
function official(id, options = {}) {
  run(`extension/plugins/official/${id}.js`);
  const plugin = Plugins.OFFICIAL.find((p) => p.id === id);
  return play((api) => { Object.assign(api.bm, { host }); api.plugin(Plugins.code[id]); }, { answers, host, ...options, settings: { ...Object.fromEntries(plugin.settings.map((s) => [s.id, s.value])), ...options.settings } });
}
await test('every official plugin has a file of its own', () => {
  assert.deepEqual(readdirSync(fileURLToPath(new URL('../extension/plugins/official', import.meta.url))).sort(), Plugins.OFFICIAL.map((p) => `${p.id}.js`).sort());
});
await test('own to-dos', async () => {
  const page = official('teendok');
  await tick(10);
  await page.write('dashboard', 'Mit kell', 'Körző');
  await page.press('dashboard', 'Hozzáadás');
  assert.equal(page.saved.items[0].text, 'Körző');
  await page.does('dashboard', page.find('dashboard', 'item', 'Körző'), 'onCheck', true);
  assert(page.saved.items[0].done > 0);
  assert.deepEqual(did.pop(), ['teendok']);
  page.stop();
});
await test('the focus timer goes on across pages and gives the long break after four rounds', async () => {
  const page = official('fokusz', { data: { phase: 'tanulas', round: 3, log: {}, ends: Date.now() + 700, left: null }, settings: { hang: false } });
  await tick(2200);
  assert.equal(page.saved.phase, 'pihenes');
  assert.equal(page.saved.round, 4);
  assert.deepEqual(Object.values(page.saved.log), [25]);
  await page.press('panel', 'Indítás');
  assert(page.saved.ends > Date.now() + 14 * 60_000);
  page.stop();
});
await test('a study part that ended yesterday counts for yesterday, and only once in several tabs', async () => {
  const ends = Date.now() - day;
  const data = { phase: 'tanulas', round: 0, log: {}, ends, left: null };
  did.length = 0;
  stored['bm_plugin:fokusz'] = structuredClone(data);
  const pages = [official('fokusz', { data: structuredClone(data) }), official('fokusz', { data: structuredClone(data) })];
  await tick(2200);
  assert.deepEqual(did, [['fokusz', 25, ends]]);
  const d = new Date(ends);
  assert.deepEqual(stored['bm_plugin:fokusz'].log, { [`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`]: 25 });
  for (const page of pages) { assert.equal(page.saved.round, 1); assert.deepEqual(page.toasts, []); page.stop(); }
  delete stored['bm_plugin:fokusz'];
});
await test('deleting the data of a running plugin does not break it', async () => {
  for (const id of ['fokusz', 'zaj', 'naptar']) {
    const page = official(id);
    await tick(10);
    page.api.receive(['event', 'data', {}]);
    await tick(10);
    assert.deepEqual(page.errors, [], id);
    page.stop();
  }
});
await test('flash cards: known ones wait, the others come again', async () => {
  const card = (id, box) => ({ id, q: `k${id}`, a: `v${id}`, box, due: 0 });
  const page = official('kartyak', { data: { decks: [{ id: 'd', name: 'Szavak', course: '', cards: [card('1', 0), card('2', 4)] }] } });
  await tick(10);
  await page.does('panel', page.find('panel', 'item', 'Szavak'), 'onClick');
  await page.press('panel', 'Tanulás');
  const first = page.find('panel', 'flip').key;
  await page.press('panel', 'Válasz');
  await page.press('panel', 'Nem tudtam');
  assert.notEqual(page.find('panel', 'flip').key, first);
  for (let i = 0; i < 2; i++) { await page.press('panel', 'Válasz'); await page.press('panel', 'Tudtam'); }
  const cards = page.saved.decks[0].cards;
  assert.equal(cards.find((c) => c.id === first).box, 1);
  assert(cards.every((c) => c.due > Date.now()));
  assert.match(page.text('panel'), /2 kártyából 1 elsőre/);
  page.stop();
});
await test('averages: weights, the limit, and what the next mark has to be', async () => {
  const marks = (...list) => ({ marks: { 1: list.map(([v, w = 100], i) => ({ v, w, id: `m${i}` })) } });
  const say = async (data, target, settings) => {
    const page = official('atlag', { data, settings });
    // Until the marks are drawn: on a busy computer that takes longer than any fixed time.
    for (let i = 0; i < 200 && !page.all('panel').some((n) => n.$ === 'segment' && n.label === 'Cél'); i++) await tick(10);
    if (target !== '5') await page.does('panel', page.all('panel').find((n) => n.$ === 'segment' && n.label === 'Cél'), 'onChange', target);
    const text = page.text('panel');
    page.stop();
    return text;
  };
  assert.match(await say(marks([5], [2, 200]), '5'), /3,00/);
  assert.match(await say(marks([3], [4]), '4'), /3,50.*Így 4-es.*Megvan, ez már 4-es/);
  assert.match(await say(marks([3], [4]), '4', { hatar: 60 }), /Így 3-as.*legalább 4-es/);
  assert.match(await say(marks([2], [2]), '4'), /Ehhez 2 darab ötös kell/);
  assert.match(await say(marks([5], [5], [5]), '5'), /A következő jegyed akár 3-as is lehet/);
  assert.match(await say(marks(...Array.from({ length: 40 }, () => [1])), '5'), /harminc ötös sem/);
});
await test('averages: only real marks are offered from Moodle', async () => {
  const page = official('atlag', { data: { marks: { 2: [{ v: 5, w: 100, id: 'x' }] } } });
  await tick(10);
  page.api.receive(['event', 'panel', true]);
  await tick(20);
  assert.match(page.text('panel'), /1 jegyed van ehhez: 4\./);
  page.stop();
});
await test('the calendar file', async () => {
  stored['bm_plugin:teendok'] = { items: [{ id: 'a', text: 'Vonalzó', due: '2999-05-06', done: 0 }, { id: 'b', text: 'Kész', due: '2999-05-06', done: 1 }] };
  const page = official('naptar');
  await tick(5);
  page.api.receive(['event', 'panel', true]);
  await tick(20);
  await page.press('panel', 'Mentés naptárfájlba (2)');
  const [name, text] = page.calls.find(([call]) => call === 'download')[1];
  assert.equal(name, 'moodle-hataridok.ics');
  assert(text.split('\r\n').every((line) => Buffer.byteLength(line) <= 75));
  const whole = text.replace(/\r\n /g, '');
  assert.match(whole, /SUMMARY:Házi\\, 3\. rész\\; másodfokú\r\n/);
  assert.match(whole, /DTSTART;VALUE=DATE:29990506\r\n/);
  assert.equal(whole.match(/BEGIN:VEVENT/g).length, 2);
  assert.equal(whole.match(/BEGIN:VALARM/g).length, whole.match(/END:VALARM/g).length);
  page.stop();
});
await test('reminders', async () => {
  const page = official('emlekezteto');
  await tick(30);
  const [list] = page.calls.find(([call]) => call === 'remind')[1];
  assert.deepEqual(list.map((r) => r.id), ['11-nap', '11-ora', 'sajat-a']);
  assert.equal(list[1].at, tasks[0].due - 3 * 3_600_000);
  assert.equal(list[1].until, tasks[0].due);
  // An own to-do that is finished in another tab needs no reminder any more.
  await chrome.storage.local.set({ 'bm_plugin:teendok': { items: [] } });
  await tick(30);
  assert.deepEqual(page.calls.findLast(([call]) => call === 'remind')[1][0].map((r) => r.id), ['11-nap', '11-ora']);
  page.stop();
});
await test('when Moodle does not answer, nothing that is planned is lost and nothing is asked in a circle', async () => {
  const broken = { ...answers, tasks: new Error('nincs válasz') };
  const reminders = official('emlekezteto', { answers: broken });
  await tick(60);
  assert.deepEqual(reminders.calls.map(([call]) => call), ['tasks']);
  assert.deepEqual(reminders.errors, []);
  reminders.stop();
  did.length = 0;
  const streak = official('sorozat', { answers: broken, data: { done: ['12'] } });
  await tick(30);
  assert.deepEqual([did, streak.errors], [[], []]);
  assert.equal(streak.saved, null);
  streak.stop();
  // One course is missing: its reminders stay, and what was handed in there does not count again the next time.
  host.whole = false;
  const planned = [{ id: '99-nap', task: '99', at: Date.now() + day, until: Date.now() + 2 * day, title: 'Régi', text: '', url: '' }, { id: '98-nap', task: '98', at: Date.now() - day, title: 'Elmúlt', text: '', url: '' }];
  const half = official('emlekezteto', { data: { planned } });
  await tick(30);
  assert.deepEqual(half.calls.find(([call]) => call === 'remind')[1][0].map((r) => r.id), ['11-nap', '11-ora', '99-nap']);
  half.stop();
  const some = official('sorozat', { data: { done: ['12', '99'] } });
  await tick(30);
  assert(some.saved.done.includes('99'));
  some.stop();
  host.whole = true;
});
await test('the streak: today is not over, weekends may be free, new submissions count', async () => {
  const key = (back) => { const d = new Date(Date.now() - back * day); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const week = (back) => { const d = new Date(Date.now() - back * day).getDay(); return d !== 0 && d !== 6; };
  stored.bm_activity = {};
  let expected = 0;
  for (let back = 1; back <= 9; back++) if (week(back)) { stored.bm_activity[key(back)] = { kartyak: 3 }; expected++; }
  did.length = 0;
  const page = official('sorozat', { data: { done: ['12'] } });
  await tick(30);
  assert.equal(page.find('dashboard', 'number').text, String(expected));
  assert.deepEqual(did, [['leadas', 1]]);
  page.stop();
  const strict = official('sorozat', { data: { done: ['12', '13'] }, settings: { hetvege: false } });
  await tick(30);
  assert(Number(strict.find('dashboard', 'number').text) <= 5);
  strict.stop();
});
await test('the timetable', async () => {
  const page = official('hetirend', { data: { lessons: [1, 2, 3, 4, 5].map((d) => ({ id: `l${d}`, day: d, from: '08:00', to: '08:45', course: '1', name: '', room: '12' })) } });
  await tick(20);
  assert.match(page.text('panel'), /Matematika.*08:00–08:45/);
  await page.press('panel', 'Óra hozzáadása');
  assert.equal(page.find('panel', 'field', 'Eleje').value, '08:55');
  await page.press('panel', 'Mentés');
  assert.equal(page.saved.lessons.length, 6);
  page.stop();
});
await test('the countdown', async () => {
  const page = official('visszaszamlalo', { data: { events: [{ id: 'a', name: 'Rég volt', date: '2020-01-01' }] } });
  await tick(5);
  await page.press('dashboard', 'Új nap');
  await page.write('dashboard', 'Mi lesz', 'Szünet');
  await page.write('dashboard', 'Melyik nap', '2999-01-02');
  await page.press('dashboard', 'Hozzáadás');
  assert.deepEqual(page.saved.events.map((e) => e.name), ['Szünet']);
  page.stop();
});

if (!process.exitCode) console.log(`Plugin tests passed: ${tests}.`);
process.exit(); // a plugin of a test that failed would run on

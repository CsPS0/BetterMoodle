// Checks the languages of the extension and the web app: every Hungarian text in the code has an English and a German
// translation with the same {1} places, no translation is left over, and none can break the page it goes into.
import fs from 'node:fs';
import path from 'node:path';
import { createContext, runInContext, runInThisContext } from 'node:vm';

const root = path.join(import.meta.dirname, '..', 'extension');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const list = (folder) => fs.readdirSync(path.join(root, folder)).filter((file) => file.endsWith('.js')).map((file) => `${folder}/${file}`);
const problems = [];

globalThis.document = { hidden: false, documentElement: { dataset: {}, style: {}, lang: '' }, addEventListener() {} };
globalThis.localStorage = { getItem: () => null };
globalThis.location = { href: 'https://moodle.invalid/', origin: 'https://moodle.invalid', pathname: '/' };
globalThis.window = globalThis;
const run = (file, tail = '') => runInThisContext(read(file) + tail, { filename: file });
run('core/i18n.js');

// ---- The tables ------------------------------------------------------------------------------------
const words = new Map(); // text -> [file, translations]
const add = BetterMoodleI18n.add;
const TABLES = ['core/words.js', 'core/words-student.js', 'core/words-plugins.js', 'core/words-settings.js', 'welcome/words.js'];
for (const file of TABLES) {
  BetterMoodleI18n.add = (table) => {
    for (const [text, entry] of Object.entries(table)) {
      if (words.has(text)) problems.push(`${file}: "${text}" is also in ${words.get(text)[0]}`);
      words.set(text, [file, entry]);
    }
    add(table);
  };
  run(file);
}

const places = (text) => [...text.matchAll(/\{\d\}/g)].map(String).sort().join();
for (const [text, [file, entry]] of words) {
  if (!Array.isArray(entry) || entry.length !== 2) { problems.push(`${file}: "${text}" needs English and German`); continue; }
  for (const [i, translation] of entry.entries()) {
    const forms = Array.isArray(translation) ? translation : [translation];
    if (Array.isArray(translation) && (forms.length !== 2 || !places(text) && !read('plugins/official/kartyak.js').includes(text) && !read('plugins/official/sorozat.js').includes(text))) problems.push(`${file}: "${text}" has forms for one and for more, but no number`);
    for (const form of forms) {
      const where = `${file}: ${['English', 'German'][i]} of "${text}"`;
      if (typeof form !== 'string' || !form.trim()) problems.push(`${where} is empty`);
      else {
        if (places(form) !== places(text)) problems.push(`${where} has other {1} places`);
        // The texts go into attributes and HTML as they are.
        for (const sign of '"<>&') if (form.includes(sign) && !text.includes(sign)) problems.push(`${where} must not contain ${sign}`);
        if (/^\s/.test(form) !== /^\s/.test(text) || /\s$/.test(form) !== /\s$/.test(text)) problems.push(`${where} starts or ends with another space`);
        if (/[őű]/i.test(form) && text !== 'Aáőű') problems.push(`${where} is still Hungarian`);
      }
    }
  }
}

// ---- What the code asks for ------------------------------------------------------------------------
const wanted = new Map(); // text -> file
const want = (text, file) => { if (!wanted.has(text)) wanted.set(text, file); };
const SCRIPTS = ['content', 'core', 'popup', 'sidepanel', 'options', 'download', 'welcome', 'plugins', 'plugins/official'].filter((folder) => fs.existsSync(path.join(root, folder))).flatMap(list).filter((file) => !/\/words[-\w]*\.js$/.test(file));
for (const file of SCRIPTS) {
  const code = read(file);
  for (const [, literal] of code.matchAll(/\btr\(\s*('(?:[^'\\\n]|\\.)*')/g)) want(runInThisContext(literal), file);
  for (const [found] of code.matchAll(/\btr\(\s*[`"]/g)) problems.push(`${file}: use '…' in ${found}…`);
}
for (const file of ['popup/popup.html', 'sidepanel/sidepanel.html', 'download/download.html', 'options/options.html', 'welcome/welcome.html'].filter((name) => fs.existsSync(path.join(root, name)))) {
  const html = read(file).replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, '');
  for (const [, text] of [...html.matchAll(/>([^<>]+)</g), ...html.matchAll(/\s(?:title|aria-label|placeholder|alt)="([^"]+)"/g)]) {
    if (/\p{L}{2}/u.test(text)) want(text.trim(), file);
  }
}
// Names that are translated where they are shown.
run('core/ui.js');
run('core/themes.js');
run('content/covers.js', ';globalThis.Covers = BetterMoodleCovers;');
run('core/cover-sets.js');
const names = {
  'core/themes.js': [...BetterMoodleThemes.THEMES.map((theme) => theme.name), ...Object.values(BetterMoodleThemes.TOKEN_NAMES)],
  'core/ui.js': BetterMoodleUI.LOGOS.map(([, name]) => name),
  'content/covers.js': [...Object.values(Covers.TITLES), ...Covers.STYLES.map(([, name]) => name), ...Covers.INK_SETS.map(([, name]) => name)],
  'core/cover-sets.js': BetterMoodleCoverSets.SETS.map((set) => set.name),
  'content/loader.js': [...read('content/loader.js').match(/const STYLES = (\[.*\]);/)[1].matchAll(/, '([^']+)'/g)].map((match) => match[1]),
  'content/tasks.js': [...read('content/tasks.js').match(/const PARTS = (\[[\s\S]*?\]);/)[1].matchAll(/'([^']*)'/g)].map((match) => match[1]).filter((text) => /^\p{Lu}/u.test(text)),
  'plugins/official/kereso.js': [...read('plugins/official/kereso.js').match(/const PLACES = \{(.*)\}/)[1].matchAll(/(?:'([^']+)'|(\p{L}+)):/gu)].map((match) => match[1] || match[2]),
  'plugins/official/sorozat.js': [...read('plugins/official/sorozat.js').match(/const KINDS = \{(.*)\}/)[1].matchAll(/: '([^']+)'/g)].map((match) => match[1]),
  'plugins/sandbox.js': ['A kód nem indult el.'],
  'plugins/api.js': ['A kód nem hívja meg a BetterMoodle.plugin() függvényt.']
};
for (const [file, texts] of Object.entries(names)) for (const text of texts) want(text, file);

/** The same in every language. */
const SAME = new Set(['BetterMoodle', 'Moodle', 'Neon', 'Catppuccin', 'Pixel', 'Frontend', 'Backend', 'Python', 'Java', 'GitHub', 'Google Drive', 'Magyar (Hungarian)']);
for (const [text, file] of wanted) if (!words.has(text) && !SAME.has(text)) problems.push(`${file}: no translation for "${text}"`);
// A Moodle page has the first tables only; the others come with the settings window or a plugin, too late for its own texts.
const everyPage = JSON.parse(read('manifest.json')).content_scripts.flatMap((script) => script.js);
for (const file of everyPage.filter((name) => !/^core\/(words|i18n)/.test(name))) {
  for (const [, literal] of read(file).matchAll(/\btr\(\s*('(?:[^'\\\n]|\\.)*')/g)) {
    const text = runInThisContext(literal);
    if (words.has(text) && !everyPage.includes(words.get(text)[0])) problems.push(`${file}: the translation of "${text}" has to be in ${TABLES[0]}, not in ${words.get(text)[0]}`);
  }
}
for (const [text, [file]] of words) if (!wanted.has(text)) problems.push(`${file}: nothing uses "${text}"`);

// ---- How it works ----------------------------------------------------------------------------------
const { tr, use, lower } = BetterMoodleI18n;
const same = (got, expected, what) => { if (got !== expected) problems.push(`${what}: "${got}", expected "${expected}"`); };
use('hu');
same(tr('{1} napja lejárt', 1), '1 napja lejárt', 'Hungarian');
use('en');
same(tr('{1} napja lejárt', 1), '1 day overdue', 'one');
same(tr('{1} napja lejárt', 2), '2 days overdue', 'more');
same(tr('Még {1} nap {2} óra', 1, 5), '1 day 5 h left', 'the first number decides');
same(tr('Ez nincs a táblában {1}', '$&'), 'Ez nincs a táblában $&', 'unknown text');
same(BetterMoodleI18n.weekdays('long')[0], 'Monday', 'first day');
use('de');
same(lower('Freitag'), 'Freitag', 'German keeps its capitals');
same(BetterMoodleI18n.weekdays('short').join(' '), 'Mo Di Mi Do Fr Sa So', 'German days');

// ---- The web app -----------------------------------------------------------------------------------
const web = path.join(root, '..', 'webapp');
const readWeb = (file) => fs.readFileSync(path.join(web, file), 'utf8');
const webWords = new Map();
BetterMoodleI18n.add = (table) => { for (const [text, entry] of Object.entries(table)) webWords.set(text, entry); };
runInThisContext(readWeb('js/words.js'), { filename: 'webapp/js/words.js' });
const forms = (entry) => entry.flat();
for (const [text, entry] of webWords) {
  if (!Array.isArray(entry) || entry.length !== 2 || forms(entry).some((form) => typeof form !== 'string' || !form.trim() || places(form) !== places(text))) problems.push(`webapp/js/words.js: "${text}" needs English and German with the same {1} places`);
  else if (words.has(text) && JSON.stringify(words.get(text)[1]) !== JSON.stringify(entry)) problems.push(`webapp/js/words.js: "${text}" is translated in another way in ${words.get(text)[0]}`);
}
for (const text of Object.values(Covers.TITLES)) if (!webWords.has(text) && !SAME.has(text)) problems.push(`webapp/js/covers.js: no translation for "${text}"`);
for (const file of ['js/app.js', 'js/look.js', 'js/api.js', 'js/site.js', 'js/report.js']) {
  for (const [, literal] of readWeb(file).matchAll(/\btr\(\s*('(?:[^'\\\n]|\\.)*')/g)) if (!webWords.has(runInThisContext(literal))) problems.push(`webapp/${file}: no translation for ${literal}`);
}

// ---- Who gets which language at the first start, and at the next one ---------------------------------
const webStart = (store) => {
  const page = createContext({ navigator: { languages: ['en-GB'] }, Intl, localStorage: { getItem: (key) => store[key] ?? null, setItem: (key, value) => { store[key] = String(value); } } });
  return runInContext(`${readWeb('js/i18n.js')};${readWeb('js/words.js')};BetterMoodleI18n.language`, page);
};
const newcomer = {};
same(webStart(newcomer), 'en', 'web app, new user');
newcomer['bm.session'] = '{}';
same(webStart(newcomer), 'en', 'web app, new user after signing in');
same(webStart({ 'bm.theme': '"oled"' }), 'hu', 'web app, user from before');

const installed = async (store, reason) => {
  const heard = [];
  const anything = () => new Proxy(function () {}, { get: (_, name) => (name === 'then' ? undefined : anything()), apply: () => Promise.resolve({}) });
  const chrome = new Proxy({
    runtime: new Proxy({ onInstalled: { addListener: (fn) => heard.push(fn) } }, { get: (own, name) => own[name] ?? anything() }),
    storage: { onChanged: anything(), local: { get: async (key) => (typeof key === 'string' && key in store ? { [key]: store[key] } : {}), set: async (values) => { Object.assign(store, values); } } }
  }, { get: (own, name) => own[name] ?? anything() });
  const worker = createContext({ chrome, importScripts() {}, console, URL, Intl, setTimeout, clearTimeout, fetch: anything(), self: { addEventListener() {} } });
  runInContext(read('background.js'), worker, { filename: 'background.js' });
  await Promise.allSettled(heard.map(async (fn) => fn({ reason })));
  return store.language;
};
const user = {};
same(await installed(user, 'install'), 'auto', 'extension, new user');
same(await installed(user, 'update'), 'auto', 'extension, new user after an update');
same(await installed({ theme: 'midnight' }, 'update'), 'hu', 'extension, user from before');
same(await installed({ language: 'de' }, 'update'), 'de', 'extension, chosen language after an update');

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`Languages OK: ${words.size} texts of the extension and ${webWords.size} of the web app in English and German`);

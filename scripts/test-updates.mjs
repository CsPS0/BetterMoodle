#!/usr/bin/env node
// How the extension finds out that there is a later version: which one is later, when it asks GitHub, and who
// is told. Runs core/state.js and background.js with a made-up browser and a made-up GitHub.
//
//   node scripts/test-updates.mjs

import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';

const read = (file) => readFileSync(new URL(`../extension/${file}`, import.meta.url), 'utf8');
const problems = [];
const same = (found, wanted, what) => { if (JSON.stringify(found) !== JSON.stringify(wanted)) problems.push(`${what}: ${JSON.stringify(found)}, not ${JSON.stringify(wanted)}`); };

const HOUR = 60 * 60 * 1000;
const MINE = '1.3.0';

/** The background script in a browser that has [store], where GitHub answers with [release]. */
function browser(store, release, manifest = {}) {
  const heard = { alarm: [], installed: [], startup: [], message: [] };
  const world = { asked: 0, now: 1_800_000_000_000, reloaded: false, store };
  const anything = () => new Proxy(function () {}, { get: (_, name) => (name === 'then' ? undefined : anything()), apply: () => Promise.resolve({}) });
  const or = (own) => new Proxy(own, { get: (it, name) => it[name] ?? anything() });
  const event = (list) => ({ addListener: (fn) => list.push(fn) });
  const chrome = or({
    runtime: or({ onInstalled: event(heard.installed), onStartup: event(heard.startup), onMessage: event(heard.message), getManifest: () => ({ version: MINE, action: {}, ...manifest }), reload: () => { world.reloaded = true; } }),
    alarms: or({ onAlarm: event(heard.alarm) }),
    storage: or({ local: { get: async (keys) => Object.fromEntries([keys].flat().filter((key) => key in store).map((key) => [key, store[key]])), set: async (values) => { Object.assign(store, values); } } })
  });
  class Clock extends Date { static now() { return world.now; } }
  const fetch = async (url, options) => {
    world.asked++;
    same([url, options.credentials], ['https://api.github.com/repos/CsPS0/BetterMoodle/releases/latest', 'omit'], 'what GitHub is asked');
    if (release instanceof Error) throw release;
    return { json: async () => (release ? { tag_name: release } : { message: 'API rate limit exceeded' }) };
  };
  const page = createContext({ chrome, importScripts() {}, console, URL, Intl, AbortSignal, structuredClone, setTimeout, clearTimeout, Date: Clock, fetch, self: { addEventListener() {} } });
  runInContext(read('core/state.js'), page, { filename: 'state.js' });
  runInContext(read('background.js'), page, { filename: 'background.js' });
  const settle = async () => { for (let i = 0; i < 20; i++) await new Promise(setImmediate); };
  return Object.assign(world, {
    state: page.BetterMoodleState,
    /** What the user would be told. */
    told: () => page.BetterMoodleState.newVersion(page.BetterMoodleState.complete(store)),
    async half() { world.now += HOUR / 2; heard.alarm.forEach((fn) => fn({ name: 'badge' })); await settle(); },
    async start() { heard.startup.forEach((fn) => fn()); await settle(); },
    async install() { heard.installed.forEach((fn) => fn({ reason: 'update' })); await settle(); },
    say: (message) => new Promise((resolve) => { if (!heard.message.map((fn) => fn(message, {}, resolve)).some(Boolean)) resolve(null); })
  });
}

// ---- Which one is later ------------------------------------------------------------------------------
{
  const { isNewer } = browser({}, '').state;
  for (const [one, than, wanted] of [['1.4.0', '1.3.0', true], ['1.10.0', '1.9.9', true], ['2', '1.99', true], ['1.3.1', '1.3', true], ['1.3.0', '1.3', false], ['1.3.0', '1.3.0', false],
    ['1.2.9', '1.3.0', false], ['', '1.3.0', false], ['valami', '1.3.0', false]]) same(isNewer(one, than), wanted, `"${one}" is later than "${than}"`);
}

// ---- When it asks ------------------------------------------------------------------------------------
{
  const it = browser({}, 'v1.4.0');
  await it.start();
  same([it.asked, it.told()], [1, '1.4.0'], 'at the first start');
  for (let i = 0; i < 47; i++) await it.half();
  await it.start();
  same(it.asked, 1, 'asked within a day');
  await it.half();
  same(it.asked, 2, 'asked after a day');
  it.now -= 400 * 24 * HOUR;
  await it.half();
  same(it.asked, 3, 'asked after the clock was set right');
}
{
  const it = browser({}, 'v1.3.0');
  await it.install();
  same([it.asked, it.told()], [1, ''], 'with the latest version');
}
for (const [what, answer] of [['no network', new Error('offline')], ['GitHub is busy', ''], ['a tag that is no version', 'nightly']]) {
  const it = browser({ updateFound: '1.3.5' }, answer);
  await it.start();
  same([it.asked, it.told()], [1, '1.3.5'], `${what}: what was known stays`);
  for (let i = 0; i < 7; i++) await it.half();
  same(it.asked, 1, `${what}: not again at once`);
  await it.half();
  same(it.asked, 2, `${what}: again after four hours`);
}

// ---- Who is told -------------------------------------------------------------------------------------
{
  const off = browser({ updateCheck: false, updateFound: '1.4.0' }, 'v1.4.0');
  await off.start();
  same([off.asked, off.told()], [0, ''], 'turned off');
  same(await off.say({ type: 'LOOK_FOR_UPDATE' }), { ok: true, newer: true }, 'turned off, but the user asks');

  // Chrome's store writes an address for updates into its copies. Mozilla's does not, there scripts/package.mjs has to leave a mark.
  for (const [whose, mark] of [['Chrome', { update_url: 'https://clients2.google.com/service/update2/crx' }], ['Firefox', { default_locale: 'en' }]]) {
    const store = browser({ updateFound: '1.4.0' }, 'v1.4.0', mark);
    await store.start();
    same([store.asked, store.told()], [0, ''], `from the store of ${whose}`);
  }

  const offline = browser({}, new Error('offline'));
  same(await offline.say({ type: 'LOOK_FOR_UPDATE' }), { ok: false, newer: false }, 'the user asks without a network');

  const done = browser({}, '');
  await done.say({ type: 'RELOAD_EXTENSION' });
  same(done.reloaded, true, 'loaded again after the files were copied');
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('New version: OK');

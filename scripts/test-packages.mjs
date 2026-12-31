#!/usr/bin/env node
// What is in the four packages: every file that a manifest names, what the stores ask for, and whose copy
// the browser updates. Builds them with package.mjs in a folder of its own and reads the ZIPs.
//
//   node scripts/test-packages.mjs

import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContext, runInContext } from 'node:vm';
import { inflateRawSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const problems = [];
const same = (found, wanted, what) => { if (JSON.stringify(found) !== JSON.stringify(wanted)) problems.push(`${what}: ${JSON.stringify(found)}, not ${JSON.stringify(wanted)}`); };

/** The files of a ZIP: name -> content. */
function unzip(zip) {
  const files = new Map();
  let at = zip.readUInt32LE(zip.length - 6); // where its list of files starts
  for (let left = zip.readUInt16LE(zip.length - 12); left > 0; left--) {
    const name = zip.toString('utf8', at + 46, at + 46 + zip.readUInt16LE(at + 28));
    const file = zip.readUInt32LE(at + 42);
    const start = file + 30 + zip.readUInt16LE(file + 26) + zip.readUInt16LE(file + 28);
    const body = zip.subarray(start, start + zip.readUInt32LE(at + 20));
    files.set(name, zip.readUInt16LE(at + 10) === 8 ? inflateRawSync(body) : body);
    at += 46 + zip.readUInt16LE(at + 28) + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return files;
}

/** Every file that a manifest names. */
const named = (m) => [
  m.icons, m.action.default_popup, m.action.default_icon, m.side_panel?.default_path, m.sidebar_action?.default_panel, m.sidebar_action?.default_icon, m.options_ui.page,
  m.background.service_worker, m.background.scripts, m.content_scripts.map(({ js = [], css = [] }) => [...js, ...css]), m.web_accessible_resources.map((r) => r.resources), m.sandbox?.pages
].filter(Boolean).flatMap((it) => (typeof it === 'string' ? it : Object.values(it).flat()));

/** What core/state.js of the package says about its own manifest. */
function updatesItself(files, folder, manifest) {
  const page = createContext({ chrome: { runtime: { getManifest: () => manifest } }, structuredClone });
  runInContext(files.get(`${folder}core/state.js`).toString('utf8'), page);
  return page.BetterMoodleState.updatesItself();
}

const out = mkdtempSync(join(tmpdir(), 'bettermoodle-packages-'));
try {
  for (const [target, zip, folder] of [['chrome', 'BetterMoodle', 'BetterMoodle/'], ['firefox', 'BetterMoodle-firefox', ''], ['store', 'BetterMoodle-store', ''], ['firefox-store', 'BetterMoodle-firefox-store', '']]) {
    const store = target.endsWith('store');
    const firefox = target.startsWith('firefox');
    execFileSync(process.execPath, [join(ROOT, 'scripts/package.mjs'), '--target', target, '--version', '9.8.7', '--out', out], { stdio: ['ignore', 'ignore', 'inherit'] });
    const files = unzip(readFileSync(join(out, `${zip}-v9.8.7.zip`)));
    const manifest = JSON.parse(files.get(`${folder}manifest.json`));

    same(manifest.version, '9.8.7', `${target}: the version`);
    same(named(manifest).filter((file) => !files.has(folder + file)), [], `${target}: files that the manifest names and the package does not have`);
    same(updatesItself(files, folder, manifest), store, `${target}: the browser updates it`);
    same(files.has(`${folder}README.md`), !store, `${target}: how to install it by hand`);
    same(manifest.permissions.includes('activeTab'), !store, `${target}: "activeTab", which the access to every site already covers`);
    same(Boolean(manifest.browser_specific_settings?.gecko.id), firefox, `${target}: the id for Firefox`);

    const languages = [...files.keys()].flatMap((name) => /^_locales\/(\w+)\/messages\.json$/.exec(name)?.[1] ?? []).sort();
    same(languages, store ? ['de', 'en', 'hu'] : [], `${target}: the languages of its description`);
    // 132 characters is what Chrome allows, Mozilla allows 250.
    for (const language of languages) same(JSON.parse(files.get(`_locales/${language}/messages.json`)).about.message.length <= 132, true, `${target}: the description fits (${language})`);
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}

if (problems.length) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('Packages: OK');

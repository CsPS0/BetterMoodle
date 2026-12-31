#!/usr/bin/env node
// Tests the names of downloaded files in Firefox (extension/core/download-name.js), and which Drive videos
// the extension takes note of (extension/background.js).
// Usage: node scripts/test-downloads.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import '../extension/core/download-name.js';

const { isFile, of } = globalThis.BetterMoodleDownloadName;
const page = 'https://moodle.example.org/mod/folder/download_folder.php?id=3';
const file = 'https://moodle.example.org/pluginfile.php/7/mod_resource/content/1/Els%C5%91%20%C3%B3ra.pdf?forcedownload=1';

// --- When the address has the name, nothing has to be asked ---
assert.equal(isFile(file), true);
for (const url of [page, 'https://drive.usercontent.google.com/download?id=abc', 'https://moodle.example.org/mod/resource/view.php?id=1&redirect=1', 'https://moodle.example.org/', 'not an address']) assert.equal(isFile(url), false, url);

// --- What the server says: Moodle's way, the old way, and letters sent as bytes ---
assert.equal(of(page, "attachment; filename*=UTF-8''Mappa%20almapp%C3%A1val-20261229.zip"), 'Mappa almappával-20261229.zip');
assert.equal(of(page, `attachment; filename="regi.zip"; filename*=UTF-8''%C3%BAj.zip`), 'új.zip');
assert.equal(of(page, 'attachment; filename="Jegyzet \\"A\\".pdf"'), 'Jegyzet A.pdf');
assert.equal(of(page, 'attachment; filename=lista.csv; size=12'), 'lista.csv');
assert.equal(of(page, `attachment; filename="${Buffer.from('Első óra.pdf').toString('latin1')}"`), 'Első óra.pdf');
assert.equal(of(page, "attachment; filename*=UTF-8''%E0%A4%A; filename=\"jo.pdf\""), 'jo.pdf');

// --- No name from the server: the end of the address after a redirect, or nothing ---
assert.equal(of(file, 'inline'), 'Első óra.pdf');
assert.equal(of(file), 'Első óra.pdf');
assert.equal(of(page, null), '');

// --- Firefox refuses a name with a folder or a sign that Windows does not take ---
assert.equal(of(page, "attachment; filename*=UTF-8''..%2F..%2Fa%3Ab%3F.txt"), 'a b.txt');
assert.equal(of(page, 'attachment; filename="..."'), '');
assert.equal(of(page, `attachment; filename="${'a'.repeat(300)}.pdf"`), `${'a'.repeat(120)}.pdf`);

// --- Drive's player stands in other websites too: only the videos of a page where BetterMoodle works are kept ---
{
  const kept = {};
  let hear;
  const anything = () => new Proxy(function () {}, { get: (_, name) => (name === 'then' ? undefined : anything()), apply: () => Promise.resolve({}) });
  const or = (own) => new Proxy(own, { get: (it, name) => it[name] ?? anything() });
  const [MOODLE, OTHER] = [1, 2]; // the tabs
  const chrome = or({
    runtime: or({ onMessage: { addListener: (fn) => { hear = fn; } }, getManifest: () => ({ version: '1.0', action: {} }) }),
    storage: or({ session: { set: async (values) => { Object.assign(kept, values); } } }),
    tabs: or({ sendMessage: async (tab, { type }, { frameId }) => { if (tab === MOODLE && type === 'GET_PAGE_CONTEXT' && frameId === 0) return { ok: true }; throw new Error('Receiving end does not exist.'); } })
  });
  const world = createContext({ chrome, importScripts() {}, console, URL, URLSearchParams, setTimeout, clearTimeout, structuredClone, self: { addEventListener() {} } });
  for (const file of ['core/state.js', 'background.js']) runInContext(readFileSync(new URL(`../extension/${file}`, import.meta.url), 'utf8'), world, { filename: file });
  const [inMoodle, elsewhere, notDrive] = ['a', 'b', 'c'].map((letter) => letter.repeat(20));
  const player = (id, tab, url = `https://drive.google.com/file/d/${id}/preview`) => hear({ type: 'DRIVE_STREAMS', id, title: 'Óra', streams: { progressiveTranscodes: [] } }, { url, tab: { id: tab } }, () => {});
  player(inMoodle, MOODLE);
  player(elsewhere, OTHER);
  player(notDrive, MOODLE, 'https://drive.google.com.example.org/file');
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.deepEqual(Object.keys(kept), [`drive:${inMoodle}`]);
  assert.equal(kept[`drive:${inMoodle}`].title, 'Óra');
}

console.log('Downloads: all checks passed');

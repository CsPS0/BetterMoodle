#!/usr/bin/env node
// Tests the names of downloaded files in Firefox (extension/core/download-name.js).
// Usage: node scripts/test-downloads.mjs

import assert from 'node:assert/strict';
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

console.log('Downloads: all checks passed');

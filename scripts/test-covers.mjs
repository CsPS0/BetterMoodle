#!/usr/bin/env node
// Tests which picture a course gets (extension/content/covers.js). The Android app checks the same names in CoreTest.
// Usage: node scripts/test-covers.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../extension/content/covers.js';

const { subjectOf, colourOf } = globalThis.BetterMoodleCovers;

const names = readFileSync(new URL('covers-names.txt', import.meta.url), 'utf8').split(/\r?\n/).filter((line) => line.includes('\t'));
assert.ok(names.length > 30);
for (const line of names) {
  const [name, subject] = line.split('\t');
  assert.equal(subjectOf(name) || '-', subject, name);
}

// The colours of a course are the same everywhere: CoreTest has the same numbers.
assert.deepEqual([24, 48, 49, 21].map(colourOf), [0, 1, 2, 3]);
const ids = [11, 12, 13, 14, 166, 641, 99999];
assert.deepEqual(ids.map(colourOf), ids.map((id) => Number(((BigInt(id) * 2654435761n) >> 8n) % 8n)));

console.log('Covers: OK');

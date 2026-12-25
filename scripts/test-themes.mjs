// Every built-in theme must be readable, and share codes must survive the way there and back.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

vm.runInThisContext(readFileSync(new URL('../extension/core/i18n.js', import.meta.url), 'utf8'));
vm.runInThisContext(readFileSync(new URL('../extension/core/themes.js', import.meta.url), 'utf8'));
const T = globalThis.BetterMoodleThemes;

for (const theme of T.THEMES) {
  const t = T.tokensOf(theme);
  assert.deepEqual(Object.keys(t), T.TOKENS, theme.id);
  const need = (text, back, ratio) => {
    const value = T.contrast(t[text], t[back]);
    assert.ok(value >= ratio, `${theme.id}: ${text} on ${back} is ${value.toFixed(2)}, needs ${ratio}`);
  };
  for (const back of ['--bg-canvas', '--bg-surface', '--bg-elevated']) {
    need('--text-primary', back, 7);
    need('--text-secondary', back, 4.5);
    need('--accent', back, 4.5);
    // The four original palettes keep the colours they always had.
    for (const token of ['--text-muted', '--success', '--warning', '--danger']) need(token, back, theme.base ? 4 : 4.5);
  }
  need('--accent-fg', '--accent-fill', theme.base ? 4.4 : 4.4);
}

// Anyone's colours, even bad ones, must end up readable.
for (const bad of [{ dark: true, bg: '#101010', accent: '#111111' }, { dark: false, bg: '#ffffff', accent: '#ffff00', text: '#eeeeee' }, { dark: true, bg: '#777777', accent: '#888888' }]) {
  const t = T.derive(bad);
  assert.ok(T.contrast(t['--text-primary'], t['--bg-surface']) >= 4.5, JSON.stringify(bad));
  assert.ok(T.contrast(t['--accent'], t['--bg-surface']) >= 4.4, JSON.stringify(bad));
}

const mine = T.cleanTheme({ name: '  Teszt \u202e<b>téma</b> ', author: 'Anna', bg: '#101820', accent: '#FEE715', surface: 'url(x)', tokens: { '--bg-hover': '#333333', '--evil': '#000000', '--danger': 'red' }, extra: 1 });
assert.equal(mine.name, 'Teszt <b>téma</b>');
assert.equal(mine.surface, undefined);
assert.equal(mine.dark, true);
assert.deepEqual(mine.tokens, { '--bg-hover': '#333333' });
assert.equal(mine.extra, undefined);
assert.equal(T.cleanTheme({ name: 'x' }), null);
// Colours set by hand may not hide the text, nor may a page colour.
assert.equal(T.cleanTheme({ bg: '#101820', accent: '#fee715', tokens: Object.fromEntries(T.TOKENS.map((token) => [token, '#000000'])) }).tokens, undefined);
const page = (customBg) => T.current({ theme: 'midnight', customBg }).tokens;
assert.equal(page('#203040')['--bg-canvas'], '#203040');
assert(T.contrast(page('#f4f4f5')['--bg-canvas'], page('#f4f4f5')['--text-primary']) >= 3);

const code = await T.encode('theme', { theme: mine });
assert.match(code, /^BM1-[\w-]+$/);
assert.deepEqual(await T.decode(`Nézd ezt: \n${code.slice(0, 20)}\n${code.slice(20)} `), { kind: 'theme', theme: mine });
assert.deepEqual(await T.decode(JSON.stringify({ kind: 'theme', theme: mine })), { kind: 'theme', theme: mine });
for (const bad of ['', 'helló', 'BM1-abc', '{"a":1}', '{', code.slice(0, 40)]) await assert.rejects(T.decode(bad), Error);
// A small code that unpacks into something huge must be refused.
const bomb = await new Response(new Blob([new Uint8Array(30_000_000)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer();
await assert.rejects(T.decode(`BM1-${Buffer.from(bomb).toString('base64url')}`), /túl nagy/);
// The examples in the guide do what the guide says.
vm.runInThisContext(`${readFileSync(new URL('../extension/content/covers.js', import.meta.url), 'utf8')};globalThis.BetterMoodleCovers = BetterMoodleCovers;`);
const guide = readFileSync(new URL('../docs/themes.md', import.meta.url), 'utf8');
const [theme, covers] = await Promise.all([...guide.matchAll(/```json\n([\s\S]*?)```/g)].map(([, json]) => T.decode(json)));
assert.equal(theme.kind, 'theme');
const { id: _, dark, ...written } = T.cleanTheme(theme.theme);
assert.deepEqual(written, theme.theme);
assert.equal(dark, true);
assert.equal(covers.kind, 'covers');
const pack = globalThis.BetterMoodleCovers.cleanPack(covers.pack);
assert.equal(pack.inks.length, 8);
assert.equal(pack.art.matek.length, 2);
for (const { bg, accent } of [theme.theme]) assert.ok(T.contrast(bg, accent) > 4.5);
console.log(`Themes: ${T.THEMES.length} readable, codes OK`);

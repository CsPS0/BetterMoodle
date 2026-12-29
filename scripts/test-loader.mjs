// Does the loading screen come when it should, and go again? On a page loader.js swallows its own errors
// (it must never stop Moodle), so nothing else would tell. node scripts/test-loader.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../extension/content/loader.js', import.meta.url), 'utf8');
const KEPT = { root: 'https://moodle.example.org/iskola', bg: '#09090b', text: '#f4f4f5', fill: 'rgba(37, 99, 235, 1)', style: 'lapozo', still: false, label: 'Loading' };

/** Runs loader.js at the very start of a page, with as much of a page as it touches. */
function open(address, { kept = KEPT, type = 'text/html', framed = false } = {}) {
  const element = (tag) => ({
    tag, attributes: {}, children: [], style: {}, parent: null,
    append(...added) { for (const child of added) { child.parent = this; this.children.push(child); } },
    remove() { if (this.parent) this.parent.children.splice(this.parent.children.indexOf(this), 1); this.parent = null; },
    setAttribute(name, value) { this.attributes[name] = value; },
    removeAttribute(name) { delete this.attributes[name]; },
    attachShadow() { this.shadow = element('shadow'); return this.shadow; },
    animate: () => ({ finished: { then: (done) => done() } })
  });
  const html = element('html'), timers = [], storage = new Map(kept ? [['bm_boot', JSON.stringify(kept)]] : []);
  const page = {
    location: new URL(address), setTimeout: (run, ms) => timers.push({ run, ms }),
    document: { documentElement: html, readyState: 'loading', contentType: type, createElement: element, createElementNS: (_, tag) => element(tag) },
    localStorage: { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value), removeItem: (key) => storage.delete(key) }
  };
  page.window = page;
  page.top = framed ? {} : page;
  vm.runInNewContext(source, page, { filename: 'loader.js' });
  return { html, timers, storage, loader: page.BetterMoodleLoader, cover: () => html.children.find((child) => child.id === 'mp-loader') };
}

const course = 'https://moodle.example.org/iskola/course/view.php?id=2';
{
  const page = open(course), cover = page.cover();
  assert(cover, 'an ordinary page is covered while it loads');
  assert.equal(cover.attributes['aria-label'], 'Loading', 'the cover says what it is, in the language of the user');
  assert.match(cover.style.cssText, /background: #09090b/);
  assert.equal(cover.shadow.children.length, 2, 'its style and its drawing');
  page.loader.hide();
  assert(!page.cover(), 'and it goes when the page is ready');
  page.loader.hide(); // any number of times
}
{
  const page = open(course);
  page.timers.find((timer) => timer.ms >= 3000).run();
  assert(!page.cover(), 'it takes itself away when nobody else does');
}
assert.equal(open(course, { kept: { ...KEPT, label: undefined } }).cover()?.attributes['aria-label'], 'Betöltés', 'what an older version left behind is enough');

const { loader } = open(course);
for (const [style] of loader.STYLES) {
  assert(loader.draw(style), `the drawing "${style}"`);
  assert(open(course, { kept: { ...KEPT, style, still: true } }).cover(), `a page with the drawing "${style}"`);
}

const bare = {
  'the first visit, before content.js has seen the site': [course, { kept: null }],
  'another part of the same address': ['https://moodle.example.org/iskolaujsag/index.php'],
  'a frame': [course, { framed: true }],
  'something that is no page': [course, { type: 'image/png' }],
  'a file': ['https://moodle.example.org/iskola/pluginfile.php/12/mod_resource/content/1/lap.html'],
  'an update of Moodle': ['https://moodle.example.org/iskola/admin/index.php?confirmupgrade=1'],
  'a colour that is none': [course, { kept: { ...KEPT, bg: 'red; } * { display: none' } }]
};
for (const [what, args] of Object.entries(bare)) assert(!open(...args).cover(), `no loading screen: ${what}`);

const signIn = open('https://moodle.example.org/iskola/login/index.php');
assert(!signIn.cover() && 'data-mp-login' in signIn.html.attributes, 'the sign-in page is only marked');

{
  const page = open(course);
  page.loader.remember(null);
  assert(!page.storage.has('bm_boot'), 'switched off: the next page is not covered');
}

console.log('test-loader: ok');

// What a report of a problem says about the browser, and that it says nothing about the user: node scripts/test-report.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
globalThis.document = { documentElement: { lang: '' } };
for (const name of ['i18n', 'words', 'report']) runInThisContext(file(`extension/core/${name}.js`));
const { device, text, address } = globalThis.BetterMoodleReport;

// The web app's copy differs only in the version, which is the extension's.
const { version } = JSON.parse(file('extension/manifest.json'));
assert.equal(file('webapp/js/report.js'), file('extension/core/report.js').replace("const VERSION = '';", `const VERSION = '${version}';`), 'node scripts/covers.mjs');

const chrome = (rest, tail = '') => `Mozilla/5.0 (${rest}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36${tail}`;
const apple = (rest, tail) => `Mozilla/5.0 (${rest}) AppleWebKit/605.1.15 (KHTML, like Gecko) ${tail}`;
const windows = 'Windows NT 10.0; Win64; x64';
const iphone = 'iPhone; CPU iPhone OS 18_7 like Mac OS X';
for (const [userAgent, expected, more] of [
  [chrome(windows), 'Chrome 143, Windows'],
  [chrome(windows), 'Brave 143, Windows', { brave: {} }],
  [chrome(windows, ' Edg/143.0.0.0'), 'Edge 143, Windows'],
  [chrome(windows, ' OPR/127.0.0.0'), 'Opera 127, Windows'],
  ['Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:146.0) Gecko/20100101 Firefox/146.0', 'Firefox 146, Windows'],
  [chrome('Linux; Android 10; K').replace('Safari', 'Mobile Safari'), 'Chrome 143, Android'],
  ['Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36', 'Samsung Internet 29, Android'],
  [chrome('X11; CrOS x86_64 14541.0.0'), 'Chrome 143, ChromeOS'],
  [chrome('X11; Linux x86_64'), 'Chrome 143, Linux'],
  [apple(iphone, 'Version/26.1 Mobile/15E148 Safari/604.1'), 'Safari 26, iPhone'],
  [apple(iphone, 'CriOS/143.0.0.0 Mobile/15E148 Safari/604.1'), 'Chrome 143, iPhone'],
  [apple('Macintosh; Intel Mac OS X 10_15_7', 'Version/26.1 Safari/605.1.15'), 'Safari 26, macOS'],
  [apple('Macintosh; Intel Mac OS X 10_15_7', 'Version/26.1 Safari/605.1.15'), 'Safari 26, iPad', { maxTouchPoints: 5 }],
  ['Something/1.0', 'Something/1.0']
]) assert.equal(device({ userAgent, ...more }), expected);

Object.defineProperty(globalThis, 'navigator', { value: { userAgent: chrome(windows), maxTouchPoints: 0 }, configurable: true });
const report = text({ where: 'bővítmény', version: '9.8.7', theme: { id: 'midnight', name: 'Éjfél' }, more: ['Kiegészítők: jegyzet'] });
assert.equal(report, 'Mi történt?\n\n\nMit csináltál előtte?\n\n\nBetterMoodle 9.8.7 (bővítmény)\nChrome 143, Windows\nNyelv: hu-HU\nKinézet: Éjfél\nKiegészítők: jegyzet');
// The name that somebody gave a theme may be their own.
const own = text({ where: 'x', theme: { id: 'sajat-1', name: 'Minta Anna témája' }, original: true });
assert.ok(!own.includes('Anna') && own.includes('Kinézet: saját téma, eredeti'));

// GitHub shows an error page for a parameter that the user has no right to, such as labels. There is only the text.
const url = new URL(address(`${report} & #1 + 50%`));
assert.deepEqual([url.origin + url.pathname, [...url.searchParams]], ['https://github.com/CsPS0/BetterMoodle/issues/new', [['body', `${report} & #1 + 50%`]]]);

console.log('Reports: OK');

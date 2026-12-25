// The picture that a link to the website shows in Discord, Messenger and the like, one for each language:
// website/assets/link-hu.png, link-en.png, link-de.png (1200x630), and the small picture of the Chrome Web
// Store without a sentence, docs/store/tile.png (440x280). Needs a Chromium browser:
//   node scripts/link-pictures.mjs                      looks for Chrome, Edge, Brave and Chromium
//   BROWSER=/path/to/chrome node scripts/link-pictures.mjs
// Those apps keep a picture for weeks. After a change, raise the number behind "?v=" in website/index.html.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BOX, INKS, SUBJECTS } from './covers-art.mjs';
import { PAGES, SITE } from './site-words.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS = join(ROOT, 'website', 'assets');
const WIDTH = 1200;
const HEIGHT = 630;

// What the website itself does not say; the rest is in site-words.mjs.
const WORDS = {
  'Androidra és böngészőbe': ['For Android and your browser', 'Für Android und den Browser'],
  'Hálózati ismeretek': ['Networking', 'Netzwerktechnik'],
  'Magyar irodalom': ['Hungarian literature', 'Ungarische Literatur'],
  'Unit 5 test': ['Unit 5 test', 'Unit 5 Test'],
  'Holnap 20:00': ['Tomorrow 20:00', 'Morgen 20:00'],
  'Holnap 23:59': ['Tomorrow 23:59', 'Morgen 23:59'],
  'Vasárnap 10:15': ['Sunday 10:15', 'Sonntag 10:15']
};
const say = (text, language) => (language === 'hu' ? text : (WORDS[text] || SITE[text])[language === 'en' ? 0 : 1]);
const TITLE = 'Minden Moodle-feladatod egy listában';
const WHERE = 'Androidra és böngészőbe';

// Columns of the wall: [drawing, ink, name, assignment, when]. The first ones carry a task, the way the app shows it.
const WALL = [
  [['zene', 7], ['halozat', 0, 'Hálózati ismeretek', 'Packet Tracer labor', 'Holnap 20:00'], ['foldrajz', 4], ['python', 3]],
  [['kemia', 6], ['matek', 1, 'Matematika 11.B', '3. házi feladat', 'Holnap 23:59'], ['tortenelem', 5], ['robotika', 0]],
  [['csillag', 3], ['magyar', 2, 'Magyar irodalom', 'Olvasónapló', '2 napja lejárt'], ['biologia', 4], ['media', 7]],
  [['muveszet', 0], ['nyelv', 3, 'Angol B2', 'Unit 5 test', 'Vasárnap 10:15'], ['fizika', 7], ['konyha', 1]]
];

const drawing = (name, ink) => SUBJECTS.find(([id]) => id === name)[2].map(([role, d, width]) => (width
  ? `<path fill="none" stroke="${INKS[ink][role]}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`
  : `<path fill="${INKS[ink][role]}" fill-rule="evenodd" d="${d}"/>`)).join('');
const book = ([name, ink, title, task, when], language) => `<div class="book" style="background:${INKS[ink].ground}">
  <svg viewBox="${BOX.join(' ')}">${drawing(name, ink)}</svg>
  ${title ? `<div class="label"><b>${say(title, language)}</b><span>${say(task, language)}</span><small${when === '2 napja lejárt' ? ' class="late"' : ''}>${say(when, language)}</small></div>` : ''}
</div>`;

const page = (language, tile) => `<!DOCTYPE html><html lang="${language}"><meta charset="utf-8"><style>
@font-face { font-family: Gabarito; src: url("${pathToFileURL(join(ASSETS, 'gabarito.woff2'))}"); font-weight: 400 900; }
* { box-sizing: border-box; margin: 0; }
body { position: relative; width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; background: #121215; color: #f4f4f5; font-family: Gabarito; }
.wall { position: absolute; left: 676px; top: -268px; display: flex; gap: 22px; transform: rotate(-9deg); transform-origin: 0 50%; }
.column { display: grid; gap: 22px; align-content: start; }
.column:nth-child(2n) { margin-top: 74px; }
.book { position: relative; width: 236px; height: 311px; overflow: hidden; border-radius: 5px 9px 9px 5px; box-shadow: 0 10px 22px rgb(0 0 0 / .45); }
.book svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.book::after { content: ""; position: absolute; inset: 0 auto 0 0; width: 9px; background: rgb(0 0 0 / .17); }
.label { position: absolute; inset: 0 0 auto; height: 112px; padding: 17px 14px 0 24px; background: #fff; color: #12201f; }
.label b { display: block; font-size: 23px; line-height: 1.1; font-weight: 700; white-space: nowrap; }
.label span { display: block; margin-top: 9px; font-size: 18px; line-height: 1.15; font-weight: 600; white-space: nowrap; }
.label small { font-size: 17px; line-height: 1.3; font-weight: 500; color: #52525b; }
.label .late { color: #b91c1c; }
.text { position: absolute; left: 56px; top: 0; bottom: 0; width: 570px; display: flex; flex-direction: column; justify-content: center; }
.name { display: flex; align-items: center; gap: 16px; font-size: 38px; font-weight: 700; }
.name img { width: 58px; height: 58px; }
h1 { margin: 34px 0 30px; font-size: 78px; line-height: .98; font-weight: 800; letter-spacing: -.02em; text-wrap: balance; }
p { font-size: 33px; font-weight: 500; color: #c4c4cc; }
${tile ? '.wall { left: 548px; } .name { flex-direction: column; align-items: flex-start; gap: 34px; font-size: 71px; } .name img { width: 150px; height: 150px; }' : ''}
</style><body>
<div class="wall">${WALL.map((column) => `<div class="column">${column.map((one) => book(tile ? one.slice(0, 2) : one, language)).join('')}</div>`).join('')}</div>
<div class="text"><div class="name"><img src="${pathToFileURL(join(ASSETS, 'logo.svg'))}" alt="">BetterMoodle</div>${tile ? '' : `<h1>${say(TITLE, language)}</h1><p>${say(WHERE, language)}</p>`}</div>
</body></html>`;

const browsers = [process.env.BROWSER, ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA].filter(Boolean).flatMap((at) => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'BraveSoftware/Brave-Browser/Application/brave.exe'].map((file) => join(at, file))),
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
const browser = browsers.find((file) => existsSync(file));
if (!browser) { console.error('No Chromium browser found. Give one in BROWSER.'); process.exit(1); }

// A browser on its own for this, spoken to over its debugging port.
const work = mkdtempSync(join(tmpdir(), 'link-pictures-'));
const running = spawn(browser, ['--headless=new', '--hide-scrollbars', '--no-first-run', '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${work}`, 'about:blank'], { stdio: 'ignore' });
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
try {
  const portFile = join(work, 'DevToolsActivePort');
  for (let i = 0; !existsSync(portFile) && i < 100; i++) await wait(100);
  const [port] = readFileSync(portFile, 'utf8').split('\n');
  const [tab] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter(({ type }) => type === 'page');
  const socket = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((done, failed) => { socket.onopen = done; socket.onerror = failed; });
  let last = 0;
  const waiting = new Map();
  socket.onmessage = ({ data }) => { const { id, result, error } = JSON.parse(data); waiting.get(id)?.[error ? 1 : 0](error ? new Error(error.message) : result); };
  const send = (method, params = {}) => new Promise((done, failed) => { waiting.set(++last, [done, failed]); socket.send(JSON.stringify({ id: last, method, params })); });

  const pictures = [...PAGES.map(({ id }) => ({ id, width: WIDTH, scale: 1, file: `website/assets/link-${id}.png` })), { id: 'tile', width: 990, scale: 440 / 990, file: 'docs/store/tile.png' }];
  for (const { id, width, scale, file } of pictures) {
    await send('Emulation.setDeviceMetricsOverride', { width, height: HEIGHT, deviceScaleFactor: scale, mobile: false });
    const html = join(work, `${id}.html`);
    writeFileSync(html, page(id === 'tile' ? 'en' : id, id === 'tile'));
    await send('Page.navigate', { url: pathToFileURL(html).href });
    const ready = `new Promise((done) => { const look = () => (document.readyState === 'complete' && location.pathname.endsWith('/${id}.html') ? document.fonts.ready.then(() => done(document.fonts.check('700 20px Gabarito'))) : setTimeout(look, 50)); look(); })`;
    const { result } = await send('Runtime.evaluate', { expression: ready, awaitPromise: true });
    if (result.value !== true) throw new Error('The font did not load');
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    const png = Buffer.from(data, 'base64');
    writeFileSync(join(ROOT, file), png);
    console.log(`${file}: ${Math.round(png.length / 1024)} KB`);
  }
  await send('Browser.close').catch(() => {});
} finally {
  running.kill();
  await wait(500);
  rmSync(work, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

// ==========================================================================
// BetterMoodle - Video Download Window
// ==========================================================================
// Saves one Google Drive video. The data is collected in the extension's private storage first
// (a lecture does not fit in memory), then handed to the browser's own download list.

import { joinMp4, Mp4Error } from './mp4.js';
import { fileName, hasStreams, videoOptions } from './streams.js';

const { tr } = BetterMoodleI18n;

const $ = (id) => document.getElementById(id);
const CHUNK = 10 * 1024 * 1024;
const RETRIES = 4;

const params = new URLSearchParams(location.search);
const job = `video-${crypto.randomUUID()}.mp4`;
let options = [];
let title = params.get('title') || '';
let running = null;
let downloadId = null;
let next; // what the main button does when there is no saved file to show

class HttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

const megabytes = (bytes) => (bytes >= 1024 ** 3
  ? `${BetterMoodleI18n.number(bytes / 1024 ** 3, 1)} GB`
  : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`);

function show(status, { tone = '', main = '', cancel = false, bar = null } = {}) {
  $('status').textContent = status;
  $('status').dataset.tone = tone;
  $('main').textContent = main;
  $('main').hidden = !main;
  $('cancel').hidden = !cancel;
  $('bar').hidden = bar === null;
  if (bar !== null) $('bar').value = bar;
  $('quality').disabled = cancel;
}

/** Downloads a stream piece by piece and continues after a dropped connection. */
async function* read(input, signal, onBytes) {
  let at = 0;
  let total = Infinity;
  let failures = 0;
  while (at < total) {
    try {
      const response = await fetch(input.url, {
        headers: { Range: `bytes=${at}-${Math.min(at + CHUNK, total) - 1}` },
        credentials: 'include',
        signal
      });
      if (response.status !== 206 && !(response.status === 200 && at === 0)) throw new HttpError(response.status);
      const range = /\/(\d+)$/.exec(response.headers.get('Content-Range') || '');
      total = range ? Number(range[1]) : at + Number(response.headers.get('Content-Length') || input.size);
      input.size = total;
      const body = response.body.getReader();
      for (;;) {
        const { value, done } = await body.read();
        if (done) break;
        at += value.length;
        failures = 0;
        onBytes(value.length);
        yield value;
      }
    } catch (error) {
      const refused = error instanceof HttpError && error.status < 500 && error.status !== 429;
      if (signal.aborted || refused || ++failures > RETRIES) throw error;
      await new Promise((resolve) => setTimeout(resolve, 1000 * 2 ** failures));
      signal.throwIfAborted();
    }
  }
}

/** The size of a choice as the server tells it, from a one-byte request per stream. */
async function realSize(inputs) {
  const sizes = await Promise.all(inputs.map(async ({ url }) => {
    const response = await fetch(url, { headers: { Range: 'bytes=0-0' }, credentials: 'include' });
    await response.body?.cancel();
    return Number(/\/(\d+)$/.exec(response.headers.get('Content-Range') || '')?.[1]);
  }));
  return sizes.reduce((sum, size) => sum + size, 0) || 0;
}

async function storage() {
  return navigator.storage.getDirectory();
}

/** Removes what closed or crashed download windows left behind. */
async function cleanUp() {
  const root = await storage();
  const { held } = await navigator.locks.query();
  const active = new Set(held.map((lock) => lock.name));
  for await (const name of root.keys()) {
    if (name.startsWith('video-') && !active.has(name)) await root.removeEntry(name).catch(() => {});
  }
}

async function collect(option, signal) {
  const inputs = option.inputs.map((input) => ({ ...input }));
  const started = performance.now();
  let received = 0;
  let painted = 0;
  const onBytes = (count) => {
    received += count;
    const now = performance.now();
    if (now - painted < 200) return;
    painted = now;
    const total = inputs.every((i) => i.size) ? inputs.reduce((n, i) => n + i.size, 0) : 0;
    const speed = received / ((now - started) / 1000);
    const left = Math.round((total - received) / speed);
    const time = total && now - started > 3000 ? tr(', még {1}', left >= 60 ? tr('{1} perc', Math.round(left / 60)) : tr('{1} mp', Math.max(left, 1))) : '';
    show(total ? `${megabytes(received)} / ${megabytes(total)}${time}` : megabytes(received), { cancel: true, bar: total ? received / total : 0 });
  };

  const file = await (await storage()).getFileHandle(job, { create: true });
  const out = await file.createWritable();
  try {
    let end = 0;
    const output = {
      async write(data) {
        await out.write({ type: 'write', position: end, data });
        end += data.length;
      },
      writeAt: (position, data) => out.write({ type: 'write', position, data })
    };
    const streams = inputs.map((input) => read(input, signal, onBytes));
    if (streams.length === 1 && !option.silent) {
      let first = true;
      for await (const data of streams[0]) {
        if (first && String.fromCharCode(...data.subarray(4, 8)) !== 'ftyp') throw new Mp4Error('unsupported');
        first = false;
        await output.write(data);
      }
    } else await joinMp4(streams, output);
    await out.close();
  } catch (error) {
    await out.abort().catch(() => {});
    throw error;
  }
  return file.getFile();
}

/** Gives the finished file to the browser and waits until it is saved. */
async function save(file) {
  const url = URL.createObjectURL(file);
  try {
    downloadId = await chrome.downloads.download({ url, filename: fileName(title || 'video') }); // only the file needs a name
    for (;;) {
      const [item] = await chrome.downloads.search({ id: downloadId });
      if (!item || item.state === 'interrupted') throw new Error(item?.error || 'interrupted');
      if (item.state === 'complete') return item;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Refreshing is enough where the page shows the video; elsewhere only a new download loads the player.
const newLink = () => tr('Frissítsd a Moodle-oldalt, és nyomd meg itt az Újra gombot. Ha ez nem segít, indítsd újra onnan a letöltést.');

function explain(error) {
  if (error instanceof HttpError) {
    return error.status === 403 || error.status === 410
      ? tr('A Google nem adta ki a videót, vagy lejárt a linkje. {1}', newLink())
      : tr('A Google szervere hibát jelzett ({1}). Próbáld újra később.', error.status);
  }
  if (error instanceof Mp4Error) {
    return error.message === 'protected'
      ? tr('Ez a videó másolásvédett, ezért nem menthető.')
      : tr('A videó formátumát nem sikerült feldolgozni. Válassz másik minőséget.');
  }
  if (error.name === 'QuotaExceededError') return tr('Nincs elég szabad hely a gépen. Válassz kisebb minőséget, vagy szabadíts fel helyet.');
  if (error.message === 'USER_CANCELED') return tr('Megszakítottad a mentést.');
  return tr('Megszakadt a letöltés. Ellenőrizd az internetkapcsolatot, és próbáld újra.');
}

async function start() {
  const option = options[$('quality').selectedIndex];
  const abort = new AbortController();
  running = abort;
  downloadId = null;
  next = start;
  show(tr('Kapcsolódás'), { cancel: true, bar: 0 });
  try {
    const file = await collect(option, abort.signal);
    show(tr('Mentés a Letöltések mappába'), { bar: 1 });
    await save(file);
    show(option.silent ? tr('Kész. Ehhez a videóhoz nem tartozik hang.') : tr('Kész, a videó a Letöltések mappában van.'), { tone: 'done', main: tr('Megjelenítés a mappában') });
  } catch (error) {
    downloadId = null;
    if (abort.signal.aborted) show(tr('Megszakítva.'), { main: tr('Letöltés') });
    else {
      // These links are dead: forget them, so the next try asks for new ones.
      if (error instanceof HttpError && [403, 410].includes(error.status)) {
        next = tryPrepare;
        await chrome.storage.session.remove(`drive:${params.get('id')}`);
      }
      show(explain(error), { tone: 'error', main: tr('Újra') });
    }
  } finally {
    running = null;
    await (await storage()).removeEntry(job).catch(() => {});
  }
}

/** Reads what the Drive player last told about this video (content/drive-relay.js), then starts. "Újra" comes back here. */
async function prepare() {
  show(tr('Előkészítés')); // the button is gone before anything can be clicked twice
  const key = `drive:${params.get('id')}`;
  const video = (await chrome.storage.session.get(key))[key];
  title = title || video?.title || '';
  if (title) {
    $('title').textContent = $('title').title = title;
    document.title = tr('{1} - letöltés', title);
  }

  const chosen = options[$('quality').selectedIndex]?.height;
  options = videoOptions(video?.streams);
  $('quality').replaceChildren();
  $('qualityRow').hidden = options.length < 2;
  if (!options.length) {
    // A format that cannot be saved will not become one that can, so there is nothing to try again.
    if (hasStreams(video?.streams)) show(tr('A Google olyan formátumban adja ezt a videót, amit a BetterMoodle még nem tud menteni.'), { tone: 'error' });
    else {
      show(video
        ? tr('A Google még nem adott lejátszható változatot. Ha nemrég töltötték fel a videót, várj, amíg a Drive feldolgozza.')
        : tr('Ehhez a videóhoz új link kell. {1}', newLink()), { tone: 'error', main: tr('Újra') });
    }
    return;
  }
  for (const { height, size, inputs } of options) {
    const label = (bytes) => [height ? `${height}p` : tr('Videó'), bytes ? megabytes(bytes) : ''].filter(Boolean).join(', ');
    const choice = new Option(label(size));
    $('quality').append(choice);
    if (!size) realSize(inputs).then((bytes) => { choice.textContent = label(bytes); }).catch(() => {});
  }
  $('quality').selectedIndex = Math.max(0, options.findIndex((option) => option.height === chosen));
  await start();
}

function tryPrepare() {
  next = tryPrepare;
  return prepare().catch(failed);
}

const failed = () => show(tr('Nem sikerült megnyitni a letöltést. Frissítsd a Moodle-oldalt, és próbáld újra.'), { tone: 'error', main: tr('Újra') });

$('main').addEventListener('click', () => (downloadId === null ? next() : chrome.downloads.show(downloadId)));
$('cancel').addEventListener('click', () => running?.abort());
$('quality').addEventListener('change', () => { downloadId = null; show('', { main: tr('Letöltés') }); });
window.addEventListener('beforeunload', (event) => { if (running) event.preventDefault(); });

async function init() {
  BetterMoodleDress.dress(await BetterMoodleDress.read());

  // Held for as long as this window is open, so other windows leave its file alone.
  navigator.locks.request(job, () => new Promise(() => {}));
  await cleanUp().catch(() => {});
  await tryPrepare();
}

next = tryPrepare;
init().catch(failed);

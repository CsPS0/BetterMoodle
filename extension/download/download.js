// ==========================================================================
// BetterMoodle - Video Download Window
// ==========================================================================
// Saves one Google Drive video. The data is collected in the extension's private storage first
// (a lecture does not fit in memory), then handed to the browser's own download list.

import { joinMp4, Mp4Error } from './mp4.js';
import { fileName, hasStreams, videoOptions } from './streams.js';

const $ = (id) => document.getElementById(id);
const CHUNK = 10 * 1024 * 1024;
const RETRIES = 4;

const params = new URLSearchParams(location.search);
const job = `video-${crypto.randomUUID()}.mp4`;
let options = [];
let title = params.get('title') || '';
let running = null;
let downloadId = null;

class HttpError extends Error {
  constructor(status) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

const megabytes = (bytes) => (bytes >= 1024 ** 3
  ? `${(bytes / 1024 ** 3).toFixed(1).replace('.', ',')} GB`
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
    const time = total && now - started > 3000 ? `, még ${left >= 60 ? `${Math.round(left / 60)} perc` : `${Math.max(left, 1)} mp`}` : '';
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
    downloadId = await chrome.downloads.download({ url, filename: fileName(title) });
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

function explain(error) {
  if (error instanceof HttpError) {
    return error.status === 403 || error.status === 410
      ? 'A Google nem adta ki a videót, vagy lejárt a linkje. Frissítsd a Moodle-oldalt, és indítsd újra a letöltést.'
      : `A Google szervere hibát jelzett (${error.status}). Próbáld újra később.`;
  }
  if (error instanceof Mp4Error) {
    return error.message === 'protected'
      ? 'Ez a videó másolásvédett, ezért nem menthető.'
      : 'A videó formátumát nem sikerült feldolgozni. Válassz másik minőséget.';
  }
  if (error.name === 'QuotaExceededError') return 'Nincs elég szabad hely a gépen. Válassz kisebb minőséget, vagy szabadíts fel helyet.';
  if (error.message === 'USER_CANCELED') return 'Megszakítottad a mentést.';
  return 'Megszakadt a letöltés. Ellenőrizd az internetkapcsolatot, és próbáld újra.';
}

async function start() {
  const option = options[$('quality').selectedIndex];
  const abort = new AbortController();
  running = abort;
  downloadId = null;
  show('Kapcsolódás', { cancel: true, bar: 0 });
  try {
    const file = await collect(option, abort.signal);
    show('Mentés a Letöltések mappába', { bar: 1 });
    await save(file);
    show(option.silent ? 'Kész. Ehhez a videóhoz nem tartozik hang.' : 'Kész, a videó a Letöltések mappában van.', { tone: 'done', main: 'Megjelenítés a mappában' });
  } catch (error) {
    downloadId = null;
    if (abort.signal.aborted) show('Megszakítva.', { main: 'Letöltés' });
    else {
      // These links are dead: forget them, so the next download asks the player for new ones.
      if (error instanceof HttpError && [403, 410].includes(error.status)) await chrome.storage.session.remove(`drive:${params.get('id')}`);
      show(explain(error), { tone: 'error', main: 'Újra' });
    }
  } finally {
    running = null;
    await (await storage()).removeEntry(job).catch(() => {});
  }
}

async function init() {
  const { uiScheme, look } = await chrome.storage.local.get(['uiScheme', 'look']);
  if (['dark', 'light'].includes(uiScheme)) document.documentElement.dataset.uiScheme = uiScheme;
  if (look === 'eredeti') document.documentElement.dataset.look = look;

  const key = `drive:${params.get('id')}`;
  const video = (await chrome.storage.session.get(key))[key];
  title = title || video?.title || 'video';
  $('title').textContent = $('title').title = title;
  document.title = `${title} - letöltés`;

  options = videoOptions(video?.streams);
  if (!options.length) {
    show(hasStreams(video?.streams)
      ? 'A Google olyan formátumban adja ezt a videót, amit a BetterMoodle még nem tud menteni.'
      : 'A Google még nem adott lejátszható változatot. Ha nemrég töltötték fel a videót, várj, amíg a Drive feldolgozza.', { tone: 'error' });
    return;
  }
  for (const { height, size, inputs } of options) {
    const label = (bytes) => [height ? `${height}p` : 'Videó', bytes ? megabytes(bytes) : ''].filter(Boolean).join(', ');
    const choice = new Option(label(size));
    $('quality').append(choice);
    if (!size) realSize(inputs).then((bytes) => { choice.textContent = label(bytes); }).catch(() => {});
  }
  $('qualityRow').hidden = options.length < 2;

  $('main').addEventListener('click', () => (downloadId === null ? start() : chrome.downloads.show(downloadId)));
  $('cancel').addEventListener('click', () => running?.abort());
  $('quality').addEventListener('change', () => { downloadId = null; show('', { main: 'Letöltés' }); });
  window.addEventListener('beforeunload', (event) => { if (running) event.preventDefault(); });

  // Held for as long as this window is open, so other windows leave its file alone.
  navigator.locks.request(job, () => new Promise(() => {}));
  await cleanUp().catch(() => {});
  await start();
}

init().catch(() => show('Nem sikerült megnyitni a letöltést. Frissítsd a Moodle-oldalt, és próbáld újra.', { tone: 'error' }));

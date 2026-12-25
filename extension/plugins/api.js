// ==========================================================================
// BetterMoodle - What a plugin gets: the "bm" object
// The official plugins use it on the page; for everyone else's the sandbox puts the text of this
// function in front of the plugin's code. So it must not use anything from outside itself.
// Everything goes through send(message) and receive(message); docs/plugins.md describes the result.
// ==========================================================================
'use strict';

globalThis.BetterMoodleApi = function BetterMoodleApi(send, host) {
  const waiting = new Map();
  const listeners = new Map();
  const commands = new Map();
  const shown = new Map(); // place -> { render, options, n, json, runs: { n: [functions] } }
  const stops = new Set();
  let counter = 0;
  let run = null;
  let started = false;
  let kept = '';
  let drawing = false;

  const fail = (err) => send(['error', String(err?.stack || err).slice(0, 2000)]);

  // ---- The pieces a plugin builds its display from ---------------------------------------------
  const isProps = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) && !v.$;
  const kidsOf = (args) => args.flat(9).filter((kid) => kid !== null && kid !== undefined && kid !== false && kid !== true && kid !== '')
    .map((kid) => (typeof kid === 'object' ? kid : { $: 'text', text: String(kid) }));
  /** Pieces that hold others: ui.row({ gap: 'small' }, a, b) or ui.row(a, b). */
  const holder = ($) => (...args) => { const props = isProps(args[0]) ? args.shift() : {}; return { ...props, $, kids: kidsOf(args) }; };
  const ui = {
    stack: holder('stack'), row: holder('row'), grid: holder('grid'), box: holder('box'), list: holder('list'),
    title: (text, props) => ({ ...props, $: 'title', text: String(text ?? '') }),
    text: (text, props) => ({ ...props, $: 'text', text: String(text ?? '') }),
    number: (text, props) => ({ ...props, $: 'number', text: String(text ?? '') }),
    badge: (text, props) => ({ ...props, $: 'badge', text: String(text ?? '') }),
    empty: (text, props) => ({ ...props, $: 'empty', text: String(text ?? '') }),
    line: () => ({ $: 'line' }),
    button: (label, onClick, props) => ({ ...props, $: 'button', text: String(label ?? ''), onClick }),
    link: (label, url, props) => ({ ...props, $: 'link', text: String(label ?? ''), url: String(url ?? '') }),
    item: (title, props, ...kids) => ({ ...props, $: 'item', text: String(title ?? ''), kids: kidsOf(kids) }),
    field: (value, onChange, props) => ({ ...props, $: 'field', value: value ?? '', onChange }),
    check: (checked, label, onChange, props) => ({ ...props, $: 'check', value: Boolean(checked), text: String(label ?? ''), onChange }),
    select: (value, options, onChange, props) => ({ ...props, $: 'select', value: value ?? '', options, onChange }),
    segment: (value, options, onChange, props) => ({ ...props, $: 'segment', value: value ?? '', options, onChange }),
    slider: (value, onChange, props) => ({ ...props, $: 'slider', value: Number(value) || 0, onChange }),
    bar: (value, props) => ({ ...props, $: 'bar', value: Number(value) || 0 }),
    ring: (value, props) => ({ ...props, $: 'ring', value: Number(value) || 0 }),
    bars: (values, props) => ({ ...props, $: 'bars', values }),
    days: (values, props) => ({ ...props, $: 'days', values }),
    cover: (art, props) => ({ ...props, $: 'cover', art }),
    flip: (front, back, turned, onClick, props) => ({ ...props, $: 'flip', front: String(front ?? ''), back: String(back ?? ''), value: Boolean(turned), onClick })
  };

  /** Draws one place again and sends it if it is different. Functions stay here; the page only gets their numbers. */
  function draw(place) {
    const entry = shown.get(place);
    const runs = [];
    const pack = (value, depth) => {
      if (typeof value === 'function') return { fn: runs.push(value) - 1 };
      if (Array.isArray(value)) return depth > 24 ? [] : value.map((v) => pack(v, depth + 1));
      if (value && typeof value === 'object') return depth > 24 ? {} : Object.fromEntries(Object.entries(value).map(([key, v]) => [key, pack(v, depth + 1)]));
      return value;
    };
    const made = entry.render(ui);
    const tree = pack(kidsOf([made]), 0);
    const json = JSON.stringify([tree, entry.options]);
    if (json === entry.json) {
      entry.runs[entry.n] = runs; // the same display with fresh functions behind it
      return;
    }
    entry.runs = { [entry.n]: entry.runs[entry.n], [entry.n + 1]: runs };
    entry.n++;
    entry.json = json;
    send(['show', place, entry.n, JSON.parse(json)[0], entry.options]);
  }

  function redraw() {
    if (drawing || !started) return;
    drawing = true;
    Promise.resolve().then(() => {
      drawing = false;
      for (const place of shown.keys()) {
        try { draw(place); } catch (err) { fail(err); }
      }
    });
  }

  function save() {
    const json = JSON.stringify(bm.data);
    if (json === kept) return;
    kept = json;
    send(['save', JSON.parse(json)]);
  }

  /** Runs something of the plugin's, then keeps its data and shows what changed. */
  async function act(work, ...args) {
    try {
      const result = work(...args);
      save();
      redraw();
      if (result && typeof result.then === 'function') {
        await result;
        save();
        redraw();
      }
    } catch (err) {
      fail(err);
    }
  }

  const call = (name, ...args) => new Promise((resolve, reject) => {
    waiting.set(++counter, { resolve, reject });
    send(['call', counter, name, args]);
  });

  /** Not crypto.randomUUID(): a Moodle at an http address does not have that. */
  const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(12)), (byte) => byte.toString(16).padStart(2, '0')).join('');

  const bm = {
    id: '', version: '', language: 'hu', ui, settings: {}, data: {},

    /** Shows something in one of the plugin's places. render(ui) gives the pieces; it runs again after every change. */
    show(place, render, options = {}) {
      shown.set(place, { render, options, n: shown.get(place)?.n || 0, json: '', runs: {} });
      redraw();
    },
    hide(place) {
      if (shown.delete(place)) send(['hide', place]);
    },
    redraw, save,

    /** Runs work every so many seconds; gives a function that stops it. */
    every(seconds, work) {
      const timer = setInterval(() => act(work), Math.max(0.2, seconds) * 1000);
      const stop = () => { clearInterval(timer); stops.delete(stop); };
      stops.add(stop);
      return stop;
    },
    after(seconds, work) {
      const timer = setTimeout(() => { stops.delete(stop); act(work); }, seconds * 1000);
      const stop = () => { clearTimeout(timer); stops.delete(stop); };
      stops.add(stop);
      return stop;
    },
    /** 'settings', 'data' (changed in another tab), 'courses', 'tasks', 'panel' (the plugin's panel opened or closed) */
    on(event, work) {
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(work);
    },
    onStop(work) { stops.add(work); },
    newId,

    /** Adds a line to the quick search. */
    command(id, title, work, words = '') {
      commands.set(String(id), work);
      send(['command', String(id), String(title), String(words)]);
    },

    courses: () => call('courses'),
    tasks: () => call('tasks'),
    calendar: (from, to) => call('calendar', Number(from), Number(to)),
    page: () => call('page'),
    toast: (text) => { send(['toast', String(text)]); },
    open: (url) => { send(['open', String(url)]); },
    openPanel: () => { send(['panel', true]); },
    closePanel: () => { send(['panel', false]); },
    copy: (text) => call('copy', String(text)),
    download: (name, text) => call('download', String(name), String(text)),
    remind: (reminders) => call('remind', reminders),
    log: (...things) => { send(['log', things.map((t) => (typeof t === 'string' ? t : JSON.stringify(t))).join(' ').slice(0, 2000)]); }
  };
  if (host) bm.host = host;

  const replace = (target, source) => {
    for (const key of Object.keys(target)) delete target[key];
    Object.assign(target, source);
  };

  function receive(message) {
    const [kind, ...rest] = message;
    if (kind === 'start') {
      const [{ id, version, language = 'hu', settings, data }] = rest;
      Object.assign(bm, { id, version, language });
      replace(bm.settings, settings);
      replace(bm.data, data);
      kept = JSON.stringify(bm.data);
      started = true;
      if (run) act(run, bm);
      else fail('A kód nem hívja meg a BetterMoodle.plugin() függvényt.');
    } else if (kind === 'run') {
      const [place, n, index, value] = rest;
      const work = shown.get(place)?.runs[n]?.[index];
      if (work) act(work, value);
    } else if (kind === 'command') {
      if (commands.has(rest[0])) act(commands.get(rest[0]));
    } else if (kind === 'answer') {
      const [n, ok, value] = rest;
      const asked = waiting.get(n);
      waiting.delete(n);
      if (ok) asked?.resolve(value);
      else asked?.reject(new Error(value));
    } else if (kind === 'event') {
      const [name, value] = rest;
      if (name === 'settings') replace(bm.settings, value);
      if (name === 'data') { replace(bm.data, value); kept = JSON.stringify(bm.data); }
      for (const work of listeners.get(name) || []) act(work, value);
      redraw();
    } else if (kind === 'ping') {
      send(['pong']);
    } else if (kind === 'stop') {
      started = false;
      for (const stop of [...stops]) try { stop(); } catch (err) { fail(err); }
      shown.clear();
    }
  }

  return { bm, receive, plugin(work) { run = work; } };
};

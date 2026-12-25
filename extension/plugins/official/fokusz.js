// BetterMoodle, official plugin: focus timer. The end of a part is a moment in time, so it goes on across pages and tabs.
'use strict';

BetterMoodlePlugins.define('fokusz', (bm) => {
  const { tr } = BetterMoodleI18n;
  const NAMES = { tanulas: tr('Tanulás'), szunet: tr('Szünet'), pihenes: tr('Hosszú szünet') };
  const data = bm.data;
  function defaults() {
    data.phase ??= 'tanulas';
    data.round ??= 0; // finished study parts
    data.log ??= {}; // day -> minutes
  }
  defaults();
  bm.on('data', defaults); // it may have been deleted in the settings
  const length = (phase = data.phase) => bm.settings[phase] * 60000;
  const left = () => (data.ends ? Math.max(0, data.ends - Date.now()) : data.left ?? length());
  const key = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const clock = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

  function start() { data.ends = Date.now() + left(); data.left = null; }
  function pause() { data.left = left(); data.ends = 0; }
  function go(phase) { Object.assign(data, { phase, ends: 0, left: null }); }
  function reset() { go('tanulas'); data.round = 0; }

  /** Two soft notes, made here. */
  function chime() {
    try {
      const audio = new AudioContext();
      [[523.25, 0], [783.99, 0.22]].forEach(([hertz, at]) => {
        const tone = new OscillatorNode(audio, { type: 'sine', frequency: hertz });
        const volume = new GainNode(audio, { gain: 0 });
        volume.gain.linearRampToValueAtTime(0.16, audio.currentTime + at + 0.02);
        volume.gain.exponentialRampToValueAtTime(0.0004, audio.currentTime + at + 1.3);
        tone.connect(volume).connect(audio.destination);
        tone.start(audio.currentTime + at);
        tone.stop(audio.currentTime + at + 1.4);
      });
      setTimeout(() => audio.close(), 2500);
    } catch { /* no sound here */ }
  }

  const KEY = 'bm_plugin:fokusz';
  async function finish() {
    const { ends, phase: was } = data;
    const stored = (await chrome.storage.local.get(KEY))[KEY];
    if (stored && stored.ends !== ends) { Object.assign(data, stored); return; } // another tab was faster
    if (was === 'tanulas') {
      const day = key(new Date(ends)); // not today, when the browser was closed since
      data.round++;
      data.log[day] = (data.log[day] || 0) + bm.settings.tanulas;
      for (const old of Object.keys(data.log).sort().slice(0, -90)) delete data.log[old];
    }
    go(was === 'tanulas' ? (data.round % 4 === 0 ? 'pihenes' : 'szunet') : 'tanulas');
    const now = Date.now() - ends < 600000;
    if (now && bm.settings.magatol) start();
    await chrome.storage.local.set({ [KEY]: data });
    if (was === 'tanulas') await bm.host.did('fokusz', bm.settings.tanulas, ends);
    if (!now) return;
    if (bm.settings.hang) chime();
    bm.toast(was === 'tanulas' ? tr('Letelt a tanulás, jöhet a szünet.') : tr('Vége a szünetnek.'));
  }

  // Every open tab counts, but only one may finish a part: the one in front, or a hidden one a little later.
  let finishing = false;
  bm.every(1, async () => {
    if (finishing || !data.ends || Date.now() <= data.ends + (document.hidden ? 2500 : 0)) return;
    finishing = true;
    try { await (globalThis.navigator?.locks ? navigator.locks.request('bettermoodle-fokusz', finish) : finish()); } finally { finishing = false; }
  });

  const minutesOn = (back) => { const d = new Date(); d.setDate(d.getDate() - back); return [d, data.log[key(d)] || 0]; };
  const controls = (ui, wide) => ui.row({ align: wide ? 'center' : '' },
    ui.button(data.ends ? tr('Megállítás') : data.left ? tr('Folytatás') : tr('Indítás'), data.ends ? pause : start, { kind: 'main', icon: data.ends ? 'pause' : 'play' }),
    ui.button(tr('Kihagyás'), () => go(data.phase === 'tanulas' ? 'szunet' : 'tanulas'), { hint: tr('Ugrás a következő szakaszra') }));
  const note = () => (data.phase === 'tanulas' ? tr('{1}. kör a négyből', (data.round % 4) + 1) : tr('Állj fel, igyál egy pohár vizet'));
  const colour = () => (data.phase === 'tanulas' ? 0 : 6);

  bm.show('panel', (ui) => ui.stack({ gap: 'large' },
    ui.segment(data.phase, Object.entries(NAMES), go, { label: tr('Szakasz') }),
    ui.ring(left() / length(), { label: clock(left()), note: note(), size: 'large', colour: colour() }),
    controls(ui, true),
    !Object.keys(data.log).length ? null : ui.stack({ gap: 'small' }, ui.title(tr('Az elmúlt hét nap')),
      ui.bars([6, 5, 4, 3, 2, 1, 0].map((back) => { const [d, n] = minutesOn(back); return { label: BetterMoodleI18n.date(d, { weekday: 'short' }), value: n, text: n ? String(n) : '', now: back === 0, hint: tr('{1} perc', n) }; }), { label: tr('Tanulással töltött percek'), max: 50 }),
      ui.row({ align: 'between' }, ui.text(tr('Ma {1} perc', minutesOn(0)[1]), { size: 'small' }), data.round ? ui.button(tr('Elölről'), reset, { small: true, kind: 'quiet' }) : null))));
  bm.show('dashboard', (ui) => ui.row({ wrap: false, gap: 'large' }, ui.ring(left() / length(), { label: clock(left()), size: 'small', colour: colour() }),
    ui.stack({ gap: 'small' }, ui.title(NAMES[data.phase]), ui.text(note(), { size: 'small' }), controls(ui))));
  bm.command('indit', tr('Fókuszidő indítása vagy megállítása'), () => { if (data.ends) pause(); else start(); bm.toast(data.ends ? tr('Indul: {1}, {2}', BetterMoodleI18n.lower(NAMES[data.phase]), clock(left())) : tr('Megállítva')); }, tr('pomodoro időzítő timer'));
});

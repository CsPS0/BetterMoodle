// BetterMoodle, official plugin: background sound for studying, made by the browser; nothing is downloaded
'use strict';

BetterMoodlePlugins.define('zaj', (bm) => {
  const { tr } = BetterMoodleI18n;
  const SOUNDS = [['eso', tr('Eső')], ['hullam', tr('Hullámok')], ['tuz', tr('Tábortűz')], ['zugas', tr('Egyenletes zúgás')], ['szel', tr('Szél')]];
  const data = bm.data;
  const defaults = () => {
    data.levels ??= { eso: 60, hullam: 0, tuz: 0, zugas: 0, szel: 0 };
    data.all ??= 60;
  };
  defaults();
  bm.on('data', defaults); // it may have been deleted in the settings
  const me = bm.newId(); // the newest page plays, so that two tabs do not rain at once
  let audio = null;
  let out = null;
  const mixers = {};

  /** Ten seconds of noise that joins its own beginning. brown: deeper, like a waterfall far away. */
  function noise(brown) {
    const rate = audio.sampleRate;
    const buffer = audio.createBuffer(2, rate * 10, rate);
    for (let channel = 0; channel < 2; channel++) {
      const samples = buffer.getChannelData(channel);
      let last = 0;
      for (let i = 0; i < samples.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        samples[i] = brown ? last * 3.4 : white * 0.5;
      }
      const seam = Math.floor(rate / 4);
      for (let i = 0; i < seam; i++) {
        const at = samples.length - seam + i;
        samples[at] = samples[at] * (1 - i / seam) + samples[i] * (i / seam);
      }
    }
    return new AudioBufferSourceNode(audio, { buffer, loop: true, loopStart: 0.25, loopEnd: 10 });
  }
  const filter = (type, frequency, Q = 0.6) => new BiquadFilterNode(audio, { type, frequency, Q });
  /** Moves a parameter slowly up and down around its value. */
  function sway(param, hertz, depth) {
    const wave = new OscillatorNode(audio, { frequency: hertz });
    wave.connect(new GainNode(audio, { gain: depth })).connect(param);
    wave.start();
  }

  const MAKE = {
    eso(to) {
      const soft = noise(false);
      soft.connect(filter('highpass', 900)).connect(filter('lowpass', 7200)).connect(new GainNode(audio, { gain: 0.32 })).connect(to);
      const body = noise(true);
      body.connect(new GainNode(audio, { gain: 0.35 })).connect(to);
      return [soft, body];
    },
    hullam(to) {
      const sea = noise(true);
      const swell = new GainNode(audio, { gain: 0.5 });
      sway(swell.gain, 0.09, 0.38);
      sway(swell.gain, 0.053, 0.1);
      const foam = noise(false);
      const crest = new GainNode(audio, { gain: 0.05 });
      sway(crest.gain, 0.09, 0.05);
      sea.connect(filter('lowpass', 900)).connect(swell).connect(to);
      foam.connect(filter('bandpass', 2600, 0.4)).connect(crest).connect(to);
      return [sea, foam];
    },
    tuz(to) {
      const glow = noise(true);
      glow.connect(filter('lowpass', 420)).connect(new GainNode(audio, { gain: 0.5 })).connect(to);
      const crackle = audio.createBuffer(1, audio.sampleRate * 9, audio.sampleRate);
      const samples = crackle.getChannelData(0);
      for (let n = 0; n < 95; n++) {
        const at = Math.floor(Math.random() * (samples.length - 2000));
        const loud = Math.random() ** 3 * 0.9 + 0.05;
        const long = 120 + Math.random() * 900;
        for (let i = 0; i < long; i++) samples[at + i] += (Math.random() * 2 - 1) * loud * Math.exp((-6 * i) / long);
      }
      const pops = new AudioBufferSourceNode(audio, { buffer: crackle, loop: true });
      pops.connect(filter('bandpass', 2300, 0.5)).connect(new GainNode(audio, { gain: 1.1 })).connect(to);
      return [glow, pops];
    },
    zugas(to) { const hum = noise(true); hum.connect(new GainNode(audio, { gain: 0.75 })).connect(to); return [hum]; },
    szel(to) {
      const air = noise(false);
      const whistle = filter('bandpass', 480, 2.2);
      sway(whistle.frequency, 0.11, 210);
      sway(whistle.frequency, 0.037, 130);
      const gusts = new GainNode(audio, { gain: 0.5 });
      sway(gusts.gain, 0.071, 0.3);
      air.connect(whistle).connect(gusts).connect(to);
      return [air];
    }
  };

  function levels() {
    if (!audio) return;
    out.gain.setTargetAtTime(((data.all / 100) ** 2) * 0.9, audio.currentTime, 0.12);
    for (const [id] of SOUNDS) {
      const level = data.levels[id] || 0;
      if (level && !mixers[id]) {
        const gain = new GainNode(audio, { gain: 0 });
        gain.connect(out);
        mixers[id] = gain;
        MAKE[id](gain).forEach((source) => source.start());
      }
      mixers[id]?.gain.setTargetAtTime((level / 100) ** 2, audio.currentTime, 0.2);
    }
  }
  function play() {
    data.on = true;
    data.tab = me;
    if (!audio) {
      audio = new AudioContext();
      out = new GainNode(audio, { gain: 0 });
      out.connect(audio.destination);
    }
    audio.resume().catch(() => {});
    levels();
  }
  function silence() {
    const old = audio;
    audio = null;
    for (const id of Object.keys(mixers)) delete mixers[id];
    if (!old) return;
    out.gain.setTargetAtTime(0, old.currentTime, 0.08);
    setTimeout(() => old.close(), 500);
  }
  const stop = () => { data.on = false; silence(); };

  bm.show('panel', (ui) => ui.stack({ gap: 'large' },
    ui.row(ui.button(data.on ? tr('Kikapcsolás') : tr('Bekapcsolás'), data.on ? stop : play, { kind: 'main', icon: data.on ? 'pause' : 'play' }), data.on && data.tab !== me ? ui.text(tr('Egy másik lapon szól.'), { size: 'small' }) : null),
    ui.slider(data.all, (v) => { data.all = v; levels(); }, { label: tr('Hangerő') }),
    ui.stack({ gap: 'small' }, ui.title(tr('Keverd ki a sajátodat')), SOUNDS.map(([id, name]) => ui.slider(data.levels[id] || 0, (v) => { data.levels[id] = v; levels(); }, { label: name })))));
  bm.command('kapcsol', tr('Háttérzaj be- vagy kikapcsolása'), () => (data.on ? stop() : play()), tr('zene eső hang'));
  bm.on('data', () => { if (!data.on || data.tab !== me) silence(); else levels(); });
  bm.onStop(silence);
  // It was on when the last page was left: it goes on here, at the latest after the first click.
  if (data.on) {
    play();
    addEventListener('pointerdown', () => audio?.resume().catch(() => {}), { once: true });
  }
});

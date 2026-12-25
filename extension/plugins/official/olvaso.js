// BetterMoodle, official plugin: the text of a page alone, in large letters, also read aloud
'use strict';

BetterMoodlePlugins.define('olvaso', (bm) => {
  const { tr } = BetterMoodleI18n;
  const { h, icon, FONTS } = BetterMoodleUI;
  const data = bm.data;
  const defaults = () => {
    data.size ??= 20;
    data.font ??= 'talpas';
    data.wide ??= 680;
  };
  defaults();
  bm.on('data', defaults); // it may have been deleted in the settings
  const PAPERS = { papir: [tr('Papír'), '#f7f1e3', '#2b2620'], feher: [tr('Fehér'), '#ffffff', '#17181c'], este: [tr('Este'), '#16181d', '#d9dce3'], zold: [tr('Tábla'), '#1d3b31', '#e8efe6'] };
  const KEEP = new Set(['H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'B', 'STRONG', 'I', 'EM', 'U', 'SUB', 'SUP', 'BR', 'IMG', 'A', 'FIGURE', 'FIGCAPTION', 'HR']);
  const SKIP = '#mp-course-hero, #mp-module-header, .mp-plugins, .mp-activity-actions, script, style, noscript, iframe, form, button, input, select, textarea, nav, .activity-navigation, .submissionstatustable, .completion-info, [data-region="activity-information"], .visually-hidden, .sr-only, .accesshide, [hidden]';

  /** A copy of what there is to read, made of plain elements only: no classes, no scripts, no forms. */
  function article() {
    const root = document.querySelector('#region-main [role="main"], #region-main');
    if (!root || document.body.id === 'page-my-index') return null;
    const copy = (node) => {
      if (node.nodeType === 3) return node.data.trim() ? [document.createTextNode(node.data)] : [];
      if (node.nodeType !== 1 || node.matches(SKIP)) return [];
      const kids = [...node.childNodes].flatMap(copy);
      if (!KEEP.has(node.tagName)) return node.tagName === 'DIV' && kids.length && kids.every((k) => k.nodeType === 3 || ['A', 'B', 'STRONG', 'I', 'EM', 'U', 'BR', 'SUB', 'SUP', 'CODE'].includes(k.tagName)) ? [h('p', null, kids)] : kids;
      if (node.tagName === 'IMG') return node.naturalWidth > 48 ? [h('img', { src: node.src, alt: node.alt })] : [];
      const el = document.createElement(node.tagName);
      if (node.tagName === 'A' && /^https?:/.test(node.href)) el.href = node.href;
      el.append(...kids);
      return ['BR', 'HR'].includes(node.tagName) || el.textContent.trim() || el.querySelector('img') ? [el] : [];
    };
    const parts = copy(root);
    return parts.map((p) => p.textContent).join('').trim().length > 60 ? parts : null;
  }

  // ---- Reading aloud ----
  let voiceOn = false;
  let marked = null;
  function quiet() {
    voiceOn = false;
    speechSynthesis.cancel();
    marked?.removeAttribute('data-now');
    marked = null;
  }
  const language = () => document.documentElement.lang || 'hu';
  function speak(blocks, from, done) {
    quiet();
    voiceOn = true;
    const voices = speechSynthesis.getVoices();
    const lang = language().slice(0, 2);
    const say = (i) => {
      marked?.removeAttribute('data-now');
      if (!voiceOn || i >= blocks.length) { quiet(); done(); return; }
      marked = blocks[i];
      marked.setAttribute('data-now', '');
      marked.scrollIntoView({ block: 'center', behavior: BetterMoodleState.motionOf(bm.host.state()) === 'teljes' ? 'smooth' : 'auto' });
      const words = new SpeechSynthesisUtterance(marked.textContent.slice(0, 4000));
      words.lang = language();
      words.rate = bm.settings.tempo / 100;
      words.voice = voices.find((v) => v.lang.slice(0, 2) === lang) || null;
      words.onend = () => { if (marked === blocks[i]) say(i + 1); };
      words.onerror = () => { if (voiceOn && marked === blocks[i]) { quiet(); done(); } };
      speechSynthesis.speak(words);
    };
    say(from);
  }

  // ---- The page ----
  let layer = null;
  const paperOf = () => (PAPERS[data.paper] ? data.paper : bm.host.isLight() ? 'papir' : 'este');
  function close() {
    if (!layer) return;
    quiet();
    layer.remove();
    layer = null;
    document.documentElement.style.removeProperty('overflow');
  }
  function open() {
    const parts = article();
    if (!parts) { bm.toast(tr('Ezen az oldalon nincs mit olvasni.')); return; }
    close();
    bm.closePanel();
    const text = h('article', { lang: language() }, h('h1', null, bm.host.about().title), parts);
    const blocks = [...text.querySelectorAll('h1, h2, h3, h4, h5, h6, p, li, td, th, blockquote, pre')].filter((b) => b.textContent.trim() && !b.querySelector('p, li, td'));
    const paper = () => {
      const [, ground, ink] = PAPERS[paperOf()];
      for (const [name, value] of Object.entries({ '--ground': ground, '--ink': ink, '--size': `${data.size}px`, '--wide': `${data.wide}px`, '--face': FONTS[data.font] || '"BM Gabarito", system-ui, sans-serif' })) root.style.setProperty(name, value);
      papers.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === paperOf())));
    };
    const change = (patch) => { Object.assign(data, patch); bm.save(); paper(); };
    const papers = Object.entries(PAPERS).map(([id, [name, ground, ink]]) => h('button', { type: 'button', class: 'dot', 'data-id': id, title: name, 'aria-label': name, style: { background: ground, color: ink }, onclick: () => change({ paper: id }) }, 'a'));
    const face = h('select', { 'aria-label': tr('Betűtípus'), onchange: () => change({ font: face.value }) }, [['talpas', tr('Talpas')], ['gabarito', 'Gabarito'], ['rendszer', tr('Egyszerű')], ['irogep', tr('Írógép')]].map(([value, name]) => h('option', { value }, name)));
    face.value = data.font;
    const voice = h('button', { type: 'button', class: 'main', onclick: () => {
      if (voiceOn) { quiet(); label(); return; }
      // From the first paragraph that is on the screen
      const from = blocks.findIndex((b) => b.getBoundingClientRect().bottom > 80);
      speak(blocks, Math.max(0, from), label);
      label();
    } });
    const label = () => voice.replaceChildren(icon(voiceOn ? 'pause' : 'play', 16), voiceOn ? tr('Állj') : tr('Felolvasás'));
    label();
    const step = (key, by, min, max) => () => change({ [key]: Math.min(max, Math.max(min, data[key] + by)) });
    const root = h('div', { class: 'reader', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Olvasómód'), tabindex: '-1' },
      h('header', null, voice, h('span', { class: 'group' }, h('button', { type: 'button', 'aria-label': tr('Kisebb betű'), onclick: step('size', -2, 14, 40) }, 'A−'), h('button', { type: 'button', 'aria-label': tr('Nagyobb betű'), onclick: step('size', 2, 14, 40) }, 'A+')),
        h('span', { class: 'group wide' }, h('button', { type: 'button', 'aria-label': tr('Keskenyebb sor'), onclick: step('wide', -80, 440, 1000) }, '→←'), h('button', { type: 'button', 'aria-label': tr('Szélesebb sor'), onclick: step('wide', 80, 440, 1000) }, '←→')),
        face, h('span', { class: 'group' }, papers), h('button', { type: 'button', class: 'close', 'aria-label': tr('Bezárás (Esc)'), title: tr('Bezárás (Esc)'), onclick: close }, icon('x', 19))),
      h('main', null, text));
    root.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') close(); });
    paper();
    layer = bm.host.layer('mp-reader', CSS, root);
    document.documentElement.style.setProperty('overflow', 'hidden');
    setTimeout(() => root.focus(), 60); // the panel gives the focus back to its tab when it closes
  }

  const CSS = `
    .reader { position: fixed; inset: 0; z-index: 2147483004; overflow-y: auto; background: var(--ground); color: var(--ink); font: 400 var(--size)/1.65 var(--face); outline: none; animation: in 200ms ease-out; }
    @keyframes in { from { opacity: 0; } }
    header { position: sticky; top: 0; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 14px; padding: 12px 20px; background: var(--ground); font: 600 15px/1.2 "BM Gabarito", system-ui, sans-serif; }
    header :is(button, select) { min-height: 36px; padding: 0 12px; border: 1px solid color-mix(in srgb, var(--ink) 26%, transparent); border-radius: 8px; background: transparent; color: inherit; font: inherit; cursor: pointer; }
    header button:hover { background: color-mix(in srgb, var(--ink) 9%, transparent); } option { background: var(--ground); color: var(--ink); }
    header .main { display: inline-flex; align-items: center; gap: 8px; border-color: var(--ink); background: var(--ink); color: var(--ground); } header .main:hover { background: var(--ink); opacity: 0.88; }
    .group { display: inline-flex; gap: 6px; } header .dot { width: 32px; min-height: 32px; padding: 0 0 3px; border-radius: 99px; font-family: Georgia, serif; } header .dot[aria-pressed="true"] { outline: 2px solid var(--ink); outline-offset: 2px; }
    .close { display: grid; place-items: center; width: 38px; padding: 0 !important; margin-left: auto; } :focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
    main { max-width: var(--wide); margin: 0 auto; padding: 5vh 24px 30vh; } h1 { margin: 0 0 0.8em; font-size: 1.85em; line-height: 1.15; text-wrap: balance; } h2, h3, h4, h5, h6 { margin: 1.5em 0 0.4em; line-height: 1.25; }
    p, ul, ol, blockquote, table, pre { margin: 0 0 1em; } img { max-width: 100%; height: auto; border-radius: 6px; } a { color: inherit; text-underline-offset: 0.16em; } pre { overflow-x: auto; font-size: 0.82em; } table { border-collapse: collapse; } td, th { padding: 0.35em 0.7em; border: 1px solid color-mix(in srgb, var(--ink) 25%, transparent); text-align: left; }
    blockquote { padding-left: 1.1em; font-style: italic; } article > :first-child { margin-top: 0; } [data-now] { border-radius: 4px; background: #ffd84d; color: #1d1a10; box-shadow: 0 0 0 0.22em #ffd84d; }
    @media (max-width: 640px) { .wide { display: none; } header { padding: 10px 14px; } }`;

  const words = () => (article() || []).map((p) => p.textContent).join(' ').trim().split(/\s+/).filter(Boolean).length;
  let count = 0;
  bm.on('panel', (on) => { if (on) count = words(); });
  bm.show('panel', (ui) => ui.stack(
    count > 12 ? ui.text(tr('Ezen az oldalon {1} szó van, nagyjából {2} perc elolvasni.', count, Math.max(1, Math.round(count / 190)))) : ui.text(tr('Nyiss meg egy tananyagot vagy egy feladatot, és itt megnyithatod olvasómódban.')),
    ui.button(tr('Megnyitás olvasómódban'), open, { kind: 'main', icon: 'book', disabled: count <= 12 }),
    ui.text(tr('Nagy betűk, nyugodt háttér, semmi más. A felolvasás a géped saját hangján szól.'), { size: 'small', tone: 'muted' })));
  bm.command('olvaso', tr('Megnyitás olvasómódban'), open, tr('felolvasás hang nagy betű'));
  bm.onStop(close);
});

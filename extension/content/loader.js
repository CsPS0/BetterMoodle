// ==========================================================================
// BetterMoodle - Loading screen
// Runs before the page is drawn. On a Moodle site where BetterMoodle is on, it covers the page with
// a small animation until content.js has dressed it, so that the old look never flashes up.
// It must never leave a page covered: it only covers sites content.js has already worked on, and
// it takes itself away after a few seconds whatever happens. The settings show the same animations.
// ==========================================================================
'use strict';

globalThis.BetterMoodleLoader = (() => {
  const KEY = 'bm_boot'; // in the site's own storage: the only one that can be read before the page is drawn
  const GIVE_UP = 6000;

  const STYLES = [['lapozo', 'Lapozó könyv'], ['ceruza', 'Ceruza'], ['polc', 'Könyvespolc'], ['betujel', 'Betűjel'], ['sav', 'Csak a sáv']];

  const CSS = `
    .bml { display: grid; justify-items: center; gap: 26px; color: var(--bml-text); }
    .bml-stage { position: relative; display: grid; place-items: center; width: 132px; height: 92px; }
    .bml-bar { position: relative; width: 190px; height: 5px; overflow: hidden; border-radius: 9px; background: color-mix(in srgb, var(--bml-text) 14%, transparent); }
    .bml-bar::after { content: ""; position: absolute; inset: 0; border-radius: inherit; background: var(--bml-fill); transform: translateX(-100%); animation: bml-load 5s cubic-bezier(0.1, 0.7, 0.3, 1) forwards; }
    .bml.is-looping .bml-bar::after { animation: bml-loop 1.5s ease-in-out infinite; }
    @keyframes bml-load { to { transform: translateX(-6%); } }
    @keyframes bml-loop { 0% { transform: translateX(-100%); } 60%, 100% { transform: translateX(100%); } }

    .bml-book { position: relative; width: 116px; height: 74px; perspective: 520px; }
    .bml-book::before { content: ""; position: absolute; inset: 4px -4px -5px; border-radius: 4px; background: var(--bml-fill); }
    .bml-book > i { position: absolute; top: 0; bottom: 0; left: 50%; width: 50%; background: #fdfdfb linear-gradient(#c9cfdd, #c9cfdd) 11px 15px / 34px 3px no-repeat; background-image: linear-gradient(#c9cfdd, #c9cfdd), linear-gradient(#dde1ea, #dde1ea), linear-gradient(#dde1ea, #dde1ea), linear-gradient(#dde1ea, #dde1ea); background-position: 11px 15px, 11px 26px, 11px 36px, 11px 46px; background-size: 24px 4px, 36px 3px, 36px 3px, 28px 3px; background-repeat: no-repeat; border-radius: 0 3px 3px 0; transform-origin: left center; backface-visibility: visible; box-shadow: inset 7px 0 8px -7px rgba(20, 24, 40, 0.35); }
    .bml-book > i:first-child { left: 0; border-radius: 3px 0 0 3px; box-shadow: inset -7px 0 8px -7px rgba(20, 24, 40, 0.35); }
    .bml-book > i:nth-child(n + 3) { animation: bml-turn 1.8s cubic-bezier(0.45, 0.05, 0.4, 1) infinite; }
    .bml-book > i:nth-child(4) { animation-delay: 0.22s; }
    .bml-book > i:nth-child(5) { animation-delay: 0.44s; }
    @keyframes bml-turn { 0%, 12% { transform: rotateY(0); filter: none; } 40% { filter: brightness(0.86); } 68%, 100% { transform: rotateY(-180deg); filter: none; } }

    .bml-shelf { display: flex; align-items: flex-end; gap: 4px; height: 76px; padding: 0 8px 5px; border-bottom: 5px solid color-mix(in srgb, var(--bml-text) 55%, transparent); }
    .bml-shelf > i { position: relative; width: 17px; height: var(--h); border-radius: 2px 2px 1px 1px; background: var(--c); animation: bml-hop 1.3s cubic-bezier(0.3, 0, 0.4, 1) infinite; }
    .bml-shelf > i::before { content: ""; position: absolute; inset: 9px 0 auto; height: 8px; background: rgba(255, 255, 255, 0.86); }
    @keyframes bml-hop { 0%, 46%, 100% { transform: none; } 18% { transform: translateY(-15px) rotate(-5deg); } 32% { transform: translateY(1px); } }

    .bml svg { overflow: visible; }
    .bml-line { stroke-dasharray: 100; stroke-dashoffset: 100; animation: bml-write 2.2s ease-in-out infinite; }
    .bml-pencil { animation: bml-pencil 2.2s ease-in-out infinite; }
    @keyframes bml-write { 0% { stroke-dashoffset: 100; } 70% { stroke-dashoffset: 0; opacity: 1; } 88%, 100% { stroke-dashoffset: 0; opacity: 0; } }
    @keyframes bml-pencil {
      0% { transform: translate(8px, 66px); } 9% { transform: translate(17px, 57px); } 18% { transform: translate(26px, 66px); } 27% { transform: translate(35px, 75px); }
      35% { transform: translate(44px, 66px); } 44% { transform: translate(55px, 57px); } 53% { transform: translate(66px, 66px); } 61% { transform: translate(78px, 74px); }
      70% { transform: translate(96px, 62px); } 86% { transform: translate(100px, 40px); } 100% { transform: translate(8px, 66px); }
    }
    .bml-mark path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: bml-mark 2.1s cubic-bezier(0.5, 0, 0.2, 1) infinite; }
    .bml-mark path:nth-child(2) { animation-delay: 0.42s; }
    .bml-mark path:nth-child(3) { animation-delay: 0.58s; }
    @keyframes bml-mark { 0% { stroke-dashoffset: 1; opacity: 1; } 34%, 78% { stroke-dashoffset: 0; opacity: 1; } 94%, 100% { stroke-dashoffset: 0; opacity: 0; } }

    @media print { :host { display: none !important; } }
    .bml.is-still .bml-stage *, .bml.is-still .bml-stage *::before { animation: none !important; }
    .bml.is-still :is(.bml-line, .bml-mark path) { stroke-dashoffset: 0; }
    .bml.is-still .bml-pencil { transform: translate(96px, 62px); }
  `;

  const SVG = 'http://www.w3.org/2000/svg';
  const make = (tag, name, ...children) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    el.append(...children);
    return el;
  };
  const path = (attributes) => {
    const el = document.createElementNS(SVG, 'path');
    for (const [key, value] of Object.entries(attributes)) el.setAttribute(key, value);
    return el;
  };
  const drawing = (box, width, name) => {
    const el = document.createElementNS(SVG, 'svg');
    el.setAttribute('viewBox', box);
    el.setAttribute('width', width);
    el.setAttribute('fill', 'none');
    if (name) el.setAttribute('class', name);
    return el;
  };
  const round = { 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

  const STAGES = {
    lapozo: () => make('div', 'bml-book', ...Array.from({ length: 5 }, () => make('i'))),
    polc: () => make('div', 'bml-shelf', ...[['#f26b38', 58], ['#f5c542', 68], ['#4fc3b0', 50], ['#7cc7ea', 62], ['#b9a7f0', 54]].map(([colour, height], i) => {
      const spine = make('i');
      spine.style.cssText = `--c: ${colour}; --h: ${height}px; animation-delay: ${i * 0.11}s`;
      return spine;
    })),
    ceruza: () => {
      const svg = drawing('0 0 120 84', 132);
      const pencil = document.createElementNS(SVG, 'g');
      pencil.setAttribute('class', 'bml-pencil');
      pencil.append(path({ d: 'M0 0L4 -11L30 -37L37 -30L11 -4z', fill: '#f5c542' }), path({ d: 'M0 0L4 -11L11 -4z', fill: '#fbe6c8' }), path({ d: 'M0 0L1.5 -4.2L4.2 -1.5z', fill: '#2a2233' }), path({ d: 'M27 -34L30 -37a3 3 0 0 1 4 0l3 3a3 3 0 0 1 0 4l-3 3z', fill: '#e0484f' }));
      svg.append(path({ class: 'bml-line', pathLength: 100, d: 'M8 66C14 52 22 54 26 66S38 80 44 66S60 52 66 66S84 78 96 62', stroke: 'var(--bml-fill)', 'stroke-width': 5, ...round }), pencil);
      return svg;
    },
    betujel: () => {
      const svg = drawing('16 24 100 82', 104, 'bml-mark');
      svg.append(...[['M26 80V38L50 62L74 38V80', 11, 'currentColor'], ['M97 34V56M86 45H108', 10, 'var(--bml-fill)'], ['M26 97H102', 6, 'var(--bml-fill)']].map(([d, width, stroke]) => path({ d, stroke, 'stroke-width': width, pathLength: 1, ...round })));
      return svg;
    },
    sav: () => null
  };

  /** One of the animations. It takes its colours from --bml-text and --bml-fill around it. */
  function draw(style, { looping = false, still = false } = {}) {
    const stage = (STAGES[style] || STAGES.lapozo)();
    const bar = make('div', 'bml-bar');
    const el = make('div', `bml${looping ? ' is-looping' : ''}${still ? ' is-still' : ''}`, ...(stage ? [make('div', 'bml-stage', stage)] : []), bar);
    el.setAttribute('aria-hidden', 'true');
    return el;
  }

  // ---- Covering the page -------------------------------------------------------------------------
  let cover = null;

  function show({ bg, text, fill, style, still, label }) {
    if (cover || !document.documentElement) return;
    cover = document.createElement('div');
    cover.id = 'mp-loader';
    cover.setAttribute('role', 'status');
    cover.setAttribute('aria-label', label || 'Betöltés');
    cover.style.cssText = `all: initial; position: fixed; inset: 0; z-index: 2147483600; display: grid; place-items: center; background: ${bg}; --bml-text: ${text}; --bml-fill: ${fill};`;
    const root = cover.attachShadow({ mode: 'closed' });
    const css = document.createElement('style');
    css.textContent = CSS;
    root.append(css, draw(style, { still }));
    document.documentElement.append(cover);
    setTimeout(hide, GIVE_UP);
  }

  /** Takes the cover away. Safe to call at any time, any number of times. */
  function hide() {
    document.documentElement.removeAttribute('data-mp-login');
    const leaving = cover;
    cover = null;
    if (!leaving) return;
    leaving.style.pointerEvents = 'none';
    try {
      leaving.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 170, easing: 'ease-out' }).finished.then(() => leaving.remove(), () => leaving.remove());
      setTimeout(() => leaving.remove(), 400);
    } catch {
      leaving.remove();
    }
  }

  /** What the next page of this site needs to know before anything is drawn; null when it must not be covered. */
  function remember(boot) {
    try {
      if (boot) localStorage.setItem(KEY, JSON.stringify(boot));
      else localStorage.removeItem(KEY);
    } catch { /* storage is off on this site: there will be no loading screen */ }
  }

  // Only in the top window of a site that content.js has already dressed, inside its Moodle.
  try {
    if (/^https?:$/.test(location.protocol) && window === window.top && document.readyState !== 'complete') {
      const boot = JSON.parse(localStorage.getItem(KEY) || 'null');
      const colour = /^(#[0-9a-f]{6}|rgba?\([\d., ]+\))$/i;
      if (boot && typeof boot.root === 'string' && `${location.origin}${location.pathname}/`.startsWith(`${boot.root}/`) && [boot.bg, boot.text, boot.fill].every((c) => colour.test(c))) {
        // The picture beside the sign-in form is left out from the start (content.css).
        if (/\/login\b/.test(location.pathname)) document.documentElement.setAttribute('data-mp-login', '');
        // A file or a picture opened in the tab is not a page of Moodle's, and the sign-in page is quick as it is.
        // While Moodle is being updated, the page grows line by line: an administrator has to see it.
        const updating = /\/admin\/index\.php$/.test(location.pathname) && /[?&]confirm/.test(location.search);
        if (!updating && document.contentType === 'text/html' && !/\/(login|pluginfile|draftfile|webservice)\b/.test(location.pathname)) show(boot);
      }
    }
  } catch { /* no loading screen */ }

  return { STYLES, CSS, draw, show, hide, remember };
})();

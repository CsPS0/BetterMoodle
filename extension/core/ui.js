// ==========================================================================
// BetterMoodle - Shared pieces of the interface
// Building elements without HTML strings (names come from teachers and from other users),
// the line icons, and the BetterMoodle icons the user can choose from.
// ==========================================================================
'use strict';

globalThis.BetterMoodleUI = (() => {
  const SVG = 'http://www.w3.org/2000/svg';

  /**
   * h('button', { class: 'x', onclick: f, 'aria-label': 'y' }, 'text', child, null)
   * Handlers start with "on"; true, false and null switch an attribute on or leave it out; "value", "checked" and "disabled" are properties.
   */
  function h(tag, attributes, ...children) {
    const svg = tag === 'svg' || tag === 'path';
    const el = svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    for (const [name, value] of Object.entries(attributes || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (name.startsWith('on')) el.addEventListener(name.slice(2), value);
      else if (name === 'style' && typeof value === 'object') for (const [property, v] of Object.entries(value)) el.style.setProperty(property, v);
      else if (name === 'dataset') Object.assign(el.dataset, value);
      else if (!svg && ['value', 'checked', 'disabled', 'inert', 'hidden'].includes(name)) el[name] = value;
      else el.setAttribute(name, value === true ? '' : value);
    }
    el.append(...children.flat(3).filter((child) => child !== null && child !== undefined && child !== false).map((child) => (child instanceof Node ? child : String(child))));
    return el;
  }

  // ---- Line icons, 24 x 24 -----------------------------------------------------------------------
  const ICONS = {
    bolt: '<polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />',
    sliders: '<line x1="4" y1="21" x2="4" y2="14" /><line x1="4" y1="10" x2="4" y2="3" /><line x1="12" y1="21" x2="12" y2="12" /><line x1="12" y1="8" x2="12" y2="3" /><line x1="20" y1="21" x2="20" y2="16" /><line x1="20" y1="12" x2="20" y2="3" /><line x1="1" y1="14" x2="7" y2="14" /><line x1="9" y1="8" x2="15" y2="8" /><line x1="17" y1="16" x2="23" y2="16" />',
    book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" /><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z" />',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" />',
    grades: '<line x1="18" y1="20" x2="18" y2="10" /><line x1="12" y1="20" x2="12" y2="4" /><line x1="6" y1="20" x2="6" y2="14" /><line x1="2" y1="20" x2="22" y2="20" />',
    activities: '<polygon points="12 2 2 7 12 12 22 7 12 2" /><polyline points="2 12 12 17 22 12" /><polyline points="2 17 12 22 22 17" />',
    competencies: '<circle cx="12" cy="8" r="6" /><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />',
    compass: '<circle cx="12" cy="12" r="10" /><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" />',
    cat: '<path d="M12 5c.67 0 1.35.09 2 .26 1.78-2 5.03-2.84 6.42-2.26 1.4.58-.42 7-.42 7 .57 1.07 1 2.24 1 3.44C21 17.9 16.97 21 12 21s-9-3.1-9-7.56c0-1.25.5-2.4 1-3.44 0 0-1.89-6.42-.5-7 1.39-.58 4.72.23 6.5 2.23A9.04 9.04 0 0 1 12 5Z" /><path d="M8 14v.5" /><path d="M16 14v.5" /><path d="M11.25 16.25h1.5L12 17l-.75-.75Z" />',
    palette: '<circle cx="13.5" cy="6.5" r=".5" fill="currentColor" /><circle cx="17.5" cy="10.5" r=".5" fill="currentColor" /><circle cx="8.5" cy="7.5" r=".5" fill="currentColor" /><circle cx="6.5" cy="12.5" r=".5" fill="currentColor" /><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z" />',
    eye: '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />',
    search: '<circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />',
    'star-filled': '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" fill="currentColor" />',
    clock: '<circle cx="12" cy="12" r="10" /><polyline points="12 6 12 12 16 14" />',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2" /><line x1="16" y1="2" x2="16" y2="6" /><line x1="8" y1="2" x2="8" y2="6" /><line x1="3" y1="10" x2="21" y2="10" />',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1="12" y1="3" x2="12" y2="15" />',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />',
    folder: '<path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />',
    video: '<polygon points="23 7 16 12 23 17 23 7" /><rect x="1" y="5" width="15" height="14" rx="2" ry="2" />',
    file: '<path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" /><polyline points="13 2 13 9 20 9" />',
    play: '<polygon points="5 3 19 12 5 21 5 3" />',
    square: '<rect x="5" y="5" width="14" height="14" rx="2" />',
    tv: '<rect x="2" y="7" width="20" height="15" rx="2" ry="2" /><polyline points="17 2 12 7 7 2" />',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />',
    message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />',
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z" />',
    archive: '<polyline points="21 8 21 21 3 21 3 8" /><rect x="1" y="3" width="22" height="5" /><line x1="10" y1="12" x2="14" y2="12" />',
    copy: '<rect x="9" y="9" width="13" height="13" rx="2" ry="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6" /><line x1="8" y1="2" x2="8" y2="18" /><line x1="16" y1="6" x2="16" y2="22" />',
    grid: '<rect x="3" y="3" width="7" height="7" /><rect x="14" y="3" width="7" height="7" /><rect x="14" y="14" width="7" height="7" /><rect x="3" y="14" width="7" height="7" />',
    list: '<line x1="8" y1="6" x2="21" y2="6" /><line x1="8" y1="12" x2="21" y2="12" /><line x1="8" y1="18" x2="21" y2="18" /><line x1="3" y1="6" x2="3.01" y2="6" /><line x1="3" y1="12" x2="3.01" y2="12" /><line x1="3" y1="18" x2="3.01" y2="18" />',
    menu: '<line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="18" x2="21" y2="18" />',
    x: '<line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" />',
    'arrow-left': '<line x1="19" y1="12" x2="5" y2="12" /><polyline points="12 19 5 12 12 5" />',
    'arrow-right': '<line x1="5" y1="12" x2="19" y2="12" /><polyline points="12 5 19 12 12 19" />',
    'external-link': '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" />',
    'chevron-left': '<polyline points="15 18 9 12 15 6" />',
    'chevron-right': '<polyline points="9 18 15 12 9 6" />',
    'chevron-down': '<polyline points="6 9 12 15 18 9" />',
    'chevron-up': '<polyline points="18 15 12 9 6 15" />',
    terminal: '<polyline points="4 17 10 11 4 5" /><line x1="12" y1="19" x2="20" y2="19" />',
    check: '<polyline points="20 6 9 17 4 12" />',
    tasks: '<rect x="9" y="3" width="6" height="4" /><path d="M9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3" /><path d="m8.5 14.5 2.5 2.5 4.500-5" />',
    refresh: '<polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />',
    'log-out': '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1="21" y1="12" x2="9" y2="12" />',
    'log-in': '<path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4" /><polyline points="10 17 15 12 10 7" /><line x1="15" y1="12" x2="3" y2="12" />',
    'zoom-in': '<circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="11" y1="8" x2="11" y2="14" /><line x1="8" y1="11" x2="14" y2="11" />',
    'zoom-out': '<circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /><line x1="8" y1="11" x2="14" y2="11" />',
    'alert-circle': '<circle cx="12" cy="12" r="10" /><line x1="12" y1="8" x2="12" y2="12" /><line x1="12" y1="16" x2="12.01" y2="16" />',
    plus: '<line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />',
    minus: '<line x1="5" y1="12" x2="19" y2="12" />',
    pause: '<rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" />',
    trash: '<polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />',
    'panel-right': '<rect x="3" y="4" width="18" height="16" rx="2" /><line x1="15" y1="4" x2="15" y2="20" />',
    pencil: '<path d="M12 20h9" /><path d="M16.5 3.500a2.120 2.120 0 0 1 3 3L7 19l-4 1 1-4z" />',
    share: '<circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.600" y1="13.500" x2="15.400" y2="17.500" /><line x1="15.400" y1="6.500" x2="8.600" y2="10.500" />',
    puzzle: '<path d="M9 4.500a2.500 2.500 0 0 1 5 0V6h4a1 1 0 0 1 1 1v4h1.500a2.500 2.500 0 0 1 0 5H19v4a1 1 0 0 1-1 1h-4v-1.500a2.500 2.500 0 0 0-5 0V21H5a1 1 0 0 1-1-1v-4h1.500a2.500 2.500 0 0 0 0-5H4V7a1 1 0 0 1 1-1h4z" />',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.700 21a2 2 0 0 1-3.400 0" />',
    note: '<path d="M4 4h16v10l-6 6H4z" /><path d="M14 20v-6h6" /><line x1="8" y1="9" x2="16" y2="9" /><line x1="8" y1="13" x2="11" y2="13" />',
    calculator: '<rect x="5" y="2" width="14" height="20" rx="2" /><line x1="9" y1="7" x2="15" y2="7" /><path d="M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01" />',
    keyboard: '<rect x="2" y="5" width="20" height="14" rx="2" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01" /><line x1="9" y1="15" x2="15" y2="15" />',
    timer: '<circle cx="12" cy="14" r="8" /><line x1="12" y1="14" x2="15" y2="11" /><line x1="10" y1="2" x2="14" y2="2" />',
    cards: '<rect x="3" y="7" width="13" height="14" rx="2" /><path d="M8 3h11a2 2 0 0 1 2 2v12" />',
    headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3" /><rect x="2" y="14" width="5" height="7" rx="2" /><rect x="17" y="14" width="5" height="7" rx="2" />',
    speaker: '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" /><path d="M15.500 8.500a5 5 0 0 1 0 7" /><path d="M18.500 5.500a9 9 0 0 1 0 13" />',
    code: '<polyline points="16 18 22 12 16 6" /><polyline points="8 6 2 12 8 18" />',
    undo: '<polyline points="3 4 3 10 9 10" /><path d="M3.500 15a9 9 0 1 0 2.100-9.400L3 10" />',
    settings: '<circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.650 1.650 0 0 0 .33 1.820l.06.06a2 2 0 1 1-2.830 2.830l-.06-.06a1.650 1.650 0 0 0-2.820 1.180V21a2 2 0 0 1-4 0v-.09A1.650 1.650 0 0 0 7.200 19.730l-.06.06a2 2 0 1 1-2.830-2.830l.06-.06A1.650 1.650 0 0 0 3.090 14H3a2 2 0 0 1 0-4h.09A1.650 1.650 0 0 0 4.270 7.180l-.06-.06a2 2 0 1 1 2.830-2.830l.06.06A1.650 1.650 0 0 0 10 3.090V3a2 2 0 0 1 4 0v.09a1.650 1.650 0 0 0 2.820 1.180l.06-.06a2 2 0 1 1 2.830 2.830l-.06.06A1.650 1.650 0 0 0 20.910 10H21a2 2 0 0 1 0 4h-.09a1.650 1.650 0 0 0-1.510 1z" />'
  };
  const iconHtml = (name, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ICONS.bolt}</svg>`;
  /** The markup is ours, so it may be parsed; anything else goes through h(). */
  function icon(name, size = 16) {
    const holder = document.createElement('template');
    holder.innerHTML = iconHtml(name, size);
    return holder.content.firstElementChild;
  }

  /** The bare mark: M+ and its line, in the colours around it. */
  const markHtml = (size = 16) => `<svg width="${size}" height="${size}" viewBox="16 24 100 82" fill="none" aria-hidden="true"><path d="M 26 80 V 38 L 50 62 L 74 38 V 80" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round" /><path d="M 97 34 V 56 M 86 45 H 108" stroke="var(--mp-accent, var(--accent))" stroke-width="10" stroke-linecap="round" /><path d="M 26 97 H 102" stroke="var(--mp-accent, var(--accent))" stroke-width="6" stroke-linecap="round" /></svg>`;

  // ---- The icons of BetterMoodle, 128 x 128: [colour, path, line width] ----------------------------
  const box = (x, y, w, h0, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h0 - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h0}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  const TILE = box(8, 8, 112, 112, 26);
  const M = 'M26 80V38L50 62L74 38V80';
  const PLUS = 'M97 34V56M86 45H108';
  const LINE = 'M26 97H102';
  const mark = (letter, extra, line = extra) => [[letter, M, 11], [extra, PLUS, 10], [line, LINE, 6]];
  // A book from the front: cover, darker spine, white label.
  const book = (cover, spine, ink, extra) => [[cover, box(16, 6, 98, 116, 10)], [spine, 'M26 6h8v116h-8a10 10 0 0 1 -10 -10v-96a10 10 0 0 1 10 -10z'],
    ['#ffffff', box(42, 22, 64, 48, 4)], [ink, 'M51 60V34L63 47L75 34V60', 7.5], [extra, 'M91 36V52M83 44H99', 7], [ink, 'M46 88H102M46 102H82', 6]];
  const dots = (list, size) => list.map(([x, y]) => `M${x} ${y}h${size}v${size}h${-size}z`).join('');
  const PIXEL_M = [[2, 3], [2, 4], [2, 5], [2, 6], [2, 7], [3, 4], [4, 5], [5, 4], [6, 3], [6, 4], [6, 5], [6, 6], [6, 7]].map(([x, y]) => [x * 11 + 3, y * 11 + 1]);
  const LOGOS = [
    ['klasszikus', 'Klasszikus', [['#09090b', TILE], ['#1e293b', box(8, 8, 112, 112, 26), 4], ...mark('#f4f4f5', '#3b82f6')]],
    ['vilagos', 'Világos', [['#ffffff', TILE], ['#d4d4d8', box(8, 8, 112, 112, 26), 4], ...mark('#18181b', '#2563eb')]],
    ['kek', 'Kék', [['#2563eb', TILE], ...mark('#ffffff', '#ffd84d')]],
    ['konyv', 'Piros tankönyv', book('#f26b38', '#c94c20', '#4a1420', '#df4a27')],
    ['sarga', 'Sárga tankönyv', book('#f5c542', '#d19d15', '#1f3f8f', '#df4a27')],
    ['zold', 'Zöld tankönyv', book('#4fc3b0', '#279a86', '#0f4452', '#f2723a')],
    ['tabla', 'Iskolai tábla', [['#b9814a', box(6, 16, 116, 96, 10)], ['#1f4a3c', box(15, 25, 98, 78, 4)], ['#f6f3ea', 'M32 78V46L51 65L70 46V78', 7], ['#f6c445', 'M89 42V60M80 51H98', 6.500], ['#f6f3ea', 'M32 90H92', 4], ['#8d5c2e', box(30, 108, 34, 7, 3)], ['#ffffff', box(70, 107, 16, 6, 3)]]],
    ['fuzet', 'Füzetlap', [['#fdfdf9', TILE], ['#c5d8ee', 'M8 32H120M8 48H120M8 64H120M8 80H120M8 96H120M32 8V120M48 8V120M64 8V120M80 8V120M96 8V120M112 8V120', 1.600], ['#ef8f97', 'M20 14V114', 2.500], ['#c5d8ee', box(8, 8, 112, 112, 26), 3], ['#2a45b8', 'M32 84V42L53 64L74 42V84', 9], ['#e0484f', 'M97 36V58M86 47H108', 8], ['#e0484f', 'M32 101C46 95 58 105 72 99S96 98 104 100', 5]]],
    ['tervrajz', 'Tervrajz', [['#1c4a8f', TILE], ['#3d6cb0', 'M8 36H120M8 64H120M8 92H120M36 8V120M64 8V120M92 8V120', 1.400], ['#eaf3ff', M, 13], ['#1c4a8f', M, 8.500], ['#eaf3ff', PLUS, 11], ['#1c4a8f', PLUS, 6.500], ['#eaf3ff', 'M26 98H102M26 92V104M102 92V104', 2.600]]],
    ['neon', 'Neonfény', [['#12081f', TILE], ['#5b1d63', M, 21], ['#8f2b86', M, 14], ['#ffd6f4', M, 7], ['#12495a', PLUS, 18], ['#1b8ea3', PLUS, 12], ['#d5fbff', PLUS, 6], ['#12495a', LINE, 13], ['#d5fbff', LINE, 4]]],
    ['pixel', 'Pixel', [['#1b2a49', box(6, 6, 116, 116, 4)], ['#5ad1a4', dots(PIXEL_M, 11)], ['#ffd84d', dots([[91, 34], [102, 34], [113, 34], [102, 23], [102, 45]].map(([x, y]) => [x - 5, y]), 11)], ['#ff6f91', dots([2, 3, 4, 5, 6, 7, 8].map((x) => [x * 11 + 3, 100]), 11)]]],
    ['polc', 'Könyvespolc', [['#23262f', TILE], ['#f26b38', box(24, 38, 17, 58, 3)], ['#f5c542', box(43, 28, 20, 68, 3)], ['#4fc3b0', box(65, 44, 16, 52, 3)], ['#b9a7f0', 'M86 42l16 -5l13 55l-16 4z'], ['#ffffff', 'M24 54H41M43 44H63M43 80H63M65 60H81', 5], ['#d6dae4', 'M18 99H110', 6]]],
    ['ceruza', 'Ceruza', [['#7cc7ea', TILE], ['#ffffff', M, 11], ['#ffffff', PLUS, 10], ['#f5c542', 'M40 91H104V103H40z'], ['#e0484f', 'M104 91h6a4 4 0 0 1 4 4v4a4 4 0 0 1 -4 4h-6z'], ['#fbe6c8', 'M40 91V103L22 97z'], ['#2a2233', 'M29 94.700V99.300L22 97z'], ['#d19d15', 'M40 97H104', 2]]],
    ['bagoly', 'Bagoly', [['#8d6bd8', TILE], ['#5a3a9e', 'M34 44C32 32 30 26 26 20C38 22 48 27 54 33H74C80 27 90 22 102 20C98 26 96 32 94 44C100 62 100 88 92 100C84 110 44 110 36 100C28 88 28 62 34 44z'], ['#ffffff', box(36, 44, 26, 26, 13)], ['#ffffff', box(66, 44, 26, 26, 13)], ['#2a1a52', box(44, 52, 11, 11, 5.500)], ['#2a1a52', box(73, 52, 11, 11, 5.500)], ['#ffb84d', 'M58 68H70L64 79z'], ['#d9ccf7', 'M48 98V84L64 94L80 84V98', 6]]],
    ['matrica', 'Matrica', [['#ffffff', box(6, 6, 116, 116, 58)], ['#e8326f', box(13, 13, 102, 102, 51)], ['#ffffff', 'M34 80V46L53 65L72 46V80', 10], ['#ffd6a5', 'M91 42V60M82 51H100', 9], ['#ffd6a5', 'M42 95H86', 6]]],
    ['atlatszo', 'Átlátszó', [['#6b7280', M, 13], ['#3b82f6', PLUS, 12], ['#3b82f6', LINE, 8]]]
  ];
  const logoOf = (id) => LOGOS.find(([key]) => key === id) || LOGOS[0];
  function logo(id, size = 32) {
    const svg = h('svg', { width: size, height: size, viewBox: '0 0 128 128', 'aria-hidden': 'true' });
    svg.append(...logoOf(id)[2].map(([colour, d, width]) => h('path', width
      ? { d, fill: 'none', stroke: colour, 'stroke-width': width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' } : { d, fill: colour })));
    return svg;
  }
  /** The same drawing for the toolbar button, as pixels. */
  function logoPixels(id, size) {
    const canvas = new OffscreenCanvas(size, size).getContext('2d');
    canvas.scale(size / 128, size / 128);
    canvas.lineCap = 'round';
    canvas.lineJoin = 'round';
    for (const [colour, d, width] of logoOf(id)[2]) {
      const path = new Path2D(d);
      if (width) { canvas.strokeStyle = colour; canvas.lineWidth = width; canvas.stroke(path); } else { canvas.fillStyle = colour; canvas.fill(path); }
    }
    return canvas.getImageData(0, 0, size, size);
  }

  // ---- The page of Moodle ----------------------------------------------------------------------------
  /** Where people write. Moodle leaves classes and links in that, so a post can be made to look like a part of Moodle's own bar. */
  const WRITTEN = '#region-main, .block, .modal, .popover-region, [data-region="message-drawer"]';
  /** Parts of Moodle's bar, tabs and footer. Only from there may anything go into the menu and the buttons of BetterMoodle. */
  const partsOfMoodle = (selector, page = document) => [...page.querySelectorAll(selector)].filter((el) => !el.closest(WRITTEN));
  /** A link or a form that leads to nowhere else. */
  const staysHere = (el) => String(el.tagName === 'FORM' ? el.getAttribute('action') : el.href).startsWith(`${window.location.origin}/`);
  /** A link in one of them that stays on this site: the ways in and out may never lead anywhere else. */
  const linkOfMoodle = (selector) => partsOfMoodle(selector).find(staysHere);
  /**
   * The link of an activity in the list of a course. A locked one has none: what its row links to has to be done first, or was written
   * into its description. Only boxes inside the row count: a subsection's activities stand in the description of the subsection's own row.
   */
  const linkOfActivity = (row) => [...row.querySelectorAll('a.aal_full, a.activityname, a.stretched-link, a[href*="/mod/"]')]
    .find((a) => a.closest('li.activity') === row && !row.contains(a.closest('.availabilityinfo, .activity-altcontent, .activity-description, .contentafterlink, .contentwithoutlink')));

  // ---- Fonts, patterns and keys --------------------------------------------------------------------
  /** Gabarito is what the stylesheets use by themselves. */
  const FONTS = {
    gabarito: '', rendszer: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif', talpas: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
    irogep: 'ui-monospace, "Cascadia Mono", Consolas, Menlo, monospace', kezirasos: '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive'
  };

  /** Exercise book paper and other patterns, drawn in the text colour of the theme. Gives the CSS properties. */
  function pattern(id, strength = 50) {
    const ink = (part) => `color-mix(in srgb, var(--text-primary) ${((strength / 100) * part).toFixed(1)}%, transparent)`;
    const accent = (part) => `color-mix(in srgb, var(--accent) ${((strength / 100) * part).toFixed(1)}%, transparent)`;
    switch (id) {
      case 'kockas': return { 'background-image': `linear-gradient(${ink(17)} 1px, transparent 1px), linear-gradient(90deg, ${ink(17)} 1px, transparent 1px)`, 'background-size': '22px 22px' };
      case 'vonalas': return { 'background-image': `linear-gradient(${ink(20)} 1px, transparent 1px)`, 'background-size': '100% 32px' };
      case 'pontozott': return { 'background-image': `radial-gradient(${ink(38)} 1.2px, transparent 1.7px)`, 'background-size': '22px 22px' };
      case 'pottyos': return { 'background-image': `radial-gradient(${accent(36)} 5px, transparent 5.6px), radial-gradient(${accent(22)} 5px, transparent 5.6px)`, 'background-size': '56px 56px', 'background-position': '0 0, 28px 28px' };
      case 'konfetti': {
        // Paper scraps in the colours of the covers. Every size repeats at its own distance, so no grid shows.
        const scraps = [[3, '#7cc6e8', 5, 2, 23, 31, 113, 97], [0, '#f26b3a', 2, 5, 71, 18, 127, 109], [1, '#f6c445', 4, 4, 48, 66, 101, 131], [2, '#f0a9c4', 5, 2, 90, 82, 139, 103], [6, '#4cc4b0', 2, 5, 12, 88, 107, 137], [7, '#bbabf2', 3, 3, 60, 44, 149, 127]];
        const paint = (n, colour) => `color-mix(in srgb, var(--bm-ink-${n}, ${colour}) ${strength}%, transparent)`;
        return {
          'background-image': scraps.map(([n, colour, w, tall, x, y]) => `radial-gradient(${w}px ${tall}px at ${x}px ${y}px, ${paint(n, colour)} 92%, transparent)`).join(', '),
          'background-size': scraps.map(([, , , , , , w, tall]) => `${w}px ${tall}px`).join(', ')
        };
      }
      default: return {};
    }
  }

  /** "Ctrl+Shift+K" from a key press, or '' while only a modifier is down. */
  function comboOf(e) {
    if (!e.key || ['Control', 'Shift', 'Alt', 'Meta'].includes(e.key)) return '';
    const key = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : /^Digit\d$/.test(e.code) ? e.code.slice(5) : e.key.length === 1 ? e.key.toUpperCase() : e.key;
    return [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Meta', key].filter(Boolean).join('+');
  }

  return { h, icon, iconHtml, ICONS, markHtml, LOGOS, logo, logoPixels, partsOfMoodle, linkOfMoodle, staysHere, linkOfActivity, FONTS, pattern, comboOf };
})();

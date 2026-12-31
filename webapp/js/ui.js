// BetterMoodle web app: the building blocks of its pages.
// What comes from Moodle gets in as text, or cleaned by js/rich.js. Nothing is ever put in as HTML: the token lives on this origin.
'use strict';

globalThis.BMUi = (() => {
  const { tr } = BetterMoodleI18n;

  // ---------------------------------------------------------------- elements
  /** h('a', { class: 'row', href, onclick }, 'text', another). What is null or false is left out. */
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [key, value] of Object.entries(props || {})) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') el.className = value;
      else if (key === 'style') for (const [name, one] of Object.entries(value)) el.style.setProperty(name, one); // the page's own rules forbid the attribute
      else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2), value);
      else el.setAttribute(key, value === true ? '' : String(value));
    }
    return add(el, kids);
  }
  function add(el, kids) {
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }
  function fill(el, ...kids) {
    el.replaceChildren();
    return add(el, kids);
  }
  /** The same, but what is there already stays in its place: a video that is moved starts again, and a field that is moved loses the keyboard. */
  function put(el, ...kids) {
    const nodes = kids.flat(Infinity).filter((kid) => kid instanceof Node);
    for (const old of [...el.childNodes]) if (!nodes.includes(old)) old.remove();
    let at = el.firstChild;
    for (const node of nodes) {
      if (node === at) at = at.nextSibling;
      else el.insertBefore(node, at);
    }
    return el;
  }

  // The same drawings as in the Android app (ui/Icons.kt), on a grid of 24.
  const ICONS = {
    home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    calendar: 'M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0',
    user: 'M20 21a8 8 0 0 0-16 0M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0z',
    file: 'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7',
    page: 'M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM13 2v7h7M8 13h8M8 17h5',
    folder: 'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z',
    video: 'M23 7l-7 5 7 5zM3 5h11a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z',
    assign: 'M9 3h6v4H9zM9 5H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M8.5 14.5l2.5 2.5 4.5-5',
    forum: 'M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
    quiz: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0zM9.2 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4.3M12 17.5h.01',
    link: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7',
    box: 'M21 8l-9-5-9 5v8l9 5 9-5zM3 8l9 5 9-5M12 13v8',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
    camera: 'M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2zM8 13a4 4 0 1 0 8 0a4 4 0 1 0-8 0z',
    external: 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3',
    back: 'M19 12H5M12 19l-7-7 7-7',
    left: 'M15 18l-6-6 6-6',
    right: 'M9 18l6-6-6-6',
    play: 'M7 4.5v15l12-7.5z',
    down: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    close: 'M18 6L6 18M6 6l12 12',
    check: 'M20 6L9 17l-5-5',
    todo: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0z',
    search: 'M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0zM21 21l-5-5',
    star: 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z',
    chart: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
    signout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
    globe: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0zM2 12h20M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z',
    alert: 'M2 12a10 10 0 1 0 20 0a10 10 0 1 0-20 0zM12 7.5v5M12 16.5h.01',
    offline: 'M2 2l20 20M8.5 16.4a5 5 0 0 1 7 0M5 12.9a10 10 0 0 1 5.2-2.8M19 12.9a10 10 0 0 0-2-1.5M2 8.8a15 15 0 0 1 4.2-2.7M22 8.8a15 15 0 0 0-11.3-3.8M12 20h.01',
    lock: 'M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1zM8 11V7a4 4 0 0 1 8 0v4',
    pencil: 'M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19zM14.5 6.5l3 3',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13',
    undo: 'M4 9h10a6 6 0 0 1 0 12H9M8 5L4 9l4 4',
    refresh: 'M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6',
    theme: 'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0zM12 3v18M12 7.5h7.5M12 12h9M12 16.5h7.5',
    fullscreen: 'M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3',
    reply: 'M9 17l-5-5 5-5M4 12h11a5 5 0 0 1 5 5v2'
  };
  const SVG = 'http://www.w3.org/2000/svg';
  function icon(name, more = '') {
    const svg = document.createElementNS(SVG, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', more ? `icon ${more}` : 'icon');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVG, 'path');
    path.setAttribute('d', ICONS[name] || ICONS.box);
    svg.append(path);
    return svg;
  }

  const KINDS = {
    assign: ['assign', 'workshop'], file: ['resource'], folder: ['folder'], page: ['page', 'book', 'lesson'], link: ['url'], video: ['supervideo', 'bigbluebuttonbn'],
    forum: ['forum', 'chat'], quiz: ['quiz', 'choice', 'feedback', 'survey', 'hvp', 'h5pactivity']
  };
  const ICON_OF = new Map(Object.entries(KINDS).flatMap(([name, types]) => types.map((type) => [type, name])));
  /** The drawing for an activity of this type. */
  const moduleIcon = (type) => ICON_OF.get(type) || 'box';

  // ---------------------------------------------------------------- what Moodle wrote
  let parser = null;
  /** HTML as plain text that keeps its lines. */
  function toText(html) {
    if (!html) return '';
    parser ??= new DOMParser();
    const { body } = parser.parseFromString(String(html), 'text/html');
    body.querySelectorAll('script, style').forEach((el) => el.remove());
    body.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
    body.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr').forEach((el) => el.append('\n'));
    return body.textContent.replace(/[ \t\u00a0]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  }

  /** Only web addresses are ever put into a link. */
  function safeHref(url) {
    try {
      const { protocol, href } = new URL(url);
      return protocol === 'https:' || protocol === 'http:' ? href : null;
    } catch {
      return null;
    }
  }

  /** "117 KB", "1,8 MB" */
  function fileSize(bytes) {
    if (!Number.isFinite(bytes)) return '';
    const [value, unit] = bytes < 1024 ? [bytes, 'B'] : bytes < 1048576 ? [bytes / 1024, 'KB'] : bytes < 1073741824 ? [bytes / 1048576, 'MB'] : [bytes / 1073741824, 'GB'];
    const digits = bytes >= 1048576 && value < 10 && Math.round(value * 10) % 10 ? 1 : 0;
    return `${BetterMoodleI18n.number(value, digits)} ${unit}`;
  }

  // ---------------------------------------------------------------- parts of a page
  const iconButton = (name, label, onclick, more = {}) => h('button', { ...more, class: `icon-btn ${more.class || ''}`.trim(), type: 'button', title: label, 'aria-label': label, onclick }, icon(name));

  /** A choice of one: [[value, text], …]. It shows the choice by itself; `change` does the rest. */
  function seg(label, options, value, change) {
    const el = h('div', { class: 'seg', role: 'group', 'aria-label': label }, options.map(([one, text]) => h('button', {
      type: 'button', class: one === value ? 'is-on' : null, 'aria-pressed': String(one === value),
      onclick: (event) => {
        for (const button of el.children) {
          button.classList.toggle('is-on', button === event.currentTarget);
          button.setAttribute('aria-pressed', String(button === event.currentTarget));
        }
        change(one);
      }
    }, text)));
    return el;
  }

  /** A search field. The page changes only what is below it, so nobody is interrupted while typing. */
  function find(id, hint, value, change) {
    const input = h('input', { id, type: 'search', value, placeholder: hint, 'aria-label': hint, autocomplete: 'off', enterkeyhint: 'search', oninput: () => change(input.value) });
    return h('label', { class: 'find' }, icon('search'), input);
  }

  /** A part of a page with its title. `count` stands beside it. */
  const part = (title, count, body, { late = false, level = 2, more = null } = {}) => h('section', { class: 'part' },
    h('div', { class: 'part-head' }, h(`h${level}`, { class: late ? 'late' : null }, title), count === '' || count === null || count === undefined ? null : h('span', { class: 'count' }, String(count)), more), body);

  const list = (rows, more = '') => h('div', { class: `list ${more}`.trim() }, rows);

  /** A short line where there is nothing to list. */
  const quiet = (text) => h('p', { class: 'quiet' }, text);
  const waiting = () => h('div', { class: 'state is-loading', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), tr('Betöltés…'));
  /** What stands on a page that has nothing to show. */
  const empty = (pic, title, text = '', button = null) => h('div', { class: 'state' }, pic instanceof Node ? pic : icon(pic, 'icon-lg'), h('b', null, title), text ? h('p', null, text) : null, button);

  /** Makes a field as high as its text, where the browser does not do that by itself (`field-sizing`). */
  function fit(el) {
    if (!CSS.supports('field-sizing', 'content') && el.scrollHeight > el.clientHeight) el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }
  /** A field for longer answers. */
  function area(props) {
    const el = h('textarea', { class: 'area', rows: 4, ...props });
    el.addEventListener('input', () => fit(el));
    let width = 0;
    new ResizeObserver(() => { // it has come into the page, or the phone was turned
      if (el.clientWidth === width) return;
      width = el.clientWidth;
      fit(el);
    }).observe(el);
    return el;
  }

  /** A button that is at work cannot be pressed again. It keeps the focus: from one that is `disabled` the browser would take it. */
  const rest = (button, isResting) => (isResting ? button.setAttribute('aria-disabled', 'true') : button.removeAttribute('aria-disabled'));
  const isResting = (button) => button.getAttribute('aria-disabled') === 'true';

  return { h, add, fill, put, icon, moduleIcon, toText, safeHref, fileSize, iconButton, seg, find, part, list, quiet, waiting, empty, area, fit, rest, isResting };
})();

// ==========================================================================
// BetterMoodle - Drawing what a plugin shows
// A plugin never touches the page: it sends a tree of pieces ({ $: 'button', text, onClick }), and this
// turns them into elements. Only the pieces and properties below exist; anything else is left out.
// ==========================================================================
'use strict';

globalThis.BetterMoodlePluginView = (() => {
  const { h, ICONS, icon } = BetterMoodleUI;
  const SVG = 'http://www.w3.org/2000/svg';
  const MOST = 2500; // pieces in one place

  // ---- From pieces to elements ---------------------------------------------------------------------
  // A spec is { id, tag, attrs, props, on, kids } or a string, or { id, node() } for something drawn once.
  const text = (value, max = 4000) => (typeof value === 'string' || typeof value === 'number' ? String(value).slice(0, max) : '');
  const oneOf = (value, ...allowed) => (allowed.includes(value) ? value : null);
  const share = (value) => Math.min(1, Math.max(0, Number(value) || 0));
  const ink = (value) => (Number.isInteger(value) && value >= 0 && value < 8 ? value : null);
  // The page sets these properties when the user chose other colours for the covers.
  const inked = (value) => (ink(value) === null ? {} : { style: `--ink: var(--bm-ink-${value}, ${BetterMoodleCovers.INK_SETS[0][2][value][0]}); --on-ink: var(--bm-on-ink-${value}, #12201f)`, 'data-ink': '' });
  const symbol = (name, size = 17) => (typeof name === 'string' && Object.hasOwn(ICONS, name) ? { id: `icon:${name}:${size}`, node: () => icon(name, size) } : null);
  const works = (value) => (Number.isInteger(value?.fn) ? value.fn : null);

  function el(tag, attrs, ...kids) {
    const { on, props, key, ...rest } = attrs || {};
    return { id: `${tag}.${String(rest.class || '').split(' ')[0]}${key === undefined ? '' : `:${key}`}`, tag, attrs: rest, props, on, kids: kids.flat(4).filter((kid) => kid !== null && kid !== undefined && kid !== false && kid !== '') };
  }

  class View {
    /** @param {{ run(n, index, value), address(url): string, courseName(id): string }} host */
    constructor(root, host) {
      this.root = root;
      this.host = host;
      this.n = 0;
      this.left = 0;
    }

    draw(n, tree) {
      this.n = n;
      this.left = MOST;
      patch(this.root, this.all(tree));
    }
    all(tree) {
      return (Array.isArray(tree) ? tree : []).map((node) => this.make(node)).filter(Boolean);
    }
    make(node) {
      if (typeof node === 'string') return --this.left < 0 ? null : node;
      if (!node || typeof node !== 'object' || --this.left < 0 || !Object.hasOwn(PIECES, node.$)) return null;
      return PIECES[node.$](node, this);
    }
    /** What an event does: it runs the function with this number in the plugin. */
    does(value) {
      const index = works(value);
      const n = this.n;
      return index === null ? null : (result) => this.host.run(n, index, result);
    }
  }

  const words = (node, name, tag, ...more) => el(tag, {
    class: [name, ...more].filter(Boolean).join(' '), 'data-tone': oneOf(node.tone, 'muted', 'danger', 'success', 'warning', 'accent'), 'data-size': oneOf(node.size, 'small', 'large'),
    'data-strong': node.strong ? '' : null, 'data-lines': node.lines ? '' : null, title: text(node.hint, 300) || null
  }, text(node.text));

  const holder = (name) => (node, view) => el('div', {
    class: name, 'data-gap': oneOf(node.gap, 'none', 'small', 'large'), 'data-align': oneOf(node.align, 'between', 'center', 'end', 'top'), 'data-wrap': node.wrap === false ? 'no' : null,
    'data-tone': oneOf(node.tone, 'danger', 'success', 'accent'), ...inked(node.colour),
    ...(name === 'bp-grid' && { style: `--cols: ${Math.min(8, Math.max(1, Math.round(Number(node.columns) || 2)))}` })
  }, view.all(node.kids));

  /** A number of the plugin's own list of choices: ['a', 'b'] or [['a', 'Első'], ...] */
  const choices = (options) => (Array.isArray(options) ? options : []).slice(0, 200).map((o) => (Array.isArray(o) ? [text(o[0], 200), text(o[1] ?? o[0], 200)] : [text(o, 200), text(o, 200)]));

  const change = (view, value, read) => {
    const run = view.does(value);
    return run ? (e) => run(read(e.currentTarget, e)) : undefined;
  };

  const PIECES = {
    stack: holder('bp-stack'),
    row: holder('bp-row'),
    grid: holder('bp-grid'),
    box: holder('bp-box'),
    list: holder('bp-list'),
    line: () => el('hr', { class: 'bp-line' }),

    title: (node) => words(node, 'bp-title', 'h4'),
    text: (node) => words(node, 'bp-text', 'p'),
    number: (node) => words(node, 'bp-number', 'p'),
    badge: (node) => el('span', { class: 'bp-badge', 'data-tone': oneOf(node.tone, 'danger', 'success', 'warning', 'accent'), ...inked(node.colour) }, text(node.text, 60)),
    empty: (node) => el('div', { class: 'bp-empty' }, node.art ? picture(node.art, ink(node.colour) ?? 0) : null, el('p', { class: 'bp-text' }, text(node.text, 400))),

    button(node, view) {
      const run = view.does(node.onClick);
      const label = text(node.text, 120);
      const sure = text(node.sure, 80);
      return el('button', {
        class: 'bp-btn', type: 'button', key: node.key, 'data-kind': oneOf(node.kind, 'main', 'quiet', 'danger'), 'data-small': node.small ? '' : null, 'data-wide': node.wide ? '' : null,
        title: text(node.hint, 200) || null, 'aria-label': label ? null : text(node.hint, 200) || null, 'aria-pressed': typeof node.on === 'boolean' ? String(node.on) : null, ...inked(node.colour),
        props: { disabled: Boolean(node.disabled) },
        on: {
          click: run && ((e) => {
            const button = e.currentTarget;
            if (!sure || button.dataset.sure !== undefined) {
              delete button.dataset.sure;
              run();
              return;
            }
            // Something that cannot be undone asks once more, in place.
            button.dataset.sure = sure;
            clearTimeout(button.bpSure);
            button.bpSure = setTimeout(() => { delete button.dataset.sure; }, 3500);
          })
        }
      }, symbol(node.icon), label ? el('span', { class: 'bp-btn-text' }, label) : null);
    },

    link(node, view) {
      const address = view.host.address(text(node.url, 3000));
      return address ? el('a', { class: node.button ? 'bp-btn' : 'bp-link', href: address, 'data-small': node.small ? '' : null }, symbol(node.icon), text(node.text, 300)) : words(node, 'bp-text', 'span');
    },

    item(node, view) {
      const address = node.url ? view.host.address(text(node.url, 3000)) : '';
      const run = view.does(node.onClick);
      const lead = node.course ? { id: `course:${node.course}`, node: () => view.host.courseCover(String(node.course)) } : node.art ? picture(node.art, ink(node.colour) ?? 0) : symbol(node.icon, 18);
      const main = [
        lead ? el('span', { class: 'bp-lead' }, lead) : null,
        el('span', { class: 'bp-item-text' }, el('b', null, text(node.text, 300)), node.note ? el('span', null, text(node.note, 400)) : null),
        node.side ? el('span', { class: 'bp-side', 'data-tone': oneOf(node.tone, 'muted', 'danger', 'success', 'warning', 'accent') }, text(node.side, 80)) : null
      ];
      const attrs = { class: 'bp-item-main' };
      return el('div', { class: 'bp-item', key: node.key, 'data-done': node.done ? '' : null, 'data-now': node.now ? '' : null, ...inked(node.colour) },
        node.check !== undefined ? tick(node.check, text(node.text, 300), change(view, node.onCheck, (box) => box.checked)) : null,
        address ? el('a', { ...attrs, href: address }, main) : run ? el('button', { ...attrs, type: 'button', on: { click: () => run() } }, main) : el('div', attrs, main),
        node.end ? el('span', { class: 'bp-end' }, view.all(node.end)) : null,
        node.kids?.length ? el('div', { class: 'bp-item-more' }, view.all(node.kids)) : null);
    },

    field(node, view) {
      const type = oneOf(node.type, 'text', 'number', 'date', 'time', 'area', 'colour') || 'text';
      const run = view.does(node.onChange);
      const enter = view.does(node.onEnter);
      const send = (field) => { (field.bpSent ??= []).push(field.value); field.bpSent.splice(0, field.bpSent.length - 40); run?.(field.value); };
      const area = type === 'area';
      const field = el(area ? 'textarea' : 'input', {
        class: area ? 'bp-area' : type === 'colour' ? 'bp-colour' : 'bp-input', key: node.key, type: area ? null : type === 'colour' ? 'color' : type, placeholder: text(node.placeholder, 200) || null, rows: area ? Math.min(40, Math.max(2, Number(node.rows) || 4)) : null,
        maxlength: Math.min(200000, Math.max(1, Number(node.max) || (area ? 200000 : 500))), 'aria-label': text(node.label, 200) || text(node.placeholder, 200) || null, step: type === 'number' ? text(node.step, 10) || 'any' : null,
        inputmode: type === 'number' ? 'decimal' : null, spellcheck: area ? 'true' : 'false', autocomplete: 'off', 'data-short': node.short ? '' : null,
        props: { fieldValue: text(node.value, 200000), disabled: Boolean(node.disabled) },
        on: {
          input: (e) => send(e.currentTarget),
          keydown: enter && ((e) => {
            if (e.key !== 'Enter' || e.isComposing || (area && !e.ctrlKey)) return;
            e.preventDefault();
            e.currentTarget.bpSent = [];
            enter(e.currentTarget.value);
          })
        }
      });
      return node.label ? el('label', { class: 'bp-label', key: node.key }, el('span', null, text(node.label, 200)), field) : field;
    },

    check: (node, view) => el('label', { class: 'bp-check', key: node.key, 'data-done': node.done && node.value ? '' : null }, tick(node.value, '', change(view, node.onChange, (box) => box.checked)), el('span', null, text(node.text, 400))),

    select(node, view) {
      const options = choices(node.options);
      const select = el('select', { class: 'bp-select', key: node.key, 'aria-label': text(node.label, 200) || null, props: { value: text(node.value, 200) }, on: { change: change(view, node.onChange, (s) => s.value) } },
        options.map(([value, label]) => el('option', { value, key: value }, label)));
      return node.label ? el('label', { class: 'bp-label' }, el('span', null, text(node.label, 200)), select) : select;
    },
    segment(node, view) {
      const run = view.does(node.onChange);
      return el('div', { class: 'bp-segment', role: 'group', 'aria-label': text(node.label, 200) || null }, choices(node.options).map(([value, label]) => (
        el('button', { type: 'button', class: 'bp-part', key: value, 'aria-pressed': String(value === text(node.value, 200)), on: { click: () => run?.(value) } }, label))));
    },
    slider(node, view) {
      const [min, max] = [Number(node.min) || 0, Number.isFinite(node.max) ? node.max : 100];
      const at = share((node.value - min) / (max - min || 1)) * 100;
      return el('label', { class: 'bp-slider' }, node.label ? el('span', { class: 'bp-slider-name' }, text(node.label, 100)) : null, el('input', {
        type: 'range', class: 'bp-range', min, max, step: Number(node.step) || 1, style: `--at: ${at}%`, 'aria-label': text(node.label, 100) || null, props: { fieldValue: String(node.value) },
        on: { input: (e) => { e.currentTarget.style.setProperty('--at', `${share((e.currentTarget.value - min) / (max - min || 1)) * 100}%`); (e.currentTarget.bpSent ??= []).push(e.currentTarget.value); view.does(node.onChange)?.(Number(e.currentTarget.value)); } }
      }), node.show ? el('output', null, text(node.show, 20)) : null);
    },

    bar: (node) => el('div', { class: 'bp-bar', ...inked(node.colour) }, node.label || node.side ? el('div', { class: 'bp-bar-text' }, el('span', null, text(node.label, 200)), el('span', null, text(node.side, 60))) : null,
      el('div', { class: 'bp-track' }, el('i', { style: `width: ${share(node.value) * 100}%` }))),
    ring(node) {
      const around = 2 * Math.PI * 52;
      const circle = (attrs) => el('circle', { cx: 60, cy: 60, r: 52, fill: 'none', 'stroke-width': 9, ...attrs });
      return el('div', { class: 'bp-ring', 'data-size': oneOf(node.size, 'small', 'large'), ...inked(node.colour) },
        el('svg', { viewBox: '0 0 120 120', 'aria-hidden': 'true' }, circle({ class: 'bp-ring-track' }), circle({ class: 'bp-ring-at', 'stroke-linecap': 'round', 'stroke-dasharray': around.toFixed(1), 'stroke-dashoffset': (around * (1 - share(node.value))).toFixed(1), transform: 'rotate(-90 60 60)' })),
        el('div', { class: 'bp-ring-text' }, el('b', null, text(node.label, 12)), node.note ? el('span', null, text(node.note, 40)) : null));
    },
    /** Columns: [{ label, value, text, colour }] */
    bars(node) {
      const values = (Array.isArray(node.values) ? node.values : []).slice(0, 60);
      const most = Math.max(Number(node.max) || 0, ...values.map((v) => Number(v?.value) || 0)) || 1;
      return el('div', { class: 'bp-bars', role: 'img', 'aria-label': `${text(node.label, 200)} ${values.map((v) => `${text(v?.label, 40)}: ${text(v?.text ?? v?.value, 40)}`).join(', ')}` },
        values.map((v) => el('div', { class: 'bp-column', 'data-now': v?.now ? '' : null, title: text(v?.hint, 200) || null, ...inked(v?.colour) }, el('span', null, text(v?.text, 20)), el('i', { style: `height: ${Math.max(share((Number(v?.value) || 0) / most) * 100, 2)}%` }), el('small', null, text(v?.label, 20)))));
    },
    /** A calendar of small squares, seven to a column: [{ level: 0-4, hint }] */
    days: (node) => el('div', { class: 'bp-days', role: 'img', 'aria-label': text(node.label, 300) || null }, (Array.isArray(node.values) ? node.values : []).slice(0, 400).map((d) => (
      d ? el('i', { 'data-level': Math.min(4, Math.max(0, Math.round(Number(d.level) || 0))), title: text(d.hint, 120) || null, 'data-now': d.now ? '' : null }) : el('i', { 'data-level': 'none' })))),

    cover(node, view) {
      const width = Math.min(200, Math.max(20, Number(node.width) || 56));
      const drawing = node.course ? { id: `course:${node.course}`, node: () => view.host.courseCover(String(node.course)) } : picture(node.art, ink(node.colour) ?? 0, text(node.name, 60));
      return el('span', { class: 'bp-cover', style: `width: ${width}px` }, drawing);
    },
    flip(node, view) {
      const run = view.does(node.onClick);
      const side = (name, value, label) => el('span', { class: name }, label ? el('small', null, text(label, 60)) : null, el('span', null, text(value, 2000)));
      return el('button', { type: 'button', class: 'bp-flip', key: node.key, 'data-turned': node.value ? '' : null, ...inked(node.colour), on: { click: () => run?.() } },
        el('span', { class: 'bp-flip-card' }, side('bp-front', node.front, node.frontLabel), side('bp-back', node.back, node.backLabel)));
    }
  };

  const tick = (value, label, onChange) => el('span', { class: 'bp-tick' }, el('input', { type: 'checkbox', 'aria-label': label || null, props: { checked: Boolean(value) }, on: { change: onChange } }), { id: 'tick', node: () => icon('check', 14) });

  function picture(art, colour, name) {
    const known = typeof art === 'string' ? art : BetterMoodleCovers.cleanShapes(art);
    const drawn = known.length ? known : 'kiegeszitok';
    return { id: `cover:${JSON.stringify(drawn)}:${colour}:${name || ''}`, node: () => coverOf(drawn, colour, name) };
  }
  /** A picture as a small book, in the colours the user chose for the covers. */
  function coverOf(art, colour = 0, name = '') {
    const inks = BetterMoodleCovers.inksOf();
    const book = h('span', { class: 'bp-book', 'aria-hidden': 'true' }, BetterMoodleCovers.picture(art, inks[colour % 8], { labelled: Boolean(name) }));
    if (name) book.append(h('span', { class: 'bp-book-name' }, name));
    return book;
  }

  // ---- Changing only what changed --------------------------------------------------------------------
  // So that the caret stays where it is and a card that turns can turn.
  function patch(parent, specs) {
    let at = parent.firstChild;
    for (const spec of specs) {
      const id = typeof spec === 'string' ? '#' : spec.id;
      let node = at;
      while (node && node.bpId !== id) node = node.nextSibling;
      if (!node) node = create(spec, id);
      if (node === at) at = at.nextSibling;
      else parent.insertBefore(node, at);
      if (typeof spec === 'string') { if (node.data !== spec) node.data = spec; } else if (!spec.node) update(node, spec);
    }
    while (at) {
      const next = at.nextSibling;
      at.remove();
      at = next;
    }
  }

  function create(spec, id) {
    const node = typeof spec === 'string' ? document.createTextNode(spec) : spec.node ? spec.node() : ['svg', 'circle'].includes(spec.tag) ? document.createElementNS(SVG, spec.tag) : document.createElement(spec.tag);
    node.bpId = id;
    return node;
  }

  function update(node, { attrs, props, on, kids }) {
    const old = node.bpAttrs || {};
    for (const name of Object.keys(old)) if (!(name in attrs)) node.removeAttribute(name);
    for (const [name, value] of Object.entries(attrs)) {
      if (value === old[name]) continue;
      if (value === null || value === undefined || value === false) node.removeAttribute(name);
      else node.setAttribute(name, value);
    }
    node.bpAttrs = attrs;

    if (!node.bpOn) node.bpOn = {};
    for (const [name, work] of Object.entries(on || {})) {
      if (!(name in node.bpOn)) node.addEventListener(name, (e) => node.bpOn[name]?.(e));
      node.bpOn[name] = work;
    }
    patch(node, kids);
    // After the options of a select are there
    for (const [name, value] of Object.entries(props || {})) {
      if (name !== 'fieldValue') { if (node[name] !== value) node[name] = value; continue; }
      if (node.value === value || node.bpWas === value) continue;
      node.bpWas = value;
      // What comes back late is something the user typed a moment ago: it must not take back the letters since.
      if (!node.bpSent?.includes(value)) node.value = value;
    }
  }

  // ---- Styling ----------------------------------------------------------------------------------------
  const CSS = `
.bp { --fill: var(--mp-accent-fill, var(--accent-fill, var(--accent))); --r: max(6px, var(--mp-radius, 12px)); --ri: max(4px, var(--mp-radius-inner, 8px)); --soft: var(--bg-elevated);
  color: var(--text-primary); font: 400 15px/1.45 var(--font-sans, "BM Gabarito", system-ui, sans-serif); text-align: left; -webkit-font-smoothing: antialiased; }
.bp, .bp *, .bp *::before, .bp *::after { box-sizing: border-box; }
.bp :is(h3, h4, p, hr) { margin: 0; padding: 0; }
.bp :is(button, input, select, textarea) { font: inherit; color: inherit; letter-spacing: inherit; }
.bp button { cursor: pointer; }
.bp button:disabled { cursor: default; opacity: 0.5; }
.bp [hidden] { display: none !important; }
.bp :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.bp ::placeholder { color: var(--text-muted); opacity: 1; }
[data-ink] { --at: var(--ink); }

.bp-stack { display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; }
.bp-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; min-width: 0; }
.bp-row[data-wrap="no"] { flex-wrap: nowrap; }
.bp-row > .bp-stack { flex: 1; min-width: 0; }
.bp-row > .bp-text { min-width: 0; }
.bp-row > .bp-label { flex: 1 1 120px; }
.bp-row > :is(.bp-input:not([data-short]), .bp-select) { flex: 1 1 120px; width: auto; min-width: 0; }
.bp-grid { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: 10px; }
.bp-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
.bp-box { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; padding: 12px 14px; border-radius: var(--ri); background: var(--soft); }
.bp-box[data-ink] { background: var(--ink); color: var(--on-ink); --text-secondary: var(--on-ink); --text-muted: var(--on-ink); }
[data-gap="none"] { gap: 0; } [data-gap="small"] { gap: 6px; } [data-gap="large"] { gap: 20px; }
[data-align="between"] { justify-content: space-between; } [data-align="center"] { justify-content: center; justify-items: center; text-align: center; } [data-align="end"] { justify-content: flex-end; } [data-align="top"] { align-items: flex-start; }
.bp-line { width: 100%; height: 1px; border: 0; background: var(--border-subtle); }

.bp-title { font-size: 16px; font-weight: 700; letter-spacing: -0.005em; overflow-wrap: anywhere; }
.bp-text { color: var(--text-secondary); overflow-wrap: anywhere; text-wrap: pretty; }
.bp-text[data-strong] { color: var(--text-primary); font-weight: 600; }
.bp-text[data-lines] { white-space: pre-wrap; }
.bp :is(.bp-text, .bp-title)[data-size="small"] { font-size: 13.5px; } .bp :is(.bp-text, .bp-title)[data-size="large"] { font-size: 19px; line-height: 1.35; }
.bp-number { font-size: 44px; font-weight: 800; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .bp-number[data-size="small"] { font-size: 28px; } .bp-number[data-size="large"] { font-size: 64px; }
.bp [data-tone="muted"] { color: var(--text-muted); } .bp [data-tone="danger"] { color: var(--danger); } .bp [data-tone="success"] { color: var(--success); } .bp [data-tone="warning"] { color: var(--warning); } .bp [data-tone="accent"] { color: var(--accent); }
.bp-badge { justify-self: start; display: inline-flex; align-items: center; min-height: 23px; padding: 1px 9px; border-radius: 99px; background: var(--bg-hover); font-size: 13px; font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.bp-badge[data-ink] { background: var(--ink); color: var(--on-ink); }
.bp-empty { display: grid; justify-items: center; gap: 12px; padding: 10px 6px 8px; text-align: center; }
.bp-empty .bp-book { width: 62px; } .bp-empty .bp-text { max-width: 34ch; }

.bp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 7px; min-height: 37px; padding: 5px 14px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: transparent; color: inherit; font-weight: 600; line-height: 1.25; text-decoration: none; transition: background-color 110ms ease-out, transform 80ms ease-out; }
.bp-btn:not(:has(.bp-btn-text)):not(a) { width: 37px; padding: 0; } .bp-btn[data-small]:not(:has(.bp-btn-text)):not(a) { width: 31px; }
.bp-btn:hover:not(:disabled) { background: var(--bg-hover); } .bp-btn:active:not(:disabled) { transform: scale(0.97); }
.bp-btn[data-kind="main"] { border-color: var(--fill); background: var(--fill); color: var(--accent-fg); } .bp-btn[data-kind="main"]:hover:not(:disabled) { background: var(--fill); filter: brightness(1.08); }
.bp-btn[data-ink] { border-color: var(--ink); background: var(--ink); color: var(--on-ink); } .bp-btn[data-ink]:hover:not(:disabled) { background: var(--ink); filter: brightness(1.06); }
.bp-btn[data-kind="quiet"] { border-color: transparent; color: var(--text-secondary); } .bp-btn[data-kind="quiet"]:hover:not(:disabled) { color: var(--text-primary); }
.bp-btn[data-kind="danger"] { color: var(--danger); }
.bp-btn[data-small] { min-height: 31px; padding: 2px 10px; font-size: 14px; } .bp-btn[data-wide] { width: 100%; }
.bp-btn[aria-pressed="true"] { border-color: var(--fill); background: var(--fill); color: var(--accent-fg); }
.bp-btn[data-sure] { width: auto !important; padding: 2px 12px !important; border-color: var(--danger); background: var(--danger); color: var(--bg-canvas); font-size: 14px; } .bp-btn[data-sure] > * { display: none; } .bp-btn[data-sure]::after { content: attr(data-sure); }
.bp-link { display: inline-flex; align-items: center; gap: 6px; color: var(--accent); font-weight: 600; text-decoration: none; overflow-wrap: anywhere; } .bp-link:hover { text-decoration: underline; text-underline-offset: 3px; }

.bp-item { display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; margin: 0 -8px; padding: 0 8px; border-radius: var(--ri); }
.bp-item:has(:is(a, button).bp-item-main:hover) { background: var(--bg-hover); }
.bp-item-main { display: flex; flex: 1; align-items: center; gap: 11px; min-width: 0; min-height: 44px; padding: 6px 0; border: 0; background: none; color: inherit; text-align: left; text-decoration: none; }
.bp-lead { display: grid; flex: none; place-items: center; width: 24px; color: var(--text-secondary); } .bp-lead > :is(.bp-book, .mp-cover) { width: 24px; }
.bp-item-text { display: grid; flex: 1; min-width: 0; } .bp-item-text > b { font-weight: 600; overflow-wrap: anywhere; } .bp-item-text > span { color: var(--text-secondary); font-size: 13.5px; overflow-wrap: anywhere; }
.bp-side { flex: none; max-width: 45%; color: var(--text-secondary); font-size: 14px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
.bp-end { display: flex; flex: none; align-items: center; gap: 4px; } .bp-item-more { flex-basis: 100%; padding: 0 0 10px; }
.bp-item[data-done] .bp-item-text > b { color: var(--text-muted); text-decoration: line-through; text-decoration-thickness: 1.5px; }
.bp-item[data-now] { background: var(--soft); } .bp-item[data-now][data-ink] { background: var(--ink); color: var(--on-ink); --text-secondary: var(--on-ink); }

.bp :is(.bp-input, .bp-select, .bp-area) { width: 100%; min-width: 0; border: 1px solid var(--border-strong); border-radius: var(--ri); background: var(--bg-canvas); }
.bp :is(.bp-input, .bp-select) { height: 38px; padding: 0 11px; } .bp-select { padding-right: 5px !important; cursor: pointer; } .bp-select option { background: var(--bg-surface); color: var(--text-primary); }
.bp-input[data-short] { width: 84px; } .bp-input::-webkit-calendar-picker-indicator { opacity: 0.65; cursor: pointer; } .bp { color-scheme: var(--bp-scheme, dark); }
.bp-area { display: block; padding: 10px 12px; line-height: 1.55; resize: vertical; } .bp-colour { width: 44px; height: 38px; padding: 3px; border: 1px solid var(--border-strong); border-radius: var(--ri); background: transparent; }
.bp-label { display: grid; gap: 5px; min-width: 0; } .bp-label > span:first-child { color: var(--text-secondary); font-size: 14px; font-weight: 600; }

.bp-tick { position: relative; display: grid; flex: none; place-items: center; width: 22px; height: 22px; }
.bp-tick input { position: absolute; inset: -6px; width: 34px; height: 34px; margin: 0; opacity: 0; cursor: pointer; }
.bp-tick::before { content: ""; position: absolute; inset: 0; border: 2px solid var(--border-strong); border-radius: 6px; transition: background-color 130ms ease-out, border-color 130ms ease-out, transform 220ms cubic-bezier(0.3, 1, 0.5, 1); }
.bp-tick:has(input:checked)::before { border-color: var(--fill); background: var(--fill); } .bp-tick:has(input:active)::before { transform: scale(0.86); }
.bp-tick:has(input:focus-visible)::before { outline: 2px solid var(--accent); outline-offset: 2px; }
.bp-tick svg { position: relative; color: var(--accent-fg); pointer-events: none; stroke-width: 3.4; stroke-dasharray: 26; stroke-dashoffset: 26; transition: stroke-dashoffset 210ms ease-out 50ms; } .bp-tick input:checked + svg { stroke-dashoffset: 0; }
.bp-check { display: flex; align-items: center; gap: 10px; min-height: 34px; cursor: pointer; } .bp-check[data-done] > span:last-child { color: var(--text-muted); text-decoration: line-through; }
.bp-segment { display: flex; flex-wrap: wrap; gap: 2px; justify-self: start; padding: 3px; border: 1px solid var(--border-strong); border-radius: calc(var(--ri) + 2px); }
.bp-part { min-height: 29px; padding: 2px 11px; border: 0; border-radius: var(--ri); background: transparent; color: var(--text-secondary); font-size: 14px; font-weight: 600; } .bp-part:hover { color: var(--text-primary); } .bp-part[aria-pressed="true"] { background: var(--fill); color: var(--accent-fg); }
.bp-slider { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; } .bp-slider-name { flex-basis: 100%; color: var(--text-secondary); font-size: 14px; font-weight: 600; } .bp-slider output { min-width: 40px; text-align: right; font-weight: 600; font-variant-numeric: tabular-nums; }
.bp-range { flex: 1; min-width: 90px; height: 24px; margin: 0; appearance: none; background: none; cursor: pointer; }
.bp-range::-webkit-slider-runnable-track { height: 6px; border-radius: 9px; background: linear-gradient(90deg, var(--fill) var(--at), var(--bg-hover) var(--at)); } .bp-range::-moz-range-track { height: 6px; border-radius: 9px; background: linear-gradient(90deg, var(--fill) var(--at), var(--bg-hover) var(--at)); }
.bp-range::-webkit-slider-thumb { width: 19px; height: 19px; margin-top: -6.5px; appearance: none; border: 3px solid var(--fill); border-radius: 99px; background: var(--accent-fg); } .bp-range::-moz-range-thumb { width: 13px; height: 13px; border: 3px solid var(--fill); border-radius: 99px; background: var(--accent-fg); }

.bp-bar { display: grid; gap: 5px; } .bp-bar-text { display: flex; justify-content: space-between; gap: 10px; font-size: 14px; font-weight: 600; } .bp-bar-text > :last-child { color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.bp-track { height: 8px; overflow: hidden; border-radius: 9px; background: var(--bg-hover); } .bp-track > i { display: block; height: 100%; border-radius: inherit; background: var(--at, var(--fill)); transition: width 320ms cubic-bezier(0.2, 0.8, 0.3, 1); }
.bp-ring { position: relative; justify-self: center; width: 176px; aspect-ratio: 1; } .bp-ring[data-size="small"] { width: 104px; } .bp-ring[data-size="large"] { width: 232px; }
.bp-ring svg { display: block; width: 100%; height: 100%; } .bp-ring-track { stroke: var(--bg-hover); } .bp-ring-at { stroke: var(--at, var(--fill)); transition: stroke-dashoffset 500ms linear; }
.bp-ring-text { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: 4px; text-align: center; } .bp-ring-text > b { font-size: 39px; font-weight: 800; line-height: 1; letter-spacing: -0.03em; font-variant-numeric: tabular-nums; } .bp-ring-text > span { color: var(--text-secondary); font-size: 14px; }
.bp-ring[data-size="small"] b { font-size: 24px; } .bp-ring[data-size="small"] .bp-ring-text > span { font-size: 12.5px; } .bp-ring[data-size="large"] b { font-size: 52px; }
.bp-bars { display: flex; align-items: flex-end; gap: 6px; height: 128px; } .bp-column { display: flex; flex: 1; flex-direction: column; justify-content: flex-end; align-items: center; min-width: 0; height: 100%; }
.bp-column > i { flex: none; width: 100%; max-width: 34px; border-radius: 4px 4px 1px 1px; background: var(--at, var(--border-strong)); max-height: calc(100% - 38px); } .bp-column[data-now] > i { background: var(--fill); }
.bp-column > :is(span, small) { height: 19px; color: var(--text-secondary); font-size: 12.5px; line-height: 19px; white-space: nowrap; font-variant-numeric: tabular-nums; } .bp-column > span { color: var(--text-primary); font-weight: 600; }
.bp-days { display: grid; grid-template-rows: repeat(7, 1fr); grid-auto-flow: column; grid-auto-columns: minmax(0, 14px); gap: 3px; } [data-original] .bp-days { grid-auto-columns: minmax(0, 17px); } .bp-days > i { aspect-ratio: 1; border-radius: 3px; background: var(--bg-hover); }
.bp-days > i[data-level="none"] { visibility: hidden; } .bp-days > i[data-level="1"] { background: color-mix(in srgb, var(--fill) 38%, var(--bg-surface)); } .bp-days > i[data-level="2"] { background: color-mix(in srgb, var(--fill) 60%, var(--bg-surface)); } .bp-days > i[data-level="3"] { background: color-mix(in srgb, var(--fill) 80%, var(--bg-surface)); } .bp-days > i[data-level="4"] { background: var(--fill); } .bp-days > i[data-now] { outline: 2px solid var(--text-primary); outline-offset: 1px; }

.bp-book, .bp .mp-cover { position: relative; display: block; overflow: hidden; aspect-ratio: 96 / 126; border-radius: 2px 4px 4px 2px; background: var(--bg-hover); } .bp-book { width: 100%; }
.bp-book > svg, .bp .mp-cover > svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; } .bp-book::after, .bp .mp-cover::after { content: ""; position: absolute; inset: 0 auto 0 0; width: max(2px, 5.5%); background: rgba(0, 0, 0, 0.17); }
.bp-book-name { position: relative; display: block; padding: 8% 8% 7% 13%; background: #fff; color: #111114; font-size: 11.5px; font-weight: 700; line-height: 1.2; overflow-wrap: anywhere; } .bp-cover { display: block; flex: none; }

.bp-flip { display: block; width: 100%; min-height: 176px; padding: 0; border: 0; background: none; perspective: 1100px; }
.bp-flip-card { display: grid; min-height: 176px; transform-style: preserve-3d; transition: transform 460ms cubic-bezier(0.3, 0.9, 0.3, 1); } .bp-flip[data-turned] .bp-flip-card { transform: rotateY(180deg); }
.bp-flip-card > span { grid-area: 1 / 1; display: grid; align-content: center; justify-items: center; gap: 8px; padding: 22px 20px; border-radius: var(--r); background: #fdfdfb; color: #16181d; font-size: 19px; font-weight: 600; line-height: 1.35; text-align: center; white-space: pre-wrap; overflow-wrap: anywhere; backface-visibility: hidden; }
.bp-flip-card small { font-size: 13px; opacity: 0.72; } .bp-front { background-image: linear-gradient(#bcd3ea 1px, transparent 1px) !important; background-size: 100% 27px !important; background-position: 0 14px !important; }
.bp-flip .bp-back { background: var(--ink, var(--fill)); color: var(--on-ink, var(--accent-fg)); transform: rotateY(180deg); }
.is-still.bp *, .is-still .bp * { animation: none !important; transition: none !important; }
`;

  return { View, CSS, coverOf };
})();

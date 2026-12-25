// ==========================================================================
// BetterMoodle - Settings window
// The window and its controls; what stands on its pages is in settings-pages.js.
// On a Moodle page it floats over the page in a Shadow DOM, on the options page it fills the tab.
//
// host = {
//   state()              the current settings
//   apply(patch)         shows a change at once
//   save(patch)          keeps it
//   toast(text, icon)
//   ask(message)         Promise of the background script's answer
//   courses()            [{ id, title }]
//   onClose()            the window has gone
//   page                 true on the options page
// }
// ==========================================================================
'use strict';

globalThis.BetterMoodleSettings = (() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon, logo } = BetterMoodleUI;
  const pages = []; // filled by settings-pages.js
  let current = null; // the open window

  // ---- Small parts -------------------------------------------------------------------------------
  const button = (label, onclick, { main = false, danger = false, small = false, icon: name = '', ...rest } = {}) =>
    h('button', { type: 'button', class: `bms-btn${main ? ' is-main' : ''}${danger ? ' is-danger' : ''}${small ? ' is-small' : ''}`, onclick, ...rest }, name ? icon(name, small ? 15 : 17) : null, label);
  const iconButton = (name, label, onclick, cls = 'bms-icon-btn') => h('button', { type: 'button', class: cls, title: label, 'aria-label': label, onclick }, icon(name, cls === 'bms-icon-btn' ? 16 : 18));
  const note = (text) => h('p', { class: 'bms-note' }, text);

  /** A picture from the covers in one of the eight colours of the chosen set. */
  function cover(art, colour = 0, { name = '', style, inks, set: pictures } = {}) {
    const state = current.host.state();
    const set = inks || BetterMoodleCovers.inksOf(state.coverInks);
    const ink = set[colour % 8];
    const el = h('span', { class: 'bms-cover', 'aria-hidden': 'true' }, BetterMoodleCovers.picture(art, ink, { labelled: Boolean(name), style: style || state.coverStyle, ...(pictures && { set: pictures }) }));
    if (name) {
      const label = h('span', { class: 'bms-cover-label' }, name);
      const colours = BetterMoodleCovers.labelOf(style || state.coverStyle, ink);
      if (colours) [label.style.background, label.style.color] = colours;
      el.append(label);
    }
    return el;
  }

  /** The settings keep their own pictures, whatever the courses have. */
  const pageCover = (page, colour) => cover(page.art, colour, { set: BetterMoodleCoverSets.SETS[0] });

  // ---- Controls ----------------------------------------------------------------------------------
  // Each gives { el, sync(state) }; sync shows the value when it changed somewhere else.
  const CONTROLS = {
    switch(item, change) {
      const el = h('button', { type: 'button', class: 'bms-switch', role: 'switch', 'aria-checked': 'false', 'aria-label': item.title, onclick: () => change(el.getAttribute('aria-checked') !== 'true') },
        h('span', null, icon('check', 13)));
      return { el, sync: (value) => el.setAttribute('aria-checked', String(Boolean(value))) };
    },
    segment(item, change) {
      const buttons = item.options.map(([value, label]) => h('button', { type: 'button', onclick: () => change(value) }, label));
      return { el: h('div', { class: 'bms-segment', role: 'group', 'aria-label': item.title }, buttons), sync: (value) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(item.options[i][0] === value))) };
    },
    pick(item, change) {
      const el = h('select', { 'aria-label': item.title, onchange: () => change(el.value) });
      return {
        el,
        sync: (value, state) => {
          const options = typeof item.options === 'function' ? item.options(state) : item.options;
          el.replaceChildren(...options.map(([v, label]) => h('option', { value: v }, label)));
          el.value = value;
        }
      };
    },
    range(item, change) {
      const { min, max } = item.min === undefined ? BetterMoodleState.bounds(item.key) : item;
      const output = h('output');
      const input = h('input', { type: 'range', min, max, step: item.step || 1, 'aria-label': item.title, oninput: () => { show(Number(input.value)); change(Number(input.value), true); }, onchange: () => change(Number(input.value)) });
      const show = (value) => {
        input.style.setProperty('--at', `${((value - min) / (max - min)) * 100}%`);
        output.textContent = `${value}${item.unit || ''}`;
      };
      return { el: h('div', { class: 'bms-slider' }, input, output), sync: (value) => { input.value = String(value); show(Number(value)); } };
    },
    /** A colour that may be left to the theme. */
    colour(item, change) {
      const picker = h('input', { type: 'color', 'aria-label': item.title, oninput: () => { hex.value = picker.value; change(picker.value, true); }, onchange: () => change(picker.value) });
      const hex = h('input', { type: 'text', class: 'bms-input is-hex', maxlength: 7, placeholder: tr('Alap'), spellcheck: 'false', 'aria-label': tr('{1}, kód', item.title), onchange: () => {
        const value = hex.value.trim().toLowerCase();
        const full = /^[0-9a-f]{6}$/.test(value) ? `#${value}` : value;
        if (full === '' || BetterMoodleThemes.isHex(full)) change(full); else sync(current.host.state()[item.key], current.host.state());
      } });
      const clear = item.required ? null : iconButton('undo', tr('Vissza a téma színére'), () => change(''));
      const sync = (value, state) => {
        hex.value = value || '';
        picker.value = BetterMoodleThemes.isHex(value) ? value : item.standard?.(state) || '#000000';
        if (clear) clear.disabled = !value;
        if (clear) clear.style.visibility = value ? '' : 'hidden';
      };
      return { el: h('div', { class: 'bms-row-control' }, clear, hex, picker), sync };
    },
    text(item, change) {
      const el = h('input', { type: 'text', class: 'bms-input', maxlength: item.max || 200, placeholder: item.placeholder || '', 'aria-label': item.title, onchange: () => change(el.value.trim()) });
      return { el, sync: (value) => { if (el.value !== value) el.value = value ?? ''; } };
    },
    button(item) {
      return { el: button(item.label, () => item.run(current), { danger: item.danger, small: true }), sync() {} };
    }
  };

  /**
   * One line of the settings. Items are data, so that the search finds every one of them:
   * { key, type, title, desc, words, when(state), ...what the control needs }
   * With get(state) and set(value, live) in place of key it can stand for anything else.
   */
  function row(item) {
    const change = (value, live) => (item.set ? item.set(value, live) : current.set({ [item.key]: value }, live));
    const control = item.node ? { el: item.node(), sync() {} } : CONTROLS[item.type](item, change);
    const el = h(item.type === 'switch' && !item.open ? 'label' : 'div', { class: `bms-row${item.tall ? ' is-tall' : ''}${item.lead ? ' has-cover' : ''}` },
      item.lead ? item.lead() : null,
      h('span', { class: 'bms-row-text' }, h('b', null, item.title), item.desc ? h('span', null, item.desc) : null),
      control.el.classList?.contains('bms-row-control') ? control.el : h('span', { class: 'bms-row-control' }, item.open ? iconButton('sliders', item.openLabel, item.open) : null, control.el));
    current.follow((state) => {
      el.hidden = Boolean(item.when && !item.when(state));
      control.sync(item.get ? item.get(state) : state[item.key], state);
    });
    return el;
  }
  const rows = (items) => h('div', { class: 'bms-rows' }, items.map(row));

  /**
   * Choices that show what they look like: [{ id, name, show(): Node, small, edit() }]
   * get(state) says which one is on.
   */
  function gallery(choices, get, choose, label) {
    const buttons = choices.map((choice) => h('button', { type: 'button', onclick: () => choose(choice.id) },
      h('span', { class: 'bms-show', 'aria-hidden': 'true' }, choice.show(), h('span', { class: 'bms-tick' }, icon('check', 15))),
      h('span', { class: 'bms-choice-name' }, h('span', null, choice.name), choice.small ? h('small', null, choice.small) : null)));
    current.follow((state) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(choices[i].id === get(state)))));
    return h('div', { class: 'bms-gallery', role: 'group', 'aria-label': label }, choices.map((choice, i) => h('div', { class: 'bms-choice' }, buttons[i], choice.edit ? iconButton('pencil', tr('{1}: szerkesztés', choice.name), choice.edit) : null)));
  }

  // ---- The window --------------------------------------------------------------------------------
  /** Settings that change the colours of the whole page. */
  const REPAINTS = ['theme', 'themeAuto', 'themeLight', 'themeDark', 'uiScheme', 'look'];

  class Window {
    /**
     * host.apply(patch) puts the change in host.state() at once and returns the function that shows it.
     */
    constructor(host) {
      this.host = host;
      this.followers = [];
      this.waiting = null;
      this.pending = {};
      this.at = '';
    }

    /** Shows a change at once; while a slider moves, it is only kept when it stops. */
    set(patch, live = false) {
      // The pages do not have the sets of pictures, so they get the chosen one.
      if ('coverSet' in patch) patch = { ...patch, coverArt: BetterMoodleCoverSets.artOf(patch.coverSet) };
      Object.assign(this.pending, patch);
      const paint = this.host.apply(patch);
      clearTimeout(this.waiting);
      if (live) this.waiting = setTimeout(() => this.flush(), 350);
      else this.flush();
      const state = this.host.state();
      const show = () => { paint(); this.sync(); };
      if (live || !REPAINTS.some((key) => key in patch)) show();
      else BetterMoodleThemes.reveal(show, { on: state.themeReveal && BetterMoodleState.motionOf(state) === 'teljes', at: this.pointer, within: this.host.page ? null : this.el.getRootNode() });
    }
    flush() {
      clearTimeout(this.waiting);
      if (!Object.keys(this.pending).length) return;
      const { language } = this.pending;
      const saved = this.host.save(this.pending);
      this.pending = {};
      // Every text on the page is already in the old language.
      if (language && BetterMoodleI18n.idOf(language) !== BetterMoodleI18n.language) Promise.resolve(saved).then(() => this.host.reload(this.at));
    }
    follow(sync) {
      this.followers.push(sync);
      sync(this.host.state());
    }
    sync() {
      const state = this.host.state();
      for (const sync of this.followers) sync(state);
      this.el.classList.toggle('is-original', state.look === 'eredeti');
      (this.shade || this.el).classList.toggle('is-still', BetterMoodleState.motionOf(state) === 'nincs');
    }
    toast(text, name) { this.host.toast(text, name); }

    build() {
      const search = h('input', { type: 'text', placeholder: tr('Keresés a beállításokban'), 'aria-label': tr('Keresés a beállításokban'), spellcheck: 'false', oninput: () => { clear.hidden = !search.value; this.search(search.value); } });
      const clear = iconButton('x', tr('Keresés törlése'), () => { search.value = ''; clear.hidden = true; this.show(this.at || pages[0].id); search.focus(); });
      clear.hidden = true;
      this.toc = h('nav', { class: 'bms-toc', 'aria-label': tr('A beállítások fejezetei') });
      this.page = h('div', { class: 'bms-page', tabindex: '-1' });
      const tools = h('div', { class: 'bms-tools' },
        iconButton('arrow-left', tr('Tartalom'), () => { this.el.dataset.at = 'toc'; }, 'bms-tool bms-to-toc'),
        this.host.page ? null : iconButton('eye', tr('Az oldal megnézése'), () => this.peek(true), 'bms-tool'),
        this.host.page ? null : iconButton('x', tr('Bezárás (Esc)'), () => this.close(), 'bms-tool'));
      this.brand = h('span', { style: { display: 'grid' } });
      this.el = h('div', { class: `bms${this.host.page ? ' is-page' : ''}`, 'data-names': 'own', role: this.host.page ? 'main' : 'dialog', 'aria-modal': this.host.page ? null : 'true', 'aria-label': tr('Beállítások'), 'data-at': 'toc' },
        h('div', { class: 'bms-nav' },
          h('div', { class: 'bms-nav-top' }, h(this.host.page ? 'h1' : 'h2', { class: 'bms-title' }, this.brand, tr('Beállítások')), h('div', { class: 'bms-find' }, icon('search', 16), search, clear)),
          this.toc),
        this.page, tools);
      this.el.addEventListener('keydown', (e) => this.key(e));
      // Where a new theme starts to spread from: the pointer, or what the keyboard is on
      this.el.addEventListener('click', (e) => {
        const { left, top, width, height } = e.target.getBoundingClientRect();
        this.pointer = e.detail ? [e.clientX, e.clientY] : [left + width / 2, top + height / 2];
      }, true);
      this.searchField = search;
      this.fillToc();
      if (this.host.page) return this.el;
      this.shade = h('div', { class: 'bms-shade', onmousedown: (e) => { if (e.target === this.shade) this.close(); } }, this.el,
        h('div', { class: 'bms-peek' }, button(tr('Vissza a beállításokhoz'), () => this.peek(false), { main: true, icon: 'sliders' })));
      return this.shade;
    }

    fillToc() {
      let group = '';
      const state = this.host.state();
      this.brand.replaceChildren(logo(state.toolbarIcon, 30));
      this.toc.replaceChildren(...pages.flatMap((page, i) => {
        const title = page.group !== group ? h('h3', null, page.group) : null;
        group = page.group;
        const link = h('button', { type: 'button', 'data-page': page.id, onclick: () => this.show(page.id) }, pageCover(page, i), h('span', null, page.title));
        return title ? [title, link] : [link];
      }));
      this.mark();
    }
    mark() {
      this.toc.querySelectorAll('button').forEach((link) => (link.dataset.page === this.at ? link.setAttribute('aria-current', 'page') : link.removeAttribute('aria-current')));
    }

    /** Whoever is on the page finishes before another one comes: a field that was typed in, an editor. */
    left() {
      const active = this.el.getRootNode().activeElement;
      if (active?.matches('input, textarea') && this.page.contains(active)) active.blur();
      const { leaving } = this;
      this.leaving = null;
      leaving?.();
    }

    /** Opens a chapter. */
    show(id, { quiet = false } = {}) {
      this.left();
      const index = Math.max(0, pages.findIndex((page) => page.id === id));
      const page = pages[index];
      this.at = page.id;
      this.followers = [];
      this.again = () => this.show(id, { quiet: true });
      const scroll = quiet ? this.page.scrollTop : 0;
      const state = this.host.state();
      const opener = h('header', { class: 'bms-open' }, pageCover(page, index), h('div', null, h('h2', null, page.title), h('p', null, page.desc)));
      if (quiet) for (const part of [opener.firstChild, opener.lastChild]) part.style.animation = 'none';
      this.page.replaceChildren(h('div', { class: 'bms-sheet' }, opener, this.groups(page, state)));
      this.page.scrollTop = scroll;
      if (!quiet) this.el.dataset.at = 'page';
      this.mark();
      this.sync();
    }
    groups(page, state) {
      return page.groups(state, this).filter(Boolean).map((group) => h('section', { class: 'bms-group' },
        group.title ? h('h3', null, group.title) : null, group.note ? note(group.note) : null,
        group.items ? rows(group.items) : null, group.node ? group.node() : null));
    }
    /** Draws the open chapter again, for changes that alter what is on it. */
    refresh() {
      const root = this.el.getRootNode();
      const held = root.activeElement;
      const nameOf = (el) => el.getAttribute('aria-label') || el.textContent;
      const same = held && this.page.contains(held) ? () => [...this.page.querySelectorAll(held.localName)].filter((el) => nameOf(el) === nameOf(held)) : null;
      const at = same?.().indexOf(held);
      this.fillToc();
      this.again?.();
      // The keyboard goes on from where it was.
      if (same && !this.page.contains(root.activeElement)) (same()[at] || same()[0])?.focus({ preventScroll: true });
    }

    /** A page within a chapter, such as the theme editor, with a way back: to the chapter, or up(). leave() runs when the user goes on from it, wherever to. */
    sub(title, nodes, { back = tr('Vissza'), up, leave } = {}) {
      this.left();
      this.leaving = leave;
      this.followers = [];
      const draw = () => {
        this.page.replaceChildren(h('div', { class: 'bms-sheet' },
          h('button', { type: 'button', class: 'bms-back', onclick: () => { if (up) { up(); return; } this.show(this.at, { quiet: true }); this.page.scrollTop = 0; } }, icon('arrow-left', 17), back),
          h('header', { class: 'bms-open' }, h('div', null, h('h2', null, title))), nodes()));
        this.sync();
      };
      this.again = () => { this.followers = []; draw(); };
      draw();
      this.page.scrollTop = 0;
      this.el.dataset.at = 'page';
    }

    search(query) {
      const plain = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const words = plain(query).split(/\s+/).filter(Boolean);
      if (!words.length) return this.show(this.at || pages[0].id);
      const fits = (...texts) => { const all = plain(texts.join(' ')); return words.every((word) => all.includes(word)); };
      this.left();
      const state = this.host.state();
      this.followers = [];
      this.again = () => this.search(query);
      const found = [];
      for (const page of pages) {
        const items = [];
        const links = [];
        for (const group of page.groups(state, this).filter(Boolean)) {
          for (const item of group.items || []) if (fits(item.title, item.desc, item.words, group.title, (Array.isArray(item.options) ? item.options : []).map(([, label]) => label).join(' '))) items.push({ ...item, when: undefined });
          if (group.node && fits(group.title, group.note, group.words, page.title)) links.push({ title: group.title, desc: page.title, node: () => button(tr('Megnyitás'), () => this.show(page.id), { small: true }) });
        }
        if (items.length || links.length) found.push(h('section', { class: 'bms-group' }, h('h3', null, page.title), rows([...items, ...links])));
      }
      this.page.replaceChildren(h('div', { class: 'bms-sheet' }, h('header', { class: 'bms-open' }, h('div', null, h('h2', null, found.length ? tr('Találatok') : tr('Nincs találat')),
        h('p', null, found.length ? tr('Itt is átállíthatod őket.') : tr('Próbáld egy másik szóval, például: szín, betű, borító.')))), found));
      this.page.scrollTop = 0;
      this.el.dataset.at = 'page';
      this.toc.querySelector('[aria-current]')?.removeAttribute('aria-current');
    }

    /** Shows where a setting is, as with a highlighter. */
    point(title) {
      const name = [...this.page.querySelectorAll('.bms-row-text > b, .bms-group > h3')].find((el) => el.textContent.trim() === title);
      const line = name?.closest('.bms-row') || name;
      if (!line || line.hidden) return;
      line.scrollIntoView({ block: 'center' });
      name.classList.add('is-pointed');
      setTimeout(() => name.classList.remove('is-pointed'), 3500);
    }

    /** Steps aside, so that the page behind can be seen. */
    peek(on) {
      this.shade.classList.toggle('is-peeking', on);
      (on ? this.shade.querySelector('.bms-peek button') : this.el.querySelector('.bms-tool')).focus({ preventScroll: true });
    }

    key(e) {
      e.stopPropagation(); // Moodle's own shortcuts must not hear what is typed here
      const { shortcutsOn, shortcuts } = this.host.state();
      if (!this.host.page && shortcutsOn && shortcuts.settings && BetterMoodleUI.comboOf(e) === shortcuts.settings) {
        e.preventDefault();
        this.close();
        return;
      }
      if (e.key === 'Escape' && !this.host.page && !e.defaultPrevented) {
        e.preventDefault();
        if (this.searchField.value) { this.searchField.value = ''; this.search(''); } else this.close();
      }
      if (e.key !== 'Tab' || this.host.page) return;
      const all = [...this.el.querySelectorAll('button, input, select, textarea, a[href]')].filter((el) => !el.disabled && el.getClientRects().length);
      const active = this.el.getRootNode().activeElement;
      const edge = e.shiftKey ? all[0] : all.at(-1);
      if (active === edge) { e.preventDefault(); (e.shiftKey ? all.at(-1) : all[0]).focus(); }
    }

    close() {
      if (!this.shade || this.closed) return;
      this.left();
      this.closed = true;
      this.flush();
      current = null;
      this.shade.classList.add('is-leaving');
      setTimeout(() => this.shade.remove(), this.shade.classList.contains('is-still') ? 0 : 180);
      this.host.onClose?.();
    }
  }

  /** Opens the window in a root that already has the colours of the theme on it. */
  function open(host, root, section) {
    if (current && !current.closed) {
      if (section) current.show(section);
      return current;
    }
    if (!root.querySelector('style[data-bms]')) root.append(h('style', { 'data-bms': '' }, BetterMoodleSettingsCss, BetterMoodleLoader.CSS));
    current = new Window(host);
    root.append(current.build());
    current.show(section || pages[0].id);
    if (!section) current.el.dataset.at = 'toc';
    if (!host.page) current.toc.querySelector('[aria-current]')?.focus({ preventScroll: true });
    return current;
  }

  /** Every single setting, for a search outside the window: { page, title, words }. The plugins have a list of their own. */
  const lines = (state) => pages.filter((page) => page.id !== 'kiegeszitok').flatMap((page) => page.groups(state).filter(Boolean).flatMap((group) => [
    ...(group.node && group.title ? [{ page, title: group.title, words: `${group.words || ''} ${group.note || ''}` }] : []),
    ...(group.items || []).filter((item) => !item.when || item.when(state)).map((item) => ({ page, title: item.title, words: `${item.words || ''} ${item.desc || ''} ${group.title || ''}` }))
  ]));

  return { open, lines, get window() { return current; }, pages, parts: { button, iconButton, note, cover, row, rows, gallery, CONTROLS } };
})();

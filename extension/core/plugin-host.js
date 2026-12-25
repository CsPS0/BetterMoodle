// ==========================================================================
// BetterMoodle - Running the plugins on a Moodle page
// Starts what is switched on, shows it in its places and answers what it asks for. The official
// plugins run here; everyone else's in plugins/sandbox.html, and nothing they send is trusted.
// content.js loads this only when a plugin is on, and gives it the page as start(page).
// ==========================================================================
'use strict';

globalThis.BetterMoodlePluginHost = (() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon } = BetterMoodleUI;
  const { View, CSS, coverOf } = BetterMoodlePluginView;
  const Plugins = BetterMoodlePlugins;
  const running = new Map(); // id -> Running
  const logs = new Map(); // id -> the last lines a plugin wrote, for the one who is making it
  let page;

  const plain = (value, max) => String(value ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max);
  /** An address inside this Moodle, or ''. A plugin cannot send anyone anywhere else. */
  function address(url) {
    try {
      const root = page.root();
      const full = new URL(url, `${root}/`).href;
      return full === root || full.startsWith(`${root}/`) ? full : '';
    } catch {
      return '';
    }
  }

  // ---- The sandbox ---------------------------------------------------------------------------------
  /**
   * The frame has no fixed origin to address a message to, so whoever gets hold of its window could put a page of
   * their own in it and be sent the plugins, with all that the user keeps in them. So the page must never get it:
   * it stands in a closed shadow root, where window.frames does not show it either, and it never writes to the page,
   * only to the ports it is given.
   */
  let sandboxWindow = null;
  function sandbox() {
    sandboxWindow ??= new Promise((resolve, reject) => {
      const holder = h('div', { id: 'mp-sandbox', hidden: true });
      const frame = h('iframe', { src: chrome.runtime.getURL('plugins/sandbox.html'), 'aria-hidden': 'true', tabindex: '-1' });
      const giveUp = setTimeout(() => reject(new Error(tr('A kiegészítők elzárt része nem töltött be.'))), 8000);
      frame.addEventListener('load', () => {
        const { port1, port2 } = new MessageChannel();
        port1.onmessage = () => {
          port1.close();
          clearTimeout(giveUp);
          resolve(frame.contentWindow);
        };
        frame.contentWindow.postMessage('ready?', '*', [port2]);
      }, { once: true });
      holder.attachShadow({ mode: 'closed' }).append(frame);
      document.documentElement.append(holder);
    });
    return sandboxWindow;
  }

  // ---- Places ----------------------------------------------------------------------------------------
  const roots = new Map(); // place -> the element inside the shadow root
  function placeOf(name) {
    const spot = page.spot(name);
    if (!spot) return null;
    if (roots.get(name)?.getRootNode().host !== spot) {
      const inner = h('div', { class: 'bp bpc-spot', 'data-place': name });
      // Closed: what the user writes in a plugin is nobody else's business, not even the page's.
      spot.attachShadow({ mode: 'closed' }).append(h('style', null, CSS, CARDS), inner);
      roots.set(name, inner);
      if (name === 'dashboard' || name === 'course') rows.observe(inner);
    }
    BetterMoodleNames.watch(roots.get(name));
    return roots.get(name);
  }

  /** Cards that fit beside each other are equally high; only when there are more do they close up under each other. */
  const rows = new ResizeObserver((all) => {
    for (const { target } of all) {
      const columns = getComputedStyle(target).gridTemplateColumns.split(' ').length;
      target.toggleAttribute('data-row', target.children.length <= columns && !target.querySelector(':scope > [data-wide]'));
    }
  });

  /**
   * The index tabs at the edge of the page and the panel they belong to. On a phone the tabs would lie on the text,
   * so there the menu of the page lists the plugins.
   */
  const panel = {
    el: null, tabs: null, at: '',
    build() {
      if (this.el) return;
      this.tabs = h('div', { class: 'bpm-tabs', role: 'tablist', 'aria-label': tr('Kiegészítők'), 'aria-orientation': 'vertical' });
      this.body = h('div', { class: 'bpm-body' });
      this.el = h('div', { class: 'bp bpm' }, this.tabs, h('section', { class: 'bpm-panel', role: 'tabpanel', tabindex: '-1', inert: true }, this.body));
      this.el.addEventListener('keydown', (e) => {
        e.stopPropagation(); // Moodle's own shortcuts must not hear what is typed here
        if (e.key === 'Escape') this.open('');
      });
      const host = h('div', { id: 'mp-bookmarks' });
      host.attachShadow({ mode: 'closed' }).append(h('style', null, CSS, CARDS), this.el);
      document.body.append(host);
      BetterMoodleNames.watch(this.el);
      this.host = host;
    },
    /** One tab for every plugin with a panel, in the order of the user. */
    sync() {
      const withPanel = sorted().filter((r) => r.panes.has('panel') && Plugins.isShown(page.state(), r.plugin, 'panel'));
      const menu = withPanel.length || roots.has('menu') ? placeOf('menu') : null;
      if (menu) {
        menu.getRootNode().host.hidden = !withPanel.length;
        menu.replaceChildren(h('p', { class: 'bpm-list-title' }, tr('Kiegészítők')), ...withPanel.map((r) => h('button', {
          type: 'button', class: 'bpm-line', onclick: () => { page.closeMenu(); this.open(r.plugin.id); }
        }, coverOf(r.plugin.art, r.colour), h('span', null, r.plugin.name))));
        look(menu);
      }
      if (!withPanel.length) {
        this.host?.remove();
        this.el = this.host = null;
        this.at = '';
        return;
      }
      this.build();
      this.el.toggleAttribute('data-in-menu', Boolean(menu));
      this.tabs.replaceChildren(...withPanel.map((r) => h('button', {
        type: 'button', class: 'bpm-tab', role: 'tab', 'aria-selected': String(r.plugin.id === this.at), 'aria-label': r.plugin.name, 'data-id': r.plugin.id, onclick: () => this.open(this.at === r.plugin.id ? '' : r.plugin.id)
      }, coverOf(r.plugin.art, r.colour), h('span', { class: 'bpm-name' }, r.plugin.name))));
      const open = withPanel.find((r) => r.plugin.id === this.at);
      if (this.at && !open) this.open('');
      look(this.el);
    },
    open(id) {
      const before = this.at;
      if (id === before || !this.el) return;
      this.at = id;
      const now = running.get(id);
      if (now) this.body.replaceChildren(now.panes.get('panel').card);
      this.el.toggleAttribute('data-open', Boolean(id));
      const section = this.body.parentNode;
      section.inert = !id;
      section.setAttribute('aria-label', now?.plugin.name || '');
      for (const tab of this.tabs.children) tab.setAttribute('aria-selected', String(tab.dataset.id === id));
      if (id) section.focus({ preventScroll: true });
      else if (this.tabs.offsetParent || this.tabs.getClientRects().length) this.tabs.querySelector(`[data-id="${CSS_ID(before)}"]`)?.focus({ preventScroll: true });
      else page.focusMenu();
      running.get(before)?.tell(['event', 'panel', false]);
      now?.tell(['event', 'panel', true]);
    }
  };
  const CSS_ID = (id) => String(id).replace(/[^a-z0-9-]/g, '');

  /** Both looks, light and dark, and how much may move. */
  function look(root) {
    const state = page.state();
    root.toggleAttribute('data-original', state.look === 'eredeti');
    root.classList.toggle('is-still', BetterMoodleState.motionOf(state) === 'nincs');
    root.style.setProperty('--bp-scheme', page.isLight() ? 'light' : 'dark');
  }

  const sorted = () => Plugins.inOrder(page.state(), [...running.values()].map((r) => ({ id: r.plugin.id, r }))).map(({ r }) => r);

  // ---- One plugin that is running ----------------------------------------------------------------------
  class Running {
    constructor(plugin, code, colour) {
      this.plugin = plugin;
      this.code = code;
      this.colour = colour;
      this.panes = new Map(); // place -> { card, view }
      this.commands = new Map();
      this.coming = new Map(); // place -> what to draw in the next frame
      this.queue = [];
      this.tell = (message) => this.queue.push(message);
      this.acted = 0;
      this.kept = '';
      this.ready = this.start();
    }

    async start() {
      const { id } = this.plugin;
      const key = Plugins.dataKey(id);
      try {
        const data = (await chrome.storage.local.get(key))[key];
        this.kept = JSON.stringify(data ?? {});
        if (this.plugin.official) await this.connectHere();
        else await this.connectSandbox();
        if (this.ended) return;
        const early = this.queue;
        this.send(['start', { id, language: BetterMoodleI18n.language, version: this.plugin.version, settings: Plugins.settingsOf(page.state(), this.plugin), data: JSON.parse(this.kept) }]);
        this.tell = this.send;
        early.forEach(this.send);
      } catch (err) {
        this.problem(err.message);
      }
    }
    async connectHere() {
      const { id } = this.plugin;
      if (!Plugins.code[id] && !(await page.load(`plugin:${id}`))) throw new Error(tr('A kiegészítő kódja nem töltődött be.'));
      const api = BetterMoodleApi((message) => queueMicrotask(() => this.hear(message)), page);
      api.plugin(Plugins.code[id]);
      this.send = (message) => api.receive(message);
    }
    async connectSandbox() {
      const frame = await sandbox();
      if (this.ended) return;
      const { port1, port2 } = new MessageChannel();
      port1.onmessage = (e) => this.hear(e.data);
      frame.postMessage({ code: this.code }, '*', [port2]);
      this.send = (message) => port1.postMessage(message);
      this.end = () => { port1.postMessage(['end']); };
      // A plugin that got stuck in a loop would keep a processor core busy until the page is closed.
      // Questions without an answer count, not the time: a computer that slept, or a tab that waited, is no fault of its own.
      this.unanswered = 0;
      this.watch = setInterval(() => {
        if (document.hidden) { this.unanswered = 0; return; }
        if (this.unanswered >= 3) this.expel(tr('nem válaszolt, ezért leállítottuk.'));
        else { this.unanswered++; this.send(['ping']); }
      }, 3000);
    }
    expel(why) {
      this.stop();
      this.problem(`${why[0].toUpperCase()}${why.slice(1)}`);
      page.toast(`${this.plugin.name}: ${why}`, 'alert-circle');
      panel.sync();
    }
    /** Nobody can look at more than this in a second, but it would keep the page busy. */
    tooMuch() {
      if (this.plugin.official || this.ended) return false;
      const second = Math.floor(Date.now() / 1000);
      if (second !== this.second) Object.assign(this, { second, messages: 0 });
      return ++this.messages > 400;
    }

    stop() {
      this.ended = true;
      clearInterval(this.watch);
      this.coming.clear();
      this.flush();
      this.tell(['stop']);
      this.end?.();
      this.tell = () => {};
      for (const { card } of this.panes.values()) card.remove();
      this.panes.clear();
    }

    // ---- What a plugin says ----
    hear(message) {
      if (!Array.isArray(message)) return;
      this.unanswered = 0;
      if (this.tooMuch()) { this.expel(tr('túl sok mindent küldött egyszerre, ezért leállítottuk.')); return; }
      const [kind, ...rest] = message;
      if (this.ended && kind !== 'save' && kind !== 'error') return;
      const run = {
        show: ([place, n, tree, options]) => (this.plugin.official ? this.show(place, n, tree, options) : this.showSoon(place, n, tree, options)),
        hide: ([place]) => { this.coming.delete(place); this.panes.get(place)?.card.remove(); this.panes.delete(place); if (place === 'panel') panel.sync(); },
        save: ([data]) => this.save(data),
        command: ([id, title, words]) => { if (this.commands.size < 100 && title) this.commands.set(plain(id, 80), { title: plain(title, 100), words: plain(words, 200) }); },
        toast: ([text]) => { if (Date.now() - (this.toasted || 0) > 400) { this.toasted = Date.now(); page.toast(plain(text, 200), 'bolt'); } },
        open: ([url]) => { const to = address(url); if (to && this.mayAct()) location.assign(to); },
        panel: ([on]) => { if (this.panes.has('panel') && (on ? this.mayAct() : panel.at === this.plugin.id)) panel.open(on ? this.plugin.id : ''); },
        call: ([n, name, args]) => this.answer(n, name, args),
        log: ([text]) => this.log(plain(text, 2000)),
        error: ([text, line]) => { const what = tr(plain(text, 2000)); this.problem(Number(line) > 0 ? tr('{1} ({2}. sor)', what, Math.round(Number(line))) : what); },
      }[kind];
      try { run?.(rest); } catch (err) { this.problem(err.message); }
    }

    /** Some things may only follow something the user did in the plugin just now. */
    mayAct() { return this.plugin.official || Date.now() - this.acted < 5000; }

    async answer(n, name, args) {
      const needs = { courses: 'courses', tasks: 'tasks', calendar: 'calendar', page: 'page', remind: 'notifications' };
      const [first, second] = Array.isArray(args) ? args : [];
      try {
        if (Object.hasOwn(needs, name) && !this.plugin.official && !this.plugin.needs.includes(needs[name])) throw new Error(tr('Ehhez a leírásban szerepelnie kell: "needs": ["{1}"]', needs[name]));
        const can = {
          courses: () => page.courses(),
          tasks: () => page.tasks(),
          calendar: () => page.calendar(Math.max(first, Date.now() - 400 * 86400000), Math.min(second, first + 200 * 86400000)),
          page: () => page.about(),
          copy: () => { if (!this.mayAct()) throw new Error(tr('Másolni csak kattintás után lehet.')); return page.copy(plain(first, 200000)); },
          download: () => { if (!this.mayAct()) throw new Error(tr('Menteni csak kattintás után lehet.')); return page.saveText(fileName(first), String(second).slice(0, 5_000_000)); },
          remind: () => page.remind(this.plugin.id, cleanReminders(first, this.plugin))
        };
        const work = Object.hasOwn(can, name) && can[name];
        if (!work) throw new Error(tr('Nincs ilyen: {1}', plain(name, 40)));
        this.tell(['answer', n, true, await work()]);
      } catch (err) {
        this.tell(['answer', n, false, String(err.message || err)]);
      }
    }

    save(data) {
      const json = JSON.stringify(data ?? {});
      if (json.length > (this.plugin.official ? 8_000_000 : 1_000_000)) { this.problem(tr('Túl sok adatot tárolna, ezért nem mentettük el.')); return; }
      if (json === this.kept) return;
      this.kept = json;
      clearTimeout(this.saving);
      this.unsaved = true;
      this.saving = setTimeout(() => this.flush(), 250);
    }
    flush() {
      clearTimeout(this.saving);
      if (!this.unsaved) return;
      this.unsaved = false;
      const failed = (why) => {
        this.unsaved = true; // the next change tries again
        this.kept = '';
        if (!this.unsaveable) page.toast(`${this.plugin.name}: ${why}`, 'alert-circle');
        this.unsaveable = why;
        this.complain();
      };
      try {
        chrome.storage.local.set({ [Plugins.dataKey(this.plugin.id)]: JSON.parse(this.kept) }).then(() => { this.unsaveable = ''; }, () => failed(tr('Nem sikerült elmenteni. Lehet, hogy megtelt a böngésző tárhelye.')));
      } catch {
        failed(tr('A BetterMoodle frissült, ezért ez az oldal már nem ment. Másold ki, amit írtál, és töltsd újra az oldalt.'));
      }
    }
    /** Stays on the cards for as long as nothing can be saved. */
    complain() {
      for (const { card } of this.panes.values()) if (!card.querySelector('.bpc-problem')) card.append(h('p', { class: 'bpc-problem' }, icon('alert-circle', 15), this.unsaveable));
    }
    /** Its data changed in another tab. */
    changed(value) {
      const json = JSON.stringify(value ?? {});
      if (json === this.kept || this.unsaved) return;
      this.kept = json;
      this.tell(['event', 'data', JSON.parse(json)]);
    }

    log(text) {
      if (!logs.has(this.plugin.id)) logs.set(this.plugin.id, []);
      const lines = logs.get(this.plugin.id);
      if (lines.at(-1) !== text) lines.push(text);
      lines.splice(0, lines.length - 60);
      page.logged?.(this.plugin.id);
    }
    problem(text) {
      this.log(tr('Hiba: {1}', text));
      if (this.plugin.official) console.error(`BetterMoodle, ${this.plugin.id}: ${text}`);
      for (const { card } of this.panes.values()) {
        card.querySelector('.bpc-problem')?.remove();
        card.append(h('p', { class: 'bpc-problem', title: text }, icon('alert-circle', 15), tr('Hiba történt ebben a kiegészítőben.')));
      }
    }

    // ---- What a plugin shows ----
    /** The last one before a frame is the one that counts. */
    showSoon(place, ...what) {
      if (!this.coming.size) requestAnimationFrame(() => {
        const all = [...this.coming];
        this.coming.clear();
        for (const [name, args] of all) try { this.show(name, ...args); } catch (err) { this.problem(err.message); }
      });
      this.coming.set(place, what);
    }
    show(place, n, tree, options) {
      if (!this.plugin.places.includes(place) || !Number.isInteger(n)) return;
      let pane = this.panes.get(place);
      if (!pane) {
        const { plugin } = this;
        const body = h('div', { class: 'bp-stack' });
        const title = h('h3', null, plugin.name);
        const tools = h('span', { class: 'bpc-tools' }, h('button', { type: 'button', class: 'bpc-tool', 'aria-label': tr('{1} beállításai', plugin.name), title: tr('Beállítások'), onclick: () => page.openPlugin(plugin.id) }, icon('sliders', 16)),
          place === 'panel' ? h('button', { type: 'button', class: 'bpc-tool', 'aria-label': tr('Bezárás'), title: tr('Bezárás (Esc)'), onclick: () => panel.open('') }, icon('x', 17)) : null);
        const card = h('section', { class: 'bpc', 'data-plugin': plugin.id, 'aria-label': plugin.name }, h('header', { class: 'bpc-head' }, coverOf(plugin.art, this.colour), title, tools), body);
        // Typing here must not start Moodle's or our own single-key shortcuts, but Ctrl and Alt combinations go through.
        card.addEventListener('keydown', (e) => { if (!e.ctrlKey && !e.altKey && !e.metaKey && e.key !== 'Escape') e.stopPropagation(); });
        pane = { card, title, view: new View(body, { address, courseCover: page.courseCover, run: (at, index, value) => { this.acted = Date.now(); this.tell(['run', place, at, index, value]); } }) };
        this.panes.set(place, pane);
        arrange();
      }
      pane.title.textContent = plain(options?.title, 60) || this.plugin.name;
      pane.card.toggleAttribute('data-wide', Boolean(options?.wide));
      pane.card.querySelector('.bpc-problem')?.remove();
      pane.view.draw(n, tree);
      if (this.unsaveable) this.complain();
    }
  }

  const fileName = (name) => {
    const clean = plain(name, 100).replace(/[\\/:*?"<>|]+/g, '-').replace(/^\.+/, '').trim();
    return /\.(txt|md|csv|ics|json)$/i.test(clean) ? clean : `${clean || 'bettermoodle'}.txt`;
  };
  const cleanReminders = (list, plugin) => (Array.isArray(list) ? list : []).slice(0, 200).filter((r) => r && Number.isFinite(r.at)).map((r) => ({
    id: plain(r.id, 80), at: r.at, until: Number.isFinite(r.until) ? r.until : 0, title: plain(r.title, 100) || plugin.name, text: plain(r.text, 300), url: r.url ? address(r.url) : '', from: plugin.official ? '' : plugin.name
  }));

  /** On the dashboard and in a course the cards close up under each other, like bricks: each takes as many thin rows as it is high. */
  const bricks = new ResizeObserver((all) => { for (const { target } of all) if (target.offsetHeight) target.style.gridRowEnd = `span ${Math.ceil((target.offsetHeight + 16) / 4)}`; });

  /** Puts every card where it belongs, in the order of the user. */
  function arrange() {
    const state = page.state();
    for (const name of ['dashboard', 'course', 'activity', 'sidebar']) {
      const cards = sorted().filter((r) => r.panes.has(name) && Plugins.isShown(state, r.plugin, name)).map((r) => r.panes.get(name).card);
      const place = cards.length || roots.has(name) ? placeOf(name) : null;
      if (!place) continue;
      if (cards.length !== place.children.length || cards.some((card, i) => place.children[i] !== card)) {
        place.replaceChildren(...cards);
        if (name === 'dashboard' || name === 'course') { bricks.disconnect(); cards.forEach((card) => bricks.observe(card)); }
      }
      place.getRootNode().host.hidden = !cards.length;
      look(place);
    }
    panel.sync();
  }

  /** Starts and stops what the settings say. Called again after every change of them. */
  function sync() {
    const state = page.state();
    const wanted = state.overhaulMode ? Plugins.all(state).filter((plugin) => Plugins.isOn(state, plugin) && (plugin.id === 'kereso' || page.isKnown())) : [];
    const codeOf = (plugin) => (plugin.official ? '' : state.userPlugins.find((p) => p.id === plugin.id)?.code || '');
    for (const [id, r] of running) {
      const plugin = wanted.find((p) => p.id === id);
      if (plugin && codeOf(plugin) === r.code) continue;
      if (panel.at === id) panel.open('');
      r.stop();
      running.delete(id);
    }
    wanted.forEach((plugin) => {
      const now = running.get(plugin.id);
      if (!now) { running.set(plugin.id, new Running(plugin, codeOf(plugin), Plugins.colourOf(plugin))); return; }
      const settings = JSON.stringify(Plugins.settingsOf(state, plugin));
      if (now.settings !== undefined && now.settings !== settings) now.tell(['event', 'settings', JSON.parse(settings)]);
      now.settings = settings;
    });
    for (const [id, r] of running) r.settings ??= JSON.stringify(Plugins.settingsOf(state, wanted.find((p) => p.id === id)));
    arrange();
  }

  function start(thePage) {
    page = thePage;
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      for (const [id, r] of running) if (changes[Plugins.dataKey(id)]) r.changed(changes[Plugins.dataKey(id)].newValue);
    });
    addEventListener('pagehide', () => { for (const r of running.values()) r.flush(); });
    sync();
  }

  /** Something happened that plugins may want to know: 'courses', 'tasks'. */
  const event = (name, value) => { for (const r of running.values()) r.tell(['event', name, value]); };
  /** Every line the plugins added to the quick search: [{ plugin, title, words, run() }] */
  const commands = () => sorted().flatMap((r) => [...r.commands].map(([id, c]) => ({ ...c, plugin: r.plugin, colour: r.colour, run: () => { r.acted = Date.now(); r.tell(['command', id]); } })));

  // ---- Styling ----------------------------------------------------------------------------------------
  const CARDS = `
:host { display: block; } :host([hidden]) { display: none; }
.bpc-spot:is([data-place="dashboard"], [data-place="course"]) { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 316px), 1fr)); grid-auto-flow: dense; grid-auto-rows: 4px; gap: 0 16px; align-items: start; margin-bottom: -16px; }
.bpc-spot[data-row] { grid-auto-rows: auto; align-items: stretch; margin-bottom: 0; } .bpc-spot[data-row] > .bpc { grid-row-end: auto !important; align-content: start; }
.bpc-spot[data-place="course"] { grid-template-columns: repeat(auto-fit, minmax(min(100%, 380px), 1fr)); }
.bpc-spot:is([data-place="activity"], [data-place="sidebar"]) { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; }
.bpc { position: relative; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px 18px 18px; border-radius: var(--r); background: var(--bg-surface); }
.bpc-spot[data-place="dashboard"] > .bpc[data-wide] { grid-column: 1 / -1; }
.bpc-head { display: flex; align-items: center; gap: 12px; min-height: 34px; } .bpc-head > .bp-book { width: 30px; flex: none; transform-origin: 0 100%; transition: transform 200ms cubic-bezier(0.3, 1, 0.5, 1); }
.bpc:hover .bpc-head > .bp-book { transform: rotate(-6deg); }
.bpc-head h3 { flex: 1; min-width: 0; font-size: 18px; font-weight: 700; letter-spacing: -0.01em; line-height: 1.2; overflow-wrap: anywhere; }
.bpc-tools { display: flex; gap: 2px; margin-right: -8px; } .bpc-tool { display: grid; place-items: center; width: 32px; height: 32px; padding: 0; border: 0; border-radius: var(--ri); background: none; color: var(--text-muted); } .bpc-tool:hover { background: var(--bg-hover); color: var(--text-primary); }
@media (max-width: 700px), (pointer: coarse) { .bpc-tools { gap: 12px; } .bpc-tool { position: relative; } .bpc-tool::after { content: ""; position: absolute; inset: -6px; } }
.bpc-problem { display: flex; align-items: center; gap: 7px; color: var(--danger); font-size: 14px; font-weight: 600; }
.bpc-spot[data-place="sidebar"] .bpc { padding: 12px 14px; background: var(--bg-elevated); } .bpc-spot[data-place="sidebar"] .bpc-head h3 { font-size: 15.5px; }

.bpm { --wide: min(392px, calc(100vw - 38px)); position: fixed; top: 0; right: 0; bottom: 0; z-index: 10002; display: flex; align-items: stretch; transform: translateX(var(--wide)); transition: transform 300ms cubic-bezier(0.2, 0.9, 0.3, 1); pointer-events: none; }
.bpm[data-open] { transform: none; }
.bpm-tabs { display: flex; flex-direction: column; justify-content: center; align-items: flex-end; gap: 7px; }
.bpm-tab { position: relative; display: block; width: 27px; height: 52px; padding: 0; border: 0; background: none; pointer-events: auto; transition: width 180ms cubic-bezier(0.2, 0.9, 0.3, 1); }
.bpm-tab > .bp-book { width: 41px; border-radius: 5px 0 0 5px; } .bpm-tab > .bp-book::after { width: 3px; }
.bpm-tab:is(:hover, :focus-visible, [aria-selected="true"]) { width: 40px; }
.bpm-tab:focus-visible { outline-offset: -2px; }
.bpm-name { position: absolute; right: calc(100% + 9px); top: 50%; padding: 5px 11px; border-radius: var(--ri); background: var(--text-primary); color: var(--bg-canvas); font-size: 14px; font-weight: 600; white-space: nowrap; opacity: 0; transform: translate(6px, -50%); transition: opacity 120ms ease-out, transform 160ms ease-out; pointer-events: none; }
.bpm-tab:is(:hover, :focus-visible) .bpm-name { opacity: 1; transform: translate(0, -50%); }
.bpm-panel { width: var(--wide); overflow-y: auto; overscroll-behavior: contain; border-left: 1px solid var(--border-strong); background: var(--bg-surface); pointer-events: auto; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; } .bpm-panel:focus { outline: none; }
.bpm[data-open] .bpm-panel { box-shadow: -18px 0 60px rgba(0, 0, 0, 0.35); }
.bpm-panel .bpc { min-height: 100%; align-content: start; gap: 18px; padding: 22px 22px 28px; border-radius: 0; } .bpm-panel .bpc-head > .bp-book { width: 44px; border-radius: 2px 5px 5px 2px; } .bpm-panel .bpc-head h3 { font-size: 23px; font-weight: 800; }
@media (max-width: 700px) { .bpm:not([data-original]) > .bpm-tabs { justify-content: flex-end; padding-bottom: 28px; } .bpm-tab { width: 17px; height: 44px; } .bpm-tab > .bp-book { width: 35px; } .bpm-tab:is(:hover, :focus-visible) { width: 22px; } .bpm[data-open] .bpm-tab { width: 34px; } .bpm-name { display: none; } }
.bpc-spot[data-place="menu"] { display: none; }
@media (max-width: 700px) {
  .bpm[data-in-menu] { --wide: 100vw; } .bpm[data-in-menu] > .bpm-tabs { display: none; } .bpm[data-in-menu] .bpm-panel { border-left: 0; }
  .bpc-spot[data-place="menu"] { display: grid; gap: 2px; padding: 0 16px 8px; }
}
.bpc-spot .bpm-list-title { padding: 10px 8px 6px; color: var(--text-muted); font-size: 14px; font-weight: 500; }
.bpm-line { display: flex; align-items: center; gap: 12px; min-height: 46px; padding: 3px 8px; border: 0; border-radius: var(--ri); background: none; color: var(--text-primary); font-size: 15.5px; line-height: 1.15; text-align: left; transition: background-color 120ms ease-out; } .bpm-line:hover { background: var(--bg-hover); }
.bpm-line > .bp-book { width: 36px; flex: none; } [data-original] .bpm-line > .bp-book { width: 30px; }
@media print { .bpm { display: none; } }

[data-original] .bpc { gap: 12px; padding: 14px 16px 16px; border: 1px solid var(--border-subtle); } [data-original].bpm .bpc { border: 0; }
[data-original] .bpc-head h3 { font-size: 14px; font-weight: 600; letter-spacing: 0; } .bpc-spot[data-original] .bpc-head > .bp-book { width: 21px; } [data-original].bpm .bpc-head h3 { font-size: 17px; }
.bp[data-original] { font-size: 13.5px; } .bp[data-original] .bp-title { font-size: 14px; font-weight: 600; } .bp[data-original] .bp-number { font-weight: 700; }
`;

  /** What has the keyboard in one of the places. */
  const typingIn = (name) => roots.get(name)?.getRootNode().activeElement;

  return { start, sync, typingIn, arrange, event, commands, address, panel, logs, ready: (id) => running.get(id)?.ready };
})();

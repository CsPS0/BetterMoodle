// BetterMoodle, official plugin: the quick search. content.js opens it with the shortcut from the settings.
'use strict';

BetterMoodlePlugins.define('kereso', (bm) => {
  const { tr } = BetterMoodleI18n;
  const { h, icon } = BetterMoodleUI;
  const plain = (text) => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let layer = null;
  let before = null;

  /** Everything there is to find: { title, note, words, group, lead(), run() | url } */
  async function everything() {
    const page = bm.host;
    const state = page.state();
    const list = [];
    const add = (group, title, more) => list.push({ group, title, ...more });
    const line = (name) => () => icon(name, 18);

    for (const act of document.querySelectorAll('#region-main li.activity')) {
      const link = act.querySelector('a[href*="/mod/"]');
      const name = act.querySelector('[data-activityname]')?.dataset.activityname || link?.textContent.trim();
      if (link && name) add('Ezen az oldalon', name, { url: link.href, lead: line(page.icon(/modtype_([a-z]+)/.exec(act.className)?.[1])), note: act.closest('li.section')?.querySelector('.sectionname, h3')?.textContent.replace(/\s+/g, ' ').trim() });
    }
    for (const c of await page.courses()) add('Kurzusok', c.name, { url: c.url, words: c.title, lead: () => page.courseCover(c.id) });
    for (const t of page.openTasks()) {
      const done = t.state === 'submitted' || t.state === 'graded';
      add('Feladatok', t.name, { url: t.url, note: [t.courseName, t.grading?.waiting ? BetterMoodleTasks.toGrade(t.grading) : t.due && !done ? BetterMoodleTasks.dayOf(t.due, Date.now() / 1000) : done ? tr('leadva') : ''].filter(Boolean).join(', '), lead: () => page.courseCover(t.courseId), low: done });
    }
    for (const c of page.host().commands()) add('Kiegészítők', c.title, { run: c.run, words: `${c.words} ${c.plugin.name}`, note: c.plugin.name, lead: () => BetterMoodlePluginView.coverOf(c.plugin.art, c.colour) });
    add('Ugrás', tr('Irányítópult'), { run: () => page.goTo('/my/'), lead: line('home'), words: tr('kezdőlap főoldal') });
    add('Ugrás', tr('Feladatok'), { run: () => page.goTo('/my/#bm-feladatok'), lead: line('tasks'), words: tr('határidők beadandók') });
    add('Ugrás', tr('Naptár'), { run: () => page.goTo('/calendar/view.php?view=month'), lead: line('calendar') });
    add('Ugrás', tr('Pontok és jegyek'), { run: () => page.goTo('/grade/report/overview/index.php'), lead: line('grades'), words: tr('osztályzat értékelés') });
    if (page.openNotices()) add('Ugrás', tr('Értesítések'), { run: page.openNotices(), lead: line('bell'), words: tr('csengő harang') });
    add('Ugrás', tr('Üzenetek'), { run: () => page.goTo('/message/index.php'), lead: line('message') });
    add('Ugrás', tr('Saját fájlok'), { run: () => page.goTo('/user/files.php'), lead: line('folder') });
    if (BetterMoodleAdmin.siteLink()) {
      add('Ugrás', tr('Webhely kezelése'), { url: BetterMoodleAdmin.siteLink(), lead: line('settings'), words: tr('webhely adminisztráció rendszergazda') });
      add('Ugrás', tr('Minden kurzus'), { run: () => page.goTo('/course/index.php'), lead: line('archive') });
    }
    add('Beállítások', tr('Beállítások'), { run: () => page.openSettings(), lead: line('sliders'), words: tr('testreszabás') });
    for (const chapter of globalThis.BetterMoodleSettings?.pages || []) add('Beállítások', chapter.title, { run: () => page.openSettings(chapter.id), words: tr('beállítások {1}', chapter.desc), lead: () => BetterMoodlePluginView.coverOf(chapter.art, 3) });
    // A mistake in the settings may not take the courses and the tasks out of the search.
    let lines = [];
    try { lines = globalThis.BetterMoodleSettings?.lines(state) || []; } catch (error) { console.warn('BetterMoodle:', error); }
    for (const { page: chapter, title, words } of lines) {
      add('Beállítások', title, { note: chapter.title, words, lead: () => BetterMoodlePluginView.coverOf(chapter.art, 3), run: async () => (await page.openSettings(chapter.id))?.point(title) });
    }
    for (const plugin of BetterMoodlePlugins.OFFICIAL) add('Kiegészítők', plugin.name, { note: BetterMoodlePlugins.isOn(state, plugin) ? tr('bekapcsolva') : tr('kikapcsolva'), words: tr('kiegészítő {1}', plugin.description), low: true, lead: () => BetterMoodlePluginView.coverOf(plugin.art, 3), run: () => page.openPlugin(plugin.id) });
    for (const theme of [...BetterMoodleThemes.THEMES, ...state.customThemes]) {
      add('Témák', BetterMoodleThemes.nameOf(theme), { words: tr('téma szín kinézet'), note: theme.id === state.theme ? tr('most ez van') : '', lead: () => h('span', { class: 'swatch', style: { background: `linear-gradient(135deg, ${theme.bg} 50%, ${theme.fill || theme.accent} 50%)` } }), run: () => { const patch = { theme: theme.id, themeAuto: false, customAccent: '', customBg: '' }; page.settingsHost.apply(patch)(); page.save(patch); bm.toast(tr('Téma: {1}', theme.name)); } });
    }
    return list;
  }

  /** How well a line fits: a word that begins the title first, then any word of it, then what is written beside it. */
  function score(item, words) {
    const title = plain(item.title);
    const rest = plain(`${item.words || ''} ${item.note || ''}`);
    let sum = item.low ? -2 : 0;
    for (const word of words) {
      if (title.startsWith(word)) sum += 12;
      else if (title.split(/[^a-z0-9]+/).some((w) => w.startsWith(word))) sum += 9;
      else if (title.includes(word)) sum += 5;
      else if (rest.split(/[^a-z0-9]+/).some((w) => w.startsWith(word))) sum += 3;
      else return -Infinity;
    }
    return sum;
  }

  function close() {
    layer?.remove();
    layer = null;
    before?.focus?.({ preventScroll: true });
  }

  async function open() {
    if (layer) { close(); return; }
    before = document.activeElement;
    let all = [];
    let shown = [];
    let at = 0;
    const input = h('input', { type: 'text', placeholder: tr('Hova menjünk?'), 'aria-label': tr('Gyorskereső'), role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'found', spellcheck: 'false', autocomplete: 'off', oninput: () => { at = 0; draw(); } });
    const found = h('div', { id: 'found', role: 'listbox', 'aria-label': tr('Találatok') });
    const go = (item) => {
      if (!item) return;
      close();
      if (item.run) item.run();
      else location.assign(item.url);
    };
    const mark = () => {
      const rows = [...found.querySelectorAll('[role="option"]')];
      rows.forEach((row, i) => row.setAttribute('aria-selected', String(i === at)));
      rows[at]?.scrollIntoView({ block: 'nearest' });
      input.setAttribute('aria-activedescendant', rows[at]?.id || '');
    };
    const draw = () => {
      const words = plain(input.value).split(/\s+/).filter(Boolean);
      const PLACES = { 'Ezen az oldalon': 0, Kurzusok: 1, Feladatok: 2, 'Kiegészítők': 3, 'Ugrás': 4, 'Beállítások': 5, 'Témák': 6 };
      if (words.length) shown = all.map((item) => [score(item, words), item]).filter(([s]) => s > -Infinity).sort((a, b) => b[0] - a[0] || PLACES[a[1].group] - PLACES[b[1].group]).slice(0, 14).map(([, item]) => item);
      else shown = [...all.filter((i) => i.group === 'Kurzusok').slice(0, 6), ...all.filter((i) => i.group === 'Feladatok' && !i.low).slice(0, 3), ...all.filter((i) => i.group === 'Kiegészítők' && !i.low).slice(0, 4), ...all.filter((i) => i.group === 'Ugrás')];
      // Without a question the lines stand in groups; an answer goes by how well it fits.
      found.replaceChildren(...shown.flatMap((item, i) => [
        !words.length && item.group !== shown[i - 1]?.group ? h('h3', null, tr(item.group)) : null,
        h('div', { role: 'option', id: `o${i}`, class: 'line', onclick: () => go(item), onpointermove: () => { if (at !== i) { at = i; mark(); } } }, h('span', { class: 'lead' }, item.lead()), h('span', { class: 'name' }, h('b', null, item.title), item.note ? h('span', null, item.note) : null), words.length ? h('small', null, item.group) : null)
      ]).filter(Boolean));
      if (!shown.length && all.length) found.append(h('p', null, tr('Nincs ilyen. Próbáld egy másik szóval.')));
      mark();
    };
    const box = h('div', { class: 'bp box', role: 'dialog', 'aria-modal': 'true', 'aria-label': tr('Gyorskereső') }, h('div', { class: 'top' }, icon('search', 21), input), found);
    const shade = h('div', { class: 'shade', onmousedown: (e) => { if (e.target === shade) close(); } }, box);
    shade.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (BetterMoodleUI.comboOf(e) === bm.host.state().shortcuts.palette || e.key === 'Escape') { e.preventDefault(); close(); return; }
      const move = { ArrowDown: 1, ArrowUp: -1, PageDown: 6, PageUp: -6 }[e.key];
      if (move) { e.preventDefault(); at = Math.abs(move) === 1 ? (at + move + shown.length) % (shown.length || 1) : Math.min(shown.length - 1, Math.max(0, at + move)); mark(); }
      if (e.key === 'Enter') { e.preventDefault(); go(shown[at]); }
      if (e.key === 'Tab') e.preventDefault();
    });
    shade.classList.toggle('is-still', BetterMoodleState.motionOf(bm.host.state()) === 'nincs');
    layer = bm.host.layer('mp-palette', BetterMoodlePluginView.CSS + CSS, shade);
    input.focus();
    all = await everything();
    draw();
    // The chapters of the settings and the assignments may not be here yet.
    if (!globalThis.BetterMoodleSettings) await bm.host.load('settings');
    if (!bm.host.openTasks().length) await bm.tasks().catch(() => {});
    if (shade.isConnected) { all = await everything(); draw(); }
  }

  const CSS = `
    .shade { position: fixed; inset: 0; z-index: 2147483003; display: grid; justify-items: center; align-items: start; padding: min(16vh, 140px) 16px 16px; background: rgba(0, 0, 0, 0.6); animation: fade 120ms ease-out; }
    .box { width: min(620px, 100%); overflow: hidden; border: 1px solid var(--border-strong); border-radius: calc(var(--r) + 2px); background: var(--bg-surface); box-shadow: 0 24px 80px rgba(0, 0, 0, 0.5); animation: drop 200ms cubic-bezier(0.2, 0.9, 0.3, 1); }
    @keyframes fade { from { opacity: 0; } } @keyframes drop { from { opacity: 0; transform: translateY(-14px); } }
    .top { display: flex; align-items: center; gap: 13px; padding: 0 20px; border-bottom: 1px solid var(--border-subtle); color: var(--text-muted); } .top svg { flex: none; }
    .bp .top input { flex: 1; min-width: 0; height: 60px; border: 0; outline: 0; background: none; color: var(--text-primary); font-size: 20px; font-weight: 600; }
    #found { max-height: min(430px, 56vh); overflow-y: auto; padding: 8px 8px 10px; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
    #found h3 { padding: 12px 12px 4px; font-size: 13.5px; font-weight: 600; color: var(--text-muted); } #found h3:first-child { padding-top: 4px; } #found p { padding: 18px 12px; color: var(--text-secondary); }
    .line { display: flex; align-items: center; gap: 13px; min-height: 44px; padding: 5px 12px; border-radius: var(--ri); cursor: pointer; } .line[aria-selected="true"] { background: var(--bg-hover); }
    .lead { display: grid; flex: none; place-items: center; width: 24px; color: var(--text-secondary); } .lead > :is(.bp-book, .mp-cover) { width: 24px; transition: transform 160ms cubic-bezier(0.3, 1, 0.5, 1); } .line[aria-selected="true"] .lead > :is(.bp-book, .mp-cover) { transform: rotate(-7deg) scale(1.08); }
    .swatch { width: 23px; height: 23px; border-radius: 50%; box-shadow: 0 0 0 1px var(--border-strong); }
    .name { display: grid; flex: 1; min-width: 0; } .name > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .name > b { font-weight: 600; } .name > span { color: var(--text-secondary); font-size: 13.5px; } .line small { flex: none; color: var(--text-muted); font-size: 13px; }`;

  document.addEventListener('bettermoodle-palette', open);
  bm.onStop(() => { document.removeEventListener('bettermoodle-palette', open); close(); });
});

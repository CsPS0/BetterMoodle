// ==========================================================================
// BetterMoodle - The welcome page, opened once after installing and from the settings
// Four steps on the right: language, school, look, where things are. On the left a little browser
// with a Moodle in it shows every answer at once. Each choice is saved as it is made, so the page
// can be closed at any time.
// ==========================================================================
'use strict';

(async () => {
  const { tr } = BetterMoodleI18n;
  const { h, icon } = BetterMoodleUI;
  const Themes = BetterMoodleThemes;
  const Covers = BetterMoodleCovers;
  const state = await BetterMoodleDress.read(BetterMoodleState.KEYS);

  const EXAMPLE = 'moodle.example.org';
  const cover = document.getElementById('cover');
  const page = document.getElementById('page');
  const STEPS = [
    { id: 'nyelv', name: () => tr('Nyelv'), colour: 1, build: languageStep },
    { id: 'iskola', name: () => tr('Iskola'), colour: 3, build: schoolStep },
    { id: 'kinezet', name: () => tr('Kinézet'), colour: 2, build: lookStep },
    { id: 'bemutato', name: () => tr('Mi hol van'), colour: 6, build: tourStep }
  ];
  let at = Math.max(0, STEPS.findIndex(({ id }) => id === location.hash.slice(1)));
  let followers = []; // what shows a setting on the right page

  function set(patch) {
    Object.assign(state, patch);
    chrome.storage.local.set(patch).catch(() => {});
  }
  function show() {
    Covers.use(state);
    BetterMoodleDress.dress(state);
    drawCover();
    for (const follow of followers) follow();
  }

  // ---- The little browser --------------------------------------------------------------------------
  let typed = ''; // the address as it is being typed
  let tour = '';
  const address = () => (typed || state.lastMoodleWwwroot || EXAMPLE).replace(/^https?:\/\//, '');

  /** Courses that anybody can have, and some that show what is on the covers. */
  const COURSES = () => [['matek', tr('Matek'), 1], ['frontend', 'Frontend', 0], ['angol', tr('Angol'), 2], ['tortenelem', tr('Történelem'), 5], ['kontener', 'Docker', 3], ['biologia', tr('Biológia'), 4]];
  const book = ([art, , colour]) => h('span', { class: 'm-book' }, Covers.picture(art === 'angol' ? 'nyelv' : art, Covers.inksOf(state.coverInks)[colour]));

  function drawCover() {
    const inks = Covers.inksOf(state.coverInks);
    const [paper, main, , , dark] = inks[STEPS[at].colour];
    for (const [name, value] of Object.entries({ '--paper': paper, '--main': main, '--dark': dark })) cover.style.setProperty(name, value);
    const courses = COURSES();
    const nav = [
      h('span', { class: 'm-link is-on' }, icon('grid', 24), tr('Irányítópult')),
      h('span', { class: 'm-link', 'data-tour': 'feladatok' }, icon('tasks', 24), tr('Feladatok'), h('b', null, '3'))
    ];
    const card = (title, value, name) => h('span', { class: 'm-card' }, icon(name, 24), h('b', null, value), h('span', null, title));
    const due = (name, when, tone, course) => h('span', { class: 'm-due' }, course ? book(course) : null, h('span', null, name), h('b', { class: tone }, when));
    // Three weeks of a calendar; the days with something in them have the colour of the course's book.
    const marks = { 2: 3, 8: 0, 10: 1, 16: 4 };
    const month = h('div', { class: 'm-month' }, Array.from({ length: 21 }, (_, day) => h('span', { class: day === 9 ? 'is-today' : null }, String(day + 7), day in marks ? h('i', { style: { background: inks[courses[marks[day]][2] % inks.length][0] } }) : null)));
    cover.replaceChildren(
      h('div', { class: 'cover-plate' }, BetterMoodleUI.logo(state.toolbarIcon, 40), 'BetterMoodle'),
      h('div', { class: 'mini-room' }, h('div', { class: `mini is-${state.navStyle}`, 'data-tour': tour },
        h('div', { class: 'm-bar' }, icon('arrow-left', 24), icon('refresh', 24),
          h('span', { class: `m-address${typed || state.lastMoodleWwwroot ? '' : ' is-empty'}` }, address()), icon('puzzle', 24), h('span', { class: 'm-icon', 'data-tour': 'ikon' }, BetterMoodleUI.logo(state.toolbarIcon, 24))),
        h('div', { class: 'm-site' },
          h('div', { class: 'm-top' }, h('b', null, state.lastMoodleTitle || tr('Az iskolád')), h('span', { class: 'm-nav' }, nav), h('span', { class: 'm-btn is-bell', 'data-tour': 'ertesitesek' }, icon('bell', 24), h('b', null, '2')), h('span', { class: 'm-btn', 'data-tour': 'testreszabas' }, icon('sliders', 24), tr('Testreszabás'))),
          h('div', { class: 'm-menu' }, nav.map((link) => link.cloneNode(true)), h('span', { class: 'm-link' }, icon('bell', 24), tr('Értesítések'), h('b', null, '2')), h('small', null, tr('Kurzusaim')), courses.map((course) => h('span', { class: 'm-link' }, book(course), course[1]))),
          h('div', { class: 'm-main' },
            h('div', { class: 'm-cards', 'data-tour': 'kiegeszitok' }, card(tr('Fókuszidő'), '25:00', 'timer'), card(tr('Tanulókártyák'), '12', 'cards'), card(tr('Kurzusjegyzetek'), '4', 'note')),
            month,
            h('div', { class: 'm-list' }, h('b', null, tr('Határidők')), due(tr('3. házi feladat'), tr('Ma'), 'is-soon', courses[0]), due('Frontend', tr('Holnap'), '', courses[1]), due(tr('Történelem'), tr('Még {1} nap', 4), '', courses[3]))),
          h('div', { class: 'm-old' }, h('b', null, state.lastMoodleTitle || tr('Az iskolád')), courses.slice(0, 5).map((course) => h('span', null, course[1]))),
          h('div', { class: 'm-window' }, h('span', null, [['temak', 0], ['boritok', 3], ['mozgas', 1], ['mentes', 6]].map(([art, colour]) => h('i', null, Covers.picture(art, Covers.inksOf(state.coverInks)[colour])))), h('span', null, h('b', null, tr('Témák')), h('span', { class: 'm-tiles' }, ['midnight', 'light', 'tabla', 'fuzet', 'levendula', 'naplemente'].map((id) => swatch(id))))),
          h('div', { class: 'm-find' }, h('span', null, icon('search', 24), 'fro', h('i')), h('span', null, book(courses[1]), 'Frontend'), h('span', null, icon('tasks', 24), tr('3. házi feladat')))),
        h('div', { class: 'm-popup' }, h('b', null, 'BetterMoodle'), h('span', null, icon('video', 24), tr('Videó'), icon('download', 24)), h('span', null, icon('file', 24), tr('Fájl'), icon('download', 24)), h('em', null, tr('Moodle megnyitása'))),
        h('div', { class: 'm-side' }, h('b', null, tr('Határidők')), due(tr('3. házi feladat'), tr('Ma'), 'is-soon'), due('Frontend', tr('Holnap'), ''), h('b', null, tr('Kurzusok')), courses.slice(0, 4).map((course) => h('span', { class: 'm-link' }, book(course), course[1])))
      ))
    );
  }
  function swatch(id) {
    const { tokens } = Themes.current({ ...state, theme: id, themeAuto: false, customAccent: '', customBg: '' });
    return h('span', { class: 'swatch', style: { '--a': tokens['--bg-canvas'], '--b': tokens['--bg-surface'], '--c': tokens['--accent-fill'], '--d': tokens['--text-primary'] } }, h('i'), h('i'));
  }

  // ---- The steps -----------------------------------------------------------------------------------
  /** Buttons of which one is on: [[value, ...content]] */
  function choices(label, options, get, choose, cls, names) {
    const buttons = options.map(([value, ...content]) => h('button', { type: 'button', title: names?.(value), 'aria-label': names?.(value), onclick: (e) => choose(value, e) }, content));
    followers.push(() => buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(options[i][0] === get()))));
    return h('div', { class: cls, role: 'group', 'aria-label': label }, buttons);
  }
  /** chosen() is written after the label, for choices without a name under them. */
  function field(label, control, chosen) {
    const name = h('span');
    if (chosen) followers.push(() => { name.textContent = chosen(); });
    return h('section', { class: 'field' }, h('h2', null, label, name), control);
  }

  function languageStep() {
    const hello = { hu: 'Szia!', en: 'Hello!', de: 'Hallo!' };
    return [
      h('h1', { tabindex: '-1' }, tr('Szia! Milyen nyelven beszéljünk?')),
      choices(tr('Nyelv'), BetterMoodleI18n.LANGUAGES.map(([id, name]) => [id, h('b', { lang: id }, name), h('span', { lang: id }, hello[id])]), () => BetterMoodleI18n.language, (id) => {
        set({ language: id });
        BetterMoodleI18n.use(id);
        render();
        page.querySelector('[aria-pressed="true"]').focus();
      }, 'languages'),
      h('p', null, tr('A BetterMoodle ezen a nyelven szól hozzád. A Moodle saját szövegei maradnak, ahogy az iskolád beállította.'))
    ];
  }

  let asked = ''; // the last address that was looked for, with or without success
  let check = null;
  function schoolStep() {
    const input = h('input', { id: 'address', type: 'text', inputmode: 'url', autocomplete: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: EXAMPLE, 'aria-describedby': 'found', value: typed || state.lastMoodleWwwroot, oninput: () => { typed = input.value.trim(); say(); drawCover(); } });
    const found = h('p', { class: 'found', id: 'found', role: 'status' });
    const button = h('button', { type: 'submit', class: 'btn' }, tr('Ellenőrzés'));
    function say(text = '', name = '', tone = '') {
      found.className = `found ${tone}`;
      found.replaceChildren(...(text ? [name ? icon(name, 20) : '', h('span', null, text)] : []));
      input.toggleAttribute('aria-invalid', tone === 'is-bad');
    }
    const known = () => say(tr('Megvan: {1}', state.lastMoodleTitle || state.lastMoodleWwwroot), 'check', 'is-good');
    /** Whether the page may move on. */
    check = async () => {
      const text = input.value.trim();
      if (!text || text === state.lastMoodleWwwroot || text === asked) return true;
      const [first] = BetterMoodleAddress.candidates(text);
      if (!first) { asked = text; say(tr('Ez nem látszik webcímnek. Így nézhet ki: {1}', EXAMPLE), 'alert-circle', 'is-bad'); input.focus(); return false; }
      button.disabled = true;
      say(tr('A Moodle keresése…'), '', 'is-looking');
      // Where the browser holds back the right to visit sites, it asks for this one now.
      await chrome.permissions.request({ origins: [`${new URL(first).origin}/*`] }).catch(() => {});
      const site = await BetterMoodleAddress.find(text);
      button.disabled = false;
      if (!input.isConnected || input.value.trim() !== text) return false;
      asked = text;
      if (!site) { say(tr('Ezen a címen nem találtunk Moodle-t. Nézd meg, jól írtad-e be, vagy lépj tovább.'), 'alert-circle', 'is-bad'); input.focus(); return false; }
      typed = '';
      input.value = site.wwwroot;
      // Names and covers of up to 1.4.0 are those of the last Moodle, so they get its address before that changes. This page may have been open for long: what is stored now counts.
      const { byMoodle } = BetterMoodleState.at(BetterMoodleState.complete(await chrome.storage.local.get(BetterMoodleState.KEYS)));
      // The user says that this is their school, so the plugins may run there. An answer from before stays.
      set({ lastMoodleOrigin: new URL(site.wwwroot).origin, lastMoodleWwwroot: site.wwwroot, lastMoodleTitle: site.name, byMoodle, ...(state.pluginSites.length ? {} : { pluginSites: [site.wwwroot] }) });
      drawCover();
      known();
      return true;
    };
    if (state.lastMoodleWwwroot && !typed) known();
    return [
      h('h1', { tabindex: '-1' }, tr('Hol van az iskolád Moodle-oldala?')),
      h('p', { class: 'lead' }, tr('Másold be a címét, és a BetterMoodle ikonjáról egy kattintással ott vagy.')),
      h('form', { class: 'address', onsubmit: (e) => { e.preventDefault(); asked = ''; check(); } }, h('label', { for: 'address' }, tr('A Moodle címe')), h('div', null, input, button), found),
      h('p', null, tr('Nem tudod fejből? Lépj tovább. A BetterMoodle magától felismeri a Moodle-t, amikor megnyitod.'), ' ', tr('A cím ebben a böngészőben marad.'))
    ];
  }

  function lookStep() {
    const change = (patch) => { set(patch); show(); };
    const looks = ['midnight', 'light', 'tabla', 'naplemente', 'sarkfeny', 'papir', 'fuzet', 'levendula'].map((id) => Themes.THEMES.find((theme) => theme.id === id));
    const styles = ['sik', 'papir', 'kontur', 'fuzet', 'neon', 'pixel'].map((id) => Covers.STYLES.find(([style]) => style === id));
    const styleName = (id) => tr(Covers.STYLES.find(([style]) => style === id)?.[1] || '');
    const ink = Covers.inksOf(state.coverInks)[1];
    return [
      h('h1', { tabindex: '-1' }, tr('Hogyan nézzen ki?')),
      h('p', { class: 'lead' }, tr('A kis böngészőben rögtön látod. Később bármikor átállíthatod.')),
      field(tr('Téma'), choices(tr('Téma'), looks.map((theme) => [theme.id, swatch(theme.id), h('span', null, Themes.nameOf(theme))]), () => (state.themeAuto ? '' : state.theme), (theme, { clientX, clientY, detail }) => {
        Themes.reveal(() => change({ theme, themeAuto: false, customAccent: '', customBg: '' }), { on: state.themeReveal && BetterMoodleState.motionOf(state) === 'teljes', at: detail ? [clientX, clientY] : null });
      }, 'looks')),
      field(tr('Borítók'), choices(tr('Borítók'), styles.map(([style]) => [style, h('span', { class: 'm-book' }, Covers.picture('matek', ink, { style }))]), () => state.coverStyle, (coverStyle) => change({ coverStyle }), 'styles', styleName), () => styleName(state.coverStyle)),
      h('div', { class: 'pair' }, field(tr('A menü helye'), choices(tr('A menü helye'), [['sidebar', tr('Bal oldalt')], ['topbar', tr('Felül')]], () => state.navStyle, (navStyle) => change({ navStyle }), 'segment')),
      field(tr('Animációk'), choices(tr('Animációk'), [['rendszer', tr('Rendszer')], ['teljes', tr('Mind')], ['keves', tr('Kevés')], ['nincs', tr('Semmi')]], () => state.motion, (motion) => change({ motion }), 'segment')))
    ];
  }

  function tourStep() {
    const keys = (id) => (state.shortcutsOn && state.shortcuts[id] ? h('kbd', null, state.shortcuts[id]) : null);
    const places = [
      ['testreszabas', tr('Testreszabás'), tr('A gomb a Moodle jobb felső sarkában van. Itt állítasz be mindent: témákat, borítókat, kiegészítőket.'), keys('settings')],
      ['feladatok', tr('Feladatok'), tr('Az összes kurzusod feladatai egy listában, határidő szerint. A menüben van, az Irányítópult után.')],
      ['ertesitesek', tr('Értesítések'), tr('A csengő a Testreszabás mellett van, és a menüben is megtalálod. A szám azt mutatja, hány értesítésed olvasatlan.')],
      ['kereso', tr('Gyorskereső'), tr('Írd be, mit keresel: kurzust, feladatot vagy beállítást. Az Enter odavisz.'), keys('palette')],
      ['kiegeszitok', tr('Kiegészítők'), tr('Jegyzetek, tanulókártyák, órarend, fókuszidő és társaik. A Testreszabás ablakában kapcsolod be őket.')],
      ['ikon', tr('A BetterMoodle ikonja'), tr('A böngésző eszköztárán van. Innen töltöd le az oldal videóit és fájljait, és innen nyitod meg a Moodle-t. Ha nem látod, kattints a kirakós darabra, és tűzd ki.')],
      ['panel', tr('Oldalsó panel'), tr('Az ikon ablakából nyílik. A határidőid és a kurzusaid akkor is ott vannak, ha másik oldalon jársz.')],
      ['eredeti', tr('Az eredeti Moodle'), tr('Ezzel a billentyűvel bármikor megnézed a Moodle saját kinézetét, és ugyanígy jössz vissza.'), keys('original')]
    ].filter(([id, , , key]) => key || !['kereso', 'eredeti'].includes(id));
    tour ||= places[0][0];
    const items = places.map(([id, title, text, key]) => h('li', { 'data-place': id },
      h('button', { type: 'button', 'aria-controls': `about-${id}`, onclick: () => { tour = id; drawCover(); open(); } }, h('span', null, title), key || null),
      h('p', { id: `about-${id}` }, text)));
    const open = () => items.forEach((item) => {
      const on = item.dataset.place === tour;
      item.classList.toggle('is-open', on);
      item.firstChild.setAttribute('aria-expanded', String(on));
      item.lastChild.hidden = !on;
    });
    followers.push(open);
    return [
      h('h1', { tabindex: '-1' }, tr('Mi hol van?')),
      h('p', { class: 'lead' }, tr('Kattints végig rajtuk, és a kis böngésző megmutatja a helyüket.')),
      h('ol', { class: 'places' }, items)
    ];
  }

  // ---- The page ------------------------------------------------------------------------------------
  function go(to) {
    at = to;
    history.replaceState(null, '', `#${STEPS[at].id}`);
    render();
    page.scrollTop = 0;
    scrollTo(0, 0);
    page.querySelector('h1').focus({ preventScroll: true });
  }
  async function next(button) {
    if (STEPS[at].id === 'iskola') {
      button.disabled = true;
      const ready = await check();
      button.disabled = false;
      if (!ready || STEPS[at].id !== 'iskola') return;
    }
    go(at + 1);
  }
  async function leave() {
    if (state.lastMoodleWwwroot) location.href = `${state.lastMoodleWwwroot}/my/`;
    else chrome.tabs.remove((await chrome.tabs.getCurrent()).id);
  }

  function render() {
    const last = at === STEPS.length - 1;
    followers = [];
    if (!last) tour = '';
    document.documentElement.lang = BetterMoodleI18n.language;
    document.title = tr('Üdvözöl a BetterMoodle');
    page.dataset.step = STEPS[at].id;
    page.replaceChildren(
      h('nav', { 'aria-label': tr('Lépések') }, h('ol', { class: 'steps' }, STEPS.map((step, i) => h('li', null, h('button', { type: 'button', 'aria-current': i === at ? 'step' : null, onclick: () => go(i) }, step.name()))))),
      h('div', { class: 'step' }, STEPS[at].build()),
      h('footer', null,
        at ? h('button', { type: 'button', class: 'btn is-quiet', onclick: () => go(at - 1) }, icon('arrow-left', 18), tr('Vissza')) : h('button', { type: 'button', class: 'btn is-quiet', onclick: leave }, tr('Bemutató kihagyása')),
        last ? h('a', { class: 'btn', href: '../options/options.html', target: '_blank' }, tr('Részletes beállítások')) : null,
        last ? h('button', { type: 'button', class: 'btn is-main', onclick: leave }, state.lastMoodleWwwroot ? tr('Moodle megnyitása') : tr('Kész'))
          : h('button', { type: 'button', class: 'btn is-main', onclick: (e) => next(e.currentTarget) }, tr('Tovább'), icon('arrow-right', 18)))
    );
    show();
  }

  render();
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', show);
})();

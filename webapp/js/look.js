// BetterMoodle web app: how it looks. Themes, cover styles and colours, and the codes they are shared as.
// The themes and the covers are the extension's own files (themes.js and covers.js), so a code looks the
// same in both. Everything here stays on this device.
'use strict';

globalThis.BMLook = (() => {
  const Themes = globalThis.BetterMoodleThemes;
  const Covers = globalThis.BetterMoodleCovers;
  const Sets = globalThis.BetterMoodleCoverSets;
  const Names = globalThis.BetterMoodleNames;
  const root = document.documentElement;
  const KEY = 'bm.style';
  const OLD_THEME = 'bm.theme'; // before there was more to choose than a theme
  const LOOK_KEY = 'bm.look';
  const LANGUAGE_KEY = 'bm.language'; // read in words.js
  const LAST_SITE_KEY = 'bm.lastSite'; // written in app.js
  const SITES = 5;
  const { tr } = BetterMoodleI18n;

  const DEFAULTS = {
    theme: 'midnight', themeAuto: true, themeLight: 'light', themeDark: 'midnight', customAccent: '', customBg: '',
    coverSet: 'tankonyv', coverStyle: 'sik', coverInks: 'tankonyv', customThemes: [], coverPacks: [], courseStyles: {}, names: {},
    site: '', elsewhere: {} // whose courses `courseStyles` is about, and the same for other Moodles: { site: courseStyles }
  };
  const SETTINGS = ['theme', 'themeAuto', 'themeLight', 'themeDark', 'customAccent', 'customBg', 'coverSet', 'coverStyle', 'coverInks'];

  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
  };
  const write = (key, value) => {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* lasts until the tab closes */ }
  };

  /** Only what may be there: anyone can write a code. */
  function clean(raw) {
    const result = {};
    for (const key of ['theme', 'themeLight', 'themeDark', 'coverSet', 'coverStyle', 'coverInks']) if (typeof raw?.[key] === 'string' && /^[a-z0-9-]{1,40}$/.test(raw[key])) result[key] = raw[key];
    for (const key of ['customAccent', 'customBg']) if (raw?.[key] === '' || Themes.isHex(raw?.[key])) result[key] = raw[key];
    if (typeof raw?.themeAuto === 'boolean') result.themeAuto = raw.themeAuto;
    return result;
  }
  const cleanList = (list, one) => (Array.isArray(list) ? list : []).slice(0, 40).map(one).filter(Boolean);
  function cleanCourses(raw) {
    const result = {};
    for (const [id, one] of Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(0, 500)) {
      const course = {};
      if (typeof one?.name === 'string' && one.name.trim()) course.name = Themes.plain(one.name, Names.SHORT);
      if (Covers.known(one?.art)) course.art = one.art;
      if (Number.isInteger(one?.colour) && one.colour >= 0 && one.colour < 8) course.colour = one.colour;
      if (/^\d{1,12}$/.test(id) && Object.keys(course).length) result[id] = course;
    }
    return result;
  }

  const cleanSites = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(-SITES).map(([site, one]) => [site, cleanCourses(one)]));

  function load() {
    const saved = read(KEY);
    if (!saved) {
      const old = read(OLD_THEME);
      return { ...DEFAULTS, ...(typeof old === 'string' && old !== 'auto' && { theme: old, themeAuto: false }) };
    }
    return {
      ...DEFAULTS, ...clean(saved),
      customThemes: cleanList(saved.customThemes, Themes.cleanTheme), coverPacks: cleanList(saved.coverPacks, Covers.cleanPack), courseStyles: cleanCourses(saved.courseStyles), names: Names.clean(saved.names),
      site: String(saved.site || read(LAST_SITE_KEY) || ''), elsewhere: cleanSites(saved.elsewhere)
    };
  }

  let state = load();
  const isOriginal = () => read(LOOK_KEY) === 'eredeti';

  let known = []; // the user's courses, as Moodle names them
  function showNames() {
    try {
      Names.use({ names: state.names, courseStyles: state.courseStyles, cachedCourses: known });
    } catch (err) {
      console.warn(err); // Safari before 16.4 cannot look behind a word. There the names in texts stay as they are, and the app starts all the same.
    }
  }
  /** What the courses are called in Moodle, so that their short names can stand there instead. */
  function know(courses) {
    known = courses;
    showNames();
  }
  /**
   * Says which Moodle the courses are from. They are known by their numbers, and another Moodle has other courses under
   * the same ones, so the names and covers of one site are put aside while the user is signed in to another.
   */
  function useSite(site) {
    if (state.site === site) return;
    const { [site]: own, ...others } = { ...state.elsewhere, ...(state.site && Object.keys(state.courseStyles).length && { [state.site]: state.courseStyles }) };
    state = { ...state, site, courseStyles: own || (state.site ? {} : state.courseStyles), elsewhere: Object.fromEntries(Object.entries(others).slice(-SITES)) };
    write(KEY, state);
    apply();
  }
  /** The name the user gave a course, or else the one it has. */
  const courseName = (id, title) => state.courseStyles[id]?.name || title;
  /** Gives a course a short name; without one it has its own again. */
  function renameCourse(id, title, name, redraw) {
    const { [id]: { name: _, ...rest } = {}, ...others } = state.courseStyles;
    const short = Themes.plain(name, Names.SHORT);
    if (short && short !== title) rest.name = short;
    set({ courseStyles: Object.keys(rest).length ? { ...others, [id]: rest } : others }, redraw);
  }

  /** The white logo for light themes, the black one for dark ones. */
  const logo = () => (Themes.current(state).theme.dark ? 'icons/logo.svg' : 'icons/logo-light.svg');

  // The colour of a course where there is no room for its book: a bar in the original look, as in the extension and the Android app.
  const BARS = [['#2563eb', '#07805a', '#b26a00', '#cf3f3f', '#7446d8', '#0b7d94', '#bd3480', '#567d10'], ['#6ca8ff', '#4fcb9c', '#f0b24b', '#f58a8a', '#b79bff', '#4cc7db', '#f08fc4', '#a5cc5a']];
  const barOf = (id) => (id ? BARS[Number(Boolean(Themes.current(state).theme.dark))][Covers.colourOf(id)] : 'var(--border-strong)');
  /** The paper of its cover, under something of the course in the calendar. */
  const paperOf = (id) => (id ? Covers.inksOf()[Covers.colourOf(id)][0] : null);

  /** Puts the chosen colours on the page. */
  function apply() {
    Covers.use({ ...state, coverArt: Sets.artOf(state.coverSet) });
    showNames();
    const { theme, tokens, changed } = Themes.current(state);
    root.dataset.theme = theme.base ? theme.id : theme.dark ? 'midnight' : 'light';
    if (theme.base && !changed) Themes.clear(root);
    else Themes.apply(root, tokens);
    if (isOriginal()) root.dataset.look = 'eredeti';
    else delete root.dataset.look;
    const bar = tokens[isOriginal() ? '--bg-canvas' : '--bg-surface'];
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', bar));
    document.querySelectorAll('.bar-logo, .login-logo').forEach((img) => img.setAttribute('src', logo()));
  }

  const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let pointer = null;
  /** Keeps a change and shows it; `redraw` builds the page behind the settings again. */
  function set(patch, redraw) {
    state = { ...state, ...patch };
    write(KEY, state);
    const colours = SETTINGS.slice(0, 6).some((key) => key in patch);
    Themes.reveal(() => { apply(); redraw(); }, { on: colours && !still(), at: pointer });
  }

  // ---- Pictures of the choices -------------------------------------------------------------------
  const SHOWN = [['matek', 1], ['kemia', 3], ['tortenelem', 4]];

  /**
   * The settings.
   * @param {Function} h builds an element, as in app.js
   * @param {() => void} redraw builds the page behind the dialog again
   * @param {{ id: number, title: string }[]} own the courses on the shelf
   * @param {(() => Promise<Record<string, number[]>>) | null} findPeople gives the teachers: name → ids of their courses
   */
  function build(h, redraw, own = [], findPeople = null) {
    const redrawn = [];
    const change = (patch) => {
      set(patch, () => { redraw(); redrawn.forEach((draw) => draw()); });
    };
    const book = (art, colour, style, set) => {
      const el = h('span', { class: 'cover' });
      el.append(Covers.picture(art, Covers.inksOf()[colour], { style, ...(set && { set }) }));
      return el;
    };
    const sample = (tokens) => {
      const el = h('span', { class: 'look-mini' }, h('i', { class: 'look-mini-bar' }), [3, 0].map((n) => {
        const spine = h('i', { class: 'look-mini-book' });
        spine.style.background = Covers.inksOf()[n][0];
        return h('span', { class: 'look-mini-row' }, spine, h('i', { class: 'look-mini-line' }));
      }), h('i', { class: 'look-mini-btn' }));
      for (const [token, value] of Object.entries(tokens)) el.style.setProperty(token, value);
      return el;
    };
    const spines = (inks) => h('span', { class: 'look-spines' }, inks.map(([ground, , main]) => {
      const spine = h('i', null, h('b'));
      spine.style.background = ground;
      spine.firstChild.style.background = main;
      return spine;
    }));

    /** Choices that show what they are: [[id, name, picture()]]. The one that `get` names is on. */
    function gallery(label, choices, get, choose) {
      const grid = h('div', { class: 'look-grid', role: 'radiogroup', 'aria-label': label });
      const draw = () => {
        const held = grid.contains(document.activeElement);
        grid.replaceChildren(...choices().map(([id, name, picture]) => h('label', { class: 'look-choice' },
          h('input', { type: 'radio', name: label, value: id, checked: id === get(), onchange: () => choose(id) }),
          h('span', { class: 'look-show', 'aria-hidden': 'true' }, picture()),
          h('span', { class: 'look-name' }, name))));
        if (held) grid.querySelector('input:checked')?.focus({ preventScroll: true });
      };
      draw();
      redrawn.push(draw);
      return grid;
    }
    const auto = () => {
      const half = (id) => sample(Themes.tokensOf(Themes.find(id, state.customThemes)));
      return h('span', { class: 'look-halves' }, half(state.themeDark), half(state.themeLight));
    };
    const themeChoice = (theme) => [theme.id, Themes.nameOf(theme), () => sample(Themes.tokensOf(theme))];
    const now = () => (state.themeAuto ? 'auto' : state.theme);
    const chooseTheme = (id) => change({ themeAuto: id === 'auto', ...(id !== 'auto' && { theme: id }), customAccent: '', customBg: '' });

    // ---- Codes ----------------------------------------------------------------------------------
    const area = h('textarea', { class: 'look-code', rows: '3', placeholder: 'BM1-…', spellcheck: 'false', 'aria-label': tr('Megosztási kód') });
    const said = h('p', { class: 'muted', role: 'status' });
    const isOld = typeof CompressionStream !== 'function'; // a browser from before 2023
    const tooOld = () => tr('Ehhez túl régi ez a böngésző. Ha frissíted, itt is működni fog.');
    async function copyCode() {
      if (isOld) return void (said.textContent = tooOld());
      const used = (list, ids) => list.filter((one) => ids.includes(one.id));
      area.value = await Themes.encode('setup', {
        settings: { ...Object.fromEntries(SETTINGS.map((key) => [key, state[key]])), look: isOriginal() ? 'eredeti' : 'tankonyv' },
        themes: used(state.customThemes, [state.theme, state.themeLight, state.themeDark]), packs: used(state.coverPacks, [state.coverStyle, state.coverInks])
      });
      area.select();
      try {
        await navigator.clipboard.writeText(area.value);
        said.textContent = tr('A kinézeted kódja a vágólapon van. A bővítmény és az Android-alkalmazás is olvassa.');
      } catch {
        said.textContent = tr('Másold ki innen a kódot. A bővítmény és az Android-alkalmazás is olvassa.');
      }
    }
    async function useCode() {
      try {
        const data = await Themes.decode(area.value);
        said.textContent = receive(data);
        area.value = '';
      } catch (err) {
        said.textContent = isOld ? tooOld() : err.message;
      }
    }
    const merge = (old, fresh) => [...old.filter((o) => !fresh.some((f) => f.id === o.id)), ...fresh];
    /** Takes what this app can show from a code, and says what that was. */
    function receive(data) {
      if (data.kind === 'theme') {
        const theme = Themes.cleanTheme(data.theme);
        if (!theme) throw new Error(tr('Ebből a témából hiányoznak a színek.'));
        theme.id = Themes.newId('sajat');
        change({ customThemes: [...state.customThemes, theme], theme: theme.id, themeAuto: false, customAccent: '', customBg: '' });
        return tr('Téma hozzáadva: {1}', theme.name);
      }
      if (data.kind === 'covers') {
        const pack = Covers.cleanPack(data.pack);
        if (!pack) throw new Error(tr('Ebben a csomagban nincs használható rajz vagy szín.'));
        pack.id = Themes.newId('csomag');
        change({ coverPacks: [...state.coverPacks, pack], coverStyle: pack.art || pack.style !== 'sik' ? pack.id : state.coverStyle, ...(pack.inks && { coverInks: pack.id }) });
        return tr('Borítócsomag hozzáadva: {1}', pack.name);
      }
      if (data.kind === 'setup') {
        if (['eredeti', 'tankonyv'].includes(data.settings?.look)) write(LOOK_KEY, data.settings.look);
        change({
          ...clean(data.settings), customThemes: merge(state.customThemes, cleanList(data.themes, Themes.cleanTheme)), coverPacks: merge(state.coverPacks, cleanList(data.packs, Covers.cleanPack)),
          courseStyles: { ...state.courseStyles, ...Object.fromEntries(Object.entries(cleanCourses(data.courses)).map(([id, one]) => [id, { ...state.courseStyles[id], ...one }])) }, names: Names.clean({ ...state.names, ...Names.clean(data.names) })
        });
        return tr('A színek és a borítók betöltve. Ami csak a bővítményben van meg, az kimaradt.');
      }
      throw new Error(data.kind === 'plugin' ? tr('A kiegészítők csak a böngészőbővítményben működnek.') : tr('Ezt a fajta kódot ez a változat nem ismeri.'));
    }

    // The texts are only read while a page is built, so another language needs a new one.
    const languages = h('div', { class: 'look-looks', role: 'radiogroup', 'aria-label': tr('Nyelv (Language)') }, [['auto', tr('Mint a készüléken')], ...BetterMoodleI18n.LANGUAGES].map(([id, name]) =>
      h('label', { class: 'theme-option' }, h('input', { type: 'radio', name: 'language', value: id, checked: BetterMoodleI18n.setting === id, onchange: () => { write(LANGUAGE_KEY, id); location.reload(); } }), h('span', id === 'auto' ? null : { lang: id }, name))));
    const looks = h('div', { class: 'look-looks', role: 'radiogroup', 'aria-label': tr('Kinézet') }, [['tankonyv', tr('Tankönyv')], ['eredeti', tr('Eredeti')]].map(([id, name]) =>
      h('label', { class: 'theme-option' }, h('input', { type: 'radio', name: 'look', value: id, checked: isOriginal() === (id === 'eredeti'), onchange: () => { write(LOOK_KEY, id); change({}); } }), name)));
    const covers = h('div', { class: 'look-part' }, h('h3', null, tr('Képek a borítókon')),
      gallery(tr('Képek a borítókon'), () => Sets.SETS.map((set) => [set.id, tr(set.name), () => h('span', { class: 'look-books' }, [['matek', 1], ['fizika', 3], ['biologia', 4]].map(([art, colour]) => book(art, colour, state.coverStyle, set)))]), () => state.coverSet, (id) => change({ coverSet: id })),
      h('h3', null, tr('A borítók rajza')),
      gallery(tr('Borítók rajza'), () => [...Covers.STYLES.map(([id, name]) => [id, tr(name)]), ...state.coverPacks.filter((p) => p.art || p.style !== 'sik').map((p) => [p.id, p.name])]
        .map(([id, name]) => [id, name, () => h('span', { class: 'look-books' }, SHOWN.map(([art, colour]) => book(art, colour, id)))]), () => state.coverStyle, (id) => change({ coverStyle: id })),
      h('h3', null, tr('A borítók színei')),
      gallery(tr('Borítók színei'), () => [...Covers.INK_SETS.map(([id, name, inks]) => [id, tr(name), inks]), ...state.coverPacks.filter((p) => p.inks).map((p) => [p.id, p.name, p.inks])].map(([id, name, inks]) => [id, name, () => spines(inks)]), () => state.coverInks, (id) => change({ coverInks: id })),
      own.length ? h('details', { class: 'look-courses' }, h('summary', null, tr('Kurzusaid egyenként')), courses(h, own, own, redraw, redrawn)) : null);
    const hideCovers = () => { covers.hidden = isOriginal(); };
    hideCovers();
    redrawn.push(hideCovers);

    const body = h('div', { class: 'look' },
      h('div', { class: 'look-part' }, h('h3', null, tr('Nyelv (Language)')), languages),
      h('div', { class: 'look-part' }, h('h3', null, tr('Téma')),
        gallery(tr('Téma'), () => [['auto', tr('Mint a készüléken'), auto], ...[...Themes.THEMES, ...state.customThemes].map(themeChoice)], now, chooseTheme)),
      covers,
      names(h, own, findPeople, redraw),
      h('div', { class: 'look-part' }, h('h3', null, tr('Megosztás')),
        h('p', { class: 'muted' }, tr('Illessz be egy témát, borítócsomagot vagy kinézetet, vagy küldd el a tiédet.')), area,
        h('div', { class: 'look-buttons' }, h('button', { class: 'btn', type: 'button', onclick: useCode }, tr('Betöltés')), h('button', { class: 'btn', type: 'button', onclick: copyCode }, tr('A kinézetem kódja'))), said),
      h('div', { class: 'look-part' }, h('h3', null, tr('Fejlesztői beállítások: kinézet')), looks));
    body.addEventListener('pointerdown', (e) => { pointer = [e.clientX, e.clientY]; }, true);
    return body;
  }

  /** Shorter names for courses, teachers and anything else. Here the long ones stay as they are (data-names). */
  function names(h, own, findPeople, redraw) {
    const enter = (done) => (e) => { if (e.key === 'Enter') { e.preventDefault(); done(); } }; // it would close the dialog
    /** A long name, and the field for what to show in its place. */
    function row(title, under, value, save, remove) {
      const input = h('input', { type: 'text', maxlength: Names.SHORT, value: value || '', placeholder: tr('Rövid név'), 'aria-label': tr('{1}, rövid név', title), onkeydown: enter(() => input.blur()), onchange: () => { input.value = Themes.plain(input.value, Names.SHORT); save(input.value); } });
      return h('div', { class: 'row look-name-row' }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, title), under ? h('span', { class: 'row-meta' }, under) : null), input,
        remove ? h('button', { class: 'btn', type: 'button', 'aria-label': tr('Törlés: {1}', title), onclick: remove }, tr('Törlés')) : null);
    }
    const setName = (long, short) => {
      const { [long]: _, ...others } = state.names;
      set({ names: Names.clean({ ...others, ...(short && { [long]: short }) }) }, redraw);
    };
    const sorted = (list) => list.sort((a, b) => BetterMoodleI18n.compare(a, b));

    const teachers = h('div', { class: 'look-part' });
    let people = {};
    const drawTeachers = (said) => {
      const all = sorted(Object.keys(people));
      const titles = new Map(own.map(({ id, title }) => [id, courseName(id, title)]));
      teachers.replaceChildren(h('h3', null, tr('A tanáraid neve')), all.length
        ? h('div', { class: 'list' }, all.map((name) => row(name, people[name].map((id) => titles.get(id)).filter(Boolean).join(', '), state.names[name], (short) => setName(name, short))))
        : h('p', { class: 'muted', role: 'status' }, said));
    };
    if (findPeople) {
      drawTeachers(tr('A tanáraid keresése…'));
      findPeople().then((found) => {
        people = found;
        drawTeachers(tr('A kurzusaid leírásában nincs tanár. Lent te is felírhatod őket.'));
        drawOthers();
      }).catch(() => drawTeachers(tr('A Moodle most nem mondta meg, kik a tanáraid. Lent te is felírhatod őket.')));
    }

    const others = h('div', { class: 'list' });
    const drawOthers = () => {
      const drop = (name) => { setName(name, ''); drawOthers(); };
      const all = sorted(Object.keys(state.names).filter((name) => !Object.hasOwn(people, name)));
      others.hidden = !all.length;
      others.replaceChildren(...all.map((name) => row(name, '', state.names[name], (short) => (short ? setName(name, short) : drop(name)), () => drop(name))));
    };
    drawOthers();
    const said = h('p', { class: 'muted', role: 'status' });
    const add = () => {
      const [from, to] = [Themes.plain(long.value, Names.LONGEST), Themes.plain(short.value, Names.SHORT)];
      const wrong = from.length < 3 ? long : !to || to === from ? short : null;
      said.textContent = !wrong ? tr('Mostantól így látod: {1}', to) : wrong === long ? tr('Legalább három betű kell, különben mindenhol átírná.') : tr('Írd be, mi álljon a helyén.');
      if (wrong) { wrong.focus(); return; }
      setName(from, to);
      drawOthers();
      long.value = short.value = '';
      long.focus();
    };
    const long = h('input', { type: 'text', maxlength: Names.LONGEST, onkeydown: enter(add) });
    const short = h('input', { type: 'text', maxlength: Names.SHORT, onkeydown: enter(add) });

    return h('div', { class: 'look-part', 'data-names': 'own' }, h('h3', null, tr('Nevek')),
      h('p', { class: 'muted' }, tr('Írj rövidebb nevet annak, ami túl hosszú. Csak te látod, a Moodle-ban nem változik semmi.')),
      h('details', { class: 'look-courses' }, h('summary', null, tr('Rövid nevek')), h('div', { class: 'look-courses-in' },
        own.length ? h('div', { class: 'look-part' }, h('h3', null, tr('A kurzusaid neve')), h('div', { class: 'list' }, own.map(({ id, title }) => row(title, '', state.courseStyles[id]?.name, (name) => renameCourse(id, title, name, redraw))))) : null,
        findPeople ? teachers : null,
        h('div', { class: 'look-part' }, h('h3', null, tr('Bármi más')),
          h('p', { class: 'muted' }, tr('Egy osztálytárs, egy tantárgy vagy egy hosszú feladatnév. Írd le pontosan úgy, ahogy a Moodle-ban áll, és mindenhol a rövid látszik helyette. A letöltött fájlok neve nem változik.')),
          others,
          h('div', { class: 'look-new-name' }, h('label', null, h('b', null, tr('Így áll a Moodle-ban')), long), h('label', null, h('b', null, tr('Így lásd')), short), h('button', { class: 'btn', type: 'button', onclick: add }, tr('Hozzáadás'))),
          said))));
  }

  /**
   * The covers of courses, each with a button to choose another picture and colour for it.
   * @param {{ id: number, title: string }[]} list which courses
   * @param {{ id: number, title: string }[]} all whose pictures count as taken
   * @param {(() => void)[]} [redrawn] gets what draws this again when the covers change elsewhere
   */
  function courses(h, list, all, redraw, redrawn = []) {
    const root = h('div', { class: 'look-courses-in' });
    let at = null;
    const cover = ({ id, title }) => {
      const el = h('span', { class: 'cover', 'aria-hidden': 'true' });
      el.append(Covers.draw(id, title));
      return el;
    };
    function change(id, patch) {
      const { [id]: old, ...others } = state.courseStyles;
      const one = patch ? { ...old, ...patch } : old?.name && { name: old.name };
      set({ courseStyles: one ? { ...others, [id]: one } : others }, () => { redraw(); draw(); });
    }
    /** Choices in one row or grid: what is on is a real radio button, so the arrow keys work. */
    const choices = (name, some, on, choose) => some.map(([value, label, picture, cls]) => h('label', { class: `look-pick ${cls || ''}`, title: label },
      h('input', { type: 'radio', name, value, checked: value === on, 'aria-label': label, onchange: () => choose(value) }), picture));
    function draw() {
      const held = root.contains(document.activeElement) ? document.activeElement : null;
      if (!at) {
        root.replaceChildren(h('div', { class: 'list' }, list.map((course) => h('div', { class: 'row' }, cover(course), h('span', { class: 'row-title' }, course.title),
          h('button', { class: 'btn', type: 'button', 'data-course': course.id, 'aria-label': tr('{1}: másik rajz', course.title), onclick: () => { at = course; draw(); root.querySelector('.look-back').focus(); } }, tr('Másik rajz'))))));
        return;
      }
      const { id, title } = at;
      const back = () => { at = null; draw(); root.querySelector(`[data-course="${id}"]`)?.focus(); };
      const ink = Covers.inksOf()[Covers.colourOf(id)];
      const art = Covers.artOf(id, title);
      const taken = new Set(all.filter((other) => other.id !== id).map((other) => Covers.printOf(Covers.artOf(other.id, other.title))));
      const shown = [...Covers.subjects, ...Covers.others].map((key) => [key, tr(Covers.TITLES[key] || key)]).sort((a, b) => BetterMoodleI18n.compare(a[1], b[1]));
      root.replaceChildren(...[
        h('div', { class: 'look-course' }, h('button', { class: 'btn look-back', type: 'button', onclick: back }, tr('Vissza')), cover(at), h('b', null, title)),
        h('div', { class: 'look-dots', role: 'radiogroup', 'aria-label': tr('Szín') }, choices('course-colour', Covers.inksOf().map((inks, i) => {
          const dot = h('span', { class: 'look-dot' }, h('i'));
          dot.style.background = inks[0];
          dot.firstChild.style.background = inks[2];
          return [i, tr('{1}. szín', i + 1), dot];
        }), Covers.colourOf(id), (colour) => change(id, { colour }))),
        h('div', { class: 'look-arts', role: 'radiogroup', 'aria-label': tr('Rajz') }, choices('course-art', shown.map(([key, name]) => {
          const el = h('span', { class: 'cover' });
          el.append(Covers.picture(key, ink));
          const used = taken.has(Covers.printOf(key));
          return [key, used ? tr('{1}, már egy másik kurzusodon van', name) : name, el, used ? 'is-taken' : ''];
        }), art, (key) => change(id, { art: key }))),
        taken.size ? h('p', { class: 'fine' }, tr('A halvány rajzok már egy másik kurzusodon vannak.')) : null,
        state.courseStyles[id] && ('art' in state.courseStyles[id] || 'colour' in state.courseStyles[id]) ? h('button', { class: 'btn', type: 'button', onclick: () => change(id, null) }, tr('Vissza az eredetire')) : null].filter(Boolean));
      if (held?.name) root.querySelector(`input[name="${held.name}"]:checked`)?.focus({ preventScroll: true });
    }
    draw();
    redrawn.push(draw);
    return root;
  }

  apply();
  Themes.watchSystem(() => { if (state.themeAuto) apply(); });

  return { build, theme: () => Themes.current(state).theme, courses, know, useSite, courseName, renameCourse, apply, isOriginal, logo, barOf, paperOf };
})();

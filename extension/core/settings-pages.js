// ==========================================================================
// BetterMoodle - What stands in the settings
// One entry for every chapter: { id, group, title, desc, art, groups(state, win) }
// groups gives [{ title, note, items }] or [{ title, note, node(), words }].
// ==========================================================================
'use strict';

(() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon, logo, LOGOS } = BetterMoodleUI;
  const Themes = BetterMoodleThemes;
  const Covers = BetterMoodleCovers;
  const { pages, parts: { button, iconButton, note, cover, row, rows, gallery } } = BetterMoodleSettings;
  const win = () => BetterMoodleSettings.window;
  const state = () => win().host.state();
  const themeNow = (s) => Themes.current(s);
  const Names = BetterMoodleNames;
  const field = (title, control, desc) => h('label', { class: 'bms-field' }, h('b', null, title), desc ? h('span', null, desc) : null, control);

  // ---- Sharing -----------------------------------------------------------------------------------
  async function copy(text, said = tr('Kód a vágólapon')) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = h('textarea', { value: text, style: { position: 'fixed', opacity: 0 } });
      win().el.append(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    win().toast(said, 'copy');
  }
  function saveFile(name, text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    h('a', { href: url, download: name }).click(); // never in the page, which could read the file through it
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }
  const fileName = (name, kind) => `${String(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || kind}.bettermoodle-${kind}.json`;

  async function share(kind, name, data) {
    const code = await Themes.encode(kind, data);
    win().sub(name, () => h('div', { class: 'bms-fields' },
      note(tr('Küldd el ezt a kódot. Aki megkapja, a beállítások „Mentés és megosztás” lapján illesztheti be.')),
      h('textarea', { class: 'bms-area', readonly: true, 'aria-label': tr('Megosztható kód'), onfocus: (e) => e.target.select(), value: code }),
      h('div', { class: 'bms-actions' }, button(tr('Kód másolása'), () => copy(code), { main: true, icon: 'copy' }), button(tr('Mentés fájlba'), () => saveFile(fileName(name, kind), JSON.stringify({ kind, ...data }, null, 2)), { icon: 'download' }))));
  }

  /** The code of a plugin. In a file of ours it stands within the JSON. */
  const isPlugin = (text) => !/^\s*\{/.test(text) && /@bettermoodle\s*\{/.test(text);

  /** Reads a code or a file and shows what is in it before anything changes. */
  function receive(start = '') {
    win().sub(tr('Beillesztés'), () => {
      const area = h('textarea', { class: 'bms-area', placeholder: 'BM1-…', spellcheck: 'false', 'aria-label': tr('Kapott kód'), value: start });
      const result = h('div');
      const read = async (text) => {
        if (isPlugin(text)) { BetterMoodleSettings.installPlugin(text); return; }
        try {
          const data = await Themes.decode(text);
          result.replaceChildren(received(data));
        } catch (err) {
          result.replaceChildren(h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), h('span', null, err.message)));
        }
      };
      const file = h('input', { type: 'file', accept: '.json,.js,application/json,text/javascript,text/plain', hidden: true, onchange: async () => {
        const [chosen] = file.files;
        if (!chosen) return;
        file.value = ''; // the same file can be chosen again
        read(chosen.size > Themes.MAX_FILE ? `{${' '.repeat(Themes.MAX_FILE)}` : await chosen.text());
      } });
      if (start) read(start);
      return h('div', { class: 'bms-fields' }, note(tr('Téma, borítócsomag, kiegészítő vagy teljes beállítás is lehet. Először megmutatjuk, mi van benne.')), area,
        h('div', { class: 'bms-actions' }, button(tr('Megnézem'), () => read(area.value), { main: true }), button(tr('Fájl megnyitása'), () => file.click(), { icon: 'folder' }), file), result);
    });
  }

  function received(data) {
    if (data.kind === 'theme') {
      const theme = Themes.cleanTheme(data.theme);
      if (!theme) return h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), tr('Ebből a témából hiányoznak a színek.'));
      return h('section', { class: 'bms-group' }, h('h3', null, theme.name), theme.author ? note(tr('Készítette: {1}', theme.author)) : null, sample(Themes.tokensOf(theme)),
        h('div', { class: 'bms-actions' }, button(tr('Hozzáadás és bekapcsolás'), () => { addTheme({ ...theme, id: Themes.newId('sajat') }); win().show('temak'); win().toast(tr('Téma hozzáadva'), 'palette'); }, { main: true, icon: 'plus' })));
    }
    if (data.kind === 'covers') {
      const pack = cleanPack(data.pack);
      if (!pack) return h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), tr('Ebben a csomagban nincs használható rajz vagy szín.'));
      const drawings = Object.keys(pack.art || {}).length;
      return h('section', { class: 'bms-group' }, h('h3', null, pack.name), note([pack.author ? tr('Készítette: {1}.', pack.author) : '', pack.inks ? tr('Saját színek.') : '', drawings ? tr('{1} új rajz.', drawings) : ''].filter(Boolean).join(' ')),
        packShelf(pack),
        h('div', { class: 'bms-actions' }, button(tr('Hozzáadás és bekapcsolás'), () => { addPack({ ...pack, id: Themes.newId('csomag') }); win().show('boritok'); win().toast(tr('Borítócsomag hozzáadva'), 'book'); }, { main: true, icon: 'plus' })));
    }
    if (data.kind === 'setup') return receivedSetup(data);
    if (data.kind === 'plugin') { queueMicrotask(() => BetterMoodleSettings.installPlugin(String(data.code || ''))); return h('span'); }
    return h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), tr('Ezt a fajta kódot ez a változat nem ismeri.'));
  }

  /** A pack from somebody else, checked. */
  function cleanPack(raw) {
    const pack = Covers.cleanPack(raw);
    if (pack && !Themes.plain(raw.name, 40)) pack.name = tr('Névtelen csomag');
    return pack;
  }

  function receivedSetup(data) {
    const settings = BetterMoodleState.cleanSettings(data.settings);
    const themes = (Array.isArray(data.themes) ? data.themes : []).slice(0, 40).map(Themes.cleanTheme).filter(Boolean);
    const packs = (Array.isArray(data.packs) ? data.packs : []).slice(0, 20).map(cleanPack).filter(Boolean);
    // A backup says whose courses they are. One from an older version or from the apps does not: then they are for the Moodle that is open.
    const moodles = cleanMoodles(data.byMoodle ?? { '': { courseStyles: data.courses, pinnedCourses: data.pins } });
    const count = (key) => Object.values(moodles).reduce((n, one) => n + Object.keys(one[key]).length, 0);
    const names = Names.clean(data.names);
    const plugins = BetterMoodleSettings.cleanPluginStates(data.plugins);
    // From a backup: what was written in the plugins, and the ones from other people. Those arrive switched off.
    const kept = Object.entries(data.pluginData && typeof data.pluginData === 'object' ? data.pluginData : {}).filter(([id, value]) => BetterMoodlePlugins.fitsPlugin(id, value));
    const activity = cleanActivity(data.activity);
    const others = (Array.isArray(data.userPlugins) ? data.userPlugins : []).slice(0, 50).map((code) => [BetterMoodlePlugins.tryRead(code)?.id, code]).filter(([id]) => id && !state().userPlugins.some((p) => p.id === id));
    // Theirs only goes to them, and they run apart from the page.
    kept.push(...Object.entries(data.pluginData && typeof data.pluginData === 'object' ? data.pluginData : {}).filter(([id, value]) => value && typeof value === 'object' && !Array.isArray(value) && [...others.map(([other]) => other), ...state().userPlugins.map((p) => p.id)].includes(id)));
    const picture = settings.wallpaperUrl ? new URL(settings.wallpaperUrl, 'https://x.invalid/').hostname : '';
    // A picture from this computer would hide the one that comes with the settings.
    const wallpaper = data.wallpaperData && BetterMoodleState.isData('wallpaperData', data.wallpaperData) ? data.wallpaperData : picture ? '' : null;
    const contents = [
      [Object.keys(settings).length, (n) => tr('{1} beállítás', n)], [wallpaper ? 1 : 0, (n) => tr('{1} háttérkép', n)], [themes.length, (n) => tr('{1} saját téma', n)], [packs.length, (n) => tr('{1} borítócsomag', n)],
      [count('courseStyles'), (n) => tr('{1} kurzus borítója vagy neve', n)], [Object.keys(names).length, (n) => tr('{1} rövid név', n)], [count('pinnedCourses'), (n) => tr('{1} kitűzött kurzus', n)], [Object.keys(plugins).length, (n) => tr('{1} kiegészítő beállításai', n)],
      [kept.length + (activity ? 1 : 0), (n) => tr('{1} kiegészítő adatai: jegyzetek, kártyák, jegyek', n)], [others.length, (n) => tr('{1} kiegészítő másoktól, kikapcsolva', n)]
    ].filter(([n]) => n);
    if (!contents.length) return h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), tr('Ebben nincs semmi, amit be lehetne tölteni.'));
    return h('section', { class: 'bms-group' }, h('h3', null, tr('Ez van benne')), h('ul', { class: 'bms-contents' }, contents.map(([n, say]) => h('li', null, say(n)))),
      picture ? note(tr('A háttérkép innen töltődik be: {1}', picture)) : null,
      note(tr('A betöltés felülírja a mostani beállításaidat{1}. A saját témáid és csomagjaid megmaradnak.', kept.length || activity ? tr(' és azt, amit a kiegészítőkben felírtál') : '')),
      h('div', { class: 'bms-actions' }, button(tr('Betöltés'), () => {
        const merge = (old, fresh) => [...old.filter((o) => !fresh.some((f) => f.id === o.id)), ...fresh];
        const byMoodle = { ...state().byMoodle, ...Object.fromEntries(Object.entries(moodles).map(([key, fresh]) => {
          const old = BetterMoodleState.ofMoodle(state().byMoodle, key);
          return [key, {
            courseStyles: { ...old.courseStyles, ...Object.fromEntries(Object.entries(fresh.courseStyles).map(([id, one]) => [id, { ...old.courseStyles[id], ...one }])) },
            pinnedCourses: fresh.pinnedCourses.length ? fresh.pinnedCourses : old.pinnedCourses, sameCovers: fresh.sameCovers.length ? fresh.sameCovers : old.sameCovers
          }];
        })) };
        win().set({
          ...settings, ...(wallpaper !== null && { wallpaperData: wallpaper }), customThemes: merge(state().customThemes, themes), coverPacks: merge(state().coverPacks, packs),
          ...(Object.keys(moodles).length && { byMoodle, ...BetterMoodleState.ofMoodle(byMoodle, win().host.moodle()) }), ...(Object.keys(names).length && { names: { ...state().names, ...names } }),
          ...((Object.keys(plugins).length || others.length) && { plugins: { ...state().plugins, ...plugins, ...Object.fromEntries(others.map(([id]) => [id, { on: false, unseen: true }])) } }),
          ...(others.length && { userPlugins: [...state().userPlugins, ...others.map(([id, code]) => ({ id, code }))] })
        });
        if (kept.length || activity) win().host.save({ ...Object.fromEntries(kept.map(([id, value]) => [BetterMoodlePlugins.dataKey(id), value])), ...(activity && { bm_activity: activity }) });
        win().fillToc();
        win().show('temak');
        win().toast(tr('Beállítások betöltve'), 'check');
      }, { main: true, icon: 'download' })));
  }
  /** What was done on which day, for the streak; null when there is none. */
  function cleanActivity(raw) {
    const days = Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([day, done]) => /^\d{4}-\d\d-\d\d$/.test(day) && done && typeof done === 'object').slice(-400);
    return days.length ? Object.fromEntries(days.map(([day, done]) => [day, Object.fromEntries(Object.entries(done).filter(([kind, n]) => /^[a-z]{1,20}$/.test(kind) && Number.isFinite(n)))])) : null;
  }
  const cleanIds = (raw) => (Array.isArray(raw) ? raw : []).map(String).filter((id) => /^\d{1,12}$/.test(id));
  /** What somebody gave to the courses of one Moodle. */
  const cleanMoodle = (raw) => ({
    courseStyles: cleanCourses(raw?.courseStyles), pinnedCourses: cleanIds(raw?.pinnedCourses),
    sameCovers: (Array.isArray(raw?.sameCovers) ? raw.sameCovers : []).slice(0, 100).map(cleanIds).filter((group) => group.length > 1)
  });
  /** Those of more than one. Without an address they are for the one that is open. */
  const cleanMoodles = (raw) => Object.fromEntries(Object.entries(raw && typeof raw === 'object' ? raw : {}).filter(([key]) => key.length <= 300).slice(0, 20)
    .map(([key, one]) => [key || BetterMoodleState.moodleKey(win().host.moodle()), cleanMoodle(one)]).filter(([, one]) => Object.values(one).some((what) => Object.keys(what).length)));
  function cleanCourses(raw) {
    const result = {};
    for (const [id, one] of Object.entries(raw && typeof raw === 'object' ? raw : {}).slice(0, 500)) {
      if (!/^\d{1,12}$/.test(id) || !one || typeof one !== 'object') continue;
      const course = {};
      if (typeof one.name === 'string' && one.name) course.name = Themes.plain(one.name, 80);
      if (typeof one.art === 'string' && /^[a-z]{2,20}$/.test(one.art)) course.art = one.art;
      if (Number.isInteger(one.colour) && one.colour >= 0 && one.colour < 8) course.colour = one.colour;
      if (one.hidden === true) course.hidden = true;
      if (Object.keys(course).length) result[id] = course;
    }
    return result;
  }

  // ---- Témák -------------------------------------------------------------------------------------
  const tokenStyle = (tokens) => Object.fromEntries(Object.entries(tokens));
  /** A tiny Moodle page in the colours of a theme. */
  function mini(tokens) {
    const inks = Covers.inksOf(state().coverInks);
    return h('span', { class: 'bms-mini', style: tokenStyle(tokens) },
      h('span', null, h('i', { style: { width: '72%', background: 'var(--text-primary)' } }), [3, 0, 1].map((n) => h('span', { class: 'bms-mini-book', style: { '--c': inks[n][0] } }, h('i')))),
      h('span', null, h('i', { class: 'bms-mini-title' }), h('span', { class: 'bms-mini-card' }, h('i'), h('i')), h('i', { class: 'bms-mini-btn' })));
  }
  /** The same colours at a size where they can be judged. */
  function sample(tokens) {
    return h('div', { class: 'bms-try', style: tokenStyle(tokens) },
      h('div', { style: { display: 'flex', gap: '14px', 'align-items': 'center', padding: '14px', background: 'var(--bg-surface)', 'border-radius': 'var(--ri)' } }, cover('matek', 1),
        h('div', { style: { flex: 1 } }, h('b', { style: { 'font-size': '17px' } }, tr('3. házi feladat')), h('div', { style: { color: 'var(--text-secondary)' } }, tr('Matematika')), h('div', { style: { color: 'var(--text-muted)', 'font-size': '13.5px' } }, tr('Még nincs beadva'))),
        h('div', { style: { display: 'grid', gap: '2px', 'text-align': 'right', 'font-weight': 600, 'font-size': '14px' } }, h('span', { style: { color: 'var(--danger)' } }, tr('Lejárt')), h('span', { style: { color: 'var(--warning)' } }, tr('Ma')), h('span', { style: { color: 'var(--success)' } }, tr('Kész')))),
      h('div', { style: { display: 'flex', gap: '14px', 'align-items': 'center' } }, h('span', { class: 'bms-btn is-main', style: { background: 'var(--accent-fill)', 'border-color': 'var(--accent-fill)' } }, tr('Megnyitás')), h('span', { style: { color: 'var(--accent)', 'text-decoration': 'underline' } }, tr('Egy link')), h('span', { style: { padding: '6px 12px', background: 'var(--bg-hover)', 'border-radius': 'var(--ri)' } }, tr('Kijelölt sor'))));
  }

  function addTheme(theme) {
    const s = state();
    const themes = [...s.customThemes.filter((t) => t.id !== theme.id), theme];
    win().set({ customThemes: themes, theme: theme.id, themeAuto: false, customAccent: '', customBg: '' });
  }
  const chooseTheme = (id) => {
    const s = state();
    const { theme } = themeNow({ ...s, theme: id, themeAuto: false });
    // With automatic switching the choice goes to the half of the day the theme is for.
    win().set({ ...(s.themeAuto ? { [theme.dark ? 'themeDark' : 'themeLight']: id } : { theme: id }), customAccent: '', customBg: '' });
  };

  const themeChoices = (list) => list.map((theme) => ({ id: theme.id, name: Themes.nameOf(theme), show: () => mini(Themes.tokensOf(theme)), ...(theme.id.startsWith('sajat-') && { edit: () => editTheme(theme) }) }));
  const chosenTheme = (s) => (s.themeAuto ? null : s.theme);

  function editTheme(start) {
    const fresh = !state().customThemes.some((t) => t.id === start.id);
    let theme = structuredClone(start);
    const before = Object.fromEntries(['theme', 'themeAuto', 'customAccent', 'customBg', 'customThemes'].map((key) => [key, state()[key]]));
    let ownFill = !fresh && Boolean(start.fill); // a new theme only has the button colour of the one it began as
    // While it is made, the theme is on the page. After that it goes to its half of the day, if the user has two.
    const leave = () => {
      if (before.themeAuto && state().customThemes.some((t) => t.id === theme.id)) win().set({ themeAuto: true, theme: before.theme, [theme.dark ? 'themeDark' : 'themeLight']: theme.id });
    };
    const put = (live) => win().set({ customThemes: [...state().customThemes.filter((t) => t.id !== theme.id), theme], theme: theme.id, themeAuto: false, customAccent: '', customBg: '' }, live);
    put();
    win().sub(fresh ? tr('Új téma') : tr('Téma szerkesztése'), () => {
      const shown = h('div');
      const ratios = h('div', { style: { display: 'grid', gap: '6px' } });
      const show = () => {
        const tokens = Themes.tokensOf(theme);
        shown.replaceChildren(sample(tokens));
        const ratio = (label, a, b, need) => {
          const value = Themes.contrast(tokens[a], tokens[b]);
          const tone = value >= need ? 'ok' : value >= need * 0.75 ? 'warn' : 'bad';
          return h('span', { class: 'bms-ratio', 'data-tone': tone }, icon(tone === 'ok' ? 'check' : 'alert-circle', 15), `${label}: ${BetterMoodleI18n.number(value, 1)} : 1, ${tone === 'ok' ? tr('jól olvasható') : tone === 'warn' ? tr('nehezen olvasható') : tr('nem olvasható')}`);
        };
        ratios.replaceChildren(ratio(tr('Szöveg a kártyákon'), '--text-primary', '--bg-surface', 7), ratio(tr('Linkek a kártyákon'), '--accent', '--bg-surface', 4.5), ratio(tr('Gombok felirata'), '--accent-fg', '--accent-fill', 4.5));
      };
      const pick = (label, get, set, clearable) => {
        const input = h('input', { type: 'color', value: get(), 'aria-label': label, oninput: () => { set(input.value); put(true); show(); redraw(input); } });
        const reset = clearable ? h('button', { type: 'button', class: 'bms-icon-btn', title: tr('Számolja ki a BetterMoodle'), 'aria-label': `${label}: automatikus`, onclick: () => { set(undefined); put(); show(); redraw(); } }, icon('undo', 15)) : null;
        const el = h('div', { class: 'bms-colour' }, input, h('span', null, label), reset);
        el.sync = (skip) => { if (input !== skip) input.value = get(); if (reset) reset.style.visibility = clearable() ? '' : 'hidden'; };
        return el;
      };
      const tokensNow = () => Themes.tokensOf(theme);
      const own = (key) => (value) => { if (value) theme[key] = value; else delete theme[key]; if (key === 'bg') theme.dark = Themes.luminance(theme.bg) < 0.25; };
      const main = [
        pick(tr('Háttér'), () => theme.bg, own('bg')), pick(tr('Kiemelés'), () => theme.accent, (v) => { theme.accent = v; if (!ownFill) delete theme.fill; }),
        pick(tr('Kártyák'), () => tokensNow()['--bg-surface'], own('surface'), () => theme.surface), pick(tr('Szöveg'), () => tokensNow()['--text-primary'], own('text'), () => theme.text),
        pick(tr('Gombok'), () => tokensNow()['--accent-fill'], (v) => { ownFill = Boolean(v); own('fill')(v); }, () => theme.fill)
      ];
      const all = Themes.TOKENS.filter((t) => !['--bg-canvas'].includes(t)).map((token) => pick(tr(Themes.TOKEN_NAMES[token]), () => (Themes.isHex(tokensNow()[token]) ? tokensNow()[token] : '#888888'), (value) => {
        theme.tokens = { ...theme.tokens };
        if (value) theme.tokens[token] = value; else delete theme.tokens[token];
        if (!Object.keys(theme.tokens).length) delete theme.tokens;
      }, () => theme.tokens?.[token]));
      const redraw = (skip) => [...main, ...all].forEach((el) => el.sync(skip));
      const dark = h('div', { class: 'bms-segment', role: 'group', 'aria-label': tr('Alap') }, [[true, tr('Sötét')], [false, tr('Világos')]].map(([value, label]) => h('button', { type: 'button', 'aria-pressed': String(theme.dark === value), onclick: (e) => {
        if (theme.dark === value) return;
        const { accent, name, author, id } = theme;
        theme = { id, name, author, dark: value, accent, bg: value ? Themes.mix('#0b0b0e', accent, 0.05) : Themes.mix('#f4f4f6', accent, 0.06) };
        e.target.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === e.target)));
        put(); show(); redraw();
      } }, label)));
      queueMicrotask(redraw);
      show();
      const name = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: 40, value: theme.name, onchange: () => { theme.name = Themes.plain(name.value, 40) || tr('Névtelen téma'); name.value = theme.name; put(); } });
      const author = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: 40, value: theme.author || '', placeholder: tr('Elhagyható'), onchange: () => { theme.author = Themes.plain(author.value, 40); put(); } });
      return [
        shown,
        h('div', { class: 'bms-fields' },
          h('div', { class: 'bms-pair' }, field(tr('Név'), name), field(tr('Készítette'), author)),
          h('div', { class: 'bms-field' }, h('b', null, tr('Alap')), h('div', null, dark)),
          h('div', { class: 'bms-field' }, h('b', null, tr('Fő színek')), h('span', null, tr('Elég a háttér és a kiemelés, a többit ezekhez számoljuk.')), h('div', { class: 'bms-colours' }, main)),
          ratios,
          h('details', { class: 'bms-field' }, h('summary', { style: { cursor: 'pointer', 'font-weight': 600, padding: '4px 0 10px' } }, tr('Minden szín egyenként')), h('div', { class: 'bms-colours' }, all))),
        h('div', { class: 'bms-actions', style: { 'margin-top': '26px' } },
          button(tr('Kész'), () => { win().flush(); win().show('temak'); }, { main: true, icon: 'check' }),
          button(tr('Megosztás'), () => share('theme', theme.name, { theme: { ...theme, id: undefined } }), { icon: 'share' }),
          fresh ? button(tr('Elvetés'), () => { win().set(before); win().show('temak'); }) : button(tr('Törlés'), () => {
            const s = state();
            const keep = (id, other) => (id === theme.id ? other : id);
            win().set({ customThemes: s.customThemes.filter((t) => t.id !== theme.id), theme: keep(before.theme, theme.dark ? 'midnight' : 'light'), themeAuto: before.themeAuto, themeLight: keep(s.themeLight, 'light'), themeDark: keep(s.themeDark, 'midnight') });
            win().show('temak');
            win().toast(tr('Téma törölve'), 'trash');
          }, { danger: true, icon: 'trash' }))
      ];
    }, { back: tr('Témák'), leave });
  }
  /** A new theme that starts from what is on the screen now. */
  function newTheme() {
    const { theme, tokens } = themeNow(state());
    const flat = (token) => (Themes.isHex(tokens[token]) ? tokens[token] : undefined);
    editTheme(Themes.cleanTheme({ id: Themes.newId('sajat'), name: tr('{1} másolata', Themes.nameOf(theme)), dark: theme.dark, bg: tokens['--bg-canvas'], surface: flat('--bg-surface'), text: flat('--text-primary'), accent: tokens['--accent'], fill: tokens['--accent-fill'] }));
  }

  const themeOptions = (dark) => (s) => [...Themes.THEMES, ...s.customThemes].filter((t) => t.dark === dark).map((t) => [t.id, Themes.nameOf(t)]);

  pages.push({
    id: 'temak', group: tr('Kinézet'), title: tr('Témák'), art: 'temak', desc: tr('A Moodle színei. Válassz egyet, vagy készíts sajátot, és küldd el másoknak.'),
    groups: (s) => [
      { title: tr('Téma'), words: tr('szín sötét világos mód kód megosztás új'), node: () => {
        const dark = Themes.THEMES.filter((t) => t.dark);
        const light = Themes.THEMES.filter((t) => !t.dark);
        const pressed = (which) => (now) => (now.themeAuto ? now[which] : chosenTheme(now));
        return [
          s.customThemes.length ? [h('h4', null, tr('Saját témáid')), gallery(themeChoices(s.customThemes), chosenTheme, chooseTheme, tr('Saját témák'))] : null,
          h('h4', null, tr('Sötét')), gallery(themeChoices(dark), pressed('themeDark'), chooseTheme, tr('Sötét témák')),
          h('h4', null, tr('Világos')), gallery(themeChoices(light), pressed('themeLight'), chooseTheme, tr('Világos témák')),
          h('div', { class: 'bms-actions', style: { 'margin-top': '20px' } }, button(tr('Új téma'), newTheme, { main: true, icon: 'plus' }), button(tr('Kapott kód beillesztése'), () => receive(), { icon: 'download' }))
        ].flat();
      } },
      { title: tr('Nappal és este'), items: [
        { key: 'themeAuto', type: 'switch', title: tr('Igazodjon a rendszerhez'), desc: tr('Ha a géped világosról sötétre vált, a Moodle is vált.'), words: tr('automatikus éjszakai') },
        { key: 'themeLight', type: 'pick', title: tr('Nappali téma'), options: themeOptions(false), when: (now) => now.themeAuto },
        { key: 'themeDark', type: 'pick', title: tr('Esti téma'), options: themeOptions(true), when: (now) => now.themeAuto }
      ] },
      { title: tr('Egy-egy szín átírása'), note: tr('A választott téma többi színe marad.'), items: [
        { key: 'customAccent', type: 'colour', title: tr('Kiemelő szín'), desc: tr('Linkek, gombok és kijelölések.'), standard: (now) => themeNow({ ...now, customAccent: '' }).tokens['--accent'] },
        { key: 'customBg', type: 'colour', title: tr('Háttérszín'), standard: (now) => themeNow({ ...now, customBg: '' }).tokens['--bg-canvas'] },
        { type: 'button', title: tr('Mentés saját témaként'), label: tr('Mentés'), when: (now) => now.customAccent || now.customBg, run: newTheme }
      ] },
      { title: tr('A bővítmény ablakai'), items: [
        { key: 'uiScheme', type: 'segment', title: tr('Felugró ablak és oldalpanel'), desc: tr('Milyen színűek legyenek a böngésző saját ablakaiban.'), options: [['theme', tr('Mint a téma')], ['auto', tr('Rendszer')], ['dark', tr('Sötét')], ['light', tr('Világos')]], tall: true }
      ] }
    ]
  });

  // ---- Borítók -----------------------------------------------------------------------------------
  const SHOWN = ['matek', 'informatika', 'biologia'];
  function addPack(pack) {
    win().set({ coverPacks: [...state().coverPacks.filter((p) => p.id !== pack.id), pack], coverStyle: pack.art || pack.style !== 'sik' ? pack.id : state().coverStyle, ...(pack.inks && { coverInks: pack.id }) });
  }
  const shelf = (style, inks, art = SHOWN, set) => h('span', { class: 'bms-shelf' }, art.map((key, i) => cover(key, [1, 3, 4][i], { style, inks, set })));
  function packShelf(pack) {
    // Not added yet, so the pictures are drawn with it as if it were.
    Covers.use({ ...state(), coverPacks: [...state().coverPacks, pack] });
    const own = Object.keys(pack.art || {});
    const el = h('div', { class: 'bms-show', style: { height: '150px' } }, h('span', { class: 'bms-shelf' }, [...own, ...SHOWN, 'tortenelem', 'nyelv', 'kemia'].slice(0, 6).map((key, i) => cover(key, i, { style: pack.id, inks: pack.inks || undefined }))));
    Covers.use(state());
    return el;
  }
  const spines = (inks) => h('span', { class: 'bms-spines' }, inks.map(([ground, , main, , dark], i) => h('span', { style: { '--g': ground, '--m': main, '--d': dark, height: `${[88, 100, 80, 94, 84, 97, 78, 91][i]}%` } })));

  function editPack(start) {
    const pack = structuredClone(start);
    const fresh = !state().coverPacks.some((p) => p.id === pack.id);
    const before = { coverPacks: state().coverPacks, coverStyle: state().coverStyle, coverInks: state().coverInks };
    const light = (hex, dark) => [Themes.mix(hex, dark, 0.13), Themes.mix(hex, '#ffffff', 0.9)];
    const put = (live) => win().set({ coverPacks: [...state().coverPacks.filter((p) => p.id !== pack.id), pack], coverInks: pack.id, coverStyle: pack.id }, live);
    put();
    win().sub(fresh ? tr('Új borítócsomag') : tr('Borítócsomag'), () => {
      const shown = h('div', { class: 'bms-list bms-books' });
      const names = [tr('Matek'), tr('Magyar'), tr('Angol'), tr('Töri'), tr('Kémia'), tr('Fizika'), tr('Info'), tr('Ének')];
      const art = ['matek', 'magyar', 'nyelv', 'tortenelem', 'kemia', 'fizika', 'informatika', 'zene'];
      const show = () => shown.replaceChildren(...art.map((key, i) => cover(key, i, { style: pack.id, inks: pack.inks, name: names[i] })));
      const column = (i) => [tr('Papír'), tr('Fő szín'), tr('Sötét')].map((label, n) => {
        const at = [0, 2, 4][n];
        const input = h('input', { type: 'color', value: pack.inks[i][at], 'aria-label': tr('{1}. borító, {2}', i + 1, label), title: label, oninput: () => {
          const row5 = [...pack.inks[i]];
          row5[at] = input.value;
          [row5[1], row5[3]] = light(row5[0], row5[4]);
          pack.inks[i] = row5;
          put(true);
          show();
        } });
        return input;
      });
      queueMicrotask(show);
      const name = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: 40, value: pack.name, onchange: () => { pack.name = Themes.plain(name.value, 40) || tr('Névtelen csomag'); name.value = pack.name; put(); } });
      const author = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: 40, value: pack.author || '', placeholder: tr('Elhagyható'), onchange: () => { pack.author = Themes.plain(author.value, 40); put(); } });
      const style = h('select', { onchange: () => { pack.style = style.value; put(); show(); } }, Covers.STYLES.map(([id, label]) => h('option', { value: id }, tr(label))));
      style.value = pack.style;
      return [shown, h('div', { class: 'bms-fields' },
        h('div', { class: 'bms-pair' }, field(tr('Név'), name), field(tr('Készítette'), author), field(tr('Rajzstílus'), style)),
        h('div', { class: 'bms-field' }, h('b', null, tr('A nyolc borító színei')), h('span', null, tr('Fentről lefelé: a papír, a rajz fő színe és a sötét vonalak.')),
          h('div', { class: 'bms-inks' }, pack.inks.map((_, i) => h('div', null, column(i))))),
        Object.keys(pack.art || {}).length ? note(tr('{1} saját rajz van benne.', Object.keys(pack.art).length)) : null),
      h('div', { class: 'bms-actions', style: { 'margin-top': '26px' } },
        button(tr('Kész'), () => { win().flush(); win().show('boritok'); }, { main: true, icon: 'check' }),
        button(tr('Megosztás'), () => share('covers', pack.name, { pack: { ...pack, id: undefined } }), { icon: 'share' }),
        fresh ? button(tr('Elvetés'), () => { win().set(before); win().show('boritok'); }) : button(tr('Törlés'), () => {
          win().set({ coverPacks: state().coverPacks.filter((p) => p.id !== pack.id), coverStyle: before.coverStyle === pack.id ? 'sik' : before.coverStyle, coverInks: before.coverInks === pack.id ? 'tankonyv' : before.coverInks });
          win().show('boritok');
          win().toast(tr('Csomag törölve'), 'trash');
        }, { danger: true, icon: 'trash' }))];
    }, { back: tr('Borítók') });
  }

  const courseOf = (id) => state().courseStyles[id] || {};
  function setCourse(id, patch) {
    const course = Object.fromEntries(Object.entries({ ...courseOf(id), ...patch }).filter(([, value]) => value !== undefined && value !== '' && value !== false));
    const all = { ...state().courseStyles };
    if (Object.keys(course).length) all[id] = course; else delete all[id];
    win().set({ courseStyles: all });
  }
  const courseCover = (id, title) => h('span', { class: 'bms-cover' }, Covers.draw(id, title));
  /** The courses that show a cover, for finding the same picture on two of them. */
  const shownCourses = () => win().host.courses().filter(({ id }) => !courseOf(id).hidden);
  const nameOf = ({ id, title }) => courseOf(id).name || title;

  /** Courses with the same picture on their covers, one group after the other. */
  function sameCovers() {
    win().sub(tr('Egyforma borítók'), () => {
      const groups = Covers.twins(shownCourses());
      if (!groups.length) return [h('p', { class: 'bms-note' }, tr('Minden kurzusod borítóján más a rajz.')), h('div', { class: 'bms-actions' }, button(tr('Kész'), () => win().show('boritok'), { main: true, icon: 'check' }))];
      const accepted = Covers.twins(shownCourses(), state().sameCovers).length === 0;
      return [
        h('p', { class: 'bms-note' }, tr('Ezeken a kurzusokon ugyanaz a rajz van. Válassz némelyiknek másikat, vagy hagyd őket így.')),
        ...groups.map((group) => h('div', { class: 'bms-list', style: { 'margin-top': '18px' } }, group.map((c) => h('div', { class: 'bms-item' }, courseCover(c.id, c.title), h('span', { class: 'bms-row-text' }, h('b', null, nameOf(c))),
          button(tr('Másik rajz'), () => editCourse(c, sameCovers), { small: true, 'aria-label': tr('{1}: másik rajz', nameOf(c)) }))))),
        accepted ? null : h('div', { class: 'bms-actions', style: { 'margin-top': '26px' } }, button(tr('Maradjanak így'), () => {
          win().set({ sameCovers: [...state().sameCovers, ...groups.map((group) => group.map(({ id }) => String(id)))] });
          win().show('boritok');
        }, { icon: 'check' }))
      ];
    }, { back: tr('Borítók') });
  }

  /** up: where the way back leads, when it is not the chapter. */
  function editCourse({ id, title }, up) {
    win().sub(title, () => {
      const own = courseOf(id);
      const others = new Map(shownCourses().filter((c) => c.id !== id).map((c) => [Covers.printOf(Covers.artOf(c.id, c.title)), nameOf(c)]));
      const shown = h('div', { style: { display: 'flex', gap: '20px', 'align-items': 'center', 'margin-top': '22px' } });
      const show = () => { const big = courseCover(id, title); big.style.width = '132px'; shown.replaceChildren(big, h('div', { class: 'bms-note' }, tr('Így látszik a kurzus lapján, és kicsiben a menüben. A tanárod és a többiek ebből semmit sem látnak.'))); };
      show();
      const name = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: 80, value: own.name || '', placeholder: title, onchange: () => { setCourse(id, { name: Themes.plain(name.value, 80) }); win().refresh(); } });
      const inks = Covers.inksOf(state().coverInks);
      return [shown, h('div', { class: 'bms-fields' },
        field(tr('Saját név'), name, tr('Például a hosszú kurzusnév helyett egy rövid.')),
        h('div', { class: 'bms-field' }, h('b', null, tr('Szín')), h('div', { class: 'bms-dots', role: 'group', 'aria-label': tr('Szín') }, inks.map(([ground, , main], i) => h('button', { type: 'button', 'aria-label': tr('{1}. szín', i + 1), 'aria-pressed': String(Covers.colourOf(id) === i), style: { '--g': ground, '--m': main }, onclick: () => { setCourse(id, { colour: i }); win().refresh(); } })))),
        h('div', { class: 'bms-field' }, h('b', null, tr('Rajz')), h('div', { class: 'bms-art', role: 'group', 'aria-label': tr('Rajz') }, [...Covers.subjects, ...Covers.others].map((key) => [key, tr(Covers.TITLES[key])]).sort((a, b) => BetterMoodleI18n.compare(a[1], b[1])).map(([key, title_]) => {
          const on = others.get(Covers.printOf(key));
          return { key, on, label: on ? tr('{1}, ezen is: {2}', title_, on) : title_ };
        }).map(({ key, on, label }) => h('button', { type: 'button', class: on ? 'is-taken' : null, title: label, 'aria-label': label, 'aria-pressed': String(Covers.artOf(id, title) === key), onclick: () => { setCourse(id, { art: key }); win().refresh(); } }, cover(key, Covers.colourOf(id))))), others.size ? h('small', null, tr('A halvány rajzok már egy másik kurzusodon vannak.')) : null),
        rows([{ type: 'switch', title: tr('Elrejtés'), desc: tr('Nem látszik a menüben és a könyvespolcon. A feladatai megmaradnak.'), get: () => Boolean(courseOf(id).hidden), set: (value) => setCourse(id, { hidden: value }) }])),
      h('div', { class: 'bms-actions', style: { 'margin-top': '26px' } }, button(tr('Kész'), () => (up ? up() : win().show('boritok')), { main: true, icon: 'check' }), Object.keys(own).length ? button(tr('Vissza az eredetire'), () => { const all = { ...state().courseStyles }; delete all[id]; win().set({ courseStyles: all }); win().refresh(); }, { icon: 'undo' }) : null)];
    }, up ? { back: tr('Egyforma borítók'), up } : { back: tr('Borítók') });
  }
  BetterMoodleSettings.sameCovers = sameCovers;

  pages.push({
    id: 'boritok', group: tr('Kinézet'), title: tr('Borítók'), art: 'boritok', desc: tr('Minden kurzusod egy tankönyv. Itt döntöd el, hogyan nézzen ki a borítójuk.'),
    groups: (s) => [
      { title: tr('Képek'), note: tr('Mi legyen a borítókon. A rajzstílus és a színek mindegyikhez választhatók, egy borítócsomag saját rajzai pedig ezek elé kerülnek.'), words: tr('borító kép állatok világűr űr bolygó formák minta tankönyv art cover'), node: () => gallery(
        BetterMoodleCoverSets.SETS.map((set) => ({ id: set.id, name: tr(set.name), show: () => shelf(s.coverStyle, undefined, ['matek', 'fizika', 'biologia'], set) })),
        (now) => now.coverSet, (id) => { win().set({ coverSet: id }); win().refresh(); }, tr('Képek')) },
      { title: tr('Rajzstílus'), words: tr('borító rajz stílus csomag art cover'), node: () => gallery([
        ...s.coverPacks.map((p) => ({ id: p.id, name: p.name, small: tr('saját'), show: () => shelf(p.id, p.inks, [...Object.keys(p.art || {}), ...SHOWN].slice(0, 3)), edit: () => editPack({ ...p, inks: p.inks || Covers.inksOf(s.coverInks) }) })),
        ...Covers.STYLES.map(([id, name]) => ({ id, name: tr(name), show: () => shelf(id) }))], (now) => now.coverStyle, (id) => { win().set({ coverStyle: id }); win().refresh(); }, tr('Rajzstílus')) },
      { title: tr('Színek'), words: tr('borító szín paletta'), node: () => gallery([
        ...s.coverPacks.filter((p) => p.inks).map((p) => ({ id: p.id, name: p.name, show: () => spines(p.inks) })),
        ...Covers.INK_SETS.map(([id, name, inks]) => ({ id, name: tr(name), show: () => spines(inks) }))], (now) => now.coverInks, (id) => { win().set({ coverInks: id }); win().refresh(); }, tr('A borítók színei')) },
      { title: tr('Borítócsomagok'), note: tr('Egy csomagban saját színek és rajzok lehetnek. Készíts egyet, vagy tölts be egyet valakitől.'), words: tr('csomag pack megosztás kód import'), node: () => h('div', { class: 'bms-actions', style: { 'margin-top': 0 } },
        button(tr('Új csomag'), () => editPack({ id: Themes.newId('csomag'), name: tr('Saját borítók'), author: '', style: Covers.STYLES.some(([id]) => id === s.coverStyle) ? s.coverStyle : 'sik', inks: structuredClone(Covers.inksOf(s.coverInks)) }), { main: true, icon: 'plus' }),
        button(tr('Kapott kód beillesztése'), () => receive(), { icon: 'download' })) },
      win() && Covers.twins(shownCourses()).length ? { title: tr('Egyforma borítók'), note: tr('Van olyan rajz, ami több kurzusodon is ott van.'), words: tr('ugyanaz azonos ismétlődő kép'), node: () => h('div', { class: 'bms-actions', style: { 'margin-top': 0 } }, button(tr('Megnézem'), sameCovers)) } : null,
      { title: tr('Kurzusaid egyenként'), note: tr('Adj egy kurzusnak másik rajzot, színt vagy rövidebb nevet.'), words: tr('kurzus becenév átnevezés elrejtés ikon'), node: () => {
        const courses = win().host.courses();
        if (!courses.length) return h('div', { class: 'bms-list bms-empty' }, tr('A kurzusaid az első Moodle-látogatásod után jelennek meg itt.'));
        return h('div', { class: 'bms-list' }, courses.map((c) => {
          const own = courseOf(c.id);
          return h('div', { class: `bms-item${own.hidden ? ' is-off' : ''}` }, courseCover(c.id, c.title), h('span', { class: 'bms-row-text' }, h('b', null, own.name || c.title), own.name || own.hidden ? h('span', null, [own.name ? c.title : '', own.hidden ? tr('elrejtve') : ''].filter(Boolean).join(', ')) : null), button(tr('Szerkesztés'), () => editCourse(c), { small: true, 'aria-label': tr('{1}: szerkesztés', own.name || c.title) }));
        }));
      } }
    ]
  });

  // ---- Betű és méret -----------------------------------------------------------------------------
  const FONT_NAMES = [['gabarito', 'Gabarito'], ['rendszer', tr('Rendszerbetű')], ['talpas', tr('Könyvbetű')], ['irogep', tr('Írógép')], ['kezirasos', tr('Kézírás')]];
  pages.push({
    id: 'betu', group: tr('Kinézet'), title: tr('Betű és méret'), art: 'magyar', desc: tr('Mekkora és milyen betűkkel írjon a Moodle.'),
    groups: () => [
      { title: tr('Betűtípus'), words: tr('font'), node: () => gallery(FONT_NAMES.map(([id, name]) => ({ id, name, show: () => h('span', { class: 'bms-centre' }, h('span', { class: 'bms-letters', style: { 'font-family': BetterMoodleUI.FONTS[id] || '"BM Gabarito", system-ui, sans-serif' } }, tr('Aáőű'))) })), (s) => s.font, (id) => win().set({ font: id }), tr('Betűtípus')) },
      { title: tr('Méret'), items: [
        { key: 'uiScale', type: 'range', step: 5, unit: '%', title: tr('Nagyítás'), desc: tr('Az egész Moodle oldal mérete.'), words: tr('zoom kicsi nagy') },
        { key: 'density', type: 'segment', title: tr('Sűrűség'), desc: tr('Kompakt módban több fér a képernyőre.'), options: [['normal', tr('Normál')], ['compact', tr('Kompakt')]] },
        { key: 'spacing', type: 'segment', title: tr('Sorköz a szövegekben'), desc: tr('A tananyagok és leírások szövegében.'), options: [['normal', tr('Normál')], ['laza', tr('Laza')]] },
        { key: 'cardRadius', type: 'range', unit: ' px', title: tr('Sarkok kerekítése'), words: tr('lekerekítés radius') }
      ] }
    ]
  });

  // ---- Háttér ------------------------------------------------------------------------------------
  const PATTERNS = [['', tr('Sima')], ['kockas', tr('Kockás füzet')], ['vonalas', tr('Vonalas füzet')], ['pontozott', tr('Pontozott')], ['pottyos', tr('Pöttyös')], ['konfetti', tr('Konfetti')]];
  async function uploadWallpaper(file) {
    if (!file) return;
    try {
      const picture = await createImageBitmap(file);
      const part = Math.min(1, 1920 / Math.max(picture.width, picture.height));
      const canvas = h('canvas', { width: Math.round(picture.width * part), height: Math.round(picture.height * part) });
      canvas.getContext('2d').drawImage(picture, 0, 0, canvas.width, canvas.height);
      win().set({ wallpaperData: canvas.toDataURL('image/jpeg', 0.82), wallpaperUrl: '' });
      win().toast(tr('Háttérkép beállítva'), 'check');
    } catch {
      win().toast(tr('Ezt a képet nem sikerült megnyitni. Próbáld JPG vagy PNG formátumban.'), 'alert-circle');
    }
  }
  pages.push({
    id: 'hatter', group: tr('Kinézet'), title: tr('Háttér'), art: 'hatter', desc: tr('Minta vagy saját kép az oldalak mögé.'),
    groups: () => [
      { title: tr('Minta'), words: tr('füzet kockás vonalas'), node: () => gallery(PATTERNS.map(([id, name]) => ({ id, name, show: () => h('span', { style: { display: 'block', height: '100%', 'background-color': 'var(--bg-canvas)', ...BetterMoodleUI.pattern(id, 80) } }) })), (s) => s.pattern, (id) => win().set({ pattern: id }), tr('Háttérminta')) },
      { items: [{ key: 'patternStrength', type: 'range', step: 5, unit: '%', title: tr('A minta erőssége'), when: (s) => s.pattern }] },
      { title: tr('Háttérkép'), items: [
        { title: tr('Kép a gépedről'), desc: tr('A kép csak ebben a böngészőben tárolódik.'), words: tr('feltöltés wallpaper'), node: () => {
          const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => uploadWallpaper(file.files[0]) });
          return h('span', { class: 'bms-row-control' }, button(tr('Kép kiválasztása'), () => file.click(), { small: true, icon: 'upload' }), file);
        } },
        { key: 'wallpaperUrl', type: 'text', title: tr('Kép az internetről'), desc: tr('A kép webcíme. A képet a böngésződ minden oldalon onnan tölti be.'), placeholder: 'https://', max: 2000, set: (value) => win().set({ wallpaperUrl: value, wallpaperData: '' }), get: (s) => s.wallpaperUrl, tall: true },
        { key: 'wallpaperDim', type: 'range', step: 2, unit: '%', title: tr('Fátyol a kép előtt'), desc: tr('Minél erősebb, annál jobban olvasható a szöveg.'), when: (s) => s.wallpaperUrl || s.wallpaperData },
        { key: 'wallpaperBlur', type: 'range', unit: ' px', title: tr('Elmosás'), when: (s) => s.wallpaperUrl || s.wallpaperData },
        { type: 'button', title: tr('Háttérkép levétele'), label: tr('Levétel'), when: (s) => s.wallpaperUrl || s.wallpaperData, run: (w) => w.set({ wallpaperUrl: '', wallpaperData: '' }) }
      ] }
    ]
  });

  // ---- Mozgás ------------------------------------------------------------------------------------
  const moves = (s) => BetterMoodleState.motionOf(s) === 'teljes';
  const MOTION = { key: 'motion', type: 'segment', options: [['rendszer', tr('Rendszer')], ['teljes', tr('Mind')], ['keves', tr('Kevés')], ['nincs', tr('Semmi')]], words: tr('animáció reduce motion') };
  pages.push({
    id: 'mozgas', group: tr('Kinézet'), title: tr('Mozgás'), art: 'mozgas', desc: tr('Animációk, és ami betöltés közben látszik.'),
    groups: () => [
      { title: tr('Animációk'), note: BetterMoodleState.systemIsStill() ? tr('A számítógépeden ki vannak kapcsolva az animációk, ezért a „Rendszer” semmit sem mozgat. A „Mind” akkor is megmutatja őket.') : '', items: [{ ...MOTION, title: tr('Mennyi mozgás legyen'), desc: tr('A „Rendszer” a számítógéped beállítását követi.') }] },
      { title: tr('Mi mozogjon'), items: [
        { key: 'themeReveal', type: 'switch', title: tr('Szétfolyó színek'), desc: tr('Ha témát váltasz, az új színek onnan terjednek szét, ahová kattintottál.'), words: tr('témaváltás'), when: moves },
        { key: 'shelfArrive', type: 'switch', title: tr('Könyvek érkezése a polcra'), desc: tr('Az irányítópult megnyitásakor a könyveid sorban a helyükre állnak.'), words: tr('könyvespolc'), when: (s) => moves(s) && s.look !== 'eredeti' && s.dashCovers },
        { key: 'bookOpen', type: 'switch', title: tr('Kinyíló könyvek'), desc: tr('A polcon kinyílik az a könyv, amelyik fölé mész.'), words: tr('könyvespolc borító'), when: (s) => moves(s) && s.look !== 'eredeti' && s.dashCovers },
        { key: 'doneStamp', type: 'switch', title: tr('Pecsét, ha valami kész'), desc: tr('Amikor egy tevékenységet késznek jelölsz.'), words: tr('teljesítés'), when: moves },
        { type: 'switch', key: 'handInPlane', title: tr('Papírrepülő beadáskor'), desc: tr('Átrepül az oldalon, ha a Moodle átvette a beadandódat.'), words: tr('feladat'), when: moves },
        { type: 'button', title: tr('Papírrepülő próbája'), label: tr('Repüljön'), when: (s) => moves(s) && s.handInPlane && Boolean(globalThis.BetterMoodleMoves), run: () => BetterMoodleMoves.plane({ colour: Covers.inksOf(state().coverInks)[0][0], line: themeNow(state()).tokens['--text-muted'] }) }
      ] },
      { title: tr('Betöltőképernyő'), items: [{ key: 'loader', type: 'switch', title: tr('Takarja el a régi Moodle-t'), desc: tr('Amíg az oldal betöltődik, ez az animáció látszik, és nem villan fel az eredeti kinézet.'), words: tr('loading töltés sáv') }] },
      { title: tr('A betöltő rajza'), words: tr('loading animáció'), node: () => gallery(BetterMoodleLoader.STYLES.map(([id, name]) => ({ id, name: tr(name), show: () => h('span', { class: 'bms-centre', style: { '--bml-text': 'var(--text-primary)', '--bml-fill': 'var(--fill)', zoom: 0.62 } }, BetterMoodleLoader.draw(id, { looping: true, still: BetterMoodleState.motionOf(state()) !== 'teljes' })) })), (s) => s.loaderStyle, (id) => win().set({ loaderStyle: id }), tr('A betöltő rajza')) }
    ]
  });

  // ---- Ikonok ------------------------------------------------------------------------------------
  pages.push({
    id: 'ikonok', group: tr('Kinézet'), title: tr('Ikonok'), art: 'ikonok', desc: tr('A BetterMoodle ikonja az eszköztáron, a böngésző lapfülén és a menüben.'),
    groups: () => [
      { title: tr('Ikon'), words: tr('logó eszköztár'), node: () => gallery(LOGOS.map(([id, name]) => ({ id, name: tr(name), show: () => h('span', { class: 'bms-centre' }, logo(id, 74)) })), (s) => s.toolbarIcon, (id) => { win().set({ toolbarIcon: id }); win().fillToc(); }, tr('Ikon')) },
      { title: tr('Hol látszódjon'), items: [
        { key: 'brandIcon', type: 'switch', title: tr('A Moodle menüjében is'), desc: tr('Kikapcsolva a menüben az egyszínű jel marad.') },
        { key: 'tabIcon', type: 'switch', title: tr('A böngésző lapfülén is'), desc: tr('Kikapcsolva a Moodle-oldalak lapfülén az iskolád ikonja marad.'), words: tr('favicon fül') },
        { key: 'brandName', type: 'text', title: tr('A menü felirata'), desc: tr('A „BetterMoodle” helyett, például a neved.'), placeholder: 'BetterMoodle', max: 24 },
        { key: 'badge', type: 'switch', title: tr('Szám az ikonon'), desc: tr('Hány feladatod határideje jár le két napon belül.'), words: tr('jelvény badge értesítés') }
      ] }
    ]
  });

  // ---- Elrendezés --------------------------------------------------------------------------------
  pages.push({
    id: 'elrendezes', group: 'Moodle', title: tr('Elrendezés'), art: 'elrendezes', desc: tr('Mi hol legyen az oldalakon.'),
    groups: () => [
      { title: tr('Menü'), items: [
        { key: 'navStyle', type: 'segment', title: tr('Helye'), options: [['sidebar', tr('Bal oldalt')], ['topbar', tr('Felül')]], words: tr('oldalsáv sidebar') },
        { key: 'sidebarWidth', type: 'range', step: 10, unit: ' px', title: tr('Szélessége'), when: (s) => s.navStyle === 'sidebar' },
        { key: 'sidebarCovers', type: 'switch', title: tr('Borítók a kurzusok mellett'), words: tr('oldalsáv') },
        { key: 'sidebarCounts', type: 'switch', title: tr('Teendők száma a kurzusok mellett'), words: tr('oldalsáv') }
      ] },
      { title: tr('Irányítópult'), items: [
        { key: 'dashCovers', type: 'switch', title: tr('Könyvespolc'), desc: tr('A kurzusaid borítói egy sorban a naptár fölött. A menüben enélkül is ott vannak.') },
        { key: 'coverLabels', type: 'switch', title: tr('Név a borítókon'), desc: tr('A polcon a könyvekre a kurzus neve is rákerül.'), when: (s) => s.dashCovers },
        { key: 'dashCalendar', type: 'switch', title: tr('Naptár') },
        { key: 'calendarView', type: 'segment', title: tr('A naptár ezzel nyíljon'), options: [['month', tr('Hónap')], ['week', tr('Hét')], ['day', tr('Nap')]], when: (s) => s.dashCalendar },
        { key: 'dashDeadlines', type: 'switch', title: tr('Határidők') }
      ] },
      { title: tr('Oldalak'), items: [
        { key: 'contentWidth', type: 'segment', title: tr('A tartalom szélessége'), desc: tr('Nagy képernyőn a keskenyebb szöveget könnyebb olvasni.'), options: [['teljes', tr('Teljes')], ['szeles', tr('Széles')], ['olvaso', tr('Keskeny')]] }
      ] },
      { title: tr('A kurzusok menüsora'), items: [
        { key: 'courseNavStyle', type: 'segment', title: tr('Mit mutasson'), options: [['auto', tr('Ahogy kifér')], ['icons', tr('Ikonok')], ['both', tr('Mindkettő')], ['text', tr('Szöveg')]] },
        { key: 'courseNavBg', type: 'colour', title: tr('Háttere'), standard: (s) => themeNow(s).tokens['--bg-surface'] }
      ] }
    ]
  });

  // ---- Nevek -------------------------------------------------------------------------------------
  /** A long name, and the field for what to show in its place. */
  function nameRow({ own, under, lead, value, save, remove }) {
    const input = h('input', { type: 'text', class: 'bms-input', maxlength: Names.SHORT, value: value || '', placeholder: tr('Rövid név'), 'aria-label': tr('{1}, rövid név', own), onchange: () => { input.value = Themes.plain(input.value, Names.SHORT); save(input.value); } });
    return h('div', { class: 'bms-item bms-name' }, lead, h('span', { class: 'bms-row-text' }, h('b', null, own), under ? h('span', null, under) : null), input, remove ? iconButton('trash', tr('Törlés: {1}', own), remove) : null);
  }
  function setName(own, short) {
    const { [own]: _, ...others } = state().names;
    win().set({ names: Names.clean({ ...others, ...(short && { [own]: short }) }) });
  }
  let askedPeople = 0; // when; Moodle has to give a page for each course
  /** The teachers of the courses. They are asked for when this is on the screen, and stay here for the next time. */
  function people() {
    const box = h('div');
    const made = new Map();
    const draw = (said) => {
      const held = box.getRootNode().activeElement;
      const list = Object.entries(state().cachedPeople).sort(([a], [b]) => BetterMoodleI18n.compare(a, b));
      const titles = new Map(win().host.courses().map((c) => [c.id, nameOf(c)]));
      for (const [own, ids] of list) if (!made.has(own)) made.set(own, nameRow({ own, under: (Array.isArray(ids) ? ids : []).map((id) => titles.get(String(id))).filter(Boolean).join(', '), value: state().names[own], save: (short) => setName(own, short) }));
      box.replaceChildren(...(list.length ? [h('div', { class: 'bms-list' }, list.map(([own]) => made.get(own)))] : said ? [h('div', { class: 'bms-list bms-empty', role: 'status' }, said)] : []));
      if (held && box.contains(held)) held.focus({ preventScroll: true });
    };
    const { findPeople } = win().host;
    if (!findPeople) draw(tr('Nyisd meg ezt a lapot a Moodle-odon, és itt lesznek a tanáraid.'));
    else if (Date.now() - askedPeople < 600_000) draw(tr('A kurzusaid leírásában nincs tanár. Lent te is felírhatod őket.'));
    else {
      draw(tr('A tanáraid keresése…'));
      askedPeople = Date.now();
      findPeople().catch(() => null).then((found) => {
        if (!found) askedPeople = 0;
        if (box.isConnected) draw(found ? tr('A kurzusaid leírásában nincs tanár. Lent te is felírhatod őket.') : tr('A Moodle most nem mondta meg, kik a tanáraid. Lent te is felírhatod őket.'));
      });
    }
    return box;
  }
  /** Everything else that has a shorter name, and a line for one more. */
  function otherNames() {
    const { names, cachedPeople } = state();
    const known = Object.entries(names).filter(([own]) => !Object.hasOwn(cachedPeople, own)).sort(([a], [b]) => BetterMoodleI18n.compare(a, b));
    const drop = (own) => { setName(own, ''); win().refresh(); };
    const own = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: Names.LONGEST, oninput: () => own.removeAttribute('aria-invalid') });
    const short = h('input', { type: 'text', class: 'bms-input is-wide', maxlength: Names.SHORT, oninput: () => short.removeAttribute('aria-invalid') });
    const said = h('p', { class: 'bms-note', role: 'status' });
    const add = (e) => {
      e.preventDefault();
      const [from, to] = [Themes.plain(own.value, Names.LONGEST), Themes.plain(short.value, Names.SHORT)];
      const wrong = from.length < 3 ? own : !to || to === from ? short : null;
      if (wrong) {
        wrong.setAttribute('aria-invalid', 'true');
        wrong.focus();
        said.textContent = wrong === own ? tr('Legalább három betű kell, különben mindenhol átírná.') : tr('Írd be, mi álljon a helyén.');
        return;
      }
      setName(from, to);
      win().refresh();
      win().toast(tr('Mostantól így látod: {1}', to), 'check');
    };
    return h('div', null,
      known.length ? h('div', { class: 'bms-list' }, known.map(([text, value]) => nameRow({ own: text, value, save: (name) => (name ? setName(text, name) : drop(text)), remove: () => drop(text) }))) : null,
      h('form', { class: 'bms-new-name', onsubmit: add }, h('div', { class: 'bms-pair' }, field(tr('Így áll a Moodle-ban'), own), field(tr('Így lásd'), short)), said, h('div', { class: 'bms-actions' }, h('button', { type: 'submit', class: 'bms-btn' }, icon('plus', 16), tr('Hozzáadás')))));
  }
  pages.push({
    id: 'nevek', group: 'Moodle', title: tr('Nevek'), art: 'nevek', desc: tr('Írj rövidebb nevet annak, ami túl hosszú. Csak te látod, a Moodle-ban nem változik semmi.'),
    groups: (s) => [
      { title: tr('A kurzusaid neve'), note: s.look === 'eredeti' ? tr('Üresen az eredeti név marad.') : tr('Üresen az eredeti név marad. A kurzus lapján a ceruzával is átírhatod.'), words: tr('átnevezés rövidítés becenév hosszú tantárgy'), node: () => {
        const courses = win().host.courses();
        if (!courses.length) return h('div', { class: 'bms-list bms-empty' }, tr('A kurzusaid az első Moodle-látogatásod után jelennek meg itt.'));
        return h('div', { class: 'bms-list' }, courses.map(({ id, title }) => nameRow({ own: title, lead: courseCover(id, title), value: courseOf(id).name, save: (name) => setCourse(id, { name: name === title ? '' : name }) })));
      } },
      { title: tr('A tanáraid neve'), words: tr('átnevezés rövidítés becenév tanár oktató'), node: people },
      { title: tr('Bármi más'), note: tr('Egy osztálytárs, egy tantárgy vagy egy hosszú feladatnév. Írd le pontosan úgy, ahogy a Moodle-ban áll, és mindenhol a rövid látszik helyette. A letöltött fájlok neve nem változik.'), words: tr('átnevezés csere szöveg feladat'), node: otherNames }
    ]
  });

  // ---- Tananyagok és feladatok -------------------------------------------------------------------
  pages.push({
    id: 'tananyag', group: 'Moodle', title: tr('Tananyagok és feladatok'), art: 'tananyag', desc: tr('Hogyan mutassa a kurzusok tartalmát és a beadandókat.'),
    groups: () => [
      { title: tr('Tananyagok'), items: [
        { key: 'autoUnwrap', type: 'switch', title: tr('Videók és mappák kibontása helyben'), desc: tr('Nem kell külön oldalt nyitni értük. A Moodle ezt megnyitásnak számolhatja.') },
        { key: 'materialButtons', type: 'switch', title: tr('Gombok a tananyagok mellett'), desc: tr('Letöltés, lejátszás és megnyitás egy kattintással.') },
        { key: 'lightbox', type: 'switch', title: tr('Képek nagyítása kattintásra') },
        { key: 'hideCompletion', type: 'switch', title: tr('Teljesítési feltételek elrejtése') }
      ] },
      { title: tr('Feladatok'), items: [
        { key: 'taskPreview', type: 'switch', title: tr('Előnézet a lista mellett'), desc: tr('A feladat leírása és fájljai megnyitás nélkül.') }
      ] }
    ]
  });

  // ---- Billentyűk --------------------------------------------------------------------------------
  const SHORTCUTS = [['palette', tr('Gyorskereső'), tr('Kurzusok, feladatok és parancsok egy helyen.')], ['settings', tr('Beállítások'), tr('Ez az ablak.')], ['original', tr('BetterMoodle ki és be'), tr('Egy pillantás az eredeti Moodle-ra.')], ['download', tr('Letöltés'), tr('Az oldal videója vagy fájlja.')]];
  const keysOf = (combo) => (combo ? combo.split('+') : ['nincs']);
  function shortcut(id) {
    const el = h('button', { type: 'button', class: 'bms-btn is-small', style: { border: 0, padding: '3px 4px' }, title: tr('Kattints, majd nyomd le az új billentyűket') });
    const show = (keys, listening) => el.replaceChildren(h('span', { class: `bms-kbd${listening ? ' is-listening' : ''}` }, keys.map((key) => h('kbd', null, key))));
    const now = () => show(keysOf(state().shortcuts[id]));
    el.addEventListener('click', () => {
      show([tr('Nyomd le…')], true);
      const stop = () => { el.removeEventListener('keydown', listen); el.removeEventListener('blur', stop); now(); };
      const listen = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') return stop();
        const combo = ['Backspace', 'Delete'].includes(e.key) ? 'nincs' : BetterMoodleUI.comboOf(e);
        if (!combo) return undefined;
        if (combo !== 'nincs' && !BetterMoodleState.isShortcut(combo)) { win().toast(tr('Legyen benne Ctrl vagy Alt is, hogy gépelés közben ne süljön el.'), 'alert-circle'); return undefined; }
        const taken = SHORTCUTS.find(([other]) => other !== id && state().shortcuts[other] === combo);
        if (taken) { win().toast(tr('Ez már foglalt: {1}.', taken[1]), 'alert-circle'); return undefined; }
        win().set({ shortcuts: { ...state().shortcuts, [id]: combo === 'nincs' ? '' : combo } });
        stop();
        return undefined;
      };
      el.addEventListener('keydown', listen);
      el.addEventListener('blur', stop);
      el.focus();
    });
    now();
    return el;
  }
  // Its title says the word in English too: whoever needs this page may not understand the rest.
  pages.push({
    id: 'nyelv', group: tr('Használat'), title: tr('Nyelv (Language)'), art: 'nyelv', desc: tr('Milyen nyelven szóljon hozzád a BetterMoodle.'),
    groups: (s) => [
      { items: [{ key: 'language', type: 'segment', title: tr('A BetterMoodle nyelve'), desc: tr('Az „Automatikus” a böngésződ nyelvét követi.'), options: [['auto', tr('Automatikus')], ...BetterMoodleI18n.LANGUAGES], words: 'language nyelv sprache english deutsch magyar' }] },
      { items: [
        ...(s.lastMoodleWwwroot ? [{ title: tr('A Moodle nyelve'), desc: tr('A Moodle saját szövegei és a tanáraid szövegei nem változnak. A Moodle nyelvét a Moodle-ban állíthatod át.'), node: () => link(tr('Megnyitás'), `${s.lastMoodleWwwroot}/user/language.php`, 'external-link') }] : []),
        { type: 'button', title: tr('Bemutató'), desc: tr('A nyelv, az iskolád címe, a kinézet, és hogy mi hol van.'), label: tr('Megnyitás'), words: tr('üdvözlő segítség bevezető'), run: (w) => { w.host.ask({ type: 'OPEN_WELCOME' }); } }
      ] }
    ]
  });

  // ---- Gyorsbillentyűk ---------------------------------------------------------------------------
  pages.push({
    id: 'billentyuk', group: tr('Használat'), title: tr('Gyorsbillentyűk'), art: 'billentyuk', desc: tr('Kattints egy kombinációra, és nyomd le helyette az újat.'),
    groups: () => [
      { items: [{ key: 'shortcutsOn', type: 'switch', title: tr('Gyorsbillentyűk használata') }] },
      { title: tr('Billentyűk'), items: SHORTCUTS.map(([id, title, desc]) => ({ title, desc, words: tr('billentyű'), when: (s) => s.shortcutsOn, node: () => shortcut(id) })) },
      { items: [{ type: 'button', title: tr('Minden billentyű az eredetire'), label: tr('Visszaállítás'), run: (w) => { w.set({ shortcuts: BetterMoodleState.DEFAULTS.shortcuts }); w.refresh(); } }] }
    ]
  });

  // ---- Kisegítő lehetőségek ----------------------------------------------------------------------
  pages.push({
    id: 'hozzaferes', group: tr('Használat'), title: tr('Kisegítő lehetőségek'), art: 'hozzaferes', desc: tr('Ha jobban kellene látni, vagy kevesebb mozgás kellene.'),
    groups: () => [
      { title: tr('Látás'), items: [
        { key: 'highContrast', type: 'switch', title: tr('Erősebb színkülönbségek'), desc: tr('Sötétebb vonalak és jól olvasható mellékszövegek bármelyik témában.'), words: tr('kontraszt') },
        { key: 'underlineLinks', type: 'switch', title: tr('Minden link aláhúzva') },
        { key: 'strongFocus', type: 'switch', title: tr('Vastag keret a kijelölt elem körül'), desc: tr('Billentyűzettel könnyebb követni, hol jársz.'), words: tr('fókusz billentyűzet') },
        { key: 'uiScale', type: 'range', step: 5, unit: '%', title: tr('Nagyítás') },
        { key: 'spacing', type: 'segment', title: tr('Sorköz a szövegekben'), options: [['normal', tr('Normál')], ['laza', tr('Laza')]] }
      ] },
      { title: tr('Mozgás'), items: [{ ...MOTION, title: tr('Animációk') }] }
    ]
  });

  // ---- Mentés és megosztás -----------------------------------------------------------------------
  const setupOf = (s, everything) => {
    const used = (list, ids) => list.filter((one) => everything || ids.includes(one.id));
    return {
      settings: BetterMoodleState.settingsOf(s, everything), themes: used(s.customThemes, [s.theme, s.themeLight, s.themeDark]), packs: used(s.coverPacks, [s.coverStyle, s.coverInks]),
      ...(everything && { courses: s.courseStyles, names: s.names, pins: s.pinnedCourses, byMoodle: s.byMoodle, plugins: BetterMoodleSettings.cleanPluginStates(s.plugins) })
    };
  };
  /** Everything, with what is written in the plugins. */
  async function backup() {
    const { all, dataKey } = BetterMoodlePlugins;
    const plugins = all(state());
    const { bm_activity: activity, ...data } = await chrome.storage.local.get([...plugins.map((p) => dataKey(p.id)), 'bm_activity']);
    const pluginData = Object.fromEntries(plugins.filter((p) => data[dataKey(p.id)]).map((p) => [p.id, data[dataKey(p.id)]]));
    saveFile('bettermoodle-mentes.json', JSON.stringify({ kind: 'setup', ...setupOf(state(), true), wallpaperData: state().wallpaperData, pluginData, activity, userPlugins: state().userPlugins.map((p) => p.code) }));
  }
  pages.push({
    id: 'mentes', group: tr('Használat'), title: tr('Mentés és megosztás'), art: 'mentes', desc: tr('Küldd el másoknak, hogy néz ki nálad, vagy vidd át egy másik gépre.'),
    groups: () => [
      { title: tr('Megosztás'), items: [
        { type: 'button', title: tr('A kinézetem kódja'), desc: tr('A színek, a borítók, a betűk és az elrendezés. A kurzusaid, a gyorsbillentyűid és a többi szokásod nincs benne.'), label: tr('Kód készítése'), words: tr('export megosztás'), run: () => share('setup', tr('BetterMoodle-kinézet'), setupOf(state(), false)) },
        { type: 'button', title: tr('Kaptam egy kódot'), desc: tr('Téma, borítócsomag, kiegészítő vagy teljes kinézet.'), label: tr('Beillesztés'), words: tr('import'), run: () => receive() }
      ] },
      { title: tr('Biztonsági mentés'), items: [
        { type: 'button', title: tr('Minden fájlba'), desc: tr('A beállításaid, és amit a kiegészítőkbe írtál: jegyzetek, kártyák, jegyek. Ezt magadnak tartsd meg.'), label: tr('Mentés'), words: tr('export beállítás'), run: backup },
        { type: 'button', title: tr('Visszatöltés fájlból'), label: tr('Megnyitás'), words: tr('import'), run: () => receive() }
      ] },
      { title: tr('Törlés'), items: [
        { type: 'button', title: tr('Letöltött adatok'), desc: tr('A kurzusaid és határidőid másolata ebben a böngészőben. A Moodle-ban nem változik semmi.'), label: tr('Törlés'), words: tr('gyorsítótár cache'), run: (w) => { w.set({ cachedCourses: [], cachedDeadlines: [], cachedPeople: {} }); w.toast(tr('Törölve'), 'trash'); } },
        { type: 'button', title: tr('Minden beállítás az eredetire'), desc: tr('A saját témáid, csomagjaid és kiegészítőid megmaradnak.'), label: tr('Visszaállítás'), danger: true, words: tr('reset alaphelyzet'), run: (w) => {
          const s = structuredClone(w.host.state());
          const all = [...BetterMoodleState.SETTINGS.filter((key) => key !== 'language'), 'wallpaperData'];
          w.set(Object.fromEntries(all.map((key) => [key, BetterMoodleState.DEFAULTS[key]])));
          w.fillToc();
          w.sub(tr('Visszaállítva'), () => [note(tr('Minden beállítás az eredeti értékén van.')), h('div', { class: 'bms-actions' }, button(tr('Mégsem'), () => { w.set(Object.fromEntries(all.map((key) => [key, s[key]]))); w.fillToc(); w.show('mentes'); }, { icon: 'undo' }))]);
        } }
      ] }
    ]
  });

  // ---- Fejlesztői beállítások --------------------------------------------------------------------
  pages.push({
    id: 'fejleszto', group: 'BetterMoodle', title: tr('Fejlesztői beállítások'), art: 'fejleszto', desc: tr('A BetterMoodle régi kinézete, és ami a kiegészítők készítéséhez kell.'),
    groups: () => [
      { title: tr('Kinézet'), items: [
        { key: 'look', type: 'segment', title: tr('Kinézet'), desc: tr('Az Eredeti a tankönyvek előtti BetterMoodle.'), options: [['tankonyv', tr('Tankönyv')], ['eredeti', tr('Eredeti')]], words: tr('design régi') },
        { key: 'overhaulMode', type: 'switch', title: tr('BetterMoodle megjelenés'), desc: tr('Kikapcsolva a Moodle saját kinézete látszik.') }
      ] },
      { title: tr('Kiegészítők készítése'), items: [
        { type: 'button', title: tr('Saját kiegészítő'), desc: tr('Egy működő példából indulsz, és rögtön látod, mit csinál.'), label: tr('Megnyitás'), words: tr('plugin kód javascript'), run: () => BetterMoodleSettings.writePlugin() },
        { title: tr('Útmutató'), desc: tr('Mit tud egy kiegészítő, és hogyan osztod meg.'), node: () => link(tr('Megnyitás'), 'https://github.com/CsPS0/BetterMoodle/blob/main/docs/plugins.md', 'external-link') }
      ] }
    ]
  });

  // ---- Névjegy -----------------------------------------------------------------------------------
  const link = (label, href, name) => h('a', { class: 'bms-btn is-small', href, target: '_blank', rel: 'noopener noreferrer' }, icon(name, 15), label);

  async function lookForUpdate() {
    const { ok, newer } = await win().host.ask({ type: 'LOOK_FOR_UPDATE' }).catch(() => ({}));
    if (!ok) win().toast(tr('Most nem sikerült megkérdezni a GitHubot. Próbáld később.'), 'alert-circle');
    else win().toast(newer ? tr('Van újabb változat.') : tr('Ez a legújabb változat.'), newer ? 'download' : 'check');
  }
  /** After the files were copied over the old ones. This closes the settings page; a Moodle page starts again. */
  async function restart() {
    const { host } = win();
    await host.ask({ type: 'RELOAD_EXTENSION' }).catch(() => {});
    if (!host.page) setTimeout(() => location.reload(), 1500);
  }
  /** What to do with a later version: shown only while there is one. */
  function newVersion() {
    const { sidebar_action: firefox } = chrome.runtime.getManifest();
    const el = h('div', { class: 'bms-newer' });
    win().follow((s) => {
      const version = BetterMoodleState.newVersion(s);
      if (el.dataset.version === version) return;
      el.dataset.version = version;
      el.hidden = !version;
      const download = (file) => link(tr('Letöltés'), `https://github.com/CsPS0/BetterMoodle/releases/latest/download/${file}`, 'download');
      el.replaceChildren(h('h4', null, tr('Új változat: {1}', version)), firefox
        ? h('div', null, note(tr('Töltsd le, és ugyanúgy töltsd be, mint a mostanit.')), h('div', { class: 'bms-actions' }, download('BetterMoodle-firefox.zip')))
        : h('ol', null,
          h('li', null, h('span', null, tr('Töltsd le a ZIP-fájlt, és csomagold ki.')), download('BetterMoodle.zip')),
          h('li', null, h('span', null, tr('Másold a fájlokat a régi mappába, a régiek helyére. Ha a mappa ugyanaz marad, a beállításaid is megmaradnak.'))),
          h('li', null, h('span', null, tr('Töltsd be újra a bővítményt.')), button(tr('Újratöltés'), restart, { small: true, icon: 'refresh' }))),
        link(tr('Mi változott?'), 'https://github.com/CsPS0/BetterMoodle/releases/latest', 'external-link'));
    });
    return el;
  }
  /** Which plugins are on belongs to it as well; those from elsewhere are only counted. */
  function report() {
    const s = state();
    const on = BetterMoodlePlugins.all(s).filter((plugin) => BetterMoodlePlugins.isOn(s, plugin));
    const others = on.filter((plugin) => !plugin.official).length;
    const plugins = [...on.filter((plugin) => plugin.official).map((plugin) => plugin.id), ...(others ? [`+${others}`] : [])].join(', ');
    return BetterMoodleReport.text({
      where: tr('bővítmény'), version: chrome.runtime.getManifest().version, theme: themeNow(s).theme, original: s.look === 'eredeti',
      more: plugins ? [tr('Kiegészítők: {1}', plugins)] : []
    });
  }
  pages.push({
    id: 'nevjegy', group: 'BetterMoodle', title: tr('Névjegy'), art: 'nevjegy', desc: tr('A BetterMoodle ingyenes és nyílt forráskódú.'),
    groups: () => {
      let version = '';
      let byHand = false;
      try {
        version = chrome.runtime.getManifest().version;
        byHand = !BetterMoodleState.updatesItself();
      } catch { /* outside the extension */ }
      return [
        byHand && win() ? { node: newVersion } : null,
        { items: [
          ...(version ? [{ title: tr('Változat'), node: () => h('span', { class: 'bms-num' }, version) }] : []),
          { title: tr('Forráskód'), desc: tr('A teljes kód a GitHubon van.'), node: () => link('GitHub', 'https://github.com/CsPS0/BetterMoodle', 'external-link') },
          { title: tr('Weboldal'), desc: tr('Letöltés, Android-alkalmazás és webalkalmazás.'), node: () => link(tr('Megnyitás'), 'https://csps0.github.io/BetterMoodle/', 'external-link') }
        ] },
        version ? { title: tr('Hibabejelentés'), words: tr('hiba bug probléma visszajelzés ötlet'), note: tr('A BetterMoodle változata, a böngésződ, a nyelv, a téma és a bekapcsolt kiegészítők kerülnek bele. A neved, az iskolád címe és a kurzusaid nem.'), items: [
          { title: tr('Hibát találtál?'), desc: tr('Félig kitöltött bejelentést nyit a GitHubon. Bárki láthatja, ezért neveket ne írj bele, és a képeken is takard ki őket.'), node: () => link(tr('Bejelentés'), BetterMoodleReport.address(report()), 'external-link') },
          { type: 'button', title: tr('Nincs GitHub-fiókod?'), desc: tr('Másold ki ugyanezt, és küldd el annak, akitől a BetterMoodle-t kaptad.'), label: tr('Másolás'), run: () => copy(report(), tr('Bejelentés a vágólapon')) }
        ] } : null,
        byHand ? { title: tr('Frissítés'), items: [
          { key: 'updateCheck', type: 'switch', title: tr('Új változat keresése'), desc: tr('Naponta egyszer megkérdezi a GitHubtól, van-e újabb. Rólad semmit nem küld el.'), words: tr('frissítés verzió') },
          { type: 'button', title: tr('Keresés most'), desc: tr('Megkérdezi, hogy van-e újabb változat.'), label: tr('Keresés'), run: lookForUpdate }
        ] } : null,
        { title: tr('Az adataid'), note: tr('A BetterMoodle a böngésződben dolgozik. Nincs saját szervere, és nem gyűjt rólad adatot: a te Moodle-oldaladdal beszél, és a GitHubtól kérdezi meg, van-e új változat.'), node: () => null }
      ];
    }
  });

  Object.assign(BetterMoodleSettings, { receive, share, copy, saveFile });
})();

// ==========================================================================
// BetterMoodle - Plugins: which there are, and reading the ones other people made
// The official ones live in plugins/official/. A plugin from someone else is one .js file with a
// description in a comment at its top; docs/plugins.md tells how to write one.
// ==========================================================================
'use strict';

// The settings and the plugins both bring this file along; the first one stays, with the code it collected.
globalThis.BetterMoodlePlugins ??= (() => {
  const { tr } = BetterMoodleI18n;
  /** Where a plugin can show something. */
  const PLACES = {
    dashboard: tr('Irányítópult'), course: tr('Kurzusoldal'), activity: tr('Feladat- és tananyagoldal'), sidebar: tr('Oldalsáv'), panel: tr('Könyvjelző az oldal szélén')
  };
  /** What a plugin has to ask for, in the words the user sees before installing it. */
  const NEEDS = {
    courses: tr('Látja a kurzusaid nevét.'),
    tasks: tr('Látja a feladataidat, a határidejüket, a leadásuk állapotát és a jegyüket.'),
    calendar: tr('Látja a Moodle-naptárad eseményeit.'),
    page: tr('Látja a megnyitott Moodle-oldal címét és szövegét.'),
    notifications: tr('Értesítést küldhet, ha engedélyezted az értesítéseket.')
  };

  const minutes = (id, title, value, min, max) => ({ id, type: 'number', title, value, min, max, unit: tr(' perc') });

  /** Every official plugin. The code is only loaded when it is switched on. */
  const OFFICIAL = [
    {
      id: 'kereso', name: tr('Gyorskereső'), art: 'kereso', on: true, places: [],
      description: tr('Egy billentyűkombinációval megnyílik, és bárhova elvisz: kurzushoz, feladathoz, tananyaghoz, beállításhoz.')
    },
    {
      id: 'teendok', name: tr('Saját teendők'), art: 'teendok', places: ['dashboard', 'panel'],
      description: tr('Amit nem a Moodle-ban adtak fel: füzet, felszerelés, szóbeli felelés. Határidővel és kurzussal.'),
      settings: [{ id: 'kesz', type: 'switch', title: tr('A kész teendők is látszanak'), value: true }]
    },
    {
      id: 'hetirend', name: tr('Heti óráim'), art: 'hetirend', places: ['dashboard', 'sidebar', 'panel'],
      description: tr('Az órarended a saját kurzusaiddal. Mutatja, melyik óra megy most, és mi jön utána.'),
      settings: [{ id: 'szombat', type: 'switch', title: tr('Szombati órák is vannak'), value: false }]
    },
    {
      id: 'fokusz', name: tr('Fókuszidő'), art: 'fokusz', places: ['panel', 'dashboard'],
      description: tr('Tanulás és szünet felváltva, visszaszámlálóval. Akkor is megy tovább, ha másik oldalra lépsz.'),
      settings: [
        minutes('tanulas', tr('Egy tanulási szakasz'), 25, 5, 90), minutes('szunet', tr('Rövid szünet'), 5, 1, 30), minutes('pihenes', tr('Hosszú szünet minden negyedik után'), 15, 5, 60),
        { id: 'magatol', type: 'switch', title: tr('A következő szakasz magától induljon'), value: false },
        { id: 'hang', type: 'switch', title: tr('Hangjelzés a szakasz végén'), value: true }
      ]
    },
    {
      id: 'zaj', name: tr('Háttérzaj'), art: 'zaj', places: ['panel'],
      description: tr('Eső, hullámok, tábortűz vagy egyenletes zúgás tanuláshoz. A hangot a géped állítja elő, nem tölt le semmit.')
    },
    {
      id: 'jegyzet', name: tr('Kurzusjegyzetek'), art: 'jegyzet', places: ['course', 'activity', 'panel'],
      description: tr('Jegyzet minden kurzushoz, ami ott vár, ahol kell. Magától ment, és fájlba is elteheted.')
    },
    {
      id: 'kartyak', name: tr('Tanulókártyák'), art: 'kartyak', places: ['panel', 'dashboard'],
      description: tr('Kérdés az egyik oldalon, válasz a másikon. Amit nem tudtál, hamarabb jön elő újra.')
    },
    {
      id: 'atlag', name: tr('Átlagszámító'), art: 'atlag', places: ['panel', 'dashboard'],
      description: tr('Beírod a jegyeidet, és kiszámolja az átlagot. Azt is, hányast kell írnod a következőre.'),
      settings: [{ id: 'hatar', type: 'number', title: tr('Ettől a törtrésztől kerekít felfelé'), desc: tr('Az iskolák többségében 50, vagyis a 3,50 már négyes.'), value: 50, min: 50, max: 80, step: 5, unit: tr(' század') }]
    },
    {
      id: 'emlekezteto', name: tr('Határidő-emlékeztető'), art: 'emlekezteto', places: [],
      description: tr('Értesítést küld, mielőtt lejár egy feladat, akkor is, ha épp nincs nyitva a Moodle.'), needs: ['tasks', 'notifications'],
      settings: [
        { id: 'elozo', type: 'switch', title: tr('Egy nappal előtte'), value: true }, { id: 'orak', type: 'number', title: tr('Ennyi órával előtte is'), value: 3, min: 1, max: 12, unit: tr(' óra') },
        { id: 'teendok', type: 'switch', title: tr('A saját teendőimre is figyelmeztessen'), value: true }
      ]
    },
    {
      id: 'visszaszamlalo', name: tr('Visszaszámláló'), art: 'visszaszamlalo', places: ['dashboard'],
      description: tr('Hány nap van még a szünetig, a vizsgáig vagy a születésnapodig.')
    },
    {
      id: 'sorozat', name: tr('Tanulási sorozat'), art: 'sorozat', places: ['dashboard'],
      description: tr('Hány napja tanulsz egyhuzamban. A leadott feladat, a kártyázás és a fókuszidő is számít.'),
      settings: [{ id: 'hetvege', type: 'switch', title: tr('A hétvégi kihagyás nem szakítja meg'), value: true }]
    },
    {
      id: 'olvaso', name: tr('Olvasómód'), art: 'olvaso', places: ['panel'],
      description: tr('A megnyitott oldal szövege nagy betűkkel, minden más nélkül. Fel is olvassa.'),
      settings: [{ id: 'tempo', type: 'number', title: tr('A felolvasás tempója'), value: 100, min: 60, max: 180, step: 10, unit: '%' }]
    },
    {
      id: 'letolto', name: tr('Kurzusletöltő'), art: 'letolto', places: ['course'],
      description: tr('Egy kurzus összes fájlja egyszerre, témák szerinti mappákba rendezve.')
    },
    {
      id: 'naptar', name: tr('Naptárba küldés'), art: 'naptar', places: ['panel'],
      description: tr('A határidőidet fájlba menti, amit a telefonod, a Google Naptár és az Outlook is beolvas.')
    }
  ].map((p) => ({ version: '', author: 'BetterMoodle', needs: [], settings: [], ...p, official: true }));

  // What each of them keeps: [x] is a list of x, '*' stands for any name. Only a damaged backup has something else.
  const KEPT = {
    teendok: { items: [{}] }, hetirend: { lessons: [{}] }, fokusz: { log: {} }, zaj: { levels: {} }, jegyzet: { notes: { '*': {} } },
    kartyak: { decks: [{ cards: [{}] }] }, atlag: { marks: { '*': [{}] }, own: [{}] }, visszaszamlalo: { events: [{}] }
  };
  function fitsShape(value, shape, outside) {
    if (Array.isArray(shape)) return Array.isArray(value) && value.every((one) => fitsShape(one, shape[0]));
    if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
    return Object.entries(shape).every(([name, inner]) => (name === '*' ? Object.values(value).every((one) => fitsShape(one, inner)) : (outside && value[name] === undefined) || fitsShape(value[name], inner)));
  }
  /** Whether an official plugin can work with this data. */
  const fitsPlugin = (id, data) => OFFICIAL.some((p) => p.id === id) && fitsShape(data, KEPT[id] || {}, true);

  // ---- Reading a plugin somebody sent --------------------------------------------------------------
  const plain = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const isId = (id) => typeof id === 'string' && /^[a-z0-9][a-z0-9-]{2,39}$/.test(id);
  const MAX = 300_000;

  function cleanSetting(raw) {
    const type = ['switch', 'number', 'choice', 'text', 'colour'].includes(raw?.type) ? raw.type : '';
    const title = plain(raw?.title, 80);
    if (!type || !title || !/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(raw.id || '')) return null;
    const setting = { id: raw.id, type, title, desc: plain(raw.desc, 200) };
    if (type === 'switch') setting.value = raw.value === true;
    if (type === 'text') setting.value = plain(raw.value, 200);
    if (type === 'colour') setting.value = /^#[0-9a-f]{6}$/i.test(raw.value) ? raw.value : '#2563eb';
    if (type === 'number') {
      const number = (value, other) => (Number.isFinite(value) ? value : other);
      setting.min = number(raw.min, 0);
      setting.max = Math.max(setting.min + 1, number(raw.max, 100));
      setting.step = Math.max(0.01, number(raw.step, 1));
      setting.value = Math.min(setting.max, Math.max(setting.min, number(raw.value, setting.min)));
      setting.unit = String(raw.unit ?? '').slice(0, 12);
    }
    if (type === 'choice') {
      setting.options = (Array.isArray(raw.options) ? raw.options : []).slice(0, 30).map((o) => (Array.isArray(o) ? [plain(o[0], 60), plain(o[1] ?? o[0], 60)] : [plain(o, 60), plain(o, 60)])).filter(([v]) => v);
      if (setting.options.length < 2) return null;
      setting.value = setting.options.some(([v]) => v === raw.value) ? raw.value : setting.options[0][0];
    }
    return setting;
  }

  /** A drawing of the plugin's own: [[ink, path, line width], ...] in the 100 x 132 box of the covers. */
  function cleanArt(raw) {
    if (typeof raw === 'string') return BetterMoodleCovers.known(raw) ? raw : 'kiegeszitok';
    const shapes = BetterMoodleCovers.cleanShapes(raw);
    return shapes.length ? shapes : 'kiegeszitok';
  }

  /**
   * The description at the top of a plugin's code. Throws with a sentence for the user when it cannot be used.
   * @param {string} code
   */
  function read(code) {
    const text = String(code || '');
    if (!text.trim()) throw new Error(tr('Ez a kiegészítő üres.'));
    if (text.length > MAX) throw new Error(tr('Ez a kiegészítő túl nagy. Legfeljebb 300 ezer karakter lehet.'));
    const found = /\/\*\s*@bettermoodle\s*(\{[\s\S]*?\})\s*\*\//.exec(text);
    if (!found) throw new Error(tr('Ez nem BetterMoodle-kiegészítő: hiányzik az elejéről a leírása.'));
    let raw;
    try {
      raw = JSON.parse(found[1]);
    } catch (err) {
      throw new Error(tr('Hibás a kiegészítő leírása: {1}', err.message));
    }
    if (!isId(raw.id)) throw new Error(tr('A kiegészítő azonosítója (id) 3–40 kisbetűből, számból és kötőjelből állhat.'));
    if (OFFICIAL.some((p) => p.id === raw.id)) throw new Error(tr('A(z) „{1}” azonosító egy hivatalos kiegészítőé.', raw.id));
    const name = plain(raw.name, 40);
    if (!name) throw new Error(tr('A kiegészítőnek nincs neve.'));
    return {
      id: raw.id, name, version: plain(raw.version, 20), author: plain(raw.author, 40), description: plain(raw.description, 200),
      art: cleanArt(raw.art), official: false,
      needs: Object.keys(NEEDS).filter((need) => Array.isArray(raw.needs) && raw.needs.includes(need)),
      places: Object.keys(PLACES).filter((place) => Array.isArray(raw.places) && raw.places.includes(place)),
      settings: (Array.isArray(raw.settings) ? raw.settings : []).slice(0, 30).map(cleanSetting).filter(Boolean)
    };
  }

  /** The same, or null. */
  function tryRead(code) {
    try {
      return read(code);
    } catch {
      return null;
    }
  }

  // ---- What the user chose -------------------------------------------------------------------------
  /** Community plugins run in a sandbox that Firefox does not have. */
  const canSandbox = () => Boolean(globalThis.chrome?.runtime?.getManifest?.().sandbox);

  /** Every plugin there is in this browser, official ones first, in the order the user gave them. */
  function all(state) {
    const own = (state.userPlugins || []).map((p) => tryRead(p?.code)).filter(Boolean);
    return [...OFFICIAL, ...own];
  }
  const isOn = (state, plugin) => Boolean(state.plugins?.[plugin.id]?.on ?? plugin.on) && (plugin.official || canSandbox());
  const inOrder = (state, plugins) => [...plugins].sort((a, b) => (state.plugins?.[a.id]?.at ?? 1000) - (state.plugins?.[b.id]?.at ?? 1000));
  const isShown = (state, plugin, place) => !(state.plugins?.[plugin.id]?.hide || []).includes(place);

  const fitsSetting = (s, value) => {
    if (s.type === 'switch') return typeof value === 'boolean';
    if (s.type === 'number') return Number.isFinite(value) && value >= s.min && value <= s.max;
    if (s.type === 'choice') return s.options.some(([v]) => v === value);
    if (s.type === 'colour') return /^#[0-9a-f]{6}$/i.test(value);
    return typeof value === 'string' && value.length <= 200;
  };
  /** The settings of a plugin with the defaults in place of what is missing. */
  const settingsOf = (state, plugin) => Object.fromEntries(plugin.settings.map((s) => {
    const value = state.plugins?.[plugin.id]?.settings?.[s.id];
    return [s.id, fitsSetting(s, value) ? value : s.value];
  }));

  /**
   * The plugin part of a setup somebody sent. Official plugins may be switched on by it; a plugin from
   * someone else never is, because that needs the user's own yes to its permissions.
   */
  function cleanStates(raw) {
    const result = {};
    for (const plugin of OFFICIAL) {
      const given = raw?.[plugin.id];
      if (!given || typeof given !== 'object') continue;
      const one = {};
      if (typeof given.on === 'boolean') one.on = given.on;
      if (Number.isFinite(given.at)) one.at = given.at;
      if (Array.isArray(given.hide)) one.hide = given.hide.filter((place) => Object.hasOwn(PLACES, place));
      const settings = Object.fromEntries(plugin.settings.filter((s) => fitsSetting(s, given.settings?.[s.id])).map((s) => [s.id, given.settings[s.id]]));
      if (Object.keys(settings).length) one.settings = settings;
      if (Object.keys(one).length) result[plugin.id] = one;
    }
    return result;
  }

  const dataKey = (id) => `bm_plugin:${id}`;
  /** Everything that is kept for a plugin. Several of them write what was done on a day; the streak shows it. */
  const keysOf = (id) => (id === 'sorozat' ? [dataKey(id), 'bm_activity'] : [dataKey(id)]);

  /** The colour of a plugin's book: the same everywhere, and different for neighbours. */
  function colourOf(plugin) {
    const at = OFFICIAL.findIndex((p) => p.id === plugin.id);
    return at >= 0 ? (at * 3 + 3) % 8 : [...plugin.id].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7) % 8;
  }

  /** The official plugins hand over their code here when their file is loaded. */
  const code = {};
  const define = (id, run) => { code[id] = run; };

  return { PLACES, NEEDS, OFFICIAL, fitsPlugin, read, tryRead, all, isOn, isShown, inOrder, settingsOf, fitsSetting, cleanStates, canSandbox, dataKey, keysOf, colourOf, code, define };
})();

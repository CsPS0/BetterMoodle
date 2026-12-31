// ==========================================================================
// BetterMoodle - Settings
// Every setting with its default and what it may be. The page, the popup, the side panel, the
// settings and the background script all read them from here, and a shared setup is checked here.
// ==========================================================================
'use strict';

globalThis.BetterMoodleState = (() => {
  // ---- What a setting may be ---------------------------------------------------------------------
  const flag = (value) => ({ value, ok: (v) => typeof v === 'boolean' });
  /** One of a few values; the first is the default. */
  const one = (...values) => ({ value: values[0], ok: (v) => values.includes(v) });
  const range = (value, min, max) => ({ value, min, max, ok: (v) => Number.isFinite(v) && v >= min && v <= max });
  const colour = () => ({ value: '', ok: (v) => v === '' || /^#[0-9a-f]{6}$/i.test(v) });
  const text = (value, max, pattern = /^[^\u0000-\u001f\u007f]*$/) => ({ value, ok: (v) => typeof v === 'string' && v.length <= max && pattern.test(v) });
  const id = (value) => text(value, 40, /^[a-z0-9-]*$/);
  const list = (value) => ({ value, ok: Array.isArray });
  const map = (value) => ({ value, ok: (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v) });
  /** Combinations that nobody presses while writing, or '' for none. */
  const isShortcut = (v) => v === '' || (typeof v === 'string' && /^((Ctrl|Alt|Meta)\+.{1,30}|F\d{1,2})$/.test(v));
  const shortcuts = (value) => ({ value, ok: (v) => map().ok(v) && Object.values(v).every(isShortcut) });

  /** What the user sets. These travel in a shared setup. */
  const SETTINGS = {
    language: one('auto', 'hu', 'en', 'de'), // 'auto': the browser's, see core/i18n.js
    overhaulMode: flag(true),
    look: one('tankonyv', 'eredeti'), // the look from before the textbooks is a choice in the developer settings

    theme: id('midnight'), // a built-in theme or one of customThemes
    themeAuto: flag(false), // the light and the dark theme change with the system
    themeLight: id('light'),
    themeDark: id('midnight'),
    customAccent: colour(),
    customBg: colour(),
    uiScheme: one('theme', 'auto', 'dark', 'light'), // popup, side panel and settings page; 'auto' is the system

    coverSet: id('tankonyv'), // which pictures; a set other than the first is kept in coverArt
    coverStyle: id('sik'),
    coverInks: id('tankonyv'),
    coverLabels: flag(true),

    font: one('gabarito', 'rendszer', 'talpas', 'irogep', 'kezirasos'),
    uiScale: range(100, 85, 125), // %
    cardRadius: range(12, 0, 16), // px
    density: one('normal', 'compact'),

    navStyle: one('sidebar', 'topbar'),
    sidebarWidth: range(250, 210, 330), // px
    sidebarCovers: flag(true),
    sidebarCounts: flag(true),
    contentWidth: one('teljes', 'szeles', 'olvaso'),
    dashCalendar: flag(true),
    dashDeadlines: flag(true),
    dashCovers: flag(false), // the same courses are in the menu beside it
    calendarView: one('month', 'week', 'day'),
    courseNavStyle: one('auto', 'icons', 'both', 'text'), // 'auto': words too, on a phone only for the tab that is open
    courseNavBg: colour(),

    pattern: one('', 'kockas', 'vonalas', 'pontozott', 'pottyos', 'konfetti'),
    patternStrength: range(50, 10, 100),
    wallpaperUrl: text('', 2000),
    wallpaperDim: range(84, 0, 95), // %
    wallpaperBlur: range(0, 0, 24), // px

    motion: one('rendszer', 'teljes', 'keves', 'nincs'), // motionOf() says what it comes to
    themeReveal: flag(true), // each of these only when everything may move
    shelfArrive: flag(true),
    bookOpen: flag(true),
    doneStamp: flag(true),
    handInPlane: flag(true),
    loader: flag(true),
    loaderStyle: one('lapozo', 'ceruza', 'polc', 'betujel', 'sav'),

    toolbarIcon: id('klasszikus'),
    brandIcon: flag(false), // the same icon in the menu, in place of the mark
    tabIcon: flag(true), // and on the browser tab, in place of the school's
    brandName: text('', 24),
    badge: flag(true), // number of tasks due soon on the toolbar button
    updateCheck: flag(true), // asks GitHub once a day whether there is a later version

    autoUnwrap: flag(true),
    hideCompletion: flag(false),
    materialButtons: flag(true),
    lightbox: flag(true),
    taskPreview: flag(true),

    underlineLinks: flag(false),
    strongFocus: flag(false),
    highContrast: flag(false),
    spacing: one('normal', 'laza'),

    shortcutsOn: flag(true),
    shortcuts: shortcuts({ settings: 'Alt+Shift+K', original: 'Alt+Shift+M', download: 'Alt+Shift+D', palette: 'Ctrl+K' })
  };

  /** What the user made or gathered in this browser. */
  const DATA = {
    customThemes: list([]),
    coverPacks: list([]),
    coverArt: map({}), // the pictures of coverSet, for the pages, which do not have the sets
    byMoodle: map({}), // { a Moodle: { courseStyles, pinnedCourses, sameCovers } }, see at()
    courseStyles: map({}), // { courseId: { name, art, colour, hidden } }, like the other two of the Moodle that is open
    names: map({}), // { what stands in Moodle: what to show }: teachers and anything else, see core/names.js
    wallpaperData: text('', 6_000_000, /^(data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]*)?$/),
    plugins: map({}), // { pluginId: { on, settings } }
    userPlugins: list([]), // [{ id, code }], installed by the user
    pluginSites: list([]), // the Moodles where plugins run: the first one, and those the user allowed
    pinnedCourses: list([]),
    sameCovers: list([]), // [[courseId, …], …]: courses that may have the same picture, the user said
    updateFound: text('', 20, /^[\d.]*$/), // the latest version on GitHub, see background.js
    updateLeft: text('', 20, /^[\d.]*$/), // the one that the dashboard does not speak of any more
    noticesGone: map({}), // what was taken off the list of notifications, see content/notices.js
    cachedCourses: list([]),
    cachedDeadlines: list([]),
    cachedPeople: map({}), // { name of a teacher: [courseId, …] }
    lastMoodleOrigin: text('', 300),
    lastMoodleWwwroot: text('', 300),
    lastMoodleTitle: text('', 300)
  };

  const values = (spec) => Object.fromEntries(Object.entries(spec).map(([key, { value }]) => [key, value]));
  const DEFAULTS = { ...values(SETTINGS), ...values(DATA) };

  const fits = (spec, key, value) => {
    try {
      return Boolean(spec[key]?.ok(value));
    } catch {
      return false;
    }
  };
  /** Only the settings that exist and have a value they may have. */
  const cleanSettings = (raw) => Object.fromEntries(Object.entries(raw || {}).filter(([key, value]) => fits(SETTINGS, key, value)));
  /** The same for one of the things that the user made or gathered. */
  const isData = (key, value) => fits(DATA, key, value);
  /** Everything read from the storage, with the default in place of what is missing or broken. */
  const complete = (items) => Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) => [key, fits(SETTINGS, key, items?.[key]) || fits(DATA, key, items?.[key]) ? items[key] : structuredClone(value)]));

  // ---- Whose courses -----------------------------------------------------------------------------
  // Every Moodle numbers its courses from one on, and what the user gave a course goes by that number. So these three are
  // stored for each Moodle, in `byMoodle`. In the state of a page they are those of its own Moodle.
  const OF_COURSES = ['courseStyles', 'pinnedCourses', 'sameCovers'];
  /** A Moodle in `byMoodle`. Without the protocol: a school that goes over to https is still the same one. */
  const moodleKey = (root) => String(root || '').replace(/^https?:\/\//, '');
  const ofMoodle = (byMoodle, root) => {
    const own = byMoodle?.[moodleKey(root)];
    return Object.fromEntries(OF_COURSES.map((key) => [key, isData(key, own?.[key]) ? own[key] : structuredClone(DEFAULTS[key])]));
  };

  /** A complete state for a page of the Moodle at [root]. */
  function at(state, root) {
    let { byMoodle } = state;
    // Up to 1.4 there was one of each for all Moodles. They stay with the one that was open last.
    if (!Object.keys(byMoodle).length) byMoodle = { [moodleKey(state.lastMoodleWwwroot)]: Object.fromEntries(OF_COURSES.map((key) => [key, state[key]])) };
    // What was loaded from a backup before any Moodle was open is for the first one.
    const key = moodleKey(root);
    if (key && byMoodle[''] && !byMoodle[key]) {
      const { '': first, ...others } = byMoodle;
      byMoodle = { ...others, [key]: first };
    }
    return { ...state, byMoodle, ...ofMoodle(byMoodle, root) };
  }

  /** What to store when [changed] is in such a [state] now. */
  function toStore(changed, state, root) {
    const [own, others] = [true, false].map((are) => Object.fromEntries(Object.entries(changed).filter(([key]) => OF_COURSES.includes(key) === are)));
    if (!Object.keys(own).length) return changed;
    const key = moodleKey(root);
    return { ...others, byMoodle: { ...state.byMoodle, [key]: { ...state.byMoodle[key], ...own } } };
  }

  // What a shared look is made of. How somebody works (keys, sizes, reading aids, what the pages do) stays their own.
  const LOOK = ['theme', 'themeAuto', 'themeLight', 'themeDark', 'customAccent', 'customBg', 'look', 'coverSet', 'coverStyle', 'coverInks', 'coverLabels', 'font', 'cardRadius',
    'navStyle', 'sidebarCovers', 'dashCovers', 'courseNavStyle', 'courseNavBg', 'pattern', 'patternStrength', 'wallpaperUrl', 'wallpaperDim', 'wallpaperBlur', 'loaderStyle', 'toolbarIcon', 'brandIcon', 'tabIcon'];
  /** The settings of a state that go into a code: those of the look, or every one. With the defaults, so that it looks the same everywhere. */
  const settingsOf = (state, everything) => Object.fromEntries((everything ? Object.keys(SETTINGS) : LOOK).filter((key) => key in state).map((key) => [key, state[key]]));

  /** Bounds of a number, for the sliders. */
  const bounds = (key) => SETTINGS[key];
  const clamp = (key, value) => {
    const { min, max, value: standard } = SETTINGS[key];
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : standard;
  };

  /** True when [one] is a later version than [than]: 1.10 than 1.9. */
  const isNewer = (one, than) => {
    const [a, b] = [one, than].map((version) => String(version).split('.').map(Number));
    const at = Array.from({ length: Math.max(a.length, b.length) }, (_, i) => (a[i] || 0) - (b[i] || 0)).find(Boolean);
    return at > 0;
  };
  /**
   * The browser updates a copy from a store; one from a ZIP the user updates. Chrome's store writes the address for updates into its
   * copies. Mozilla's writes nothing, but only the packages for the stores name a default language (scripts/package.mjs).
   */
  const updatesItself = () => {
    const { update_url: address, default_locale: language } = chrome.runtime.getManifest();
    return Boolean(address || language);
  };
  /** The later version that the user can get, or ''. */
  const newVersion = ({ updateCheck, updateFound }) => {
    try {
      return updateCheck && !updatesItself() && isNewer(updateFound, chrome.runtime.getManifest().version) ? updateFound : '';
    } catch { // outside the extension, or a page that is still open from before an update
      return '';
    }
  };

  /** True when the system asks programs not to move things about. */
  const systemIsStill = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** How much may move: 'teljes', 'keves' or 'nincs'. What the user chose here goes before the system. */
  const motionOf = ({ motion }) => (motion === 'rendszer' ? (systemIsStill() ? 'nincs' : 'teljes') : motion);

  return { systemIsStill, motionOf, DEFAULTS, KEYS: Object.keys(DEFAULTS), SETTINGS: Object.keys(SETTINGS), DATA: Object.keys(DATA), isShortcut, isData, cleanSettings, complete, moodleKey, ofMoodle, at, toStore, settingsOf, bounds, clamp, isNewer, updatesItself, newVersion };
})();

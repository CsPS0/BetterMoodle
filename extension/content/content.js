// ==========================================================================
// BetterMoodle - Universal Core Engine & Shadow DOM Shell
// ==========================================================================

(() => {
  'use strict';
  const { tr } = BetterMoodleI18n;
  const { textOf, pageTitle } = BetterMoodleNames;
  const { partsOfMoodle, linkOfMoodle, linkOfActivity } = BetterMoodleUI;

  if (typeof window.__mpCleanup === 'function') {
    try { window.__mpCleanup(); } catch (_) {}
  }

  // Only activate on actual Moodle instances
  function isMoodlePage() {
    try {
      if (window.M && window.M.cfg) return true;
    } catch (_) {}

    return Boolean(
      document.querySelector(
        'meta[name="keywords"][content*="moodle" i], ' +
        'body[id^="page-"][class*="path-"], ' +
        'body.pagelayout-login, ' +
        'form#login[action*="/login/index.php"], ' +
        'form[action*="/login/logout.php"], ' +
        'script[src*="/lib/javascript.php"], ' +
        'script[src*="/lib/requirejs.php"], ' +
        'link[href*="/theme/styles.php"]'
      )
    );
  }

  if (!isMoodlePage()) {
    BetterMoodleLoader.hide();
    return;
  }

  let state = { ...BetterMoodleState.DEFAULTS };
  let activeCourseFilter = 'all';
  let activeCalendarView = ''; // 'month' | 'week' | 'day', from the settings until the user picks one
  let activeCalendarDate = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate(), 12, 0, 0);
  const calendarMonthCache = new Map();
  const calendarInFlightKeys = new Set();
  let cachedSesskey = null;
  const TASKS_HASH = '#bm-feladatok';
  const NOTICES_HASH = '#bm-ertesitesek';
  const tasks = { all: null, fresh: false, filter: 'all', loading: false, failed: [], selected: '', pages: new Map(), previewHtml: '' };
  let markCoursesLoaded;
  const coursesLoaded = new Promise((resolve) => { markCoursesLoaded = resolve; });
  let markDeadlinesLoaded;
  const deadlinesLoaded = new Promise((resolve) => { markDeadlinesLoaded = resolve; });
  let ownDue = {}; // the days of the user's own assignments, from the first answer on this page; Feladatok needs them too
  // Both are closed: a page must not press the buttons in them or read what the user writes there.
  let shadowRoot = null;
  let triggerRoot = null;
  let currentCinemaMedia = null;
  let unwrappedMediaMap = new Map();

  const hasChromeStorage = Boolean(
    typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
  );

  // Moodle can be installed under a sub-path (https://host/moodle/). Resolve the
  // real wwwroot from the inline M.cfg JSON or core asset URLs; never assume "/".
  let cachedWwwroot = '';
  function getWwwroot() {
    if (cachedWwwroot) return cachedWwwroot;
    let root = '';
    for (const sc of document.querySelectorAll('script:not([src])')) {
      const m = (sc.textContent || '').match(/"wwwroot"\s*:\s*"([^"]+)"/);
      if (m) {
        root = m[1].replace(/\\\//g, '/');
        break;
      }
    }
    if (!root) {
      const asset = document.querySelector('link[href*="/theme/styles.php"], script[src*="/lib/javascript.php"], script[src*="/lib/requirejs.php"]');
      const url = asset?.href || asset?.src || '';
      const m = url.match(/^(.*?)\/(?:theme\/styles\.php|lib\/javascript\.php|lib\/requirejs\.php)/);
      if (m) root = m[1];
    }
    try {
      const parsed = new URL(root || window.location.origin);
      root = parsed.origin === window.location.origin
        ? `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '')
        : window.location.origin;
    } catch (_) {
      root = window.location.origin;
    }
    cachedWwwroot = root;
    return cachedWwwroot;
  }

  function moodleUrl(path) {
    return `${getWwwroot()}${path}`;
  }
  const isOnThisMoodle = (url) => String(url || '').startsWith(moodleUrl('/'));

  /** The page to start from. A visitor or a guest has no dashboard, only the front page of the school. */
  function homePage() {
    return BetterMoodleAdmin.here().visitor ? { url: moodleUrl('/?redirect=0'), name: tr('Kezdőlap') } : { url: moodleUrl('/my/'), name: tr('Irányítópult') };
  }

  /** Moodle's own code for the page's language, such as "zh_cn". */
  function getMoodleLanguage() {
    for (const sc of document.querySelectorAll('script:not([src])')) {
      const m = (sc.textContent || '').match(/"wwwroot"\s*:[^\n]*?"language"\s*:\s*"(\w+)"/);
      if (m) return m[1];
    }
    return '';
  }

  function getCurrentCourseId() {
    const m = (document.body?.className || '').match(/(?:^|\s)course-(\d+)(?:\s|$)/);
    if (m) return m[1] === '1' ? '' : m[1]; // 1 is the site: also on the error page of a course that is not there
    if (/\/course\/view\.php$/.test(window.location.pathname)) {
      return new URLSearchParams(window.location.search).get('id') || '';
    }
    return '';
  }

  function getMoodleSiteLabel() {
    const brandText = textOf(document.querySelector('.navbar-brand .site-name, .navbar-brand, #page-header h1')).replace(/\s+/g, ' ').trim();
    if (brandText && brandText.length >= 2 && brandText.length <= 64) {
      return brandText;
    }
    const parts = (pageTitle() || '').split('|');
    if (parts.length > 1) {
      const last = parts[parts.length - 1].trim();
      if (last && last.length <= 64) return last;
    }
    return window.location.hostname || 'Moodle';
  }

  /** A page that is there for signing in or out. Moodle's "Login" block and some themes put the same form beside other things, such as the site's front page. */
  function isLoginRoute() {
    const path = window.location.pathname;
    const body = document.body;
    const form = document.querySelector('form#login, form[action*="/login/logout.php"]');
    return (
      path.includes('/login/') ||
      body.classList.contains('path-login') ||
      body.classList.contains('pagelayout-login') ||
      Boolean(form && body.id !== 'page-site-index' && !form.closest('.block, .navbar'))
    );
  }

  function getLogoutUrl() {
    const own = linkOfMoodle('a[href*="/login/logout.php"]');
    if (own) return own.href;
    const sesskey = getSesskey();
    return `${getWwwroot()}/login/logout.php${sesskey ? `?sesskey=${encodeURIComponent(sesskey)}` : ''}`;
  }

  function performSignOut() {
    BetterMoodleAdmin.leave();
    window.location.assign(getLogoutUrl());
  }

  // --------------------------------------------------------------------------
  // 0. Icons, shared with the settings (core/ui.js)
  // --------------------------------------------------------------------------
  const svgLogoMark = BetterMoodleUI.markHtml;
  const svgIcon = BetterMoodleUI.iconHtml;

  // --------------------------------------------------------------------------
  // 1. Storage Abstraction (chrome.storage.local + localStorage fallback)
  // --------------------------------------------------------------------------
  let thisMoodle = {}; // the last one that was open, for the popup; saved with the lists, to say whose they are
  let early = {}; // what another tab changed before this page had read its settings; null once it has
  const LISTS = ['cachedCourses', 'cachedDeadlines'];
  async function loadState() {
    const items = hasChromeStorage ? await chrome.storage.local.get(BetterMoodleState.KEYS) : {};
    state = BetterMoodleState.at(BetterMoodleState.complete({ ...items, ...early }), getWwwroot());
    early = null;
    // The courses in this browser are those of whoever signed in last. A visitor has none, an account that is only looked at has its own, and so has another Moodle.
    const { visitor, other } = BetterMoodleAdmin.here();
    for (const key of LISTS) state[key] = visitor || other ? [] : (state[key] || []).filter(({ url }) => isOnThisMoodle(url));
    BetterMoodleI18n.use(state.language);
    BetterMoodleCovers.use(state);
    useNames();
    // An older version kept a copy of everything where the site could read it.
    try { localStorage.removeItem('bm_moodle_settings'); } catch (_) {}
  }

  /** Gives a promise, for whoever loads the page again after it. */
  function saveState(changed) {
    const patch = LISTS.some((key) => key in changed) ? { ...changed, ...thisMoodle } : changed;
    Object.assign(state, patch);
    const stored = BetterMoodleState.toStore(BetterMoodleAdmin.toKeep(patch), state, getWwwroot());
    if (stored.byMoodle) state.byMoodle = stored.byMoodle;
    if (hasChromeStorage) {
      // After an update of the extension this page still has the old one; it goes on working without saving.
      try { return chrome.storage.local.set(stored).catch((err) => { if (/quota/i.test(err?.message)) showToast(tr('Nem sikerült elmenteni: megtelt a böngésző tárhelye.'), 'alert-circle'); }); } catch (_) {}
    }
  }

  /** The shorter names that the user gave, on Moodle's pages and on what BetterMoodle draws. Without its look, everything is as Moodle has it. */
  function useNames() {
    BetterMoodleNames.use(state.overhaulMode ? state : {});
  }

  /** What the next page needs before anything is drawn (loader.js), so that the old look never flashes up. */
  function rememberForLoader() {
    if (isLoginRoute()) return; // whether there will be a loading screen is not decided here
    if (!state.overhaulMode || !state.loader) {
      BetterMoodleLoader.remember(null);
      return;
    }
    const { tokens } = BetterMoodleThemes.current(state);
    BetterMoodleLoader.remember({ root: getWwwroot(), bg: tokens['--bg-canvas'], text: tokens['--text-primary'], fill: tokens['--accent-fill'], style: state.loaderStyle, still: BetterMoodleState.motionOf(state) !== 'teljes', label: tr('Betöltés') });
  }

  if (hasChromeStorage) {
    const take = (changed) => {
      // What this page would not keep for others it does not take from them either.
      const fresh = BetterMoodleAdmin.toKeep(changed);
      // Another tab can be at another Moodle. An empty list does not say whose it is, but the address that was saved with it does.
      // The list says it itself when that address is already the next one's.
      const theirs = (fresh.lastMoodleWwwroot ?? state?.lastMoodleWwwroot) !== getWwwroot();
      for (const key of LISTS) if (theirs || (fresh[key]?.length && !fresh[key].some(({ url }) => isOnThisMoodle(url)))) delete fresh[key];
      if (theirs) delete fresh.cachedPeople;
      if (early) { Object.assign(early, fresh); return; }
      if (fresh.byMoodle) Object.assign(fresh, BetterMoodleState.ofMoodle(fresh.byMoodle, getWwwroot()));
      const patch = {};
      for (const [key, value] of Object.entries(fresh)) {
        // Otherwise this page made the change itself and has shown it already.
        if (key in state && JSON.stringify(state[key]) !== JSON.stringify(value)) patch[key] = value ?? BetterMoodleState.DEFAULTS[key];
      }
      if (Object.keys(patch).length > 0) {
        Object.assign(state, patch);
        const repaint = 'theme' in patch || 'look' in patch;
        BetterMoodleThemes.reveal(() => { showChanges(patch); BetterMoodleSettingsWindow()?.sync(); }, { on: repaint && state.themeReveal && mayMove(), within: document.getElementById('mp-shadow-host')?.shadowRoot });
      }
    };
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') take(Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.newValue])));
    });
    // A page that the browser kept for its back button has not heard of what changed since.
    window.addEventListener('pageshow', (e) => {
      if (e.persisted && state) chrome.storage.local.get(BetterMoodleState.KEYS).then((items) => take(BetterMoodleState.at(BetterMoodleState.complete(items), getWwwroot()))).catch(() => {});
    });
  }

  // The parts of the page that have to be built again when one of these changes. For the rest a few attributes are enough.
  const REBUILDS = ['look', 'cachedDeadlines', 'cachedCourses', 'pinnedCourses', 'courseStyles', 'sameCovers', 'updateCheck', 'updateFound', 'updateLeft', 'coverArt', 'coverStyle', 'coverInks', 'coverPacks', 'coverLabels', 'sidebarCounts', 'dashCovers', 'dashCalendar', 'dashDeadlines', 'calendarView', 'toolbarIcon', 'brandIcon', 'brandName'];

  /** Animations that are there for the pleasure of it. */
  const mayMove = () => state.overhaulMode && BetterMoodleState.motionOf(state) === 'teljes';

  /** Shows changed settings on the page. */
  function showChanges(patch) {
    if (['coverArt', 'coverStyle', 'coverInks', 'coverPacks', 'courseStyles'].some((key) => key in patch)) BetterMoodleCovers.use(state);
    if (['names', 'courseStyles', 'cachedCourses', 'overhaulMode'].some((key) => key in patch)) useNames();
    applyVisualSettings();
    if ('calendarView' in patch) activeCalendarView = '';
    if ('lightbox' in patch) initImageLightbox();
    if (REBUILDS.some((key) => key in patch)) {
      // The two looks build the task page differently.
      if ('look' in patch) document.querySelector('#mp-overhaul-dashboard .mp-tasks')?.remove();
      renderBrand();
      renderSidebarCourses();
      renderDashboardHub();
      syncGradesHeader();
      syncTeacherHeader();
      BetterMoodleStudent.arrange(state.overhaulMode); // these two put up or take away the header that Moodle's buttons stand in
      redrawHeaderCover();
      renameHeader();
    }
    rememberForLoader();
    syncPlugins();
  }

  // --------------------------------------------------------------------------
  // 2. Visual Theme & UI Scale Engine
  // --------------------------------------------------------------------------
  /** The look from before the textbooks, chosen in the developer settings. Its styling is in eredeti.css. */
  function isOriginalLook() {
    return state.look === 'eredeti';
  }

  function clampUiScale(val) {
    return BetterMoodleState.clamp('uiScale', val);
  }

  function isHexColor(str) {
    return /^#[0-9a-fA-F]{6}$/.test(String(str || '').trim());
  }

  function sanitizeWallpaperUrl(raw) {
    const str = String(raw || '').trim();
    if (!str) return '';
    try {
      const u = new URL(str, window.location.href);
      if (!['https:', 'http:'].includes(u.protocol)) return '';
      return u.href.replace(/["\\\n\r()]/g, (ch) => encodeURIComponent(ch));
    } catch (_) {
      return '';
    }
  }

  // Dark-mode extensions (Dark Reader) re-colour pages and rewrite CSS custom
  // properties, which fights the BetterMoodle themes (grey page bands, muddy
  // tables, transparent shadow panels). The overhaul already provides a full
  // theme, so declare the page as themed while it is active.
  function syncDarkReaderLock(locked) {
    const existing = document.querySelector('meta[name="darkreader-lock"][data-mp-owned="true"]');
    if (locked && !existing && document.head) {
      const meta = document.createElement('meta');
      meta.name = 'darkreader-lock';
      meta.setAttribute('data-mp-owned', 'true');
      document.head.appendChild(meta);
    } else if (!locked && existing) {
      existing.remove();
    }
  }

  /** The chosen icon on the browser tab. The site's own is set aside while it is there, and comes back after. */
  function showTabIcon() {
    let link = document.querySelector('link[data-mp-owned="tab-icon"]');
    if (!state.overhaulMode || !state.tabIcon) {
      link?.remove();
      document.querySelectorAll('link[data-mp-rel]').forEach((own) => {
        own.setAttribute('rel', own.dataset.mpRel);
        delete own.dataset.mpRel;
      });
      return;
    }
    const href = `data:image/svg+xml,${encodeURIComponent(new XMLSerializer().serializeToString(BetterMoodleUI.logo(state.toolbarIcon, 64)))}`;
    if (link?.getAttribute('href') === href) return;
    document.querySelectorAll('link[rel~="icon" i]:not([data-mp-owned])').forEach((own) => {
      own.dataset.mpRel = own.getAttribute('rel');
      own.removeAttribute('rel');
    });
    // A new element each time: a browser may miss a changed address.
    link?.remove();
    link = document.createElement('link');
    link.rel = 'icon';
    link.type = 'image/svg+xml';
    link.setAttribute('data-mp-owned', 'tab-icon');
    link.setAttribute('href', href);
    document.head?.append(link);
  }

  // Declared here and not in content.css: an address in a content script's CSS belongs to the page.
  function loadTypeface() {
    if (!hasChromeStorage || document.documentElement.hasAttribute('data-mp-typeface')) return;
    document.documentElement.setAttribute('data-mp-typeface', '');
    try {
      const face = new FontFace('BM Gabarito', `url("${chrome.runtime.getURL('fonts/gabarito.woff2')}")`, { weight: '400 900', display: 'swap' });
      document.fonts.add(face);
      face.load().catch(() => {});
    } catch {
      // The system font takes over; the rest of the styling must go on.
    }
  }

  /** The pattern and the picture behind the page, in a layer of its own so that the picture can be blurred. */
  function showBackground(tokens) {
    const body = document.body;
    const wallpaper = state.wallpaperData || sanitizeWallpaperUrl(state.wallpaperUrl);
    const pattern = BetterMoodleUI.pattern(state.pattern, state.patternStrength);
    const on = state.overhaulMode && Boolean(wallpaper || pattern['background-image']);
    let layer = document.getElementById('mp-background');
    body.classList.toggle('mp-has-background', on);
    if (!on) {
      layer?.remove();
      return;
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.id = 'mp-background';
      layer.setAttribute('aria-hidden', 'true');
      layer.append(document.createElement('i'), document.createElement('i'));
      body.prepend(layer);
    }
    const [picture, veil] = layer.children;
    const blur = BetterMoodleState.clamp('wallpaperBlur', state.wallpaperBlur);
    picture.style.cssText = wallpaper ? `background-image: url("${wallpaper}"); inset: ${-2 * blur}px; ${blur ? `filter: blur(${blur}px);` : ''}` : '';
    const dim = BetterMoodleState.clamp('wallpaperDim', state.wallpaperDim);
    veil.style.cssText = `background-color: color-mix(in srgb, ${tokens['--bg-canvas']} ${wallpaper ? dim : 100}%, transparent);`;
    for (const [name, value] of Object.entries(pattern)) veil.style.setProperty(name, value);
  }

  function applyVisualSettings() {
    loadTypeface();
    const html = document.documentElement;
    const body = document.body;
    const { theme, tokens, changed } = BetterMoodleThemes.current(state);
    const uiScale = clampUiScale(state.uiScale);
    const courseNavStyle = state.courseNavStyle === 'auto' && isOriginalLook() ? 'icons' : state.courseNavStyle;

    html.setAttribute('data-mp-active', 'true');
    // The first four themes are in content.css. Any other is one of those with its own colours written over it.
    html.setAttribute('data-mp-theme', theme.base ? theme.id : theme.dark ? 'midnight' : 'light');
    if (theme.base && !changed) {
      BetterMoodleThemes.clear(html);
    } else {
      BetterMoodleThemes.apply(html, tokens);
    }
    const inline = (name, value) => (value ? html.style.setProperty(name, value) : html.style.removeProperty(name));
    const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(', ');
    inline('--mp-text-rgb', !theme.base && rgb(tokens['--text-primary']));
    inline('--mp-surface-rgb', !theme.base && rgb(tokens['--bg-surface']));
    html.setAttribute('data-mp-motion', BetterMoodleState.motionOf(state));
    html.toggleAttribute('data-mp-open-books', state.bookOpen);
    html.setAttribute('data-mp-spacing', state.spacing);
    html.setAttribute('data-mp-width', state.contentWidth);
    html.toggleAttribute('data-mp-underline', state.underlineLinks);
    html.toggleAttribute('data-mp-strong-focus', state.strongFocus);
    html.toggleAttribute('data-mp-no-buttons', !state.materialButtons);
    html.toggleAttribute('data-mp-no-preview', !state.taskPreview);
    html.toggleAttribute('data-mp-no-sidebar-covers', !state.sidebarCovers);
    inline('--font-sans', BetterMoodleUI.FONTS[state.font]);
    inline('--mp-sidebar-width', state.sidebarWidth !== 250 && `${BetterMoodleState.clamp('sidebarWidth', state.sidebarWidth)}px`);
    BetterMoodleCovers.inksOf(state.coverInks).forEach(([ground, , , , dark], i) => {
      inline(`--bm-ink-${i}`, state.coverInks !== 'tankonyv' && ground);
      inline(`--bm-on-ink-${i}`, state.coverInks !== 'tankonyv' && BetterMoodleThemes.readableOn(ground) === '#ffffff' ? '#ffffff' : state.coverInks !== 'tankonyv' && dark);
    });
    html.setAttribute('data-mp-look', isOriginalLook() ? 'eredeti' : 'tankonyv');
    body.classList.toggle('mp-overhaul-active', Boolean(state.overhaulMode));
    syncDarkReaderLock(Boolean(state.overhaulMode));
    showTabIcon();
    body.setAttribute('data-mp-nav', state.navStyle || 'sidebar');
    body.setAttribute('data-mp-density', state.density || 'normal');
    body.setAttribute('data-mp-hide-completion', String(Boolean(state.hideCompletion)));
    body.setAttribute('data-mp-course-nav', courseNavStyle);

    const clampedRadius = Math.min(16, Math.max(0, Number(state.cardRadius ?? 12)));
    html.style.setProperty('--mp-radius', `${clampedRadius}px`);
    html.style.setProperty('--mp-radius-inner', `${Math.min(clampedRadius, Math.max(3, clampedRadius - 4))}px`);
    html.style.setProperty('--mp-radius-small', `${Math.min(clampedRadius, Math.max(2, clampedRadius - 8))}px`);
    html.style.setProperty('--mp-ui-scale', String(uiScale / 100));
    html.setAttribute('data-mp-scaled', String(uiScale !== 100));

    if (isHexColor(state.courseNavBg)) {
      html.style.setProperty('--mp-course-nav-bg', state.courseNavBg.trim());
    } else {
      html.style.removeProperty('--mp-course-nav-bg');
    }

    showBackground(tokens);

    const shellIds = ['mp-sidebar', 'mp-mobile-topbar', 'mp-overhaul-dashboard', 'mp-course-hero', 'mp-module-header', 'mp-cinema-header', 'mp-cinema-mobile-bar', 'mp-login-header', 'mp-login-shelf', 'mp-admin-notice'];
    shellIds.forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.classList.toggle('mp-hidden', !state.overhaulMode);
    });

    const host = document.getElementById('mp-shadow-host');
    if (host) applyShadowHostScheme(host);
    if (triggerHost) applyShadowHostScheme(triggerHost);

    if (state.overhaulMode) {
      enhanceCourseSecondaryNav();
    } else {
      setMenu(false, false);
    }
    BetterMoodleStudent.arrange(Boolean(state.overhaulMode));
    showNoticeCount();
    showShortcutHints();
    syncTopRightTriggerPosition();
    queueTriggerSync();
  }

  // Shadow UI follows the page preset (accent, surfaces) unless the user forces
  // a dark/light extension scheme; native controls follow via color-scheme.
  function applyShadowHostScheme(host) {
    // The button of the settings stands on the page itself, so it goes with the page.
    const explicit = host !== triggerHost && ['light', 'dark'].includes(state.uiScheme) ? state.uiScheme : '';
    if (explicit) {
      host.setAttribute('data-ui-scheme', explicit);
    } else {
      host.removeAttribute('data-ui-scheme');
    }
    const effective = explicit || (BetterMoodleThemes.current(state).theme.dark ? 'dark' : 'light');
    host.style.setProperty('color-scheme', effective);
    host.toggleAttribute('data-original', isOriginalLook());
    pinShadowPalette(host, explicit, effective);
  }

  // Resolved palette written straight onto a shadow host. Shadow UI must never
  // depend on custom properties inheriting from <html> (some Moodle pages / other
  // extensions break that and the drawer turned transparent). Page preset values
  // win; built-in palettes fill gaps and supply an explicitly forced scheme.
  const SHADOW_PALETTES = {
    dark: {
      '--bg-canvas': '#09090b', '--bg-surface': '#121215', '--bg-elevated': '#18181c', '--bg-hover': '#222228',
      '--text-primary': '#f4f4f5', '--text-secondary': '#a1a1aa', '--text-muted': '#85858f',
      '--border-subtle': 'rgba(255, 255, 255, 0.08)', '--border-strong': 'rgba(255, 255, 255, 0.16)',
      '--success': '#34c796', '--warning': '#f5ae3d', '--danger': '#f87171'
    },
    light: {
      '--bg-canvas': '#f4f4f5', '--bg-surface': '#ffffff', '--bg-elevated': '#f8f8fa', '--bg-hover': '#efeff2',
      '--text-primary': '#18181b', '--text-secondary': '#52525b', '--text-muted': '#6b6b75',
      '--border-subtle': '#e4e4e7', '--border-strong': '#d4d4d8',
      '--success': '#047857', '--warning': '#b45309', '--danger': '#c81e1e'
    }
  };
  const SHADOW_ACCENT_TOKENS = {
    '--accent': '#6ca8ff', '--accent-fg': '#ffffff', '--mp-accent-fill': '#2563eb',
    '--mp-radius': '12px', '--mp-radius-inner': '8px', '--mp-radius-small': '4px'
  };

  function pinShadowPalette(host, explicit, effective) {
    if (!host) return;
    const page = getComputedStyle(document.documentElement);
    const palette = SHADOW_PALETTES[effective];
    Object.entries(palette).forEach(([token, fallback]) => {
      const pageVal = page.getPropertyValue(token).trim();
      host.style.setProperty(token, explicit ? fallback : (pageVal || fallback));
    });
    Object.entries(SHADOW_ACCENT_TOKENS).forEach(([token, fallback]) => {
      host.style.setProperty(token, page.getPropertyValue(token).trim() || fallback);
    });
  }

  function classifyCourseNavItem(link, li) {
    if (BetterMoodleAdmin.isAdminTab(link.getAttribute('href'))) return { icon: 'compass', key: 'other' };
    const key = (li?.dataset?.key || '').toLowerCase();
    const href = (link.getAttribute('href') || '').toLowerCase();
    const label = (link.dataset.mpLabel || link.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();

    if (key === 'coursehome' || href.includes('/course/view.php') || /^(kurzus|course|kurs|főoldal)$/i.test(label)) {
      return { icon: 'book', key: 'coursehome' };
    }
    if (key === 'participants' || /(?<!report)\/user\/index\.php/.test(href) || label.includes('résztvev') || label.includes('participant') || label.includes('teilnehm')) {
      return { icon: 'users', key: 'participants' };
    }
    if (key === 'grades' || href.includes('/grade/report/') || label.includes('értékelés') || label.includes('grade') || label.includes('bewertung')) {
      return { icon: 'grades', key: 'grades' };
    }
    if (key === 'activities' || href.includes('/course/overview.php') || href.includes('/course/resources.php') || label.includes('tevékenység') || label.includes('activit') || label.includes('aktivität')) {
      return { icon: 'activities', key: 'activities' };
    }
    if (key === 'competencies' || href.includes('coursecompetencies.php') || href.includes('/admin/tool/lp/') || label.includes('készség') || label.includes('kompetenc') || label.includes('kompetenz') || label.includes('competenc')) {
      return { icon: 'competencies', key: 'competencies' };
    }
    if (key === 'badges' || href.includes('/badges/') || label.includes('jelvény') || label.includes('badge') || label.includes('auszeichnung')) {
      return { icon: 'star', key: 'badges' };
    }
    if (key === 'editsettings' || href.includes('/course/edit.php') || label.includes('beállítás') || label.includes('setting') || label.includes('einstellung')) {
      return { icon: 'sliders', key: 'settings' };
    }
    return { icon: 'compass', key: 'other' };
  }

  function enhanceCourseSecondaryNav() {
    partsOfMoodle('.secondary-navigation').forEach((nav) => {
      nav.setAttribute('data-mp-cnav-enhanced', 'true');
      nav.querySelectorAll('.nav-tabs a.nav-link:not(.dropdown-toggle), .more-nav a.nav-link:not(.dropdown-toggle), ul.nav a.nav-link:not(.dropdown-toggle)').forEach((link) => {
        const rawText = (link.dataset.mpLabel || link.textContent || '').replace(/\s+/g, ' ').trim();
        if (!rawText) return;
        if (!link.dataset.mpLabel) {
          link.dataset.mpLabel = rawText;
        }
        const label = link.dataset.mpLabel;
        const info = classifyCourseNavItem(link, link.closest('li'));
        link.dataset.mpNavKey = info.key;
        link.title = label;
        link.setAttribute('aria-label', label);

        if (!link.querySelector('.mp-cnav-icon')) {
          link.innerHTML = `<span class="mp-cnav-icon" aria-hidden="true">${svgIcon(info.icon, 16)}</span><span class="mp-cnav-text">${escapeHtml(label)}</span>`;
        }
      });
    });
  }

  // The customize trigger lives in its own small Shadow DOM host. On overhauled
  // pages it is mounted in-flow at the end of the header row of the current view
  // (dashboard right column, course secondary nav, course/module hero, cinema
  // header or mobile topbar), so it scales, scrolls and wraps with that row.
  // Only the login page and the classic Moodle view use a fixed corner slot.
  let triggerHost = null;
  let triggerSyncQueued = false;

  function ensureTriggerHost() {
    if (triggerHost) return triggerHost;
    triggerHost = document.createElement('span');
    triggerHost.id = 'mp-trigger-host';
    const root = triggerRoot = triggerHost.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <style>
        :host {
          all: initial;
          font-family: "BM Gabarito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
          display: inline-flex;
          gap: 8px;
        }
        button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          box-sizing: border-box;
          height: 38px;
          padding: 0 16px;
          border-radius: var(--mp-radius-inner, 8px);
          border: 1px solid var(--border-strong);
          background: transparent;
          color: var(--text-primary);
          font-family: inherit;
          font-size: 15px;
          font-weight: 600;
          line-height: 1;
          white-space: nowrap;
          cursor: pointer;
          transition: background-color 120ms ease-out, transform 60ms ease-out;
        }
        button:hover { background: var(--bg-hover); }
        button:active { transform: scale(0.97); }
        button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        button[hidden] { display: none; }
        #mp-top-bell { min-width: 38px; padding: 0 10px; }
        #mp-top-blocks { width: 38px; padding: 0; }
        #mp-top-blocks[aria-expanded="true"] { background: var(--bg-hover); }
        #mp-top-edit { padding: 0 12px; }
        #mp-top-edit i { width: 30px; height: 18px; box-sizing: border-box; padding: 2px; border: 1px solid var(--border-strong); border-radius: 9px; background: var(--bg-hover); transition: background-color 120ms ease-out; }
        #mp-top-edit i::before { content: ""; display: block; width: 12px; height: 12px; border-radius: 50%; background: var(--text-secondary); transition: transform 120ms ease-out; }
        #mp-top-edit[aria-checked="true"] i { background: var(--mp-accent-fill); border-color: transparent; }
        #mp-top-edit[aria-checked="true"] i::before { background: var(--accent-fg); transform: translateX(12px); }
        #mp-top-edit svg { display: none; }
        #mp-top-edit:disabled { opacity: 0.6; cursor: progress; }
        /* Moodle's tabs need the room beside a teacher's buttons. */
        :host([data-teacher]:not([data-slot="fixed"])) #mp-top-cust-btn { width: 38px; padding: 0; }
        :host([data-teacher]:not([data-slot="fixed"])) #mp-top-cust-btn span { display: none; }
        /* On a phone a visitor's way in needs the room beside it. */
        @media (max-width: 560px) { :host([data-visitor]:not([data-slot="fixed"])) #mp-top-cust-btn { width: 38px; padding: 0; } :host([data-visitor]:not([data-slot="fixed"])) #mp-top-cust-btn span { display: none; } }
        /* Where Moodle's own header is on the page, its own switch is too. */
        :host([data-slot="fixed"]) :is(#mp-top-edit, #mp-top-blocks) { display: none; }
        #mp-top-bell b { min-width: 21px; box-sizing: border-box; padding: 4px 6px; margin-right: -3px; border-radius: 11px; background: var(--mp-accent-fill); color: var(--accent-fg); font-size: 13px; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
        #mp-top-bell b:empty { display: none; }
        /* The top bar is short of room on a phone. */
        :host([data-in-bar]) { gap: 6px; }
        :host([data-in-bar]) button { padding: 0 11px; gap: 6px; }
        button { position: relative; }
        @media (max-width: 700px), (pointer: coarse) { button::after { content: ""; position: absolute; inset: -4px; } }
        /* Next to the buttons of a video there is only room for the icon. */
        @media (max-width: 600px) { :host([data-in-cinema]) button { width: 38px; padding: 0; } :host([data-in-cinema]) span { display: none; } }
        :host([data-in-cinema]) #mp-top-bell { display: none; }
        :host([data-slot="fixed"]) button:not(:hover) { background: var(--bg-surface); }
        :host([data-original]) { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif; }
        :host([data-original]) button { gap: 6px; height: 32px; padding: 0 12px; font-size: 13px; }
        :host([data-original]) #mp-top-bell { min-width: 32px; padding: 0 8px; }
        :host([data-original]) #mp-top-blocks, :host([data-original][data-teacher]:not([data-slot="fixed"])) #mp-top-cust-btn { width: 32px; padding: 0; }
        :host([data-original]) #mp-top-bell b { padding: 3px 5px; min-width: 18px; font-size: 11px; }
        /* On a phone the number sits on the corner of the bell. */
        @media (max-width: 560px) {
          #mp-top-bell { width: 38px; padding: 0; }
          #mp-top-bell b, :host([data-original]) #mp-top-bell b { position: absolute; top: -6px; right: -5px; min-width: 18px; margin: 0; padding: 3px 5px; font-size: 12px; }
          #mp-top-edit, :host([data-original]) #mp-top-edit { width: 38px; padding: 0; }
          #mp-top-edit :is(i, span) { display: none; }
          #mp-top-edit svg { display: block; }
          #mp-top-edit[aria-checked="true"] { background: var(--mp-accent-fill); border-color: transparent; color: var(--accent-fg); }
        }
      </style>
      <button type="button" id="mp-top-edit" role="switch" title="${tr('Szerkesztés')}" aria-label="${tr('Szerkesztés')}" hidden>${svgIcon('pencil', 16)}<span>${tr('Szerkesztés')}</span><i aria-hidden="true"></i></button>
      <button type="button" id="mp-top-blocks" title="${tr('Blokkok')}" aria-label="${tr('Blokkok')}" aria-expanded="false" hidden>${svgIcon('panel-right', 16)}</button>
      <button type="button" id="mp-top-bell" aria-haspopup="dialog" hidden>${svgIcon('bell', 16)}<b></b></button>
      <button type="button" id="mp-top-cust-btn" aria-label="${tr('Testreszabás')}" aria-haspopup="dialog">
        ${svgIcon('sliders', 13)}
        <span>${tr('Testreszabás')}</span>
      </button>
    `;
    root.getElementById('mp-top-cust-btn').addEventListener('click', () => toggleSettings());
    root.getElementById('mp-top-bell').addEventListener('click', (e) => openNotices(e.currentTarget));
    root.getElementById('mp-top-edit').addEventListener('click', switchEditing);
    root.getElementById('mp-top-blocks').addEventListener('click', () => blocksToggle()?.click());
    applyShadowHostScheme(triggerHost);
    showShortcutHints();
    showNoticeCount();
    return triggerHost;
  }

  // --------------------------------------------------------------------------
  // 2b. What a teacher needs of the header that BetterMoodle hides
  // --------------------------------------------------------------------------
  /**
   * Moodle's "Edit mode" switch. It stands on everybody's own dashboard and profile too, students' included; there
   * BetterMoodle has nothing to edit. The ones that everybody starts with are Moodle's own, for an administrator to arrange.
   * The Classic theme has a button in the page's header instead: "Turn editing on", or "off" while editing.
   */
  const editSwitch = () => (document.body.matches(':is(.path-my, #page-user-profile):not([data-mp-admin-default]), .path-mod-supervideo') ? null : document.querySelector('form.editmode-switch-form input[name="setmode"]') || document.querySelector('#page-header form > input[type="hidden"][name="edit"]'));
  const isEditing = (box) => Boolean(box) && (box.type === 'hidden' ? box.value === 'off' : box.checked);
  const blocksToggle = () => document.querySelector('.drawer-toggles [data-target="theme_boost-drawers-blocks"]');
  /** The settings of the course or the activity in Moodle's tabs: some pages have no switch, such as the list of participants. */
  const SETTINGS_TAB = '.secondary-navigation :is(a[href*="/course/edit.php?"], a[href*="/course/modedit.php?"])';
  /** Pages that only those see who grade, also without the right to edit. A forum graded as a whole is known by its button. */
  const GRADERS_PAGES = '#page-mod-assign-grading, #page-mod-assign-grader, #page-mod-quiz-report, #page-mod-quiz-comment, .path-question-bank-previewquestion, .path-grade-report-grader, .path-grade-report-singleview, .path-grade-report-summary';

  function switchEditing(e) {
    const box = editSwitch();
    if (!box) return;
    e.currentTarget.disabled = true; // Moodle loads the page again
    box.checked = !box.checked;
    box.form.submit();
  }

  // Whoever comes back to a page that the browser kept finds it as it was left: with the switch pressed.
  window.addEventListener('pageshow', (e) => {
    const box = e.persisted && editSwitch();
    if (!box) return;
    box.checked = box.defaultChecked;
    showTeacherTools();
  });

  /** The switch and the blocks beside the bell, for whoever may edit the page. */
  function showTeacherTools() {
    const box = editSwitch();
    const teaches = Boolean(box || partsOfMoodle(SETTINGS_TAB).length || document.querySelector('[data-grade-action="launch"]') || onStaffPage()) || document.body.matches(GRADERS_PAGES);
    document.body.toggleAttribute('data-mp-teacher', teaches);
    const host = ensureTriggerHost();
    const edit = triggerRoot.getElementById('mp-top-edit');
    edit.hidden = !box;
    edit.disabled = false;
    edit.setAttribute('aria-checked', String(isEditing(box)));
    if (box?.type === 'hidden') box.form.classList.add('mp-moved');
    const blocks = triggerRoot.getElementById('mp-top-blocks');
    const drawer = document.getElementById('theme_boost-drawers-blocks');
    // While editing, blocks can be added there. Otherwise it may be empty: a book's contents and the like stand beside the page.
    blocks.hidden = !drawer || !blocksToggle() || !(BetterMoodleStudent.hasBlocks(drawer) || (teaches && document.body.classList.contains('editing')));
    document.body.toggleAttribute('data-mp-blocks', !blocks.hidden);
    host.toggleAttribute('data-teacher', !edit.hidden || (teaches && !blocks.hidden));
    host.toggleAttribute('data-visitor', BetterMoodleAdmin.here().visitor);
    if (blocks.hidden) return;
    // The button is another one after BetterMoodle was turned off and on again.
    const show = () => triggerRoot?.getElementById('mp-top-blocks')?.setAttribute('aria-expanded', String(drawer.classList.contains('show')));
    show();
    if (drawer.dataset.mpWatched) return;
    drawer.dataset.mpWatched = 'true';
    new MutationObserver(show).observe(drawer, { attributes: true, attributeFilter: ['class'] });
  }

  /** The pages around a course get the header of its activities: its book, the way back, and what the page is. */
  function syncTeacherHeader() {
    const { body } = document;
    if (!body.hasAttribute('data-mp-teacher')) return;
    const { pathname, search } = window.location;
    let header = document.getElementById('mp-module-header');
    const id = getCurrentCourseId();
    const main = document.querySelector('#region-main');
    const native = document.querySelector('#page-header h1');
    if ((!header || header.dataset.page === 'teacher') && id && main && native && !/\/mod\/|\/user\/(?!index)/.test(pathname) && !isCourseWorkspaceRoute() && !body.matches('.pagelayout-popup')) {
      body.classList.toggle('mp-mod-has-header', !isOriginalLook());
      if (isOriginalLook()) return void header?.remove();
      if (header) return;
      const icon = document.querySelector('#page-header [class*="modicon_"]')?.className.match(/modicon_(\w+)/)?.[1];
      const heading = main.querySelector('[role="main"] > h2, [role="main"] > .badges-heading > h2');
      const course = courseTitle(id) || (icon ? '' : textOf(native).split(': ')[0].trim());
      const [tab] = partsOfMoodle('.secondary-navigation :is(.nav-link, .dropdown-item):is(.active, [aria-current="true"]):not(.dropdown-toggle)');
      const { title, said } = BetterMoodleTeacher.titleOf({
        activity: icon && textOf(native),
        course,
        h1: textOf(native),
        tab: tab?.matches('[href*="/course/view.php"]') ? '' : textOf(tab), // Moodle's choice when it knows none
        selector: textOf(main.querySelector('.tertiary-navigation .select-menu .btn')),
        heading: heading?.querySelector('a, button, img') ? '' : textOf(heading),
        crumb: textOf(partsOfMoodle('.breadcrumb li:last-child:not(:has(a))')[0]),
        tabOfBrowser: pageTitle().replace(/\s*\|\s*[^|]+$/, '')
      });
      heading?.classList.toggle('mp-said', said);
      header = document.createElement('div');
      header.id = 'mp-module-header';
      header.dataset.page = 'teacher';
      header.innerHTML = `
        <div class="mp-course-hero-top">
          ${courseCover(id, course)}
          <div class="mp-course-hero-name">
            <a href="${escapeAttr(moodleUrl(`/course/view.php?id=${id}`))}" class="mp-back-link" title="${tr('Vissza ide: {1}', escapeAttr(course))}">${svgIcon('arrow-left', 13)}<span data-mp-course-title="${escapeAttr(course)}">${escapeHtml(courseName(id, course))}</span></a>
            <div class="mp-mod-title-row">
              ${icon ? `<span class="mp-act-icon-badge" data-mod-type="${escapeAttr(icon)}" aria-hidden="true">${svgIcon(getModIconName(icon), 18)}</span>` : ''}
              <h1 class="mp-course-hero-title">${escapeHtml(title)}</h1>
            </div>
          </div>
        </div>
      `;
      header.querySelector('.mp-cover').dataset.name = course;
      main.insertBefore(header, main.firstChild);
    }
    header?.toggleAttribute('data-compact', BetterMoodleTeacher.isWorkPage(pathname, search));
  }

  /**
   * Moodle puts the tabs that do not fit in one row under "Tovább". In Firefox it may do that before the page is dressed,
   * and it counts with its own row then. Here the tabs may take two rows, so let it measure again.
   */
  function unfoldTabs() {
    if (!state.overhaulMode || !partsOfMoodle('.secondary-navigation .moremenu.observed [data-region="moredropdown"] > li:not([data-forceintomoremenu="true"])').length) return;
    window.dispatchEvent(new Event('resize'));
    enhanceCourseSecondaryNav();
  }

  function isRenderedElement(el) {
    return Boolean(el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).display !== 'none');
  }

  function findTriggerSlot() {
    if (!state.overhaulMode || isLoginRoute()) return null;
    const topbar = document.getElementById('mp-mobile-topbar');
    if (isRenderedElement(topbar)) return topbar.querySelector('.mp-topbar-links') || topbar;
    const candidates = [
      document.getElementById('mp-cinema-header'),
      document.querySelector('#mp-overhaul-dashboard .mp-tasks-top'),
      document.querySelector('body[data-mp-admin-page] :is(#page-header, .page-header-headings)'), // the administration has nine tabs, which fill their row
      document.querySelector('body[data-mp-bare] .page-header-headings'),
      partsOfMoodle('.secondary-navigation')[0],
      document.querySelector('#mp-course-hero .mp-course-hero-top'),
      document.querySelector('#mp-module-header .mp-course-hero-top'),
      // Pages without a course nav row (calendar, profile, reports): header card
      document.getElementById('page-header')
    ];
    return candidates.find(isRenderedElement) || null;
  }

  function syncTopRightTriggerPosition() {
    const host = ensureTriggerHost();
    const slot = findTriggerSlot();
    const bar = shadowRoot?.getElementById('mp-top-right-bar');
    document.getElementById('page-header')?.toggleAttribute('data-mp-buttons', slot?.id === 'page-header');

    if (slot) {
      if (host.parentNode !== slot) slot.appendChild(host);
      host.toggleAttribute('data-in-bar', !isOriginalLook() && Boolean(slot.closest('#mp-mobile-topbar')));
      host.toggleAttribute('data-in-cinema', !isOriginalLook() && slot.id === 'mp-cinema-header');
      host.removeAttribute('data-slot');
      bar?.removeAttribute('data-slot');
      return;
    }

    if (!bar) return;
    // Moodle's page for grading one work fills the window, with its own buttons where these would stand; a small window has no room for them.
    bar.hidden = document.body.matches('#page-mod-assign-grader, .pagelayout-popup');
    if (host.parentNode !== bar) bar.appendChild(host);
    host.removeAttribute('data-in-bar');
    host.removeAttribute('data-in-cinema');
    host.setAttribute('data-slot', 'fixed');
    bar.setAttribute('data-slot', isLoginRoute() ? 'top-right' : (state.overhaulMode ? 'bottom-right' : 'bottom-left'));
  }

  function queueTriggerSync() {
    if (triggerSyncQueued) return;
    triggerSyncQueued = true;
    requestAnimationFrame(() => {
      triggerSyncQueued = false;
      syncTopRightTriggerPosition();
    });
  }

  // --------------------------------------------------------------------------
  // 3. Moodle AJAX Data Fetcher (Courses & Deadlines)
  // --------------------------------------------------------------------------
  function getSesskey() {
    if (cachedSesskey) return cachedSesskey;
    try {
      if (window.M && window.M.cfg && window.M.cfg.sesskey) {
        cachedSesskey = window.M.cfg.sesskey;
        return cachedSesskey;
      }
    } catch (_) {}

    const inp = document.querySelector('input[name="sesskey"]');
    if (inp && inp.value) {
      cachedSesskey = inp.value;
      return cachedSesskey;
    }

    const scripts = document.querySelectorAll('script');
    for (const s of scripts) {
      const m = (s.textContent || '').match(/"sesskey"\s*:\s*"([^"]+)"/);
      if (m) {
        cachedSesskey = m[1];
        return cachedSesskey;
      }
    }

    const sessLink = document.querySelector('a[href*="sesskey="]');
    if (sessLink) {
      const m = (sessLink.getAttribute('href') || '').match(/[?&]sesskey=([^&#]+)/);
      if (m) {
        cachedSesskey = decodeURIComponent(m[1]);
        return cachedSesskey;
      }
    }
    return null;
  }

  // The links on a page are a poor list of courses, so they count only when Moodle answers without one: a link to a course does
  // not make it the user's. No answer is not that: in Firefox every request fails when its page is being left.
  let mayHarvest = false;

  /** An event as the lists of deadlines keep it. */
  const toDeadline = (e) => ({
    name: eventName(e) || tr('Feladat'),
    courseId: String(e.course?.id || ''),
    courseName: htmlToText(e.course?.fullname),
    url: e.url || e.action?.url || '#',
    actionName: e.action?.name || tr('Megnyitás'),
    actionUrl: e.action?.url || e.url || '#'
  });

  /** Moodle's questions for what is due: its list, then the events of more time (see tasks.js). Those come last, because Moodle stops at the first question that fails. */
  const dueQuestions = () => [
    { timesortfrom: Math.floor(Date.now() / 1000) - BetterMoodleTasks.SINCE },
    ...BetterMoodleTasks.MORE_TIME.map((searchvalue) => ({ searchvalue }))
  ].map((args) => ['core_calendar_get_action_events_by_timesort', { limitnum: 50, limittononsuspendedevents: true, ...args }]);

  /** The events in the answers to them, or null when not even the list came. */
  const eventsIn = (answers) => (Array.isArray(answers?.[0]?.data?.events) ? answers.flatMap((answer) => answer.data?.events || []) : null);

  async function fetchMoodleData() {
    const sesskey = getSesskey();
    let courses = [];
    let deadlines = [];
    let events = null; // what is due, once Moodle has said it
    let coursesKnown = false;

    let answered = !sesskey;
    if (sesskey) {
      try {
        const payload = [
          {
            index: 0,
            methodname: 'core_course_get_enrolled_courses_by_timeline_classification',
            args: {
              offset: 0,
              limit: 0,
              classification: 'all',
              sort: 'fullname',
              customfieldname: '',
              customfieldvalue: ''
            }
          },
          ...dueQuestions().map(([methodname, args], i) => ({ index: 1 + i, methodname, args }))
        ];

        const resp = await fetch(`${getWwwroot()}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        answered = true;
        if (resp.ok) {
          const json = await resp.json();
          if (Array.isArray(json)) {
            const cRes = json[0];
            if (cRes && !cRes.error && cRes.data && Array.isArray(cRes.data.courses)) {
              coursesKnown = true;
              courses = cRes.data.courses.map((c) => ({
                id: String(c.id),
                title: htmlToText(c.fullname || c.shortname) || `Kurzus #${c.id}`,
                category: c.coursecategory || '',
                url: c.viewurl || `${getWwwroot()}/course/view.php?id=${c.id}`,
                img: c.courseimage || '',
                progress: typeof c.progress === 'number' ? Math.round(c.progress) : null,
                hasprogress: Boolean(c.hasprogress),
                end: Number(c.enddate) || 0
              }));
            }

            events = eventsIn(json.slice(1));
          }
        }
      } catch (e) {
        if (e?.name !== 'SyntaxError') answered = false; // it broke off
      }
    }
    mayHarvest = answered && !coursesKnown;

    if (!coursesKnown) {
      const existing = state.cachedCourses || [];
      if (existing.length > 0) {
        const harvested = harvestDomCourses(existing);
        courses = harvested.added > 0 ? harvested.courses : [];
      } else {
        courses = harvestDomCourses();
      }
    }

    if (!events && answered) {
      document.querySelectorAll('.block_calendar_upcoming .event a[href*="/mod/"], [data-region="event-list-item"] a[href*="/mod/"]').forEach((a, idx) => {
        if (!isOnThisMoodle(a.href)) return;
        deadlines.push({
          id: `dom-${idx}`,
          name: textOf(a).trim(),
          courseName: '',
          url: a.href,
          actionName: tr('Megnyitás'),
          actionUrl: a.href,
          timesort: 0
        });
      });
    }

    const show = (patch) => {
      if (Object.keys(patch).length > 0) {
        saveState(patch);
        useNames();
      }
      renderSidebarCourses();
      renderDashboardHub();
    };

    // An empty answer from Moodle counts too: everything is handed in, or someone else signed in.
    let patch = coursesKnown || courses.length > 0 ? { cachedCourses: courses } : {};
    if (events) {
      const now = Math.floor(Date.now() / 1000);
      ownDue = BetterMoodleTasks.fromEvents(events);
      const said = recallSaid();
      const open = BetterMoodleTasks.unsure(BetterMoodleTasks.asTasks(BetterMoodleTasks.deadlines(events, {}, now, toDeadline)), said, now);
      if (open.length > 0) {
        // The last list stays until it is known what is really late. The courses do not have to wait for that.
        show(patch);
        patch = {};
        markCoursesLoaded();
        await askAbout(open, said, true);
      }
      patch.cachedDeadlines = BetterMoodleTasks.deadlines(events, said, now, toDeadline);
    } else if (deadlines.length > 0) {
      patch.cachedDeadlines = deadlines;
    }
    show(patch);
    pluginEvent('courses');
  }

  /** Where Moodle lists the courses of a user. One that is linked in a post, in the school's own menu or in another block is not theirs. */
  const COURSE_LISTS = ':is(.block_myoverview, .block_recentlyaccessedcourses, .block_starredcourses, .block_course_list, .block_navigation) a[href*="/course/view.php?id="]';

  function harvestDomCourses(existingList = []) {
    if (!mayHarvest) return existingList.length > 0 ? { courses: existingList, added: 0 } : [];
    const merged = new Map(existingList.map((c) => [String(c.id), c]));
    let added = 0;
    [...document.querySelectorAll(COURSE_LISTS), ...partsOfMoodle('.breadcrumb a[href*="/course/view.php?id="]')].forEach((a) => {
      const href = a.href;
      if (!isOnThisMoodle(href)) return;
      const m = href.match(/[?&]id=(\d+)/);
      const text = ((a.closest('.breadcrumb') && a.title) || textOf(a)).replace(/\s+/g, ' ').trim(); // the breadcrumbs only show its short name
      if (m && text && !merged.has(String(m[1]))) {
        merged.set(String(m[1]), {
          id: String(m[1]),
          title: text,
          category: '',
          url: href,
          img: '',
          progress: null,
          hasprogress: false
        });
        added++;
      }
    });
    return existingList.length > 0 ? { courses: Array.from(merged.values()), added } : Array.from(merged.values());
  }

  // --------------------------------------------------------------------------
  // 4. Shadow DOM Shell (Single Top-Right Trigger, Customizer, Modals, Toasts)
  // --------------------------------------------------------------------------
  function ensureShadowShell() {
    if (shadowRoot && document.getElementById('mp-shadow-host')) return shadowRoot;

    document.getElementById('mp-shadow-host')?.remove();
    const host = document.createElement('div');
    host.id = 'mp-shadow-host';
    applyShadowHostScheme(host);
    document.body.appendChild(host);

    shadowRoot = host.attachShadow({ mode: 'closed' });
    const style = document.createElement('style');
    style.textContent = getShadowStyles();
    shadowRoot.appendChild(style);

    const container = document.createElement('div');
    container.id = 'mp-shadow-root';
    container.innerHTML = `
      <div id="mp-top-right-bar"></div>
      <div id="mp-modal-root"></div>
      <div id="mp-toast-container" aria-live="polite"></div>
    `;
    shadowRoot.appendChild(container);
    BetterMoodleNames.watch(shadowRoot);
    return shadowRoot;
  }

  function getShadowStyles() {
    return `
      :host {
        all: initial;
        font-family: "BM Gabarito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        font-size: 14.5px;
        line-height: 1.4;
        --font-sans: "BM Gabarito", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        --font-mono: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
        --radius-outer: var(--mp-radius, 12px);
        --radius-inner: var(--mp-radius-inner, 8px);
        /* The palette is written onto the host by pinShadowPalette(). */
      }

      *, *::before, *::after {
        box-sizing: border-box;
        margin: 0;
        padding: 0;
      }

      button, input, select {
        font-family: var(--font-sans);
      }

      :focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
      }

      .tabular {
        font-variant-numeric: tabular-nums;
      }

      .mono {
        font-family: var(--font-mono);
      }

      kbd {
        font-family: var(--font-mono);
        font-size: 12.5px;
        padding: 2px 5px;
        border-radius: var(--mp-radius-small, 4px);
        background: var(--bg-elevated);
        border: 1px solid var(--border-strong);
        color: var(--text-secondary);
      }

      .mp-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        height: 32px;
        padding: 0 12px;
        border-radius: var(--radius-inner);
        border: 1px solid var(--border-strong);
        background: transparent;
        color: var(--text-primary);
        font-size: 14.5px;
        font-weight: 600;
        text-decoration: none;
        cursor: pointer;
        white-space: nowrap;
        transition: background-color 120ms ease-out, border-color 120ms ease-out, transform 60ms ease-out;
      }
      .mp-btn:hover {
        background: var(--bg-hover);
      }
      .mp-btn:active {
        transform: scale(0.97);
      }
      .mp-btn-primary {
        background: var(--mp-accent-fill, var(--accent));
        border-color: var(--mp-accent-fill, var(--accent));
        color: var(--accent-fg);
      }
      .mp-btn-primary:hover {
        opacity: 0.88;
        background: var(--mp-accent-fill, var(--accent));
      }
      .mp-btn-icon {
        width: 28px;
        height: 28px;
        padding: 0;
      }

      /* Fixed fallback slot for the customize trigger (login page, classic Moodle view).
         On overhauled pages the trigger is mounted in-flow inside the page header row. */
      #mp-top-right-bar {
        position: fixed;
        z-index: 2147483000;
        display: none;
        align-items: center;
      }
      #mp-top-right-bar[data-slot="top-right"] {
        display: flex;
        top: 16px;
        right: 16px;
      }
      #mp-top-right-bar[data-slot="bottom-right"] {
        display: flex;
        bottom: 16px;
        right: 16px;
      }
      #mp-top-right-bar[data-slot="bottom-left"] {
        display: flex;
        bottom: 16px;
        left: 16px;
      }
      #mp-top-right-bar[hidden] { display: none; }

      /* Lightbox & Modals inside Shadow DOM */
      .mp-modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(9, 9, 11, 0.88);
        z-index: 2147483010;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .mp-lightbox-img {
        max-width: 92vw;
        max-height: 80vh;
        object-fit: contain;
        border-radius: var(--radius-outer);
        border: 1px solid var(--border-strong);
        background: #fff; /* drawings with nothing behind them are made for Moodle's white page */
      }
      .mp-lightbox-img[src^="data:"] { padding: 12px; } /* a QR code needs its edge */
      .mp-lightbox-bar {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-top: 12px;
      }
      .mp-lightbox-bar .mp-btn:not(.mp-btn-primary) {
        background: var(--bg-surface);
      }
      .mp-lightbox-close {
        position: absolute;
        top: 16px;
        right: 16px;
        width: 32px;
        height: 32px;
        border-radius: var(--radius-inner);
        border: 1px solid var(--border-strong);
        background: var(--bg-surface);
        color: var(--text-primary);
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
      }
      .mp-lightbox-close:hover {
        background: var(--bg-hover);
      }
      .mp-modal-box {
        background: var(--bg-surface);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-outer);
        max-width: 480px;
        width: 92%;
        padding: 16px;
        color: var(--text-primary);
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .mp-modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .mp-modal-header h3 {
        font-size: 16.5px;
        font-weight: 700;
        display: flex;
        align-items: center;
        gap: 6px;
      }
      .mp-cmd-box {
        background: var(--bg-canvas);
        padding: 8px 10px;
        border-radius: var(--radius-inner);
        border: 1px solid var(--border-subtle);
        font-family: var(--font-mono);
        font-size: 12.5px;
        word-break: break-all;
        user-select: all;
        color: var(--text-primary);
      }

      /* Toasts inside Shadow DOM */
      #mp-toast-container {
        position: fixed;
        bottom: 16px;
        right: 16px;
        z-index: 2147483020;
        display: flex;
        flex-direction: column;
        gap: 6px;
        pointer-events: none;
      }
      .mp-toast {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        padding: 8px 12px;
        background: var(--bg-surface);
        color: var(--text-primary);
        border: 1px solid var(--border-strong);
        border-radius: var(--radius-outer);
        font-size: 14.5px;
        box-shadow: 0 6px 18px rgba(0, 0, 0, 0.32);
      }

      /* The original look (developer settings): the system font, a size smaller. */
      :host([data-original]) {
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
        font-size: 13px;
        --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif;
      }
      :host([data-original]) :is(.mp-btn, .mp-toast) { font-size: 13px; }
      :host([data-original]) .mp-modal-header h3 { font-size: 15px; }
      :host([data-original]) :is(kbd, .mp-cmd-box) { font-size: 11px; }
      :host([data-original]) .mp-btn-primary:hover { opacity: 1; filter: brightness(1.08); }
    `;
  }

  // --------------------------------------------------------------------------
  // 5. App Shell: Sidebar, Mobile Topbar, Single Top-Right Trigger & Customizer
  // --------------------------------------------------------------------------
  function initAppShell() {
    ensureShadowShell();
    const isSuperVideo = window.location.pathname.includes('/mod/supervideo/');
    const onLoginPage = isLoginRoute();

    if (!isSuperVideo && !onLoginPage && !BetterMoodleAdmin.here().bare) {
      buildSidebarAndTopbar();
    }

    syncTopRightTriggerPosition();
  }

  function isDashboardRoute() {
    const path = window.location.pathname;
    const rootPath = new URL(getWwwroot()).pathname.replace(/\/+$/, '');
    return [`${rootPath}/my/`, `${rootPath}/my/index.php`, `${rootPath}/my/courses.php`, `${rootPath}/`, rootPath].includes(path);
  }

  function buildSidebarAndTopbar() {
    const hostDomain = window.location.hostname || 'moodle';
    // A visitor has no dashboard, no tasks and nothing to sign out of, but looks for the way in: Moodle's own link is in its hidden bar.
    const signIn = BetterMoodleAdmin.signInUrl(getWwwroot());
    const { url: home, name: homeName } = homePage();

    if (!document.getElementById('mp-mobile-topbar')) {
      const topbar = document.createElement('header');
      topbar.id = 'mp-mobile-topbar';
      topbar.innerHTML = `
        <div class="mp-topbar-left">
          <button type="button" class="mp-btn" id="mp-hamburger-btn" aria-label="${tr('Menü')}" aria-controls="mp-sidebar" aria-expanded="false">${svgIcon('menu', 14)}</button>
          <a href="${escapeAttr(home)}" class="mp-brand-left" title="${signIn ? homeName : tr('BetterMoodle Irányítópult')}">
            <span class="mp-brand-logo" aria-hidden="true">${svgLogoMark(15)}</span>
            <span class="mp-brand-title">BetterMoodle</span>
          </a>
        </div>
        <div class="mp-topbar-links">
          <a href="${escapeAttr(home)}" class="mp-btn">${svgIcon('home', 14)}<span>${homeName}</span></a>${signIn ? `
          <a href="${escapeAttr(signIn)}" class="mp-btn mp-btn-primary" id="mp-topbar-signin">${svgIcon('log-in', 14)}<span>${tr('Bejelentkezés')}</span></a>` : `
          <a href="${escapeAttr(moodleUrl(`/my/${TASKS_HASH}`))}" class="mp-btn">${svgIcon('tasks', 13)}<span>${tr('Feladatok')}</span></a>
          <button type="button" class="mp-btn" id="mp-topbar-logout-btn" title="${tr('Kijelentkezés')}" aria-label="${tr('Kijelentkezés')}">${svgIcon('log-out', 14)}<span>${tr('Kijelentkezés')}</span></button>`}
        </div>
      `;
      document.body.appendChild(topbar);

      topbar.querySelector('#mp-hamburger-btn').addEventListener('click', () => setMenu(!menuIsOpen()));
      topbar.querySelector('#mp-topbar-logout-btn')?.addEventListener('click', performSignOut);
    }

    if (!document.getElementById('mp-sidebar')) {
      const sidebar = document.createElement('aside');
      sidebar.id = 'mp-sidebar';
      sidebar.innerHTML = `
        <div class="mp-sidebar-brand">
          <a href="${escapeAttr(home)}" class="mp-brand-left" title="${escapeAttr(getMoodleSiteLabel())}">
            <div class="mp-brand-logo" aria-hidden="true">${svgLogoMark(16)}</div>
            <div class="mp-brand-text">
              <span class="mp-brand-title">BetterMoodle</span>
              <span class="mp-brand-sub" title="${escapeAttr(hostDomain)}">${escapeHtml(hostDomain)}</span>
            </div>
          </a>
          <button type="button" class="mp-btn" id="mp-sb-close-mobile" aria-label="${tr('Menü bezárása')}">${svgIcon('x', 16)}</button>
        </div>
        <nav class="mp-sidebar-nav" aria-label="${tr('Fő navigáció')}">${signIn ? `
          <a href="${escapeAttr(signIn)}" class="mp-nav-link mp-btn-primary" id="mp-sb-signin">${svgIcon('log-in', 16)}<span>${tr('Bejelentkezés')}</span></a>
          <a href="${escapeAttr(home)}" class="mp-nav-link">${svgIcon('home', 16)}<span>${homeName}</span></a>` : `
          <a href="${escapeAttr(home)}" class="mp-nav-link" data-mp-view="dashboard">${svgIcon('home', 16)}<span>${homeName}</span></a>
          <a href="${escapeAttr(moodleUrl(`/my/${TASKS_HASH}`))}" class="mp-nav-link" data-mp-view="tasks" title="${tr('Minden kurzus feladatai egy helyen')}">${svgIcon('tasks', 16)}<span>${tr('Feladatok')}</span></a>
          <button type="button" class="mp-nav-link" id="mp-sb-notices" aria-haspopup="dialog" hidden>${svgIcon('bell', 16)}<span>${tr('Értesítések')}</span><b class="mp-sb-count"></b></button>`}
        </nav>
        ${signIn ? '' : `<div class="mp-sidebar-courses-hdr">
          <span>${tr('Kurzusaim')}</span>
          <span id="mp-sb-course-count">0</span>
        </div>`}
        <div class="mp-sidebar-courses" id="mp-sidebar-courses"></div>
        <div class="mp-sidebar-footer">
          ${switchRoleHtml()}
          ${signIn ? '' : `<button type="button" class="mp-nav-link" id="mp-sb-logout-btn" title="${tr('Kijelentkezés a Moodle fiókból')}">${svgIcon('log-out', 16)}<span>${tr('Kijelentkezés')}</span></button>`}
        </div>
      `;
      const veil = document.createElement('div');
      veil.id = 'mp-menu-veil';
      veil.addEventListener('click', () => setMenu(false));
      BetterMoodleStudent.fillMenu(sidebar, moodleUrl('/message/index.php'), Boolean(signIn));
      document.body.append(veil, sidebar);

      sidebar.querySelector('#mp-sb-logout-btn')?.addEventListener('click', performSignOut);
      sidebar.querySelector('#mp-sb-notices')?.addEventListener('click', (e) => { setMenu(false, false); openNotices(e.currentTarget); });
      sidebar.querySelector('#mp-sb-close-mobile').addEventListener('click', () => setMenu(false));
      sidebar.addEventListener('click', (e) => { if (e.target.closest('a[href]')) setMenu(false, false); });
      sidebar.querySelector('.mp-sidebar-nav').append(...BetterMoodleAdmin.menuLinks(getWwwroot()));
      markActiveView();
      showNoticeCount();
    }

    renderBrand();
    renderSidebarCourses();
  }

  /** A teacher can look at the course as a student sees it, and go back. The link is in Moodle's own menu, which is hidden, and only on pages of a course. */
  function switchRoleHtml() {
    const link = linkOfMoodle('.usermenu a[href*="/course/switchrole.php?"]:not([href*="lang="])'); // the languages lead to the same page
    if (!link) return '';
    const back = new URL(link.href).searchParams.get('switchrole') === '0';
    return `<a href="${escapeAttr(link.href)}" class="mp-nav-link" id="mp-sb-role">${svgIcon('users', 16)}<span>${back ? tr('Vissza a szerepembe') : tr('Szerepváltás')}</span></a>`;
  }

  // On small screens, and when the menu is a top bar, the menu opens over the page.
  const menuFloats = () => document.body.dataset.mpNav === 'topbar' || matchMedia('(max-width: 960px)').matches;
  const menuIsOpen = () => Boolean(document.getElementById('mp-sidebar')?.classList.contains('mp-sidebar-open'));

  /** Opens or closes the menu over the page. The focus goes with it, and back to the button afterwards. */
  function setMenu(open, moveFocus = true) {
    const menu = document.getElementById('mp-sidebar');
    const button = document.getElementById('mp-hamburger-btn');
    if (!menu || menuIsOpen() === open) return;
    menu.classList.toggle('mp-sidebar-open', open);
    document.documentElement.toggleAttribute('data-mp-menu', open);
    button?.setAttribute('aria-expanded', String(open));
    for (const [name, value] of [['role', 'dialog'], ['aria-modal', 'true'], ['aria-label', tr('Menü')]]) {
      if (open) menu.setAttribute(name, value);
      else menu.removeAttribute(name);
    }
    if (moveFocus) (open ? menu.querySelector('.mp-nav-link') : button)?.focus({ preventScroll: true });
  }

  /** While the menu is open, Tab goes round in it instead of the page behind it. */
  function keepFocusInMenu(e) {
    const menu = document.getElementById('mp-sidebar');
    const stops = [...menu.querySelectorAll('a[href], button, summary')].filter((el) => el.checkVisibility()); // what a closed list holds still has a size
    const at = document.activeElement;
    const edge = e.shiftKey ? stops[0] : stops[stops.length - 1];
    if (menu.contains(at) && at !== edge) return;
    e.preventDefault();
    stops[e.shiftKey ? stops.length - 1 : 0]?.focus();
  }

  /** The name in the menu, and the chosen icon in front of it. */
  function renderBrand() {
    document.querySelectorAll('#mp-sidebar .mp-brand-left, #mp-mobile-topbar .mp-brand-left').forEach((brand) => {
      brand.querySelector('.mp-brand-title').textContent = state.brandName || 'BetterMoodle';
      const holder = brand.querySelector('.mp-brand-logo');
      holder.toggleAttribute('data-icon', state.brandIcon);
      if (state.brandIcon) holder.replaceChildren(BetterMoodleUI.logo(state.toolbarIcon, 30));
      else holder.innerHTML = svgLogoMark(brand.closest('#mp-sidebar') ? 16 : 15);
    });
  }

  function markActiveView() {
    const view = isTasksView() ? 'tasks' : (isDashboardRoute() ? 'dashboard' : '');
    document.body.toggleAttribute('data-mp-tasks', view === 'tasks');
    document.querySelectorAll('#mp-sidebar [data-mp-view]').forEach((link) => {
      const active = link.dataset.mpView === view;
      link.classList.toggle('active', active);
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  /** The textbook cover of a course. labelled: with its name on it, only for the bookshelf, where the name stands nowhere else. */
  function courseCover(id, name = '', labelled = false) {
    // The course's own name decides the picture, so that it is the same in every list.
    const title = (state.cachedCourses || []).find((c) => String(c.id) === String(id))?.title || name;
    const [plate, ink] = (id && BetterMoodleCovers.labelColours(id)) || [];
    const label = labelled && name && state.coverLabels ? `<span class="mp-cover-label"${plate ? ` style="background:${plate};color:${ink}"` : ''}>${escapeHtml(name)}</span>` : '';
    return `<span class="mp-cover" aria-hidden="true">${id ? BetterMoodleCovers.draw(id, title, Boolean(label)).outerHTML : ''}${label}</span>`;
  }

  /** What a course is called, or nothing. Only the breadcrumbs say it of this very page: every menu has links to other courses. */
  function courseTitle(id) {
    const crumb = partsOfMoodle('.breadcrumb a[href*="/course/view.php"]').find((a) => new URL(a.href).searchParams.get('id') === String(id));
    return (state.cachedCourses || []).find((c) => String(c.id) === String(id))?.title || crumb?.title || textOf(crumb).replace(/\s+/g, ' ').trim();
  }

  /** The name the user gave the course in the settings, or its own. */
  function courseName(id, name) {
    return state.courseStyles[id]?.name || name || '';
  }

  /** The cover at the top of a course or an activity, when the covers change in the settings. */
  function redrawHeaderCover() {
    const old = document.querySelector('.mp-course-hero-top > .mp-cover');
    if (!old) return;
    const holder = document.createElement('template');
    holder.innerHTML = courseCover(getCurrentCourseId(), old.dataset.name);
    holder.content.firstElementChild.dataset.name = old.dataset.name || '';
    old.replaceWith(holder.content.firstElementChild);
  }

  /** The name of the course at the top of its pages, when the user gives it another one. */
  function renameHeader() {
    document.querySelectorAll('[data-mp-course-title]').forEach((el) => { el.textContent = courseName(getCurrentCourseId(), el.dataset.mpCourseTitle); });
  }

  function courseColour(id) {
    return id ? BetterMoodleCovers.colourOf(id) : 'none';
  }

  /** What stands before a task: the cover of its course, or in the original look a bar in its colour. */
  function courseMark(id, name) {
    return isOriginalLook() ? `<span class="mp-task-bar" data-colour="${courseColour(id)}" aria-hidden="true"></span>` : courseCover(id, name);
  }

  /** The courses to show, the pinned ones first. */
  function shownCourses() {
    const rank = (c) => (state.pinnedCourses.includes(c.id) ? 0 : 1);
    return state.cachedCourses.filter((c) => !state.courseStyles[c.id]?.hidden)
      .sort((a, b) => rank(a) - rank(b) || BetterMoodleI18n.compare(courseName(a.id, a.title), courseName(b.id, b.title)));
  }

  /** How many tasks of a course are still to be done. Only right after they were read: an old number would be wrong. */
  function openTasksOf(courseId) {
    const now = Math.floor(Date.now() / 1000);
    return tasks.fresh ? tasks.all.filter((t) => t.courseId === String(courseId) && BetterMoodleTasks.isOpen(t, now)).length : 0;
  }

  function renderSidebarCourses() {
    const list = document.getElementById('mp-sidebar-courses');
    const countEl = document.getElementById('mp-sb-course-count');
    if (!list || !countEl) return; // a visitor's menu has none

    const courses = shownCourses();
    const pinnedSet = new Set(state.pinnedCourses);
    const currentCourseId = getCurrentCourseId();

    countEl.textContent = String(courses.length);
    list.innerHTML = '';

    courses.forEach((c) => {
      const open = openTasksOf(c.id);
      const isPinned = pinnedSet.has(c.id);
      const isActive = Boolean(currentCourseId) && String(c.id) === currentCourseId;
      const row = document.createElement('div');
      row.className = `mp-sb-course-item ${isActive ? 'active' : ''}`;
      row.innerHTML = `
        <a href="${escapeAttr(c.url)}" class="mp-sb-course-link" title="${escapeAttr(c.title)}"${isActive ? ' aria-current="page"' : ''}>${courseCover(c.id, c.title)}<span>${escapeHtml(courseName(c.id, c.title))}</span></a>
        ${open && state.sidebarCounts && !isOriginalLook() ? `<span class="mp-sb-count" title="${tr('{1} teendő', open)}">${open}</span>` : ''}
        <button type="button" class="mp-sb-pin ${isPinned ? 'pinned' : ''}" title="${isPinned ? tr('Kitűzés levétele') : tr('Kitűzés')}" aria-label="${isPinned ? tr('Kitűzés levétele') : tr('Kitűzés')}: ${escapeAttr(c.title)}">${svgIcon(isPinned ? 'star-filled' : 'star', 13)}</button>
      `;
      row.querySelector('.mp-sb-pin').addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleCoursePin(c.id, c.title);
      });
      list.appendChild(row);
    });
  }

  function toggleCoursePin(courseId, title) {
    const set = new Set(state.pinnedCourses || []);
    if (set.has(courseId)) {
      set.delete(courseId);
      showToast(tr('Eltávolítva a kitűzöttek közül: {1}', title));
    } else {
      set.add(courseId);
      showToast(tr('Kitűzve a tetejére: {1}', title));
    }
    saveState({ pinnedCourses: Array.from(set) });
    renderSidebarCourses();
    renderDashboardHub();
  }

  // ---- Settings window (core/settings.js), fetched when it is first opened ----
  const BetterMoodleSettingsWindow = () => globalThis.BetterMoodleSettings?.window;

  /** Runs more of the extension's own scripts in this page. The background script knows which files belong to a part. */
  const loading = {};
  function loadPart(part) {
    // Two clicks wait for the same scripts.
    loading[part] ??= (async () => {
      try {
        const answer = await chrome.runtime.sendMessage({ type: 'LOAD_PART', part, language: BetterMoodleI18n.language });
        if (answer?.ok) return true;
      } catch (_) {}
      loading[part] = null;
      showToast(tr('A BetterMoodle frissült. Töltsd újra az oldalt.'), 'refresh');
      return false;
    })();
    return loading[part];
  }

  let settingsOpener = null;
  async function openSettings(section) {
    if (!BetterMoodleSettingsWindow()) settingsOpener = document.activeElement;
    if (!globalThis.BetterMoodleSettings && !(await loadPart('settings'))) return null;
    const { root } = settingsHost;
    return BetterMoodleSettings.open(settingsHost, root(), section);
  }

  const settingsHost = {
    root: () => ensureShadowShell().getElementById('mp-modal-root').parentNode,
    state: () => state,
    apply(patch) {
      Object.assign(state, patch);
      return () => showChanges(patch);
    },
    save: saveState,
    moodle: getWwwroot,
    /** After a change of language. The settings open again on the page they were on (dressPage). */
    reload(at) {
      try { sessionStorage.setItem('bm_reopen', at); } catch (_) {}
      window.location.reload();
    },
    toast: showToast,
    ask: (message) => chrome.runtime.sendMessage(message),
    pattern: BetterMoodleUI.pattern,
    isKnown: () => pluginPage.isKnown(),
    know() {
      saveState({ pluginSites: [...state.pluginSites, getWwwroot()] });
      syncPlugins();
    },
    courses: () => (state.cachedCourses || []).map(({ id, title }) => ({ id: String(id), title })),
    findPeople,
    onClose() {
      const from = settingsOpener;
      settingsOpener = null;
      from?.focus({ preventScroll: true });
      if (document.activeElement !== from || from === document.body) triggerRoot?.getElementById('mp-top-cust-btn')?.focus({ preventScroll: true });
    }
  };

  function toggleSettings() {
    const open = BetterMoodleSettingsWindow();
    if (open) open.close();
    else openSettings();
  }

  /** The button says which keys open the window; the user can change them. */
  function showShortcutHints() {
    const trigger = triggerRoot?.getElementById('mp-top-cust-btn');
    if (trigger) trigger.title = tr('Testreszabás{1}', state.shortcutsOn && state.shortcuts.settings ? ` (${state.shortcuts.settings})` : '');
  }

  // ---- Notifications (content/notices.js, content/notices-panel.js), fetched when they are first opened ----
  // Moodle's own bell is in the bar at the top, which this look hides. It is still in the page, with the number on it.
  const moodleBell = () => document.getElementById('nav-notification-popover-container');
  let unreadNotices = null; // null: this Moodle has no notifications, or nobody is signed in

  /** On the bell beside Testreszabás and in the menu. */
  function showNoticeCount() {
    const count = unreadNotices > 99 ? '99+' : String(unreadNotices || '');
    const label = unreadNotices ? tr('Értesítések, {1} olvasatlan', unreadNotices) : tr('Értesítések');
    for (const button of [triggerRoot?.getElementById('mp-top-bell'), document.getElementById('mp-sb-notices')]) {
      if (!button) continue;
      button.hidden = unreadNotices === null || !state.overhaulMode;
      button.querySelector('b').textContent = count;
      button.setAttribute('aria-label', label);
      if (button.id === 'mp-top-bell') button.title = label;
    }
    // On a phone the bell takes the place of signing out, which is in the menu as well.
    document.getElementById('mp-mobile-topbar')?.classList.toggle('has-bell', unreadNotices !== null);
  }
  async function countNotices() {
    if (isLoginRoute() || !getSesskey() || BetterMoodleAdmin.here().visitor) return;
    const own = moodleBell();
    if (own) unreadNotices = parseInt(own.querySelector('[data-region="count-container"]')?.textContent, 10) || 0;
    else {
      // A theme can leave the bell out. The question goes on its own, so that a refusal stops nothing else.
      const [answer] = (await askMoodle([['message_popup_get_unread_popup_notification_count', { useridto: noticeUser() }]]).catch(() => null)) || [];
      if (!answer || answer.error) return;
      unreadNotices = Number(answer.data) || 0;
    }
    showNoticeCount();
  }
  function noticeUser() {
    if (moodleBell()?.dataset.userid) return Number(moodleBell().dataset.userid);
    for (const sc of document.querySelectorAll('script:not([src])')) {
      const m = /"wwwroot"\s*:[^\n]*?"userId"\s*:\s*(\d+)/.exec(sc.textContent || '');
      if (m) return Number(m[1]);
    }
    return 0;
  }

  /** from: the button that gets the focus back afterwards. */
  async function openNotices(from) {
    if (!(await loadPart('notices'))) return;
    const user = noticeUser();
    const whose = `${getWwwroot()} ${user}`;
    BetterMoodleNoticesPanel.open({
      within: ensureShadowShell(),
      notices: new BetterMoodleNotices({
        root: getWwwroot(), user, gone: state.noticesGone[whose],
        keep: (gone) => saveState({ noticesGone: { ...state.noticesGone, [whose]: gone } }),
        async ask(name, args) {
          const [answer] = (await askMoodle([[name, args]])) || [];
          if (!answer || answer.error) throw new Error(answer?.exception?.message || name);
          return answer.data;
        }
      }),
      all: moodleUrl('/message/output/popup/notifications.php'),
      icon: (type) => (type ? getModIconName(type) : 'bell'),
      picture: isOriginalLook() ? null : () => BetterMoodleCovers.picture('repulo', BetterMoodleCovers.inksOf(state.coverInks)[1]),
      moves: mayMove(),
      onCount(unread) { unreadNotices = unread; showNoticeCount(); },
      onClose() {
        if (window.location.hash === NOTICES_HASH) window.history.replaceState(null, '', window.location.pathname + window.location.search);
        if (from instanceof HTMLElement) from.focus({ preventScroll: true });
      }
    });
  }

  function toggleOverhaulMode() {
    saveState({ overhaulMode: !state.overhaulMode });
    showChanges({ overhaulMode: state.overhaulMode });
    BetterMoodleSettingsWindow()?.sync();
    showToast(state.overhaulMode ? tr('BetterMoodle megjelenés bekapcsolva') : tr('Eredeti Moodle nézet'));
  }

  // --------------------------------------------------------------------------
  // 6. Login Page, Timed-Out Relogin & Logout Confirm Overhaul
  // --------------------------------------------------------------------------
  function initLoginOverhaul() {
    document.body.setAttribute('data-mp-page', 'login');
    // Moodle 5.2+ splits the page: a stock picture on the left, the form on the right.
    // Only the form stays, and what the school wrote itself in place of Moodle's text.
    const isSplit = Boolean(document.querySelector('.login-layout-right, .login-layout-left'));
    document.body.setAttribute('data-mp-login-layout', isSplit ? 'split' : 'card');

    // Insert inside the form card, never as a flex sibling of it.
    const cardTarget = ['.loginform', '.login-container', '#region-main .card-body', '#region-main .box.generalbox', '#region-main']
      .map((sel) => document.querySelector(sel))
      .find(Boolean);
    if (!cardTarget) return;

    if (!document.getElementById('mp-login-header')) {
      const path = window.location.pathname;
      const search = window.location.search;
      const hasAlert = Boolean(document.querySelector('.loginerrors .alert, .loginform .alert-danger, .loginform .alert-warning, #loginerrormessage'));
      // After a wrong password this page leads back to itself, and Moodle's message is about that.
      let tryingAgain = search.includes('loginredirect=1');
      let cameFromCoursePage = false;
      try {
        const ref = document.referrer ? new URL(document.referrer) : null;
        const rootPath = new URL(getWwwroot()).pathname.replace(/\/+$/, '');
        tryingAgain ||= Boolean(ref?.pathname.includes('/login/'));
        // Whoever signed out or was only looking around had no session that could have expired.
        cameFromCoursePage = Boolean(ref && ref.origin === window.location.origin && !sessionStorage.getItem('bm_visitor')
          && ![`${rootPath}/`, `${rootPath}/index.php`, rootPath].includes(ref.pathname));
      } catch (_) {}
      const isLogoutPage = path.includes('/login/logout.php');
      // Whoever must choose a new password first gets no further than this page, and Moodle's own menu is hidden: the way out has to be here.
      const mayLeave = !isLogoutPage && Boolean(linkOfMoodle(':is(.usermenu, .logininfo) a[href*="/login/logout.php"]'));
      // Whoever can still sign out is signed in, as where a password is changed.
      const signedIn = mayLeave || Boolean(document.querySelector('#region-main form[action*="/login/logout.php"]'));
      const isTimedOut = !signedIn && !isLogoutPage && !tryingAgain && (hasAlert || search.includes('testsession') || search.includes('reason=') || cameFromCoursePage);

      // The site already shows its own logo / heading: only add the status banner.
      const hasOwnIdentity = Boolean(document.querySelector('#loginlogo, .login-logo, .loginform h1, .login-container h1, .login-heading'));
      const banner = isTimedOut ? `
          <div id="mp-relogin-banner" role="status">
            ${svgIcon('alert-circle', 14)}
            <span>${tr('Munkamenet lejárt — jelentkezz be a folytatáshoz')}</span>
          </div>
        ` : isLogoutPage ? `
          <div id="mp-relogin-banner" class="is-neutral" role="status">
            ${svgIcon('log-out', 14)}
            <span>${tr('Kijelentkezés megerősítése')}</span>
          </div>
        ` : '';

      if (!hasOwnIdentity || banner) {
        const header = document.createElement('div');
        header.id = 'mp-login-header';
        if (hasOwnIdentity) header.classList.add('is-banner-only');
        header.innerHTML = `
          ${hasOwnIdentity ? '' : `
            <div class="mp-login-brand">
              <span class="mp-brand-logo" aria-hidden="true">${svgLogoMark(16)}</span>
              <div class="mp-brand-text">
                <span class="mp-login-site" title="${escapeAttr(getMoodleSiteLabel())}">${escapeHtml(getMoodleSiteLabel())}</span>
                <span class="mp-login-domain">${escapeHtml(window.location.hostname)}</span>
              </div>
              ${mayLeave ? `<a href="${escapeAttr(getLogoutUrl())}" class="mp-btn">${svgIcon('log-out', 14)}<span>${tr('Kijelentkezés')}</span></a>` : ''}
            </div>
          `}
          ${banner}
        `;
        // Banner sits right under the site logo, above the "Welcome back" heading.
        const anchor = hasOwnIdentity ? cardTarget.querySelector(':scope > h1, :scope > .login-heading, :scope > h2') : null;
        cardTarget.insertBefore(header, anchor || cardTarget.firstChild);
      }
    }

    // A few closed schoolbooks stand on the card, so that this page belongs to the rest.
    const card = cardTarget.closest('.login-container, .login-wrapper, .card, .generalbox') || cardTarget;
    card.classList.toggle('mp-login-card', card.id === 'region-main'); // Moodle has no card around it, as where a password is changed
    if (!document.getElementById('mp-login-shelf')) {
      const shelf = document.createElement('div');
      shelf.id = 'mp-login-shelf';
      shelf.setAttribute('aria-hidden', 'true');
      const inks = BetterMoodleCovers.inksOf();
      ['matek', 'magyar', 'nyelv', 'biologia'].forEach((subject, i) => {
        const book = document.createElement('span');
        book.className = 'mp-cover';
        book.append(BetterMoodleCovers.picture(subject, inks[[1, 2, 3, 4][i] % inks.length]));
        shelf.append(book);
      });
      card.prepend(shelf);
    }

    const userInput = document.getElementById('username');
    const passInput = document.getElementById('password');
    if (userInput && !userInput.placeholder) userInput.placeholder = tr('Felhasználónév');
    if (passInput && !passInput.placeholder) passInput.placeholder = tr('Jelszó');

    if (userInput && userInput.value && passInput) {
      passInput.focus();
    } else if (userInput && !userInput.value) {
      userInput.focus();
    }
  }

  // --------------------------------------------------------------------------
  // 7. Custom Dashboard Workspace (/my/ and /my/courses.php) - Calendar View
  // --------------------------------------------------------------------------
  function calNoon(dateObj) {
    const d = dateObj instanceof Date ? dateObj : new Date();
    return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
  }

  function calDayKey(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function calMonthKey(year, month1to12) {
    return `${year}-${String(month1to12).padStart(2, '0')}`;
  }

  function calGetWeekStart(dateObj) {
    const d = calNoon(dateObj);
    const offset = (d.getDay() + 6) % 7; // Monday = 0
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - offset, 12, 0, 0);
  }

  function calFormatTime(tsSec) {
    if (!tsSec) return '';
    return BetterMoodleI18n.time(tsSec * 1000);
  }

  function calFormatPeriodLabel(view, cursor) {
    if (view === 'day') {
      return BetterMoodleI18n.date(cursor, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
    }
    if (view === 'week') {
      const start = calGetWeekStart(cursor);
      const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + 6, 12, 0, 0);
      if (BetterMoodleI18n.language !== 'hu') return new Intl.DateTimeFormat(BetterMoodleI18n.locale, { year: 'numeric', month: 'short', day: 'numeric' }).formatRange(start, end);
      const mFmt = new Intl.DateTimeFormat('hu-HU', { month: 'short' });
      if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
        return `${start.getFullYear()}. ${mFmt.format(start)} ${start.getDate()}–${end.getDate()}.`;
      }
      const endYear = end.getFullYear() !== start.getFullYear() ? `${end.getFullYear()}. ` : '';
      return `${start.getFullYear()}. ${mFmt.format(start)} ${start.getDate()}. – ${endYear}${mFmt.format(end)} ${end.getDate()}.`;
    }
    return BetterMoodleI18n.date(cursor, { year: 'numeric', month: 'long' });
  }

  function calShiftCursor(view, cursor, delta) {
    const y = cursor.getFullYear();
    const m = cursor.getMonth();
    const day = cursor.getDate();
    if (view === 'day') {
      return new Date(y, m, day + delta, 12, 0, 0);
    }
    if (view === 'week') {
      return new Date(y, m, day + delta * 7, 12, 0, 0);
    }
    return new Date(y, m + delta, 1, 12, 0, 0);
  }

  // Moodle names a deadline "<activity> esedékes", and an online lesson "<activity> is scheduled for". The date already says that, so the activity's own name is enough.
  function eventName(ev) {
    return htmlToText((/^(due|close|meeting_start)$/.test(ev?.eventtype) && ev.activityname) || ev?.name || ev?.popupname);
  }

  function courseIdOf(item) {
    return item.courseId || (state.cachedCourses || []).find((c) => c.title === item.courseName)?.id || '';
  }

  function parseMoodleMonthlyAjax(data) {
    const out = [];
    const weeks = Array.isArray(data?.weeks) ? data.weeks : [];
    weeks.forEach((week) => {
      const days = Array.isArray(week?.days) ? week.days : [];
      days.forEach((day) => {
        const dayTs = Number(day?.timestamp) || 0;
        const events = Array.isArray(day?.events) ? day.events : [];
        events.forEach((ev) => {
          const ts = Number(ev?.timestart) || dayTs;
          const dObj = ts ? new Date(ts * 1000) : new Date(day.year, (day.mon || 1) - 1, day.mday || 1, 12, 0, 0);
          out.push({
            id: String(ev?.id || `${ts}-${ev?.name || 'ev'}`),
            name: eventName(ev) || tr('Esemény'),
            courseId: String(ev?.course?.id || ''),
            courseName: htmlToText(ev?.course?.fullname || ev?.course?.shortname),
            url: ev?.url || ev?.viewurl || `${getWwwroot()}/calendar/view.php?view=day&course=1&time=${ts}`,
            timestamp: ts,
            dayKey: calDayKey(dObj)
          });
        });
      });
    });
    return out;
  }

  function parseMoodleCalendarHtml(htmlText) {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const out = [];
    doc.querySelectorAll('td[data-day-timestamp], [data-region="day"][data-day-timestamp]').forEach((cell) => {
      const dayTs = Number(cell.getAttribute('data-day-timestamp') || 0);
      if (!dayTs) return;
      const dayDate = new Date(dayTs * 1000);
      const dayKey = calDayKey(dayDate);
      cell.querySelectorAll('.calendarevent a, a[data-action="view-event"], [data-region="event-item"] a').forEach((link, idx) => {
        const name = textOf(link).replace(/\s+/g, ' ').trim();
        if (!name) return;
        const evWrap = link.closest('[data-event-id]');
        const evId = evWrap?.getAttribute('data-event-id') || `html-${dayTs}-${idx}`;
        out.push({
          id: String(evId),
          name,
          courseName: '',
          url: link.getAttribute('href') || `${getWwwroot()}/calendar/view.php?view=day&course=1&time=${dayTs}`,
          timestamp: dayTs,
          dayKey
        });
      });
    });
    return out;
  }

  async function fetchCalendarMonth(year, month1to12) {
    const key = calMonthKey(year, month1to12);
    if (calendarMonthCache.has(key) || calendarInFlightKeys.has(key)) return;

    const sesskey = getSesskey();
    if (!sesskey && !(window.M && window.M.cfg)) return;

    calendarInFlightKeys.add(key);
    let loadedEvents = [];
    let resolved = false;

    try {
      if (sesskey) {
        const payload = [{
          index: 0,
          methodname: 'core_calendar_get_calendar_monthly_view',
          args: {
            year: Number(year),
            month: Number(month1to12),
            courseid: 1,
            categoryid: 0,
            includenavigation: true,
            mini: false,
            day: 1
          }
        }];
        const resp = await fetch(`${getWwwroot()}/lib/ajax/service.php?sesskey=${encodeURIComponent(sesskey)}`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (resp.ok) {
          const json = await resp.json();
          const res = Array.isArray(json) ? json[0] : null;
          if (res && !res.error && res.data && Array.isArray(res.data.weeks)) {
            loadedEvents = parseMoodleMonthlyAjax(res.data);
            resolved = true;
          }
        }
      }

      if (!resolved && window.location.protocol.startsWith('http')) {
        const midSec = Math.floor(new Date(year, month1to12 - 1, 15, 12, 0, 0).getTime() / 1000);
        const pageResp = await fetch(`${getWwwroot()}/calendar/view.php?view=month&course=1&time=${midSec}`, {
          credentials: 'same-origin'
        });
        if (pageResp.ok) {
          const htmlText = await pageResp.text();
          loadedEvents = parseMoodleCalendarHtml(htmlText);
          resolved = true;
        }
      }
    } catch (_) {}

    if (resolved) {
      calendarMonthCache.set(key, loadedEvents);
    }
    calendarInFlightKeys.delete(key);

    if (resolved && document.getElementById('mp-dash-calendar')) {
      renderCalendarViewport();
    }
  }

  function ensureCalendarRangeLoaded(datesList) {
    const months = new Map();
    datesList.forEach((d) => {
      const y = d.getFullYear();
      const m = d.getMonth() + 1;
      months.set(calMonthKey(y, m), { y, m });
    });
    months.forEach(({ y, m }) => {
      fetchCalendarMonth(y, m);
    });
  }

  function collectMergedCalendarEventsByDay(datesList) {
    const byDay = new Map();
    const seen = new Set();
    const coursesByName = new Map();

    const addEvent = (ev) => {
      if (!ev || !ev.dayKey || !ev.name) return;
      const idKey = `${ev.dayKey}#${ev.id}`;
      if (seen.has(idKey)) return;
      seen.add(idKey);
      // The same task can come from two sources with different ids, one of them without its course.
      // Two courses can also have a task of the same name on the same day.
      const nameKey = `${ev.dayKey}|${ev.name.toLowerCase()}`;
      const course = String(ev.courseId || '');
      const courses = coursesByName.get(nameKey) || new Set();
      if (courses.size > 0 && (!course || courses.has('') || courses.has(course))) return;
      courses.add(course);
      coursesByName.set(nameKey, courses);
      if (!byDay.has(ev.dayKey)) byDay.set(ev.dayKey, []);
      byDay.get(ev.dayKey).push(ev);
    };

    const monthKeys = new Set(datesList.map((d) => calMonthKey(d.getFullYear(), d.getMonth() + 1)));
    monthKeys.forEach((mk) => {
      const cached = calendarMonthCache.get(mk);
      if (Array.isArray(cached)) cached.forEach(addEvent);
    });

    (state.cachedDeadlines || []).forEach((dl) => {
      const ts = Number(dl?.timesort) || 0;
      if (!ts) return;
      addEvent({
        id: String(dl.id || `dl-${ts}`),
        name: String(dl.name || tr('Feladat')).trim(),
        courseId: dl.courseId || '',
        courseName: String(dl.courseName || '').trim(),
        url: dl.url || dl.actionUrl || `${getWwwroot()}/calendar/view.php?view=day&course=1&time=${ts}`,
        timestamp: ts,
        dayKey: calDayKey(new Date(ts * 1000))
      });
    });

    byDay.forEach((list) => {
      list.sort((a, b) => (a.timestamp - b.timestamp) || BetterMoodleI18n.compare(a.name, b.name));
    });
    return byDay;
  }

  function initDashboardOverhaul() {
    const regionMain = document.getElementById('region-main');
    if (!regionMain) return;

    if (!document.getElementById('mp-overhaul-dashboard')) {
      const hub = document.createElement('div');
      hub.id = 'mp-overhaul-dashboard';
      hub.className = 'mp-dashboard-hub';
      regionMain.insertBefore(hub, regionMain.firstChild);
    }

    renderDashboardHub();
    markActiveView();
  }

  function renderDashboardHub() {
    const hub = document.getElementById('mp-overhaul-dashboard');
    if (!hub) return;
    if (isTasksView()) {
      renderTasksPage(hub);
      return;
    }

    const nowSec = Date.now() / 1000;
    const deadlines = BetterMoodleTasks.stillDue(state.cachedDeadlines || [], nowSec).sort((a, b) => (a.timesort || Infinity) - (b.timesort || Infinity));
    const isLate = (d) => d.timesort > 0 && d.timesort < nowSec;
    const deadlineParts = [['late', tr('Lejárt, még nincs kész'), deadlines.filter(isLate)], ['coming', tr('Közelgő'), deadlines.filter((d) => !isLate(d))]];

    hub.innerHTML = `
      <div class="mp-tasks-top">
        <div class="mp-tasks-heading">${isOriginalLook() ? svgIcon('home', 16) : ''}<h1 class="mp-cal-title">${tr('Irányítópult')}</h1></div>
      </div>
      ${shelfHtml()}
      ${newVersionHtml() || sameCoversHtml()}
      <div class="mp-dash-layout"${state.dashCalendar && state.dashDeadlines ? '' : ' data-single'}${state.dashCalendar || state.dashDeadlines ? '' : ' hidden'}>
        <div class="mp-dash-main"${state.dashCalendar ? '' : ' hidden'}>
          <section id="mp-dash-calendar" class="mp-calendar-card" aria-label="${tr('Kurzusnaptár')}">
            <div class="mp-cal-header">
              <div class="mp-cal-period-row">
                <h2 class="mp-cal-period" id="mp-cal-period-label"></h2>
                <a href="${escapeAttr(moodleUrl('/calendar/view.php?view=month&course=1'))}" id="mp-cal-open-full" class="mp-cal-ext-link" title="${tr('Megnyitás a Moodle naptárában')}">${tr('Teljes naptár')}</a>
              </div>

              <div class="mp-cal-controls">
                <div class="mp-cal-nav" role="group" aria-label="${tr('Időszak léptetése')}">
                  <button type="button" class="mp-cal-nav-btn" id="mp-cal-prev" title="${tr('Előző időszak')}" aria-label="${tr('Előző időszak')}">${svgIcon('chevron-left', 14)}</button>
                  <button type="button" class="mp-cal-nav-btn" id="mp-cal-today" title="${tr('Ugrás a mai napra')}">${tr('Ma')}</button>
                  <button type="button" class="mp-cal-nav-btn" id="mp-cal-next" title="${tr('Következő időszak')}" aria-label="${tr('Következő időszak')}">${svgIcon('chevron-right', 14)}</button>
                </div>

                <div class="mp-view-toggles mp-cal-views" role="group" aria-label="${tr('Naptár nézet')}">
                  <button type="button" class="mp-view-btn" data-cal-view="month">${tr('Hónap')}</button>
                  <button type="button" class="mp-view-btn" data-cal-view="week">${tr('Hét')}</button>
                  <button type="button" class="mp-view-btn" data-cal-view="day">${tr('Nap')}</button>
                </div>
              </div>
            </div>

            <div class="mp-cal-body" id="mp-cal-body"></div>
          </section>
        </div>

        <aside id="mp-deadlines-panel" aria-label="${tr('Határidők')}"${state.dashDeadlines ? '' : ' hidden'}>
          <section id="mp-dash-grading" hidden></section>
          <div class="mp-deadlines-hdr">
            <h2>${tr('Határidők')}</h2>
          </div>
          ${deadlines.length === 0
            ? `<p class="mp-cal-empty-note">${tr('Nincs közelgő határidőd.')}</p>`
            : deadlineParts.filter(([, , items]) => items.length > 0).map(([key, title, items]) => `
              <section class="mp-tasks-part" data-part="${key}">
                <h3 class="mp-tasks-part-title"><span>${title}</span><span class="mp-search-badge tabular">${items.length}</span></h3>
                <div${isOriginalLook() ? '' : ' class="mp-tasks-rows"'}>${items.map((d, i) => renderDeadlineRowHtml(d, !isOriginalLook() && key === 'coming' && i === 0)).join('')}</div>
              </section>`).join('')}
          <a href="${TASKS_HASH}" class="mp-btn">${tr('Minden feladat')}</a>
        </aside>
      </div>
    `;

    BetterMoodleAdmin.addCourseLinks(hub);
    keepPluginsOn(hub);
    placeDeadlines();
    showGrading();
    hub.querySelector('#mp-newer-get')?.addEventListener('click', () => openSettings('nevjegy'));
    hub.querySelector('#mp-newer-leave')?.addEventListener('click', () => {
      saveState({ updateLeft: state.updateFound });
      renderDashboardHub();
      showToast(tr('Rendben. A Testreszabásban, a Névjegynél később is megtalálod.'));
    });
    hub.querySelector('#mp-same-change')?.addEventListener('click', async () => {
      if (await openSettings('boritok')) BetterMoodleSettings.sameCovers();
    });
    hub.querySelector('#mp-same-keep')?.addEventListener('click', () => {
      saveState({ sameCovers: [...state.sameCovers, ...sameCovers().map((group) => group.map((c) => String(c.id)))] });
      renderDashboardHub();
      showToast(tr('Rendben, maradnak. A Testreszabásban később is átállíthatod őket.'));
    });

    hub.querySelector('#mp-cal-prev').addEventListener('click', () => {
      activeCalendarDate = calShiftCursor(activeCalendarView, activeCalendarDate, -1);
      renderCalendarViewport();
    });

    hub.querySelector('#mp-cal-today').addEventListener('click', () => {
      activeCalendarDate = calNoon(new Date());
      renderCalendarViewport();
    });

    hub.querySelector('#mp-cal-next').addEventListener('click', () => {
      activeCalendarDate = calShiftCursor(activeCalendarView, activeCalendarDate, 1);
      renderCalendarViewport();
    });

    hub.querySelectorAll('[data-cal-view]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextView = btn.dataset.calView;
        if (!['month', 'week', 'day'].includes(nextView)) return;
        activeCalendarView = nextView;
        renderCalendarViewport();
      });
    });

    const calBody = hub.querySelector('#mp-cal-body');
    calBody.addEventListener('click', (e) => {
      const targetBtn = e.target.closest('[data-cal-goto-day]');
      if (!targetBtn) return;
      const parts = (targetBtn.getAttribute('data-cal-goto-day') || '').split('-').map(Number);
      if (parts.length === 3 && parts.every(Number.isFinite)) {
        activeCalendarDate = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
        activeCalendarView = 'day';
        renderCalendarViewport();
      }
    });

    renderCalendarViewport();
    syncTopRightTriggerPosition();
  }

  /** What waits for the user's grades, above the deadlines. Only where the numbers are there at once, as with those on the books; "Eredeti" has them in Feladatok. */
  function showGrading() {
    const spot = document.getElementById('mp-dash-grading');
    if (!spot) return;
    const now = Math.floor(Date.now() / 1000);
    const over = new Set(state.cachedCourses.filter((c) => (c.end > 0 && c.end < now) || state.courseStyles[c.id]?.hidden).map((c) => c.id));
    const waiting = tasks.fresh && !isOriginalLook() ? BetterMoodleTasks.waiting(tasks.all, now, over) : [];
    spot.hidden = waiting.length === 0;
    spot.innerHTML = waiting.length === 0 ? '' : `
      <h2>${tr('Javításra vár')}</h2>
      <div class="mp-tasks-rows">${waiting.slice(0, 5).map((t) => renderTaskRowHtml(t, 'grading', now, t.grading.url)).join('')}</div>
      ${waiting.length > 5 ? `<p>${tr('és még {1} feladat', waiting.length - 5)}</p>` : ''}
    `;
  }

  /** In one column the deadlines come first: right after the shelf, before the plugins and the calendar. */
  function placeDeadlines() {
    const deadlines = document.getElementById('mp-deadlines-panel');
    const layout = document.querySelector('#mp-overhaul-dashboard .mp-dash-layout');
    if (!deadlines || !layout) return;
    const first = !isOriginalLook() && matchMedia('(max-width: 960px)').matches;
    if (first === (deadlines.parentNode === layout)) {
      if (first) dashboardPlugins.before(deadlines);
      else layout.append(deadlines);
    }
    layout.hidden = !state.dashCalendar && (first || !state.dashDeadlines);
  }

  let shelfFilled = false;
  /** The courses as books on a shelf. The look from before the textbooks has none. */
  function shelfHtml() {
    const courses = shownCourses();
    if (!state.dashCovers || isOriginalLook() || courses.length === 0) return '';
    // The books are put on the shelf once, not every time the dashboard is drawn again.
    const arriving = !shelfFilled && state.shelfArrive && mayMove();
    if (!shelfFilled) setTimeout(() => { shelfFilled = true; }, 1200);
    return `
      <section class="mp-shelf${arriving ? ' is-arriving' : ''}" aria-label="${tr('Kurzusaim')}">
        <div class="mp-shelf-row">${courses.map((c, i) => {
          const name = courseName(c.id, c.title);
          const open = openTasksOf(c.id);
          return `<a href="${escapeAttr(c.url)}" class="mp-shelf-book" data-course="${escapeAttr(c.id)}"${arriving ? ` style="--i: ${Math.min(i, 9)}"` : ''} title="${escapeAttr(c.title)}" aria-label="${escapeAttr(open ? tr('{1}, {2} teendő', name, open) : name)}">${courseCover(c.id, name, true)}${open ? `<span class="mp-shelf-mark" aria-hidden="true">${open}</span>` : ''}</a>`;
        }).join('')}</div>
      </section>
    `;
  }

  /** A later version, until it is installed or the user leaves it. */
  function newVersionHtml() {
    const version = BetterMoodleState.newVersion(state);
    if (!version || version === state.updateLeft) return '';
    return `
      <section class="mp-same" aria-label="${tr('Új változat: {1}', version)}">
        ${svgIcon('download', 20)}
        <p>${tr('Megjelent a BetterMoodle {1}. A beállításaid megmaradnak.', `<b>${version}</b>`)}</p>
        <span class="mp-same-buttons">
          <button type="button" class="mp-btn" id="mp-newer-get">${tr('Frissítem')}</button>
          <button type="button" class="mp-btn is-quiet" id="mp-newer-leave">${tr('Most nem')}</button>
        </span>
      </section>
    `;
  }

  /** Courses with the same picture on their covers, unless the user said that they may stay so. */
  const sameCovers = () => BetterMoodleCovers.twins(shownCourses(), state.sameCovers);
  function sameCoversHtml() {
    const groups = isOriginalLook() ? [] : sameCovers();
    if (!groups.length) return '';
    const courses = groups.flat();
    const name = (c) => `<b>${escapeHtml(courseName(c.id, c.title))}</b>`;
    const text = courses.length === 2 ? tr('{1} és {2} borítóján ugyanaz a rajz van.', name(courses[0]), name(courses[1]))
      : groups.length === 1 ? tr('{1} kurzusod borítóján ugyanaz a rajz van.', courses.length)
        : tr('{1} kurzusod borítóján olyan rajz van, ami egy másikon is.', courses.length);
    return `
      <section class="mp-same" aria-label="${tr('Egyforma borítók')}">
        <span class="mp-same-books">${courses.slice(0, 3).map((c) => courseCover(c.id, c.title)).join('')}</span>
        <p>${text}</p>
        <span class="mp-same-buttons">
          <button type="button" class="mp-btn" id="mp-same-change">${tr('Lecserélem')}</button>
          <button type="button" class="mp-btn is-quiet" id="mp-same-keep">${tr('Maradjon így')}</button>
        </span>
      </section>
    `;
  }

  /** The bookmarks of the books, when the tasks arrive after the shelf. */
  function markShelf() {
    for (const book of document.querySelectorAll('a.mp-shelf-book[data-course]')) {
      const open = openTasksOf(book.dataset.course);
      const mark = book.querySelector('.mp-shelf-mark');
      if (String(open || '') === (mark?.textContent || '')) continue;
      mark?.remove();
      const name = courseName(book.dataset.course, book.title);
      book.setAttribute('aria-label', open ? tr('{1}, {2} teendő', name, open) : name);
      if (open) book.append(Object.assign(document.createElement('span'), { className: 'mp-shelf-mark is-new', textContent: open, ariaHidden: 'true' }));
    }
  }

  function renderCalendarViewport() {
    const calEl = document.getElementById('mp-dash-calendar');
    const bodyEl = document.getElementById('mp-cal-body');
    const periodEl = document.getElementById('mp-cal-period-label');
    const fullLink = document.getElementById('mp-cal-open-full');
    if (!calEl || !bodyEl) return;

    activeCalendarView = activeCalendarView || state.calendarView;
    const view = activeCalendarView;
    const cursor = calNoon(activeCalendarDate);
    const todayKey = calDayKey(calNoon(new Date()));

    if (periodEl) {
      periodEl.textContent = calFormatPeriodLabel(view, cursor);
    }

    if (fullLink) {
      const cursorSec = Math.floor(cursor.getTime() / 1000);
      fullLink.href = `${getWwwroot()}/calendar/view.php?view=${view}&course=1&time=${cursorSec}`;
    }

    calEl.querySelectorAll('[data-cal-view]').forEach((btn) => {
      const isActive = btn.dataset.calView === view;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    let rangeDates = [];
    if (view === 'day') {
      rangeDates = [cursor];
    } else if (view === 'week') {
      const weekStart = calGetWeekStart(cursor);
      for (let i = 0; i < 7; i++) {
        rangeDates.push(new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + i, 12, 0, 0));
      }
    } else {
      const firstOfMonth = new Date(cursor.getFullYear(), cursor.getMonth(), 1, 12, 0, 0);
      const leadingDays = (firstOfMonth.getDay() + 6) % 7;
      const gridStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - leadingDays, 12, 0, 0);
      const daysInMonth = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0).getDate();
      const cellCount = leadingDays + daysInMonth > 35 ? 42 : 35;
      for (let i = 0; i < cellCount; i++) {
        rangeDates.push(new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i, 12, 0, 0));
      }
    }

    ensureCalendarRangeLoaded(rangeDates);
    const eventsByDay = collectMergedCalendarEventsByDay(rangeDates);

    if (view === 'day') {
      bodyEl.innerHTML = renderCalendarDayHtml(cursor, eventsByDay);
    } else if (view === 'week') {
      bodyEl.innerHTML = renderCalendarWeekHtml(rangeDates, todayKey, eventsByDay);
    } else {
      bodyEl.innerHTML = renderCalendarMonthHtml(rangeDates, cursor.getMonth(), todayKey, eventsByDay);
    }
  }

  function renderCalendarMonthHtml(cells, activeMonthIndex, todayKey, eventsByDay) {
    const fullNames = BetterMoodleI18n.weekdays('long');
    const headerHtml = BetterMoodleI18n.weekdays('short').map((shortName, idx) => `
      <div class="mp-cal-weekday" title="${fullNames[idx]}">${shortName}</div>
    `).join('');

    const cellsHtml = cells.map((d) => {
      const key = calDayKey(d);
      const isOutside = d.getMonth() !== activeMonthIndex;
      const isToday = key === todayKey;
      const dayEvents = eventsByDay.get(key) || [];
      const visible = dayEvents.slice(0, 3);
      const extraCount = dayEvents.length - visible.length;

      return `
        <div class="mp-cal-day-cell ${isOutside ? 'is-outside' : ''} ${isToday ? 'is-today' : ''}">
          <div class="mp-cal-day-top">
            <button type="button" class="mp-cal-day-num tabular" data-cal-goto-day="${key}" title="${tr('Napi nézet: {1}', key)}">
              ${d.getDate()}
            </button>
            ${dayEvents.length > 0 ? `<span class="mp-cal-day-dot" aria-hidden="true"></span>` : ''}
          </div>
          <div class="mp-cal-day-events">
            ${visible.map((ev) => {
              const tStr = calFormatTime(ev.timestamp);
              const tip = `${tStr ? tStr + ' ' : ''}${ev.name}${ev.courseName ? ' (' + ev.courseName + ')' : ''}`;
              return `
                <a href="${escapeAttr(ev.url)}" class="mp-cal-event-pill" data-colour="${courseColour(courseIdOf(ev))}" title="${escapeAttr(tip)}">
                  ${isOriginalLook() ? courseMark(courseIdOf(ev)) : ''}
                  <span class="mp-cal-ev-name">${escapeHtml(ev.name)}</span>
                  ${tStr && !isOriginalLook() ? `<span class="mp-cal-ev-time">${escapeHtml(tStr)}</span>` : ''}
                </a>
              `;
            }).join('')}
            ${extraCount > 0 ? `
              <button type="button" class="mp-cal-more-btn tabular" data-cal-goto-day="${key}" title="${tr('Összes esemény megtekintése ezen a napon')}">
                ${tr('+{1} további', extraCount)}
              </button>
            ` : ''}
          </div>
        </div>
      `;
    }).join('');

    return `
      <div class="mp-cal-month-grid" role="grid" aria-label="${tr('Havi naptár')}">
        ${headerHtml}
        ${cellsHtml}
      </div>
    `;
  }

  function renderCalendarWeekHtml(weekDays, todayKey, eventsByDay) {
    const shortFmt = new Intl.DateTimeFormat(BetterMoodleI18n.locale, { month: 'short', day: 'numeric' });
    const fullNames = BetterMoodleI18n.weekdays('long');
    return `
      <div class="mp-cal-week-list">
        ${weekDays.map((d, idx) => {
          const key = calDayKey(d);
          const isToday = key === todayKey;
          const dayEvents = eventsByDay.get(key) || [];
          return `
            <div class="mp-cal-week-row ${isToday ? 'is-today' : ''}">
              <div class="mp-cal-week-day-col">
                <button type="button" class="mp-cal-week-day-btn" data-cal-goto-day="${key}" title="${tr('Napi nézet megnyitása')}">
                  <span class="mp-cal-week-name">${fullNames[idx]}</span>
                  <span class="mp-cal-week-date tabular">${escapeHtml(shortFmt.format(d))}</span>
                </button>
              </div>
              <div class="mp-cal-week-events">
                ${dayEvents.length === 0
                  ? `<span class="mp-cal-no-ev">${tr('Nincs esemény')}</span>`
                  : dayEvents.map((ev) => renderCalendarDetailItemHtml(ev)).join('')}
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderCalendarDayHtml(dayDate, eventsByDay) {
    const dayEvents = eventsByDay.get(calDayKey(dayDate)) || [];

    return `
      <div>
        ${dayEvents.length === 0
          ? `<p class="mp-cal-empty-note">${tr('Ezen a napon nincs esemény vagy határidő.')}</p>`
          : `<div class="mp-cal-detail-list">${dayEvents.map((ev) => renderCalendarDetailItemHtml(ev)).join('')}</div>`}
      </div>
    `;
  }

  function renderCalendarDetailItemHtml(ev) {
    const tStr = calFormatTime(ev.timestamp);
    if (isOriginalLook()) {
      return `
        <a href="${escapeAttr(ev.url)}" class="mp-cal-detail-item" title="${escapeAttr(ev.name)}">
          <span class="mp-cal-detail-time tabular">${escapeHtml(tStr)}</span>
          ${courseMark(courseIdOf(ev))}
          <span class="mp-cal-detail-info">
            <span class="mp-cal-detail-link">${escapeHtml(ev.name)}</span>
            ${ev.courseName ? `<span class="mp-cal-detail-course">${escapeHtml(courseName(courseIdOf(ev), ev.courseName))}</span>` : ''}
          </span>
        </a>
      `;
    }
    return `
      <a href="${escapeAttr(ev.url)}" class="mp-task-row" title="${escapeAttr(ev.name)}">
        ${courseMark(courseIdOf(ev), ev.courseName)}
        <span class="mp-task-main">
          <span class="mp-task-name">${escapeHtml(ev.name)}</span>
          ${ev.courseName ? `<span class="mp-task-course">${escapeHtml(courseName(courseIdOf(ev), ev.courseName))}</span>` : ''}
        </span>
        <span class="mp-task-side"><b>${escapeHtml(tStr)}</b></span>
      </a>
    `;
  }

  function renderDeadlineRowHtml(d, isNext) {
    const now = Math.floor(Date.now() / 1000);
    const due = d.timesort ? BetterMoodleTasks.dueSide(d.timesort, now) : null;
    let side = '';
    if (due && isOriginalLook()) {
      const left = d.timesort - now;
      side = `<span>${BetterMoodleTasks.dayOf(d.timesort, now)}</span><span class="mp-task-state" data-tone="${due.tone}">${left < 0 ? tr('Lejárt') : BetterMoodleTasks.timeLeft(left)}</span>`;
    } else if (due) {
      side = `<b data-tone="${due.tone}">${due.main}</b><span>${due.small}</span>`;
    }
    return `
      <a href="${escapeAttr(d.url || d.actionUrl)}" class="mp-task-row" ${isNext ? 'data-next="true"' : ''} title="${escapeAttr(d.name)}">
        ${courseMark(courseIdOf(d), d.courseName)}
        <span class="mp-task-main">
          <span class="mp-task-name">${escapeHtml(d.name)}</span>
          ${d.courseName ? `<span class="mp-task-course" title="${escapeAttr(d.courseName)}">${escapeHtml(courseName(courseIdOf(d), d.courseName))}</span>` : ''}
        </span>
        ${due ? `<span class="mp-task-side" title="${escapeAttr(new Date(d.timesort * 1000).toLocaleString(BetterMoodleI18n.locale))}">${side}</span>` : ''}
      </a>
    `;
  }

  // --------------------------------------------------------------------------
  // 7b. Feladatok: the assignments of every course on one page (/my/#bm-feladatok)
  // --------------------------------------------------------------------------
  function isTasksView() {
    return window.location.hash === TASKS_HASH && Boolean(document.getElementById('mp-overhaul-dashboard'));
  }

  function renderTasksPage(hub) {
    // Built once: a redraw of the dashboard must not empty the search field while the user types.
    if (!hub.querySelector('.mp-tasks')) {
      const original = isOriginalLook();
      const heading = `<div class="mp-tasks-heading">${original ? svgIcon('tasks', 16) : ''}<h1 class="mp-cal-title">${tr('Feladatok')}</h1></div>`;
      const search = `
        <div class="mp-search-wrapper">
          ${svgIcon('search', original ? 13 : 16)}
          <input type="text" id="mp-tasks-search" class="mp-search-input" placeholder="${original ? tr('Feladat vagy kurzus keresése') : tr('Feladat vagy kurzus')}" aria-label="${tr('Feladat vagy kurzus keresése')}" />
        </div>
        <div class="mp-cat-chips" id="mp-tasks-filters" role="group" aria-label="${tr('Szűrés')}"></div>`;
      const refresh = `<button type="button" class="mp-btn" id="mp-tasks-refresh" ${original ? '' : `title="${tr('Frissítés')}"`}>${svgIcon('refresh', original ? 13 : 14)}<span>${tr('Frissítés')}</span></button>`;
      hub.innerHTML = `
        <section class="mp-tasks" aria-label="${tr('Feladatok')}">
          ${original
            ? `<div class="mp-course-hero-top mp-tasks-top">${heading}${refresh}</div><div class="mp-course-controls">${search}</div>`
            : `<div class="mp-tasks-top">${heading}${search}${refresh}</div>`}
          <p class="mp-cal-empty-note" id="mp-tasks-note" role="status"></p>
          <div class="mp-tasks-warning" id="mp-tasks-warning" role="alert" hidden>
            ${svgIcon('alert-circle', 16)}<span></span><button type="button" class="mp-btn">${tr('Újra')}</button>
          </div>
          <div class="mp-tasks-columns">
            <div id="mp-tasks-list"></div>
            <aside id="mp-task-preview" aria-label="${tr('A kiválasztott feladat')}"></aside>
          </div>
        </section>
      `;
      hub.querySelector('#mp-tasks-search').addEventListener('input', renderTasksList);
      const refreshTasks = () => {
        tasks.pages.clear();
        loadTasks(true);
      };
      hub.querySelector('#mp-tasks-refresh').addEventListener('click', refreshTasks);
      hub.querySelector('#mp-tasks-warning button').addEventListener('click', refreshTasks);
      hub.querySelector('.mp-tasks').addEventListener('click', (e) => {
        const row = e.target.closest('[data-task-id]');
        // A plain click shows the preview where there is room for it. On the row already shown it opens the task.
        if (!row || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || row.dataset.taskId === tasks.selected) return;
        if (!document.getElementById('mp-task-preview').offsetWidth) return;
        e.preventDefault();
        tasks.selected = row.dataset.taskId;
        // Coming back from the task shows the same preview again.
        history.replaceState({ ...history.state, bmTask: tasks.selected }, '');
        markSelectedTask();
        renderTaskPreview();
        document.getElementById('mp-task-preview').scrollTop = 0;
      });
      hub.querySelector('#mp-task-preview').addEventListener('click', (e) => {
        const file = e.target.closest('[data-preview-file]');
        if (file) triggerDownload(file.dataset.previewFile, file.title);
      });
      tasks.selected = history.state?.bmTask || '';
      tasks.opened = false;
      hub.querySelector('#mp-tasks-filters').addEventListener('click', (e) => {
        const chip = e.target.closest('[data-tasks-filter]');
        if (!chip) return;
        tasks.filter = chip.dataset.tasksFilter;
        renderTasksList();
        hub.querySelector(`[data-tasks-filter="${tasks.filter}"]`)?.focus();
      });
      syncTopRightTriggerPosition();
      restoreTasks();
      loadTasks();
    }
    renderTasksList();
  }

  function renderTasksList() {
    const list = document.getElementById('mp-tasks-list');
    if (!list) return;
    const now = Math.floor(Date.now() / 1000);
    const all = tasks.all || [];
    const isPast = (t) => BetterMoodleTasks.partOf(t, now) === 'past';
    const filters = [['all', tr('Mind'), all], ['open', tr('Teendő'), all.filter((t) => BetterMoodleTasks.isOpen(t, now))], ['past', tr('Korábbi'), all.filter(isPast)]];
    const query = document.getElementById('mp-tasks-search').value.trim().toLowerCase();
    const shown = filters.find(([key]) => key === tasks.filter)[2]
      .filter((t) => `${t.name}\n${BetterMoodleNames.say(t.name)}\n${t.courseName}\n${courseName(t.courseId, '')}`.toLowerCase().includes(query));

    document.getElementById('mp-tasks-filters').innerHTML = filters.map(([key, label, items]) => `
      <button type="button" class="mp-chip tabular ${key === tasks.filter ? 'active' : ''}" data-tasks-filter="${key}" aria-pressed="${key === tasks.filter}">${label} ${isOriginalLook() ? `(${items.length})` : items.length}</button>
    `).join('');

    const refresh = document.getElementById('mp-tasks-refresh');
    refresh.disabled = tasks.loading;
    refresh.querySelector('span').textContent = tasks.loading ? tr('Betöltés...') : tr('Frissítés');

    // A list that says it shows every assignment must be loud about what is missing from it.
    const warning = document.getElementById('mp-tasks-warning');
    warning.querySelector('span').textContent = tasks.failed.length > 0 ? tr('Lehet, hogy hiányoznak feladatok. Ezt nem sikerült betölteni: {1}.', tasks.failed.join(', ')) : '';
    warning.hidden = tasks.failed.length === 0;

    let note = '';
    if (tasks.failed.length > 0) note = '';
    else if (!tasks.all) note = tasks.loading ? tr('A kurzusaid feladatainak betöltése...') : '';
    else if (all.length === 0) note = tr('Még nincs feladatod. Ha egy tanárod feladatot ad ki valamelyik kurzusodban, itt jelenik meg.');
    else if (shown.length === 0) note = query ? tr('Nincs ilyen feladat. Próbáld a feladat vagy a kurzus nevének egy másik részletével.') : tr('Itt most nincs feladat.');
    const noteEl = document.getElementById('mp-tasks-note');
    noteEl.textContent = note;
    noteEl.hidden = !note;
    showClosedCourses();

    list.innerHTML = BetterMoodleTasks.parts(shown, now).map((part) => `
      <section class="mp-tasks-part" data-part="${part.key}">
        <h2 class="mp-tasks-part-title"><span>${part.title}</span><span class="mp-search-badge tabular">${part.tasks.length}</span></h2>
        <div class="mp-tasks-rows">${part.tasks.map((t) => renderTaskRowHtml(t, part.key, now)).join('')}</div>
      </section>
    `).join('');
    markSelectedTask();
    renderTaskPreview();
    openNextTask(now);
  }

  /**
   * The preview starts with the task that is due next, or with what waits longest for a grade. Moodle counts that as a view, so it is one task, once,
   * from the finished list, and only where the preview is on the screen. Never in the name of somebody else.
   */
  function openNextTask(now) {
    if (tasks.opened || tasks.selected || tasks.loading || isOriginalLook() || BetterMoodleAdmin.here().other) return;
    if (tasks.filter === 'past' || document.getElementById('mp-tasks-search').value.trim()) return;
    if (!document.getElementById('mp-task-preview').offsetWidth) return;
    const open = BetterMoodleTasks.parts(tasks.all || [], now).filter((part) => part.key !== 'past');
    const next = (open.find((part) => part.key === 'grading') || open.find((part) => part.key === 'coming') || open[0])?.tasks[0];
    if (!next) return;
    tasks.opened = true;
    tasks.selected = next.id;
    markSelectedTask();
    renderTaskPreview();
  }

  function markSelectedTask() {
    document.querySelectorAll('.mp-tasks [data-task-id]').forEach((row) => {
      if (row.dataset.taskId === tasks.selected) row.setAttribute('aria-current', 'true');
      else row.removeAttribute('aria-current');
    });
  }

  function renderTaskPreview() {
    const pane = document.getElementById('mp-task-preview');
    if (!pane) return;
    const now = Math.floor(Date.now() / 1000);
    const t = (tasks.all || []).find((item) => item.id === tasks.selected);
    let html;
    if (t) {
      const { state, tone } = describeTask(t, BetterMoodleTasks.partOf(t, now));
      const due = t.due
        ? BetterMoodleI18n.date(t.due * 1000, { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long', hour: '2-digit', minute: '2-digit' })
        : (t.dueText || tr('Nincs határidő'));
      const left = t.due > now && !['submitted', 'graded'].includes(t.state) ? `, ${BetterMoodleI18n.lower(BetterMoodleTasks.timeLeft(t.due - now))}` : '';
      const body = `<div id="mp-preview-body">${renderTaskPageHtml(tasks.pages.get(t.id), t)}</div>`;
      const open = (more) => `<a href="${escapeAttr(t.url)}" class="mp-btn${more}">${isOriginalLook() ? svgIcon('arrow-right', 13) : ''}<span>${tr('Feladat megnyitása')}</span></a>`;
      const buttons = !t.grading ? open(' mp-btn-primary') : `
          <div class="mp-preview-buttons">
            <a href="${escapeAttr(t.grading.url)}" class="mp-btn mp-btn-primary">${isOriginalLook() ? svgIcon('check', 13) : ''}<span>${tr('Javítás')}</span></a>
            ${open('')}
          </div>`;
      html = isOriginalLook() ? `
        <div class="mp-preview-head">
          ${courseMark(t.courseId)}
          <div class="mp-task-main">
            <h2 class="mp-preview-title">${escapeHtml(t.name)}</h2>
            <span class="mp-task-course" title="${escapeAttr(t.courseName)}">${escapeHtml(taskCourse(t))}</span>
          </div>
          ${buttons}
        </div>
        <p class="mp-preview-due tabular"><span>${escapeHtml(due)}</span><span class="mp-task-state" data-tone="${tone}">${escapeHtml(left && t.state === 'todo' ? BetterMoodleTasks.timeLeft(t.due - now) : (t.state === 'todo' ? tr('Nincs beadva') : state))}</span></p>
        ${body}
      ` : `
        <div class="mp-preview-head">
          ${courseCover(t.courseId, t.courseName)}
          <div class="mp-preview-in">
            <h2 class="mp-preview-title">${escapeHtml(t.name)}</h2>
            <p class="mp-preview-course" title="${escapeAttr(t.courseName)}">${escapeHtml(taskCourse(t))}</p>
            <p class="mp-preview-when">${escapeHtml(due + left)}</p>
            <p class="mp-preview-when"><span class="mp-task-state" data-tone="${tone}">${escapeHtml(state || tr('Még nincs beadva'))}</span></p>
            ${buttons}
          </div>
        </div>
        ${body}
      `;
    } else {
      html = `
        <h2 class="mp-preview-title">${tr('Válassz egy feladatot')}</h2>
        <p class="mp-preview-hint">${tr('Itt jelenik meg a leírása, a fájljai és a beadásod állapota.')}</p>
      `;
    }
    pane.classList.toggle('is-empty', !t);
    pane.hidden = !t && !document.querySelector('.mp-task-row');
    // Drawing the same thing again would lose the place in a long description.
    if (tasks.previewHtml !== html || !pane.firstChild) {
      tasks.previewHtml = html;
      pane.innerHTML = html;
    }
    // Opening a task's page counts as seeing it, so it is only read for the task that is shown.
    if (t && pane.offsetWidth && !tasks.pages.has(t.id)) loadTaskPage(t);
  }

  async function loadTaskPage(t) {
    tasks.pages.set(t.id, { loading: true });
    let page;
    try {
      const resp = await fetch(t.url, { credentials: 'same-origin' });
      if (!resp.ok || resp.url.includes('/login/')) throw new Error('unavailable');
      page = readTaskPage(new DOMParser().parseFromString(await resp.text(), 'text/html'), t.url);
    } catch (_) {
      page = { failed: true };
    }
    tasks.pages.set(t.id, page);
    if (tasks.selected === t.id) renderTaskPreview();
  }

  // The parts of Moodle's assignment page that the preview shows, in Moodle's own words.
  function readTaskPage(page, url) {
    // Before Moodle 5.2 a locked assignment leads to the page of its course, where only one row is about it.
    const row = page.getElementById(`module-${new URL(url).searchParams.get('id')}`);
    const doc = row || (page.body.classList.contains('path-course') ? page.createElement('div') : page);
    const takeFiles = (root) => {
      const files = [...root.querySelectorAll('.fileuploadsubmission a[href*="pluginfile.php"]')]
        .map((a) => ({ name: a.textContent.trim() || tr('Fájl'), url: new URL(a.getAttribute('href'), url).href }));
      root.querySelectorAll('[id^="assign_files_tree"], .fileuploadsubmission, .fileuploadsubmissiontime').forEach((el) => el.remove());
      return files;
    };
    // A value can hold tables of its own, such as a rubric; their rows are not Moodle's.
    const readRows = (selector) => [...doc.querySelectorAll(`${selector} tr`)].filter((row) => !row.parentElement.closest('td, th')).map((row) => {
      const [label, value] = row.children;
      if (!value || value.querySelector('[class*="summary_assignsubmission_comments"]')) return null;
      // Moodle writes a long text twice: shortened, and in full behind a plus sign.
      if (value.querySelector('.hidefull')) value.querySelectorAll('.plugincontentsummary').forEach((el) => el.remove());
      value.querySelectorAll('.expandsummaryicon, a:has(> :is(.userinitials, .userpicture)), .userinitials, .userpicture, .spacer').forEach((el) => el.remove()); // a small face without its style is two letters
      const files = takeFiles(value);
      const html = cleanDescription(value, url);
      return { label: label.textContent.trim(), files, html: value.textContent.trim() === '-' ? '' : html };
    }).filter((row) => row && row.label && (row.files.length > 0 || row.html));

    const intro = doc.querySelector('#intro') || doc.querySelector('.activity-description');
    const files = intro ? takeFiles(intro) : [];
    const lock = doc.querySelector('.availabilityinfo');
    return { files, lock: lock ? cleanDescription(lock, url) : '', intro: intro ? cleanDescription(intro, url) : '', status: readRows('.submissionstatustable'), feedback: readRows('.feedbacktable') };
  }

  // A teacher's text, without what could run code, cover the page or be unreadable on a dark background.
  function cleanDescription(root, url) {
    root.querySelectorAll('script, style, link, meta, base, object, embed, form, input, button, select, textarea, svg, math, template, noscript').forEach((el) => el.remove());
    root.querySelectorAll('*').forEach((el) => {
      for (const { name, value } of [...el.attributes]) {
        if (['href', 'src', 'poster'].includes(name)) {
          let full = null;
          try { full = new URL(value, url); } catch (_) {}
          const safe = full && (/^https?:$/.test(full.protocol) || (name === 'href' && full.protocol === 'mailto:') || (el.tagName === 'IMG' && /^data:image\//.test(value)));
          if (safe) el.setAttribute(name, full.href);
          else el.removeAttribute(name);
        } else if (!['alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'controls', 'allowfullscreen', 'type', 'start', 'lang', 'dir'].includes(name)) {
          el.removeAttribute(name);
        }
      }
      if (el.tagName === 'A') {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      }
    });
    root.querySelectorAll('img:not([src]), iframe:not([src])').forEach((el) => el.remove());
    return root.textContent.trim() || root.querySelector('img, video, audio, iframe') ? root.innerHTML.trim() : '';
  }

  function renderTaskPageHtml(page, t) {
    if (!page || page.loading) return `<p class="mp-preview-hint" role="status">${tr('A feladat betöltése...')}</p>`;
    if (page.failed) return `<p class="mp-preview-hint" role="status">${tr('Ezt most nem sikerült betölteni. Nyisd meg a feladatot, vagy próbáld újra a Frissítés gombbal.')}</p>`;
    const filesHtml = (files) => files.length ? `<div class="mp-preview-files">${files.map((f) => `
      <button type="button" class="mp-btn" data-preview-file="${escapeAttr(f.url)}" title="${escapeAttr(f.name)}">${svgIcon('download', 13)}<span>${escapeHtml(f.name)}</span></button>
    `).join('')}</div>` : '';
    const rowsHtml = (title, rows) => rows.length ? `
      <h3 class="mp-preview-label">${title}</h3>
      <dl class="mp-preview-rows">${rows.map((r) => `<dt>${escapeHtml(r.label)}</dt><dd class="mp-preview-text no-overflow">${r.html}${filesHtml(r.files)}</dd>`).join('')}</dl>
    ` : '';
    return `
      ${page.lock ? `<div class="mp-preview-text no-overflow">${page.lock}</div>` : ''}
      <h3 class="mp-preview-label">${tr('Leírás')}</h3>
      ${page.intro ? `<div class="mp-preview-text no-overflow">${page.intro}</div>` : (page.files.length ? '' : `<p class="mp-preview-hint">${t.grading ? tr('Ennek a feladatnak nincs leírása.') : tr('A tanárod nem írt leírást.')}</p>`)}
      ${filesHtml(page.files)}
      ${rowsHtml(tr('Beadásom'), page.status)}
      ${rowsHtml(tr('Értékelés'), page.feedback)}
    `;
  }

  /** The course of an assignment in small letters, and what is special about it. */
  function taskCourse(t) {
    return [courseName(t.courseId, t.courseName), t.hidden && tr('rejtett'), t.locked && tr('zárolt')].filter(Boolean).join(', ');
  }

  function describeTask(t, part) {
    if (t.grading) return { state: [BetterMoodleTasks.handedIn(t.grading), BetterMoodleTasks.toGrade(t.grading)].filter(Boolean).join(', '), tone: t.grading.waiting ? 'soon' : '' };
    if (t.state === 'graded') return { state: tr('Értékelve: {1}', t.grade), tone: 'done' };
    if (t.state === 'submitted') return { state: tr('Beadva'), tone: 'done' };
    if (t.shut && t.state !== 'unknown') return { state: tr('Most nem adható be'), tone: '' };
    if (t.state === 'draft') return { state: tr('Piszkozat'), tone: 'soon' };
    if (t.state === 'reopened') return { state: tr('Újranyitva'), tone: 'soon' };
    if (t.state === 'todo') return { state: tr('Még nincs beadva'), tone: part === 'late' ? 'late' : '' };
    return { state: t.stateText, tone: '' };
  }

  function renderTaskRowHtml(t, part, now, url = t.url) {
    const { state, tone } = describeTask(t, part);
    // Hungarian writes months small in the middle of a line, the other languages do not.
    const inLine = (day) => (t.due && BetterMoodleI18n.language === 'hu' ? BetterMoodleI18n.lower(day) : day);
    let side;
    if (isOriginalLook()) {
      const coming = part === 'coming';
      const time = coming ? ` ${BetterMoodleI18n.time(t.due * 1000)}` : '';
      const open = t.state === 'todo';
      side = {
        when: t.due ? BetterMoodleTasks.dayOf(t.due, now) + time : t.dueText,
        state: open && coming ? BetterMoodleTasks.timeLeft(t.due - now) : open && !t.shut ? tr('Nincs beadva') : state,
        tone: open && coming && t.due - now < 86400 ? 'soon' : tone
      };
    } else if (part === 'grading') {
      const day = t.due ? BetterMoodleTasks.dayOf(t.due, now) : '';
      // "Tegnap" and the like are small in the middle of a line in every language, a month is not.
      const small = [BetterMoodleTasks.handedIn(t.grading), /\d/.test(day) ? inLine(day) : day.toLowerCase()];
      side = { main: BetterMoodleTasks.toGrade(t.grading), small: small.filter(Boolean).join(', '), tone: '' };
    } else if (part === 'late' || part === 'coming') {
      side = BetterMoodleTasks.dueSide(t.due, now);
      if (t.grading) side.tone = ''; // the hurry is the students'
      // That it is not handed in yet goes without saying here; anything else does not.
      if (t.state !== 'todo' && state) side.small += `, ${BetterMoodleI18n.lower(state)}`;
    } else {
      side = { main: state, small: inLine(t.due ? BetterMoodleTasks.dayOf(t.due, now) : t.dueText), tone: tone === 'done' ? '' : tone };
    }
    return `
      <a href="${escapeAttr(url)}" class="mp-task-row" data-task-id="${escapeAttr(t.id)}" title="${escapeAttr(t.name)}">
        ${courseMark(t.courseId, t.courseName)}
        <span class="mp-task-main">
          <span class="mp-task-name">${escapeHtml(t.name)}</span>
          <span class="mp-task-course" title="${escapeAttr(t.courseName)}">${escapeHtml(taskCourse(t))}</span>
        </span>
        <span class="mp-task-side">
          ${side.when ? `<span class="mp-task-when">${escapeHtml(side.when)}</span>` : ''}
          ${side.state ? `<span class="mp-task-state" data-tone="${side.tone}">${escapeHtml(side.state)}</span>` : ''}
          ${side.main ? `<b data-tone="${side.tone}">${escapeHtml(side.main)}</b>` : ''}
          ${side.small ? `<span>${escapeHtml(side.small)}</span>` : ''}
        </span>
      </a>
    `;
  }

  // Kept for this tab and this sign-in only: the next person at a shared computer must not see it.
  function restoreTasks() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('bm_tasks') || 'null');
      if (saved && saved.key === getSesskey()) {
        tasks.all = saved.all;
        tasks.at = saved.at || 0;
        tasks.failed = saved.failed || [];
        tasks.closed = saved.closed || [];
      }
    } catch (_) {}
  }

  function keepTasks() {
    const { at, all, failed, closed } = tasks;
    sessionStorage.setItem('bm_tasks', JSON.stringify({ key: getSesskey(), at, all, failed, closed }));
  }

  // What Moodle said about single assignments, by their numbers. For this tab and this sign-in only too: the next person may have no more time for the same one.
  function recallSaid() {
    try {
      const saved = JSON.parse(sessionStorage.getItem('bm_said'));
      if (saved?.key === getSesskey()) return saved.said;
    } catch (_) {}
    return {};
  }

  /**
   * Asks Moodle about assignments that would be called late, and adds what it says to `said`. In trouble that stays as it was.
   * With `grades` also which ones have their grade although nothing was handed in; Feladatok knows that already.
   */
  async function askAbout(open, said, grades = false) {
    if (open.length === 0) return;
    try {
      const found = await BetterMoodleTasks.lookUp(open, said, askMoodle, Math.floor(Date.now() / 1000));
      const lists = grades && await fetchTasks([...new Set(open.map((t) => t.courseId))].map((id) => ({ id, title: '' })), true);
      for (const t of lists?.found || []) if (found[t.id]) found[t.id].graded = t.state === 'graded';
      Object.assign(said, found);
      sessionStorage.setItem('bm_said', JSON.stringify({ key: getSesskey(), said }));
    } catch (_) {}
  }

  /** The assignments with the user's own days. `again`: somebody presses "Frissítés", who may just have been given more time, or lost it. */
  async function ownDays(found, again = false) {
    await deadlinesLoaded; // that asks about the same ones
    const now = Math.floor(Date.now() / 1000);
    const said = recallSaid();
    if (again) {
      const events = eventsIn(await askMoodle(dueQuestions()).catch(() => null));
      if (events) ownDue = BetterMoodleTasks.fromEvents(events);
    }
    // The newest sixty. If somebody has more that are late, the others come the next time.
    await askAbout(BetterMoodleTasks.unsure(BetterMoodleTasks.withDays(found, ownDue, {}, now), again ? {} : said, now).slice(0, 60), said);
    return BetterMoodleTasks.withDays(found, ownDue, said, now);
  }

  /** Asks Moodle for every assignment. Called again while it is at it, it gives the same promise. */
  function loadTasks(again = false) {
    tasks.running ??= gatherTasks(again).finally(() => { tasks.running = null; });
    return tasks.running;
  }

  /**
   * The numbers on the books and in the menu, without the list being open. Only where Moodle tells everything at once:
   * reading it from every course one by one would count as a visit to each.
   */
  async function countTasks() {
    if (!state.overhaulMode || isOriginalLook() || !(state.dashCovers || state.sidebarCounts) || !getSesskey()) return;
    await coursesLoaded;
    await new Promise((resolve) => { requestIdleCallback(resolve, { timeout: 2000 }); });
    if (tasks.fresh || tasks.running || Date.now() - Number(sessionStorage.getItem('bm_one_by_one')) < 600_000) return;
    const got = await fetchTasks((state.cachedCourses || []).map((c) => ({ id: c.id, title: c.title })), true).catch(() => undefined);
    if (got === null) sessionStorage.setItem('bm_one_by_one', Date.now()); // an older Moodle, or one that only refuses now: not every page has to ask again
    if (!got || got.failed.length) return;
    const all = await ownDays(got.found);
    if (tasks.fresh || tasks.running) return;
    Object.assign(tasks, { all, failed: [], closed: got.closed, fresh: true, at: Date.now() });
    keepTasks();
    renderSidebarCourses();
    markShelf();
    showGrading();
    pluginEvent('tasks');
  }

  async function gatherTasks(again) {
    tasks.loading = true;
    tasks.failed = [];
    renderTasksList();
    try {
      await coursesLoaded;
      const courses = (state.cachedCourses || []).map((c) => ({ id: c.id, title: c.title }));
      const { found, failed, closed } = await fetchTasks(courses);
      tasks.failed = failed;
      tasks.closed = closed;
      // What failed now may have worked a moment ago.
      const missing = new Set(failed);
      tasks.all = [...await ownDays(found, again), ...(tasks.all || []).filter((t) => missing.has(t.courseName))];
      tasks.at = Date.now();
      if (found.length > 0 || failed.length === 0) keepTasks();
    } catch (_) {
      tasks.failed = [tr('a feladatok listája')];
      tasks.lost = Date.now();
    }
    tasks.loading = false;
    tasks.fresh = Boolean(tasks.all);
    tasks.at = Date.now();
    renderTasksList();
    renderSidebarCourses();
    markShelf();
    showGrading();
    if (tasks.lost !== tasks.at && !tasks.failed.includes(tr('a feladatok listája'))) pluginEvent('tasks');
  }

  function htmlToText(html) {
    return (new DOMParser().parseFromString(String(html ?? ''), 'text/html').body.textContent || '').replace(/\s+/g, ' ').trim();
  }

  // Resolves to one answer per request, up to and including the first that failed (Moodle stops there),
  // or to null when Moodle refuses the whole question, as it does for a function it does not have.
  async function askMoodle(requests) {
    const resp = await fetch(`${getWwwroot()}/lib/ajax/service.php?sesskey=${encodeURIComponent(getSesskey() || '')}`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requests.map(([methodname, args], index) => ({ index, methodname, args })))
    });
    const json = await resp.json();
    return Array.isArray(json) && json.length > 0 ? json : null;
  }

  /** Null when `atOnce` is asked for and this Moodle cannot tell it so. */
  async function fetchTasks(courses, atOnce = false) {
    const lang = document.documentElement.lang || 'en';
    const found = [];
    const failed = [];
    const closed = [];
    // English too: a course can have a language of its own. It goes first, because Moodle stops at a
    // language it does not have, and <html lang> is not always the name Moodle gives the language.
    const strings = await askMoodle(['en', getMoodleLanguage() || lang.replace('-', '_')].map((l) => ['core_get_strings', {
      strings: Object.keys(BetterMoodleTasks.STATE_STRINGS).map((stringid) => ({ stringid, component: 'assign', lang: l }))
    }]));
    const names = BetterMoodleTasks.stateNames((strings || []).flatMap((a) => a.data || []));

    const waiting = [...courses];
    while (waiting.length > 0) {
      const answers = await askMoodle(waiting.slice(0, 10).map((c) => ['core_courseformat_get_overview_information', { courseid: Number(c.id), modname: 'assign' }]));
      if (!answers || answers[0].exception?.errorcode === 'servicenotavailable') break;
      for (const answer of answers) {
        const course = waiting.shift();
        if (answer.error) failed.push(course.title);
        else {
          found.push(...BetterMoodleTasks.fromOverview(course, answer.data, names, htmlToText));
          closed.push(...BetterMoodleTasks.closedIn(course, answer.data, htmlToText));
        }
      }
    }

    if (atOnce && waiting.length > 0) return null;

    // Moodle before 5.1 has no such function. Its own list of a course's assignments has the same facts,
    // but opening it counts as a visit to the course, so it is only the second choice.
    await runWithConcurrency(waiting.map((course) => async () => {
      try {
        const resp = await fetch(`${getWwwroot()}/mod/assign/index.php?id=${encodeURIComponent(course.id)}`, { credentials: 'same-origin' });
        const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
        if (!resp.ok || resp.url.includes('/login/')) throw new Error('unavailable');
        found.push(...BetterMoodleTasks.fromPage(course, doc, names, lang));
      } catch (_) {
        failed.push(course.title);
      }
    }), 4);
    return { found, failed, closed };
  }

  // --------------------------------------------------------------------------
  // 8. Course Page Overhaul & Deep Activity Unwrapper (/course/view.php)
  // --------------------------------------------------------------------------
  function initCourseOverhaul() {
    const regionMain = document.getElementById('region-main');
    if (!regionMain) return;
    document.body.setAttribute('data-mp-page', 'course');

    const courseTitle = textOf(document.querySelector('#page-header h1, .page-header-headings h1')).trim()
      || pageTitle().replace(/^Kurzus:\s*/i, '').replace(/\s*\|\s*[^|]+$/i, '').trim();

    if (!document.getElementById('mp-course-hero')) {
      const hero = document.createElement('div');
      hero.id = 'mp-course-hero';
      hero.innerHTML = `
        <div class="mp-course-hero-top">
          ${courseCover(getCurrentCourseId(), courseTitle)}
          <div class="mp-course-hero-name">
            <a href="${escapeAttr(homePage().url)}" class="mp-back-link">${svgIcon('arrow-left', 13)}<span>${homePage().name}</span></a>
            <div class="mp-course-hero-line">
              <h1 class="mp-course-hero-title" data-mp-course-title="${escapeAttr(courseTitle)}" title="${escapeAttr(courseTitle)}">${escapeHtml(courseName(getCurrentCourseId(), courseTitle))}</h1>
              <button type="button" class="mp-rename" title="${tr('Átnevezés')}" aria-label="${tr('Átnevezés')}"${getCurrentCourseId() ? '' : ' hidden'}>${svgIcon('pencil', 16)}</button>
            </div>
          </div>
          <div class="mp-course-hero-tools" style="display:flex;gap:6px;flex-wrap:wrap;">
            ${document.querySelector('#page-header .bulkEnable') ? `<button type="button" class="mp-btn" id="mp-course-bulk">${svgIcon('check', 13)}<span>${tr('Tömeges műveletek')}</span></button>` : ''}
            <button type="button" class="mp-btn" id="mp-course-expand-all">${svgIcon('chevron-down', 13)}<span>${tr('Összes kinyitása')}</span></button>
            <button type="button" class="mp-btn" id="mp-course-collapse-all">${svgIcon('chevron-up', 13)}<span>${tr('Összes becsukása')}</span></button>
          </div>
        </div>
        <div class="mp-course-controls">
          <div class="mp-search-wrapper">
            ${svgIcon('search', 13)}
            <input type="text" id="mp-course-act-search" class="mp-search-input" placeholder="${tr('Keresés a tananyagok között')}" aria-label="${tr('Keresés a tananyagok között')}" />
          </div>
          <div class="mp-cat-chips" id="mp-course-type-filters">
            <button type="button" class="mp-chip active" data-type="all">${tr('Minden')}</button>
            <button type="button" class="mp-chip" data-type="supervideo">${tr('Videók')}</button>
            <button type="button" class="mp-chip" data-type="resource">${tr('Fájlok')}</button>
            <button type="button" class="mp-chip" data-type="assign">${tr('Feladatok')}</button>
            <button type="button" class="mp-chip" data-type="folder">${tr('Mappák')}</button>
            <button type="button" class="mp-chip" data-type="url">${tr('Linkek')}</button>
          </div>
        </div>
      `;
      hero.querySelector('.mp-cover').dataset.name = courseTitle;
      BetterMoodleStudent.addKinds(hero.querySelector('#mp-course-type-filters'));
      regionMain.insertBefore(hero, regionMain.firstChild);
      hero.querySelector('.mp-rename').addEventListener('click', renameCourseHere);
      // Moodle's own button is in the header that this one stands in for.
      hero.querySelector('#mp-course-bulk')?.addEventListener('click', () => document.querySelector('#page-header .bulkEnable')?.click());

      hero.querySelector('#mp-course-expand-all').addEventListener('click', () => {
        document.querySelectorAll('li.section a[data-for="sectiontoggler"][aria-expanded="false"], li.section button[aria-expanded="false"], .course-section-header a[aria-expanded="false"]').forEach((el) => el.click());
      });

      hero.querySelector('#mp-course-collapse-all').addEventListener('click', () => {
        document.querySelectorAll('li.section a[data-for="sectiontoggler"][aria-expanded="true"], li.section button[aria-expanded="true"], .course-section-header a[aria-expanded="true"]').forEach((el) => el.click());
      });

      hero.querySelector('#mp-course-act-search').addEventListener('input', filterCourseActivities);

      hero.querySelectorAll('#mp-course-type-filters .mp-chip').forEach((chip) => {
        chip.addEventListener('click', () => {
          hero.querySelectorAll('#mp-course-type-filters .mp-chip').forEach((c) => c.classList.remove('active'));
          chip.classList.add('active');
          activeCourseFilter = chip.dataset.type;
          filterCourseActivities();
        });
      });
    }

    unwrapCourseActivities();
  }

  /** The pencil beside the title of a course: its name can be written over right there. */
  function renameCourseHere() {
    const line = document.querySelector('#mp-course-hero .mp-course-hero-line');
    if (!line || line.querySelector('form')) return;
    const id = getCurrentCourseId();
    const title = line.querySelector('h1').dataset.mpCourseTitle;
    const form = document.createElement('form');
    form.className = 'mp-rename-form';
    form.innerHTML = `
      <input type="text" maxlength="${BetterMoodleNames.SHORT}" placeholder="${escapeAttr(title)}" value="${escapeAttr(state.courseStyles[id]?.name || '')}" aria-label="${tr('A kurzus rövid neve')}" />
      <button type="submit" class="mp-btn mp-btn-primary">${tr('Mentés')}</button>
      <button type="button" class="mp-btn">${tr('Mégse')}</button>
      <small>${tr('Csak te látod. Üresen az eredeti név marad.')}</small>
    `;
    const done = () => {
      form.remove();
      line.classList.remove('is-renaming');
      line.querySelector('.mp-rename').focus({ preventScroll: true });
    };
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const { name: _, ...rest } = state.courseStyles[id] || {};
      const name = BetterMoodleThemes.plain(form.querySelector('input').value, BetterMoodleNames.SHORT);
      const courseStyles = { ...state.courseStyles, [id]: { ...rest, ...(name && name !== title && { name }) } };
      if (!Object.keys(courseStyles[id]).length) delete courseStyles[id];
      done();
      saveState({ courseStyles });
      showChanges({ courseStyles });
      BetterMoodleSettingsWindow()?.sync();
    });
    form.addEventListener('keydown', (e) => {
      e.stopPropagation(); // Moodle's own shortcuts must not hear what is typed here
      if (e.key === 'Escape') done();
    });
    form.querySelector('button[type="button"]').addEventListener('click', done);
    line.classList.add('is-renaming');
    line.append(form);
    form.querySelector('input').select();
  }

  /**
   * The teachers of the user's courses, by the names Moodle gives them. Moodle only tells the app in one answer; a page has
   * to read the description of each course. That does not count as a visit to the course, and is only done when the list of
   * names is opened.
   */
  async function findPeople() {
    const people = new Map();
    const waiting = shownCourses().slice(0, 60);
    let answers = 0;
    await Promise.all(Array.from({ length: 4 }, async () => {
      for (let course = waiting.shift(); course; course = waiting.shift()) {
        try {
          const response = await fetch(`${getWwwroot()}/course/info.php?id=${encodeURIComponent(course.id)}`, { credentials: 'same-origin' });
          if (!response.ok || !new URL(response.url).pathname.endsWith('/course/info.php')) continue;
          const page = new DOMParser().parseFromString(await response.text(), 'text/html');
          answers++;
          page.querySelectorAll('.teachers a[href*="/user/"]').forEach((link) => {
            const name = BetterMoodleThemes.plain(link.textContent, BetterMoodleNames.LONGEST);
            if (name) people.set(name, [...new Set([...(people.get(name) || []), String(course.id)])]);
          });
        } catch (_) {}
      }
    }));
    if (!answers) return null;
    const cachedPeople = Object.fromEntries(people);
    saveState({ cachedPeople });
    return cachedPeople;
  }

  function isCourseFilterActive() {
    const q = (document.getElementById('mp-course-act-search')?.value || '').trim();
    return Boolean(q) || activeCourseFilter !== 'all';
  }

  function filterCourseActivities() {
    const q = (document.getElementById('mp-course-act-search')?.value || '').toLowerCase().trim();
    const filtering = isCourseFilterActive();
    document.querySelectorAll('li.activity').forEach((act) => {
      const named = act.querySelector('.activityname, .instancename, .activity-name-area') || act;
      const text = `${named.textContent}\n${textOf(named)}`.toLowerCase();
      const modType = getActivityModType(act);
      const qOk = !q || text.includes(q);
      const typeOk = activeCourseFilter === 'all' || modType === activeCourseFilter;
      act.classList.toggle('mp-filtered-out', !(qOk && typeOk));
    });
    // A section inside a section is an activity too: it stays while something in it is wanted.
    document.querySelectorAll('li.activity.modtype_subsection').forEach((sub) => {
      if (sub.querySelector('li.activity:not(.mp-filtered-out)')) sub.classList.remove('mp-filtered-out');
    });
    document.querySelectorAll('li.section').forEach((sec) => {
      const acts = sec.querySelectorAll('li.activity');
      const anyVisible = Array.from(acts).some((a) => !a.classList.contains('mp-filtered-out'));
      sec.classList.toggle('mp-filtered-out', filtering && !anyVisible);
    });
  }

  function getActivityModType(act) {
    for (const t of ['supervideo', 'resource', 'folder', 'assign', 'url', 'page', 'quiz', 'forum']) {
      if (act.classList.contains(`modtype_${t}`) || act.classList.contains(t)) return t;
    }
    const link = linkOfActivity(act);
    const m = link?.getAttribute('href')?.match(/\/mod\/([a-z0-9_-]+)\//);
    return m ? m[1] : 'other';
  }

  function getModIconName(modType) {
    const map = {
      assign: 'tasks',
      resource: 'file',
      folder: 'folder',
      supervideo: 'video',
      url: 'link',
      quiz: 'check',
      forum: 'message',
      page: 'book',
      lti: 'compass',
      choice: 'check',
      ...BetterMoodleStudent.KIND_ICONS
    };
    return map[modType] || 'book';
  }

  function enhanceActivityIconContainer(container, modType) {
    if (!container) return;
    const iconBox = container.querySelector('.activityiconcontainer');
    if (iconBox) {
      if (iconBox.dataset.mpIconReplaced === 'true') return;
      iconBox.dataset.mpIconReplaced = 'true';
      iconBox.innerHTML = `<span class="mp-act-icon-badge" data-mod-type="${escapeAttr(modType)}" aria-hidden="true">${svgIcon(getModIconName(modType), 18)}</span>`;
      return;
    }
    const legacyImg = container.querySelector('img.activityicon');
    if (legacyImg && !legacyImg.dataset.mpIconReplaced) {
      legacyImg.dataset.mpIconReplaced = 'true';
      const badge = document.createElement('span');
      badge.className = 'mp-act-icon-badge';
      badge.setAttribute('data-mod-type', modType);
      badge.setAttribute('aria-hidden', 'true');
      badge.innerHTML = svgIcon(getModIconName(modType), 18);
      legacyImg.replaceWith(badge);
    }
  }

  function unwrapCourseActivities() {
    const activities = Array.from(document.querySelectorAll('li.activity:not(.modtype_subsection)'));
    const { other } = BetterMoodleAdmin.here();
    const tasks = [];

    activities.forEach((act) => {
      const modType = getActivityModType(act);
      enhanceActivityIconContainer(act, modType);

      if (act.dataset.mpProcessed === 'true') return;
      act.dataset.mpProcessed = 'true';

      const link = linkOfActivity(act);
      if (!link) return;

      const href = link.href;
      // Moodle adds the activity's type to the name for screen readers.
      const title = textOf(link, '.accesshide').replace(/\s+/g, ' ').trim() || tr('Tananyag');
      const itemContainer = act.querySelector('.activity-item') || act;

      const actionsBar = document.createElement('div');
      actionsBar.className = 'mp-activity-actions';
      itemContainer.appendChild(actionsBar);

      if (modType === 'resource') {
        const directView = `${href}${href.includes('?') ? '&' : '?'}redirect=1`;
        unwrappedMediaMap.set(href, {
          title,
          sourceType: 'resource',
          canDownload: true,
          downloadUrl: directView,
          viewUrl: directView
        });

        actionsBar.innerHTML = `
          <a href="${escapeAttr(directView)}" target="_blank" rel="noopener noreferrer" class="mp-btn">${svgIcon('eye', 13)}<span>${tr('Megnyitás')}</span></a>
          <button type="button" class="mp-btn mp-res-dl-btn">${svgIcon('download', 13)}<span>${tr('Letöltés')}</span></button>
        `;
        actionsBar.querySelectorAll('a, button').forEach((el) => {
          el.addEventListener('click', (e) => e.stopPropagation());
        });
        actionsBar.querySelector('.mp-res-dl-btn').addEventListener('click', async (e) => {
          e.preventDefault();
          e.stopPropagation();
          showToast(tr('Fájl letöltésének indítása...'));
          try {
            const r = await fetch(directView, { method: 'HEAD', credentials: 'same-origin' });
            const resolved = r.url || directView;
            const dl = resolved.includes('pluginfile.php')
              ? `${resolved}${resolved.includes('?') ? '&' : '?'}forcedownload=1`
              : directView;
            triggerDownload(dl);
          } catch (_) {
            triggerDownload(directView);
          }
        });
      } else if (['supervideo', 'folder', 'assign', 'url'].includes(modType)) {
        // Moodle counts opening the page of an activity as a visit: in somebody else's name only what is asked for.
        if (state.autoUnwrap && !other) {
          tasks.push(() => fetchAndRenderActivityDetails(act, itemContainer, actionsBar, link, href, modType, title));
        } else {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'mp-btn';
          btn.innerHTML = `${svgIcon('bolt', 13)}<span>${tr('Kibontás helyben')}</span>`;
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            btn.disabled = true;
            btn.textContent = tr('Betöltés...');
            fetchAndRenderActivityDetails(act, itemContainer, actionsBar, link, href, modType, title);
          });
          actionsBar.appendChild(btn);
        }
      }
    });

    runWithConcurrency(tasks, 4);
  }

  async function runWithConcurrency(tasks, limit) {
    let idx = 0;
    async function worker() {
      while (idx < tasks.length) {
        const current = tasks[idx++];
        try { await current(); } catch (_) {}
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, tasks.length) }, worker));
  }

  let gradingHere = null;
  /** What waits for a grade in this course, by the number of the assignment. Asked once, when the first assignment turns out to be the user's to grade. */
  function gradingOfCourse() {
    gradingHere ??= fetchTasks([{ id: getCurrentCourseId(), title: '' }], true)
      .then((got) => new Map((got?.found || []).filter((t) => t.grading).map((t) => [t.id, t.grading])))
      .catch(() => new Map());
    return gradingHere;
  }

  /** Whether the user grades this assignment: then its page leads to the works. What a teacher links to in the description does not count. */
  const isGraded = (doc) => [...doc.querySelectorAll('a[href*="action=grading"], a[href*="action=grader"]')].some((a) => !a.closest('#intro, .activity-description, .no-overflow'));

  async function fetchAndRenderActivityDetails(act, itemContainer, actionsBar, mainLink, href, modType, title) {
    const resp = await fetch(href, { credentials: 'same-origin' });
    if (!resp.ok) return;
    const html = await resp.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');

    actionsBar.innerHTML = '';

    if (modType === 'supervideo') {
      const media = extractVideoSourceFromHtml(html, doc);
      if (!media) {
        actionsBar.innerHTML = `<a href="${escapeAttr(href)}" class="mp-btn">${svgIcon('video', 13)}<span>${tr('Videó megnyitása')}</span></a>`;
        return;
      }

      unwrappedMediaMap.set(href, {
        title,
        sourceType: media.type,
        canDownload: media.type !== 'youtube',
        downloadUrl: media.type !== 'youtube' ? media.downloadUrl : '',
        viewUrl: media.viewUrl,
        mediaObj: media
      });

      const drawer = document.createElement('div');
      drawer.className = 'mp-inline-drawer mp-hidden';
      itemContainer.appendChild(drawer);

      actionsBar.innerHTML = `
        <button type="button" class="mp-btn mp-inline-play-btn">${svgIcon('play', 13)}<span>${tr('Lejátszás helyben')}</span></button>
        ${media.type === 'drive' ? `
          <button type="button" class="mp-btn mp-drive-dl-btn">${svgIcon('download', 13)}<span>${tr('Letöltés')}</span></button>
          <a href="${escapeAttr(media.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn">${svgIcon('external-link', 13)}<span>Drive</span></a>
        ` : media.type === 'youtube' ? `
          <button type="button" class="mp-btn mp-yt-dl-btn">${svgIcon('download', 13)}<span>${tr('Letöltés')}</span></button>
          <a href="${escapeAttr(media.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn">${svgIcon('external-link', 13)}<span>YouTube</span></a>
        ` : `
          <button type="button" class="mp-btn mp-mp4-dl-btn">${svgIcon('download', 13)}<span>${tr('Letöltés')}</span></button>
        `}
        <a href="${escapeAttr(href)}" class="mp-btn">${svgIcon('tv', 13)}<span>${tr('Mozi nézet')}</span></a>
      `;

      actionsBar.querySelectorAll('a, button').forEach((el) => {
        el.addEventListener('click', (e) => e.stopPropagation());
      });

      const playBtn = actionsBar.querySelector('.mp-inline-play-btn');
      playBtn.addEventListener('click', () => {
        const hidden = drawer.classList.contains('mp-hidden');
        if (hidden) {
          drawer.classList.remove('mp-hidden');
          playBtn.innerHTML = `${svgIcon('square', 13)}<span>${tr('Bezárás')}</span>`;
          if (!drawer.dataset.loaded) {
            drawer.dataset.loaded = 'true';
            if (media.type === 'html5') {
              drawer.innerHTML = `<div class="mp-inline-player-wrap"><video controls autoplay src="${escapeAttr(media.embedUrl)}"></video></div>`;
            } else {
              drawer.innerHTML = `<div class="mp-inline-player-wrap"><iframe src="${escapeAttr(media.embedUrl)}" allowfullscreen allow="autoplay; fullscreen; picture-in-picture"></iframe></div>`;
            }
          }
        } else {
          drawer.classList.add('mp-hidden');
          playBtn.innerHTML = `${svgIcon('play', 13)}<span>${tr('Lejátszás helyben')}</span>`;
        }
      });

      actionsBar.querySelector('.mp-drive-dl-btn')?.addEventListener('click', () => {
        downloadDriveVideo(media.id, title);
      });
      actionsBar.querySelector('.mp-yt-dl-btn')?.addEventListener('click', () => {
        openDownloadOptionsModal(media.viewUrl, title);
      });
      actionsBar.querySelector('.mp-mp4-dl-btn')?.addEventListener('click', () => {
        triggerDownload(media.downloadUrl);
      });
    } else if (modType === 'folder') {
      const files = [];
      doc.querySelectorAll('a[href*="pluginfile.php"]').forEach((a) => {
        const rawUrl = a.href;
        const viewUrl = rawUrl.replace(/[?&]forcedownload=1/, '');
        const dlUrl = viewUrl.includes('?') ? `${viewUrl}&forcedownload=1` : `${viewUrl}?forcedownload=1`;
        const name = a.textContent.trim() || viewUrl.split('/').pop().split('?')[0];
        files.push({ name, viewUrl, dlUrl });
        unwrappedMediaMap.set(dlUrl, {
          title: name,
          sourceType: 'file',
          canDownload: true,
          downloadUrl: dlUrl,
          viewUrl,
          filename: name
        });
      });

      const folderIdInput = doc.querySelector('form[action*="download_folder.php"] input[name="id"]');
      const zipAction = doc.querySelector('form[action*="download_folder.php"]')?.getAttribute('action');

      actionsBar.innerHTML = `
        <button type="button" class="mp-btn mp-folder-toggle-btn">${svgIcon('folder', 13)}<span>${tr('Fájlok ({1})', files.length)}</span></button>
        ${folderIdInput && zipAction ? `<button type="button" class="mp-btn mp-folder-zip-btn">${svgIcon('archive', 13)}<span>${tr('Letöltés ZIP-ben')}</span></button>` : ''}
      `;

      const drawer = document.createElement('div');
      drawer.className = 'mp-inline-drawer mp-hidden';
      drawer.innerHTML = `<div class="mp-inline-file-list">${files.map((f) => `
        <div class="mp-inline-file-row">
          <span class="mp-inline-file-name" title="${escapeAttr(f.name)}">${svgIcon('file', 13)}<span>${escapeHtml(f.name)}</span></span>
          <div style="display:flex;gap:4px;flex-shrink:0;">
            <a href="${escapeAttr(f.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn mp-btn-icon" title="${tr('Megnyitás')}" aria-label="${tr('{1} megnyitása', escapeAttr(f.name))}">${svgIcon('eye', 14)}</a>
            <button type="button" class="mp-btn mp-btn-icon mp-file-dl" data-url="${escapeAttr(f.dlUrl)}" data-name="${escapeAttr(f.name)}" title="${tr('Letöltés')}" aria-label="${tr('{1} letöltése', escapeAttr(f.name))}">${svgIcon('download', 14)}</button>
          </div>
        </div>
      `).join('')}</div>`;
      itemContainer.appendChild(drawer);

      actionsBar.querySelector('.mp-folder-toggle-btn').addEventListener('click', (e) => {
        e.stopPropagation();
        drawer.classList.toggle('mp-hidden');
      });

      if (folderIdInput && zipAction) {
        actionsBar.querySelector('.mp-folder-zip-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          const zipUrl = `${zipAction}?id=${encodeURIComponent(folderIdInput.value)}`;
          triggerDownload(zipUrl);
        });
      }

      drawer.querySelectorAll('.mp-file-dl').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          triggerDownload(btn.dataset.url, btn.dataset.name);
        });
      });
    } else if (modType === 'assign') {
      const attachments = [];
      doc.querySelectorAll('.fileuploadsubmission a[href*="pluginfile.php"], #intro a[href*="pluginfile.php"]').forEach((a) => {
        const dlUrl = a.href;
        const name = a.textContent.trim() || tr('Melléklet');
        attachments.push({ name, dlUrl });
        unwrappedMediaMap.set(dlUrl, {
          title: name,
          sourceType: 'file',
          canDownload: true,
          downloadUrl: dlUrl,
          viewUrl: dlUrl,
          filename: name
        });
      });

      const grades = isGraded(doc);
      const actionUrl = `${href}${href.includes('?') ? '&' : '?'}action=${grades ? 'grading' : 'editsubmission'}`;
      actionsBar.innerHTML = `
        ${attachments.map((att) => `
          <button type="button" class="mp-btn mp-assign-dl" data-url="${escapeAttr(att.dlUrl)}" data-name="${escapeAttr(att.name)}">${svgIcon('download', 13)}<span>${escapeHtml(att.name)}</span></button>
        `).join('')}
        <a href="${escapeAttr(actionUrl)}" class="mp-btn" data-mp-hand-in>${svgIcon(grades ? 'check' : 'upload', 13)}<span>${grades ? tr('Javítás') : tr('Beadás')}</span></a>
      `;
      limitAssignmentButton(doc, actionsBar, actionsBar.lastElementChild, href);
      const handIn = !grades && BetterMoodleStudent.handInOf(doc);
      if (handIn) BetterMoodleStudent.showHandIn(actionsBar, handIn, href);
      if (grades) {
        gradingOfCourse().then((all) => {
          const grading = all.get(/[?&]id=(\d+)/.exec(href)?.[1]);
          if (!grading || !takesWorks(doc)) return;
          const waits = BetterMoodleTasks.toGrade(grading);
          actionsBar.insertAdjacentHTML('beforeend', `<span class="mp-grading-note tabular">${escapeHtml(BetterMoodleTasks.handedIn(grading))}${waits ? `, <b>${escapeHtml(waits)}</b>` : ''}</span>`);
        });
      }

      actionsBar.querySelectorAll('a, button').forEach((el) => {
        el.addEventListener('click', (e) => e.stopPropagation());
      });
      actionsBar.querySelectorAll('.mp-assign-dl').forEach((btn) => {
        btn.addEventListener('click', () => triggerDownload(btn.dataset.url, btn.dataset.name));
      });
    } else if (modType === 'url') {
      const currentHost = window.location.hostname;
      const extLink = Array.from(doc.querySelectorAll('.urlworkaround a, #region-main a[href^="http"]'))
        .find((a) => {
          try { return new URL(a.href).hostname !== currentHost; } catch (_) { return false; }
        });

      if (extLink && extLink.href) {
        let host = extLink.href;
        try { host = new URL(extLink.href).hostname; } catch (_) {}
        actionsBar.innerHTML = `<a href="${escapeAttr(extLink.href)}" target="_blank" rel="noopener noreferrer" class="mp-btn">${svgIcon('external-link', 13)}<span>${tr('Megnyitás ({1})', escapeHtml(host))}</span></a>`;
        actionsBar.querySelector('a').addEventListener('click', (e) => e.stopPropagation());
        mainLink.href = extLink.href;
        mainLink.target = '_blank';
        mainLink.rel = 'noopener noreferrer';
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8A. Substitutes: who grades and looks after a course but may not edit it, and who may do only a part of that
  // --------------------------------------------------------------------------
  /**
   * Somebody who may not edit has no switch and no settings among the tabs. The reports, the log, the works, the
   * results of a quiz and the permissions are there for them, and never for a student.
   */
  const STAFF_TAB = '.secondary-navigation :is(a[href*="/report/view.php?"], a[href*="/report/log/index.php?"], a[href*="action=grading"], a[href*="/mod/quiz/report.php?"], a[href*="/admin/roles/permissions.php?"])';
  /** Grading one answer of a quiz, and one step of its history: small windows without tabs. Only the staff finds a link to them. */
  const onStaffPage = () => partsOfMoodle(STAFF_TAB).length > 0 || document.body.matches('#page-mod-quiz-comment, #page-mod-quiz-reviewquestion');

  /**
   * The page of an assignment has a list of numbers for whoever sees the works. Where nothing can be handed in (an oral
   * exam, being there) the number of people is the only one in it.
   */
  function takesWorks(doc) {
    const numbers = [...doc.querySelectorAll('.gradingsummary td')].filter((td) => /^\d+$/.test(td.textContent.trim()));
    return numbers.length !== 1;
  }

  let closedHere = null;
  /** Why Moodle shows nothing of an assignment, by its number: in separate groups it is closed to those who are in none. */
  function closedOfCourse() {
    closedHere ??= fetchTasks([{ id: getCurrentCourseId(), title: '' }], true)
      .then((got) => new Map((got?.closed || []).map((t) => [t.id, t.reason])))
      .catch(() => new Map());
    return closedHere;
  }

  /**
   * The button of an assignment promises only what its page allows. Who sees the works without grading them can open the
   * list; who can neither see them nor hand one in gets Moodle's reason in place of the button.
   */
  function limitAssignmentButton(doc, actionsBar, button, href) {
    if (BetterMoodleAdmin.here().visitor) { // a guest may read what it asks for, no more
      button.href = href;
      button.innerHTML = `${svgIcon('eye', 13)}<span>${tr('Megnyitás')}</span>`;
      return;
    }
    if (isGraded(doc)) {
      if (doc.querySelector('a[href*="action=grader"]')) return;
      button.innerHTML = `${svgIcon('file', 13)}<span>${tr('Leadott munkák')}</span>`;
      return;
    }
    // Only for the staff: a student's button stays, whatever the page of the assignment looks like. The page of one section has no tabs, that of the assignment has.
    if (!(onStaffPage() || partsOfMoodle(STAFF_TAB, doc).length) || doc.querySelector('.submissionstatustable, a[href*="action=editsubmission"], [name="action"][value="editsubmission"]')) return;
    button.remove();
    closedOfCourse().then((all) => {
      const reason = all.get(/[?&]id=(\d+)/.exec(href)?.[1]);
      if (reason) actionsBar.insertAdjacentHTML('beforeend', `<span class="mp-grading-note">${escapeHtml(reason)}</span>`);
    });
  }

  /** Feladatok also says which courses it can tell nothing about, and why. */
  function showClosedCourses() {
    const spot = document.getElementById('mp-tasks-closed') || document.createElement('p');
    spot.id = 'mp-tasks-closed';
    spot.className = 'mp-cal-empty-note';
    const courses = new Map((tasks.closed || []).map((t) => [t.courseId, courseName(t.courseId, t.courseName)]));
    spot.textContent = courses.size ? tr('A Moodle itt nem mutatja a feladatokat, mert egyik csoportban sem vagy benne: {1}.', [...courses.values()].join(', ')) : '';
    spot.hidden = courses.size === 0;
    document.getElementById('mp-tasks-note')?.after(spot);
  }

  // --------------------------------------------------------------------------
  // 8B. Assignment & Activity Module Page Overhaul (/mod/* excluding SuperVideo)
  // --------------------------------------------------------------------------
  function enhanceModuleFileLinks() {
    document.querySelectorAll('#region-main .fileuploadsubmission a[href*="pluginfile.php"], #region-main .submissionstatustable a[href*="pluginfile.php"], #region-main #intro a[href*="pluginfile.php"]').forEach((link) => {
      if (link.closest('#mp-module-header')) return;
      link.classList.add('mp-file-pill');
      if (link.dataset.mpFileEnhanced !== 'true') {
        link.dataset.mpFileEnhanced = 'true';
        const iconSpan = document.createElement('span');
        iconSpan.className = 'mp-file-pill-icon';
        iconSpan.setAttribute('aria-hidden', 'true');
        iconSpan.innerHTML = svgIcon('file', 13);
        link.insertBefore(iconSpan, link.firstChild);
      }
    });
  }

  /** The student's grades in a course open with its book too. Not in the Eredeti look, which leaves Moodle's header there. */
  function syncGradesHeader() {
    const id = getCurrentCourseId();
    const regionMain = document.getElementById('region-main');
    if (!window.location.pathname.includes('/grade/report/user/') || !id || !regionMain) return;
    const there = document.getElementById('mp-module-header');
    document.body.classList.toggle('mp-mod-has-header', !isOriginalLook());
    if (isOriginalLook()) there?.remove();
    if (isOriginalLook() || there) return;

    const title = textOf(document.querySelector('#page-header h1')).replace(/\s+/g, ' ').trim() || tr('Kurzus');
    const name = courseName(id, title);
    const [tab] = partsOfMoodle('.secondary-navigation a[href*="/grade/report/"]');
    const header = document.createElement('div');
    header.id = 'mp-module-header';
    header.dataset.page = 'grades';
    header.innerHTML = `
      <div class="mp-course-hero-top">
        ${courseCover(id, title)}
        <div class="mp-course-hero-name">
          <a href="${escapeAttr(moodleUrl(`/course/view.php?id=${id}`))}" class="mp-back-link" title="${tr('Vissza ide: {1}', escapeAttr(title))}">${svgIcon('arrow-left', 13)}<span data-mp-course-title="${escapeAttr(title)}">${escapeHtml(name)}</span></a>
          <h1 class="mp-course-hero-title">${escapeHtml((tab?.dataset.mpLabel || tab?.textContent || '').replace(/\s+/g, ' ').trim() || tr('Pontok'))}</h1>
        </div>
      </div>
    `;
    header.querySelector('.mp-cover').dataset.name = title;
    regionMain.insertBefore(header, regionMain.firstChild);
  }

  function initModulePageOverhaul() {
    const path = window.location.pathname;
    if (!path.includes('/mod/') || path.includes('/mod/supervideo/')) return;

    const regionMain = document.getElementById('region-main');
    if (!regionMain) return;
    // An error, or somebody's posts in every course, is no activity: Moodle's own header stays.
    const ofActivity = /(?:^|\s)cmid-\d/.test(document.body.className);
    if (!getCurrentCourseId() && !ofActivity) return;

    if (!document.getElementById('mp-module-header')) {
      const courseId = getCurrentCourseId();
      // In the Classic theme the header names the course, and the activity's own name stands above its contents.
      const name = textOf(regionMain.querySelector(':scope > .header-group > .activity-title > h2') || document.querySelector('#page-header h1, .page-header-headings h1')).replace(/\s+/g, ' ').trim();
      // On a page about a whole course, such as its external tools, that is the name of the course.
      const heading = ofActivity ? null : regionMain.querySelector('[role="main"] > h2');
      const course = courseId && (courseTitle(courseId) || (ofActivity ? '' : name));
      // The page of a course that is a single activity leads right back here.
      const toCourse = courseId && !document.body.classList.contains('format-singleactivity');
      const back = toCourse ? { url: moodleUrl(`/course/view.php?id=${courseId}`), name: course || tr('Vissza') } : homePage();
      const activityTitle = (ofActivity ? name : textOf(heading).replace(/\s+/g, ' ').trim())
        || pageTitle().replace(/\s*\|\s*[^|]+$/i, '').trim()
        || tr('Tevékenység');
      const modMatch = path.match(/\/mod\/([a-z0-9_-]+)\//);
      const modType = modMatch ? modMatch[1] : 'assign';

      const datesSet = new Set();
      document.querySelectorAll('.activity-header [data-region="activity-dates"] > div, #page-header [data-region="activity-dates"] > div, [data-region="activity-dates"] div').forEach((el) => {
        if (el.children.length > 0 && el.querySelector('div')) return;
        const txt = el.textContent.replace(/\s+/g, ' ').trim();
        if (txt) datesSet.add(txt);
      });
      const datesList = Array.from(datesSet);

      const fileMap = new Map();
      document.querySelectorAll('.activity-header a[href*="pluginfile.php"], [data-region="activity-information"] a[href*="pluginfile.php"]').forEach((a) => {
        if (a.closest('.submissionstatustable, #intro, .activity-description')) return;
        const url = a.href;
        const name = textOf(a).replace(/\s+/g, ' ').trim() || url.split('/').pop().split('?')[0] || tr('Melléklet');
        if (url && !fileMap.has(url)) {
          fileMap.set(url, { url, name });
        }
      });
      const introFiles = Array.from(fileMap.values());

      const modHdr = document.createElement('div');
      modHdr.id = 'mp-module-header';
      modHdr.innerHTML = `
        <div class="mp-course-hero-top">
          ${courseId ? courseCover(courseId, course) : ''}
          <div class="mp-course-hero-name" style="min-width:0;flex:1;">
            <a href="${escapeAttr(back.url)}" class="mp-back-link" title="${tr('Vissza ide: {1}', escapeAttr(back.name))}">${svgIcon('arrow-left', 13)}<span${toCourse && course ? ` data-mp-course-title="${escapeAttr(course)}"` : ''}>${escapeHtml(toCourse ? courseName(courseId, back.name) : back.name)}</span></a>
            <div class="mp-mod-title-row">
              <span class="mp-act-icon-badge" data-mod-type="${escapeAttr(modType)}" aria-hidden="true">${svgIcon(getModIconName(modType), 18)}</span>
              <h1 class="mp-course-hero-title">${escapeHtml(activityTitle)}</h1>
            </div>
          </div>
        </div>
        ${(datesList.length > 0 || introFiles.length > 0) ? `
          <div class="mp-mod-meta-bar">
            ${datesList.map((txt) => `
              <span class="mp-mod-date-pill tabular">${svgIcon('clock', 12)}<span>${escapeHtml(txt)}</span></span>
            `).join('')}
            ${introFiles.map((f) => `
              <button type="button" class="mp-btn mp-mod-quick-dl" data-url="${escapeAttr(f.url)}" data-name="${escapeAttr(f.name)}" title="${tr('{1} letöltése', escapeAttr(f.name))}">
                ${svgIcon('download', 13)}<span>${escapeHtml(f.name)}</span>
              </button>
            `).join('')}
          </div>
        ` : ''}
      `;
      if (courseId) modHdr.querySelector('.mp-cover').dataset.name = course;
      heading?.classList.toggle('mp-said', textOf(heading).replace(/\s+/g, ' ').trim() === activityTitle);
      regionMain.insertBefore(modHdr, regionMain.firstChild);

      modHdr.querySelectorAll('.mp-mod-quick-dl').forEach((btn) => {
        btn.addEventListener('click', () => triggerDownload(btn.dataset.url, btn.dataset.name));
      });
    }

    document.body.classList.add('mp-mod-has-header');
    enhanceModuleFileLinks();
  }

  function extractVideoSourceFromHtml(html, doc) {
    if (doc) {
      const driveIf = doc.querySelector('iframe[src*="drive.google.com/file/d/"]');
      if (driveIf) {
        const m = driveIf.src.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
        if (m) return buildDriveMedia(m[1]);
      }
      const ytIf = doc.querySelector('iframe[src*="youtube.com/embed"]');
      if (ytIf) {
        const m = ytIf.src.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
        if (m) return buildYouTubeMedia(m[1]);
      }
      const vid = doc.querySelector('video source, video');
      if (vid && (vid.src || vid.getAttribute('src'))) {
        const s = vid.src || vid.getAttribute('src');
        return { type: 'html5', embedUrl: s, downloadUrl: s, viewUrl: s };
      }
    }

    const driveMatch = html.match(/drive\.google\.com(?:\\\/|\/)(?:file(?:\\\/|\/)d(?:\\\/|\/)|open\?id=)([a-zA-Z0-9_-]{15,})/);
    if (driveMatch) return buildDriveMedia(driveMatch[1]);

    const ytMatch = html.match(/(?:youtube\.com(?:\\\/|\/)(?:embed(?:\\\/|\/)|watch\?v=)|youtu\.be(?:\\\/|\/))([a-zA-Z0-9_-]{11})/);
    if (ytMatch) return buildYouTubeMedia(ytMatch[1]);

    const mp4Match = html.match(/(https?:\/\/[^\s"'\\<>]+\.(?:mp4|webm|mkv|m4v)(?:\?[^\s"'\\<>]*)?)/i);
    if (mp4Match) {
      return { type: 'html5', embedUrl: mp4Match[1], downloadUrl: mp4Match[1], viewUrl: mp4Match[1] };
    }

    return null;
  }

  function buildDriveMedia(driveId) {
    return {
      type: 'drive',
      id: driveId,
      embedUrl: `https://drive.google.com/file/d/${driveId}/preview?controls=1&autoplay=0`,
      viewUrl: `https://drive.google.com/file/d/${driveId}/view`,
      downloadUrl: `https://drive.usercontent.google.com/download?id=${driveId}&export=download`
    };
  }

  function driveIdFromDownloadUrl(url) {
    return /^https:\/\/drive\.usercontent\.google\.com\/download\?id=([\w-]+)/.exec(url || '')?.[1] || '';
  }

  function buildYouTubeMedia(videoId) {
    return {
      type: 'youtube',
      id: videoId,
      embedUrl: `https://www.youtube.com/embed/${videoId}?rel=0&controls=1`,
      viewUrl: `https://www.youtube.com/watch?v=${videoId}`,
      downloadUrl: `https://www.youtube.com/watch?v=${videoId}`
    };
  }

  // --------------------------------------------------------------------------
  // 9. SuperVideo Cinema Overhaul (/mod/supervideo/view.php)
  // --------------------------------------------------------------------------
  function initSuperVideoCinema() {
    const app = document.getElementById('app') || document.body;
    const stage = document.querySelector('main.stage') || document.getElementById('videoWrap')?.parentElement;
    const backHref = document.getElementById('btnBack')?.getAttribute('href') || homePage().url;
    const videoTitle = textOf(document.getElementById('pageTitle')).trim()
      || pageTitle().replace(/\s*\|\s*[^|]+$/i, '').trim();

    if (!document.getElementById('mp-cinema-header')) {
      const header = document.createElement('header');
      header.id = 'mp-cinema-header';
      header.innerHTML = `
        <div class="mp-cinema-left">
          <a href="${escapeAttr(backHref)}" class="mp-btn">${svgIcon('arrow-left', 13)}<span>${tr('Vissza')}</span></a>
          <h1 class="mp-cinema-title" title="${escapeAttr(videoTitle)}">${escapeHtml(videoTitle)}</h1>
        </div>
        <div class="mp-cinema-actions" id="mp-cinema-actions">
          <span class="mp-cal-empty-note">${tr('Videó keresése...')}</span>
        </div>
      `;
      app.insertBefore(header, app.firstChild);
    }

    if (stage && !document.getElementById('mp-cinema-mobile-bar')) {
      const hint = document.createElement('p');
      hint.id = 'mp-cinema-mobile-bar';
      hint.textContent = tr('Ha a videó itt nem indul el, töltsd le, vagy nyisd meg külön lapon.');
      stage.appendChild(hint);
    }

    let resolved = false;
    const tryResolve = () => {
      if (resolved) return true;
      const wrap = document.getElementById('videoWrap');
      let media = null;

      if (wrap) {
        const driveIf = wrap.querySelector('iframe[src*="drive.google.com/file/d/"]');
        const ytIf = wrap.querySelector('iframe[src*="youtube.com/embed"], iframe[id^="youtube-"], #myVideo');
        const vid = wrap.querySelector('video');
        if (driveIf) {
          const m = driveIf.src.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
          if (m) media = buildDriveMedia(m[1]);
        } else if (ytIf && ytIf.src) {
          const m = ytIf.src.match(/\/embed\/([a-zA-Z0-9_-]{11})/);
          if (m) media = buildYouTubeMedia(m[1]);
        } else if (vid && (vid.currentSrc || vid.src)) {
          const s = vid.currentSrc || vid.src;
          media = { type: 'html5', embedUrl: s, downloadUrl: s, viewUrl: s };
        }
      }

      if (!media) {
        media = extractVideoSourceFromHtml(document.documentElement.innerHTML, document);
      }

      if (media) {
        resolved = true;
        currentCinemaMedia = {
          title: videoTitle,
          sourceType: media.type,
          canDownload: media.type !== 'youtube',
          downloadUrl: media.type !== 'youtube' ? media.downloadUrl : '',
          viewUrl: media.viewUrl,
          mediaObj: media
        };
        populateCinemaActions(media, videoTitle);
        return true;
      }
      return false;
    };

    if (!tryResolve()) {
      let attempts = 0;
      clearInterval(window.__mpCinemaTimer);
      window.__mpCinemaTimer = setInterval(() => {
        attempts++;
        if (tryResolve() || attempts > 30) clearInterval(window.__mpCinemaTimer);
      }, 300);
    }
  }

  function populateCinemaActions(media, title) {
    const actions = document.getElementById('mp-cinema-actions');
    if (!actions) return;

    actions.innerHTML = `
      <button type="button" class="mp-btn mp-btn-primary" id="mp-cin-dl">${svgIcon('download', 13)}<span>${tr('Letöltés')}</span></button>
      ${media.type === 'drive' ? `
        <a href="${escapeAttr(media.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn mp-cin-more" title="Google Drive" aria-label="Google Drive">${svgIcon('external-link', 13)}<span>Google Drive</span></a>
      ` : media.type === 'youtube' ? `
        <a href="${escapeAttr(media.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn mp-cin-more" title="YouTube" aria-label="YouTube">${svgIcon('external-link', 13)}<span>YouTube</span></a>
      ` : `
        <a href="${escapeAttr(media.viewUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn mp-cin-more" title="${tr('Megnyitás új lapon')}" aria-label="${tr('Megnyitás új lapon')}">${svgIcon('external-link', 13)}<span>${tr('Megnyitás új lapon')}</span></a>
      `}
      <button type="button" class="mp-btn mp-cin-more" id="mp-cin-copy" title="${tr('Link másolása')}" aria-label="${tr('Link másolása')}">${svgIcon('copy', 13)}<span>${tr('Link másolása')}</span></button>
      <button type="button" class="mp-btn mp-cin-more" id="mp-cin-map" title="${tr('Megtekintési térkép')}" aria-label="${tr('Megtekintési térkép')}">${svgIcon('map', 13)}<span>${tr('Megtekintési térkép')}</span></button>
    `;

    actions.querySelector('#mp-cin-dl').addEventListener('click', () => handleCinemaDownload(media, title));
    actions.querySelector('#mp-cin-copy').addEventListener('click', () => {
      navigator.clipboard.writeText(media.viewUrl).then(() => showToast(tr('A videó linkje a vágólapra került')));
    });
    actions.querySelector('#mp-cin-map').addEventListener('click', () => {
      const mapEl = document.getElementById('map-visualization');
      if (mapEl) {
        mapEl.classList.toggle('mp-show-map');
        showToast(mapEl.classList.contains('mp-show-map') ? tr('Megtekintési térkép látható') : tr('Térkép elrejtve'));
      } else {
        showToast(tr('Ehhez a videóhoz nincs térkép'));
      }
    });
  }

  function handleCinemaDownload(media, title) {
    if (media.type === 'youtube') {
      openDownloadOptionsModal(media.viewUrl, title);
    } else if (media.type === 'drive') {
      downloadDriveVideo(media.id, title);
    } else {
      showToast(tr('Videó letöltése indítva'));
      triggerDownload(media.downloadUrl);
    }
  }

  // --------------------------------------------------------------------------
  // 10. Shadow DOM Lightbox, Modals, Toasts & Download Bridge
  // --------------------------------------------------------------------------
  function initImageLightbox() {
    if (BetterMoodleAdmin.here().bare) return; // a quiz in the secure window has nothing over its page
    if (!state.lightbox) {
      document.querySelectorAll('img.moodle-plus-zoomable').forEach((img) => {
        img.classList.remove('moodle-plus-zoomable');
        img.removeAttribute('title');
      });
      return;
    }
    document.querySelectorAll('.activity-item img, .content img, .description img, .summary img, #region-main img').forEach((img) => {
      if (img.closest('#mp-overhaul-dashboard, .login-logo')) return;
      if (img.width > 0 && img.width < 50 && img.height > 0 && img.height < 50) return;
      if (img.classList.contains('activityicon') || img.classList.contains('userpicture')) return;
      // A picture that leads somewhere or belongs to a question keeps doing that, and one in an editor is part of a text.
      const link = img.closest('a[href]');
      if (img.closest('label, button, [contenteditable="true"]') || (link && !/\.(jpe?g|png|gif|webp|svg)(\?|$)/i.test(link.href))) return;
      if (img.classList.contains('moodle-plus-zoomable')) return;
      img.classList.add('moodle-plus-zoomable');
      img.title = tr('Kattints a nagyításhoz');
      if (img.dataset.mpZoom === 'true') return; // it was only switched off for a while
      img.dataset.mpZoom = 'true';
      img.addEventListener('click', (e) => {
        if (!state.lightbox) return;
        e.preventDefault();
        e.stopPropagation();
        openImageLightbox(img.src, img.alt || tr('Kép'));
      });
    });
  }

  function openImageLightbox(src, alt) {
    ensureShadowShell();
    const modalRoot = shadowRoot.getElementById('mp-modal-root');
    if (!modalRoot) return;
    modalRoot.innerHTML = '';

    const overlay = document.createElement('div');
    overlay.id = 'moodle-plus-lightbox';
    overlay.className = 'mp-modal-overlay';
    overlay.innerHTML = `
      <button type="button" class="mp-lightbox-close" title="${tr('Bezárás (Esc)')}" aria-label="${tr('Bezárás')}">${svgIcon('x', 16)}</button>
      <img src="${escapeAttr(src)}" class="mp-lightbox-img" alt="${escapeAttr(alt)}" />
      <div class="mp-lightbox-bar">
        <button type="button" class="mp-btn mp-btn-primary" id="mp-lb-dl">${svgIcon('download', 13)}<span>${tr('Kép letöltése')}</span></button>
        <a href="${escapeAttr(src)}" target="_blank" rel="noopener noreferrer" class="mp-btn">${svgIcon('external-link', 13)}<span>${tr('Teljes méret')}</span></a>
      </div>
    `;
    modalRoot.appendChild(overlay);

    overlay.querySelector('#mp-lb-dl').addEventListener('click', () => triggerDownload(src));
    const close = () => { modalRoot.innerHTML = ''; };
    overlay.querySelector('.mp-lightbox-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  }

  function openDownloadOptionsModal(url, title) {
    ensureShadowShell();
    const modalRoot = shadowRoot.getElementById('mp-modal-root');
    if (!modalRoot) return;
    modalRoot.innerHTML = '';

    const ytDlpCmd = `yt-dlp -f "bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best" "${url}"`;
    const cobaltUrl = `https://cobalt.tools/#${encodeURIComponent(url)}`;

    const overlay = document.createElement('div');
    overlay.id = 'mp-yt-modal';
    overlay.className = 'mp-modal-overlay';
    overlay.innerHTML = `
      <div class="mp-modal-box" role="dialog" aria-label="${tr('YouTube videó letöltése')}">
        <div class="mp-modal-header">
          <h3>${svgIcon('video', 14)}<span>${tr('YouTube-videó letöltése')}</span></h3>
          <button type="button" class="mp-btn mp-btn-icon" id="mp-modal-close" aria-label="${tr('Bezárás')}">${svgIcon('x', 13)}</button>
        </div>
        <p style="font-size:12px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${escapeAttr(title)}">${escapeHtml(title)}</p>
        <a href="${escapeAttr(cobaltUrl)}" target="_blank" rel="noopener noreferrer" class="mp-btn mp-btn-primary">${svgIcon('external-link', 13)}<span>${tr('Letöltés a cobalt.tools oldalon')}</span></a>
        <div style="display:flex;flex-direction:column;gap:6px;">
          <span class="mp-cust-label">${tr('Vagy a yt-dlp paranccsal, a legjobb minőségben')}</span>
          <div class="mp-cmd-box">${escapeHtml(ytDlpCmd)}</div>
          <button type="button" class="mp-btn" id="mp-copy-ytdlp">${svgIcon('terminal', 13)}<span>${tr('Parancs másolása')}</span></button>
        </div>
      </div>
    `;
    modalRoot.appendChild(overlay);

    overlay.querySelector('#mp-copy-ytdlp').addEventListener('click', () => {
      navigator.clipboard.writeText(ytDlpCmd).then(() => showToast(tr('yt-dlp parancs másolva')));
    });
    const close = () => { modalRoot.innerHTML = ''; };
    overlay.querySelector('#mp-modal-close').addEventListener('click', close);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  }

  function showToast(message, icon = 'check') {
    ensureShadowShell();
    const container = shadowRoot.getElementById('mp-toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = 'mp-toast';
    toast.innerHTML = `${svgIcon(icon, 13)}<span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.transition = 'opacity 160ms ease-out, transform 160ms ease-out';
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      setTimeout(() => toast.remove(), 180);
    }, icon === 'check' ? 2600 : 6000);
  }

  /**
   * Saves a Drive video: the original file if its owner allows that, otherwise what the player shows,
   * with picture and sound joined into one file (download/download.html).
   */
  async function downloadDriveVideo(id, title) {
    const ask = (original) => chrome.runtime.sendMessage({ type: 'DOWNLOAD_DRIVE_VIDEO', id, title, original });
    let frame = null;
    showToast(tr('Videó előkészítése...'));
    try {
      let result = await ask(true);
      if (result?.needsPlayer) {
        // The stream list comes from the Drive player, so one has to load. It stays out of sight.
        frame = document.createElement('iframe');
        frame.src = `https://drive.google.com/file/d/${id}/preview`;
        frame.setAttribute('aria-hidden', 'true');
        frame.tabIndex = -1;
        frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:640px;height:360px;border:0;';
        document.body.appendChild(frame);
        for (let i = 0; i < 20 && result?.needsPlayer; i++) {
          await new Promise((resolve) => setTimeout(resolve, 1000));
          result = await ask(false);
        }
      }
      if (result?.original) showToast(tr('Videó letöltése indítva'));
      else if (!result?.ok) showToast(tr('Ezt a videót nem sikerült letölteni. Nyisd meg a Drive-ban, és nézd meg, elindul-e.'), 'alert-circle');
    } catch (_) {
      showToast(tr('A bővítmény frissült. Töltsd újra az oldalt, és próbáld újra.'), 'alert-circle');
    } finally {
      frame?.remove();
    }
  }

  function triggerDownload(url, filename) {
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      try {
        chrome.runtime.sendMessage({ type: 'DOWNLOAD_FILE', url, filename }, (res) => {
          if (chrome.runtime.lastError || !res?.ok) {
            fallbackAnchorDownload(url, filename);
          }
        });
        return;
      } catch (_) {}
    }
    fallbackAnchorDownload(url, filename);
  }

  function fallbackAnchorDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    if (filename) a.download = filename;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function collectPageMedia() {
    const items = [];
    if (currentCinemaMedia) {
      items.push({
        title: currentCinemaMedia.title,
        sourceType: currentCinemaMedia.sourceType,
        canDownload: currentCinemaMedia.canDownload,
        downloadUrl: currentCinemaMedia.downloadUrl,
        viewUrl: currentCinemaMedia.viewUrl
      });
    } else if (window.location.pathname.includes('/mod/supervideo/')) {
      const m = extractVideoSourceFromHtml(document.documentElement.innerHTML, document);
      if (m) {
        const title = textOf(document.getElementById('pageTitle')).trim()
          || pageTitle().replace(/\s*\|\s*[^|]+$/i, '').trim();
        items.push({
          title,
          sourceType: m.type,
          canDownload: m.type !== 'youtube',
          downloadUrl: m.type !== 'youtube' ? m.downloadUrl : '',
          viewUrl: m.viewUrl
        });
      }
    }

    unwrappedMediaMap.forEach((val) => {
      items.push({
        title: val.title,
        sourceType: val.sourceType,
        canDownload: val.canDownload,
        downloadUrl: val.downloadUrl,
        viewUrl: val.viewUrl,
        filename: val.filename
      });
    });

    return items;
  }

  function triggerPrimaryPageDownload() {
    if (currentCinemaMedia?.mediaObj) {
      handleCinemaDownload(currentCinemaMedia.mediaObj, currentCinemaMedia.title);
      return true;
    }
    const items = collectPageMedia();
    const downloadable = items.find((i) => i.downloadUrl);
    const driveId = driveIdFromDownloadUrl(downloadable?.downloadUrl);
    if (driveId) {
      downloadDriveVideo(driveId, downloadable.title);
      return true;
    }
    if (downloadable) {
      showToast(tr('Letöltés: {1}', downloadable.title));
      triggerDownload(downloadable.downloadUrl, downloadable.filename);
      return true;
    }
    const ytItem = Array.from(unwrappedMediaMap.values()).find((v) => v.mediaObj?.type === 'youtube');
    if (ytItem) {
      openDownloadOptionsModal(ytItem.viewUrl, ytItem.title);
      return true;
    }
    showToast(tr('Nincs közvetlenül letölthető média ezen az oldalon'));
    return false;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>'"]/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
    }[ch]));
  }

  // Single source of truth: manifest.json (the release workflow stamps it from the git tag)
  function getExtensionVersion() {
    try {
      return chrome.runtime.getManifest().version || '';
    } catch (_) {
      return '';
    }
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }

  // --------------------------------------------------------------------------
  // 10b. Plugins (core/plugin-host.js): loaded when one is on, and what they get from this page
  // --------------------------------------------------------------------------
  let pluginsLoading = null;
  const paletteIsOn = () => state.plugins.kereso?.on !== false;

  /**
   * They remember what they see and remind of it, so they stay out of the account of somebody else, and rest while nobody
   * is signed in. Where a password is typed none may run, not even for the quick search.
   */
  function pluginsMayRun() {
    const { other, bare, visitor } = BetterMoodleAdmin.here();
    return !other && !bare && !visitor && !isLoginRoute();
  }

  /** Starts, stops and rearranges the plugins after the settings changed. The quick search alone waits until it is asked for. */
  function syncPlugins() {
    if (!pluginsMayRun()) return;
    if (globalThis.BetterMoodlePluginHost && !pluginsLoading) BetterMoodlePluginHost.sync();
    else if (Object.entries(state.plugins).some(([id, p]) => p?.on && id !== 'kereso') && state.overhaulMode) loadPlugins();
  }
  function loadPlugins() {
    pluginsLoading ??= (async () => {
      if (globalThis.BetterMoodlePluginHost) return true;
      if (!(await loadPart('plugins'))) return false;
      BetterMoodlePluginHost.start(pluginPage);
      return true;
    })().finally(() => { pluginsLoading = null; });
    return pluginsLoading;
  }
  const pluginEvent = (name) => { if (!pluginsLoading) globalThis.BetterMoodlePluginHost?.event(name); };

  async function openPalette() {
    if (!pluginsMayRun()) return;
    if (!(await loadPlugins())) return;
    await BetterMoodlePluginHost.ready('kereso');
    document.dispatchEvent(new CustomEvent('bettermoodle-palette'));
  }

  /** The place of the plugins on the dashboard lives on when the dashboard is drawn again, and so does what is being typed in it. */
  const dashboardPlugins = document.createElement('div');
  dashboardPlugins.id = 'mp-plugins-dashboard';
  dashboardPlugins.className = 'mp-plugins';
  dashboardPlugins.hidden = true;
  function keepPluginsOn(hub) {
    const typing = globalThis.BetterMoodlePluginHost?.typingIn('dashboard');
    const [from, to] = typing && 'selectionStart' in typing && typing.type !== 'number' ? [typing.selectionStart, typing.selectionEnd] : [];
    hub.querySelector('.mp-dash-layout').before(dashboardPlugins);
    typing?.focus({ preventScroll: true });
    if (Number.isInteger(from)) typing.setSelectionRange(from, to);
  }

  /** Where a plugin's cards go on this page, or null when the page has no such place. */
  function pluginSpot(place) {
    if (place === 'dashboard') return document.getElementById('mp-overhaul-dashboard') ? dashboardPlugins : null;
    const [anchor, where] = {
      course: ['#mp-course-hero', 'after'], activity: ['#mp-module-header:not([data-page="grades"])', 'after'], sidebar: ['#mp-sidebar .mp-sidebar-footer', 'before'],
      menu: ['#mp-sidebar .mp-sidebar-footer', 'before'] // the names of the plugins with a panel, for phones
    }[place] || [];
    const id = `mp-plugins-${place}`;
    const there = document.getElementById(id);
    const beside = anchor && document.querySelector(anchor);
    if (there || !beside) return there;
    const spot = document.createElement('div');
    spot.id = id;
    spot.className = 'mp-plugins';
    spot.hidden = true;
    beside[where](spot);
    return spot;
  }

  const pluginPage = {
    root: getWwwroot,
    state: () => state,
    isLight: () => !BetterMoodleThemes.current(state).theme.dark,
    load: loadPart,
    toast: showToast,
    spot: pluginSpot,
    closeMenu: () => setMenu(false, false),
    focusMenu: () => document.getElementById('mp-hamburger-btn')?.focus({ preventScroll: true }),
    async openPlugin(id) {
      if (await openSettings('kiegeszitok')) BetterMoodleSettings.openPlugin(id);
    },
    courseCover(given) {
      const id = /^\d{1,15}$/.test(given) ? given : '0'; // a plugin may ask for anything
      const holder = document.createElement('template');
      holder.innerHTML = courseCover(id, courseName(id, ''));
      return holder.content.firstElementChild;
    },
    async courses() {
      if (!(state.cachedCourses || []).length) await coursesLoaded;
      return shownCourses().map((c) => ({ id: String(c.id), name: courseName(c.id, c.title), title: c.title, url: c.url, colour: BetterMoodleCovers.colourOf(c.id) }));
    },
    /** Every assignment, at most ten minutes old. An error when Moodle does not give them: no answer is not the same as no assignments. */
    async tasks() {
      if (!tasks.all) restoreTasks();
      const justFailed = Date.now() - (tasks.lost || 0) < 60_000;
      if (!justFailed && (!tasks.all || Date.now() - (tasks.at || 0) > 600_000)) await loadTasks();
      if (!tasks.all) throw new Error(tr('A feladatok listáját most nem adja a Moodle.'));
      // What the user has to do themself: a reminder to hand in is not for the teacher who gave out the assignment.
      return tasks.all.filter((t) => !t.grading).map((t) => ({
        id: String(t.id), name: t.name, courseId: String(t.courseId), course: courseName(t.courseId, t.courseName), url: t.url, due: (t.due || 0) * 1000,
        done: t.state === 'submitted' || t.state === 'graded', state: t.state, grade: t.grade || ''
      }));
    },
    /** False when the assignments of some courses are missing from the list. */
    tasksAreWhole: () => Boolean(tasks.all) && !(tasks.failed || []).length,
    /** The events of the calendar between two moments, in milliseconds. */
    async calendar(from, to) {
      const days = [];
      for (let day = calNoon(new Date(from)); day.getTime() <= to + 43_200_000 && days.length < 400; day = new Date(day.getTime() + 86_400_000)) days.push(calNoon(day));
      const months = new Map(days.map((d) => [calMonthKey(d.getFullYear(), d.getMonth() + 1), [d.getFullYear(), d.getMonth() + 1]]));
      await Promise.all([...months.values()].map(([year, month]) => fetchCalendarMonth(year, month)));
      return [...collectMergedCalendarEventsByDay(days).values()].flat().map((ev) => ({ name: ev.name, courseId: String(ev.courseId || ''), course: courseName(ev.courseId, ev.courseName), url: ev.url, at: ev.timestamp * 1000 }))
        .filter((ev) => ev.at >= from && ev.at <= to).sort((a, b) => a.at - b.at);
    },
    about() {
      const path = window.location.pathname;
      const type = /\/mod\/([a-z0-9_]+)\//.exec(path)?.[1] || '';
      const courseId = getCurrentCourseId();
      const heading = document.querySelector('.mp-course-hero-title')?.textContent || pageTitle().replace(/\s*\|\s*[^|]+$/, '');
      return {
        kind: isTasksView() ? 'tasks' : isDashboardRoute() ? 'dashboard' : isCourseWorkspaceRoute() ? 'course' : type ? 'activity' : 'other', type,
        courseId: courseId ? String(courseId) : '', course: courseId ? courseName(courseId, (state.cachedCourses || []).find((c) => String(c.id) === String(courseId))?.title) : '',
        title: heading.trim(), url: window.location.href, text: (document.getElementById('region-main')?.innerText || '').slice(0, 100_000)
      };
    },
    async copy(text) {
      try {
        await navigator.clipboard.writeText(text);
      } catch (_) {
        const area = Object.assign(document.createElement('textarea'), { value: text });
        area.style.cssText = 'position:fixed;opacity:0';
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
    },
    saveText(name, text) {
      const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
      Object.assign(document.createElement('a'), { href: url, download: name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    },
    /** Hands the reminders of a plugin to the background script; says whether notifications are allowed. */
    remind: (id, list) => chrome.runtime.sendMessage({ type: 'SET_REMINDERS', id, list }),

    // Only for the official plugins, which run on this page
    save: saveState,
    openSettings,
    settingsHost,
    ask: (message) => chrome.runtime.sendMessage(message),
    /** Something that counts as studying today; the plugin "Tanulási sorozat" shows it. */
    async did(kind, amount = 1, at = Date.now()) {
      if (!state.plugins.sorozat?.on) return;
      const { bm_activity: days = {} } = await chrome.storage.local.get('bm_activity');
      const today = calDayKey(new Date(at));
      days[today] = { ...days[today], [kind]: Math.round(((days[today]?.[kind] || 0) + amount) * 10) / 10 };
      for (const old of Object.keys(days).sort().slice(0, -400)) delete days[old];
      await chrome.storage.local.set({ bm_activity: days });
    },
    host: () => globalThis.BetterMoodlePluginHost,
    openTasks: () => tasks.all || (restoreTasks(), tasks.all) || [],
    goTo: (path) => window.location.assign(moodleUrl(path)),
    openNotices: () => (unreadNotices === null ? null : openNotices),
    download: triggerDownload,
    icon: getModIconName,
    each: runWithConcurrency,
    /** Whether the plugins may run here. The first Moodle where the user is signed in is theirs; any page can look like one. */
    isKnown() {
      const root = getWwwroot();
      if (!state.pluginSites.length && getSesskey() && pluginsMayRun()) saveState({ pluginSites: [root] });
      return state.pluginSites.includes(root);
    },
    /** A layer of its own over the page, with the colours of the theme. */
    layer(id, css, ...nodes) {
      const holder = document.createElement('div');
      holder.id = id;
      holder.className = 'mp-layer';
      const style = document.createElement('style');
      style.textContent = css;
      const inside = holder.attachShadow({ mode: 'closed' });
      inside.append(style, ...nodes);
      document.body.append(holder);
      BetterMoodleNames.watch(inside);
      return holder;
    }
  };

  // --------------------------------------------------------------------------
  // 11. Runtime Messages, Shortcuts & Boot Sequence
  // --------------------------------------------------------------------------
  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'GET_PAGE_CONTEXT' || message?.type === 'GET_PAGE_MEDIA') {
        sendResponse({
          ok: true,
          origin: window.location.origin,
          wwwroot: getWwwroot(),
          hostname: window.location.hostname,
          siteTitle: getMoodleSiteLabel(),
          path: window.location.pathname,
          overhaulMode: Boolean(state.overhaulMode),
          logoutUrl: getLogoutUrl(),
          isLogin: isLoginRoute() || BetterMoodleAdmin.here().visitor,
          notices: unreadNotices,
          media: collectPageMedia()
        });
        return false;
      }
      if (message?.type === 'OPEN_NOTICES') {
        openNotices();
        sendResponse({ ok: true });
        return false;
      }
      if (message?.type === 'TRIGGER_PRIMARY_DOWNLOAD') {
        const triggered = triggerPrimaryPageDownload();
        sendResponse({ ok: triggered });
        return false;
      }
      if (message?.type === 'DOWNLOAD_DRIVE_VIDEO') {
        const id = driveIdFromDownloadUrl(message.url);
        if (id) downloadDriveVideo(id, message.title);
        sendResponse({ ok: Boolean(id) });
        return false;
      }
      if (message?.type === 'PERFORM_SIGN_OUT') {
        performSignOut();
        sendResponse({ ok: true });
        return false;
      }
      return false;
    });
  }

  function bindKeyboardShortcuts() {
    if (window.__mpKeyListener) {
      document.removeEventListener('keydown', window.__mpKeyListener);
    }
    window.__mpKeyListener = (e) => {
      if (globalThis.BetterMoodleNoticesPanel?.isOpen) return; // a dialog of the browser, which sees to its keys itself
      if (e.key === 'Escape') {
        const modalRoot = shadowRoot?.getElementById('mp-modal-root');
        if (modalRoot && modalRoot.innerHTML.trim() !== '') {
          modalRoot.innerHTML = '';
          return;
        }
        if (BetterMoodleSettingsWindow()) {
          BetterMoodleSettingsWindow().close();
          return;
        }
        if (menuIsOpen()) {
          setMenu(false);
          return;
        }
      }
      if (e.key === 'Tab' && menuIsOpen() && !BetterMoodleSettingsWindow()) keepFocusInMenu(e);

      if (!state.shortcutsOn || e.defaultPrevented || e.repeat) return;
      const pressed = BetterMoodleUI.comboOf(e);
      const action = pressed && Object.keys(state.shortcuts).find((name) => state.shortcuts[name] === pressed);
      const run = { settings: toggleSettings, original: toggleOverhaulMode, download: triggerPrimaryPageDownload, palette: openPalette }[action];
      // In an editor Ctrl + K usually makes a link.
      if (!run || (action === 'palette' && (!paletteIsOn() || !pluginsMayRun() || e.composedPath()[0]?.isContentEditable))) return;
      e.preventDefault();
      run();
    };
    document.addEventListener('keydown', window.__mpKeyListener);
  }

  window.__mpCleanup = () => {
    ['mp-shadow-host', 'mp-trigger-host', 'mp-sidebar', 'mp-menu-veil', 'mp-mobile-topbar', 'mp-overhaul-dashboard', 'mp-course-hero', 'mp-module-header', 'mp-cinema-header', 'mp-cinema-mobile-bar', 'mp-login-header', 'mp-login-shelf', 'mp-background', 'mp-bookmarks', 'mp-sandbox', 'mp-plugins-course', 'mp-plugins-activity', 'mp-plugins-sidebar', 'mp-admin-notice'].forEach((id) => {
      document.getElementById(id)?.remove();
    });
    document.body?.classList?.remove('mp-mod-has-header');
    for (const name of ['data-mp-teacher', 'data-mp-blocks', 'data-mp-admin', 'data-mp-admin-page', 'data-mp-admin-default', 'data-mp-bare', 'data-mp-other', 'data-mp-visitor']) document.body?.removeAttribute(name);
    document.documentElement.removeAttribute('data-mp-active');
    document.documentElement.removeAttribute('data-mp-scaled');
    document.querySelector('meta[name="darkreader-lock"][data-mp-owned="true"]')?.remove();
    if (window.__mpKeyListener) {
      document.removeEventListener('keydown', window.__mpKeyListener);
    }
    if (window.__mpResizeListener) {
      window.removeEventListener('resize', window.__mpResizeListener);
    }
    if (window.__mpHashListener) {
      window.removeEventListener('hashchange', window.__mpHashListener);
    }
    window.__mpObserver?.disconnect();
    clearInterval(window.__mpCinemaTimer);
  };

  // Moodle 5 also puts path-course-view on course sub-pages (participants is
  // page-course-view-participants), so body classes alone are not enough: the
  // course workspace is the course/section page that actually renders sections.
  function isCourseWorkspaceRoute() {
    const path = window.location.pathname;
    if (path.includes('/course/view.php') || path.includes('/course/section.php')) return Boolean(getCurrentCourseId()); // an error has no course
    const cls = document.body.classList;
    return (cls.contains('path-course-view') || cls.contains('path-course-section'))
      && /^page-course-(view-(weeks|topics|[a-z]+format)|section)/.test(document.body.id || '')
      && Boolean(document.querySelector('#region-main .course-content'));
  }

  async function boot() {
    try {
      await dressPage();
    } finally {
      // Whatever went wrong, the page must be seen.
      BetterMoodleLoader.hide();
    }
    if (BetterMoodleMoves.justHandedIn()) {
      showToast(tr('Beadva!'), 'check');
      if (state.handInPlane && mayMove()) BetterMoodleMoves.plane({ colour: BetterMoodleCovers.inksOf(state.coverInks)[0][0], line: BetterMoodleThemes.current(state).tokens['--text-muted'] });
    }
  }

  async function dressPage() {
    await loadState();

    thisMoodle = { lastMoodleOrigin: window.location.origin, lastMoodleWwwroot: getWwwroot(), lastMoodleTitle: getMoodleSiteLabel() };
    if (Object.entries(thisMoodle).some(([key, value]) => state[key] !== value)) {
      const moved = state.lastMoodleWwwroot !== getWwwroot();
      // `byMoodle` with it: until it is stored, the old names and covers are those of the last Moodle, and that is this one from here on.
      saveState({ ...thisMoodle, byMoodle: state.byMoodle });
      // The teachers are those of the last one too. saveState() would leave them on the page for signing in, and that is often the first to open.
      if (moved && hasChromeStorage) {
        state.cachedPeople = {};
        try { chrome.storage.local.remove('cachedPeople').catch(() => {}); } catch (_) {}
      }
    }

    const admin = BetterMoodleAdmin.mark();
    if (!isLoginRoute()) try { if (admin.visitor) sessionStorage.setItem('bm_visitor', '1'); else sessionStorage.removeItem('bm_visitor'); } catch (_) {}
    applyVisualSettings();
    rememberForLoader();
    initAppShell();
    BetterMoodleAdmin.notice();
    showTeacherTools();
    bindKeyboardShortcuts();
    BetterMoodleMoves.watchHandIn();
    BetterMoodleMoves.watchDone(() => state.doneStamp && mayMove());
    BetterMoodleThemes.watchSystem(() => { if (state.themeAuto) showChanges({ theme: state.theme }); });

    const path = window.location.pathname;
    if (isLoginRoute()) {
      initLoginOverhaul();
    } else if (document.body.id === 'page-maintenance-message') {
      // Moodle is being maintained: at every address only its own sentence about that stands here.
    } else if (path.includes('/mod/supervideo/') || document.body.classList.contains('path-mod-supervideo')) {
      initSuperVideoCinema();
    } else if (isCourseWorkspaceRoute()) {
      initCourseOverhaul();
    } else if (admin.page || admin.bare) {
      // Moodle's own page, also when it is the settings of an activity (/mod/) or everybody's dashboard (/my/), or a quiz in the secure window.
    } else if (path.includes('/mod/')) {
      initModulePageOverhaul();
    } else if (path.includes('/grade/report/user/')) {
      syncGradesHeader();
    } else if (path.includes('/my/') || path.includes('/my/courses.php') || document.body.classList.contains('path-my')) {
      initDashboardOverhaul();
    }
    syncTeacherHeader();
    unfoldTabs();
    // Again, for the parts of the page that were only just added: they hide in "Eredeti Moodle nézet".
    applyVisualSettings();

    if (!isLoginRoute() && !admin.bare) {
      initImageLightbox();
      if (!path.includes('/mod/supervideo/')) {
        (admin.visitor ? Promise.resolve() : fetchMoodleData()).finally(() => { markCoursesLoaded(); markDeadlinesLoaded(); });
        if (document.getElementById('mp-overhaul-dashboard') && !admin.visitor) countTasks();
      }
      syncPlugins();
    }
    if (!admin.bare) countNotices();
    if (window.location.hash === NOTICES_HASH && !isLoginRoute()) openNotices();
    try {
      const at = sessionStorage.getItem('bm_reopen');
      sessionStorage.removeItem('bm_reopen');
      if (at) openSettings(at);
    } catch (_) {}

    if (window.__mpHashListener) {
      window.removeEventListener('hashchange', window.__mpHashListener);
    }
    window.__mpHashListener = () => {
      renderDashboardHub();
      markActiveView();
      setMenu(false, false);
      if (window.location.hash === NOTICES_HASH) openNotices();
    };
    window.addEventListener('hashchange', window.__mpHashListener);

    if (window.__mpResizeListener) {
      window.removeEventListener('resize', window.__mpResizeListener);
    }
    window.__mpResizeListener = () => {
      queueTriggerSync();
      if (menuIsOpen() && !menuFloats()) setMenu(false, false);
      placeDeadlines();
    };
    window.addEventListener('resize', window.__mpResizeListener, { passive: true });

    const onCourseWorkspace = isCourseWorkspaceRoute();
    const onModulePage = path.includes('/mod/') && !admin.page && !path.includes('/mod/supervideo/');
    BetterMoodleNames.watch(document.body);
    const OWN_NODE_SELECTOR = '#mp-shadow-host, #mp-trigger-host, #mp-sidebar, #mp-menu-veil, #mp-mobile-topbar, #mp-overhaul-dashboard, .mp-activity-actions, .mp-inline-drawer, #mp-course-hero, #mp-module-header, #mp-cinema-header, #mp-bookmarks, #mp-sandbox, .mp-plugins, #mp-admin-notice';
    const isOwnNode = (node) => node.nodeType === 1 && Boolean(node.matches?.(OWN_NODE_SELECTOR) || node.closest?.(OWN_NODE_SELECTOR));

    let mutationQueued = false;
    const processMutations = () => {
      mutationQueued = false;
      if (isLoginRoute()) return;
      initImageLightbox();
      if (state.overhaulMode) {
        enhanceCourseSecondaryNav();
      }
      if (onCourseWorkspace) {
        unwrapCourseActivities();
        if (isCourseFilterActive()) filterCourseActivities();
      } else if (onModulePage) {
        enhanceModuleFileLinks();
      }
      if (state.overhaulMode) BetterMoodleStudent.dressNewEditors();
      syncTopRightTriggerPosition();
      // The administration lists the courses of everybody.
      if (mayHarvest && !admin.page && (state.cachedCourses || []).length < 4) {
        const result = harvestDomCourses(state.cachedCourses || []);
        if (result.added > 0) {
          saveState({ cachedCourses: result.courses });
          useNames();
          renderSidebarCourses();
          renderDashboardHub();
        }
      }
    };

    window.__mpObserver?.disconnect();
    window.__mpObserver = new MutationObserver((records) => {
      const relevant = records.some((r) => {
        if (isOwnNode(r.target)) return false;
        const nodes = [...r.addedNodes, ...r.removedNodes];
        return nodes.length === 0 || nodes.some((n) => n.nodeType === 1 && !isOwnNode(n));
      });
      if (!relevant || mutationQueued) return;
      mutationQueued = true;
      requestAnimationFrame(processMutations);
    });
    window.__mpObserver.observe(document.body, { childList: true, subtree: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();

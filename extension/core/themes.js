// ==========================================================================
// BetterMoodle - Themes and share codes
// The colours of every theme, how a theme somebody made becomes a full palette, and the
// text codes that themes, cover packs, plugins and whole setups are shared as.
// The web app uses this same file (node scripts/covers.mjs copies it).
// ==========================================================================
'use strict';

globalThis.BetterMoodleThemes = (() => {
  const { tr } = BetterMoodleI18n;
  const TOKENS = ['--bg-canvas', '--bg-surface', '--bg-elevated', '--bg-hover', '--text-primary', '--text-secondary', '--text-muted',
    '--border-subtle', '--border-strong', '--accent', '--accent-fill', '--accent-fg', '--success', '--warning', '--danger'];
  const TOKEN_NAMES = {
    '--bg-canvas': 'Háttér', '--bg-surface': 'Kártyák és menü', '--bg-elevated': 'Mezők', '--bg-hover': 'Kijelölt sor',
    '--text-primary': 'Szöveg', '--text-secondary': 'Halványabb szöveg', '--text-muted': 'Mellékes szöveg',
    '--border-subtle': 'Vékony vonal', '--border-strong': 'Erős vonal',
    '--accent': 'Linkek', '--accent-fill': 'Gombok', '--accent-fg': 'Gombok felirata',
    '--success': 'Kész', '--warning': 'Sürgős', '--danger': 'Lejárt'
  };

  // A theme needs only a few colours; the rest is worked out by derive(). The first four are written out in
  // full in every stylesheet (scripts/verify.mjs compares them with the app), so they stay exactly as they are.
  const THEMES = [
    { id: 'midnight', name: 'Éjfél', dark: true, bg: '#09090b', surface: '#121215', text: '#f4f4f5', accent: '#6ca8ff', fill: '#2563eb', base: true },
    { id: 'light', name: 'Világos', dark: false, bg: '#f4f4f5', surface: '#ffffff', text: '#18181b', accent: '#2563eb', fill: '#2563eb', base: true },
    { id: 'oled', name: 'Fekete (OLED)', dark: true, bg: '#000000', surface: '#0a0a0c', text: '#f8fafc', accent: '#34c796', fill: '#10b981', base: true },
    { id: 'catppuccin', name: 'Catppuccin', dark: true, bg: '#11111b', surface: '#181825', text: '#cdd6f4', accent: '#89b4fa', fill: '#89b4fa', base: true },
    { id: 'tabla', name: 'Iskolai tábla', dark: true, bg: '#0f1f1a', surface: '#17302a', text: '#eef5f0', accent: '#f6c445', fill: '#f6c445' },
    { id: 'tinta', name: 'Tinta', dark: true, bg: '#0a1020', surface: '#121b33', text: '#e8eefc', accent: '#8fb4ff', fill: '#3f6fe0' },
    { id: 'szilva', name: 'Szilva', dark: true, bg: '#160d1c', surface: '#22152b', text: '#f6ecfb', accent: '#e29bff', fill: '#b04bd8' },
    { id: 'kave', name: 'Kávé', dark: true, bg: '#17110d', surface: '#231a14', text: '#f5ebe0', accent: '#e6ab73', fill: '#d98e4a' },
    { id: 'naplemente', name: 'Naplemente', dark: true, bg: '#1d0e17', surface: '#2c1622', text: '#ffeee6', accent: '#ff9d6c', fill: '#ff7a45' },
    { id: 'sarkfeny', name: 'Sarkfény', dark: true, bg: '#0c1518', surface: '#142226', text: '#e6f4f1', accent: '#6fe3c4', fill: '#2fbf9b' },
    { id: 'neon', name: 'Neon', dark: true, bg: '#08060f', surface: '#120e1f', text: '#f4f0ff', accent: '#ff6ad5', fill: '#ff3cc7' },
    { id: 'papir', name: 'Papír', dark: false, bg: '#efe8da', surface: '#fbf7ee', text: '#2b241a', accent: '#9a4a17', fill: '#a8511b' },
    { id: 'fuzet', name: 'Füzet', dark: false, bg: '#e9eef7', surface: '#fdfdfb', text: '#16244a', accent: '#1c48b8', fill: '#1c48b8', danger: '#c3263a' },
    { id: 'menta', name: 'Menta', dark: false, bg: '#e2f0ea', surface: '#fafffc', text: '#12302a', accent: '#0b6f56', fill: '#0c7a5f' },
    { id: 'levendula', name: 'Levendula', dark: false, bg: '#ebe7f6', surface: '#fdfcff', text: '#29213f', accent: '#6a45c4', fill: '#7350cf' },
    { id: 'cseresznye', name: 'Cseresznyevirág', dark: false, bg: '#f9e7ec', surface: '#fffbfc', text: '#3d1a26', accent: '#b8295a', fill: '#c93468' },
    { id: 'barack', name: 'Barack', dark: false, bg: '#fbe9dd', surface: '#fffcf9', text: '#3a2115', accent: '#b04512', fill: '#c4501a' },
    { id: 'kontraszt', name: 'Nagy kontraszt', dark: true, bg: '#000000', surface: '#000000', text: '#ffffff', accent: '#ffe14d', fill: '#ffe14d',
      tokens: { '--bg-elevated': '#141414', '--bg-hover': '#2b2b2b', '--text-secondary': '#ffffff', '--text-muted': '#e2e2e2', '--border-subtle': '#8c8c8c', '--border-strong': '#ffffff' } }
  ];

  // Tokens of the first four, as in the stylesheets.
  const FULL = {
    midnight: ['#09090b', '#121215', '#18181c', '#222228', '#f4f4f5', '#a1a1aa', '#85858f', 'rgba(255, 255, 255, 0.08)', 'rgba(255, 255, 255, 0.16)', '#6ca8ff', '#2563eb', '#ffffff', '#34c796', '#f5ae3d', '#f87171'],
    oled: ['#000000', '#0a0a0c', '#131317', '#1c1c22', '#f8fafc', '#94a3b8', '#7a889c', 'rgba(255, 255, 255, 0.09)', 'rgba(255, 255, 255, 0.18)', '#34c796', '#10b981', '#03140d', '#34c796', '#f5ae3d', '#f87171'],
    catppuccin: ['#11111b', '#181825', '#1e1e2e', '#313244', '#cdd6f4', '#a6adc8', '#8e94ae', '#313244', '#45475a', '#89b4fa', '#89b4fa', '#11111b', '#a6e3a1', '#f9e2af', '#f38ba8'],
    light: ['#f4f4f5', '#ffffff', '#f8f8fa', '#efeff2', '#18181b', '#52525b', '#6b6b75', '#e4e4e7', '#d4d4d8', '#2563eb', '#2563eb', '#ffffff', '#047857', '#b45309', '#c81e1e']
  };

  // ---- Colour arithmetic -------------------------------------------------------------------------
  const isHex = (value) => /^#[0-9a-f]{6}$/i.test(String(value || '').trim());
  const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const toHex = (rgb) => `#${rgb.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
  const mix = (a, b, part) => toHex(channels(a).map((c, i) => c + (channels(b)[i] - c) * part));
  /** WCAG relative luminance. */
  const luminance = (hex) => {
    const [r, g, b] = channels(hex).map((c) => c / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a, b) => {
    const [x, y] = [luminance(a), luminance(b)];
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
  };
  /** Near-black or white, whichever is easier to read on the colour. */
  const readableOn = (hex) => (contrast('#ffffff', hex) >= contrast('#09090b', hex) ? '#ffffff' : '#09090b');
  /** Moves a colour towards another one until it can be read on every one of the backgrounds. */
  const legible = (colour, backgrounds, towards, ratio) => {
    let result = colour;
    for (let part = 0.05; part <= 1 && backgrounds.some((b) => contrast(result, b) < ratio); part += 0.05) result = mix(colour, towards, part);
    return result;
  };

  /** All the colours of a theme from the few its maker chose. */
  function derive(theme) {
    const { dark } = theme;
    const bg = theme.bg;
    const surface = theme.surface || mix(bg, '#ffffff', dark ? 0.045 : 0.7);
    const strongest = contrast('#ffffff', surface) >= contrast('#000000', surface) ? '#ffffff' : '#000000';
    const text = legible(theme.text || (dark ? '#f4f4f5' : '#18181b'), [bg, surface], strongest, 7);
    const elevated = mix(surface, text, dark ? 0.035 : 0.03);
    const hover = mix(surface, text, dark ? 0.09 : 0.075);
    const under = [bg, surface, elevated, hover];
    const status = (chosen, onDark, onLight) => legible(chosen || (dark ? onDark : onLight), under, strongest, 4.5);
    const fill = theme.fill || theme.accent;
    const tokens = {
      '--bg-canvas': bg, '--bg-surface': surface, '--bg-elevated': elevated, '--bg-hover': hover,
      '--text-primary': text,
      '--text-secondary': legible(mix(text, surface, 0.28), under, strongest, 5),
      '--text-muted': legible(mix(text, surface, 0.42), under, strongest, 4.5),
      '--border-subtle': mix(surface, text, 0.12), '--border-strong': mix(surface, text, dark ? 0.25 : 0.24),
      '--accent': legible(theme.accent, under, strongest, 4.5), '--accent-fill': fill, '--accent-fg': readableOn(fill),
      '--success': status(theme.success, '#34c796', '#047857'),
      '--warning': status(theme.warning, '#f5ae3d', '#9a4708'),
      '--danger': status(theme.danger, '#f87171', '#c81e1e')
    };
    for (const [token, value] of Object.entries(theme.tokens || {})) if (TOKENS.includes(token) && isHex(value)) tokens[token] = value;
    return tokens;
  }

  const tokensOf = (theme) => (FULL[theme.id] && theme.base
    ? Object.fromEntries(TOKENS.map((token, i) => [token, FULL[theme.id][i]]))
    : derive(theme));

  /** A page colour of the user's own, moved away from the text on it only as far as it takes to see that. */
  const pageColour = (chosen, text) => legible(chosen, [text], contrast('#ffffff', text) >= contrast('#000000', text) ? '#ffffff' : '#000000', 3);

  /** False when some text of the theme could not be told from what is behind it. Only hand-set tokens can do that. */
  function visible(theme) {
    const tokens = derive(theme);
    const apart = (front, back) => contrast(tokens[front], tokens[back]) >= 2;
    return ['--text-primary', '--text-secondary', '--text-muted', '--accent'].every((text) => apart(text, '--bg-canvas') && apart(text, '--bg-surface')) && apart('--accent-fg', '--accent-fill');
  }

  // ---- Finding and applying ----------------------------------------------------------------------
  /** The theme with this id: a built-in one, or one of the user's own. */
  /** The names of ours are translated, the user's own are not. */
  const nameOf = (theme) => (theme.id.startsWith('sajat-') ? theme.name : tr(theme.name));
  const find = (id, own = []) => THEMES.find((t) => t.id === id) || (own || []).find((t) => t.id === id) || THEMES[0];

  /** The theme a set of settings asks for, with the single colours the user changed on top of it. */
  function current(settings) {
    let id = settings.theme;
    if (settings.themeAuto && typeof matchMedia === 'function') {
      id = matchMedia('(prefers-color-scheme: light)').matches ? settings.themeLight || 'light' : settings.themeDark || 'midnight';
    }
    const theme = find(id, settings.customThemes);
    const tokens = { ...tokensOf(theme) };
    const accent = isHex(settings.customAccent) ? settings.customAccent : '';
    if (isHex(settings.customBg)) tokens['--bg-canvas'] = pageColour(settings.customBg, tokens['--text-primary']);
    if (accent) Object.assign(tokens, { '--accent': accent, '--accent-fill': accent, '--accent-fg': readableOn(accent) });
    if (settings.highContrast) {
      const [text, surface] = [tokens['--text-primary'], tokens['--bg-surface']];
      Object.assign(tokens, { '--text-secondary': mix(text, surface, 0.08), '--text-muted': mix(text, surface, 0.16), '--border-subtle': mix(surface, text, 0.42), '--border-strong': mix(surface, text, 0.66) });
    }
    return { theme, tokens, changed: Boolean(isHex(settings.customBg) || accent || settings.highContrast) };
  }

  /** Calls back when the system goes from light to dark or the other way. */
  function watchSystem(callback) {
    if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: light)').addEventListener('change', callback);
  }

  /** Writes a palette on an element. */
  function apply(element, tokens) {
    for (const [token, value] of Object.entries(tokens)) element.style.setProperty(token, value);
    element.style.setProperty('--mp-accent-fill', tokens['--accent-fill']);
  }

  function clear(element) {
    for (const token of [...TOKENS, '--mp-accent-fill']) element.style.removeProperty(token);
  }

  /**
   * Shows a change of the whole page as a circle that grows from a point of the window, like paint.
   * Without `on`, and where the browser has no view transitions, it is simply there.
   * `within` is a shadow root that changes as well.
   */
  function reveal(change, { on = true, at, within } = {}) {
    if (!on || !document.startViewTransition || document.visibilityState !== 'visible') {
      change();
      return;
    }
    const [x, y] = at || [innerWidth, 0];
    const far = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const transition = document.startViewTransition(() => {
      change();
      // Buttons that fade into their new colour would arrive after the circle.
      for (const root of [document, within]) root?.getAnimations().forEach((moving) => { if (moving instanceof CSSTransition) moving.finish(); });
    });
    transition.ready.then(() => document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${far}px at ${x}px ${y}px)`] },
      { duration: 560, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' }
    ), () => {}); // skipped: the change has been made all the same
    transition.finished.catch(() => {});
  }

  // ---- Checking what others made -----------------------------------------------------------------
  const plain = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
  const newId = (kind) => `${kind}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

  /** A theme from someone else's file, with only what a theme may have in it, or null. */
  function cleanTheme(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const hex = (key) => (isHex(raw[key]) ? raw[key].trim().toLowerCase() : undefined);
    const theme = { id: /^sajat-[a-z0-9]{4,24}$/.test(raw.id) ? raw.id : newId('sajat'), name: plain(raw.name, 40) || tr('Névtelen téma'), author: plain(raw.author, 40) };
    for (const key of ['bg', 'surface', 'text', 'accent', 'fill', 'success', 'warning', 'danger']) if (hex(key)) theme[key] = hex(key);
    if (!theme.bg || !theme.accent) return null;
    theme.dark = typeof raw.dark === 'boolean' ? raw.dark : luminance(theme.bg) < 0.25;
    const tokens = Object.fromEntries(Object.entries(raw.tokens && typeof raw.tokens === 'object' ? raw.tokens : {}).filter(([token, value]) => TOKENS.includes(token) && isHex(value)));
    if (Object.keys(tokens).length && visible({ ...theme, tokens })) theme.tokens = tokens;
    return theme;
  }

  // ---- Share codes -------------------------------------------------------------------------------
  // "BM1-" and then the JSON, deflated, in base64url. The app reads and writes the same codes.
  const PREFIX = 'BM1-';
  const MAX_CODE = 400_000;
  const MAX_JSON = 1_500_000;
  const MAX_FILE = 40_000_000; // a backup has every note, flash card and picture in it

  const throughStream = async (bytes, stream, limit) => {
    const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const parts = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) { reader.cancel().catch(() => {}); throw Object.assign(new Error(tr('A kód túl nagy.')), { tooBig: true }); }
      parts.push(value);
    }
    return new Uint8Array(await new Blob(parts).arrayBuffer());
  };

  /** Anything shareable -> its code. */
  async function encode(kind, data) {
    const bytes = await throughStream(new TextEncoder().encode(JSON.stringify({ kind, ...data })), new CompressionStream('deflate-raw'), MAX_JSON);
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return PREFIX + btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function unpack(input) {
    // As it stands, with a word after it perhaps; or broken into lines by the program it was sent in.
    const codes = [input, input.replace(/\s+/g, '')].map((text) => /BM1-([A-Za-z0-9_-]+)/.exec(text)?.[1]).filter(Boolean);
    if (!codes.length) throw new Error(tr('Ez nem BetterMoodle-kód. A kódok így kezdődnek: BM1-'));
    for (const code of codes) {
      try {
        const binary = atob(code.replace(/-/g, '+').replace(/_/g, '/'));
        return new TextDecoder().decode(await throughStream(Uint8Array.from(binary, (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw'), MAX_JSON));
      } catch (err) {
        if (err?.tooBig) throw err;
      }
    }
    throw new Error(tr('A kód hiányos vagy sérült. Másold ki újra az egészet.'));
  }

  /** A code, or the JSON of a shared file -> { kind, ... }. Throws an Error whose text can be shown. */
  async function decode(text) {
    const input = String(text || '').trim();
    if (!input) throw new Error(tr('Illessz be egy kódot, vagy válassz egy fájlt.'));
    const isJson = input.startsWith('{');
    if (input.length > (isJson ? MAX_FILE : MAX_CODE)) throw new Error(isJson ? tr('A fájl túl nagy.') : tr('A kód túl nagy.'));
    const json = isJson ? input : await unpack(input);
    try {
      const data = JSON.parse(json);
      if (data && typeof data === 'object' && typeof data.kind === 'string') return data;
    } catch { /* told below */ }
    throw new Error(tr('Ebben nincs BetterMoodle-téma, borítócsomag vagy beállítás.'));
  }

  return { MAX_FILE, TOKENS, TOKEN_NAMES, THEMES, isHex, mix, contrast, luminance, readableOn, derive, tokensOf, nameOf, find, current, watchSystem, apply, clear, reveal, plain, newId, cleanTheme, encode, decode };
})();

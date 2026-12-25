// ==========================================================================
// BetterMoodle - Languages
// The texts in the code are Hungarian, and the Hungarian text is also the key: tr('Mentés') gives
// "Save" in English. The translations are in core/words.js (pages, popup, side panel) and
// core/words-plugins.js and core/words-settings.js. A text without a translation stays Hungarian.
// The language is fixed for the life of a page: whoever changes it loads the page again.
// ==========================================================================
'use strict';

globalThis.BetterMoodleI18n ??= (() => {
  const LANGUAGES = [['hu', 'Magyar', 'hu-HU'], ['en', 'English', 'en-GB'], ['de', 'Deutsch', 'de-DE']];
  const words = new Map(); // Hungarian text -> [English, German]; each a text, or [for one, for more]
  let at = 0; // which of LANGUAGES

  const add = (table) => { for (const [text, translations] of Object.entries(table)) words.set(text, translations); };

  /** The first language of the browser that we speak; English for everybody else. */
  function ofBrowser() {
    const wanted = globalThis.navigator?.languages || [];
    return wanted.map((tag) => String(tag).slice(0, 2).toLowerCase()).find((tag) => LANGUAGES.some(([id]) => id === tag)) || 'en';
  }

  /** @param {string} setting 'auto' or one of LANGUAGES, as in the settings */
  const idOf = (setting) => (LANGUAGES.some(([id]) => id === setting) ? setting : ofBrowser());
  const use = (setting) => { at = LANGUAGES.findIndex(([id]) => id === idOf(setting)); };

  /** tr('{1} fájl letöltve', 3). The first number decides between the forms for one and for more. */
  function tr(text, ...values) {
    let found = at === 0 ? text : words.get(text)?.[at - 1] ?? text;
    if (Array.isArray(found)) found = found[Number(values.find((value) => typeof value === 'number')) === 1 ? 0 : 1];
    return values.length ? found.replace(/\{(\d)\}/g, (whole, n) => (n <= values.length ? values[n - 1] : whole)) : found;
  }

  const locale = () => LANGUAGES[at][2];
  const upper = (text) => text.charAt(0).toLocaleUpperCase(locale()) + text.slice(1);
  /** For the middle of a sentence. German keeps the capitals of its nouns. */
  const lower = (text) => (LANGUAGES[at][0] === 'de' ? text : text.toLocaleLowerCase(locale()));
  /** Seconds, milliseconds or a Date as the options of Intl.DateTimeFormat say. */
  const date = (when, options) => new Intl.DateTimeFormat(locale(), options).format(when);
  const time = (when) => date(when, { hour: '2-digit', minute: '2-digit' });
  /** Monday to Sunday, 'long' or 'short'. */
  const weekdays = (style) => Array.from({ length: 7 }, (_, i) => upper(date(new Date(2024, 0, 1 + i, 12), { weekday: style })));
  const number = (value, digits = 0) => value.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const compare = (a, b) => String(a).localeCompare(String(b), locale());

  /** Translates the texts that are in a page's HTML. */
  function page(root = document.documentElement) {
    document.documentElement.lang = LANGUAGES[at][0];
    if (at === 0) return;
    const change = (text) => { const key = text.trim(); return key && words.has(key) ? text.replace(key, () => tr(key)) : text; };
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.currentNode; node; node = walker.nextNode()) {
      if (node.nodeType === 3) {
        if (node.parentNode.nodeName !== 'SCRIPT' && node.data.trim()) node.data = change(node.data);
      } else {
        for (const name of ['title', 'aria-label', 'placeholder', 'alt']) if (node.hasAttribute(name)) node.setAttribute(name, change(node.getAttribute(name)));
      }
    }
  }

  return { LANGUAGES, add, idOf, use, tr, page, upper, lower, date, time, weekdays, number, compare, get language() { return LANGUAGES[at][0]; }, get locale() { return locale(); } };
})();

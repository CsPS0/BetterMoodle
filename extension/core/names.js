// ==========================================================================
// BetterMoodle - Shorter names
// A course, a teacher or any other text can have a shorter name, which only the user sees. What Moodle calls
// it stays in the data: pictures, searching, file names and everything that is saved go by that one.
// The same file is in the web app (webapp/js/names.js, written by scripts/covers.mjs).
// ==========================================================================
'use strict';

globalThis.BetterMoodleNames = (() => {
  const MOST = 300; // names
  const LONGEST = 200; // characters of what is replaced
  const SHORT = 80; // and of what stands there instead
  // What is typed, sent to Moodle or run must stay as it is. The page of the names shows the long ones too.
  const LEAVE = 'script, style, noscript, template, textarea, input, select, code, pre, svg, [contenteditable]:not([contenteditable="false"]), [data-names="own"]';
  // Where Moodle and BetterMoodle write a title on a browser tab: "Kurzus: Matematika 11.B | School".
  const TAB_PARTS = / \| /;

  const plain = (value, max) => String(value ?? '').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();

  /** Only what may be there: { 'Teszt Tanárnő Dr.': 'Tanárnő' }. A single letter would change every page. */
  function clean(raw) {
    const result = {};
    for (const [from, to] of Object.entries(raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}).slice(0, MOST)) {
      const [own, short] = [plain(from, LONGEST), typeof to === 'string' ? plain(to, SHORT) : ''];
      if (own.length >= 3 && short && short !== own && own !== '__proto__') result[own] = short;
    }
    return result;
  }

  let texts = new Map(); // what stands in Moodle → what to show
  let titles = new Map(); // the same for courses: only where the text is nothing but the title
  let pattern = null;
  const isOn = () => Boolean(pattern || titles.size);

  /** Takes the names from the settings and shows them on everything that is watched. Without any, Moodle's own come back. */
  function use({ names, courseStyles, cachedCourses } = {}) {
    const before = isOn();
    texts = new Map(Object.entries(clean(names)));
    titles = new Map();
    const twice = new Set();
    for (const { id, title } of cachedCourses || []) {
      const own = plain(title, 1000);
      // Two courses with the same title can only be told apart where their number is known.
      if (titles.has(own) || twice.has(own)) { titles.delete(own); twice.add(own); continue; }
      const short = plain(courseStyles?.[id]?.name, SHORT);
      if (own) titles.set(own, short && short !== own ? short : null);
    }
    for (const [own, short] of titles) if (!short) titles.delete(own);
    // "Kémia 11" is "Kémia" for the user, and another course is really called that: it would be taken for the other one.
    for (const short of [...titles.values()]) titles.delete(short);
    // The longest first: "Kiss Anna Mária" before "Kiss Anna".
    const some = [...texts.keys()].sort((a, b) => b.length - a.length).map((text) => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&').replace(/ /g, '\\s+'));
    pattern = some.length ? new RegExp(`(?<![\\p{L}\\p{N}])(?:${some.join('|')})(?![\\p{L}\\p{N}])`, 'gu') : null;
    if (before || isOn()) refresh();
  }

  /** A text as the user wants to see it. */
  function say(text) {
    const all = String(text ?? '');
    const whole = titles.size ? titles.get(plain(all, 1000)) : null;
    if (whole) return all.replace(/\S(?:[\s\S]*\S)?/, () => whole);
    return pattern ? all.replace(pattern, (found) => texts.get(plain(found, LONGEST)) ?? found) : all;
  }

  // ---- On a page ---------------------------------------------------------------------------------
  // Only the text itself changes, so links, buttons and what Moodle has bound to them stay as they are.
  const written = new WeakMap(); // text node → { own, shown }
  const watched = new Map(); // root → its observer
  let tab = null; // { own, shown }

  const ownOf = (node) => {
    const was = written.get(node);
    return was && node.nodeValue === was.shown ? was.own : node.nodeValue;
  };
  function show(node) {
    const own = ownOf(node);
    const shown = say(own);
    if (shown === own) written.delete(node);
    else written.set(node, { own, shown });
    if (node.nodeValue !== shown) node.nodeValue = shown;
  }
  function walk(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (!root.parentElement?.closest(LEAVE)) show(root);
      return;
    }
    if (root.nodeType === Node.ELEMENT_NODE ? root.closest(LEAVE) : root.nodeType !== Node.DOCUMENT_FRAGMENT_NODE) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => (node.nodeType === Node.TEXT_NODE ? NodeFilter.FILTER_ACCEPT : node.matches(LEAVE) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP));
    while (walker.nextNode()) show(walker.currentNode);
  }
  function showTab() {
    const own = pageTitle();
    const shown = own.split(TAB_PARTS).map((part) => {
      const said = say(part);
      const [, kind, rest] = said === part ? /^([^:]{1,40}: )(.+)$/s.exec(part) || [] : [];
      return rest ? kind + say(rest) : said;
    }).join(' | ');
    tab = shown === own ? null : { own, shown };
    if (document.title !== shown) document.title = shown;
  }
  function refresh() {
    for (const [root, observer] of watched) {
      if (root.isConnected) { walk(root); continue; }
      observer.disconnect(); // a part of the page that was built again
      watched.delete(root);
    }
    if (watched.size && watched.has(document.body)) showTab();
  }

  /** From now on shows the names in [root], also in what is added to it later. Before it is drawn, so nothing flickers. */
  function watch(root) {
    if (!root || watched.has(root)) return;
    const observer = new MutationObserver((records) => {
      if (isOn()) for (const { addedNodes } of records) addedNodes.forEach(walk);
    });
    observer.observe(root, { childList: true, subtree: true });
    watched.set(root, observer);
    if (!isOn()) return;
    walk(root);
    if (root === document.body) showTab();
  }

  /** What Moodle wrote in an element, without the parts that match [except]. Whatever is read from the page to be kept or compared has to be read with this. */
  function textOf(el, except) {
    if (!el) return '';
    if (!isOn() && !except) return el.textContent;
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let text = '';
    while (walker.nextNode()) if (!except || !walker.currentNode.parentElement.closest(except)) text += ownOf(walker.currentNode);
    return text;
  }
  /** The same for the title on the browser tab. */
  const pageTitle = () => (tab && document.title === tab.shown ? tab.own : document.title);

  return { SHORT, LONGEST, clean, use, say, watch, textOf, pageTitle };
})();

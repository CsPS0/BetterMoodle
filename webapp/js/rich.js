// BetterMoodle web app: formatted texts. What a teacher or a classmate wrote is taken apart, and a new text is built out of what is on the
// lists below. The sign-in is kept on this page's origin, so nothing of Moodle's HTML ever gets into the page itself.
'use strict';

globalThis.BMRich = (() => {
  const { tr } = BetterMoodleI18n;
  const HTML = 'http://www.w3.org/1999/xhtml';

  // ---------------------------------------------------------------- what is allowed
  // What a tag becomes in the new text. The page has titles of its own above those of a text.
  const TAGS = new Map([
    ...'p div br hr h3 h4 h5 h6 strong b em i u s del ins sub sup small mark code kbd samp var pre blockquote q cite abbr dfn ul ol li dl dt dd table caption thead tbody tfoot tr th td figure figcaption details summary ruby rt rp bdi bdo wbr'.split(' ').map((tag) => [tag, tag]),
    ...'section article header footer main nav aside center form fieldset legend address hgroup dialog'.split(' ').map((tag) => [tag, 'div']),
    ['h1', 'h3'], ['h2', 'h3'], ['strike', 's'], ['menu', 'ul'], ['dir', 'ul'], ['tt', 'code'], ['xmp', 'pre'], ['listing', 'pre'], ['plaintext', 'pre']
  ]);
  // These go with all that is in them. Any other tag goes alone, and what is in it stays.
  const DROPPED = new Set('script style template noscript noembed noframes iframe title textarea select datalist input frame frameset'.split(' '));
  const NO_WORDS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol', 'dl', 'br', 'hr', 'wbr']); // no words stand in them directly
  // What editors write as a style, as the tag for it. The text's own colours and letters are left out: they are made for another page.
  const STYLES = [[/font-weight\s*:\s*(bold|[6-9]00)/i, 'strong'], [/font-style\s*:\s*italic/i, 'em'], [/text-decoration(-line)?\s*:[^;]*underline/i, 'u'], [/text-decoration(-line)?\s*:[^;]*line-through/i, 's']];

  const DEEPEST = 100; // so many boxes in each other stay. A few hundred bring the browser down, and no text needs them

  /** What a tag becomes: '' when only what is in it stays, null when that goes too. */
  const rule = (tag) => (DROPPED.has(tag) ? null : TAGS.get(tag) || '');

  const number = (value, from, to) => (/^\s*-?\d{1,6}\s*$/.test(value ?? '') && Number(value) >= from && Number(value) <= to ? Number(value) : null);
  const oneOf = (value, list) => (list.includes(value) ? value : null);
  /** The attributes that stay on a tag of the new text. `given`: name → value. */
  function attributes(tag, given) {
    const get = (name) => given.get(name);
    const word = (name) => (get(name) || '').trim().toLowerCase();
    const all = {
      lang: /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(get('lang') || '') ? get('lang') : null,
      dir: oneOf(word('dir'), ['ltr', 'rtl', 'auto'])
    };
    if (tag === 'td' || tag === 'th') Object.assign(all, { colspan: number(get('colspan'), 2, 100), rowspan: number(get('rowspan'), 2, 1000) });
    if (tag === 'th') all.scope = oneOf(word('scope'), ['row', 'col', 'rowgroup', 'colgroup']);
    if (tag === 'ol') Object.assign(all, { start: number(get('start'), -9999, 9999), type: oneOf((get('type') || '').trim(), ['1', 'a', 'A', 'i', 'I']), reversed: given.has('reversed') });
    if (tag === 'li') all.value = number(get('value'), -9999, 9999);
    if (tag === 'details') all.open = given.has('open');
    if (tag === 'abbr' || tag === 'dfn') all.title = get('title');
    return Object.fromEntries(Object.entries(all).filter(([, value]) => value !== null && value !== undefined && value !== false && value !== ''));
  }
  function alignment(tag, given) {
    const side = /text-align\s*:\s*(center|right|end)/i.exec(given.get('style') || '')?.[1] || given.get('align') || (tag === 'center' ? tag : '');
    return { center: 'is-center', right: 'is-right', end: 'is-right' }[side.toLowerCase()] || null;
  }

  // ---------------------------------------------------------------- addresses
  const pathOn = (url, site) => {
    const { origin, pathname } = new URL(`${site}/`);
    return url.origin === origin && url.pathname.startsWith(pathname) ? url.pathname.slice(pathname.length - 1) : null;
  };
  /** Where an address leads: { href, kind }, or null when it leads nowhere. kind: 'file' and 'site' are in this Moodle, 'out' is any other site. */
  function address(raw, site) {
    const text = String(raw ?? '').trim();
    if (!text || text.startsWith('#')) return null; // there are no marks to jump to in the new text
    let url;
    try {
      url = new URL(text, `${site}/`);
    } catch {
      return null;
    }
    if (url.protocol === 'mailto:' || url.protocol === 'tel:') return { href: url.href, kind: 'mail' };
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    url.username = url.password = ''; // what stands before an @ only pretends to be the site
    const path = pathOn(url, site);
    return { href: url.href, kind: path === null ? 'out' : /^\/(webservice\/)?pluginfile\.php\//.test(path) ? 'file' : 'site' };
  }

  /** What an address of this Moodle shows: a course, an activity, or a topic of a forum. Null when it is something else. */
  function placeOf(href, site) {
    const url = new URL(href);
    const path = pathOn(url, site);
    const id = (name) => number(url.searchParams.get(name), 1, 999999) || Number(/^\d{7,12}$/.exec(url.searchParams.get(name) || '')?.[0]) || 0;
    if (/^\/(course\/view|grade\/report\/[a-z]+\/index)\.php$/.test(path || '')) return id('id') > 1 ? { courseid: id('id'), ...(path.startsWith('/grade') && { grades: true }) } : null; // 1 is the site itself
    const post = Number(/^#p(\d{1,12})$/.exec(url.hash)?.[1]) || id('parent');
    if (path === '/mod/forum/discuss.php') return id('d') ? { type: 'forum', discussion: id('d'), ...(post && { post }) } : null;
    const type = /^\/mod\/([a-z][a-z0-9]*)\/view\.php$/.exec(path || '')?.[1];
    return type && id('id') ? { type, cmid: id('id') } : null;
  }

  /** The page for what is made for a frame: a player that stands alone does not start everywhere. */
  function openly(href) {
    const { hostname, pathname } = new URL(href);
    const part = (pattern) => pattern.exec(pathname)?.[1];
    const id = /^www\.youtube(-nocookie)?\.com$/.test(hostname) ? part(/^\/embed\/([\w-]+)$/) : hostname === 'player.vimeo.com' ? part(/^\/video\/(\d+)$/) : hostname === 'drive.google.com' ? part(/^\/file\/d\/([\w-]+)\/preview$/) : null;
    if (!id) return href;
    return hostname === 'player.vimeo.com' ? `https://vimeo.com/${id}` : hostname === 'drive.google.com' ? `https://drive.google.com/file/d/${id}/view` : `https://www.youtube.com/watch?v=${id}`;
  }

  const decoded = (text) => {
    try { return decodeURIComponent(text); } catch { return text; }
  };
  /** The name of the file that an address ends with. */
  const fileName = (href) => decoded(new URL(href).pathname.split('/').pop());

  // ---------------------------------------------------------------- the new text
  /**
   * Builds a text anew: { parts, empty }. `nodes`: what was read, as in a page. `files`: those of a page activity, which its text names
   * without an address. `make` makes the parts: text(value), element(tag, attributes, kids), link(to, kids), opener(to, text),
   * picture({ src, alt, width, height }), player({ tag, src, name }).
   */
  function build(nodes, { site, make, files = null }) {
    const named = new Map((files || []).filter((file) => file.fileurl).map((file) => [`${file.filepath || '/'}${file.filename}`.replace(/^\/+/, ''), file.fileurl]));
    const nameIn = (raw) => decoded(String(raw ?? '').trim().replace(/[?#].*$/, '')).replace(/^(\.?\/)+/, '');
    const place = (raw) => address(named.get(nameIn(raw)) || raw, site);
    let seen = 0; // how much there is to read or to look at
    let deep = 0; // in how many boxes
    const text = (value) => {
      if (value.trim()) seen++;
      return make.text(value);
    };
    const show = (part) => {
      seen++;
      return part;
    };

    function picture(given, inLink) {
      const src = (given.get('src') || '').trim();
      const alt = (given.get('alt') || '').trim();
      const what = { alt, width: number(given.get('width'), 1, 4000), height: number(given.get('height'), 1, 4000) };
      if (/^data:image\/(png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i.test(src)) return show(make.picture({ src, ...what }));
      const to = place(src);
      if (to?.kind === 'file') return show(make.picture({ src: to.href, ...what }));
      // Loading it from another site would tell that site who reads this. Moodle's own small drawings may not be loaded from here.
      if (to?.kind === 'out' && !inLink) return make.link(to, [text(alt || tr('Kép megnyitása'))]);
      return alt ? text(alt) : null;
    }
    function media(tag, node, given, inLink) {
      const sources = [given.get('src'), ...[...node.childNodes].filter((kid) => kid.localName === 'source').map((kid) => [...kid.attributes].find(({ name }) => name === 'src')?.value)].map(place).filter(Boolean);
      const own = sources.find(({ kind }) => kind === 'file');
      if (own && !inLink) return show(make.player({ tag, src: own.href, name: fileName(own.href) }));
      const other = sources.find(({ kind }) => kind === 'out');
      return other && !inLink ? show(make.opener(other, tr('Megnyitás új lapon'))) : all(node.childNodes, inLink); // often a link, for browsers that cannot play it
    }
    function link(node, given, inLink) {
      const to = inLink ? null : place(given.get('href'));
      if (!to) return all(node.childNodes, inLink);
      const before = seen;
      const kids = all(node.childNodes, true);
      return make.link(to, seen > before ? kids : [...kids, text(to.href.replace(/^[a-z]+:(\/\/)?/, ''))]);
    }
    function one(node, inLink) {
      if (node.nodeType === 3) return text(node.nodeValue);
      if (node.nodeType !== 1 || node.namespaceURI !== HTML) return null; // drawings and formulas can carry links and scripts of their own
      const tag = node.localName;
      const given = new Map([...node.attributes].map(({ name, value }) => [name, value]));
      if (tag === 'img') return picture(given, inLink);
      if (tag === 'video' || tag === 'audio') return media(tag, node, given, inLink);
      if (tag === 'a') return link(node, given, inLink);
      if (tag === 'iframe') {
        const to = place(given.get('src'));
        return to && to.kind !== 'mail' && !inLink ? show(make.opener({ ...to, href: openly(to.href) }, tr('Beágyazott tartalom megnyitása'))) : null;
      }
      const becomes = rule(tag);
      if (becomes === null) return null;
      if (deep >= DEEPEST && node.childNodes.length) return [...all(node.childNodes, inLink), make.text(' ')];
      const style = NO_WORDS.has(becomes) ? '' : given.get('style') || '';
      const looks = STYLES.filter(([look]) => look.test(style)).map(([, as]) => as);
      const boxes = looks.length + (becomes ? 1 : 0);
      deep += boxes;
      const kids = looks.reduceRight((inner, as) => [make.element(as, {}, inner)], all(node.childNodes, inLink));
      deep -= boxes;
      return becomes ? make.element(becomes, { ...attributes(becomes, given), class: alignment(tag, given) }, kids) : kids;
    }
    const all = (some, inLink = false) => [...some].flatMap((node) => one(node, inLink)).filter((part) => part !== null);

    const parts = all(nodes);
    return { parts, empty: !seen };
  }

  const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  /** HTML makes one space of several, and none of those in front of a line. In a program they mean something, so they are written as ones that stay. */
  const spaces = (some, at) => (at ? `${'&nbsp;'.repeat(some.length - 1)} ` : '&nbsp;'.repeat(some.length));
  const lines = (text) => text.replace(/[^\S\n]+$/gm, '').replace(/^\n+|\n+$/g, '');
  /** Typed text as Moodle's own editor would have saved it. */
  const fromPlain = (text) => lines(text.replace(/\r\n?/g, '\n').replaceAll('\t', '    ')).split(/\n{2,}/).filter(Boolean)
    .map((part) => `<p>${part.split('\n').map((line) => escape(line).replace(/^ +| {2,}/g, spaces)).join('<br>')}</p>`).join('');

  /** The other way round, null when there is more in it than lines: that would get lost. `text` makes plain text of what stands in a line. */
  function toPlain(html, text = String) {
    const STAYS = '\ue000'; // stands for such a space, because `text` makes one of several too
    let plain = '';
    for (const one of String(html || '').split(/(<[^>]*>)/)) {
      if (!one.startsWith('<')) plain += text(one.replace(/&nbsp;|&#160;|&#xa0;|\u00a0/gi, STAYS).replace(/\s+/g, ' ')).replaceAll(STAYS, ' ');
      else if (/^<br ?\/?>$/i.test(one)) plain += '\n';
      else if (/^<\/?p>$/i.test(one)) plain += '\n\n';
      else return null;
    }
    return lines(plain).replace(/\n{3,}/g, '\n\n');
  }

  // ---------------------------------------------------------------- in the page
  const PICTURES = 80; // so many stay at hand, so that they do not come again whenever a page is drawn
  let parser = null;
  /** What Moodle sent, taken apart. Nothing in it runs or is loaded. */
  function read(html) {
    parser ??= new DOMParser();
    const { body } = parser.parseFromString(String(html), 'text/html');
    // The fields of a form can stand in the way of what every element knows about itself.
    for (const el of body.querySelectorAll('[id], [name]')) for (const name of ['id', 'name']) Element.prototype.removeAttribute.call(el, name);
    return body.childNodes;
  }

  /**
   * A drawing (SVG) can carry a script. It never runs in a picture, but it would when the drawing is opened alone, and with an address of this
   * page it would belong to the app and could read the sign-in. With the whole drawing as its address it belongs to nobody.
   */
  const dataOf = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const pictures = new Map(); // address -> promise of its address in this page
  function fetchPicture(src) {
    let one = pictures.get(src);
    if (one) return one;
    one = BMApp.client.fetchFile(src, { limit: 60000 }).then((blob) => {
      if (!/^image\//.test(blob.type)) throw new Error(`no picture: ${blob.type}`);
      return /^image\/(png|jpe?g|gif|webp|avif|bmp)$/.test(blob.type) ? URL.createObjectURL(blob) : dataOf(blob);
    });
    pictures.set(src, one);
    one.catch(() => { if (pictures.get(src) === one) pictures.delete(src); });
    if (pictures.size > PICTURES) drop(pictures.keys().next().value); // the oldest; where it is shown it stays
    return one;
  }
  function drop(src) {
    pictures.get(src).then((url) => setTimeout(() => URL.revokeObjectURL(url), 1000), () => {}); // it can have come just now, on its way into the page
    pictures.delete(src);
  }
  let watcher = null;
  /** Loads a picture when it is about to be seen. */
  function later(img, load) {
    if (typeof IntersectionObserver !== 'function') return load();
    watcher ??= new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) if (isIntersecting) {
        watcher.unobserve(target);
        target.dispatchEvent(new Event('wanted'));
      }
    }, { rootMargin: '400px' });
    img.addEventListener('wanted', load, { once: true });
    watcher.observe(img);
  }

  const MAKE = {
    text: (value) => value,
    element(tag, given, kids) {
      const el = BMUi.h(tag, given, kids);
      return tag === 'table' ? BMUi.h('div', { class: 'scroll' }, el) : el;
    },
    link(to, kids) {
      if (to.kind === 'file' && BMApp.session.downloadfiles) {
        const name = fileName(to.href);
        return BMUi.h('a', { ...BMParts.out(to.href), title: tr('Letöltés: {1}', name), onclick: (event) => {
          event.preventDefault(); // without the token Moodle would ask for a sign-in
          BMParts.download({ filename: name, fileurl: to.href }, event.currentTarget);
        } }, kids);
      }
      return BMUi.h('a', to.kind === 'site' ? BMParts.onSite(to.href) : to.kind === 'mail' ? { href: to.href } : BMParts.out(to.href), kids);
    },
    opener: (to, text) => BMUi.h('a', { class: 'chip', ...(to.kind === 'site' ? BMParts.onSite(to.href) : BMParts.out(to.href)) }, BMUi.icon('external'), BMUi.h('span', null, text)),
    picture({ src, alt, width, height }) {
      const img = BMUi.h('img', { alt, width, height, decoding: 'async' });
      if (src.startsWith('data:')) img.src = src;
      else {
        img.classList.add('is-loading');
        const missing = () => img.replaceWith(BMUi.h('span', { class: 'missing' }, alt || tr('Egy kép nem töltődött be.')));
        later(img, () => fetchPicture(src).then((url) => {
          img.addEventListener('load', () => img.classList.remove('is-loading'), { once: true });
          img.addEventListener('error', missing, { once: true });
          img.src = url;
        }).catch(missing));
      }
      return img;
    },
    /** The address with the token gets into the page only when it is to be played. */
    player({ tag, src, name }) {
      const button = BMUi.h('button', { class: 'chip', type: 'button', onclick: () => {
        const player = BMUi.h(tag, { class: `player-${tag}`, src: BMApp.client.fileUrl(src), controls: true, autoplay: true, playsinline: true, 'aria-label': name });
        button.replaceWith(player);
        player.focus();
      } }, BMUi.icon('play'), BMUi.h('span', null, tr('Lejátszás: {1}', name)));
      return button;
    }
  };

  const isBlank = (node) => !node.textContent.trim() && !(node.nodeType === 1 && (node.matches('img, hr, table') || node.querySelector('img, hr, table')));
  /** Editors leave empty lines at both ends, and Moodle puts a box around everything. */
  function tidy(el) {
    for (;;) {
      while (el.firstChild && isBlank(el.firstChild)) el.firstChild.remove();
      while (el.lastChild && isBlank(el.lastChild)) el.lastChild.remove();
      const only = el.childNodes.length === 1 ? el.firstChild : null;
      if (only?.localName !== 'div' || only.className || only.lang || only.dir) return el;
      only.replaceWith(...only.childNodes);
    }
  }

  const kept = new Map(); // what is on the open page: key -> { html, el }
  let still = null; // tells whether it is still the same page
  /**
   * A formatted text as an element, or null when there is nothing in it. With a `key` of its own on the page, the same element comes back
   * when the page is drawn again: its pictures stay, and a video in it goes on.
   */
  function show(html, key = '', { files = null } = {}) {
    if (!html) return null;
    if (!still?.()) {
      kept.clear();
      still = BMApp.here();
    }
    if (key && kept.get(key)?.html === html) return kept.get(key).el;
    const { parts, empty } = build(read(html), { site: BMApp.session.site, files, make: MAKE });
    const el = empty ? null : tidy(BMUi.h('div', { class: 'rich' }, parts));
    if (key) kept.set(key, { html, el });
    return el;
  }
  /** Somebody else sits here now. */
  function forget() {
    for (const src of [...pictures.keys()]) drop(src);
    kept.clear();
    still = null;
  }

  return { rule, attributes, address, placeOf, openly, build, fromPlain, toPlain, show, forget };
})();

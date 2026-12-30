// BetterMoodle web app: who is signed in, the frame around the pages, their addresses, and what several pages ask.
// A page is a file of its own in js/pages/. It says what it asks Moodle for (load) and what that looks like (draw), so the same
// answers can be drawn again for the other layout or another look, without asking again.
'use strict';

// Right after a release the browser can still have the page of the version before, without what this file needs. Loaded once more, it is the new one.
if (!globalThis.BMUi && performance.getEntriesByType('navigation')[0]?.type !== 'reload') location.reload();

globalThis.BMApp = (() => {
  const { h, fill, put, icon, iconButton, toText, rest, isResting } = BMUi;
  const { createClient, createMemory, questions, keyOf, deadlinesOf, isCut, wordsOf, FRESH, PATIENCE } = BMApi;
  const { tr } = BetterMoodleI18n;
  const root = document.documentElement;
  const [view, bar, menu, tabs, statusEl, dialog] = ['view', 'bar', 'menu', 'tabs', 'status', 'dialog'].map((id) => document.getElementById(id));
  tabs.setAttribute('aria-label', tr('Menü'));

  const SESSION_KEY = 'bm.session';
  const NOTICES = 'message_popup_get_popup_notifications';
  const COUNT = 'message_popup_get_unread_popup_notification_count';
  const EVENTS = 'core_calendar_get_action_events_by_timesort';
  const READING = 30000; // how long an answer may take, in milliseconds; after that the last one has to do

  // ---------------------------------------------------------------- what this device keeps
  const store = {
    get(key) {
      try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
    },
    set(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage is blocked: it lasts until the tab closes */ }
    },
    remove(key) {
      try { localStorage.removeItem(key); } catch { /* nothing is there */ }
    }
  };

  // ---------------------------------------------------------------- who is signed in
  let session = null; // { site, token, userid, … } and what the site says about itself (aboutSite)
  let client = null;
  const database = BMKeep.browser();
  let keeper = null; // keeps Moodle's answers on this device too (js/keep.js)
  let memory = null; // Moodle's answers; another one for everybody who signs in
  let q = null; // the questions (js/api.js)
  let tasks = null; // asks about the assignments (js/tasks.js)
  let desk = null; // the answers that the user is working on (js/edit.js)

  const whose = ({ site, userid }) => `${site} ${userid}`;
  /** Whether this is still the one who is signed in. Another tab can have changed that. */
  const isIn = (one) => Boolean(one) && store.get(SESSION_KEY)?.token === one.token;
  const keptFor = (one) => BMKeep.open(database, whose(one), () => isIn(one));

  /** From now on the app belongs to `next`, who has these answers from last time. */
  function use(next, kept = null) {
    turn++; // what is still being asked is not for the one who comes now
    for (const edit of desk?.all() || []) edit.work?.control.abort(); // nobody may hand in somebody else's work
    for (const one of [client, memory]) one?.leave();
    keeper?.close();
    keeper = kept;
    session = next;
    client = next && createClient(next.site, next.token);
    memory = createMemory(kept);
    q = next && questions(next);
    tasks = next && BMTasks.createLoader({ client, has, memory, questions: q, text: toText, limit: READING });
    desk = next && BMEdit.desk(store, whose(next), toText);
    own = [];
    due = null;
    unread = counted = 0;
    named = dated = null;
    overdue = [];
    titles.clear();
    if (next) BMLook.useSite(next.site);
    BMLook.know([]);
    BMRich.forget();
  }

  /** What Moodle says about itself and the user. */
  const aboutSite = (info) => ({
    userid: info.userid,
    sitename: toText(info.sitename),
    fullname: toText(info.fullname),
    firstname: toText(info.firstname),
    version: String(info.version || ''),
    release: String(info.release || ''),
    uploadfiles: info.uploadfiles !== 0 && info.uploadfiles !== false,
    downloadfiles: info.downloadfiles !== 0 && info.downloadfiles !== false,
    functions: Array.isArray(info.functions) ? info.functions.map((f) => f.name) : null
  });
  /** Moodle can have got newer since the sign-in, or allow more or less than it did. */
  async function checkSite() {
    const info = await client.call('core_webservice_get_site_info', {}, { limit: READING }).catch(() => null); // the page meets the same trouble, and says so
    if (!info) return;
    Object.assign(session, aboutSite(info));
    if (isIn(session)) store.set(SESSION_KEY, session);
    frame();
  }
  /** Whether the school's Moodle offers all of these functions. */
  const has = (...names) => names.every((name) => !session.functions || session.functions.includes(name));

  async function signIn(site, token) {
    const info = await createClient(site, token).call('core_webservice_get_site_info');
    const next = { site, token, ...aboutSite(info) };
    use(next, await keptFor(next));
    store.set(SESSION_KEY, session);
    for (const page of pages.values()) page.forget?.();
    history.replaceState(history.state, '', '#/');
    layOut();
    open();
  }

  function signOut(message) {
    if (isIn(session)) store.remove(SESSION_KEY); // or else another tab has signed in since
    // What is written and not handed in yet goes only when the user wants to go. When the sign-in has run out, it waits for the same person.
    if (!message) store.remove(BMEdit.WRITING);
    // The next one to sit here must find nothing of this one.
    keeper?.clear();
    use(null);
    for (const page of pages.values()) page.forget?.();
    if (dialog.open) dialog.close();
    announce('');
    history.replaceState(history.state, '', location.pathname + location.search);
    layOut();
    pages.get('signin').message = message || '';
    open();
  }

  // ---------------------------------------------------------------- what several pages ask
  /** When older answers have to do, the page that asked says so. Should the new ones come after all, it shows them. */
  function older() {
    const one = now;
    return (err, at, later) => {
      one.late = { err: err || one.late?.err, at: Math.min(at, one.late?.at ?? at) };
      later?.then(() => { if (one === now) lookAgain(); }, () => {});
    };
  }
  /** What `loader` brings, from memory while it is new enough. */
  const recall = (key, loader, options) => memory.ask(key, loader, { onOld: older(), ...options });
  /** Moodle's answer to one of the questions: ask(q.contents(3)). */
  const ask = (question, options) => recall(keyOf(question), () => client.call(...question, { limit: READING }), options);
  /** What `find` looks for in an answer. What is new since the last one is found by asking again. */
  const look = (question, find) => memory.look(keyOf(question), () => client.call(...question, { limit: READING }), find, { onOld: older() });

  const titles = new Map(); // course -> its name in Moodle. Its cover follows that name, also when another one is shown.
  let named = null; // the answer that they are from
  let own = []; // the user's courses
  let due = null; // what has a deadline
  let dated = null; // the answer that it is from
  let overdue = []; // the assignments in it that are late
  let unread = 0; // notifications
  let counted = 0; // when they were counted

  /** The user's courses: { id, title, code, past, favourite, progress, lastaccess }. */
  const courses = async (options) => readCourses(await ask(q.courses(), options));
  /** Those that are known already, for what must not wait for Moodle. */
  const knownCourses = () => { const last = memory.peek(keyOf(q.courses())); return last ? readCourses(last.answer) : []; };
  function readCourses(answer) {
    if (answer !== named) {
      named = answer;
      own = (Array.isArray(answer) ? answer : []).map((c) => ({
        id: c.id, title: toText(c.fullname), code: toText(c.shortname), favourite: Boolean(c.isfavourite), lastaccess: c.lastaccess || 0,
        progress: typeof c.progress === 'number' ? Math.round(c.progress) : null, get past() { return Boolean(c.enddate) && c.enddate < BMDates.now(); }
      }));
      titles.clear();
      for (const { id, title } of own) titles.set(id, title);
      BMLook.know(own.map(({ id, title }) => ({ id, title })));
      frame();
    }
    return own;
  }
  /** Favourites first, then by the name that is shown. */
  const byName = (list) => [...list].sort((a, b) => b.favourite - a.favourite || BetterMoodleI18n.compare(nameOf(a.id), nameOf(b.id)));
  /** A course as the user wants to see it, by the name they gave it. */
  const nameOf = (id, title = '') => BMLook.courseName(id, titles.get(id) || title);
  /** What it is called in Moodle. */
  const titleOf = (id, title = '') => titles.get(id) || title;

  /** What has a deadline, the earliest first. Null when the school's Moodle does not tell. */
  async function events(options) {
    if (!has(EVENTS)) return null;
    readDue(await ask(q.events(), options));
    return due;
  }
  function readDue(answer) {
    const [now, before] = [BMDates.now(), due];
    const all = deadlinesOf(answer, now, toText);
    overdue = all.filter((event) => event.own && event.type === 'assign' && event.time < now);
    due = all.filter((event) => !overdue.includes(event) || !tasks.isGraded(event.cmid));
    const isNew = answer !== dated || due.length !== before?.length;
    dated = answer;
    if (isNew) frame();
  }
  /** Looks at what is late, and tells what is left of the deadlines then. */
  async function sift() {
    if (!overdue.length || !has('mod_assign_get_assignments', 'mod_assign_get_submission_status')) return due;
    await tasks.check(overdue.map(({ cmid }) => cmid));
    readDue(dated);
    return due;
  }
  /** How many things are to be done in a course: the number under its book. */
  const todoIn = (id) => (due || []).filter((event) => event.courseid === id).length;

  /** The number on the bell. When Moodle does not say it, the bell stays without one. */
  async function countNotices() {
    if (!has(NOTICES, COUNT)) return;
    counted = Date.now();
    const count = await client.call(COUNT, { useridto: session.userid }, { limit: READING }).catch(() => null);
    if (count !== null && Number.isFinite(Number(count))) setUnread(Number(count));
  }
  function setUnread(count) {
    if (unread === count) return;
    unread = count;
    frame();
    document.getElementById('bell')?.replaceWith(bell());
  }

  // ---------------------------------------------------------------- the frame
  // A phone has five tabs at the bottom, a computer has the menu on the left.
  const ENTRIES = [
    { name: '', pic: 'home', tab: tr('Kezdőlap'), menu: tr('Irányítópult') },
    { name: 'calendar', pic: 'calendar', tab: tr('Naptár') },
    { name: 'tasks', pic: 'assign', tab: tr('Feladatok'), menu: tr('Feladatok') },
    { name: 'courses', pic: 'book', tab: tr('Kurzusok') },
    { name: 'profile', pic: 'user', tab: tr('Profil') },
    { name: 'grades', pic: 'chart', menu: tr('Jegyek') },
    { name: 'notifications', pic: 'bell', menu: tr('Értesítések') }
  ];
  /** Whether there is a page of this name, and the school's Moodle has what it takes. */
  const offers = (name) => pages.has(name) && pages.get(name).offered?.() !== false;
  const entriesOf = (kind) => ENTRIES.filter((entry) => entry[kind] && offers(entry.name));
  const many = (count) => (count > 99 ? '99+' : String(count));
  const noticesLabel = () => (unread ? tr('Értesítések, {1} olvasatlan', unread) : tr('Értesítések'));
  /** On the start page of a phone. */
  const bell = () => (offers('notifications') ? h('a', { id: 'bell', class: 'icon-btn', href: '#/notifications', title: noticesLabel(), 'aria-label': noticesLabel() },
    icon('bell'), unread ? h('b', { class: 'bell-count', 'aria-hidden': 'true' }, many(unread)) : null) : null);

  function frame() {
    if (!now) return;
    menu.hidden = !session || !wide;
    tabs.hidden = !session || wide || !now.page.tab;
    redo(menu, menu.hidden ? () => menu.replaceChildren() : drawMenu);
    redo(tabs, tabs.hidden ? () => tabs.replaceChildren() : () => fill(tabs, entriesOf('tab').map(({ name, pic, tab }) => h('a', { class: now.name === name ? 'is-on' : null, href: `#/${name}`, 'aria-current': now.name === name ? 'page' : null }, icon(pic), h('span', null, tab)))));
  }

  function drawMenu() {
    const open = (cls) => menu.querySelector(cls)?.open;
    const [older, me, top] = [open('.menu-older'), open('.me'), menu.querySelector('.menu-courses')?.scrollTop || 0];
    const here = now.page.course ? now.where[0] : null;
    const row = ({ id, title }) => {
      const count = todoIn(id);
      return h('a', { class: `menu-course${id === here ? ' is-on' : ''}`, href: `#/course/${id}`, title, 'aria-current': id === here ? 'true' : null, 'aria-label': count ? tr('{1}, {2} teendő', nameOf(id), count) : null },
        BMParts.cover(id), h('span', { class: 'grow' }, nameOf(id)), count ? h('b', { class: 'num' }, String(count)) : null);
    };
    const [current, past] = [byName(own.filter((c) => !c.past)), byName(own.filter((c) => c.past))];
    fill(menu,
      h('a', { class: 'brand', href: '#/' }, h('img', { class: 'bar-logo', src: BMLook.logo(), alt: '' }), h('span', null, h('b', null, 'BetterMoodle'), h('small', null, new URL(session.site).host))),
      h('nav', { class: 'menu-links', 'aria-label': tr('Menü') }, entriesOf('menu').map(({ name, pic, menu: text }) => {
        const on = now.name === name && here === null;
        const count = name === 'notifications' && unread ? h('b', { class: 'pill', 'aria-hidden': 'true' }, many(unread)) : null;
        return h('a', { class: `menu-link${on ? ' is-on' : ''}`, href: `#/${name}`, 'aria-current': on ? 'page' : null, 'aria-label': count ? noticesLabel() : null }, icon(pic), text, count);
      })),
      h('div', { class: 'menu-head' }, h('span', null, tr('Kurzusaim')), h('span', { class: 'num' }, String(current.length))),
      h('nav', { class: 'menu-courses', 'aria-label': tr('Kurzusaim') }, current.map(row),
        past.length ? h('details', { class: 'menu-older', open: older || past.some(({ id }) => id === here) }, h('summary', { class: 'menu-link' }, tr('Korábbi kurzusok ({1})', past.length), icon('down')), past.map(row)) : null),
      h('details', { class: 'me', open: me }, h('summary', { class: 'menu-link' }, BMParts.face(session.fullname), h('span', { class: 'grow' }, session.fullname), icon('up')), BMParts.meEntries().map(({ pic, text, href, act }) => (href
        ? h('a', { class: 'menu-link', href, target: '_blank', rel: 'noopener' }, icon(pic), text)
        : h('button', { id: `me-${pic}`, class: 'menu-link', type: 'button', onclick: act }, icon(pic), text)))));
    menu.querySelector('.menu-courses').scrollTop = top;
  }

  /** The title bar of a phone, on every page further in. */
  function drawBar(what) {
    bar.hidden = !what;
    if (!what) return redo(bar, () => bar.replaceChildren());
    const { title, cover = null, after = null, below = null, named: hasOwn = false } = what;
    redo(bar, () => fill(bar, h('div', { class: 'bar-in' }, iconButton('back', tr('Vissza'), back, { id: 'back' }), cover, h(hasOwn ? 'span' : 'h1', { class: 'bar-name two-lines', title }, title), after), below));
  }

  let statusTimer = 0;
  /** A line at the bottom that goes away by itself. kind: 'info', 'success' or 'error'. */
  function announce(text, kind = 'info') {
    clearTimeout(statusTimer);
    statusEl.textContent = text;
    statusEl.dataset.kind = kind;
    if (text) statusTimer = setTimeout(() => { statusEl.textContent = ''; }, kind === 'error' ? 8000 : 5000);
  }
  /** Something that can be seen on the page anyway, for whoever has it read out. */
  const say = (text) => { document.getElementById('said').textContent = text; };

  // ---------------------------------------------------------------- pages
  const pages = new Map();
  /**
   * What a page is made of:
   *   needs    how many numbers there are after its name in the address: #/course/3 has one
   *   course   the first of them is a course
   *   tab      it is one of the tabs of a phone
   *   narrow   a computer has nothing in its place but the start page
   *   live     it is asked for again when the user comes back after a while
   *   offered  whether the school's Moodle has what it takes
   *   title    what stands over it while it loads
   *   parent   where "back" leads when there is nothing to go back to
   *   load     (where, show, fresh) gives its answers; show(answers) draws what is there so far, when the page is not drawn yet.
   *            `late` among them is trouble that was met, although there is something to show: { err, at, why }.
   *            `at` is given to show() with what is from memory: when the rest takes long, the page says from when that is
   *   draw     (answers, where) gives { title, bar, head, body }, and with `first` what a visit begins with when that is not the top
   *   forget   drops what belongs to the one who was signed in, and what was set on the page
   */
  const page = (name, what) => { pages.set(name, what); };

  let now = null; // the page that is open: { name, page, where, data, drawn, first, at, day: when it was drawn, late: older answers had to do, said: what the page tells of that, wrong }
  let turn = 0; // goes up when a page is asked for, so that an answer which comes late is dropped
  let visit = 0; // goes up when another page opens

  function address() {
    const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const where = rest.map((one) => (/^\d{1,12}$/.test(one) ? Number(one) : one));
    const one = pages.get(name);
    const fits = one && name !== 'signin' && where.slice(0, one.needs || 0).filter(Number.isInteger).length === (one.needs || 0) && offers(name) && !(wide && one.narrow);
    return fits ? { name, page: one, where } : { name: '', page: pages.get(''), where: [] };
  }

  /** Draws a part again. The focus and the caret stay, when what had them is there again. */
  function redo(el, draw) {
    const held = el.contains(document.activeElement) ? document.activeElement : null;
    const mark = held && (held.id ? `#${CSS.escape(held.id)}` : held.getAttribute('href') ? `[href="${CSS.escape(held.getAttribute('href'))}"]` : null);
    const caret = held && /^(text|search|textarea)$/.test(held.type) ? [held.selectionStart, held.selectionEnd] : null;
    draw();
    if (!held || document.activeElement === held) return;
    const again = held.isConnected ? held : mark && el.querySelector(mark); // one that was only moved has lost the focus too
    again?.focus({ preventScroll: true });
    if (!again || document.activeElement !== again) view.focus({ preventScroll: true }); // it is not there any more, or cannot be seen
    else if (caret) again.setSelectionRange(...caret);
  }

  const setTitle = (title) => { document.title = title ? `${BetterMoodleNames.say(title)} | BetterMoodle` : 'BetterMoodle'; };

  /** What is to be said about the age of what the page shows. */
  const lateOf = ({ data, late }) => data?.late || late;
  const today = () => new Date(BMDates.now() * 1000).toDateString();
  function draw() {
    const { page: one, where, data, wrong } = now;
    const late = lateOf(now);
    redo(view, () => {
      const { title, bar: top, head = null, body = null, first = '' } = one.draw(data, where);
      Object.assign(now, { drawn: true, first, said: late, day: today() });
      setTitle(title);
      drawBar(session && !wide && !one.tab ? { title, ...top } : null);
      const side = pushed();
      put(view, head, late && oldNote(late), wrong ? problem(wrong) : body);
      push(side);
    });
  }
  /** The shelf can be pushed sideways, and stays where the user has it. */
  const pushed = () => view.querySelector('.shelf')?.scrollLeft || 0;
  const push = (side) => { if (side && view.querySelector('.shelf')) view.querySelector('.shelf').scrollLeft = side; };

  /** Says that the page shows older answers than it should: what it shows can have changed since. */
  function oldNote({ err, at, why }) {
    why ||= !err ? tr('A Moodle-oldal lassan válaszol.') : !err.network ? wordsOf(err) : navigator.onLine === false ? tr('Nincs internetkapcsolat.') : tr('A Moodle-oldal most nem érhető el.');
    const seconds = Math.floor(at / 1000);
    const when = !Number.isFinite(at) ? '' : BMDates.daysTo(seconds) === 0 ? tr('Ez a ma {1}-kor mentett állapot.', BMDates.time(seconds)) : tr('Utoljára mentve: {1}.', BMDates.full(seconds));
    return h('div', { class: 'old', role: 'status' }, icon('offline'), h('span', { class: 'grow' }, why, ' ', when), h('button', { class: 'btn', type: 'button', onclick: refresh }, tr('Újra')));
  }

  function loading() {
    const { page: one, where } = now;
    const title = one.title?.(where) || '';
    setTitle(title);
    drawBar(session && !wide && !one.tab ? { title } : null);
    redo(view, () => put(view, BMUi.waiting()));
  }

  function problem(err) {
    // What only the website can settle: something that is asked for before anything else, or a course that one is not in.
    const place = err.onSite ? 'my/' : err.refused && now.page.course ? `course/view.php?id=${now.where[0]}` : '';
    return h('div', { class: 'state state-error', role: 'alert' }, icon('alert', 'icon-lg'), h('p', null, wordsOf(err)),
      place ? h('a', { class: 'btn', href: `${session.site}/${place}`, target: '_blank', rel: 'noopener' }, icon('external'), tr('Megnyitás a Moodle weboldalán')) : null,
      h('button', { class: 'btn', type: 'button', onclick: () => open() }, icon('refresh'), tr('Újra')));
  }

  /** Opens the page that the address names. `again`: what is shown stays until the new answers are there. `top` and `side`: where the user was on it. */
  async function open({ again = false, fresh = false, top = 0, side = 0 } = {}) {
    if (/^#\/?install$/.test(location.hash)) { // the link "Telepítés" on the website
      history.replaceState(history.state, '', '#/');
      BMDialogs.installSoon();
    }
    const ticket = ++turn;
    const next = session ? address() : { name: 'signin', page: pages.get('signin'), where: [] };
    const same = again && now?.drawn && now.page === next.page;
    now = { ...next, data: same ? now.data : null, drawn: same, at: Date.now(), day: same ? now.day : '', late: null, said: same ? now.said : null, wrong: null };
    const mine = now;
    if (!same) {
      visit++;
      loading();
      say('');
      scrollTo(0, 0);
    }
    frame();
    if (session && wide) Promise.all([courses(), events()]).then(sift).catch(() => {}); // for the menu; the page itself says what is wrong
    if (session && Date.now() - counted > 60000) countNotices();
    let placed = same;
    let left = 0; // how far down this put the page
    /** Goes to where the user was, or to what the page wants to be seen first. At its first step a page can be too short for that. */
    const place = () => {
      if (placed || scrollY !== left) return; // the user is already on the way somewhere
      scrollTo(0, top);
      if (!top && mine.first) view.querySelector(mine.first)?.scrollIntoView();
      left = scrollY;
      placed = left >= top - 1;
    };
    const show = (data) => {
      if (ticket !== turn) return;
      if (data && data === mine.data && lateOf(mine) === mine.said) return; // that is what is shown already
      mine.data = data;
      const first = !mine.drawn;
      draw();
      if (first) push(side);
      place();
    };
    let slow = 0;
    const early = (data) => {
      if (!same) show(data);
      clearTimeout(slow);
      if (Math.abs(Date.now() - data.at) > FRESH) slow = setTimeout(() => show({ ...data, late: { err: null, at: data.at } }), PATIENCE);
    };
    try {
      show(mine.page.load ? await mine.page.load(mine.where, early, fresh) : null);
    } catch (err) {
      if (ticket !== turn) return;
      if (err.auth) return signOut(err.message);
      console.error(err);
      if (same) return announce(wordsOf(err), 'error'); // what is shown stays
      mine.wrong = err;
      try {
        if (!mine.drawn) throw err;
        draw();
      } catch {
        put(view, problem(err)); // the page itself is what breaks
      }
    } finally {
      clearTimeout(slow);
    }
  }

  /** Draws the page again from what is known: for the other layout, another look, or something that the user changed on it. */
  function redraw() {
    if (!now) return;
    frame();
    if (now.drawn) draw();
    else if (now.wrong) put(view, problem(now.wrong));
    else loading();
  }

  /** Asks Moodle for everything anew. */
  async function refresh() {
    const button = document.getElementById('refresh');
    button?.classList.add('is-busy');
    memory.expire();
    countNotices();
    await open({ again: true, fresh: true });
    document.getElementById('refresh')?.classList.remove('is-busy');
  }
  const refreshButton = () => iconButton('refresh', tr('Frissítés'), refresh, { id: 'refresh' });

  /** For work that takes a while: tells later whether the user is still on the same page. */
  function here() {
    const one = visit;
    return () => one === visit;
  }
  /** Trouble with something that the user did. The page stays as it is. */
  function failed(err) {
    if (err.auth) return signOut(err.message);
    console.error(err);
    announce(wordsOf(err), 'error');
  }
  /** Does what a button is for. It cannot be pressed again meanwhile, and trouble is told. */
  async function work(button, task) {
    if (isResting(button)) return false;
    rest(button, true);
    button.classList.add('is-busy');
    try {
      await task();
      return true;
    } catch (err) {
      failed(err);
      return false;
    } finally {
      rest(button, false);
      button.classList.remove('is-busy');
    }
  }

  // ---------------------------------------------------------------- from page to page
  // Every entry in the browser's history gets a number, so that going back finds the place where the user was.
  const places = new Map(); // number -> { top, side }: how far down, and how far the shelf was pushed
  let step = 0;

  /** For a link that promises all there is on a page: what was looked for there is forgotten. */
  const anew = (name) => () => pages.get(name).forget();
  function go(hash) {
    if (location.hash === hash) open();
    else location.hash = hash;
  }
  /** Another half of the same page: "back" does not go through it. */
  function turnTo(hash) {
    history.replaceState(history.state, '', hash);
    open();
  }
  function back() {
    if (step > 0) history.back();
    else go(now.page.parent?.(now.where) || '#/');
  }

  // ---------------------------------------------------------------- the two layouts
  const room = matchMedia('(min-width: 1080px)');
  let wide = false;
  /** Only the width of the window decides. The page for signing in is the same everywhere. */
  function layOut() {
    const was = wide;
    wide = room.matches && Boolean(session);
    root.toggleAttribute('data-wide', wide);
    return wide !== was;
  }
  /** The window has another size. Nothing changes while something is in full screen: a video in it would start again. */
  function measure() {
    if (document.fullscreenElement || !layOut()) return;
    if (address().page !== now.page) return open();
    redraw();
    if (now.page.live) open({ again: true }); // it can have more to show now, such as the calendar on the start page of a computer
  }

  /** Whoever comes back after a while must not see the deadlines of yesterday. After trouble it is tried as soon as there is a connection again. */
  function lookAgain() {
    if (!session || !now || document.visibilityState !== 'visible') return;
    if (now.wrong?.network) return open();
    if (!now.drawn) return;
    const isNewDay = isOutOfDate();
    if (isNewDay) redraw(); // "tomorrow" is today from now on, also without a connection
    else if (!lateOf(now) && !(now.page.live && Math.abs(Date.now() - now.at) > FRESH)) return;
    if (dialog.open || view.querySelector('input[type="search"]')?.value) return;
    open({ again: true });
  }
  /** Whether the page was drawn on another day. One that is not `live` has no such words, and a video in it would start again. */
  const isOutOfDate = () => Boolean(now?.drawn && now.page.live && now.day !== today());
  /** A page can stay in view over midnight. Nobody is interrupted while writing. */
  const watchDay = () => { if (isOutOfDate() && !document.activeElement?.matches('input, textarea')) lookAgain(); };

  async function begin() {
    BetterMoodleI18n.page();
    BetterMoodleNames.watch(document.body);
    history.scrollRestoration = 'manual';
    const last = store.get(SESSION_KEY);
    const next = last?.site && last.token ? last : null;
    if (!next) database.clear().catch(() => {}); // the tab can have been closed in the middle of signing out
    const kept = next && await keptFor(next);
    if (next && !isIn(next)) return location.reload(); // meanwhile another tab has signed out
    use(next, kept);
    if (performance.getEntriesByType('navigation')[0]?.type === 'reload') memory.expire(); // whoever does that wants to see what is new

    if (Number.isInteger(history.state?.n)) step = history.state.n;
    else history.replaceState({ n: 0 }, '');
    window.addEventListener('hashchange', () => {
      places.set(step, { top: scrollY, side: pushed() });
      const known = Number.isInteger(history.state?.n);
      if (!known) {
        places.delete(step + 1);
        history.replaceState({ n: step + 1 }, '');
      }
      step = history.state.n;
      open(places.get(step));
    });
    // The tab or the entry of the page that is open leads to its top.
    document.addEventListener('click', (event) => {
      const link = event.target.closest?.('a[href^="#/"]');
      if (link && link.getAttribute('href') === (location.hash || '#/')) scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });

    room.addEventListener('change', measure);
    document.addEventListener('fullscreenchange', () => {
      if (document.fullscreenElement) return;
      try { screen.orientation?.unlock?.(); } catch { /* it was not locked */ }
      measure();
    });
    // A button and not a link: the address after the # says which page is open.
    document.getElementById('skip').addEventListener('click', () => view.focus());
    // Somebody signed in or out in another tab: this one belongs to the same person.
    window.addEventListener('storage', (event) => {
      if ((event.key !== SESSION_KEY && event.key !== null) || (session ? isIn(session) : !store.get(SESSION_KEY))) return;
      history.replaceState(history.state, '', location.pathname + location.search);
      use(null); // then there is nothing to ask about before leaving
      location.reload();
    });
    document.addEventListener('visibilitychange', lookAgain);
    window.addEventListener('online', lookAgain);
    setInterval(watchDay, 60000);

    layOut();
    open();
    if (session) checkSite();
    if ('serviceWorker' in navigator && window.isSecureContext) navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker registration failed', err));
  }
  document.addEventListener('DOMContentLoaded', begin); // by then the pages have told what they are

  return {
    store, page, open, redraw, refresh, refreshButton, here, work, failed, announce, say, go, anew, turnTo, signIn, signOut, recall, ask, look, courses, knownCourses, byName, nameOf, titleOf, events, sift, todoIn, has, offers, bell, setUnread, view,
    get session() { return session; }, get client() { return client; }, get memory() { return memory; }, get q() { return q; }, get tasks() { return tasks; }, get desk() { return desk; }, get wide() { return wide; }, get original() { return BMLook.isOriginal(); },
    /** Whether there can be more deadlines than events() has. */
    get moreDue() { return isCut(dated); }
  };
})();

// BetterMoodle web app: views, routing and session handling.
// Every string that comes from Moodle is rendered as text (never innerHTML): course
// names, summaries and descriptions are teacher-authored HTML, and the token lives
// on this origin.
'use strict';

(function () {
  const { normaliseSite } = globalThis.BMSite;
  const { login, createClient, createMemory, MoodleError, isOver, gradingOf, sectionsOf, isBlank, hasMore, answerOf, sameAnswer, FRESH } = globalThis.BMApi;
  const { tr } = BetterMoodleI18n;

  BetterMoodleI18n.page();

  const SESSION_KEY = 'bm.session';
  const LAST_SITE_KEY = 'bm.lastSite';
  const GONE_KEY = 'bm.noticesGone'; // notifications off the list, by Moodle and user (notices.js)
  const SAME_KEY = 'bm.sameCovers'; // groups of courses that may have the same picture: [[id, …], …]

  // ---------------------------------------------------------------- storage
  const store = {
    get(key) {
      try {
        return JSON.parse(localStorage.getItem(key));
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Storage blocked (private mode): the session lasts until the tab closes.
      }
    },
    remove(key) {
      try {
        localStorage.removeItem(key);
      } catch {
        // Nothing stored.
      }
    }
  };

  let session = store.get(SESSION_KEY);
  if (!session || !session.site || !session.token) session = null;
  let client = session ? createClient(session.site, session.token) : null;
  let trouble = null; // why the page shows older answers than it should
  const newMemory = () => createMemory((err) => (trouble = err));
  let memo = newMemory(); // dropped on sign-out
  if (session) BMLook.useSite(session.site);
  let renderTicket = 0;

  // ---------------------------------------------------------------- DOM helpers
  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
    add(el, kids);
    return el;
  }
  function fill(el, ...kids) {
    el.replaceChildren();
    return add(el, kids);
  }
  function add(el, kids) {
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
    }
    return el;
  }

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    back: ['M15 18l-6-6 6-6'],
    chevron: ['M9 6l6 6-6 6'],
    logout: ['M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4', 'M16 17l5-5-5-5', 'M21 12H9'],
    bell: ['M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9', 'M13.7 21a2 2 0 0 1-3.4 0'],
    trash: ['M4 7h16', 'M9 7V4h6v3', 'M6 7l1 13h10l1-13', 'M10 11v5', 'M14 11v5'],
    undo: ['M4 5v6h6', 'M5 11a8 8 0 1 1 1 6'],
    theme: ['M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z'],
    refresh: ['M21 12a9 9 0 1 1-2.64-6.36', 'M21 3v6h-6'],
    file: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5'],
    page: ['M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z', 'M14 3v5h5', 'M9 13h6', 'M9 17h6'],
    folder: ['M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    link: ['M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1', 'M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1'],
    assign: ['M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2', 'M9 3h6v4H9z', 'M9 14l2 2 4-4'],
    quiz: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3', 'M12 17h.01'],
    forum: ['M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z'],
    label: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
    video: ['M3 6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', 'M17 10l4-2v8l-4-2'],
    box: ['M21 8l-9-5-9 5v8l9 5 9-5z', 'M3 8l9 5 9-5', 'M12 13v8'],
    download: ['M12 3v12', 'M7 10l5 5 5-5', 'M5 21h14'],
    upload: ['M12 16V4', 'M7 9l5-5 5 5', 'M5 21h14'],
    install: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2'],
    clock: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', 'M12 7v5l3 2'],
    lock: ['M5 11h14a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z', 'M8 11V7a4 4 0 0 1 8 0v4'],
    alert: ['M12 3l9.5 17h-19z', 'M12 10v4', 'M12 17h.01'],
    check: ['M5 12l5 5L20 7'],
    x: ['M6 6l12 12', 'M18 6L6 18'],
    plus: ['M12 5v14', 'M5 12h14'],
    pencil: ['M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z', 'M14.5 6.5l3 3'],
    external: ['M14 4h6v6', 'M20 4l-9 9', 'M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5'],
    book: ['M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z', 'M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5'],
    calendar: ['M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z', 'M4 10h16', 'M8 2v4', 'M16 2v4'],
    search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z', 'M20 20l-4-4'],
    maximize: ['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5']
  };
  function icon(name, cls = 'icon') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('class', cls);
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    for (const d of ICONS[name] || ICONS.box) {
      const path = document.createElementNS(SVG_NS, 'path');
      path.setAttribute('d', d);
      svg.append(path);
    }
    return svg;
  }

  const MOD_ICONS = {
    resource: 'file', folder: 'folder', url: 'link', assign: 'assign', quiz: 'quiz', forum: 'forum',
    page: 'page', book: 'book', label: 'label', supervideo: 'video', h5pactivity: 'video', lesson: 'book'
  };

  // Moodle HTML -> plain text with paragraph breaks kept.
  const parser = new DOMParser();
  function toText(html) {
    if (!html) return '';
    const doc = parser.parseFromString(String(html), 'text/html');
    doc.querySelectorAll('script, style').forEach((n) => n.remove());
    doc.querySelectorAll('br').forEach((n) => n.replaceWith('\n'));
    doc.querySelectorAll('p, div, li, h1, h2, h3, h4, h5, h6, tr').forEach((n) => n.append('\n'));
    return (doc.body.textContent || '').replace(/[ \t ]+/g, ' ').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  }

  // Only http(s) links are ever put into an href.
  function safeHref(url) {
    try {
      const u = new URL(url);
      return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null;
    } catch {
      return null;
    }
  }

  const dateFmt = new Intl.DateTimeFormat(BetterMoodleI18n.locale, { month: 'short', day: 'numeric', weekday: 'short' });
  const timeFmt = new Intl.DateTimeFormat(BetterMoodleI18n.locale, { hour: '2-digit', minute: '2-digit' });
  const fullFmt = new Intl.DateTimeFormat(BetterMoodleI18n.locale, { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' });

  function dayLabel(ts) {
    const d = new Date(ts * 1000);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - today) / 86400000);
    if (diff === 0) return tr('Ma');
    if (diff === 1) return tr('Holnap');
    if (diff === -1) return tr('Tegnap');
    return dateFmt.format(d);
  }

  function remaining(ts) {
    const secs = ts - Math.floor(Date.now() / 1000);
    const abs = Math.abs(secs);
    const days = Math.floor(abs / 86400);
    const hours = Math.floor((abs % 86400) / 3600);
    const mins = Math.floor((abs % 3600) / 60);
    const span = days ? tr('{1} nap {2} óra', days, hours) : hours ? tr('{1} óra {2} perc', hours, mins) : tr('{1} perc', mins);
    return secs >= 0 ? tr('{1} van hátra', span) : tr('{1} késésben', span);
  }

  function fileSize(bytes) {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1048576).toFixed(1)} MB`;
    return `${(bytes / 1073741824).toFixed(1)} GB`;
  }

  // ---------------------------------------------------------------- shell
  const view = document.getElementById('view');
  BetterMoodleNames.watch(document.body);
  const titleEl = document.getElementById('bar-title');
  const backBtn = document.getElementById('bar-back');
  const actions = document.getElementById('bar-actions');
  const statusEl = document.getElementById('status');
  let installEvent = null;
  const NOTICES_FN = 'message_popup_get_popup_notifications';
  let unread = 0; // notifications, on the bell

  function setBar({ title, back }) {
    titleEl.textContent = title || 'BetterMoodle';
    titleEl.title = title || 'BetterMoodle';
    backBtn.hidden = !back;
    backBtn.onclick = back ? () => (location.hash = back) : null;
    document.title = title ? `${BetterMoodleNames.say(title)} | BetterMoodle` : 'BetterMoodle';
    renderActions();
  }

  function renderActions() {
    const label = unread ? tr('Értesítések, {1} olvasatlan', unread) : tr('Értesítések');
    fill(actions,
      session && hasFn(NOTICES_FN)
        ? h('a', { class: 'icon-btn', href: '#/notifications', title: label, 'aria-label': label, 'aria-current': location.hash === '#/notifications' ? 'page' : null },
          icon('bell'), unread ? h('b', { class: 'bell-count num', 'aria-hidden': 'true' }, unread > 99 ? '99+' : String(unread)) : null)
        : null,
      !isStandalone()
        ? h('button', { class: 'icon-btn', type: 'button', title: tr('Telepítés'), 'aria-label': tr('Alkalmazás telepítése'), onclick: () => (installEvent ? install() : openInstallDialog()) }, icon('install'))
        : null,
      h('button', { class: 'icon-btn', type: 'button', title: tr('Megjelenés'), 'aria-label': tr('Megjelenés'), onclick: openLookDialog }, icon('theme')),
      session
        ? h('button', { class: 'icon-btn', type: 'button', title: tr('Kijelentkezés'), 'aria-label': tr('Kijelentkezés'), onclick: confirmSignOut }, icon('logout'))
        : null
    );
  }

  let statusTimer = 0;
  function announce(text, kind = 'info') {
    clearTimeout(statusTimer);
    statusEl.textContent = text;
    statusEl.dataset.kind = kind;
    statusEl.hidden = !text;
    if (text) statusTimer = setTimeout(() => (statusEl.hidden = true), 5000);
  }

  function loading(text = tr('Betöltés…')) {
    trouble = null;
    fill(view, h('div', { class: 'state', role: 'status' }, h('span', { class: 'spinner', 'aria-hidden': 'true' }), text));
  }

  function errorState(err, retry) {
    fill(view, 
      h('div', { class: 'state state-error', role: 'alert' },
        icon('alert', 'icon icon-lg'),
        h('p', null, err.message || tr('Hiba történt.')),
        err.onSite && session ? h('a', { class: 'btn', href: `${session.site}/my/`, target: '_blank', rel: 'noopener' }, icon('external'), tr('Megnyitás a Moodle weboldalán')) : null, // Moodle leads on to the right page
        retry ? h('button', { class: 'btn', type: 'button', onclick: retry }, icon('refresh'), tr('Újra')) : null)
    );
  }

  const troubleNote = (text, retry) => h('div', { class: 'note is-trouble', role: 'status' },
    h('span', null, text),
    h('button', { class: 'btn', type: 'button', onclick: retry }, icon('refresh'), tr('Újra')));

  /** On a page whose answers are older than they should be: what it shows can have changed since. */
  function sayOld(retry) {
    const note = troubleNote(trouble.network ? tr('Nincs kapcsolat. A legutóbb mentett adatokat látod.') : `${trouble.message} ${tr('A legutóbb mentett adatokat látod.')}`, retry);
    const head = view.querySelector(':scope > :is(.hello, .course-head)');
    if (head) head.after(note);
    else view.prepend(note);
  }

  // Runs a view; an invalid token sends the user back to login with a message.
  async function guard(ticket, fn, retry) {
    try {
      await fn();
      if (trouble && ticket === renderTicket) sayOld(retry);
    } catch (err) {
      if (ticket !== renderTicket) return;
      if (err instanceof MoodleError && err.auth) {
        signOut(err.message);
        return;
      }
      console.error(err);
      errorState(err, retry);
    }
  }

  const cached = (key, loader) => memo.ask(key, loader);
  const lookFor = (key, loader, find) => memo.look(key, loader, find);

  // ---------------------------------------------------------------- dialogs
  const dialog = document.getElementById('dialog');
  function openDialog(title, body, buttons, kind = '') {
    return new Promise((resolve) => {
      const form = h('form', { method: 'dialog', class: 'dialog-body' },
        h('h2', null, title),
        body,
        h('div', { class: 'dialog-actions' }, buttons.map(([value, label, cls]) =>
          h('button', { class: `btn ${cls || ''}`, value, type: 'submit' }, label))));
      fill(dialog, form);
      dialog.className = `dialog ${kind}`.trim();
      dialog.onclose = () => resolve(dialog.returnValue || 'cancel');
      dialog.returnValue = '';
      dialog.showModal();
    });
  }

  async function confirmSignOut() {
    const answer = await openDialog(tr('Kijelentkezés'),
      h('p', null, tr('A bejelentkezési token törlődik erről az eszközről. Legközelebb újra meg kell adnod a jelszavad.')),
      [['cancel', tr('Mégse')], ['ok', tr('Kijelentkezés'), 'btn-danger']]);
    if (answer === 'ok') signOut();
  }

  function signOut(message) {
    if (store.get(SESSION_KEY)?.token === session?.token) store.remove(SESSION_KEY); // or else another tab has signed in since
    session = null;
    client = null;
    memo = newMemory();
    unread = 0;
    // The next one to sit here must not find these under "Megjelenés".
    shownCourses = [];
    courseNames.clear();
    BMLook.know([]);
    if (location.hash && location.hash !== '#/') history.replaceState(null, '', location.pathname + location.search);
    showLogin(message);
  }

  /** The look from before the textbooks is a choice in the developer settings. */
  const isOriginalLook = BMLook.isOriginal;

  function openLookDialog() {
    // The page behind is built again: the covers are drawn anew, and the two looks are not made of the same parts.
    const answer = openDialog(tr('Megjelenés'), BMLook.build(h, () => { if (session) route(); }, shownCourses, session && shownCourses.length && hasFn(PEOPLE_FN) ? findPeople : null), [['ok', tr('Kész'), 'btn-primary']], 'dialog-wide');
    dialog.querySelector('input:checked')?.focus({ preventScroll: true });
    return answer;
  }

  async function install() {
    if (!installEvent) return;
    installEvent.prompt();
    await installEvent.userChoice.catch(() => null);
    installEvent = null;
    renderActions();
  }

  // ---------------------------------------------------------------- reporting a problem
  /** GitHub shows a report to everybody and needs an account, so it can also be sent to somebody. */
  function openReportDialog() {
    const report = BetterMoodleReport.text({ where: tr('webalkalmazás'), theme: BMLook.theme(), original: isOriginalLook() });
    // Computers can share too, but there a copy is quicker to paste somewhere.
    const canSend = Boolean(navigator.share) && platform() !== 'desktop';
    async function pass() {
      try {
        if (canSend) await navigator.share({ text: report });
        else {
          await navigator.clipboard.writeText(report);
          announce(tr('Bejelentés a vágólapon'), 'success');
        }
      } catch (err) {
        if (err.name === 'AbortError') return; // the user chose nobody
        announce(tr('Nem sikerült. Írj inkább a GitHubon.'), 'error');
      }
      dialog.close();
    }
    return openDialog(tr('Hibabejelentés'),
      h('div', { class: 'dialog-stack' },
        h('p', null, tr('A GitHubon bárki láthatja, amit írsz, ezért neveket ne írj bele, és a képeken is takard ki őket. Ha nincs ott fiókod, küldd el annak, akitől a BetterMoodle-t kaptad.')),
        h('a', { class: 'btn btn-primary', href: BetterMoodleReport.address(report), target: '_blank', rel: 'noopener noreferrer', onclick: () => setTimeout(() => dialog.close()) }, icon('external'), tr('Bejelentés a GitHubon')),
        h('button', { class: 'btn', type: 'button', onclick: pass }, icon(canSend ? 'forum' : 'page'), canSend ? tr('Küldés üzenetben') : tr('Szöveg másolása')),
        h('p', { class: 'fine' }, tr('A változat, a böngésződ, a nyelv és a téma kerül bele. A neved, az iskolád címe és a kurzusaid nem.'))),
      [['cancel', tr('Mégse')]]);
  }
  document.getElementById('report').addEventListener('click', openReportDialog);

  // ---------------------------------------------------------------- install help
  // A web app cannot be downloaded like an APK: the browser installs it from this page.
  // Chrome / Edge (Android and desktop) offer a one-tap prompt (beforeinstallprompt);
  // Safari on iPhone and other browsers need the manual steps below.
  function isStandalone() {
    return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  }

  function platform() {
    const ua = navigator.userAgent;
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    if (/Android/.test(ua)) return 'android';
    return 'desktop';
  }

  const INSTALL_STEPS = {
    android: [
      tr('Nyisd meg a Chrome menüjét (⋮) a jobb felső sarokban.'),
      tr('Válaszd az „Alkalmazás telepítése” vagy a „Hozzáadás a kezdőképernyőhöz” lehetőséget.'),
      tr('Erősítsd meg a Telepítés gombbal. Az ikon megjelenik a kezdőképernyőn.')
    ],
    ios: [
      tr('Nyisd meg ezt az oldalt Safariban.'),
      tr('Koppints a Megosztás gombra (négyzet felfelé mutató nyíllal).'),
      tr('Válaszd a „Főképernyőhöz adás” lehetőséget, majd a Hozzáadás gombot.')
    ],
    desktop: [
      tr('Chrome-ban vagy Edge-ben kattints a címsor jobb szélén a telepítés ikonra.'),
      tr('Vagy a böngésző menüjében válaszd az „Alkalmazás telepítése” lehetőséget.')
    ]
  };

  async function openInstallDialog() {
    if (isStandalone()) {
      await openDialog(tr('Telepítés'), h('p', null, tr('A BetterMoodle már telepítve van, és alkalmazásként fut.')), [['ok', tr('Rendben'), 'btn-primary']]);
      return;
    }
    const lead = h('p', null, tr('Telepítve a BetterMoodle saját ikonnal, külön ablakban indul, mint egy telefonos alkalmazás. Nem kell semmit letölteni.'));
    if (installEvent) {
      const answer = await openDialog(tr('Telepítés'), lead, [['cancel', tr('Később')], ['install', tr('Telepítés'), 'btn-primary']]);
      if (answer === 'install') install();
      return;
    }
    const steps = h('ol', { class: 'steps' }, INSTALL_STEPS[platform()].map((s) => h('li', null, s)));
    await openDialog(tr('Telepítés'), h('div', { class: 'dialog-stack' }, lead, steps), [['ok', tr('Rendben'), 'btn-primary']]);
  }

  // Chrome fires beforeinstallprompt shortly after load; give it a moment before falling back to steps.
  function waitForInstallEvent(ms) {
    if (installEvent || isStandalone()) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        window.removeEventListener('beforeinstallprompt', done);
        resolve();
      };
      window.addEventListener('beforeinstallprompt', done);
      setTimeout(done, ms);
    });
  }

  // ---------------------------------------------------------------- login
  function showLogin(message) {
    renderTicket++;
    setBar({ title: tr('Bejelentkezés') });
    const lastSite = store.get(LAST_SITE_KEY) || '';
    const err = h('p', { class: 'form-error', role: 'alert', hidden: !message }, message || '');
    const siteInput = h('input', { id: 'site', name: 'site', type: 'text', inputmode: 'url', autocomplete: 'url', autocapitalize: 'off', spellcheck: 'false', placeholder: 'https://moodle.iskola.hu', required: true, value: lastSite });
    const userInput = h('input', { id: 'username', name: 'username', type: 'text', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', required: true });
    const passInput = h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true });
    const submit = h('button', { class: 'btn btn-primary btn-block', type: 'submit' }, tr('Bejelentkezés'));

    async function onSubmit(event) {
      event.preventDefault();
      err.hidden = true;
      const site = normaliseSite(siteInput.value);
      if (!site) {
        err.textContent = tr('Érvénytelen cím. Írd be a teljes HTTPS-címet, például https://moodle.iskola.hu');
        err.hidden = false;
        siteInput.focus();
        return;
      }
      siteInput.value = site;
      submit.disabled = true;
      submit.textContent = tr('Bejelentkezés…');
      try {
        const token = await login(site, userInput.value.trim(), passInput.value);
        passInput.value = '';
        const c = createClient(site, token);
        const info = await c.call('core_webservice_get_site_info');
        session = { site, token, ...aboutSite(info) };
        client = c;
        memo = newMemory();
        BMLook.useSite(site);
        store.set(SESSION_KEY, session);
        store.set(LAST_SITE_KEY, site);
        location.hash = '#/';
        route();
      } catch (e) {
        let text = e.message || tr('A bejelentkezés nem sikerült.');
        if (e.errorcode === 'http404' || e.errorcode === 'invalidresponse') {
          text = tr('Ezen a címen nem található Moodle, vagy nem érhető el a mobilos bejelentkezés. Ellenőrizd a címet.');
        }
        err.textContent = text;
        err.hidden = false;
        submit.disabled = false;
        submit.textContent = tr('Bejelentkezés');
      }
    }

    fill(view, 
      h('section', { class: 'login' },
        h('img', { class: 'login-logo', src: BMLook.logo(), alt: '', width: 56, height: 56 }),
        h('h1', null, 'BetterMoodle'),
        h('p', { class: 'muted' }, tr('Jelentkezz be a saját iskolád Moodle-oldalára.')),
        // A few closed schoolbooks stand on the card with the form.
        isOriginalLook() ? null : h('div', { class: 'login-shelf', 'aria-hidden': 'true' }, ['matek', 'magyar', 'nyelv', 'biologia'].map((subject, i) => {
          const inks = BetterMoodleCovers.inksOf();
          return h('span', { class: 'cover' }, BetterMoodleCovers.picture(subject, inks[(i + 1) % inks.length]));
        })),
        h('form', { class: 'card form', onsubmit: onSubmit, novalidate: true },
          h('label', { for: 'site' }, tr('Moodle címe')), siteInput,
          h('label', { for: 'username' }, tr('Felhasználónév')), userInput,
          h('label', { for: 'password' }, tr('Jelszó')), passInput,
          err,
          submit),
        h('p', { class: 'fine' },
          tr('A jelszavad csak a Moodle-oldalhoz kerül; az alkalmazás csak a kapott belépési kulcsot tárolja ezen az eszközön. '),
          tr('Ha az iskolád csak külső (például Microsoft vagy Google) bejelentkezést használ, ez a mód nem működik.')))
    );
    (lastSite ? userInput : siteInput).focus();
  }

  // ---------------------------------------------------------------- data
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
    const asked = client;
    const info = await asked.call('core_webservice_get_site_info').catch(() => null); // the page meets the same trouble, and says so
    if (!info || client !== asked) return;
    Object.assign(session, aboutSite(info));
    if (store.get(SESSION_KEY)?.token === session.token) store.set(SESSION_KEY, session);
    renderActions();
  }
  const hasFn = (name) => !session.functions || session.functions.includes(name);
  const versionAtLeast = (v) => Number(session.version || 0) >= v;

  // The cover follows the course's name, so every page asks for it by the name in the course list.
  const courseNames = new Map();
  const cover = (courseId, name, labelled) => {
    const known = courseNames.get(courseId) || name || '';
    const label = labelled ? h('span', { class: 'cover-label' }, BMLook.courseName(courseId, known)) : null;
    const [plate, ink] = (label && courseId && BetterMoodleCovers.labelColours(courseId)) || [];
    if (plate) Object.assign(label.style, { background: plate, color: ink });
    return h('span', { class: 'cover', 'aria-hidden': 'true' }, courseId ? BetterMoodleCovers.draw(courseId, known, labelled) : null, label);
  };
  /** The course's name as the user wants to see it. */
  const nameOf = (course) => (course ? BMLook.courseName(course.id, toText(course.fullname)) : '');
  /** Small facts after each other in one line, told apart by the room between them. */
  const metaParts = (parts) => parts.filter(Boolean).flatMap((text, i) => [i ? ' ' : null, h('span', { class: 'meta-part num' }, text)]);
  /** The head of a page inside a course: its cover, and beside it what the page is about. */
  const courseHead = (courseId, title, sub, rename) =>
    isOriginalLook() ? h('section', { class: 'course-head' }, h('h1', { title }, title), sub ? h('p', { class: 'muted' }, sub) : null)
      : h('section', { class: 'course-head' }, cover(courseId),
      h('div', { class: 'course-head-in' }, h('h1', { title }, title), sub ? h('p', { class: 'muted' }, sub) : null),
      rename ? h('button', { class: 'icon-btn', type: 'button', title: tr('Átnevezés'), 'aria-label': tr('Átnevezés'), onclick: rename }, icon('pencil')) : null);

  function getCourses() {
    return cached('courses', async () => {
      const courses = await client.call('core_enrol_get_users_courses', versionAtLeast(2021051700)
        ? { userid: session.userid, returnusercount: false }
        : { userid: session.userid });
      courseNames.clear();
      for (const c of Array.isArray(courses) ? courses : []) courseNames.set(c.id, toText(c.fullname));
      BMLook.know([...courseNames].map(([id, title]) => ({ id, title })));
      return courses;
    });
  }

  const PEOPLE_FN = 'core_course_get_courses_by_field';
  /** The teachers of the courses on the shelf: name → ids of their courses. */
  const findPeople = () => cached('people', async () => {
    const people = {};
    const { courses } = await client.call(PEOPLE_FN, { field: 'ids', value: shownCourses.map(({ id }) => id).join(',') });
    for (const { id, contacts } of courses) for (const { fullname } of contacts || []) (people[toText(fullname)] ??= []).push(id);
    return people;
  });

  /** A shorter name for a course, from its own page. */
  async function renameCourse(id, title) {
    const now = BMLook.courseName(id, title);
    const input = h('input', { type: 'text', maxlength: BetterMoodleNames.SHORT, value: now === title ? '' : now, placeholder: title, 'aria-label': tr('A kurzus rövid neve'),
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); dialog.close('ok'); } } });
    const answer = openDialog(tr('A kurzus rövid neve'), h('div', { class: 'rename' }, input, h('p', { class: 'muted' }, tr('Csak te látod. Üresen az eredeti név marad.'))), [['cancel', tr('Mégse')], ['ok', tr('Mentés'), 'btn-primary']]);
    input.focus();
    if (await answer === 'ok') BMLook.renameCourse(id, title, input.value, route);
  }

  const getEvents = () => cached('events', async () => {
    const data = await client.call('core_calendar_get_action_events_by_timesort', { timesortfrom: Math.floor(Date.now() / 1000) - 14 * 86400, limitnum: 50 });
    return (data && data.events) || [];
  });
  const eventName = (ev) => toText(globalThis.BMApi.eventName(ev));

  // ---------------------------------------------------------------- notifications
  /** The number on the bell. When Moodle does not say it, the bell stays without one. */
  async function countNotices() {
    if (!hasFn('message_popup_get_unread_popup_notification_count')) return;
    const asked = client;
    const count = await client.call('message_popup_get_unread_popup_notification_count', { useridto: session.userid }).catch(() => null);
    if (asked !== client || !Number.isFinite(Number(count ?? NaN))) return;
    unread = Number(count);
    renderActions();
  }

  function showNotices() {
    const ticket = ++renderTicket;
    setBar({ title: tr('Értesítések'), back: '#/' });
    announce('');
    loading();
    const whose = `${session.site} ${session.userid}`;
    const notices = new BetterMoodleNotices({
      root: session.site, user: session.userid, gone: store.get(GONE_KEY)?.[whose],
      ask: (name, args) => client.call(name, args),
      keep: (gone) => store.set(GONE_KEY, { ...store.get(GONE_KEY), [whose]: gone })
    });
    const list = h('div', { class: 'notices' });
    const heading = h('h1', { tabindex: '-1' }, tr('Értesítések'));
    const said = h('div', { class: 'notices-said', role: 'status', hidden: true });
    let opened = null; // the one without a page of its own whose text is shown

    /** Does what the user asked, and says so when Moodle did not let it. */
    async function work(button, task) {
      button.disabled = true;
      said.hidden = true;
      try {
        await task();
      } catch (err) {
        if (ticket !== renderTicket) return;
        if (err.auth) return signOut(err.message);
        fill(said, h('span', null, tr('Ez most nem sikerült. Próbáld újra.')));
        said.hidden = false;
      }
      button.disabled = false;
      if (ticket === renderTicket) draw();
    }
    function sayGone(text) {
      fill(said, h('span', null, text), h('button', { class: 'btn', type: 'button', onclick: () => { notices.undo(); said.hidden = true; draw(); heading.focus(); } }, icon('undo'), tr('Visszavonás')));
      said.hidden = false;
    }
    const seen = (notice) => notices.markRead(notice).then(() => { if (ticket === renderTicket) draw(); }, () => {});

    /** An assignment opens here when Moodle says which course it is in, everything else in Moodle. */
    async function openAssign(event, notice) {
      const cmid = notice.type === 'assign' && Number(new URL(notice.url).searchParams.get('id'));
      if (!cmid || !hasFn('core_course_get_course_module') || event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      const answer = await client.call('core_course_get_course_module', { cmid }).catch(() => null);
      if (ticket !== renderTicket) return;
      if (answer?.cm?.course) location.hash = `#/assign/${answer.cm.course}/${cmid}`;
      else window.open(notice.url, '_blank', 'noopener');
    }

    function row(notice) {
      const whole = notice === opened;
      const time = timeFmt.format(new Date(notice.time * 1000));
      const parts = [
        h('span', { class: 'notice-kind', 'aria-hidden': 'true' }, icon(MOD_ICONS[notice.type] || 'bell')),
        h('span', { class: 'notice-words' },
          h('b', null, notice.subject),
          whole && notice.text ? h('span', { class: 'text' }, notice.text) : notice.small ? h('span', { class: 'notice-small' }, notice.small) : null,
          h('small', { class: 'num' }, notice.read ? time : tr('{1}, olvasatlan', time)))
      ];
      const main = notice.url
        ? h('a', { class: 'notice-main', href: notice.url, target: '_blank', rel: 'noopener', onclick: (e) => { seen(notice); openAssign(e, notice); } }, parts)
        : h('button', { class: 'notice-main', type: 'button', 'aria-expanded': String(whole), onclick: () => {
          opened = whole ? null : notice;
          draw();
          list.querySelector(`[data-id="${notice.id}"] .notice-main`)?.focus({ preventScroll: true });
          seen(notice);
        } }, parts);
      const read = notice.read ? null : h('button', { class: 'icon-btn', type: 'button', title: tr('Olvasott'), 'aria-label': tr('Olvasott: {1}', notice.subject), onclick: () => work(read, () => notices.markRead(notice)) }, icon('check'));
      const gone = h('button', { class: 'icon-btn is-gone', type: 'button', title: tr('Törlés'), 'aria-label': tr('Törlés: {1}', notice.subject), onclick: async () => {
        const at = [...list.querySelectorAll('.is-gone')].indexOf(gone);
        await work(gone, async () => {
          await notices.remove(notice);
          sayGone(tr('Törölve a listából.'));
        });
        const rest = list.querySelectorAll('.is-gone');
        (rest[Math.min(at, rest.length - 1)] || heading).focus({ preventScroll: true });
      } }, icon('trash'));
      return h('div', { class: `notice${notice.read ? '' : ' is-new'}`, role: 'listitem', 'data-id': notice.id }, main, read, gone);
    }

    const readAll = h('button', { class: 'btn', type: 'button', onclick: () => work(readAll, () => notices.markAllRead()) }, icon('check'), tr('Mind olvasott'));
    const clear = h('button', { class: 'btn', type: 'button', onclick: () => work(clear, async () => {
      await notices.clear();
      sayGone(tr('A lista üres.'));
    }) }, icon('trash'), tr('Összes törlése'));
    const older = h('button', { class: 'btn', type: 'button', onclick: () => work(older, () => notices.older()) }, tr('Régebbiek'));

    function draw() {
      const held = list.contains(document.activeElement) ? document.activeElement.closest('[data-id]')?.dataset.id : null;
      const days = new Map();
      for (const notice of notices.list) days.set(dayLabel(notice.time), [...(days.get(dayLabel(notice.time)) || []), notice]);
      fill(list, [...days].map(([day, some]) => h('section', { class: 'block' }, h('h2', null, day), h('div', { class: 'list', role: 'list' }, some.map(row)))),
        notices.list.length ? null : h('div', { class: 'state' }, isOriginalLook() ? icon('bell', 'icon icon-lg') : h('span', { class: 'cover', 'aria-hidden': 'true' }, BetterMoodleCovers.picture('repulo', BetterMoodleCovers.inksOf()[1])), h('p', null, tr('Nincs értesítésed'))));
      if (held) list.querySelector(`[data-id="${held}"] .notice-main`)?.focus({ preventScroll: true });
      readAll.hidden = !notices.unread && notices.list.every((n) => n.read);
      clear.hidden = !notices.list.length;
      older.hidden = !notices.more;
      unread = notices.unread;
      renderActions();
    }

    guard(ticket, async () => {
      await notices.load();
      if (ticket !== renderTicket) return;
      draw();
      fill(view, h('div', { class: 'hello-top' }, heading), h('div', { class: 'actions' }, readAll, clear), said, list, older,
        h('p', { class: 'fine' }, tr('Amit itt törölsz, ezen az eszközön nem látszik többé. A Moodle maga törli a régieket.'), ' ',
          h('a', { class: 'link', href: `${session.site}/message/output/popup/notifications.php`, target: '_blank', rel: 'noopener' }, tr('Mind a Moodle-ban'))));
    }, showNotices);
  }

  // ---------------------------------------------------------------- dashboard
  let shownCourses = []; // { id, title }, the ones on the shelf
  let start = null; // { ticket, at }: the page of the start screen, and when Moodle was asked for it

  /** Says once that some courses have the same picture. Another one can be chosen, or they stay so. */
  function sameCovers() {
    if (isOriginalLook()) return null;
    const accepted = store.get(SAME_KEY);
    const groups = BetterMoodleCovers.twins(shownCourses, Array.isArray(accepted) ? accepted : []);
    if (!groups.length) return null;
    const all = groups.flat();
    const [before, and, after] = tr('{1} és {2} borítóján ugyanaz a rajz van.', '\n', '\n').split('\n');
    const text = all.length === 2 ? [before, h('b', null, all[0].title), and, h('b', null, all[1].title), after]
      : groups.length === 1 ? tr('{1} kurzusod borítóján ugyanaz a rajz van.', all.length) : tr('{1} kurzusod borítóján olyan rajz van, ami egy másikon is.', all.length);
    const box = h('section', { class: 'same', 'aria-label': tr('Egyforma borítók') },
      h('span', { class: 'same-books', 'aria-hidden': 'true' }, all.slice(0, 4).map(({ id, title }) => cover(id, title))),
      h('p', null, text),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => {
          openDialog(tr('Egyforma borítók'), BMLook.courses(h, all, shownCourses, () => route()), [['ok', tr('Kész'), 'btn-primary']], 'dialog-wide');
        } }, tr('Lecserélem')),
        h('button', { class: 'btn is-quiet', type: 'button', onclick: () => {
          store.set(SAME_KEY, [...(Array.isArray(accepted) ? accepted : []), ...groups.map((group) => group.map(({ id }) => String(id)))].slice(-100));
          box.remove();
          view.focus({ preventScroll: true });
          announce(tr('Rendben, maradnak. A Megjelenésben később is átállíthatod őket.'));
        } }, tr('Maradjon így'))));
    return box;
  }

  function showDashboard(afresh = false) {
    const ticket = ++renderTicket;
    if (afresh) {
      memo.expire(); // also what is inside the courses
      countNotices();
    }
    setBar({ title: session.sitename || 'BetterMoodle' });
    loading();
    guard(ticket, async () => {
      const wantEvents = hasFn('core_calendar_get_action_events_by_timesort');
      const [asked, courses] = await Promise.all([
        wantEvents ? getEvents() : Promise.resolve(null),
        getCourses()
      ]);
      if (ticket !== renderTicket) return;
      start = { ticket, at: trouble ? 0 : Date.now() };
      const now = Math.floor(Date.now() / 1000);
      const events = asked && asked.filter((ev) => !isOver(ev, now));
      const list = Array.isArray(courses) ? courses.slice() : [];
      list.sort((a, b) => (b.isfavourite ? 1 : 0) - (a.isfavourite ? 1 : 0) || (b.lastaccess || 0) - (a.lastaccess || 0));
      const past = (c) => c.enddate && c.enddate < now;
      const current = list.filter((c) => !past(c));
      const old = list.filter(past);
      shownCourses = current.map((c) => ({ id: c.id, title: toText(c.fullname) }));

      const courseRow = (c) =>
        h('a', { class: 'row', href: `#/course/${c.id}` },
          isOriginalLook() ? h('span', { class: 'row-icon' }, icon('book')) : cover(c.id),
          h('span', { class: 'row-main' },
            h('span', { class: 'row-title', title: toText(c.fullname) }, nameOf(c)),
            h('span', { class: 'row-meta' },
              metaParts([toText(c.shortname), typeof c.progress === 'number' ? `${Math.round(c.progress)}%` : '']))),
          typeof c.progress === 'number'
            ? h('span', { class: 'progress', 'aria-label': tr('Haladás: {1}%', Math.round(c.progress)) }, h('span', { class: 'progress-bar', style: null, 'data-p': Math.round(c.progress) }))
            : null,
          icon('chevron', 'icon icon-dim'));

      const openIn = (c) => (events || []).filter((ev) => ev.course && ev.course.id === c.id).length;
      const book = (c) => {
        const open = openIn(c);
        const name = nameOf(c);
        return h('a', { class: 'book', href: `#/course/${c.id}`, title: toText(c.fullname), 'aria-label': open ? tr('{1}, {2} teendő', name, open) : name },
          cover(c.id, toText(c.fullname), true),
          open ? h('span', { class: 'book-count', 'aria-hidden': 'true' }, tr('{1} teendő', open)) : null);
      };

      const search = h('input', { class: 'search', type: 'search', placeholder: tr('Kurzus keresése'), 'aria-label': tr('Kurzus keresése'), autocomplete: 'off' });
      const courseList = h('div', { class: 'list' }, current.map(courseRow));
      search.addEventListener('input', () => {
        const q = search.value.trim().toLowerCase();
        // An empty query shows the current courses again; a search also finds past ones.
        const shown = q ? list.filter((c) => `${toText(c.fullname)} ${toText(c.shortname)} ${nameOf(c)}`.toLowerCase().includes(q)) : current;
        fill(courseList, ...shown.map(courseRow));
      });

      fill(view, 
        h('section', { class: 'hello' },
          h('div', { class: 'hello-top' },
            h('h1', null, session.firstname ? tr('Szia, {1}!', session.firstname) : tr('Szia!')),
            h('button', { class: 'icon-btn', type: 'button', title: tr('Frissítés'), 'aria-label': tr('Frissítés'), onclick: () => showDashboard(true) }, icon('refresh'))),
          current.length && !isOriginalLook() ? h('div', { class: 'shelf' }, current.map(book)) : null),
        sameCovers(),
        wantEvents ? deadlines(events, now) : null,
        h('section', { class: 'block' },
          h('div', { class: 'block-head' }, h('h2', null, tr('Kurzusaim')), h('span', { class: 'count num' }, String(current.length))),
          list.length > 6 ? search : null,
          list.length ? courseList : h('p', { class: 'empty' }, tr('Nem vagy beiratkozva egy kurzusra sem.')),
          old.length
            ? h('details', { class: 'older' },
              h('summary', null, tr('Korábbi kurzusok ({1})', old.length)),
              h('div', { class: 'list' }, old.map(courseRow)))
            : null)
      );
      view.querySelectorAll('.progress-bar').forEach((bar) => bar.style.setProperty('--p', `${bar.dataset.p}%`));
    }, () => showDashboard(true));
  }

  function eventCmid(ev) {
    try {
      return Number(new URL(ev.url).searchParams.get('id')) || null;
    } catch {
      return null;
    }
  }

  function deadlines(list, now) {
    const events = list.slice().sort((a, b) => a.timesort - b.timesort);
    const isLate = (ev) => ev.overdue || ev.timesort < now;
    const row = (ev) => {
      const overdue = isLate(ev);
      const cmid = eventCmid(ev);
      const inApp = ev.modulename === 'assign' && cmid && ev.course && ev.course.id;
      const href = inApp ? `#/assign/${ev.course.id}/${cmid}` : safeHref(ev.url);
      const name = eventName(ev);
      const day = dayLabel(ev.timesort);
      const daysLate = Math.round((new Date(now * 1000).setHours(0, 0, 0, 0) - new Date(ev.timesort * 1000).setHours(0, 0, 0, 0)) / 86400000);
      const time = timeFmt.format(new Date(ev.timesort * 1000));
      const [main, small] = !overdue ? [day, time]
        : daysLate > 1 ? [tr('{1} napja lejárt', daysLate), day]
          : [daysLate === 1 ? tr('Tegnap lejárt') : tr('Ma lejárt'), time];
      if (isOriginalLook()) {
        return h('a', { class: `row deadline${overdue ? ' is-overdue' : ''}`, href, target: inApp ? null : '_blank', rel: inApp ? null : 'noopener' },
          h('span', { class: 'when' },
            h('span', { class: 'when-day' }, day),
            h('span', { class: 'when-time num' }, time)),
          h('span', { class: 'row-main' },
            h('span', { class: 'row-title', title: name }, name),
            h('span', { class: 'row-meta', title: ev.course ? toText(ev.course.fullname) : '' }, nameOf(ev.course))),
          overdue ? h('span', { class: 'badge badge-danger' }, tr('Lejárt')) : null,
          icon(inApp ? 'chevron' : 'external', 'icon icon-dim'));
      }
      return h('a', { class: 'row deadline', href, target: inApp ? null : '_blank', rel: inApp ? null : 'noopener' },
        cover(ev.course && ev.course.id, ev.course && toText(ev.course.fullname)),
        h('span', { class: 'row-main' },
          // Beside the name, not after the date: the dates stay in one column.
          h('span', { class: 'row-title', title: name }, name, inApp ? null : icon('external', 'icon icon-dim')),
          h('span', { class: 'row-meta', title: ev.course ? toText(ev.course.fullname) : '' }, nameOf(ev.course))),
        h('span', { class: 'when' },
          h('b', { class: overdue ? 'is-late' : null }, main),
          h('span', { class: 'num' }, small)));
    };
    const part = (title, list, { late = false, empty = '' } = {}) => h('section', { class: 'block' },
      h('div', { class: 'block-head' }, h('h2', { class: late ? 'is-late' : null }, title), h('span', { class: 'count num' }, String(list.length))),
      list.length ? h('div', { class: 'list' }, list.map(row)) : h('p', { class: 'empty' }, empty));
    if (isOriginalLook()) return part(tr('Közelgő határidők'), events, { empty: tr('Nincs közelgő határidő.') });
    // What is over comes first and by itself, as in the Android app.
    const late = events.filter(isLate);
    return [
      late.length ? part(tr('Lejárt'), late, { late: true }) : null,
      part(tr('Közelgő határidők'), events.filter((ev) => !isLate(ev)), { empty: late.length ? tr('Más határidőd nincs.') : tr('Nincs közelgő határidő.') })
    ];
  }

  // ---------------------------------------------------------------- downloads
  function saveBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: filename || 'fajl', hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function downloadButton(file, label) {
    if (!session.downloadfiles) return null;
    const btn = h('button', { class: label ? 'btn' : 'icon-btn', type: 'button', title: tr('Letöltés: {1}', file.filename), 'aria-label': tr('Letöltés: {1}', file.filename) }, icon('download'));
    btn.addEventListener('click', async (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (btn.disabled) return;
      btn.disabled = true;
      btn.classList.add('is-busy');
      announce(tr('Letöltés: {1}…', file.filename));
      try {
        const blob = await client.fetchFile(file.fileurl);
        saveBlob(blob, file.filename);
        announce(tr('Letöltve: {1}', file.filename), 'success');
      } catch (err) {
        if (err.auth) return signOut(err.message);
        announce(err.message, 'error');
      } finally {
        btn.disabled = false;
        btn.classList.remove('is-busy');
      }
    });
    if (label) btn.append(h('span', null, label));
    return btn;
  }

  function fileRow(file) {
    return h('div', { class: 'file' },
      icon('file', 'icon icon-dim'),
      h('span', { class: 'file-name', title: file.filename }, file.filename),
      h('span', { class: 'file-size num' }, fileSize(file.filesize)),
      downloadButton(file));
  }

  // ---------------------------------------------------------------- course
  function showCourse(courseid) {
    const ticket = ++renderTicket;
    setBar({ title: tr('Kurzus'), back: '#/' });
    loading();
    guard(ticket, async () => {
      const [courses, sections] = await Promise.all([
        getCourses().catch(() => []),
        cached(`course:${courseid}`, () => client.call('core_course_get_contents', { courseid }))
      ]);
      if (ticket !== renderTicket) return;
      const course = (courses || []).find((c) => c.id === courseid);
      const title = course ? nameOf(course) : tr('Kurzus');
      setBar({ title, back: '#/' });

      const visible = sectionsOf(sections || []).filter((s) => (s.modules && s.modules.length) || toText(s.summary) || isLocked(s));
      fill(view, 
        courseHead(courseid, title, course && course.shortname ? toText(course.shortname) : '', course && (() => renameCourse(courseid, toText(course.fullname)))),
        visible.length
          ? visible.map((s, i) => sectionBlock(courseid, s, i < 2))
          : h('p', { class: 'empty' }, tr('Ez a kurzus üres.'))
      );
    }, () => {
      memo.expire(`course:${courseid}`);
      showCourse(courseid);
    });
  }

  // A section or an activity that is still closed to the user. Moodle says what opens it, and of a section also what it is about.
  const isLocked = (thing) => thing.uservisible === false;
  const whyLocked = (thing) => toText(thing.availabilityinfo) || tr('Jelenleg nem elérhető');

  const shownIn = (section) => (section.modules || []).filter((m) => m.visible !== 0 || m.uservisible);
  const countIn = (section) => shownIn(section).reduce((n, m) => n + (m.section ? countIn(m.section) : m.modname === 'label' ? 0 : 1), 0);

  function sectionBlock(courseid, section, open) {
    const mods = shownIn(section);
    const summary = toText(section.summary);
    const locked = isLocked(section);
    return h('details', { class: 'section', open: open || locked },
      h('summary', null,
        h('span', { class: 'section-name', title: toText(section.name) }, toText(section.name) || tr('Szakasz')),
        locked ? icon('lock', 'icon icon-dim') : h('span', { class: 'count num' }, String(countIn(section)))),
      locked ? h('p', { class: 'section-summary is-locked' }, whyLocked(section)) : null,
      summary ? h('p', { class: 'section-summary text' }, summary) : null,
      mods.length || !locked ? h('div', { class: 'list' }, mods.map((m) => moduleRow(courseid, m))) : null);
  }

  function moduleRow(courseid, m) {
    if (m.section) return sectionBlock(courseid, m.section, true);
    const name = toText(m.name);
    if (m.modname === 'label') {
      const text = toText(m.description) || name;
      return text ? h('div', { class: 'label-text text' }, text) : null;
    }
    const files = (m.contents || []).filter((c) => c.type === 'file');
    const done = m.completiondata && (m.completiondata.state === 1 || m.completiondata.state === 2);
    const locked = isLocked(m);
    const meta = [];
    if (Array.isArray(m.dates)) {
      for (const d of m.dates) meta.push(`${toText(d.label)} ${fullFmt.format(new Date(d.timestamp * 1000))}`);
    }
    if (locked) meta.push(whyLocked(m));
    if (m.modname === 'resource' && files[0]) meta.push(fileSize(files[0].filesize));

    const head = [
      h('span', { class: 'row-icon' }, icon(MOD_ICONS[m.modname] || 'box')),
      h('span', { class: 'row-main' },
        h('span', { class: 'row-title', title: name }, name),
        meta.length ? h('span', { class: 'row-meta num' }, metaParts(meta)) : null),
      done ? h('span', { class: 'done', title: tr('Teljesítve'), 'aria-label': tr('Teljesítve') }, icon('check')) : null
    ];

    if (locked) return h('div', { class: 'row is-locked' }, head);

    if (m.modname === 'assign') {
      return h('a', { class: 'row', href: `#/assign/${courseid}/${m.id}` }, head, icon('chevron', 'icon icon-dim'));
    }
    if (m.modname === 'supervideo' && hasFn('mod_supervideo_get_playback_data')) {
      return h('a', { class: 'row', href: `#/video/${courseid}/${m.id}` }, head, icon('chevron', 'icon icon-dim'));
    }
    if (m.modname === 'resource' && files.length === 1 && isVideoFile(files[0]) && session.downloadfiles) {
      return h('a', { class: 'row', href: `#/video/${courseid}/${m.id}` }, head, icon('chevron', 'icon icon-dim'));
    }
    if (m.modname === 'resource' && files.length === 1 && session.downloadfiles) {
      return h('div', { class: 'row' }, head, downloadButton(files[0]));
    }
    if (m.modname === 'folder' && files.length) {
      return h('details', { class: 'folder' },
        h('summary', { class: 'row' }, head, h('span', { class: 'count num' }, String(files.length))),
        h('div', { class: 'files' }, files.map(fileRow)));
    }
    if (m.modname === 'url' && m.contents && m.contents[0]) {
      const href = safeHref(m.contents[0].fileurl);
      if (href) return h('a', { class: 'row', href, target: '_blank', rel: 'noopener' }, head, icon('external', 'icon icon-dim'));
    }
    const href = safeHref(m.url);
    return href
      ? h('a', { class: 'row', href, target: '_blank', rel: 'noopener', title: tr('Megnyitás a Moodle weboldalán') }, head, icon('external', 'icon icon-dim'))
      : h('div', { class: 'row' }, head);
  }

  // ---------------------------------------------------------------- video
  // SuperVideo activities: mod_supervideo_get_playback_data (the call the official app uses)
  // returns the source type and a player URL. Drive, YouTube and Vimeo play in their own
  // embedded players; uploaded files play straight from webservice/pluginfile.php.
  // Video files in plain "resource" activities play the same way.
  const EMBED_ORIGINS = {
    // The Drive player briefly frames accounts.google.com to check the Google sign-in (CSP frame-src).
    drive: ['https://drive.google.com'],
    youtube: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
    vimeo: ['https://player.vimeo.com']
  };
  const MEDIA_EXT = /\.(mp4|m4v|webm|ogv|mov|mp3|m4a|aac|ogg|wav)$/i;

  function isVideoFile(file) {
    return /^(video|audio)\//.test(file.mimetype || '') || MEDIA_EXT.test(file.filename || '');
  }

  function embedUrl(type, url) {
    try {
      const u = new URL(url);
      return (EMBED_ORIGINS[type] || []).includes(u.origin) ? u.toString() : null;
    } catch {
      return null;
    }
  }

  function findModule(sections, cmid) {
    for (const s of sections || []) {
      const m = (s.modules || []).find((x) => x.id === cmid);
      if (m) return m;
    }
    return null;
  }

  function showVideo(courseid, cmid) {
    const ticket = ++renderTicket;
    const back = `#/course/${courseid}`;
    setBar({ title: tr('Videó'), back });
    loading();
    guard(ticket, async () => {
      const [m] = await Promise.all([
        lookFor(`course:${courseid}`, () => client.call('core_course_get_contents', { courseid }), (sections) => findModule(sections, cmid)),
        getCourses().catch(() => []) // for the cover, when this page is opened directly
      ]);
      if (!m) throw new MoodleError('notfound', tr('A videó nem található, vagy nincs hozzá hozzáférésed.'));
      let content;
      if (m.modname === 'supervideo') {
        const data = await client.call('mod_supervideo_get_playback_data', { cmid });
        content = data && data.content;
        if (hasFn('mod_supervideo_view_supervideo') && m.instance) {
          client.call('mod_supervideo_view_supervideo', { supervideoid: m.instance }).catch(() => {});
        }
      } else {
        const file = (m.contents || []).find((c) => c.type === 'file');
        if (!file) throw new MoodleError('notfound', tr('Ebben az anyagban nincs fájl.'));
        content = { type: 'file', fileurl: file.fileurl, filename: file.filename, mimetype: file.mimetype, isaudio: /^audio\//.test(file.mimetype || ''), filesize: file.filesize };
        if (hasFn('mod_resource_view_resource') && m.instance) {
          client.call('mod_resource_view_resource', { resourceid: m.instance }).catch(() => {});
        }
      }
      if (ticket !== renderTicket) return;
      const name = toText(m.name);
      setBar({ title: name, back });
      renderVideo(courseid, m, name, content || {});
    }, () => showVideo(courseid, cmid));
  }

  function renderVideo(courseid, m, name, c) {
    const type = String(c.type || '');
    const providerId = c.providerid || ((/\/file\/d\/([\w-]+)/.exec(c.fileurl || '') || [])[1]) || '';
    const actions = [];
    let player = null;

    const linkBtn = (href, label, iconName) => (href
      ? h('a', { class: 'btn', href, target: '_blank', rel: 'noopener' }, icon(iconName), label)
      : null);

    if (EMBED_ORIGINS[type]) {
      const src = embedUrl(type, c.fileurl);
      if (src) {
        player = h('iframe', {
          class: 'player-frame', src, title: name,
          allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
          // YouTube refuses embeds without a referrer; the page itself sends none.
          referrerpolicy: 'strict-origin-when-cross-origin'
        });
      }
      if (type === 'drive' && providerId) {
        actions.push(linkBtn(`https://drive.usercontent.google.com/download?id=${encodeURIComponent(providerId)}&export=download`, tr('Letöltés'), 'download'));
        actions.push(linkBtn(`https://drive.google.com/file/d/${encodeURIComponent(providerId)}/view`, tr('Megnyitás a Drive-ban'), 'external'));
      } else if (type === 'youtube' && providerId) {
        actions.push(linkBtn(`https://www.youtube.com/watch?v=${encodeURIComponent(providerId)}`, tr('Megnyitás a YouTube-on'), 'external'));
      } else if (type === 'vimeo' && providerId) {
        actions.push(linkBtn(`https://vimeo.com/${encodeURIComponent(providerId)}`, tr('Megnyitás a Vimeón'), 'external'));
      }
    } else if (type === 'file') {
      const src = client.fileUrl(c.fileurl);
      if (src) {
        player = h(c.isaudio ? 'audio' : 'video', { class: c.isaudio ? 'player-audio' : 'player-video', src, controls: true, playsinline: true, preload: 'metadata' });
        actions.push(downloadButton({ filename: c.filename || 'video', fileurl: c.fileurl, filesize: c.filesize }, tr('Letöltés')));
      }
    } else if (type === 'link' && !c.ishls) {
      const src = safeHref(c.fileurl);
      if (src && (c.isaudio || MEDIA_EXT.test(new URL(src).pathname))) {
        player = h(c.isaudio ? 'audio' : 'video', { class: c.isaudio ? 'player-audio' : 'player-video', src, controls: true, playsinline: true, preload: 'metadata' });
      }
      actions.push(linkBtn(src, tr('Megnyitás új lapon'), 'external'));
    }

    actions.push(linkBtn(safeHref(m.url), tr('Megnyitás a Moodle-ben'), 'external'));
    const wrap = player
      ? h('div', { class: c.isaudio ? 'player player-is-audio' : type === 'drive' ? 'player player-drive' : 'player' }, player)
      : null;
    // Embedded players (Drive, YouTube, Vimeo) keep their own controls, which the app cannot
    // restyle. Full screen in landscape gives those controls the room they are laid out for.
    if (wrap && EMBED_ORIGINS[type] && typeof wrap.requestFullscreen === 'function') {
      wrap.append(h('button', {
        class: 'player-exit', type: 'button', title: tr('Kilépés a teljes képernyőből'), 'aria-label': tr('Kilépés a teljes képernyőből'),
        onclick: () => document.exitFullscreen().catch(() => {})
      }, icon('x')));
      actions.unshift(h('button', {
        class: 'btn btn-primary', type: 'button',
        onclick: async () => {
          try {
            await wrap.requestFullscreen({ navigationUI: 'hide' });
            if (screen.orientation && screen.orientation.lock) await screen.orientation.lock('landscape').catch(() => {});
          } catch {
            announce(tr('A teljes képernyő itt nem érhető el.'), 'error');
          }
        }
      }, icon('maximize'), tr('Teljes képernyő')));
    }
    fill(view,
      courseHead(courseid, name, BMLook.courseName(courseid, courseNames.get(courseid))),
      wrap || h('p', { class: 'note' }, tr('Ez a videótípus az alkalmazásban nem játszható le. Nyisd meg a Moodle weboldalán.')),
      type === 'drive'
        ? h('p', { class: 'fine' }, tr('A Google Drive-videók csak akkor indulnak, ha a böngészőben be vagy jelentkezve egy olyan Google-fiókkal, amely hozzáfér a fájlhoz.'))
        : null,
      h('div', { class: 'actions' }, actions));
  }

  // ---------------------------------------------------------------- assignment
  const SUBMISSION_STATUS = {
    new: tr('Nincs beadva'),
    draft: tr('Piszkozat (még nincs beadva értékelésre)'),
    submitted: tr('Beadva értékelésre'),
    reopened: tr('Újranyitva'),
    marked: tr('Értékelve')
  };
  const GRADING_STATUS = {
    graded: tr('Értékelve'),
    notgraded: tr('Nincs értékelve'),
    notmarked: tr('Nincs értékelve'),
    inmarking: tr('Értékelés alatt'),
    readyforreview: tr('Ellenőrzésre kész'),
    inreview: tr('Ellenőrzés alatt'),
    readyforrelease: tr('Közzétételre kész'),
    released: tr('Közzétéve')
  };

  function showAssign(courseid, cmid) {
    const ticket = ++renderTicket;
    const back = `#/course/${courseid}`;
    setBar({ title: tr('Feladat'), back });
    loading();
    guard(ticket, async () => {
      const [found] = await Promise.all([
        // Whoever looks after a school's courses is not enrolled in them.
        lookFor(`assigns:${courseid}`, () => client.call('mod_assign_get_assignments', { courseids: [courseid], includenotenrolledcourses: true }), (res) => {
          const course = (res.courses || []).find((c) => c.id === courseid);
          const a = ((course && course.assignments) || []).find((x) => x.cmid === cmid);
          return a && { course, a };
        }),
        getCourses().catch(() => []) // for the cover, when this page is opened directly
      ]);
      if (!found) throw new MoodleError('notfound', tr('A feladat nem található, vagy nincs hozzá hozzáférésed.'));
      const { course, a } = found;
      const status = await client.call('mod_assign_get_submission_status', { assignid: a.id });
      const grading = await gradingOf(client, hasFn, courseid, a, status).catch((err) => {
        if (err.auth) throw err;
        return undefined; // the rest of the page is there without them
      });
      if (ticket !== renderTicket) return;
      const name = toText(a.name);
      setBar({ title: name, back });
      renderAssign(courseid, cmid, a, status, course, grading);
    }, () => showAssign(courseid, cmid));
  }

  function cfg(a, plugin, subtype, name) {
    const c = (a.configs || []).find((x) => x.plugin === plugin && x.subtype === subtype && x.name === name);
    return c ? c.value : null;
  }

  function renderAssign(courseid, cmid, a, status, course, grading) {
    const la = status.lastattempt || {};
    // Moodle tells about an attempt only to those who can hand in here. Whoever grades is told how the class stands.
    const own = Boolean(status.lastattempt);
    const answer = answerOf(a, status);
    const { submission } = answer;
    const due = la.extensionduedate || a.duedate;
    const now = Math.floor(Date.now() / 1000);
    const fileEnabled = cfg(a, 'file', 'assignsubmission', 'enabled') === '1';
    const textEnabled = cfg(a, 'onlinetext', 'assignsubmission', 'enabled') === '1';

    const meta = h('dl', { class: 'facts' },
      fact(tr('Kurzus'), nameOf(course)),
      a.allowsubmissionsfromdate ? fact(tr('Beadható ettől'), fullFmt.format(new Date(a.allowsubmissionsfromdate * 1000))) : null,
      due ? fact(tr('Határidő'), fullFmt.format(new Date(due * 1000)), la.extensionduedate ? tr('Hosszabbítással') : null) : fact(tr('Határidő'), tr('Nincs')),
      due && (own ? !submission || submission.status !== 'submitted' : due > now)
        ? fact(tr('Hátralévő idő'), remaining(due), null, !own ? null : due < now ? 'danger' : due - now < 86400 ? 'warning' : null) : null,
      a.cutoffdate ? fact(tr('Végső határidő'), fullFmt.format(new Date(a.cutoffdate * 1000))) : null,
      grading && grading.waiting ? fact(tr('Javításra vár'), String(grading.waiting), null, 'warning') : null,
      grading ? fact(tr('Leadott munkák'), a.nosubmissions ? tr('Nem itt kell beadni')
        : grading.total ? `${grading.submitted} / ${grading.total}` : String(grading.submitted)) : null,
      own ? fact(tr('Beadás állapota'), SUBMISSION_STATUS[submission && submission.status] || (submission ? submission.status : SUBMISSION_STATUS.new), null,
        submission && submission.status === 'submitted' ? 'success' : null) : null,
      la.gradingstatus ? fact(tr('Értékelés állapota'), GRADING_STATUS[la.gradingstatus] || la.gradingstatus) : null);

    const intro = toText(a.intro);
    const introFiles = [...(a.introattachments || [])];
    const extra = status.assignmentdata && status.assignmentdata.attachments && status.assignmentdata.attachments.intro;
    if (Array.isArray(extra)) for (const f of extra) if (!introFiles.some((x) => x.fileurl === f.fileurl)) introFiles.push(f);

    const feedback = status.feedback;
    const feedbackText = feedback
      ? (feedback.plugins || []).flatMap((p) => (p.editorfields || []).map((e) => toText(e.text))).filter(Boolean).join('\n\n')
      : '';
    const feedbackFiles = feedback ? (feedback.plugins || []).flatMap((p) => (p.fileareas || []).flatMap((fa) => fa.files || [])) : [];

    fill(view, 
      courseHead(courseid, toText(a.name)),
      h('section', { class: 'card' }, meta),
      grading
        ? h('div', { class: 'actions' }, h('a', { class: 'btn', href: `${session.site}/mod/assign/view.php?id=${cmid}&action=grading`, target: '_blank', rel: 'noopener' }, icon('external'), tr('Leadott munkák')))
        : grading === undefined ? troubleNote(tr('A leadott munkák számát most nem sikerült lekérdezni.'), () => showAssign(courseid, cmid)) : null,
      intro || introFiles.length
        ? h('section', { class: 'block' },
          h('h2', null, tr('Leírás')),
          intro ? h('p', { class: 'text' }, intro) : null,
          introFiles.length ? h('div', { class: 'files card' }, introFiles.map(fileRow)) : null)
        : null,
      own
        ? h('section', { class: 'block' },
          h('h2', null, tr('Beadott munka')),
          answer.files.length ? h('div', { class: 'files card' }, answer.files.map(fileRow)) : h('p', { class: 'empty' }, tr('Nincs beadott fájl.')),
          toText(answer.text) ? h('p', { class: 'text card' }, toText(answer.text)) : null,
          hasMore(answer.text) ? h('p', { class: 'note' }, tr('A beadott szövegben kép vagy más beágyazott tartalom is van. Azt a Moodle weboldalán látod.')) : null)
        : null,
      feedback && (feedback.gradefordisplay || feedbackText || feedbackFiles.length)
        ? h('section', { class: 'block' },
          h('h2', null, tr('Visszajelzés')),
          feedback.gradefordisplay ? h('p', { class: 'grade num' }, toText(feedback.gradefordisplay)) : null,
          feedbackText ? h('p', { class: 'text' }, feedbackText) : null,
          feedbackFiles.length ? h('div', { class: 'files card' }, feedbackFiles.map(fileRow)) : null)
        : null,
      own ? submissionEditor({ courseid, cmid, a, la, fileEnabled, textEnabled, answer })
        : grading === null ? h('p', { class: 'note' }, tr('Itt nincs mit beadnod.')) : null
    );
  }

  function fact(label, value, note, tone) {
    return h('div', { class: `fact${tone ? ` tone-${tone}` : ''}` },
      h('dt', null, label),
      h('dd', { class: 'num' }, value, note ? h('span', { class: 'muted' }, ` (${note})`) : null));
  }

  // Upload flow, in two explicit steps:
  //   1. "Feltöltés piszkozatba": files go to a draft area on the server (upload.php -> itemid).
  //      Nothing about the submission changes yet.
  //   2. "Mentés a beadásba…": after a confirmation dialog, mod_assign_save_submission points the
  //      submission at that draft area. Moodle replaces the submission's files with the draft's,
  //      so files the user keeps are re-uploaded into the same draft first.
  // Submit-for-grading is never called by this app.
  let picked = null; // files that were not saved because the answer had changed: { cmid, files }
  function submissionEditor({ courseid, cmid, a, la, fileEnabled, textEnabled, answer }) {
    const again = picked && picked.cmid === cmid ? picked.files : [];
    picked = null;
    const wrap = h('section', { class: 'block' }, h('h2', null, tr('Beadás szerkesztése')));
    const reasons = [];
    if (!fileEnabled) reasons.push(tr('Ennél a feladatnál nincs fájlfeltöltés.'));
    else if (!la.canedit) reasons.push(la.locked ? tr('A beadás zárolva van.') : tr('A beadásod jelenleg nem szerkeszthető.'));
    else if (!session.uploadfiles || !hasFn('mod_assign_save_submission')) reasons.push(tr('Ez a Moodle-oldal nem engedi a feltöltést az alkalmazásokból.'));
    else if (textEnabled && !isBlank(answer.text)) reasons.push(tr('Ennél a feladatnál szöveges beadás is van. Hogy a szöveg ne vesszen el, a fájlokat a Moodle weboldalán módosítsd.'));
    // This app hands in a flat list of files.
    else if (answer.files.some((f) => (f.filepath || '/') !== '/')) reasons.push(tr('A beadásodban mappák is vannak. Hogy megmaradjanak, a Moodle weboldalán szerkeszd.'));
    if (reasons.length) {
      wrap.append(h('p', { class: 'note' }, reasons.join(' ')),
        la.canedit ? h('div', { class: 'actions' }, h('a', { class: 'btn', href: `${session.site}/mod/assign/view.php?id=${cmid}`, target: '_blank', rel: 'noopener' }, icon('external'), tr('Megnyitás a Moodle weboldalán'))) : '');
      return wrap;
    }

    const maxFiles = Number(cfg(a, 'file', 'assignsubmission', 'maxfilesubmissions')) || 0;
    const maxBytes = Number(cfg(a, 'file', 'assignsubmission', 'maxsubmissionsizebytes')) || 0;
    const types = (cfg(a, 'file', 'assignsubmission', 'filetypeslist') || '').split(/[,;\s]+/).filter(Boolean);
    const accept = types.length && types.every((t) => t.startsWith('.')) ? types.join(',') : null;

    // items: { kind: 'existing', file, keep } | { kind: 'new', file: File }
    const items = [...answer.files.map((f) => ({ kind: 'existing', file: f, keep: true })), ...again];
    let draft = null; // { itemid, names }

    const limits = [
      maxFiles ? tr('Legfeljebb {1} fájl', maxFiles) : null,
      maxBytes ? tr('fájlonként legfeljebb {1}', fileSize(maxBytes)) : null,
      types.length ? tr('típusok: {1}', types.join(', ')) : null
    ].filter(Boolean).join(', ');

    const listEl = h('div', { class: 'files card' });
    const input = h('input', { type: 'file', multiple: true, accept, hidden: true });
    const addBtn = h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, icon('plus'), tr('Fájlok hozzáadása'));
    const uploadBtn = h('button', { class: 'btn btn-primary', type: 'button' }, icon('upload'), tr('Feltöltés piszkozatba'));
    const progress = h('p', { class: 'muted', role: 'status', 'aria-live': 'polite' });
    const draftBox = h('div', { class: 'draft', hidden: true });

    const kept = () => items.filter((it) => it.kind === 'new' || it.keep);

    function invalidate() {
      draft = null;
      draftBox.hidden = true;
      fill(draftBox);
      uploadBtn.disabled = !kept().length;
    }

    function renderList() {
      fill(listEl, ...(items.length ? items.map((it, i) => {
        const fname = it.kind === 'new' ? it.file.name : it.file.filename;
        const size = it.kind === 'new' ? it.file.size : it.file.filesize;
        const removed = it.kind === 'existing' && !it.keep;
        const toggle = h('button', {
          class: 'icon-btn', type: 'button',
          title: removed ? tr('Visszaállítás') : tr('Eltávolítás'),
          'aria-label': `${removed ? tr('Visszaállítás') : tr('Eltávolítás')}: ${fname}`,
          onclick: () => {
            if (it.kind === 'existing') it.keep = !it.keep;
            else items.splice(i, 1);
            invalidate();
            renderList();
          }
        }, icon(removed ? 'refresh' : 'x'));
        return h('div', { class: `file${removed ? ' is-removed' : ''}` },
          icon(it.kind === 'new' ? 'upload' : 'file', 'icon icon-dim'),
          h('span', { class: 'file-name', title: fname }, fname),
          h('span', { class: 'file-tag' }, it.kind === 'new' ? tr('új') : removed ? tr('törlődik') : tr('megmarad')),
          h('span', { class: 'file-size num' }, fileSize(size)),
          toggle);
      }) : [h('p', { class: 'empty' }, tr('Nincs kiválasztott fájl.'))]));
      uploadBtn.disabled = !kept().length;
    }

    input.addEventListener('change', () => {
      for (const file of input.files) items.push({ kind: 'new', file });
      input.value = '';
      invalidate();
      renderList();
    });

    function validate() {
      const files = kept();
      if (!files.length) return tr('Válassz ki legalább egy fájlt.');
      if (maxFiles && files.length > maxFiles) return tr('Legfeljebb {1} fájlt adhatsz be.', maxFiles);
      const names = files.map((it) => (it.kind === 'new' ? it.file.name : it.file.filename));
      const dup = names.find((n, i) => names.indexOf(n) !== i);
      if (dup) return tr('Két fájlnak ugyanaz a neve: {1}', dup);
      const big = files.find((it) => it.kind === 'new' && maxBytes && it.file.size > maxBytes);
      if (big) return tr('Túl nagy fájl: {1} (legfeljebb {2})', big.file.name, fileSize(maxBytes));
      // Mobile file pickers ignore `accept` and upload.php does not check types, so check here.
      // Only plain extension lists are enforced; Moodle type groups ("document", "image/*") are left to the server.
      if (accept) {
        const allowed = types.map((t) => t.toLowerCase());
        const wrong = files.find((it) => it.kind === 'new' && !allowed.some((ext) => it.file.name.toLowerCase().endsWith(ext)));
        if (wrong) return tr('Nem megengedett fájltípus: {1} (megengedett: {2})', wrong.file.name, types.join(', '));
      }
      return null;
    }

    uploadBtn.addEventListener('click', async () => {
      const problem = validate();
      if (problem) return announce(problem, 'error');
      invalidate();
      uploadBtn.disabled = true;
      addBtn.disabled = true;
      try {
        const files = kept();
        // The browser no longer reads a file that was changed after it was picked, and the upload would only say that Moodle cannot be reached.
        for (const { file } of files.filter((it) => it.kind === 'new')) {
          await file.slice(0, 1).arrayBuffer().catch(() => { throw new MoodleError('filechanged', tr('Ez a fájl megváltozott, mióta kiválasztottad: {1}. Vedd ki a listából, és add hozzá újra.', file.name)); });
        }
        const payload = [];
        const keepers = files.filter((it) => it.kind === 'existing');
        for (const [i, it] of keepers.entries()) {
          progress.textContent = tr('Meglévő fájlok előkészítése ({1}/{2})…', i + 1, keepers.length);
          payload.push({ name: it.file.filename, blob: await client.fetchFile(it.file.fileurl) });
        }
        for (const it of files.filter((x) => x.kind === 'new')) payload.push({ name: it.file.name, blob: it.file });
        progress.textContent = tr('Feltöltés…');
        const itemid = await client.upload(payload);
        draft = { itemid, names: payload.map((p) => p.name) };
        progress.textContent = '';
        renderDraft();
      } catch (err) {
        progress.textContent = '';
        if (err.auth) return signOut(err.message);
        announce(err.message, 'error');
      } finally {
        addBtn.disabled = false;
        uploadBtn.disabled = Boolean(draft) || !kept().length;
      }
    });

    function renderDraft() {
      const saveBtn = h('button', { class: 'btn btn-primary', type: 'button', onclick: save }, icon('check'), tr('Mentés a beadásba…'));
      const dropBtn = h('button', { class: 'btn', type: 'button', onclick: invalidate }, tr('Elvetés'));
      fill(draftBox, 
        h('p', null, h('strong', null, tr('A piszkozat feltöltve a Moodle-szerverre ')), h('span', { class: 'num' }, tr('({1} fájl).', draft.names.length))),
        h('p', { class: 'muted' }, tr('A beadásod még nem változott. Mentéskor ezek a fájlok lesznek a beadásodban.')),
        h('div', { class: 'actions' }, saveBtn, dropBtn));
      draftBox.hidden = false;
    }

    async function save() {
      if (!draft) return;
      const finalSubmit = !a.submissiondrafts;
      const body = h('div', null,
        h('p', null, tr('A beadásod fájljai lecserélődnek erre:')),
        h('ul', { class: 'names' }, draft.names.map((n) => h('li', { title: n }, n))),
        finalSubmit
          ? h('p', { class: 'warn' }, icon('alert'), tr('Figyelem: ennél a feladatnál a mentés egyben be is adja a munkát értékelésre.'))
          : h('p', { class: 'muted' }, tr('A munka piszkozatként mentődik. Értékelésre a Moodle weboldalán tudod beadni.')));
      const choice = await openDialog(tr('Mentés a beadásba'), body,
        [['cancel', tr('Mégse')], ['ok', finalSubmit ? tr('Mentés és beadás') : tr('Mentés'), 'btn-primary']]);
      if (choice !== 'ok') return;
      const plugindata = { files_filemanager: draft.itemid };
      if (textEnabled) plugindata.onlinetext_editor = { text: '', format: 1, itemid: 0 };
      announce(tr('Mentés…'));
      try {
        // Somebody may have gone on with it on another device since this page was opened.
        if (!sameAnswer(answer, answerOf(a, await client.call('mod_assign_get_submission_status', { assignid: a.id })))) {
          picked = { cmid, files: items.filter((it) => it.kind === 'new') };
          announce(tr('A beadásod közben megváltozott a Moodle-ben, ezért még nem mentettünk semmit.'), 'error');
          showAssign(courseid, cmid);
          return;
        }
        const warnings = await client.call('mod_assign_save_submission', { assignmentid: a.id, plugindata });
        const list = Array.isArray(warnings) ? warnings : (warnings && warnings.warnings) || [];
        if (list.length) {
          announce(list.map((w) => toText(w.message || w.warningcode)).join(' '), 'error');
          return;
        }
        announce(tr('A beadás mentve.'), 'success');
        memo.expire('events'); // what is handed in is no deadline any more
        showAssign(courseid, cmid);
      } catch (err) {
        if (err.auth) return signOut(err.message);
        announce(err.message, 'error');
      }
    }

    renderList();
    wrap.append(
      limits ? h('p', { class: 'muted' }, limits + '.') : null,
      listEl,
      input,
      h('div', { class: 'actions' }, addBtn, uploadBtn),
      progress,
      draftBox);
    return wrap;
  }

  // ---------------------------------------------------------------- routing
  function route() {
    // #/install (the website's "Telepítés" link): show the normal start screen plus install help.
    if (/^#\/?install$/.test(location.hash)) {
      history.replaceState(null, '', location.pathname + location.search + '#/');
      waitForInstallEvent(1500).then(openInstallDialog);
    }
    if (!session) return showLogin();
    const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
    const num = (v) => (/^\d+$/.test(v || '') ? Number(v) : null);
    if (parts[0] === 'course' && num(parts[1])) return showCourse(num(parts[1]));
    if (parts[0] === 'assign' && num(parts[1]) && num(parts[2])) return showAssign(num(parts[1]), num(parts[2]));
    if (parts[0] === 'notifications' && hasFn(NOTICES_FN)) return showNotices();
    if (parts[0] === 'video' && num(parts[1]) && num(parts[2])) return showVideo(num(parts[1]), num(parts[2]));
    countNotices();
    return showDashboard();
  }

  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && screen.orientation && screen.orientation.unlock) {
      try {
        screen.orientation.unlock();
      } catch {
        // Orientation lock is not supported here.
      }
    }
  });
  // A button and not a link: the address after the # says which page is open.
  document.getElementById('skip').addEventListener('click', () => view.focus());
  window.addEventListener('hashchange', () => {
    window.scrollTo(0, 0);
    route();
  });
  // Somebody signed in or out in another tab: this one belongs to the same person.
  window.addEventListener('storage', (event) => {
    if ((event.key !== SESSION_KEY && event.key !== null) || store.get(SESSION_KEY)?.token === session?.token) return;
    history.replaceState(null, '', location.pathname + location.search);
    location.reload();
  });
  // Whoever comes back after a while must not see the deadlines of yesterday. They are also asked for as soon as there is a connection again.
  function lookAgain() {
    const waits = document.visibilityState === 'visible' && start?.ticket === renderTicket && Date.now() - start.at > FRESH;
    if (waits && !dialog.open && !view.querySelector('.search')?.value) route();
  }
  document.addEventListener('visibilitychange', lookAgain);
  window.addEventListener('online', lookAgain);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installEvent = event;
    renderActions();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    renderActions();
  });

  route();
  if (session) checkSite();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('Service worker registration failed', err));
  }
})();

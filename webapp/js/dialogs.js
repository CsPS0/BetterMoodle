// BetterMoodle web app: the windows that open over a page.
'use strict';

globalThis.BMDialogs = (() => {
  const { h, fill, icon } = BMUi;
  const { tr } = BetterMoodleI18n;
  const dialog = document.getElementById('dialog');
  const DONE = [['ok', tr('Kész'), 'btn-primary']];
  const RIGHT = [['ok', tr('Rendben'), 'btn-primary']];

  /** Asks something. buttons: [[value, text, class], …]. Gives the value of the one that was pressed, or 'cancel'. */
  function ask(title, body, buttons, kind = '') {
    const before = document.activeElement;
    return new Promise((resolve) => {
      fill(dialog, h('form', { method: 'dialog', class: 'dialog-body' }, h('h2', { id: 'dialog-title' }, title), body,
        h('div', { class: 'dialog-actions' }, buttons.map(([value, text, cls]) => h('button', { class: `btn ${cls || ''}`.trim(), value, type: 'submit' }, text)))));
      dialog.className = `dialog ${kind}`.trim();
      dialog.onclose = () => {
        dialog.replaceChildren(); // what was in it belongs to the one who was signed in
        // The page behind can have been drawn again: what had the focus is another button then, or not there any more.
        if (before && before !== document.body) for (const one of [document.getElementById(before.id), BMApp.view]) if (document.activeElement === document.body) one?.focus({ preventScroll: true });
        resolve(dialog.returnValue || 'cancel');
      };
      dialog.returnValue = '';
      dialog.showModal();
    });
  }

  async function signOut() {
    const answer = await ask(tr('Kijelentkezés'), h('div', { class: 'dialog-stack' }, h('p', null, tr('A belépési kulcs és az utoljára látott adatok törlődnek erről az eszközről. Legközelebb újra meg kell adnod a jelszavad.')),
      BMApp.desk.isEmpty() ? null : h('p', { class: 'warn' }, icon('alert'), tr('Van, amit még nem adtál be vagy nem küldtél el. Az is törlődik.'))),
      [['cancel', tr('Mégse')], ['ok', tr('Kijelentkezés'), 'btn-danger']]);
    if (answer === 'ok') BMApp.signOut();
  }

  // ---------------------------------------------------------------- how it looks
  const PEOPLE = 'core_course_get_courses_by_field';
  /** The teachers of the courses that are not over: name → ids of their courses. */
  async function findPeople(own) {
    const { courses } = await BMApp.ask([PEOPLE, { field: 'ids', value: own.map(({ id }) => id).join(',') }]);
    const people = {};
    for (const { id, contacts } of courses) for (const { fullname } of contacts || []) (people[BMUi.toText(fullname)] ??= []).push(id);
    return people;
  }
  /** The courses that are not over. Nobody has to wait for Moodle to choose a colour: without them the rest is there. */
  async function current() {
    if (!BMApp.session) return [];
    const known = BMApp.knownCourses();
    const own = known.length ? known : await Promise.race([BMApp.courses().catch(() => []), new Promise((done) => { setTimeout(done, 1000, []); })]);
    return own.filter((course) => !course.past);
  }

  async function look() {
    const own = await current();
    if (dialog.open) return null; // pressed twice
    // The page behind is drawn again: the covers change, and the two looks are not made of the same parts.
    const answer = ask(tr('Megjelenés'), BMLook.build(h, BMApp.redraw, own, own.length && BMApp.has(PEOPLE) ? () => findPeople(own) : null), DONE, 'dialog-wide');
    dialog.querySelector('input:checked')?.focus({ preventScroll: true });
    return answer;
  }
  /** Other pictures for some of the courses. */
  const covers = async (some) => ask(tr('Egyforma borítók'), BMLook.courses(h, some, await current(), BMApp.redraw), DONE, 'dialog-wide');

  /** A shorter name for a course, from its own page. */
  async function rename(id) {
    const [name, title] = [BMApp.nameOf(id), BMApp.titleOf(id)];
    const input = h('input', { type: 'text', maxlength: BetterMoodleNames.SHORT, value: name === title ? '' : name, placeholder: title, 'aria-label': tr('A kurzus rövid neve'),
      onkeydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); dialog.close('ok'); } } });
    const answer = ask(tr('A kurzus rövid neve'), h('div', { class: 'rename' }, input, h('p', { class: 'muted' }, tr('Csak te látod. Üresen az eredeti név marad.'))), [['cancel', tr('Mégse')], ['ok', tr('Mentés'), 'btn-primary']]);
    input.focus();
    if (await answer === 'ok') BMLook.renameCourse(id, title, input.value, BMApp.redraw);
  }

  // ---------------------------------------------------------------- reporting a problem
  /** GitHub shows a report to everybody and needs an account, so it can also be sent to somebody. */
  function report() {
    const text = BetterMoodleReport.text({ where: tr('webalkalmazás'), theme: BMLook.theme(), original: BMLook.isOriginal() });
    // Computers can share too, but there a copy is quicker to paste somewhere.
    const canSend = Boolean(navigator.share) && platform() !== 'desktop';
    async function pass() {
      try {
        if (canSend) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          BMApp.announce(tr('Bejelentés a vágólapon'), 'success');
        }
      } catch (err) {
        if (err.name === 'AbortError') return; // the user chose nobody
        BMApp.announce(tr('Nem sikerült. Írj inkább a GitHubon.'), 'error');
      }
      dialog.close();
    }
    return ask(tr('Hibabejelentés'),
      h('div', { class: 'dialog-stack' },
        h('p', null, tr('A GitHubon bárki láthatja, amit írsz, ezért neveket ne írj bele, és a képeken is takard ki őket. Ha nincs ott fiókod, küldd el annak, akitől a BetterMoodle-t kaptad.')),
        h('a', { class: 'btn btn-primary', href: BetterMoodleReport.address(text), target: '_blank', rel: 'noopener noreferrer', onclick: () => setTimeout(() => dialog.close()) }, icon('external'), tr('Bejelentés a GitHubon')),
        h('button', { class: 'btn', type: 'button', onclick: pass }, icon(canSend ? 'forum' : 'page'), canSend ? tr('Küldés üzenetben') : tr('Szöveg másolása')),
        h('p', { class: 'fine' }, tr('A változat, a böngésződ, a nyelv és a téma kerül bele. A neved, az iskolád címe és a kurzusaid nem.'))),
      [['cancel', tr('Mégse')]]);
  }

  // ---------------------------------------------------------------- installing
  // A web app cannot be downloaded like an APK: the browser installs it from this page. Chrome and Edge ask with one
  // press (beforeinstallprompt), Safari on an iPhone and other browsers need the steps below.
  let ready = null; // Chrome's own question
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    ready = event;
  });
  window.addEventListener('appinstalled', () => { ready = null; });

  const installed = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  function platform() {
    const { userAgent, maxTouchPoints } = navigator;
    if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return 'ios';
    return /Android/.test(userAgent) ? 'android' : 'desktop';
  }
  const STEPS = {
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

  async function install() {
    if (installed()) return ask(tr('Telepítés'), h('p', null, tr('A BetterMoodle már telepítve van, és alkalmazásként fut.')), RIGHT);
    const lead = h('p', null, tr('Telepítve a BetterMoodle saját ikonnal, külön ablakban indul, mint egy telefonos alkalmazás. Nem kell semmit letölteni.'));
    if (!ready) return ask(tr('Telepítés'), h('div', { class: 'dialog-stack' }, lead, h('ol', { class: 'steps' }, STEPS[platform()].map((step) => h('li', null, step)))), RIGHT);
    if (await ask(tr('Telepítés'), lead, [['cancel', tr('Később')], ['install', tr('Telepítés'), 'btn-primary']]) !== 'install' || !ready) return;
    const prompt = ready;
    ready = null; // it can be used once
    prompt.prompt();
    await prompt.userChoice.catch(() => null);
  }
  /** From the link on the website. Chrome's own question comes shortly after the page, so it gets a moment. */
  async function installSoon() {
    for (let i = 0; i < 15 && !ready && !installed(); i++) await new Promise((done) => setTimeout(done, 100));
    if (!dialog.open) install();
  }

  return { ask, signOut, look, covers, rename, report, install, installSoon, installed, platform };
})();

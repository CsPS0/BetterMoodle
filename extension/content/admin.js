// ==========================================================================
// BetterMoodle - Administrators
// What only those see who run the site (administrators, managers, course creators): the way to the site administration,
// a line at the top while somebody is signed in as another user, and which pages have to stay Moodle's own.
// content.js asks; the styling is in admin.css. Everything here starts from what Moodle itself put on the page, so
// nobody gets a link that Moodle would not give them, and a student's page stays as it is.
// ==========================================================================
'use strict';

globalThis.BetterMoodleAdmin = (() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon, partsOfMoodle, linkOfMoodle, staysHere } = BetterMoodleUI;

  /** Pages of the administration that somebody can open with rights in one category only, without the site administration. */
  const PARTS = /^page-(admin-roles|course-(management|editcategory|deletecategory|pending)|cohort)(-|$)/;

  /**
   * What the page is to an administrator.
   * site: Moodle gave a link to the site administration; own: that link is marked as the open page.
   * bare is no matter of rights: it says that Moodle left its own menu away, so BetterMoodle must not put one there.
   * visitor: nobody is signed in, or only a guest, whom Moodle still offers to sign in.
   */
  function kindOf({ path = '', id = '', classes = [], site = false, own = false, signIn = false }) {
    const has = (name) => classes.includes(name);
    // The pages where a new Moodle or a new plugin is installed. They have no menu, and nothing of the site may be asked while they work.
    const update = has('pagelayout-maintenance') && id.startsWith('page-admin-');
    // A quiz in Moodle's secure window has no menu either, so that nobody leaves it by mistake.
    const bare = update || has('pagelayout-secure');
    // The dashboard and the profile that everybody starts with. They look like one's own.
    const defaults = /\/(my\/indexsys|user\/profilesys)\.php$/.test(path);
    return {
      bare,
      defaults,
      // The rights inside a course are a page of that course, with its tabs.
      page: update || defaults || own || (!classes.some((name) => /^course-(?!1$)\d+$/.test(name)) && (PARTS.test(id) || (site && id.startsWith('page-admin-')))),
      other: has('userloggedinas'),
      visitor: signIn || has('notloggedin'),
      sees: site || update
    };
  }

  const siteLink = () => linkOfMoodle('.primary-navigation [data-key="siteadminnode"] a[href*="/admin/"]');
  /** Moodle has it in its own bar and footer, for visitors and guests only. */
  const signInLink = () => linkOfMoodle(':is(.usermenu, .logininfo) a[href*="/login/index.php"]');

  function here() {
    const { body } = document;
    const link = siteLink();
    return kindOf({
      path: window.location.pathname, id: body.id, classes: [...body.classList],
      site: Boolean(link), own: Boolean(link?.matches('.active, [aria-current="true"], [aria-current="page"]')),
      signIn: Boolean(signInLink())
    });
  }

  /**
   * What is kept of a change while somebody looks at the site as another user: that user's courses, deadlines, teachers and
   * notifications are not the administrator's. A visitor has none, and the lists of whoever signs in here must not be lost over that.
   */
  const THEIRS = ['cachedCourses', 'cachedDeadlines', 'cachedPeople', 'noticesGone'];
  function toKeep(patch, kind = here()) {
    return kind.other || kind.visitor ? Object.fromEntries(Object.entries(patch).filter(([key]) => !THEIRS.includes(key))) : patch;
  }

  /** Moodle's tabs of the administration, "Users" or "Grades", are not those of a course. */
  const isAdminTab = (href) => /^([^#]*\/admin\/search\.php(\?[^#]*)?)?#link[a-z]/.test(href || '');

  // ---- On the page -------------------------------------------------------------------------------
  const MARKS = { 'data-mp-admin': 'sees', 'data-mp-admin-page': 'page', 'data-mp-admin-default': 'defaults', 'data-mp-bare': 'bare', 'data-mp-other': 'other', 'data-mp-visitor': 'visitor' };

  /** For admin.css. */
  function mark() {
    const kind = here();
    for (const [name, key] of Object.entries(MARKS)) document.body.toggleAttribute(name, kind[key]);
    return kind;
  }

  /** The links in the menu, under what everybody has. */
  function menuLinks(root) {
    const link = siteLink();
    if (!link) return [];
    const path = window.location.pathname;
    const entry = (name, href, text, active) => h('a', { class: `mp-nav-link${active ? ' active' : ''}`, href, 'data-mp-admin-link': name, ...(active && { 'aria-current': 'page' }) }, icon(name === 'site' ? 'settings' : 'archive', 16), h('span', {}, text));
    return [
      entry('site', link.href, tr('Webhely kezelése'), here().page),
      entry('courses', `${root}/course/index.php`, tr('Minden kurzus'), path.endsWith('/course/index.php'))
    ];
  }

  /** "New course" and "Manage courses" stand in the part of Moodle's own course list that BetterMoodle replaces: a link, or a form while the list is empty. */
  function courseLink(path) {
    const from = '#page-header, .block_myoverview, #action_bar';
    const link = [...document.querySelectorAll(`:is(${from}) a[href*="${path}"]`)].find(staysHere);
    if (link) return link.href;
    const form = [...document.querySelectorAll(`:is(${from}) form[action*="${path}"]`)].find(staysHere);
    if (!form) return '';
    const url = new URL(form.getAttribute('action'), window.location.href);
    for (const { name, value } of form.querySelectorAll('input[type="hidden"]')) if (name !== 'sesskey') url.searchParams.set(name, value);
    return url.href;
  }
  function courseLinks() {
    if (!/\/my\/courses\.php$/.test(window.location.pathname)) return [];
    return [['/course/edit.php', tr('Új kurzus'), 'plus'], ['/course/management.php', tr('Kurzusok kezelése'), 'settings']]
      .map(([path, text, sign]) => [courseLink(path), text, sign]).filter(([href]) => href)
      .map(([href, text, sign]) => h('a', { class: 'mp-btn', href }, icon(sign, 14), h('span', {}, text)));
  }
  function addCourseLinks(hub) {
    const links = courseLinks();
    if (links.length) hub.querySelector('.mp-tasks-heading')?.after(h('div', { class: 'mp-admin-courses' }, ...links));
  }

  /** The line at the top: who somebody is signed in as, and the failed sign-ins that Moodle tells everybody of once, in the part of the page that is hidden. */
  function notice() {
    document.getElementById('mp-admin-notice')?.remove();
    const kind = here();
    const lines = [];
    if (kind.other) {
      const back = linkOfMoodle('.logininfo a[href*="/course/loginas.php"]') || linkOfMoodle('.usermenu a[href*="/course/loginas.php"]');
      const who = (linkOfMoodle('.logininfo a[href*="/user/profile.php"]') || partsOfMoodle('.usermenu .usertext')[0])?.textContent.trim() || '';
      lines.push(h('div', { 'data-line': 'other' }, icon('users', 18),
        h('p', {}, h('b', {}, tr('{1} nevében vagy bent', who)), ' ', h('span', {}, tr('Amit itt csinálsz, az ő nevében történik.'))),
        back && h('a', { class: 'mp-btn', href: back.href, onclick: leave, title: tr('A Moodle kiléptet, utána a saját fiókoddal lépj be újra.') }, icon('log-out', 14), h('span', {}, tr('Vissza a saját fiókomba')))));
    }
    const failures = partsOfMoodle('.logininfo .loginfailures')[0] || partsOfMoodle('.usermenu .loginfailures')[0]; // the first has a link to the log
    if (failures) {
      const text = h('p', {});
      for (const node of failures.childNodes) text.append(document.importNode(node, true));
      lines.push(h('div', { 'data-line': 'failures', role: 'status' }, icon('alert-circle', 18), text));
    }
    const page = document.getElementById('page');
    if (lines.length && page) page.prepend(h('div', { id: 'mp-admin-notice' }, ...lines));
  }

  /** Whoever signs out has no session that could have expired: the sign-in page that comes next must not say so. */
  function leave() {
    try { sessionStorage.setItem('bm_visitor', '1'); } catch (_) {}
  }

  /** Where a visitor signs in; empty for whoever is signed in. */
  const signInUrl = (root) => (here().visitor ? signInLink()?.href || `${root}/login/index.php` : '');

  return { kindOf, here, toKeep, isAdminTab, mark, menuLinks, addCourseLinks, notice, leave, signInUrl, siteLink: () => siteLink()?.href || '' };
})();

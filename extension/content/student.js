// ==========================================================================
// BetterMoodle - What a student needs of the parts of Moodle that BetterMoodle hides, and what every user shares
// Loaded before content.js, which calls it. Everything here is already on the page: nothing asks Moodle for more.
// What somebody sees is decided by what Moodle put there, not by their role.
// ==========================================================================
globalThis.BetterMoodleStudent = (() => {
  'use strict';

  const { tr } = BetterMoodleI18n;
  const { partsOfMoodle, linkOfMoodle, staysHere } = BetterMoodleUI;
  const make = (tag, props = {}, ...children) => {
    const el = Object.assign(document.createElement(tag), props);
    el.append(...children);
    return el;
  };
  const icon = (name, size) => {
    const holder = document.createElement('template');
    holder.innerHTML = BetterMoodleUI.iconHtml(name, size);
    return holder.content;
  };
  const plain = (el) => (el?.textContent || '').replace(/\s+/g, ' ').trim();

  // ---- Messages, and the user's own pages, in the menu -----------------------------------------------------------
  /** What BetterMoodle has somewhere else, what an administrator needs, and Moodle's own advertisement. */
  const ELSEWHERE = /\/login\/logout\.php|\/course\/switchrole\.php|\/admin\/(?!tool\/)|^https?:\/\/([\w-]+\.)?moodle\.(com|org)\b/;
  const isPage = (a) => /^https?:$/.test(a.protocol) && !(a.getAttribute('href') || '').startsWith('#') && !ELSEWHERE.test(a.href);
  const messagesBox = () => document.querySelector('[data-region="popover-region-messages"] [data-region="count-container"]');

  function menuLink(a) {
    const link = make('a', { className: 'mp-sb-page', href: a.href, textContent: plain(a) });
    if (a.target === '_blank') Object.assign(link, { target: '_blank', rel: 'noopener noreferrer' });
    if (a.lang) link.lang = a.lang;
    if (a.href.split('#')[0] === location.href.split('#')[0]) link.setAttribute('aria-current', 'page');
    return link;
  }

  /** The user's own menu in Moodle's bar: links, and lists that open from it, such as the languages. */
  function accountPages() {
    const list = partsOfMoodle('#user-action-menu #carousel-item-main')[0] || partsOfMoodle('.usermenu .dropdown-menu')[0];
    return [...(list?.querySelectorAll('a.dropdown-item') || [])].flatMap((a) => {
      const inside = a.dataset.carouselTargetId && document.getElementById(a.dataset.carouselTargetId);
      if (!inside) return isPage(a) ? [menuLink(a)] : [];
      const links = [...inside.querySelectorAll('a.dropdown-item')].filter(isPage);
      return links.length ? [make('details', { className: 'mp-sb-pages' }, make('summary', { className: 'mp-sb-page' }, plain(a), icon('chevron-down', 14)), ...links.map(menuLink))] : [];
    });
  }

  /** A visitor has no menu of their own in Moodle: the languages stand in its bar, under the name of the one in use. */
  function languages() {
    const [box] = partsOfMoodle('.langmenu');
    const links = [...(box?.querySelectorAll('.dropdown-menu a') || [])].filter(isPage);
    return links.length ? [make('details', { className: 'mp-sb-pages' }, make('summary', { className: 'mp-sb-page' }, plain(box.querySelector('.langbutton, .dropdown-toggle')), icon('chevron-down', 14)), ...links.map(menuLink))] : [];
  }

  /** "Request a course" is a button in the list of courses, which is hidden. Before Moodle 5.2 it was a link in the header. */
  function requestPage() {
    const form = [...document.querySelectorAll('.block_myoverview form[action*="/course/request.php"]')].find(staysHere);
    if (!form) return [linkOfMoodle('[data-region="header-actions-container"] a[href*="/course/request.php"]')].filter(Boolean);
    const url = new URL(form.getAttribute('action'), location.href);
    const category = form.querySelector('input[name="category"]')?.value;
    if (category) url.searchParams.set('category', category);
    return [make('a', { href: url.href, textContent: plain(form) })];
  }

  /** The links that the school put into Moodle's bar and footer, and the one for requesting a course. */
  function sitePages(known) {
    const seen = new Set(known.map((a) => a.href));
    return [...partsOfMoodle('.primary-navigation [data-key]:not([data-key="home"], [data-key="myhome"], [data-key="siteadminnode"]) a, .primary-navigation .dropdown-menu a'), ...requestPage(), ...partsOfMoodle('#page-footer a')]
      .filter((a) => isPage(a) && plain(a) && !a.closest('.logininfo, .footer-content-debugging, [data-key="siteadminnode"]') && !seen.has(a.href) && seen.add(a.href))
      .map(menuLink);
  }

  function showMessageCount(link) {
    const box = messagesBox();
    const count = box && !box.classList.contains('hidden') ? parseInt(plain(box), 10) || 0 : 0;
    link.querySelector('.mp-sb-count').textContent = count || '';
  }

  /** Adds to BetterMoodle's menu what stood in Moodle's bar. For a visitor that is open: nothing else needs the room. */
  function fillMenu(menu, messagesUrl, visitor = false) {
    const box = messagesBox();
    if (box) {
      const link = make('a', { id: 'mp-sb-messages', className: 'mp-nav-link', href: messagesUrl }, icon('message', 16), make('span', { textContent: tr('Üzenetek') }), make('b', { className: 'mp-sb-count' }));
      if (location.pathname.endsWith('/message/index.php')) {
        link.classList.add('active');
        link.setAttribute('aria-current', 'page');
      }
      menu.querySelector('.mp-sidebar-nav').append(link);
      showMessageCount(link);
      // Moodle counts again while messages are read.
      new MutationObserver(() => showMessageCount(link)).observe(box, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    }
    const own = visitor ? languages() : accountPages();
    const site = sitePages(own.filter((el) => el.href));
    if (!own.length && !site.length) return;
    const face = visitor ? icon('list', 16) : partsOfMoodle('.usermenu .avatar :is(img, .userinitials)')[0]?.cloneNode(true) || icon('users', 16);
    const name = visitor ? tr('Továbbiak') : plain(partsOfMoodle('#page-footer .logininfo a[href*="/user/profile.php"]')[0]) || tr('Fiókom');
    const pages = make('div', { className: 'mp-sb-account-pages' }, ...own);
    if (own.length && site.length) pages.append(make('hr'));
    pages.append(...site);
    menu.querySelector('.mp-sidebar-footer').prepend(make('details', { id: 'mp-sb-account', open: visitor },
      make('summary', { className: 'mp-nav-link' }, make('span', { className: 'mp-sb-face', ariaHidden: 'true' }, face), make('span', { className: 'mp-sb-who', textContent: name, title: name }), icon('chevron-up', 15)),
      pages));
  }

  // ---- What an activity put into Moodle's hidden drawer and header ------------------------------------------------
  const homes = new Map(); // what was moved -> the comment that keeps its place
  function borrow(node) {
    const home = document.createComment('');
    node.replaceWith(home);
    homes.set(node, home);
    return node;
  }

  const OWN_BLOCK = '.block:is(.block_fake, [data-block="_fake"])';

  /** A lesson has an empty menu while there is nothing to choose from. */
  function isEmptyBlock(block) {
    const content = block.querySelector('.content')?.cloneNode(true);
    content?.querySelectorAll('.accesshide, .visually-hidden, .sr-only, .visually-hidden-focusable').forEach((el) => el.remove());
    return !plain(content) && !content?.querySelector('img, iframe, video, input, button');
  }

  /**
   * The questions of a quiz, the contents of a book, the menu and the clock of a lesson: the activity adds these blocks
   * itself, so they belong to the page. The other blocks stay in Moodle's drawer, behind the button beside the bell.
   */
  function showOwnBlocks() {
    const main = document.getElementById('region-main');
    const drawer = document.getElementById('theme_boost-drawers-blocks');
    const blocks = [...(drawer?.querySelectorAll(OWN_BLOCK) || [])].filter((block) => !isEmptyBlock(block));
    if (!main || !blocks.length) return;
    let holder = document.getElementById('mp-page-blocks');
    if (!holder) {
      holder = make('aside', { id: 'mp-page-blocks' });
      main.insertBefore(holder, document.getElementById('mp-module-header')?.nextSibling || main.firstChild);
      main.setAttribute('data-mp-own-blocks', '');
    }
    const wide = matchMedia('(min-width: 1200px)').matches;
    for (const block of blocks) {
      const title = plain(block.querySelector('.card-title'));
      // A long list of contents would push the page away on a phone.
      const long = !block.querySelector('.qn_buttons') && block.querySelectorAll('a[href]').length > 3;
      const part = make('details', { open: wide || !long }, make('summary', {}, title, icon('chevron-down', 15)));
      part.append(borrow(block));
      holder.append(part);
    }
    // Moodle opened its drawer for these, or is about to.
    if (drawer.dataset.forceopen) {
      delete drawer.dataset.forceopen;
      drawer.classList.remove('show');
      document.getElementById('page')?.classList.remove('show-drawer-right');
    }
  }

  /** "Késznek jelölés" and whatever else Moodle puts beside the name of an activity. */
  function showHeaderActions() {
    // The header that held them is gone when the original look was chosen on a page that has none in it.
    for (const [node, home] of homes) if (!node.isConnected) { home.replaceWith(node); homes.delete(node); }
    const top = document.querySelector('#mp-module-header .mp-course-hero-top');
    const [actions] = partsOfMoodle('#page-header [data-region="header-actions-container"]');
    if (top && actions?.children.length) top.insertBefore(borrow(actions), top.querySelector(':scope > #mp-trigger-host'));
  }

  const EDITED_PAGE = 'iframe.tox-edit-area__iframe';
  /** An editor that Moodle only added now. Called on every change of the page, and some questions change it ten times a second. */
  const dressNewEditors = () => dressEditors(true, document.querySelectorAll(`${EDITED_PAGE}:not([data-mp-dressed])`));

  /** The text that is being written is a page of its own, inside the editor: it gets the colours of the theme here. */
  function dressEditors(on, frames = document.querySelectorAll(EDITED_PAGE)) {
    if (!frames.length) return;
    const look = getComputedStyle(document.documentElement);
    const colour = (name) => look.getPropertyValue(name).trim();
    const css = `:root { color-scheme: ${look.colorScheme}; }
      html, body.mce-content-body { background: ${colour('--bg-elevated')} !important; color: ${colour('--text-primary')} !important; }
      body.mce-content-body a { color: ${colour('--accent')}; }
      body.mce-content-body[data-mce-placeholder]:not(.mce-visualblocks)::before { color: ${colour('--text-muted')} !important; }
      body.mce-content-body :is(blockquote, td, th, hr) { border-color: ${colour('--border-strong')} !important; }`;
    frames.forEach((frame) => {
      if (!frame.dataset.mpDressed) {
        frame.dataset.mpDressed = 'true';
        frame.addEventListener('load', () => dressEditors(document.body.classList.contains('mp-overhaul-active'), [frame]));
      }
      const page = frame.contentDocument;
      if (!page?.head) return;
      const there = page.getElementById('mp-editor-look');
      if (!on) there?.remove();
      else if (!there) page.head.append(make('style', { id: 'mp-editor-look', textContent: css }));
      else if (there.textContent !== css) there.textContent = css;
    });
  }

  /** Puts everything in its place, or back where Moodle had it when BetterMoodle is turned off. Can be called at any time. */
  function arrange(on) {
    if (on) {
      showOwnBlocks();
      showHeaderActions();
    } else {
      homes.forEach((home, node) => home.replaceWith(node));
      homes.clear();
      document.getElementById('mp-page-blocks')?.remove();
      document.getElementById('region-main')?.removeAttribute('data-mp-own-blocks');
    }
    dressEditors(on);
  }

  /** Whether Moodle's drawer has a block worth opening it for. BetterMoodle's own dashboard has what most of Moodle's show there. */
  const ON_DASHBOARD = '.path-my :is(.block_calendar_month, .block_calendar_upcoming, .block_timeline, .block_myoverview, .block_recentlyaccessedcourses, .block_recentlyaccesseditems)';
  const hasBlocks = (drawer) => [...(drawer?.querySelectorAll('.block') || [])].some((block) => !block.matches(`${OWN_BLOCK}, ${ON_DASHBOARD}`));

  // ---- The course page --------------------------------------------------------------------------------------------
  const KINDS = [['quiz', () => tr('Tesztek')], ['forum', () => tr('Fórumok')], ['page', () => tr('Oldalak')]];

  /** More kinds to choose from above the activities, but only those that the course has. */
  function addKinds(chips) {
    for (const [kind, name] of KINDS) {
      if (!document.querySelector(`li.activity.modtype_${kind}`)) continue;
      const chip = make('button', { type: 'button', className: 'mp-chip', textContent: name() });
      chip.dataset.type = kind;
      chips.append(chip);
    }
  }

  /**
   * What a student can do with an assignment, read from its page: Moodle only has a button there for what is possible.
   * Null when the page does not say. `note` is the grade, or a word about the state.
   * @returns {{label: string, icon: string, action: string, note: string} | null}
   */
  function handInOf(doc) {
    const table = doc.querySelector('.submissionstatustable');
    if (!table) return null;
    const can = (action) => Boolean(doc.querySelector(`form [name="action"][value="${action}"], a[href*="action=${action}"]`));
    const sent = Boolean(table.querySelector('.submissionstatussubmitted'));
    const draft = Boolean(table.querySelector('.submissionstatusdraft'));
    const graded = Boolean(table.querySelector('.submissiongraded'));
    const again = Boolean(table.querySelector('.submissionstatusreopened'));
    const first = doc.querySelector('.feedback table tr:first-child td:last-child');
    const grade = first?.querySelector('.plugincontentsummary') ? '' : plain(first); // without grades it is what the teacher wrote
    const note = (graded || again) && /[^\s–—-]/.test(grade) ? grade : sent ? tr('Beadva') : draft ? tr('Piszkozat') : ''; // a dash is no grade
    if (draft && can('submit')) return { label: tr('Beadás'), icon: 'upload', action: '', note };
    if (can('editsubmission')) {
      return sent || draft ? { label: tr('Szerkesztés'), icon: 'pencil', action: 'editsubmission', note } : { label: tr('Beadás'), icon: 'upload', action: 'editsubmission', note };
    }
    // No button: the row above the grading has Moodle's own words for it. An oral exam has nothing to hand in, others are closed or locked.
    const waits = !graded && table.querySelector('.submissionnotgraded');
    const why = waits && plain(waits.closest('tr')?.previousElementSibling?.querySelector('td:last-child'));
    return { label: '', icon: '', action: '', note: note || (waits ? why || tr('Most nem adható be') : plain(table.querySelector('.submissiongraded'))) };
  }

  /** The button and the note of handInOf() in the row of the assignment. */
  function showHandIn(bar, state, href) {
    const button = bar.querySelector('[data-mp-hand-in]');
    if (state.label) {
      button.href = state.action ? `${href}${href.includes('?') ? '&' : '?'}action=${state.action}` : href;
      button.replaceChildren(icon(state.icon, 13), make('span', { textContent: state.label }));
    } else {
      button.remove();
    }
    if (state.note) bar.append(make('span', { className: 'mp-hand-in-note tabular', textContent: state.note }));
  }

  /** Icons of the activities that content.js has none for. */
  const KIND_ICONS = { book: 'book', glossary: 'list', wiki: 'pencil', data: 'grid', feedback: 'note', lesson: 'map', scorm: 'play', h5pactivity: 'play', imscp: 'archive', bigbluebuttonbn: 'video', workshop: 'users' };

  /** A quiz that has opened, or an online lesson that has begun, is not a deadline that is over. */
  const isDeadline = (event, now) => !(/^(open|meeting_start)/.test(event?.eventtype || '') && Number(event.timesort) < now);

  return { fillMenu, arrange, dressNewEditors, hasBlocks, addKinds, handInOf, showHandIn, KIND_ICONS, isDeadline };
})();

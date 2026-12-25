// ==========================================================================
// BetterMoodle - The list of notifications, at the side of a Moodle page
// A dialog of the browser in the page's Shadow DOM: the browser keeps the focus in it and closes it with Esc.
//
// host = {
//   within               the shadow root, with the colours of the theme on it
//   notices              a BetterMoodleNotices (notices.js)
//   all                  address of Moodle's own page of notifications
//   icon(type)           name of the icon of an activity
//   picture()            a drawing for an empty list, or null
//   moves                whether the panel slides in
//   onCount(unread), onClose()
// }
// ==========================================================================
'use strict';

globalThis.BetterMoodleNoticesPanel = (() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon } = BetterMoodleUI;
  let dialog = null;

  const CSS = `
    .mp-notices { position: fixed; inset: 0 0 0 auto; margin: 0; width: min(440px, 100vw); height: 100dvh; max-width: none; max-height: none; padding: 0; border: 0; background: var(--bg-surface); color: var(--text-primary); font: 400 15.5px/1.4 var(--font-sans); overflow: hidden; }
    .mp-notices::backdrop { background: rgba(9, 9, 11, 0.55); }
    .mp-notices[data-moves] { animation: mp-notices-in 200ms cubic-bezier(0.25, 1, 0.5, 1); }
    @keyframes mp-notices-in { from { opacity: 0; transform: translateX(48px); } }
    .mp-notices :is(button, a) { font-family: inherit; -webkit-tap-highlight-color: transparent; }
    .mp-notices-sheet { display: flex; flex-direction: column; height: 100%; }
    .mp-notices-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 18px 14px 10px 22px; }
    .mp-notices h2 { font-size: 25px; font-weight: 700; line-height: 1.2; outline: none; }
    .mp-notices-tools { display: flex; flex-wrap: wrap; gap: 8px; padding: 0 22px 14px; }
    .mp-notices-tools:not(:has(> :not([hidden]))) { display: none; }
    .mp-notices [hidden] { display: none; }
    .mp-notices .mp-btn { height: 38px; padding: 0 14px; font-size: 15px; }
    .mp-notices-icon { display: inline-grid; place-items: center; flex: none; width: 40px; height: 40px; border: 0; border-radius: var(--radius-inner); background: transparent; color: var(--text-secondary); cursor: pointer; }
    .mp-notices-icon:hover { background: var(--bg-hover); color: var(--text-primary); }
    .mp-notices button:disabled { opacity: 0.5; cursor: default; }
    .mp-notices-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 0 10px 16px; scrollbar-width: thin; scrollbar-color: var(--border-strong) transparent; }
    .mp-notices h3 { padding: 14px 12px 6px; font-size: 14px; font-weight: 600; color: var(--text-secondary); }
    .mp-notices ul { list-style: none; }
    .mp-notice { display: flex; align-items: flex-start; border-radius: var(--radius-inner); }
    .mp-notice + .mp-notice { margin-top: 2px; }
    .mp-notice:hover { background: var(--bg-elevated); }
    .mp-notice-main { flex: 1; display: flex; gap: 12px; min-width: 0; padding: 11px 4px 11px 12px; border: 0; border-radius: var(--radius-inner); background: transparent; color: inherit; font-size: 15.5px; line-height: 1.35; text-align: left; text-decoration: none; cursor: pointer; }
    .mp-notice-main:focus-visible { outline-offset: -2px; }
    .mp-notice-kind { position: relative; flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; background: var(--bg-hover); color: var(--text-secondary); }
    .mp-notice.is-new .mp-notice-kind { background: var(--mp-accent-fill); color: var(--accent-fg); }
    .mp-notice-words { display: grid; gap: 3px; min-width: 0; padding-top: 1px; overflow-wrap: anywhere; }
    .mp-notice.is-new b { font-weight: 700; }
    .mp-notice b { font-weight: 400; }
    .mp-notice small { font-size: 14px; color: var(--text-secondary); }
    .mp-notice .is-short { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
    .mp-notice .is-whole { white-space: pre-line; }
    .mp-notice-do { flex: none; display: flex; padding: 8px 4px 0 0; }
    .mp-notices-note { padding: 26px 22px; display: grid; justify-items: center; gap: 14px; text-align: center; color: var(--text-secondary); }
    .mp-notices-note svg[viewBox] { border-radius: 3px 8px 8px 3px; }
    .mp-notices-note .mp-notices-picture { width: 92px; height: 121px; border-radius: 3px 8px 8px 3px; overflow: hidden; }
    .mp-notices-picture svg { display: block; width: 100%; height: 100%; }
    .mp-notices-note b { font-size: 18px; color: var(--text-primary); }
    .mp-notices-more { display: flex; justify-content: center; padding: 12px 0 0; }
    .mp-notices-undo { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 14px 12px; padding: 8px 8px 8px 16px; border-radius: var(--radius-inner); background: var(--bg-hover); }
    .mp-notices-undo .mp-btn { height: 34px; }
    .mp-notices footer { padding: 12px 22px 16px; border-top: 1px solid var(--border-subtle); font-size: 14px; color: var(--text-secondary); }
    .mp-notices footer a { color: var(--accent); }
    :host([data-original]) .mp-notices { font-size: 13px; }
    :host([data-original]) .mp-notices h2 { font-size: 17px; }
    :host([data-original]) .mp-notices :is(.mp-btn, .mp-notice-main) { font-size: 13px; }
    :host([data-original]) .mp-notices .mp-btn { height: 32px; padding: 0 12px; }
    :host([data-original]) .mp-notices :is(small, footer, h3) { font-size: 12px; }
    :host([data-original]) .mp-notices-note b { font-size: 14px; }
  `;

  function open(host) {
    if (dialog) return;
    const { notices, within } = host;
    const sheet = within.querySelector('#mp-modal-root');
    if (!within.querySelector('style[data-notices]')) within.prepend(h('style', { 'data-notices': '' }, CSS));

    const list = h('div', { class: 'mp-notices-list' });
    const heading = h('h2', { tabindex: '-1', autofocus: true }, tr('Értesítések'));
    const undo = h('div', { class: 'mp-notices-undo', role: 'status', hidden: true });
    const readAll = h('button', { type: 'button', class: 'mp-btn', hidden: true, onclick: () => work(readAll, () => notices.markAllRead()) }, icon('check', 16), tr('Mind olvasott'));
    const clear = h('button', { type: 'button', class: 'mp-btn', hidden: true, onclick: () => work(clear, async () => {
      await notices.clear();
      sayGone(tr('A lista üres.'));
    }) }, icon('trash', 16), tr('Összes törlése'));

    dialog = h('dialog', { class: 'mp-notices', 'aria-label': tr('Értesítések'), 'data-moves': host.moves },
      h('div', { class: 'mp-notices-sheet' },
        h('div', { class: 'mp-notices-top' }, heading, h('button', { type: 'button', class: 'mp-notices-icon', title: tr('Bezárás (Esc)'), 'aria-label': tr('Bezárás'), onclick: () => dialog.close() }, icon('x', 20))),
        h('div', { class: 'mp-notices-tools' }, readAll, clear),
        list, undo,
        h('footer', null, tr('Amit itt törölsz, ebben a böngészőben nem látszik többé. A Moodle maga törli a régieket.'), ' ', h('a', { href: host.all }, tr('Mind a Moodle-ban')))));
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
    // Moodle's own shortcuts must not hear the keys.
    dialog.addEventListener('keydown', (e) => e.stopPropagation());
    dialog.addEventListener('close', () => {
      dialog.remove();
      dialog = null;
      host.onClose();
    });
    sheet.append(dialog);
    dialog.showModal();

    const failed = (again) => h('div', { class: 'mp-notices-note', role: 'alert' }, h('span', null, tr('Az értesítéseket most nem adja a Moodle.')), h('button', { type: 'button', class: 'mp-btn', onclick: again }, icon('refresh', 16), tr('Újra')));

    /** Does what the user asked, and says so when Moodle did not let it. */
    async function work(button, task) {
      button.disabled = true;
      undo.hidden = true;
      try {
        await task();
      } catch {
        undo.replaceChildren(h('span', null, tr('Ez most nem sikerült. Próbáld újra.')));
        undo.hidden = false;
      }
      button.disabled = false;
      if (dialog) draw();
    }
    function sayGone(text) {
      undo.replaceChildren(h('span', null, text), h('button', { type: 'button', class: 'mp-btn', onclick: () => { notices.undo(); undo.hidden = true; draw(); heading.focus(); } }, icon('undo', 16), tr('Visszavonás')));
      undo.hidden = false;
    }

    /** Moodle has to hear that it was read before the page goes away, but not for longer than somebody waits. */
    function follow(e, notice) {
      const seen = notices.markRead(notice).then(() => { if (dialog) draw(); }, () => {});
      if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // in a tab of its own
      e.preventDefault();
      Promise.race([seen, new Promise((resolve) => { setTimeout(resolve, 1500); })]).then(() => {
        dialog?.close();
        location.assign(notice.url);
      });
    }

    function row(notice) {
      const time = BetterMoodleI18n.time(notice.time * 1000);
      const whole = notice === opened;
      const words = h('span', { class: 'mp-notice-words' }, h('b', null, notice.subject),
        whole && notice.text ? h('span', { class: 'is-whole' }, notice.text) : notice.small ? h('small', { class: 'is-short' }, notice.small) : null,
        h('small', null, notice.read ? time : tr('{1}, olvasatlan', time)));
      const parts = [h('span', { class: 'mp-notice-kind', 'aria-hidden': 'true' }, icon(host.icon(notice.type), 18)), words];
      const main = notice.url
        ? h('a', { class: 'mp-notice-main', href: notice.url, onclick: (e) => follow(e, notice), onauxclick: (e) => { if (e.button === 1) follow(e, notice); } }, parts)
        : h('button', { type: 'button', class: 'mp-notice-main', 'aria-expanded': String(whole), onclick: async () => {
          opened = whole ? null : notice;
          draw();
          list.querySelector(`[data-id="${notice.id}"] .mp-notice-main`)?.focus({ preventScroll: true });
          await notices.markRead(notice).catch(() => {});
          if (dialog) draw();
        } }, parts);
      const seen = notice.read ? null : h('button', { type: 'button', class: 'mp-notices-icon', title: tr('Olvasott'), 'aria-label': tr('Olvasott: {1}', notice.subject), onclick: () => work(seen, () => notices.markRead(notice)) }, icon('check', 18));
      const gone = h('button', { type: 'button', class: 'mp-notices-icon is-gone', title: tr('Törlés'), 'aria-label': tr('Törlés: {1}', notice.subject), onclick: () => {
        const at = [...list.querySelectorAll('.is-gone')].indexOf(gone);
        work(gone, async () => {
          await notices.remove(notice);
          sayGone(tr('Törölve a listából.'));
        }).then(() => { const rest = list.querySelectorAll('.is-gone'); (rest[Math.min(at, rest.length - 1)] || heading).focus({ preventScroll: true }); });
      } }, icon('trash', 18));
      return h('li', { class: `mp-notice${notice.read ? '' : ' is-new'}`, 'data-id': notice.id }, main, h('span', { class: 'mp-notice-do' }, seen, gone));
    }

    let opened = null; // the one without a page of its own whose text is shown
    function draw() {
      const held = within.activeElement;
      const [id, label] = [held?.closest?.('[data-id]')?.dataset.id, held?.className];
      const scroll = list.scrollTop;
      const days = Map.groupBy ? Map.groupBy(notices.list, dayOf) : notices.list.reduce((map, n) => map.set(dayOf(n), [...(map.get(dayOf(n)) || []), n]), new Map());
      list.replaceChildren(...[...days].flatMap(([day, some]) => [h('h3', null, day), h('ul', null, some.map(row))]));
      if (!notices.list.length) {
        list.append(h('div', { class: 'mp-notices-note' }, host.picture ? h('span', { class: 'mp-notices-picture', 'aria-hidden': 'true' }, host.picture()) : null, h('b', null, tr('Nincs értesítésed'))));
      }
      if (notices.more) {
        const more = h('button', { type: 'button', class: 'mp-btn', onclick: () => work(more, () => notices.older()) }, tr('Régebbiek'));
        list.append(h('div', { class: 'mp-notices-more' }, more));
      }
      list.scrollTop = scroll;
      // The keyboard goes on from where it was.
      if (id && !within.activeElement?.closest?.('.mp-notices-list')) (list.querySelector(`[data-id="${id}"] .${String(label).split(' ').join('.')}`) || list.querySelector(`[data-id="${id}"] .mp-notice-main`))?.focus({ preventScroll: true });
      readAll.hidden = !notices.unread && notices.list.every((n) => n.read);
      clear.hidden = !notices.list.length;
      host.onCount(notices.unread);
    }
    const dayOf = (notice) => BetterMoodleTasks.dayOf(notice.time, Date.now() / 1000);

    async function load() {
      list.replaceChildren(h('div', { class: 'mp-notices-note', role: 'status' }, tr('Betöltés…')));
      try {
        await notices.load();
        if (dialog) draw();
      } catch {
        if (dialog) list.replaceChildren(failed(load));
      }
    }
    load();
  }

  return { open, get isOpen() { return Boolean(dialog); } };
})();

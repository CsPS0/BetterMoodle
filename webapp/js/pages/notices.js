// BetterMoodle web app: the notifications. js/notices.js knows how to read them, mark them and take them off the list.
'use strict';

{
  const { h, icon, moduleIcon, list, empty } = BMUi;
  const { tr, lower } = BetterMoodleI18n;
  const GONE_KEY = 'bm.noticesGone';
  const ASSIGNMENTS = 'mod_assign_get_assignments';
  let notices = null;
  let opened = null; // the one without a page of its own whose text is shown
  let said = null; // { text, undo } about what the user did last

  function make() {
    const { session, client, store } = BMApp;
    const whose = `${session.site} ${session.userid}`;
    return new BetterMoodleNotices({
      root: session.site, user: session.userid, gone: store.get(GONE_KEY)?.[whose],
      // The list is asked for each time. Without a connection the last one has to do.
      ask: (name, args) => (name.startsWith('message_popup_get_') ? BMApp.ask([name, args], { age: 0 }) : client.call(name, args)),
      keep: (gone) => store.set(GONE_KEY, { ...store.get(GONE_KEY), [whose]: gone })
    });
  }

  // ---------------------------------------------------------------- where they lead
  let courseOfAssignment = new Map(); // course module → course
  async function learnCourses() {
    if (!BMApp.has(ASSIGNMENTS)) return;
    const { courses } = await BMApp.ask(BMApp.q.assignments(), { age: BMApi.SETTLED });
    courseOfAssignment = new Map(courses.flatMap((course) => course.assignments.map((one) => [one.cmid, course.id])));
  }
  /** What the address of a notification says: { courseid, type, cmid }. */
  function placeOf({ url }) {
    const place = (url && BMRich.placeOf(url, BMApp.session.site)) || {};
    return place.type === 'assign' ? { ...place, courseid: courseOfAssignment.get(place.cmid) || 0 } : place;
  }

  // ---------------------------------------------------------------- what the user does with them
  async function change(button, task, text = '') {
    said = null;
    const now = notices;
    if (await BMApp.work(button, task) && text) said = { text, undo: () => { now.undo(); said = null; BMApp.redraw(); BMApp.view.focus({ preventScroll: true }); } };
    BMApp.redraw();
  }
  const read = (notice) => notices.markRead(notice).then(BMApp.redraw, () => {});

  function row(notice) {
    const whole = notice === opened;
    const { courseid, type, cmid } = placeOf(notice);
    const { onclick, ...to } = !notice.url ? {} : courseid && cmid ? BMParts.lead({ type, courseid, cmid, url: notice.url }) : BMParts.onSite(notice.url);
    const time = `${lower(BMDates.listDay(notice.time))} ${BMDates.time(notice.time)}`;
    const course = courseid ? BMApp.nameOf(courseid) : '';
    const inside = [h('span', null, notice.subject), notice.read ? null : h('span', { class: 'unseen' }, ` (${tr('olvasatlan')})`)];
    const attributes = { id: `notice-${notice.id}`, class: 'row-title two-lines row-link' };
    const main = notice.url
      ? h('a', { ...attributes, ...to, onclick: (event) => {
        read(notice);
        onclick?.(event);
      } }, inside)
      : h('button', { ...attributes, type: 'button', 'aria-expanded': String(whole), onclick: () => { opened = whole ? null : notice; BMApp.redraw(); read(notice); } }, inside);
    const readIt = notice.read ? null : h('button', { id: `read-${notice.id}`, class: 'icon-btn', type: 'button', title: tr('Olvasott'), 'aria-label': tr('Olvasott: {1}', notice.subject), onclick: (event) => change(event.currentTarget, () => notices.markRead(notice)) }, h('i', { class: 'fresh' }));
    const remove = h('button', { class: 'icon-btn', type: 'button', title: tr('Törlés'), 'aria-label': tr('Törlés: {1}', notice.subject), onclick: async (event) => {
      const at = notices.list.indexOf(notice);
      await change(event.currentTarget, () => notices.remove(notice), tr('Törölve a listából.'));
      const next = notices?.list[Math.min(at, notices.list.length - 1)];
      (document.getElementById(`notice-${next?.id}`) || BMApp.view).focus({ preventScroll: true });
    } }, icon('trash'));
    return h('div', { class: `row act notice${notice.read ? '' : ' is-new'}` },
      courseid ? BMParts.cover(courseid) : h('span', { class: 'row-icon' }, icon(notice.type ? moduleIcon(notice.type) : 'bell')),
      h('span', { class: 'row-main' }, main,
        whole && notice.text ? h('span', { class: 'text' }, notice.text) : notice.small ? h('span', { class: 'row-meta two-lines' }, notice.small) : null,
        h('span', { class: 'row-meta num' }, [course, time].filter(Boolean).join(', '))),
      h('span', { class: 'notice-buttons' }, readIt, remove));
  }

  BMApp.page('notifications', {
    live: true,
    offered: () => BMApp.has('message_popup_get_popup_notifications'),
    title: () => tr('Értesítések'),
    forget() { notices = opened = said = null; courseOfAssignment.clear(); },
    async load() {
      const fresh = make();
      await Promise.all([fresh.load(), BMApp.courses().catch(() => []), learnCourses().catch(() => {})]);
      notices = fresh;
      opened = said = null;
      return {};
    },
    draw() {
      BMApp.setUnread(notices.unread);
      const all = notices.unread || notices.list.some((one) => !one.read);
      const readAll = (event) => change(event.currentTarget, () => notices.markAllRead());
      const text = tr('Mind olvasott');
      const { wide } = BMApp;
      return {
        title: tr('Értesítések'),
        bar: { after: all ? BMUi.iconButton('check', text, readAll, { id: 'read-all' }) : null },
        head: wide ? BMParts.pageHead('bell', tr('Értesítések'), all ? h('button', { id: 'read-all', class: 'btn', type: 'button', onclick: readAll }, icon('check'), text) : null) : null,
        body: [
          said ? h('div', { class: 'said', role: 'status' }, h('span', { class: 'grow' }, said.text), h('button', { class: 'btn', type: 'button', onclick: said.undo }, icon('undo'), tr('Visszavonás'))) : null,
          notices.list.length ? list(notices.list.map(row)) : empty(BMApp.original ? 'bell' : h('span', { class: 'cover', 'aria-hidden': 'true' }, BetterMoodleCovers.picture('repulo', BetterMoodleCovers.inksOf()[1])), tr('Nincs értesítésed')),
          h('div', { class: 'actions' },
            notices.more ? h('button', { class: 'btn', type: 'button', onclick: async (event) => {
              const from = notices.list.length;
              await change(event.currentTarget, () => notices.older());
              document.getElementById(`notice-${notices?.list[from]?.id}`)?.focus({ preventScroll: true });
            } }, tr('Régebbiek')) : null,
            notices.list.length ? h('button', { class: 'btn', type: 'button', onclick: (event) => change(event.currentTarget, () => notices.clear(), tr('A lista üres.')) }, icon('trash'), tr('Összes törlése')) : null),
          h('p', { class: 'old' }, icon('bell'), h('span', null, tr('Ez egy weboldal: csak addig hoz értesítést, amíg nyitva van. Ha zárva is szeretnél értesülni, azt a bővítmény és az androidos alkalmazás tudja.'))),
          h('p', { class: 'fine' }, tr('Amit itt törölsz, ezen az eszközön nem látszik többé. A Moodle maga törli a régieket.'), ' ',
            h('a', { class: 'link', ...BMParts.out(`${BMApp.session.site}/message/output/popup/notifications.php`) }, tr('Mind a Moodle-ban')))
        ]
      };
    }
  });
}

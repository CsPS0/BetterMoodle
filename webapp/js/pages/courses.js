// BetterMoodle web app: the tab Kurzusok of a phone. A computer has the courses in its menu.
'use strict';

{
  const { h, fill, icon, find, list, empty } = BMUi;
  const { tr } = BetterMoodleI18n;
  const { courseRow } = BMParts;
  let sought = '';
  let older = null; // whether the courses that are over are shown, once the user has decided it

  /** The list, or what the user looks for: also in courses that are over, and by the short names. */
  function rows(all) {
    const wanted = sought.trim().toLowerCase();
    const [current, past] = [all.filter((c) => !c.past), all.filter((c) => c.past)];
    if (wanted) {
      const found = all.filter(({ id, title, code }) => `${title} ${code} ${BMApp.nameOf(id)}`.toLowerCase().includes(wanted));
      return found.length ? list(BMApp.byName(found).map(courseRow)) : empty('search', tr('Nincs ilyen kurzusod'), tr('Próbáld a kurzus nevének egy másik részletével.'));
    }
    if (!all.length) return empty('book', tr('Még nincs kurzusod'), tr('Ha a tanárod felvesz egy kurzusra, itt jelenik meg.'));
    return [
      current.length ? list(BMApp.byName(current).map(courseRow)) : null,
      past.length ? h('details', { class: 'older list plain-list', open: older ?? !current.length, ontoggle: ({ currentTarget }) => { older = currentTarget.open; } }, h('summary', { class: 'row act' }, h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, tr('Korábbi kurzusok')), h('span', { class: 'row-meta' }, tr('{1} kurzus', past.length))), h('span', { class: 'act-end' }, icon('down', 'icon-dim'))),
        BMApp.byName(past).map(courseRow)) : null
    ];
  }

  BMApp.page('courses', {
    tab: true,
    narrow: true,
    live: true,
    title: () => tr('Kurzusok'),
    forget() { [sought, older] = ['', null]; },
    load: () => BMApp.courses(),
    draw(all) {
      const below = h('div', { class: 'below' }, rows(all));
      return {
        title: tr('Kurzusok'),
        head: BMParts.band(tr('Kurzusok')),
        body: [all.length > 5 ? h('div', { class: 'tools' }, find('find-course', tr('Kurzus keresése'), sought, (text) => { sought = text; fill(below, rows(all)); })) : null, below]
      };
    }
  });
}

// BetterMoodle web app: the tab Profil of a phone. On a computer the same is behind the name at the bottom of the menu.
'use strict';

{
  const { h, icon, list } = BMUi;
  const { tr } = BetterMoodleI18n;

  function row({ pic, text, note, href, act }) {
    const end = act === BMDialogs.signOut ? null : act || href.startsWith('#') ? 'right' : 'external';
    const inside = [h('span', { class: 'row-icon' }, icon(pic)), h('span', { class: 'row-main' }, h('span', { class: 'row-title' }, text), note ? h('span', { class: 'row-meta' }, note) : null),
      end ? h('span', { class: 'act-end' }, icon(end, 'icon-dim')) : null];
    return act ? h('button', { id: `me-${pic}`, class: 'row act', type: 'button', onclick: act }, inside) : h('a', { class: 'row act', ...(href.startsWith('#') ? { href } : BMParts.out(href)) }, inside);
  }

  BMApp.page('profile', {
    tab: true,
    narrow: true,
    title: () => tr('Profil'),
    draw() {
      const { session } = BMApp;
      const entries = BMParts.meEntries();
      return {
        title: tr('Profil'),
        head: h('header', { class: 'band' }, h('div', { class: 'who' }, BMParts.face(session.fullname), h('div', null, h('h1', null, session.fullname), h('span', { class: 'muted' }, new URL(session.site).host)))),
        body: [
          list([BMApp.offers('grades') ? row({ pic: 'chart', text: tr('Jegyeim'), href: '#/grades' }) : null, ...entries.filter(({ href }) => href).map(row)], 'plain-list'),
          list(entries.filter(({ act }) => act).map(row), 'plain-list')
        ]
      };
    }
  });
}

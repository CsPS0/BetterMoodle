// BetterMoodle, official plugin: how many days are left
'use strict';

BetterMoodlePlugins.define('visszaszamlalo', (bm) => {
  const { tr } = BetterMoodleI18n;
  const events = () => (bm.data.events ??= []);
  let form = null;
  const days = (date) => Math.round((new Date(`${date}T00:00`) - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const shown = (date) => BetterMoodleI18n.date(new Date(`${date}T12:00`), { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });
  const remove = (e) => { bm.data.events = events().filter((x) => x !== e); };
  function keep() {
    if (!form.name.trim() || !form.date) { bm.toast(tr('Adj meg egy nevet és egy napot.')); return; }
    events().push({ id: bm.newId(), name: form.name.trim(), date: form.date });
    form = null;
  }
  bm.show('dashboard', (ui) => {
    const coming = events().filter((e) => days(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    for (const old of events().filter((e) => days(e.date) < -7)) remove(old);
    const [first, ...rest] = coming;
    const x = (e) => ui.button('', () => remove(e), { icon: 'x', kind: 'quiet', small: true, sure: tr('Törlöd?'), hint: tr('{1} törlése', e.name) });
    return ui.stack(
      first ? ui.row({ align: 'between', wrap: false }, ui.row({ wrap: false }, ui.number(days(first.date) || tr('Ma')), ui.stack({ gap: 'none' }, ui.title(days(first.date) ? tr('nap: {1}', first.name, days(first.date)) : first.name), ui.text(shown(first.date), { size: 'small' }))), x(first))
        : form ? null : ui.text(tr('Mire vársz? A téli szünetre, a nyelvvizsgára, a szülinapodra?')),
      rest.length ? ui.list(rest.map((e) => ui.item(e.name, { key: e.id, icon: 'calendar', side: tr('{1} nap', days(e.date)), note: shown(e.date), end: [x(e)] }))) : null,
      form ? ui.stack({ gap: 'small' }, ui.field(form.name, (v) => { form.name = v; }, { key: 'name', placeholder: tr('Mi lesz akkor?'), max: 60 }), ui.field(form.date, (v) => { form.date = v; }, { key: 'date', type: 'date', label: tr('Melyik nap?') }), ui.row(ui.button(tr('Hozzáadás'), keep, { kind: 'main' }), ui.button(tr('Mégse'), () => { form = null; })))
        : ui.row(ui.button(tr('Új nap'), () => { form = { name: '', date: '' }; }, { icon: 'plus', small: true, kind: first ? '' : 'main' })));
  });
  bm.every(600, () => {}); // midnight may pass while the page is open
});

// BetterMoodle, official plugin: own to-dos, beside what Moodle gives
'use strict';

BetterMoodlePlugins.define('teendok', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const items = () => (bm.data.items ??= []);
  const fresh = () => ({ text: '', due: '', course: '' });
  let entry = fresh();
  let courses = [];

  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysTo = (date) => Math.round((new Date(`${date}T00:00`) - today()) / 86400000);
  function dueText(date) {
    const days = daysTo(date);
    if (days < -1) return tr('{1} napja lejárt', -days);
    return { '-1': tr('Tegnap lejárt'), 0: tr('Ma'), 1: tr('Holnap') }[days] || BetterMoodleI18n.date(new Date(`${date}T12:00`), days < 7 ? { weekday: 'long' } : { month: 'short', day: 'numeric' });
  }
  const tone = (date) => (daysTo(date) < 0 ? 'danger' : daysTo(date) < 2 ? 'warning' : 'muted');

  function add() {
    const text = entry.text.trim();
    if (!text) return;
    items().push({ id: bm.newId(), text: text.slice(0, 300), due: entry.due, course: entry.course, done: 0 });
    entry = fresh();
  }
  function toggle(item, done) {
    item.done = done ? Date.now() : 0;
    if (done) bm.host.did('teendok');
  }

  const card = (all) => (ui) => {
    const open = items().filter((i) => !i.done).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
    const done = items().filter((i) => i.done).sort((a, b) => b.done - a.done);
    const row = (item) => ui.item(item.text, {
      key: item.id, check: Boolean(item.done), onCheck: (on) => toggle(item, on), done: Boolean(item.done), side: item.due && !item.done ? dueText(item.due) : '', tone: item.due && !item.done ? tone(item.due) : 'muted',
      note: courses.find((c) => c.id === item.course)?.name || '', end: all || item.done ? [ui.button('', () => { bm.data.items = items().filter((i) => i !== item); }, { icon: 'x', kind: 'quiet', small: true, hint: tr('Törlés') })] : null
    });
    return ui.stack(
      ui.stack({ gap: 'small' },
        ui.row({ wrap: false },
          ui.field(entry.text, (v) => { entry.text = v; }, { key: 'text', placeholder: tr('Mit kell megcsinálnod?'), max: 300, onEnter: (v) => { entry.text = v; add(); } }),
          ui.button('', add, { icon: 'plus', kind: 'main', hint: tr('Hozzáadás'), disabled: !entry.text.trim() })),
        entry.text.trim() ? ui.row(
          ui.field(entry.due, (v) => { entry.due = v; }, { key: 'due', type: 'date', label: tr('Határidő') }),
          ui.select(entry.course, [['', tr('Nincs kurzus')], ...courses.map((c) => [c.id, c.name])], (v) => { entry.course = v; }, { label: tr('Kurzus') })) : null),
      open.length ? ui.list((all ? open : open.slice(0, 6)).map(row)) : ui.text(done.length ? tr('Minden kész, szép munka.') : tr('Ide írd, amit nem a Moodle-ban adtak fel: füzet, felszerelés, szóbeli.')),
      !all && open.length > 6 ? ui.button(tr('Mind a {1} teendő', open.length), bm.openPanel, { small: true }) : null,
      bm.settings.kesz && done.length ? ui.stack({ gap: 'small' }, ui.row({ align: 'between' }, ui.text(tr('Kész: {1}', done.length), { size: 'small', strong: true }), all ? ui.button(tr('Készek törlése'), () => { bm.data.items = items().filter((i) => !i.done); }, { small: true, kind: 'quiet', sure: tr('Tényleg törlöd?') }) : null),
        ui.list(done.slice(0, all ? 40 : 3).map(row))) : null);
  };
  bm.show('dashboard', card(false));
  bm.show('panel', card(true));
  bm.command('uj', tr('Új teendő felírása'), bm.openPanel, tr('todo feladat házi'));
  bm.on('courses', async () => { courses = await bm.courses(); });
  courses = await bm.courses();
});

// BetterMoodle, official plugin: the weekly lessons
'use strict';

BetterMoodlePlugins.define('hetirend', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const DAYS = ['', ...BetterMoodleI18n.weekdays('long').slice(0, 6)];
  const SHORT = ['', ...BetterMoodleI18n.weekdays('short').slice(0, 6)];
  const lessons = () => (bm.data.lessons ??= []);
  let courses = [];
  let editing = null; // the lesson in the form; without an id it is a new one
  const now = () => new Date();
  const lastDay = () => (bm.settings.szombat ? 6 : 5);
  const today = () => now().getDay();
  /** Today, or Monday at the weekend. */
  const start = () => (today() >= 1 && today() <= lastDay() ? today() : 1);
  let day = start();

  const minutes = (time) => { const [h, m] = String(time).split(':').map(Number); return h * 60 + m; };
  const clock = (n) => `${String(Math.floor(n / 60) % 24).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
  const nowMinutes = () => now().getHours() * 60 + now().getMinutes();
  const of = (d) => lessons().filter((l) => l.day === d).sort((a, b) => minutes(a.from) - minutes(b.from));
  const courseOf = (l) => courses.find((c) => c.id === l.course);
  const nameOf = (l) => l.name || courseOf(l)?.name || tr('Óra');
  const colourOf = (l) => courseOf(l)?.colour;

  const current = () => of(today()).find((l) => minutes(l.from) <= nowMinutes() && nowMinutes() < minutes(l.to));
  const next = () => of(today()).find((l) => minutes(l.from) > nowMinutes());

  function add() {
    const before = of(day).at(-1);
    const from = before ? minutes(before.to) + 10 : 480;
    editing = { day, from: clock(from), to: clock(from + 45), course: courses[0]?.id || '', name: '', room: '' };
  }
  function keep() {
    if (!/^\d\d:\d\d$/.test(editing.from) || !/^\d\d:\d\d$/.test(editing.to) || minutes(editing.to) <= minutes(editing.from)) { bm.toast(tr('Az óra vége legyen később, mint az eleje.')); return; }
    if (editing.id) Object.assign(lessons().find((l) => l.id === editing.id), editing);
    else lessons().push({ ...editing, id: bm.newId() });
    day = editing.day;
    editing = null;
  }

  const form = (ui) => ui.box(
    ui.title(editing.id ? tr('Óra szerkesztése') : tr('Új óra: {1}', BetterMoodleI18n.lower(DAYS[editing.day]))),
    ui.select(editing.course, [...courses.map((c) => [c.id, c.name]), ['', tr('Más, nincs a Moodle-ban')]], (v) => { editing.course = v; }, { label: tr('Kurzus') }),
    editing.course ? null : ui.field(editing.name, (v) => { editing.name = v; }, { key: 'name', label: tr('Az óra neve'), max: 60 }),
    ui.row(ui.field(editing.from, (v) => { editing.from = v; }, { key: 'from', type: 'time', label: tr('Eleje') }), ui.field(editing.to, (v) => { editing.to = v; }, { key: 'to', type: 'time', label: tr('Vége') }), ui.field(editing.room, (v) => { editing.room = v; }, { key: 'room', label: tr('Terem'), max: 20 })),
    ui.select(String(editing.day), DAYS.slice(1, lastDay() + 1).map((d, i) => [String(i + 1), d]), (v) => { editing.day = Number(v); }, { label: tr('Nap') }),
    ui.row(ui.button(tr('Mentés'), keep, { kind: 'main' }), ui.button(tr('Mégse'), () => { editing = null; }), editing.id ? ui.button(tr('Törlés'), () => { bm.data.lessons = lessons().filter((l) => l.id !== editing.id); editing = null; }, { kind: 'danger', sure: tr('Tényleg törlöd?') }) : null));

  const line = (ui, l, edit) => {
    const on = day === today() && l === current();
    return ui.item(nameOf(l), {
      key: l.id, note: [on ? tr('Most, még {1} perc', minutes(l.to) - nowMinutes()) : '', l.room].filter(Boolean).join(', '), side: `${l.from}–${l.to}`, now: on, colour: on ? colourOf(l) : undefined, course: l.course || undefined, icon: 'clock',
      ...(edit ? { onClick: () => { editing = { ...l }; } } : l.course ? { url: `/course/view.php?id=${l.course}` } : {})
    });
  };

  const card = (edit) => (ui) => ui.stack(
    ui.segment(String(day), SHORT.slice(1, lastDay() + 1).map((d, i) => [String(i + 1), d]), (v) => { day = Number(v); editing = null; }, { label: tr('Nap') }),
    of(day).length ? ui.list(of(day).map((l) => line(ui, l, edit)))
      : editing ? null : lessons().length ? ui.text(tr('{1}: nincs órád.', DAYS[day])) : ui.empty(tr('Írd be egyszer az órarendedet, és itt mindig látod, mi jön.'), { art: 'hetirend', colour: BetterMoodlePlugins.colourOf({ id: 'hetirend' }) }),
    edit || !lessons().length ? (editing && edit ? form(ui) : ui.button(tr('Óra hozzáadása'), () => { add(); bm.openPanel(); }, { icon: 'plus', kind: of(day).length ? '' : 'main' })) : ui.row(ui.button(tr('Szerkesztés'), bm.openPanel, { small: true, icon: 'pencil' })));

  bm.show('dashboard', card(false));
  bm.show('panel', card(true));
  function side() {
    const [on, then] = [current(), next()];
    if (!on && !then) { bm.hide('sidebar'); return; }
    bm.show('sidebar', (ui) => ui.stack({ gap: 'small' },
      on ? ui.bar((nowMinutes() - minutes(on.from)) / (minutes(on.to) - minutes(on.from)), { label: nameOf(on), side: tr('{1} perc', minutes(on.to) - nowMinutes()), colour: colourOf(on) }) : null,
      then ? ui.text(`${on ? tr('Utána') : tr('Következik')}: ${nameOf(then)}, ${then.from}${then.room ? `, ${then.room}` : ''}`, { size: 'small' }) : null), { title: on ? tr('Most') : tr('Ma') });
  }
  bm.every(20, side);
  bm.on('data', side);
  courses = await bm.courses();
  bm.on('courses', async () => { courses = await bm.courses(); side(); });
  side();
  bm.command('ora', tr('Melyik órám jön?'), () => { const l = next(); bm.toast(l ? `${nameOf(l)}, ${l.from}` : tr('Ma már nincs több órád.')); }, tr('órarend terem'));
});

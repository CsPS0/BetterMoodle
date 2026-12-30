// BetterMoodle web app: the calendar. A phone has it as a tab of its own, a computer on its start page.
'use strict';

globalThis.BMCalendar = (() => {
  const { h, icon, iconButton, seg, part, list, quiet, waiting } = BMUi;
  const { tr, upper } = BetterMoodleI18n;
  const MONTH = 'core_calendar_get_calendar_monthly_view';
  const VIEW_KEY = 'bm.calendar';
  const VIEWS = [['month', tr('Hónap')], ['week', tr('Hét')], ['day', tr('Nap')]];

  // Days are kept as their noon, so that a night with 23 or 25 hours never leads to another day.
  const noon = (y, m, d) => new Date(y, m, d, 12);
  const today = () => { const now = new Date(); return noon(now.getFullYear(), now.getMonth(), now.getDate()); };
  const plus = (day, n) => noon(day.getFullYear(), day.getMonth(), day.getDate() + n);
  const same = (a, b) => a.getTime() === b.getTime();
  const seconds = (day) => day / 1000;
  const monday = (day) => plus(day, -((day.getDay() + 6) % 7));

  let chosen = null; // the day that the calendar stands at
  let view = VIEWS.some(([one]) => one === BMApp.store.get(VIEW_KEY)) ? BMApp.store.get(VIEW_KEY) : 'month';
  let trouble = null; // why something of what is shown is missing
  const at = () => chosen || today();
  const inMonth = (day) => day.getMonth() === at().getMonth() && day.getFullYear() === at().getFullYear();

  /** Whole weeks around the month. */
  function monthDays() {
    const first = noon(at().getFullYear(), at().getMonth(), 1);
    const start = monday(first);
    const weeks = Math.ceil((Math.round((first - start) / 86400000) + noon(first.getFullYear(), first.getMonth() + 1, 0).getDate()) / 7);
    return Array.from({ length: weeks * 7 }, (_, i) => plus(start, i));
  }
  const weekDays = (start = monday(at())) => Array.from({ length: 7 }, (_, i) => plus(start, i));
  /** The days whose events are shown. The small calendar of a phone has them only for its own month. */
  const shown = () => (!BMApp.wide || view === 'day' ? [at()] : view === 'week' ? weekDays() : monthDays());

  const question = (day) => BMApp.q.month(day.getFullYear(), day.getMonth() + 1);
  /** One day of each month that has what is on some days in a row. The time zone of this device can be another one than Moodle's, so the days beside them count too. */
  const monthsOf = (days) => [...new Map([plus(days[0], -1), ...days, plus(days[days.length - 1], 1)].map((day) => [`${day.getFullYear()} ${day.getMonth()}`, day])).values()];
  const known = (day) => BMApp.memory.peek(BMApi.keyOf(question(day)))?.answer;
  /** Whether everything on a day is known. Until then nothing says that there is nothing. */
  const isKnown = (day) => !BMApp.has(MONTH) || monthsOf([day]).every(known);
  /** What is on a day. Where the month is not known, at least the deadlines are. */
  function eventsOf(day, due) {
    if (BMApp.has(MONTH) && known(day)) return BMApi.onDay(monthsOf([day]).map(known), day).map((event) => BMApi.eventOf(event, BMUi.toText));
    return (due || []).filter((event) => BMDates.daysTo(event.time, seconds(day)) === 0);
  }
  /** Asks for the months of what is shown. */
  async function bring() {
    trouble = null;
    if (!BMApp.has(MONTH)) return;
    await Promise.all(monthsOf(shown()).map((day) => BMApp.ask(question(day)))).catch((err) => {
      if (err.auth) throw err;
      trouble = err;
    });
  }
  /** Goes to another day or view. The grid is there at once, its events when Moodle has answered. */
  async function turn(day, other = view) {
    if (other !== view) BMApp.store.set(VIEW_KEY, other);
    [chosen, view] = [day, other];
    const [here, asked] = [BMApp.here(), chosen];
    BMApp.redraw();
    BMApp.say(title());
    try {
      await bring();
      if (here() && chosen === asked) BMApp.redraw();
    } catch (err) {
      BMApp.failed(err);
    }
  }
  const isMonth = () => !BMApp.wide || view === 'month';
  /** What is shown: a month, a week or a day. */
  function title() {
    if (isMonth()) return upper(BMDates.month(at().getFullYear(), at().getMonth() + 1));
    return view === 'day' ? BMDates.wholeDay(seconds(at())) : weekName(weekDays()[0], weekDays()[6]);
  }
  function step(n) {
    const day = at();
    if (!isMonth()) return turn(plus(day, view === 'week' ? n * 7 : n));
    const first = noon(day.getFullYear(), day.getMonth() + n, 1);
    const now = today();
    return turn(first.getMonth() === now.getMonth() && first.getFullYear() === now.getFullYear() ? now : first);
  }

  const arrows = () => {
    const [before, after] = isMonth() ? [tr('Előző hónap'), tr('Következő hónap')] : [tr('Előző időszak'), tr('Következő időszak')];
    return [iconButton('left', before, () => step(-1), { id: 'cal-before' }), h('button', { id: 'cal-today', class: 'btn', type: 'button', onclick: () => turn(today()) }, tr('Ma')), iconButton('right', after, () => step(1), { id: 'cal-after' })];
  };
  const names = () => BetterMoodleI18n.weekdays('short').map((name, i) => h('small', { title: BetterMoodleI18n.weekdays('long')[i] }, name));
  /** `isAll`: nothing else is on that day. */
  const spoken = (day, events, isAll = true) => BMDates.longDay(seconds(day)) + (events.length ? tr(', {1} esemény', events.length) : isAll && isKnown(day) ? tr(', nincs esemény') : '');
  const missing = () => (trouble ? h('div', { class: 'old', role: 'status' }, icon('alert'), h('span', { class: 'grow' }, BMApi.wordsOf(trouble)), h('button', { class: 'btn', type: 'button', onclick: () => turn(at()) }, tr('Újra'))) : null);

  // ---------------------------------------------------------------- on a phone
  /** A day with a sign for each of the first three courses that have something on it. */
  function smallDay(day, events, { on, dim = false, out = false, isAll = !out, press }) {
    return h('button', { id: `day-${day.getMonth()}-${day.getDate()}`, class: `small-day${on ? ' is-picked' : ''}${dim ? ' is-past' : ''}${out ? ' is-out' : ''}`, type: 'button', 'aria-pressed': String(on), 'aria-label': spoken(day, events, isAll), onclick: press },
      h('b', { class: same(day, today()) ? 'is-today' : null }, String(day.getDate())), h('span', null, events.slice(0, 3).map((event) => BMParts.cover(event.courseid, event.course))));
  }
  function dayBelow(day, events) {
    const [name, date] = [BMDates.day(seconds(day)), BMDates.plainDay(seconds(day))];
    const body = events.length ? list(events.map(BMParts.dayRow)) : trouble ? missing() : isKnown(day) ? quiet(tr('Ezen a napon nincs esemény.')) : waiting();
    return BMApp.original ? part(BMDates.longDay(seconds(day)), null, body) : part(name, name.toLowerCase() === date.toLowerCase() ? null : date, body);
  }

  BMApp.page('calendar', {
    tab: true,
    narrow: true,
    live: true,
    offered: () => BMApp.has(MONTH),
    title: () => tr('Naptár'),
    forget() { chosen = trouble = null; },
    async load(where, show) {
      show({});
      await bring();
      return {};
    },
    draw() {
      return {
        title: tr('Naptár'),
        head: BMParts.band(tr('Naptár')),
        body: [
          h('div', { class: 'month-bar' }, h('h2', null, title()), arrows()),
          h('div', { class: 'small-month' }, names(), monthDays().map((day) => smallDay(day, inMonth(day) ? eventsOf(day) : [], { on: same(day, at()), out: !inMonth(day), press: () => turn(day) }))),
          dayBelow(at(), eventsOf(at()))
        ]
      };
    }
  });

  // ---------------------------------------------------------------- on a computer
  /** "2026. dec. 7–13." */
  function weekName(from, to) {
    const { language, locale } = BetterMoodleI18n;
    if (language !== 'hu') return new Intl.DateTimeFormat(locale, { year: 'numeric', month: 'short', day: 'numeric' }).formatRange(from, to);
    const short = new Intl.DateTimeFormat(locale, { month: 'short' });
    const [year, other] = [from.getFullYear(), to.getFullYear()];
    if (from.getMonth() === to.getMonth()) return `${year}. ${short.format(from)} ${from.getDate()}–${to.getDate()}.`;
    return `${year}. ${short.format(from)} ${from.getDate()}. – ${other === year ? '' : `${other}. `}${short.format(to)} ${to.getDate()}.`;
  }

  function event(one) {
    const time = BMDates.time(one.time);
    const paper = BMLook.paperOf(one.courseid);
    return h('a', { class: `event${paper ? '' : ' is-own'}`, ...BMParts.lead(one), style: { ...(paper && { '--paper': paper }), '--bar': BMLook.barOf(one.courseid) }, title: `${time} ${one.name}${one.course ? ` (${BMApp.nameOf(one.courseid, one.course)})` : ''}` }, h('span', null, one.name), h('small', null, time));
  }
  function monthGrid(due) {
    return h('div', { class: 'month' }, names(), monthDays().map((day) => {
      const events = eventsOf(day, due);
      const id = `${day.getMonth()}-${day.getDate()}`;
      return h('div', { class: `day${inMonth(day) ? '' : ' is-out'}` },
        h('button', { id: `day-${id}`, class: `day-num${same(day, today()) ? ' is-today' : ''}`, type: 'button', title: tr('Napi nézet megnyitása'), 'aria-label': spoken(day, events), onclick: () => turn(day, 'day') }, String(day.getDate())),
        events.slice(0, 3).map(event), events.length > 3 ? h('button', { id: `more-${id}`, class: 'day-more', type: 'button', onclick: () => turn(day, 'day') }, tr('+{1} további', events.length - 3)) : null);
    }));
  }
  const weekList = (due) => h('div', { class: 'week' }, weekDays().map((day) => {
    const events = eventsOf(day, due);
    return h('div', { class: `week-row${same(day, today()) ? ' is-today' : ''}` },
      h('button', { id: `day-${day.getMonth()}-${day.getDate()}`, class: 'week-day', type: 'button', title: tr('Napi nézet megnyitása'), onclick: () => turn(day, 'day') },
        h('b', null, upper(BetterMoodleI18n.date(day, { weekday: 'long' }))), h('span', null, BetterMoodleI18n.date(day, { month: 'short', day: 'numeric' }))),
      h('div', null, events.length ? events.map(BMParts.dayRow) : quiet(isKnown(day) ? tr('Nincs esemény') : trouble ? '' : tr('Betöltés…'))));
  }));

  /** The calendar of the start page. `due`: the deadlines, for a Moodle that does not tell its calendar. */
  function box(due) {
    const day = at();
    const events = view === 'day' ? eventsOf(day, due) : null;
    return h('section', { class: 'boxed', 'aria-label': tr('Naptár') },
      h('div', { class: 'cal-head' }, h('h2', null, title()), h('div', { class: 'cal-nav' }, arrows()), seg(tr('Naptár nézet'), VIEWS, view, (other) => turn(day, other))),
      missing(),
      view === 'month' ? monthGrid(due) : view === 'week' ? weekList(due) : events.length ? list(events.map(BMParts.dayRow)) : isKnown(day) ? quiet(tr('Ezen a napon nincs esemény vagy határidő.')) : trouble ? null : waiting());
  }

  return { box, bring, smallDay, names, weekDays, monday, plus, today, seconds };
})();

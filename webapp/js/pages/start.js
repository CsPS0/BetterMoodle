// BetterMoodle web app: the start page. A phone has the shelf and the deadlines by days, a computer the calendar with a column of deadlines.
'use strict';

{
  const { h, part, list, quiet } = BMUi;
  const { tr } = BetterMoodleI18n;
  const { cover } = BMParts;
  const SAME_KEY = 'bm.sameCovers';
  let picked = null; // the day of the two weeks that was tapped, in the original look

  // ---------------------------------------------------------------- courses
  function shelf(courses) {
    const books = courses.filter((c) => !c.past).sort((a, b) => b.favourite - a.favourite || b.lastaccess - a.lastaccess);
    return books.length ? h('nav', { class: 'shelf', 'aria-label': tr('Kurzusaim') }, books.map(({ id, title }) => {
      const count = BMApp.todoIn(id);
      return h('a', { class: 'book', href: `#/course/${id}`, title, 'aria-label': count ? tr('{1}, {2} teendő', BMApp.nameOf(id), count) : BMApp.nameOf(id) },
        cover(id, title, true), count ? h('span', { class: 'book-count', 'aria-hidden': 'true' }, tr('{1} teendő', count)) : null);
    })) : null;
  }

  /** Says once that some courses have the same picture. Another one can be chosen, or they stay so. */
  function sameCovers(courses) {
    if (BMApp.original) return null;
    const kept = BMApp.store.get(SAME_KEY);
    const accepted = Array.isArray(kept) ? kept : [];
    const groups = BetterMoodleCovers.twins(courses.filter((c) => !c.past).map(({ id, title }) => ({ id, title })), accepted);
    if (!groups.length) return null;
    const all = groups.flat();
    const [before, and, after] = tr('{1} és {2} borítóján ugyanaz a rajz van.', '\n', '\n').split('\n');
    const name = ({ id }) => h('b', null, BMApp.nameOf(id));
    const text = all.length === 2 ? [before, name(all[0]), and, name(all[1]), after]
      : groups.length === 1 ? tr('{1} kurzusod borítóján ugyanaz a rajz van.', all.length) : tr('{1} kurzusod borítóján olyan rajz van, ami egy másikon is.', all.length);
    return h('section', { class: 'same', 'aria-label': tr('Egyforma borítók') },
      h('span', { class: 'same-books', 'aria-hidden': 'true' }, all.slice(0, 4).map(({ id, title }) => cover(id, title))),
      h('p', null, text),
      h('div', { class: 'actions' },
        h('button', { class: 'btn', type: 'button', onclick: () => BMDialogs.covers(all) }, tr('Lecserélem')),
        h('button', { class: 'btn is-quiet', type: 'button', onclick: () => {
          BMApp.store.set(SAME_KEY, [...accepted, ...groups.map((group) => group.map(({ id }) => String(id)))].slice(-100));
          BMApp.redraw();
          BMApp.announce(tr('Rendben, maradnak. A Megjelenésben később is átállíthatod őket.'));
        } }, tr('Maradjon így'))));
  }

  // ---------------------------------------------------------------- deadlines
  const isLate = (event) => event.time < BMDates.now();
  /** [[number of the day from today, its events], …] */
  function byDay(events) {
    const days = new Map();
    for (const event of events) days.set(BMDates.daysTo(event.time), [...(days.get(BMDates.daysTo(event.time)) || []), event]);
    return [...days];
  }

  /** Where nothing is to come. When Moodle has not told all of them, there can be. */
  const nothing = (late, coming) => (coming.length || BMApp.moreDue ? null : quiet(late.length ? tr('Más határidőd nincs.') : tr('Nincs közelgő határidőd.')));

  /** On a phone: what is over, then today, tomorrow and the rest. */
  function deadlines(events) {
    const [late, coming] = [events.filter(isLate), events.filter((event) => !isLate(event))];
    const [today, tomorrow] = [0, 1].map((n) => coming.filter((event) => BMDates.daysTo(event.time) === n));
    const later = coming.filter((event) => BMDates.daysTo(event.time) > 1);
    const rows = (some) => list(some.map(BMParts.eventRow));
    return [
      late.length ? part(tr('Lejárt'), null, rows(late), { late: true }) : null,
      today.length ? part(tr('Ma'), BMDates.plainDay(today[0].time), rows(today)) : null,
      tomorrow.length ? part(tr('Holnap'), BMDates.plainDay(tomorrow[0].time), rows(tomorrow)) : null,
      later.length ? part(tr('Később'), null, rows(later)) : null,
      nothing(late, coming)
    ];
  }

  /** The original look of the phone: this week and the next with a bar for each deadline, then the deadlines by days. */
  function weeks(events, courses) {
    const { today, monday, plus, seconds } = BMCalendar;
    const days = [...BMCalendar.weekDays(monday(today())), ...BMCalendar.weekDays(plus(monday(today()), 7))];
    const on = (day) => events.filter((event) => BMDates.daysTo(event.time, seconds(day)) === 0);
    const grid = h('div', { class: 'weeks' }, BMCalendar.names(), days.map((day) => BMCalendar.smallDay(day, on(day), {
      on: picked === day.getTime(), dim: day < today(), isAll: false, press: () => { picked = picked === day.getTime() ? null : day.getTime(); BMApp.redraw(); }
    })));
    const rows = (some, day) => list(some.map((event) => BMParts.timeRow(event, day)));
    const chosen = days.find((day) => day.getTime() === picked);
    if (chosen) return [grid, part(BMDates.longDay(seconds(chosen)), null, on(chosen).length ? rows(on(chosen)) : quiet(tr('Erre a napra nincs határidő.')))];
    const [late, coming] = [events.filter(isLate), events.filter((event) => !isLate(event))];
    const recent = courses.filter((c) => !c.past && c.lastaccess).sort((a, b) => b.lastaccess - a.lastaccess).slice(0, 3);
    return [
      grid,
      late.length ? part(tr('Lejárt, még nincs kész'), null, rows(late, true), { late: true }) : null,
      byDay(coming).map(([, some]) => part(BMDates.longDay(some[0].time), null, rows(some))),
      nothing(late, coming),
      recent.length ? part(tr('Legutóbb megnyitott kurzusok'), null, list(recent.map(BMParts.courseRow))) : null
    ];
  }

  /** What waits for the user's grades. A long list would push the deadlines out of sight, so the rest of it is in Feladatok. */
  function toGrade(works, courses, row, level = 2) {
    if (BMApp.original) return null; // it has them only in Feladatok
    const waiting = BMTasks.waiting(works, BMDates.now(), new Set(courses.filter((c) => c.past).map(({ id }) => id)));
    if (!waiting.length) return null;
    const most = BMApp.wide ? 5 : 3;
    const shown = waiting.length > most + 1 ? waiting.slice(0, most) : waiting;
    const more = waiting.length - shown.length;
    return part(tr('Javításra vár'), waiting.length, list([shown.map(row), more ? h('a', { class: 'row row-more', href: '#/tasks', onclick: BMApp.anew('tasks') }, tr('és még {1} feladat', more)) : null]), { level });
  }

  /** On a computer: a narrow column, where the date stands under the name. The next one is the largest. Without anything to tell there is none. */
  function column(events, works, courses) {
    const row = (event, next = false) => {
      const { main, small, late } = BMDates.dueSide(event.time);
      return h('a', { class: `row${next ? ' is-next' : ''}`, ...BMParts.lead(event) }, cover(event.courseid, event.course),
        BMParts.words(event, h('span', { class: `due-when${late ? ' late' : ''}` }, h('b', null, main), small)));
    };
    const work = (task) => {
      const { a } = task;
      const { main, small } = BMTasks.sideOf(task, 'grading', BMDates.now());
      return h('a', { class: 'row', ...BMParts.toAssignment(a) }, cover(a.course, a.coursename),
        BMParts.words({ name: a.name, courseid: a.course, course: a.coursename }, h('span', { class: 'due-when to-grade' }, h('b', null, main), small.map((line, i) => [i ? ', ' : null, h('span', { class: 'keep' }, line)]))));
    };
    const all = BMApp.offers('tasks') ? h('a', { class: 'btn btn-block', href: '#/tasks', onclick: BMApp.anew('tasks') }, tr('Minden feladat')) : null;
    if (!events) { // Moodle does not tell them
      const waiting = toGrade(works, courses, work);
      return waiting && h('section', { class: 'due boxed', 'aria-label': tr('Javításra vár') }, waiting, all);
    }
    const [late, coming] = [events.filter(isLate), events.filter((event) => !isLate(event))];
    const count = (some, isLast) => `${some.length}${isLast && BMApp.moreDue ? '+' : ''}`;
    return h('section', { class: 'due boxed', 'aria-label': tr('Határidők') }, h('h2', null, tr('Határidők')),
      toGrade(works, courses, work, 3),
      late.length ? part(tr('Lejárt, még nincs kész'), count(late, !coming.length), list(late.map((event) => row(event))), { late: true, level: 3 }) : null,
      coming.length ? part(tr('Közelgő'), count(coming, true), list(coming.map((event, i) => row(event, i === 0 && !BMApp.original))), { level: 3 }) : null,
      nothing(late, coming), all);
  }

  BMApp.page('', {
    tab: true,
    live: true,
    title: () => (BMApp.wide ? tr('Irányítópult') : tr('Kezdőlap')),
    forget() { picked = null; },
    async load(where, show, fresh) {
      let late = null;
      const due = BMApp.events().catch((err) => { // one thing in the school's Moodle that cannot say when it is due must not take everything away
        if (err.auth || err.onSite || err.network) throw err;
        late = { err, why: tr('A határidőket most nem sikerült lekérdezni.') };
        return null;
      });
      const [events, courses] = await Promise.all([due, BMApp.courses(), BMApp.wide ? BMCalendar.bring() : null]);
      let [works, from] = [[], undefined];
      const asked = BMApp.original || !BMApp.offers('tasks') ? null
        : BMApp.tasks.load({ force: fresh, toGrade: true }, (some, at) => { if (some.length) [works, from] = [some, at]; }); // some hours old they are there at once
      const answers = { events, courses, works, late, at: from };
      show(answers); // everybody comes for the deadlines, so they do not wait for what is to be graded, nor for a look at what is late
      const [left, graded] = await Promise.all([events && BMApp.sift(), asked?.catch((err) => {
        if (err.auth) throw err;
        return null; // whether there is anything to grade is not known, and most people do not
      })]);
      const { tasks = works, trouble, at } = graded || {};
      if (!trouble && JSON.stringify([left, tasks]) === JSON.stringify([events, works])) return answers;
      return { ...answers, events: left, works: tasks, late: late || BMParts.late(trouble, at) };
    },
    draw({ events, courses, works }) {
      const same = sameCovers(courses);
      if (BMApp.wide) {
        const side = column(events, works, courses);
        return { title: tr('Irányítópult'), head: BMParts.pageHead('home', tr('Irányítópult')), body: [same, h('div', { class: `dash${side ? '' : ' is-alone'}` }, BMCalendar.box(events), side)] };
      }
      const { firstname } = BMApp.session;
      return {
        title: tr('Kezdőlap'),
        head: BMParts.band(firstname ? tr('Szia, {1}!', firstname) : tr('Szia!'), h('span', { class: 'band-end' }, BMApp.refreshButton(), BMApp.bell()), BMApp.original ? null : shelf(courses)),
        body: [same, toGrade(works, courses, (task) => BMParts.taskRow(task, 'grading', BMDates.now())), BMApp.original ? weeks(events || [], courses) : events ? deadlines(events) : null]
      };
    }
  });
}

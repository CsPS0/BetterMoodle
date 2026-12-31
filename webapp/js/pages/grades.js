// BetterMoodle web app: the grades. A phone has the list of the courses, and each course has its own; a computer shows both side by side.
'use strict';

{
  const { h, icon, list, empty, toText, waiting } = BMUi;
  const { tr } = BetterMoodleI18n;
  const TOTALS = 'gradereport_overview_get_course_grades';
  const GRADES = 'gradereport_user_get_grade_items';
  let picked = null; // the course whose grades stand beside the list
  let beside = null; // { id, grades, wrong }

  const total = ({ name, grade, percentage }) => h('span', { class: 'total' }, h('b', null, grade), h('span', null, [name, percentage].filter(Boolean).join(', ')));
  const row = ({ name, grade, range, feedback }) => h('div', { class: 'mark-row' },
    h('span', { class: 'grow' }, name, grade && range ? h('small', null, tr('Adható: {1}', range)) : null, feedback ? h('small', { class: 'text' }, feedback) : null),
    grade ? h('b', null, grade) : h('span', { class: 'row-meta' }, tr('Még nincs jegy')));
  const none = () => empty('chart', tr('Még nincs jegyed'), tr('Az értékelt feladatok itt jelennek meg.'));

  /** The grades of one course, on its own page. */
  BMParts.gradeList = ({ total: all, rows }) => (all || rows.some((one) => one.grade)
    ? [all ? h('div', { class: 'card pad total-card' }, total(all)) : null, h('div', { class: 'list marks' }, rows.map(row))] : none());

  async function look(id) {
    beside = { id, grades: null, wrong: null };
    const mine = beside;
    try {
      mine.grades = BMApi.gradesOf(await BMApp.ask(BMApp.q.grades(id)), toText);
    } catch (err) {
      if (err.auth) throw err;
      mine.wrong = err;
    }
    return mine === beside;
  }
  async function pick(id) {
    picked = id;
    const here = BMApp.here();
    const asked = look(id);
    BMApp.redraw();
    try {
      if (await asked && here()) BMApp.redraw();
    } catch (err) {
      BMApp.failed(err);
    }
  }

  function course({ id, title }, totals) {
    const grade = totals.get(id);
    const { wide } = BMApp;
    const inside = [BMParts.cover(id), h('span', { class: 'row-main' }, h('span', { class: 'row-title two-lines' }, BMApp.nameOf(id))),
      grade ? h('b', { class: 'grade-num' }, grade) : h('span', { class: 'row-meta' }, tr('Még nincs jegy')), icon('right', 'icon-dim')];
    return h('a', { id: `grades-${id}`, class: 'row', href: `#/course/${id}/grades`, title, 'aria-current': wide && id === picked ? 'true' : null, onclick: (event) => {
      if (!wide || event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      pick(id);
    } }, inside);
  }
  function side() {
    const { id, grades, wrong } = beside;
    return h('section', { class: 'look-in is-grades', 'aria-label': BMApp.nameOf(id) },
      h('div', { class: 'look-in-top' }, BMParts.cover(id), h('div', null, h('h2', null, BMApp.nameOf(id)), grades?.total ? total(grades.total) : null)),
      wrong ? h('p', { class: 'pad' }, BMApi.wordsOf(wrong)) : !grades ? waiting() : grades.total || grades.rows.some((one) => one.grade) ? grades.rows.map(row) : none());
  }

  BMApp.page('grades', {
    live: true,
    offered: () => BMApp.has(TOTALS, GRADES),
    title: () => tr('Jegyek'),
    parent: () => '#/profile',
    forget() { picked = beside = null; },
    async load() {
      const [courses, answer] = await Promise.all([BMApp.courses(), BMApp.ask(BMApp.q.gradeTotals())]);
      const totals = BMApi.totalsOf(answer, toText);
      const now = BMApp.byName(courses.filter((one) => !one.past || totals.has(one.id))).sort((a, b) => a.past - b.past);
      if (BMApp.wide && now.length) {
        if (!now.some(({ id }) => id === picked)) picked = (now.find(({ id }) => totals.has(id)) || now[0]).id;
        await look(picked);
      }
      return { courses: now, totals };
    },
    draw({ courses, totals }) {
      const { wide } = BMApp;
      const rows = courses.length ? h('div', { class: 'list grades' }, courses.map((one) => course(one, totals))) : empty('chart', tr('Még nincs jegyed'), tr('Az értékelt kurzusok itt jelennek meg.'));
      if (wide && courses.length && !beside) pick(picked ?? courses[0].id); // the window has just become this wide
      return {
        title: tr('Jegyek'),
        head: wide ? BMParts.pageHead('chart', tr('Jegyek')) : null,
        body: wide && beside ? h('div', { class: 'desk' }, rows, side()) : rows
      };
    }
  });
}

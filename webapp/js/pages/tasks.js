// BetterMoodle web app: every assignment of every course in one list: what is late, what comes, and what is done.
// A computer shows the one that was picked beside the list.
'use strict';

{
  const { h, fill, icon, find, seg, part, list, empty } = BMUi;
  const { tr, lower } = BetterMoodleI18n;
  const T = BMTasks;

  // What the user looks for, and what stands beside the list: also for when they come back from an assignment.
  let sought = '';
  let filter = 'all';
  let picked = 0; // the id of an assignment

  // These stay in the page while it is drawn again, so that nobody loses their place in a long description.
  const rows = h('div');
  const pane = h('section', { class: 'look-in', 'aria-label': tr('A kiválasztott feladat') });
  const desk = h('div', { class: 'desk' }, rows, pane);

  const FILTERS = [['all', tr('Mind'), () => true], ['open', tr('Teendő'), T.isOpen], ['past', tr('Korábbi'), (task, now) => T.partOf(task, now) === 'past']];

  /** The list, or what the user looks for: by the name of the assignment or of its course, also by the short ones. */
  function found(tasks) {
    const now = BMDates.now();
    const wanted = sought.trim().toLowerCase();
    const has = FILTERS.find(([key]) => key === filter)[2];
    const fits = ({ a }) => [a.name, BetterMoodleNames.say(a.name), a.coursename, BMApp.nameOf(a.course, a.coursename)].join('\n').toLowerCase().includes(wanted);
    const some = tasks.filter((task) => has(task, now) && fits(task));
    if (some.length) return T.parts(some, now).map(({ key, title, tasks: these }) => part(title, these.length, list(these.map((task) => row(task, key, now))), { late: key === 'late' }));
    if (wanted) return empty('search', tr('Nincs ilyen feladat'), tr('Próbáld a feladat vagy a kurzus nevének egy másik részletével.'));
    return empty('assign', filter === 'open' ? tr('Nincs teendőd') : tr('Még nincs korábbi feladatod'));
  }

  function row(task, key, now) {
    const { a } = task;
    // A plain click shows it beside the list. On the one that is shown already it opens the assignment.
    return BMParts.taskRow(task, key, now, { id: `task-${a.id}`, ...(BMApp.wide && { 'aria-current': a.id === picked ? 'true' : null, onclick: (event) => {
      if (a.id === picked || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      pick(task);
    } }) });
  }

  /** What to begin with: what waits longest for a grade, or what is due next. */
  function next(tasks) {
    const open = T.parts(tasks, BMDates.now()).filter(({ key }) => key !== 'past');
    return (open.find(({ key }) => key === 'grading') || open.find(({ key }) => key === 'coming') || open[0])?.tasks[0];
  }
  async function pick(task) {
    const { a } = task;
    picked = a.id;
    pane.scrollTop = 0;
    BMApp.redraw();
    BMParts.seen({ modname: 'assign', instance: a.id });
    // What is done hardly changes, so the list can be some hours old there. Whoever looks at it wants to know how it is now.
    const here = BMApp.here();
    try {
      const { state } = await BMApp.tasks.one(a);
      if (!here() || !state || JSON.stringify(state) === JSON.stringify(task.state)) return;
      Object.assign(task, T.taskOf(a, state));
      BMApp.redraw();
    } catch (err) {
      BMApp.failed(err);
    }
  }

  const chips = (files) => (files?.length ? h('div', { class: 'chips' }, files.map((file) => BMParts.downloadButton(file, file.filename, { more: 'chip' }) || h('span', { class: 'chip' }, icon('file'), h('span', null, file.filename)))) : null);
  const muted = (text) => h('p', { class: 'muted' }, text);

  function beside(task) {
    if (!task) return h('div', { class: 'state' }, h('b', null, tr('Válassz egy feladatot')), h('p', null, tr('Itt jelenik meg a leírása, a fájljai és a beadásod állapota.')));
    const { a, state, work, due } = task;
    const now = BMDates.now();
    const { text, tone } = T.standing(task, now);
    const left = due > now && work !== 'handedIn' && work !== 'graded' ? lower(tr('Még {1}', BMDates.span(due - now))) : '';
    const open = (more) => h('a', { class: `btn${more}`, ...BMParts.toAssignment(a) }, tr('Feladat megnyitása'));
    const intro = BMRich.show(a.intro, `intro-${a.id}`);
    const [answer, remarks] = [BMRich.show(state?.text, `answer-${a.id}`), (state?.feedback || []).map((html, i) => BMRich.show(html, `remark-${a.id}-${i}`))];
    return [
      h('div', { class: 'look-in-top' }, BMParts.cover(a.course, a.coursename), h('div', null,
        h('h2', null, a.name), h('span', { class: 'muted' }, BMApp.nameOf(a.course, a.coursename)),
        h('span', { class: 'num' }, due ? `${BMDates.wholeDay(due)} ${BMDates.time(due)}` : tr('Nincs határidő'), left ? [', ', h('span', { class: 'keep' }, left)] : null),
        h('span', { class: tone && `is-${tone}` }, text),
        // Moodle has a page of the works, where each of them opens and gets its grade.
        h('div', { class: 'actions' }, state?.grading ? [h('a', { class: 'btn btn-primary', ...BMParts.out(BMParts.worksOf(a)) }, icon('external'), tr('Leadott munkák')), open('')] : open(' btn-primary')))),
      h('div', { class: 'look-in-rest' },
        h('h3', null, tr('Leírás')), intro || (a.introattachments?.length ? null : muted(state?.grading ? tr('Ennek a feladatnak nincs leírása.') : tr('A tanárod nem írt leírást.'))), chips(a.introattachments),
        state?.own && (!T.isOffline(a) || state.files.length) ? [h('h3', null, tr('Beadásom')), answer, chips(state.files), answer || state.files.length ? null : muted(tr('Még nem adtál be semmit.'))] : null,
        state?.grade || remarks.length || state?.feedbackFiles.length ? [h('h3', null, tr('Értékelés')), state.grade ? h('b', { class: 'grade-num' }, state.grade) : null, remarks, chips(state.feedbackFiles)] : null)
    ];
  }

  BMApp.page('tasks', {
    tab: true,
    live: true,
    offered: () => BMApp.has('mod_assign_get_assignments', 'mod_assign_get_submission_status'),
    title: () => tr('Feladatok'),
    forget() {
      [sought, filter, picked] = ['', 'all', 0];
      fill(rows);
      fill(pane);
    },
    async load(where, show, fresh) {
      const { tasks, trouble, at } = await BMApp.tasks.load({ force: fresh }, (some, from) => show({ tasks: some, at: from }));
      return { tasks, late: BMParts.late(trouble, at) };
    },
    draw({ tasks }) {
      const { wide, original } = BMApp;
      const now = BMDates.now();
      const title = tr('Feladatok');
      const choices = FILTERS.map(([key, text, has]) => {
        const count = tasks.filter((task) => has(task, now)).length;
        return [key, wide && !original ? `${text} ${count}` : `${text} (${count})`];
      });
      const place = wide ? rows : h('div', { class: 'below' });
      const show = () => fill(place, found(tasks));
      const tools = tasks.length ? [
        find('find-task', wide ? tr('Feladat vagy kurzus') : tr('Feladat vagy kurzus keresése'), sought, (text) => { sought = text; show(); }),
        seg(tr('Szűrés'), choices, filter, (key) => { filter = key; show(); })
      ] : null;
      const nothing = tasks.length ? null : empty('assign', tr('Még nincs feladatod'), tr('Ha egy tanárod feladatot ad ki valamelyik kurzusodban, itt jelenik meg.'));
      if (!nothing) {
        if (wide && !tasks.some(({ a }) => a.id === picked)) picked = filter === 'past' || sought ? 0 : next(tasks)?.a.id || 0;
        show();
      }
      if (!wide) return { title, head: BMParts.band(title, BMApp.refreshButton()), body: nothing || [h('div', { class: 'tools' }, tools), place] };
      fill(pane, beside(tasks.find(({ a }) => a.id === picked)));
      const refresh = h('button', { id: 'refresh', class: 'btn shrinks', type: 'button', title: tr('Frissítés'), onclick: BMApp.refresh }, icon('refresh'), h('span', null, tr('Frissítés')));
      return { title, head: BMParts.pageHead('assign', title, tools, refresh), body: nothing || desk };
    }
  });
}

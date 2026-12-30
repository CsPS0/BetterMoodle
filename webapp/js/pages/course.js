// BetterMoodle web app: a course, with what is in it and the user's grades.
'use strict';

{
  const { h, fill, icon, moduleIcon, toText, safeHref, find, seg, list, quiet, waiting, empty } = BMUi;
  const { tr } = BetterMoodleI18n;
  const { sectionsOf } = BMApi;
  const TICK = 'core_completion_update_activity_completion_status_manually';
  const GRADES = 'gradereport_user_get_grade_items';

  // What the user has set on each course, also for when they come back to it: { sought, kind, closed: sections, open: folders }
  const kept = new Map();
  const stateOf = (id) => {
    if (!kept.has(id)) kept.set(id, { sought: '', kind: '', closed: new Set(), open: new Set() });
    return kept.get(id);
  };
  const ticks = new Map(); // activities that are on their way to being marked → whether they will be done

  // ---------------------------------------------------------------- what is in a course
  // A section or an activity that is still closed to the user. Moodle says what opens it, and of a section also what it is about.
  const isLocked = (thing) => thing.uservisible === false;
  const whyLocked = (thing) => toText(thing.availabilityinfo) || tr('Jelenleg nem elérhető');
  // What a teacher keeps off the course page comes too, because whoever has the link may open it. It is only listed for those who may see
  // what is hidden: Moodle tells them about `availability`.
  const isListed = (m) => m.visibleoncoursepage !== 0 || 'availability' in m;
  const shownIn = (section) => (section.modules || []).filter((m) => (m.visible !== 0 || m.uservisible) && isListed(m));
  const filesOf = (m) => (m.contents || []).filter((one) => one.type === 'file');
  const isPlayable = (m) => m.modname === 'resource' && filesOf(m).length === 1 && BMVideo.isPlayable(filesOf(m)[0]) && BMApp.session.downloadfiles;

  const KINDS = [['', tr('Minden')], ['video', tr('Videók')], ['file', tr('Fájlok')], ['assign', tr('Feladatok')], ['folder', tr('Mappák')], ['link', tr('Linkek')]];
  const kindOf = (m) => (m.modname === 'supervideo' || isPlayable(m) ? 'video' : { resource: 'file', assign: 'assign', folder: 'folder', url: 'link' }[m.modname] || 'other');
  /** All activities, also those in sections that are inside a section. */
  const activitiesIn = (section) => shownIn(section).flatMap((m) => (m.section ? activitiesIn(m.section) : m.modname === 'label' ? [] : [m]));

  // ---------------------------------------------------------------- marking as done
  const isDone = (m) => ticks.get(m.id) ?? [1, 2].includes(m.completiondata?.state);
  async function toggle(m) {
    if (ticks.has(m.id)) return; // it is on its way
    const [done, { memory }] = [!isDone(m), BMApp];
    ticks.set(m.id, done);
    BMApp.redraw();
    try {
      const { status, warnings } = await BMApp.client.call(TICK, { cmid: m.id, completed: done });
      if (status === false) throw new BMApi.MoodleError('notsaved', toText(warnings?.[0]?.message) || tr('Ez most nem sikerült. Próbáld újra.'));
      m.completiondata.state = Number(done);
      memory.expire('core_course_get_contents');
      memory.expire('core_enrol_get_users_courses'); // how far the course is
    } catch (err) {
      BMApp.failed(err);
    } finally {
      ticks.delete(m.id);
      BMApp.redraw();
    }
  }
  /** What marks itself is only shown. The rest is a button, as in Moodle. */
  function mark(m, name) {
    if (!m.completion || !m.completiondata || m.completiondata.istrackeduser === false) return null;
    const done = isDone(m);
    if (m.completion !== 1 || !BMApp.has(TICK)) return done ? h('span', { class: 'done', role: 'img', title: tr('Teljesítve'), 'aria-label': tr('Teljesítve') }, icon('check')) : null;
    const label = done ? tr('Kész. Visszavonás: {1}', name) : tr('Megjelölés késznek: {1}', name);
    const press = (event) => { event.preventDefault(); toggle(m); }; // on a folder it must not unfold it
    return h('button', { id: `tick-${m.id}`, class: `${BMApp.wide ? 'done-btn' : 'tick'}${done ? ' is-done' : ''}`, type: 'button', title: label, 'aria-label': label, onclick: press },
      BMApp.wide ? (done ? tr('Kész') : tr('Megjelölés készként')) : icon(done ? 'check' : 'todo'));
  }

  // ---------------------------------------------------------------- activities
  function activity(courseid, m) {
    const { wide } = BMApp;
    const [name, files, locked] = [toText(m.name), filesOf(m), isLocked(m)];
    const lines = (m.dates || []).map((date) => `${toText(date.label).replace(/:$/, '')}: ${BMDates.full(date.timestamp)}`);
    if (locked) lines.push(whyLocked(m));

    /** `way`: attributes of the link or button that the whole row answers to. `end`: what stands at the right end of a phone's row. */
    function row({ way = null, end = '', more = null, outside = false, pic = moduleIcon(m.modname) }) {
      const title = h(way ? (way.href ? 'a' : 'button') : 'span', { ...(way && !way.href && { type: 'button' }), ...way, class: `row-title two-lines${way ? ' row-link' : ''}`, title: name }, name, wide && outside ? icon('external') : null);
      const tail = more || (wide || !end ? null : h('span', { class: 'act-end' }, icon(end, 'icon-dim')));
      return h('div', { class: `row act${locked ? ' is-locked' : ''}` }, h('span', { class: 'row-icon' }, icon(locked ? 'lock' : pic)),
        h('span', { class: 'row-main' }, title, lines.length ? h('span', { class: 'row-meta num' }, lines.map((line) => h('span', null, line))) : null), wide ? [tail, mark(m, name)] : [mark(m, name), tail]);
    }
    if (locked) return row({});

    const page = BMParts.pageOf(m.modname);
    const inside = (to) => row({ way: { href: `#/${to}/${courseid}/${m.id}` }, end: 'right', pic: to === 'video' ? 'video' : undefined });
    if (isPlayable(m)) return inside('video');
    if (m.modname === 'resource' && files.length === 1 && BMApp.session.downloadfiles) {
      lines.push(BMUi.fileSize(files[0].filesize));
      const button = BMParts.downloadButton(files[0], wide ? tr('Letöltés') : '', { more: 'row-link', then: () => BMParts.seen(m) });
      return row({ more: wide ? button : h('span', { class: 'act-end' }, button) });
    }
    if (m.modname === 'folder' && files.length) {
      const { open } = stateOf(courseid);
      lines.push(tr('{1} fájl', files.length));
      return h('details', { class: 'folder', open: open.has(m.id), ontoggle: ({ currentTarget }) => {
        if (currentTarget.open === open.has(m.id)) return;
        if (currentTarget.open) {
          open.add(m.id);
          BMParts.seen(m);
        } else open.delete(m.id);
      } }, h('summary', { id: `folder-${m.id}` }, row({ more: h('span', { class: 'act-end' }, icon('down', 'icon-dim')) })), h('div', { class: 'files' }, BMParts.fileList(files)));
    }
    if (page) return inside(page);
    const target = m.modname === 'url' && safeHref(m.contents?.[0]?.fileurl);
    if (!target) lines.push(tr('A Moodle weboldalán nyílik meg'));
    const href = target || safeHref(m.url);
    return href ? row({ way: { ...BMParts.out(href), onclick: () => BMParts.seen(m) }, end: 'external', outside: true }) : row({});
  }

  function entry(courseid, m, fits) {
    if (m.section) return section(courseid, m.section, fits);
    if (m.modname === 'label') return fits ? null : h('div', { class: 'section-text' }, BMRich.show(m.description || m.name, `label-${m.id}`));
    if (fits && !fits(m)) return null;
    const text = isLocked(m) ? null : BMRich.show(m.description, `about-${m.id}`);
    return [activity(courseid, m), text ? h('div', { class: 'act-text' }, text) : null];
  }
  /** `fits`: only activities that fit what the user looks for, and nothing around them. */
  function section(courseid, one, fits) {
    const { closed } = stateOf(courseid);
    const [name, locked] = [toText(one.name) || tr('Névtelen szakasz'), isLocked(one)];
    const summary = fits ? null : BMRich.show(one.summary, `summary-${one.id}`);
    const rows = shownIn(one).map((m) => entry(courseid, m, fits)).flat(Infinity).filter(Boolean);
    if (!rows.length && (fits || (!summary && !locked && !toText(one.name)))) return null;
    return h('details', { class: 'section', open: Boolean(fits) || locked || !closed.has(one.id), ontoggle: ({ currentTarget }) => {
      if (fits || locked) return;
      if (currentTarget.open) closed.delete(one.id);
      else closed.add(one.id);
    } }, h('summary', { id: `section-${one.id}` }, h('span', { class: 'section-name', title: name }, name), locked ? icon('lock', 'icon-dim') : null),
      h('div', { class: 'list' }, locked ? h('p', { class: 'section-text is-locked' }, whyLocked(one)) : null, summary ? h('div', { class: 'section-text' }, summary) : null, rows));
  }

  function material(id, sections) {
    const state = stateOf(id);
    const all = sections.flatMap(activitiesIn);
    if (!sections.some((one) => shownIn(one).length || toText(one.summary) || isLocked(one))) return empty('book', tr('Ez a kurzus még üres'), tr('Amit a tanár feltölt, itt jelenik meg.'));
    const kinds = KINDS.filter(([kind]) => !kind || all.some((m) => kindOf(m) === kind));
    if (!kinds.some(([kind]) => kind === state.kind)) state.kind = '';
    const below = h('div', { class: 'below' });
    function show() {
      const wanted = state.sought.trim().toLowerCase();
      const kind = BMApp.wide ? state.kind : '';
      const fits = wanted || kind ? (m) => (!kind || kindOf(m) === kind) && `${toText(m.name)} ${BetterMoodleNames.say(toText(m.name))}`.toLowerCase().includes(wanted) : null;
      const found = sections.map((one) => section(id, one, fits)).filter(Boolean);
      fill(below, found.length ? found : quiet(tr('Nincs találat.')));
    }
    show();
    const hint = BMApp.wide ? tr('Keresés a tananyagok között') : tr('Keresés a kurzusban');
    return [
      BMApp.wide || all.length > 12 || state.sought ? h('div', { class: 'tools' }, find('find-activity', hint, state.sought, (text) => { state.sought = text; show(); }),
        BMApp.wide && kinds.length > 2 ? seg(tr('Szűrés'), kinds, state.kind, (kind) => { state.kind = kind; show(); }) : null) : null,
      below
    ];
  }

  // ---------------------------------------------------------------- the page
  const halves = (id, half) => h('nav', { class: 'halves', 'aria-label': tr('Kurzus') }, [['', tr('Tananyag')], ['grades', tr('Jegyek')]].map(([one, text]) => {
    const href = `#/course/${id}${one && `/${one}`}`;
    return h('a', { class: one === half ? 'is-on' : null, href, 'aria-current': one === half ? 'page' : null, onclick: (event) => {
      if (event.ctrlKey || event.metaKey || event.shiftKey) return;
      event.preventDefault();
      BMApp.turnTo(href);
    } }, text);
  }));
  const foldAll = (id, sections, close) => {
    const every = (some) => some.flatMap((one) => [one.id, ...every(shownIn(one).map((m) => m.section).filter(Boolean))]);
    stateOf(id).closed = new Set(close ? every(sections) : []);
    BMApp.redraw();
  };

  BMApp.page('course', {
    needs: 1,
    course: true,
    title: ([id]) => BMApp.nameOf(id) || tr('Kurzus'),
    forget() { kept.clear(); ticks.clear(); },
    async load([id, half], show) {
      const grades = half === 'grades' && BMApp.has(GRADES);
      const asked = BMApp.ask(grades ? BMApp.q.grades(id) : BMApp.q.contents(id));
      asked.catch(() => {}); // it is waited for below
      const course = (await BMApp.courses().catch(() => [])).find((one) => one.id === id);
      show({ course });
      const answer = await asked;
      return grades ? { course, grades: BMApi.gradesOf(answer, toText) } : { course, sections: sectionsOf(answer || []) };
    },
    draw({ course, sections, grades }, [id, half]) {
      const [title, { wide }] = [BMApp.nameOf(id) || tr('Kurzus'), BMApp];
      const below = BMApp.has(GRADES) ? halves(id, half === 'grades' ? 'grades' : '') : null;
      const rename = course ? BMParts.renameButton(id) : null;
      const fold = (pic, text, close) => h('button', { id: `fold-${pic}`, class: 'btn shrinks', type: 'button', title: text, onclick: () => foldAll(id, sections, close) }, icon(pic), h('span', null, text));
      return {
        title,
        bar: { cover: BMParts.cover(id), after: rename, below },
        head: wide ? BMParts.bookHead({ course: id, back: ['#/', tr('Irányítópult')], title, rename, below, after: sections?.length > 1 ? [fold('down', tr('Összes kinyitása'), false), fold('up', tr('Összes becsukása'), true)] : null }) : null,
        body: grades ? BMParts.gradeList(grades) : sections ? material(id, sections) : waiting()
      };
    }
  });
}

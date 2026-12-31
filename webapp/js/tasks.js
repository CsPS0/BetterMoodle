// BetterMoodle web app: assignments. Where the user stands with each of them, what of it a list shows, and how to ask Moodle for all of them.
// The same rules as in the Android app (core/Tasks.kt and data/TaskLoader.kt); the extension sorts them the same way (content/tasks.js).
'use strict';

globalThis.BMTasks = (() => {
  const { tr, lower, compare } = BetterMoodleI18n;
  const { answerOf, inOverview, isBlank, keyOf, deadlinesOf, oldDay, isExtension, FRESH, SETTLED } = BMApi;
  const DAY = 86400;
  const MINUTE = 60000;

  // ---------------------------------------------------------------- what Moodle's answers say
  /** All assignments in Moodle's answer, each with its course. `text` makes plain text of what Moodle wrote. */
  const listOf = (answer, text = String) => (answer?.courses || []).flatMap((course) => (course.assignments || []).map((a) => (
    { ...a, name: text(a.name || ''), course: course.id, coursename: text(course.fullname || '') })));

  const isOffline = (a) => Boolean(a.nosubmissions); // nothing can be handed in on Moodle, such as work done on paper
  /** Whether its works get a grade at all. Below zero is a scale. */
  const givesGrade = (a) => Number(a.grade ?? 100) !== 0;

  /** The grade by itself. Up to Moodle 3.11 the whole table of a rubric or a marking guide stands before it. */
  const gradeIn = (html) => (/class="[^"]*\badvancedgrade\b/.test(html) ? html.slice(html.lastIndexOf('</div>') + 6) : html);

  /**
   * How the user stands with an assignment: `own` when they can hand it in, `grading` when they grade it.
   * Somebody can teach one course and learn in another, so each assignment says it for itself.
   */
  function readOf(a, answer, text = String) {
    const last = answer.lastattempt || {};
    const { submission, files, text: words } = answerOf(a, answer);
    const status = submission?.status || ('lastattempt' in answer ? 'new' : ''); // without an attempt to report on, the user is not a student here
    const sums = answer.gradingsummary;
    const remarks = answer.feedback?.plugins || [];
    return {
      status, own: status !== '', graded: ['graded', 'released'].includes(last.gradingstatus), extension: last.extensionduedate || 0, canedit: Boolean(last.canedit), locked: Boolean(last.locked),
      submission, files, text: words, grade: text(gradeIn(answer.feedback?.gradefordisplay || '')),
      feedback: remarks.flatMap((one) => one.editorfields || []).map((field) => field.text || '').filter((html) => !isBlank(html)),
      feedbackFiles: remarks.flatMap((one) => one.fileareas || []).flatMap((area) => area.files || []),
      grading: sums ? { submitted: Number(sums.submissionssubmittedcount) || 0, total: Number(sums.participantcount) || 0, waiting: Number(sums.submissionsneedgradingcount) || 0 } : null
    };
  }

  /**
   * unknown   Moodle did not answer
   * grading   others hand it in, and the user grades it
   * none      neither: the user only looks at the course, or is in none of its separate groups
   */
  function workOf(a, state) {
    if (!state) return 'unknown';
    if (state.grading) return 'grading';
    if (!state.own) return 'none';
    if (state.graded) return 'graded';
    if (state.status === 'submitted') return 'handedIn';
    if (isOffline(a)) return 'offline';
    return ['draft', 'reopened'].includes(state.status) ? state.status : 'todo';
  }
  /** Whoever got more time has a day of their own. The teacher can have put it off for everybody since then, so the later one counts. */
  const taskOf = (a, state) => ({ a, state, work: workOf(a, state), due: Math.max(state?.extension || 0, a.duedate || 0), waiting: state?.grading?.waiting || 0 });

  // ---------------------------------------------------------------- the parts of the list
  const TITLES = { grading: tr('Javításra vár'), late: tr('Lejárt, még nincs kész'), coming: tr('Közelgő'), undated: tr('Határidő nélkül'), later: tr('Később nyílik meg'), past: tr('Kész és korábbi') };
  const isToDo = ({ work }) => ['todo', 'draft', 'reopened'].includes(work);
  const isClosed = ({ a, state }, now) => a.cutoffdate > 0 && a.cutoffdate < now && (state?.extension || 0) < now;

  function partOf(task, now) {
    const { a, work, due, waiting } = task;
    if (waiting) return 'grading';
    if (work === 'handedIn' || work === 'graded' || isClosed(task, now)) return 'past';
    if (a.allowsubmissionsfromdate > now) return 'later';
    if (!due) return 'undated';
    if (due >= now) return 'coming';
    return isToDo(task) ? 'late' : 'past'; // with nothing to hand in, or an unknown state, nothing can be said to be missing
  }
  /** Whether the user has something to do with it: hand it in, or grade it. Whoever grades waits for the rest. */
  const isOpen = (task, now) => (task.work === 'grading' ? task.waiting > 0 : task.work !== 'none' && partOf(task, now) !== 'past');

  const byDue = (x, y) => x.due - y.due;
  const ORDER = {
    grading: (x, y) => (x.due || Infinity) - (y.due || Infinity) || 0,
    late: byDue,
    coming: byDue,
    undated: (x, y) => compare(x.a.coursename, y.a.coursename) || compare(x.a.name, y.a.name),
    later: (x, y) => x.a.allowsubmissionsfromdate - y.a.allowsubmissionsfromdate,
    past: (x, y) => (y.due || y.a.allowsubmissionsfromdate) - (x.due || x.a.allowsubmissionsfromdate)
  };
  /** What still needs doing comes first, the soonest first; what is over follows, the newest first: [{ key, title, tasks }]. */
  const parts = (tasks, now) => Object.entries(TITLES).map(([key, title]) => ({ key, title, tasks: tasks.filter((task) => partOf(task, now) === key).sort(ORDER[key]) })).filter((part) => part.tasks.length);

  /** What waits for the user's grades, for the start page: the longest wait first, but the courses in `over` last. What is left of last year's does not push out this year's. */
  const waiting = (tasks, now, over) => (parts(tasks, now).find(({ key }) => key === 'grading')?.tasks || []).sort((x, y) => over.has(x.a.course) - over.has(y.a.course));

  // ---------------------------------------------------------------- the words for it
  /** What came in, for those who grade: "20 / 22 beadva". Where groups hand in together, Moodle counts groups. */
  const handedIn = (a, { submitted, total }) => (isOffline(a) ? tr('Nem itt kell beadni') : total > 0 ? tr('{1} / {2} beadva', submitted, total) : tr('{1} beadva', submitted));
  const toGrade = (waiting) => tr('{1} javításra vár', waiting);

  /** The end of a row: what counts most (`main`), under it the rest, line by line. `tight`: instead of `main` where there is little room. */
  function sideOf(task, part, now) {
    const { a, state, work, due, waiting } = task;
    const day = due ? lower(BMDates.listDay(due, now)) : '';
    const cameIn = state?.grading ? handedIn(a, state.grading) : '';
    const lines = (main, small, tone = '', more = {}) => ({ main, small: small.filter(Boolean), tone, ...more });
    if (part === 'grading') return lines(toGrade(waiting), [cameIn, day], 'soon');
    if (part === 'later') {
      const { main, small } = BMDates.dueSide(a.allowsubmissionsfromdate, now);
      return lines(main, [small]);
    }
    if (part === 'late' || part === 'coming') {
      const { main, small, late, soon } = BMDates.dueSide(due, now);
      // That it is not handed in yet goes without saying here; anything else does not.
      const more = work === 'draft' ? tr(', piszkozat') : work === 'reopened' ? tr(', újranyitva') : '';
      return lines(main, [small + more, cameIn], cameIn || work === 'none' ? '' : late ? 'late' : soon ? 'soon' : ''); // only what is the user's own to hand in is urgent
    }
    if (work === 'graded') return state.grade && state.grade.length <= 14 ? lines(tr('Értékelve: {1}', state.grade), [day], '', { tight: state.grade }) : lines(tr('Értékelve'), [day]);
    if (work === 'handedIn') return lines(tr('Beadva'), [day]);
    if (work === 'offline') return lines(tr('Nem itt kell beadni'), [day]);
    if (!isToDo(task)) return lines(cameIn, [day]);
    if (part === 'past') return lines(tr('Nem adtad be'), [day], 'late');
    return lines(work === 'draft' ? tr('Piszkozat') : work === 'reopened' ? tr('Újranyitva') : tr('Még nincs beadva'), [day]);
  }

  /** The same in the original look: when it is due over how it stands. */
  function stateSide(task, part, now) {
    const { a, state, work, due, waiting } = task;
    const time = part === 'later' ? a.allowsubmissionsfromdate : due;
    const when = time ? BMDates.listDay(time, now) + (part === 'later' || part === 'coming' ? ` ${BMDates.time(time)}` : '') : '';
    const side = (words, tone = '') => ({ when, state: [words].flat().filter(Boolean), tone });
    if (work === 'graded') return side(state.grade && state.grade.length <= 14 ? state.grade : tr('Értékelve'), 'good');
    if (work === 'handedIn') return side(tr('Beadva'), 'good');
    if (work === 'offline') return side(tr('Nem itt kell beadni'));
    if (work === 'grading') return side([handedIn(a, state.grading), waiting ? toGrade(waiting) : ''], waiting ? 'soon' : '');
    if (!isToDo(task) || part === 'later') return side('');
    if (part === 'past') return side(tr('Nem adtad be'), 'late');
    if (work !== 'todo') return side(work === 'draft' ? tr('Piszkozat') : tr('Újranyitva'), 'soon');
    if (part === 'coming') return side(tr('Még {1}', BMDates.span(due - now)), due - now < DAY ? 'soon' : '');
    return side(tr('Nincs beadva'), part === 'late' ? 'late' : '');
  }

  /** How it stands, in one line: { text, tone }. */
  function standing(task, now) {
    const { a, state, work, waiting } = task;
    const part = partOf(task, now);
    const say = (text, tone = '') => ({ text, tone });
    if (work === 'grading') return say([handedIn(a, state.grading), waiting ? toGrade(waiting) : ''].filter(Boolean).join(', '), waiting ? 'soon' : '');
    if (work === 'graded') return say(state.grade ? tr('Értékelve: {1}', state.grade) : tr('Értékelve'), 'good');
    if (work === 'handedIn') return say(tr('Beadva'), 'good');
    if (work === 'offline') return say(tr('Nem itt kell beadni'));
    if (work === 'draft') return say(tr('Piszkozat, még nincs beadva'), 'soon');
    if (work === 'reopened') return say(tr('Újranyitva'), 'soon');
    if (work === 'none') return say(tr('Itt nincs mit beadnod'));
    if (work === 'unknown') return say(tr('Az állapot nem elérhető'));
    return part === 'past' ? say(tr('Nem adtad be'), 'late') : say(tr('Még nincs beadva'), part === 'late' ? 'late' : '');
  }

  /** What stands first on the assignment's own page: { text, tone }. */
  function headline(task, now) {
    const { a, state, work, due, waiting } = task;
    if (work === 'grading') return waiting ? { text: toGrade(waiting), tone: 'soon' } : { text: handedIn(a, state.grading), tone: '' };
    if (work === 'graded') return { text: tr('Értékelve'), tone: 'good' };
    if (!isToDo(task) || work === 'draft' || !due) return work === 'todo' ? { text: tr('Nincs beadva'), tone: '' } : standing(task, now);
    if (due < now) return { text: BMDates.dueSide(due, now).main, tone: 'late' };
    return { text: tr('Még {1}', BMDates.span(due - now)), tone: due - now < DAY ? 'soon' : '' };
  }
  /** And what stands under it. */
  const facts = ({ a, state, work, due, waiting }, now) => [
    work === 'todo' && due ? tr('Még nincs beadva') : '',
    waiting ? handedIn(a, state.grading) : '',
    due ? tr('Határidő: {1}', BMDates.full(due)) + (state?.extension > (a.duedate || 0) ? tr(' (hosszabbítva)') : '') : tr('Nincs határidő'),
    a.allowsubmissionsfromdate > now ? tr('Beadható ettől: {1}', BMDates.full(a.allowsubmissionsfromdate)) : '',
    a.cutoffdate ? tr('Eddig fogadják el: {1}', BMDates.full(Math.max(a.cutoffdate, state?.extension || 0))) : ''
  ].filter(Boolean);

  // ---------------------------------------------------------------- asking Moodle
  /** Neither to hand in nor to grade, as far as the assignment's own answer goes. */
  const isEmpty = (state) => !state.own && !state.grading;
  /** The user hands it in and does not grade it: Moodle has told everything. */
  const isSimple = (state) => state.own && !state.grading;

  /** How long an answer can be used without asking again. */
  function goodFor(task, now) {
    if (!task.state || isToDo(task) || task.waiting) return MINUTE;
    if (task.work === 'grading' && (!task.due || task.due > now - 14 * DAY)) return 10 * MINUTE; // the class can hand in at any time, also late
    return SETTLED; // finished work hardly changes, and there can be a year of it
  }

  /**
   * Every assignment of every course with the user's own state. Moodle lists the assignments in one answer but tells the state one
   * assignment at a time. Those answers are the ones that the assignment's own page uses, so handing something in there shows here too.
   *
   * Whoever grades gets numbers in place of a state. Moodle 5.1 has them for a whole course at once, and those are the right ones: an
   * older one counts a person in two groups twice, no groups that hand in together, and also for those who only look.
   *
   * What Moodle refuses to tell stands, and is not asked for again for hours. After any other trouble the older answers stay, what has
   * none is unknown and not nothing, and the caller is told once everything else is there.
   */
  function createLoader({ client, has, memory, questions, text = String, limit = 0 }) {
    const [LISTS] = questions.assignments();
    const [STATUS] = questions.status(0);
    const [OVERVIEW] = questions.overview(0);
    const [GROUPS] = questions.groups(0);
    let everyTaskAsked = false;

    const get = (question, age) => memory.ask(keyOf(question), () => client.call(...question, { limit }), { must: true, age });
    const last = (question) => memory.peek(keyOf(question));
    const refused = (question) => memory.refusedLately(keyOf(question));
    /** Null when Moodle does not want to tell. */
    const unlessRefused = (answer) => answer.catch((err) => {
      if (!err.refused) throw err;
      return null;
    });
    /** Asking would bring nothing: the site does not offer it, or Moodle refused it. */
    const isSilent = (question) => !has(question[0]) || refused(question);
    const hasOverviews = () => has(OVERVIEW);

    /** How old an answer may be. When all have to be fresh, those of this very look are: nothing is asked twice. */
    function ages(fresh) {
      const began = Date.now();
      return (age) => (fresh ? Date.now() - began + 1 : age);
    }

    /** What Moodle says about the user's own part. For those who grade it is nothing, or the numbers of an older Moodle. */
    function firstOf(a) {
      const answer = last(questions.status(a.id))?.answer;
      return answer ? readOf(a, answer, text) : null;
    }
    /**
     * What the answers at hand say, or null when one is missing. Without the course's overview: where groups are separate, whoever
     * may see only their own is told nothing until Moodle is asked about one of them, so those answers are added up.
     */
    function stateOf(a) {
      const first = firstOf(a);
      if (!first || isSimple(first)) return first;
      const overview = hasOverviews() ? last(questions.overview(a.course))?.answer : null;
      const found = overview ? inOverview(overview, a.cmid) : undefined;
      if (found !== undefined) return { ...first, grading: found && { ...found, total: found.total || first.grading?.total || 0 } };
      let { grading } = first;
      if (!grading) {
        if (overview) return first;
        const groups = last(questions.groups(a.cmid))?.answer;
        if (!groups) return isSilent(questions.overview(a.course)) && isSilent(questions.groups(a.cmid)) ? first : null;
        for (const { id } of groups.groups || []) {
          const question = questions.status(a.id, id);
          if (refused(question)) continue; // one that the user may not see does not hide the rest
          if (!last(question)) return null;
          const one = readOf(a, last(question).answer).grading;
          if (one) grading = { submitted: one.submitted + (grading?.submitted || 0), total: one.total + (grading?.total || 0), waiting: one.waiting + (grading?.waiting || 0) };
        }
      }
      return { ...first, grading: grading && !givesGrade(a) ? { ...grading, waiting: 0 } : grading }; // without a grade to give, nothing waits for one; Moodle counts it all the same
    }
    const tasksIn = (list) => listOf(list, text).map((a) => taskOf(a, stateOf(a)));

    async function askGroups(a, age) {
      if (!has(GROUPS)) return;
      const answer = await unlessRefused(get(questions.groups(a.cmid), age < MINUTE ? age : SETTLED));
      for (const { id } of answer?.groups || []) await unlessRefused(get(questions.status(a.id, id), age));
    }
    async function askNumbers(a, age) {
      if (isEmpty(readOf(a, await get(questions.status(a.id), age)))) await askGroups(a, age);
    }
    async function askState(a, age) {
      const answer = await get(questions.status(a.id), age);
      if (!hasOverviews() && isEmpty(readOf(a, answer))) await askGroups(a, age);
    }
    /** The numbers of a whole course. False where Moodle does not want to tell them: then each assignment is asked about, as before 5.1. */
    async function askOverview(course, age, force) {
      const question = questions.overview(course);
      if (!force && refused(question)) return false;
      if (await unlessRefused(get(question, age))) return true;
      memory.forget(keyOf(question));
      return false;
    }

    /** How the user stands with one assignment, for its own page: { state, trouble }. */
    async function one(a, force = false) {
      // Whoever grades may be coming back from the website, where the numbers have just changed.
      const age = ages(force || Boolean(stateOf(a)?.grading));
      let trouble = null;
      try {
        await askState(a, age(MINUTE));
        const first = firstOf(a);
        if (hasOverviews() && first && !isSimple(first) && !await askOverview(a.course, age(MINUTE), force)) await askNumbers(a, age(MINUTE));
      } catch (err) {
        if (err.auth || err.onSite) throw err;
        trouble = err;
      }
      return { state: stateOf(a), trouble };
    }

    /**
     * All of them: { tasks, trouble }, and `at` when even the list is an older one. Calls `show` with those that are there already and
     * the time they are from, if the list is whole. `toGrade`: only those of the courses where the user grades. One question tells which these are, so a page that
     * shows nothing else does not ask about each assignment of everybody who opens it.
     */
    async function load({ force = false, toGrade = false } = {}, show = () => {}) {
      const question = toGrade ? questions.gradable() : questions.assignments();
      const known = last(question);
      const before = known ? tasksIn(known.answer) : [];
      // With states missing, late and finished work would trade places a moment later.
      if (known && (everyTaskAsked || before.every(({ state }) => state))) show(before, known.at);
      const age = ages(force);
      let list;
      try {
        // Somebody can start to teach at any time, so even that there is nothing to grade is not good for ever.
        list = await get(question, age(toGrade && known && !before.length ? SETTLED : MINUTE));
      } catch (err) {
        if (!known || err.auth || err.onSite || err.refused) throw err;
        return { tasks: tasksIn(known.answer), trouble: err, at: known.at };
      }

      let trouble = null;
      /** Asks about each of these, five at a time. Without a connection the rest would only wait for the same failure. */
      async function all(things, ask) {
        const left = [...things];
        await Promise.all(Array.from({ length: 5 }, async () => {
          while (left.length && !trouble?.network) {
            try {
              await ask(left.shift());
            } catch (err) {
              if (err.auth || err.onSite) {
                left.length = 0;
                throw err;
              }
              if (!err.refused && !trouble?.network) trouble = err;
            }
          }
        }));
      }

      const now = Math.floor(Date.now() / 1000);
      const good = (task) => age(goodFor(task, now));
      await all(listOf(list, text), (a) => {
        const own = questions.status(a.id);
        const first = firstOf(a);
        if (!first && !force && refused(own)) return null;
        // Its numbers come with those of the course.
        if (first && hasOverviews() && !isSimple(first) && (toGrade || !force)) return Date.now() - last(own).at < SETTLED ? null : askState(a, SETTLED);
        return askState(a, good(taskOf(a, stateOf(a))));
      });
      if (hasOverviews()) {
        const graded = new Map(); // course -> its assignments that the user may grade
        for (const task of tasksIn(list)) {
          const first = firstOf(task.a);
          if (first && !isSimple(first)) graded.set(task.a.course, [...(graded.get(task.a.course) || []), task]);
        }
        const alone = [];
        await all(graded, async ([course, tasks]) => {
          // A new assignment is not among those of an old answer.
          const before = last(questions.overview(course))?.answer;
          const isWhole = before && tasks.every(({ a }) => inOverview(before, a.cmid) !== undefined);
          if (!await askOverview(course, isWhole ? Math.min(...tasks.map(good)) : age(MINUTE), force)) alone.push(...tasks);
        });
        await all(alone, (task) => askNumbers(task.a, good(task)));
      }
      if (!trouble?.network && !toGrade) everyTaskAsked = true;
      return { tasks: tasksIn(list), trouble };
    }

    // ---- what is due
    /**
     * Moodle's list of deadlines leaves something out. Whoever got more time still has only the old day in it: the new one is an entry among
     * the user's own or, before Moodle 4.5, only in the state of the assignment. And work that has its grade although nothing was handed in,
     * such as a talk, stays in the list. So there is more to ask, but nobody waits for it: `due` goes by the answers at hand.
     */
    function ownEvents() {
      const question = questions.ownEvents();
      return question && has(question[0]) && has(questions.event(0)[0]) ? question : null;
    }
    /** The entries for more time, as they are in the list of the user's own: a number and little else. */
    function extensions() {
      const question = ownEvents();
      return ((question && last(question)?.answer.events) || []).filter(isExtension);
    }
    const isHandedIn = ({ lastattempt }) => [lastattempt?.submission, lastattempt?.teamsubmission].some((one) => one?.status === 'submitted');
    /**
     * The new days, as far as they are known. An `action` tells that there is something to do for it, and there Moodle's newest word counts:
     * right after the user has handed it in here only its state knows of that, and when the teacher opens it again the list tells so first.
     */
    function longer(list) {
      return extensions().flatMap(({ id, instance }) => {
        const [entry, state] = [last(questions.event(id)), last(questions.status(instance))];
        if (!entry) return [];
        const { event } = entry.answer;
        const old = oldDay(list?.answer, event);
        const words = [{ at: entry.at, action: event.action }, old && { at: list.at, action: old.action }, state && isHandedIn(state.answer) && { at: state.at }];
        return [{ ...event, action: words.filter(Boolean).reduce((a, b) => (b.at > a.at ? b : a)).action }];
      });
    }
    function listed() {
      const list = last(questions.events());
      return deadlinesOf(list?.answer, BMDates.now(), text, longer(list));
    }
    const isLate = (event) => event.own && event.type === 'assign' && event.time < BMDates.now();
    /** The assignment that stands in this place of its course, which is all that Moodle tells of it with a deadline. */
    const at = (cmid) => (last(questions.assignments())?.answer.courses || []).flatMap((course) => course.assignments || []).find((a) => a.cmid === cmid);

    /** What is due, the earliest first, as far as it is known. */
    const due = () => listed().flatMap((event) => {
      const a = isLate(event) && at(event.cmid);
      const state = a ? firstOf(a) : null;
      if (state?.graded) return [];
      return state?.extension > event.time ? { ...event, time: state.extension } : event;
    }).sort((x, y) => x.time - y.time);

    /** Asks for what the list leaves out. What Moodle does not tell now stays as it was, and nobody has to hear of that trouble. */
    async function check() {
      const since = last(questions.events())?.at || 0;
      const again = (question, age) => (refused(question) ? null : get(question, age).catch(() => {}));
      /** The new days have to be as fresh as the list that has the old ones. */
      const age = () => Date.now() - since + 1;
      async function askLonger() {
        const question = ownEvents();
        if (question) await again(question, age());
        await Promise.all(extensions().map(async ({ id }) => {
          const entry = questions.event(id);
          await again(entry, age());
          if (refused(entry)) memory.forget(keyOf(entry)); // its course was deleted, and Moodle left this behind
        }));
      }
      async function askStates(cmids) {
        if (!has(LISTS) || !has(STATUS)) return;
        if (cmids.some((cmid) => !at(cmid))) await get(questions.assignments(), FRESH).catch(() => {});
        await Promise.all(cmids.map(at).filter(Boolean).map((a) => again(questions.status(a.id), FRESH)));
      }
      const late = () => listed().filter(isLate).map(({ cmid }) => cmid);
      const known = late();
      await Promise.all([askLonger(), askStates(known)]);
      await askStates(late().filter((cmid) => !known.includes(cmid))); // a new day can be over as well
    }

    return { load, one, stateOf, due, check };
  }

  return { listOf, readOf, taskOf, givesGrade, isOffline, isToDo, partOf, isOpen, parts, waiting, handedIn, toGrade, sideOf, stateSide, standing, headline, facts, createLoader };
})();

// ==========================================================================
// BetterMoodle - Assignments of every course: reading and sorting
// Loaded before content.js, which asks Moodle and draws the "Feladatok" page.
// Nothing here touches the page or the network, so scripts/test-tasks.mjs can run it in Node.
// ==========================================================================
globalThis.BetterMoodleTasks = (() => {
  'use strict';

  const { tr } = BetterMoodleI18n;

  // Moodle gives the state as a sentence in the user's (or the course's) language. These are the names of
  // those sentences in Moodle's own language packs; the page asks Moodle for them and compares.
  const STATE_STRINGS = {
    submissionstatus_submitted: 'submitted',
    submissionstatus_draft: 'draft',
    submissionstatus_reopened: 'reopened',
    submissionstatus_new: 'todo',
    submissionstatus_: 'todo'
  };

  const plain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

  /** @param {{stringid: string, string: string}[]} strings answers of core_get_strings, in any number of languages */
  function stateNames(strings) {
    const names = new Map();
    for (const { stringid, string } of strings) {
      if (STATE_STRINGS[stringid] && string) names.set(plain(string).toLowerCase(), STATE_STRINGS[stringid]);
    }
    return names;
  }

  /** 'submitted', 'graded', 'todo', 'draft', 'reopened', or 'unknown' for a sentence we cannot read. */
  function stateOf(text, grade, names) {
    const state = names.get(plain(text).toLowerCase()) || 'unknown';
    return grade && state !== 'reopened' && state !== 'draft' ? 'graded' : state;
  }

  const gradeText = (text) => (/^[-–—]?$/.test(plain(text)) ? '' : plain(text));

  function task(course, id, name, url, due, dueText, stateText, grade, names) {
    return {
      id: String(id), name: plain(name), url, due, dueText: due ? '' : gradeText(dueText),
      courseId: String(course.id), courseName: plain(course.title),
      state: stateOf(stateText, gradeText(grade), names), stateText: gradeText(stateText), grade: gradeText(grade)
    };
  }

  /**
   * An assignment that the user grades. In place of a state of their own Moodle says how many handed it in and how many of
   * those have no grade yet; where groups hand in together, it counts groups. Somebody can teach one course and learn in
   * another, so this is decided for each assignment.
   * `sentence` is Moodle's "20, összesen 22" or "20 of 22": the only place where all of them are counted. `total` is 0 when it does not say.
   */
  function taught(course, id, name, url, due, dueText, submitted, sentence, waiting) {
    const numbers = (plain(sentence).match(/\d+/g) || []).map(Number);
    const at = numbers.indexOf(submitted);
    if (at >= 0) numbers.splice(at, 1);
    const total = at >= 0 && numbers.length === 1 && numbers[0] >= submitted ? numbers[0] : 0;
    return { ...task(course, id, name, url, due, dueText, '', '', new Map()), grading: { submitted, total, waiting, url: `${url}&action=grading` } };
  }

  /**
   * Moodle 5.1 and later: the answer of core_courseformat_get_overview_information.
   * @param {(html: string) => string} text turns Moodle's formatted text into plain text
   */
  function fromOverview(course, data, names, text) {
    const rows = (data?.activities || []).filter((a) => a.url && !a.haserror).map((a) => [a, new Map((a.items || []).map((item) => {
      let content = {};
      try { content = JSON.parse(item.contentjson) || {}; } catch (_) {}
      return [item.key, { item, content }];
    }))]);
    const isLocked = (items) => items.get('name')?.content.available === false;
    const isMine = (items) => items.get('submissions')?.content.value != null || items.has('submissionstatus');
    // Neither to grade nor to hand in, although it is open: whoever only looks at the course has nothing to do with its assignments.
    const onlyLooks = rows.some(([, items]) => !isMine(items) && !isLocked(items));
    return rows.map(([a, items]) => {
      const due = Number(items.get('duedate')?.content.timestamp) || 0;
      // Only whoever may grade the assignment gets this number.
      const works = items.get('submissions')?.content;
      if (works?.value != null) {
        const waiting = Number(items.get('actions')?.item.alertcount) || 0;
        const found = taught(course, a.cmid, text(a.name), a.url, due, '', Number(works.value) || 0, text(works.content), waiting);
        return items.get('name')?.content.hidden ? { ...found, hidden: true } : found;
      }
      // Of a locked one Moodle tells the name and the date. It still has to be handed in once it opens.
      if (!isMine(items)) return isLocked(items) && !onlyLooks ? { ...task(course, a.cmid, text(a.name), a.url, due, '', '', '', names), locked: true } : null;
      // A grade column has no key of its own, only its name in the course's language.
      const grade = [...items.values()].find(({ item, content }) => item.key === item.name && content.value != null)?.content;
      return task(
        course, a.cmid, text(a.name), a.url, due, '',
        text(items.get('submissionstatus')?.content.content), text(grade?.content), names
      );
    }).filter(Boolean);
  }

  /** The assignments that Moodle names but shows nothing of, with its reason: in separate groups they are closed to whoever is in none. */
  function closedIn(course, data, text) {
    return (data?.activities || []).filter((a) => a.haserror).map((a) => {
      let messages = [];
      try { messages = JSON.parse((a.items || []).find((item) => item.key === 'name').contentjson).errormessages || []; } catch (_) {}
      return { id: String(a.cmid), courseId: String(course.id), courseName: plain(course.title), reason: plain(text(messages.join(' '))) };
    });
  }

  /**
   * Older Moodle: the page that lists a course's assignments (mod/assign/index.php). Up to 4.5 it is a plain
   * table of name, due date, state and grade; 5.0 marks its cells.
   * @param {ParentNode} doc
   */
  function fromPage(course, doc, names, lang) {
    const found = [];
    for (const row of doc.querySelectorAll('tr')) {
      const link = row.querySelector('a[href*="/mod/assign/view.php?"]');
      const id = link && /[?&]id=(\d+)/.exec(link.getAttribute('href'))?.[1];
      if (!id) continue;
      const marked = [...row.querySelectorAll('[data-mdl-overview-item]')];
      if (marked.length) {
        const cell = (key) => marked.find((c) => c.getAttribute('data-mdl-overview-item') === key);
        const due = Number(cell('duedate')?.getAttribute('data-mdl-overview-value')) || 0;
        const works = cell('submissions');
        if (works) {
          const waiting = Number(cell('actions')?.getAttribute('data-mdl-overview-alertcount')) || 0;
          found.push(taught(course, id, link.textContent, link.href, due, '', Number(works.getAttribute('data-mdl-overview-value')) || 0, works.textContent, waiting));
          continue;
        }
        if (!cell('submissionstatus')) continue; // neither to grade nor to hand in
        const known = ['name', 'duedate', 'completion', 'submissionstatus', 'submissions', 'actions'];
        const grade = marked.find((c) => !known.includes(c.getAttribute('data-mdl-overview-item')) && c.getAttribute('data-mdl-overview-value'));
        found.push(task(
          course, id, link.textContent, link.href, due, '',
          cell('submissionstatus')?.textContent, grade?.textContent, names
        ));
        continue;
      }
      const cells = [...row.children];
      const at = cells.findIndex((c) => c.contains(link));
      const [due, state, grade] = [1, 2, 3].map((n) => cells[at + n]?.textContent);
      // A teacher finds the number of works in the place of the state, and a link to the ones without a grade.
      const toGrade = cells[at + 3]?.querySelector('a[href*="action=grading"]');
      if (toGrade) {
        found.push(taught(course, id, link.textContent, link.href, readDate(due, lang), due, Number(plain(state)) || 0, state, Number(/\d+/.exec(toGrade.textContent)?.[0]) || 0));
        continue;
      }
      found.push(task(course, id, link.textContent, link.href, readDate(due, lang), due, state, grade, names));
    }
    return found;
  }

  /** Moodle's written dates, such as "Friday, 5 March 2027, 11:59 PM" or "2027. március 5., péntek, 23:59". 0 if unreadable. */
  function readDate(value, lang) {
    let rest = plain(value).toLowerCase();
    const time = /(\d{1,2})[:.](\d{2})(?:\s*([ap])\.?m\b|(?!\d))/.exec(rest);
    const year = /\b(20\d\d)\b/.exec(rest);
    if (!year) return 0;
    let month = -1;
    let length = 0;
    for (const locale of [lang, 'en']) {
      for (const options of [{ month: 'long' }, { month: 'long', day: 'numeric' }]) {
        let format;
        try { format = new Intl.DateTimeFormat(locale, options); } catch (_) { continue; }
        for (let m = 0; m < 12; m++) {
          const name = format.formatToParts(new Date(2027, m, 1)).find((p) => p.type === 'month').value.toLowerCase();
          // In Chinese and Japanese the "name" is just a number, which could be any part of the date.
          if (/^\d/.test(name)) continue;
          if (name.length > length && rest.includes(name)) [month, length] = [m, name.length];
        }
      }
      if (month >= 0) break;
    }
    rest = rest.replace(year[0], ' ');
    if (time) rest = rest.replace(time[0], ' ');
    const day = Number(/\b(\d{1,2})\b/.exec(rest)?.[1]);
    if (month < 0 || !day) return 0;
    let hour = time ? Number(time[1]) : 0;
    if (time?.[3]) hour = (hour % 12) + (time[3] === 'p' ? 12 : 0);
    return Math.floor(new Date(Number(year[1]), month, day, hour, time ? Number(time[2]) : 0).getTime() / 1000);
  }

  const PARTS = [
    ['grading', 'Javításra vár'], ['late', 'Lejárt, még nincs kész'], ['coming', 'Közelgő'], ['undated', 'Határidő nélkül'], ['past', 'Kész és korábbi']
  ];

  function partOf(t, now) {
    if (t.grading?.waiting) return 'grading';
    if (t.state === 'submitted' || t.state === 'graded') return 'past';
    if (!t.due) return 'undated';
    if (t.due >= now) return 'coming';
    // A state we cannot read is no reason to say that something is missing, and nor is work that Moodle takes no more.
    return t.shut || t.state === 'unknown' ? 'past' : 'late';
  }

  /** Whether the user has something to do with it: hand it in, or grade it. A teacher waits for the rest. */
  const isOpen = (t, now) => (t.grading ? t.grading.waiting > 0 : partOf(t, now) !== 'past');

  /** "20 / 22 beadva". Moodle says "0 of 22" of an oral exam too, where nobody hands in anything: so not a number then, but what is true of both. */
  const handedIn = ({ submitted, total }) => (!submitted ? tr('Nincs leadott munka') : total ? tr('{1} / {2} beadva', submitted, total) : tr('{1} beadva', submitted));
  /** "5 javításra vár", or nothing */
  const toGrade = ({ waiting }) => (waiting ? tr('{1} javításra vár', waiting) : '');

  /** What still needs doing comes first, soonest first; what is over follows, newest first. */
  function parts(tasks, now) {
    return PARTS.map(([key, title]) => ({
      key, title: tr(title),
      tasks: tasks.filter((t) => partOf(t, now) === key).sort((a, b) => (
        (key === 'past' ? b.due - a.due : (a.due || Infinity) - (b.due || Infinity))
        || BetterMoodleI18n.compare(a.courseName, b.courseName) || BetterMoodleI18n.compare(a.name, b.name)
      ))
    })).filter((p) => p.tasks.length > 0);
  }

  /** What waits for the user's grades, for the start page: the oldest first, but the courses in `over` last. What is left of last year's does not push out this year's. */
  const waiting = (tasks, now, over) => (parts(tasks, now).find(({ key }) => key === 'grading')?.tasks || []).sort((a, b) => over.has(a.courseId) - over.has(b.courseId));

  // ---- The day that counts for this user -----------------------------------------------------------
  // Moodle's list of deadlines, and its list of a course's assignments, have the day of the whole class. That somebody got more time
  // is an event of its own. Only its words lead to it, and they are in the language of the teacher who gave it.
  const MORE_TIME = ['due extension', 'fällig Verlängerung', 'esedékes hosszabbítás'];
  const SINCE = 14 * 86400; // the list begins two weeks back, as in the app: what is late must not drop out of it
  const KNOWN_FOR = 600; // for so many seconds Moodle is not asked about the same assignment again

  const isOwn = (e) => e.modulename === 'assign' && /^(due|extension)$/.test(e.eventtype);
  /** When a quiz opens, or an online lesson begins. */
  const opens = (e) => /^(open|meeting_start)/.test(e.eventtype || '');

  /**
   * What events tell about the user's own assignments, by the number in the address of each: its day, the event that has it, and whether
   * nothing can be handed in. Of two days the later one counts: more time, or everybody's day once the teacher moved that further.
   */
  function fromEvents(events) {
    const known = {};
    for (const e of events.filter(isOwn)) {
      const due = Number(e.timesort) || Number(e.timestart) || 0;
      if (due < known[e.instance]?.due) continue;
      known[e.instance] = { due, event: String(e.id), shut: e.action?.actionable === false };
    }
    return known;
  }

  /** The words that Moodle's search can take. It reads other signs as a pattern. */
  const wordsOf = (name) => (name.match(/[\p{L}\p{N}]+/gu) || []).join(' ');

  /** Those that would be called late although nobody has asked Moodle about them in the last ten minutes, the newest first. */
  const unsure = (tasks, said, now) => tasks.filter((t) => partOf(t, now) === 'late' && !(said[t.id]?.at > now - KNOWN_FOR)).sort((a, b) => b.due - a.due);

  /**
   * Asks about single assignments by their names: whether the user has more time, in whatever language, and whether anything can be handed in.
   * Moodle stops at the first question that fails, and one can fail every time: when the user once had more time for work of the same name in a
   * course that was deleted since. So the rest is asked again.
   * @param {object} said what is known already. It stays where there is no answer
   * @param {(requests: [string, object][]) => Promise<object[] | null>} ask
   */
  async function lookUp(tasks, said, ask, now) {
    const found = Object.fromEntries(tasks.map((t) => [t.id, { ...said[t.id], at: now }]));
    const waiting = tasks.filter((t) => wordsOf(t.name));
    for (let failed = 0; waiting.length > 0 && failed < 3;) {
      const answers = await ask(waiting.slice(0, 10).map((t) => ['core_calendar_get_action_events_by_course', { courseid: Number(t.courseId), limitnum: 50, searchvalue: wordsOf(t.name) }]));
      if (!answers) break;
      for (const { error, data } of answers) {
        const { id } = waiting.shift();
        if (error) failed++;
        else found[id] = { at: now, ...(said[id]?.graded && { graded: true }), ...fromEvents(data.events)[id] };
      }
    }
    return found;
  }

  /** What was asked about an assignment counts where Moodle's own lists would call it late. Otherwise they are newer. */
  function settle(first, said, now) {
    if (!(first.due < now) || first.shut || !said) return first;
    return { ...said, ...first, ...(said.due > first.due && { due: said.due, event: said.event }) };
  }

  /**
   * The deadlines as they are saved for the start page, the popup and the side panel.
   * @param {object[]} events Moodle's list, then the events of more time
   * @param {object} said what lookUp() found out, by the numbers of the assignments
   * @param {(event: object) => object} describe the name, the course and the addresses of an event
   */
  function deadlines(events, said, now, describe) {
    const own = fromEvents(events);
    const list = new Map();
    for (const e of events) {
      const task = isOwn(e) ? String(e.instance) : '';
      const known = task ? settle(own[task], said[task], now) : { due: Number(e.timesort) || 0, event: String(e.id), shut: opens(e) || e.action?.actionable === false };
      list.set(task || `event ${e.id}`, {
        // Moodle's sentence about more time is for the calendar. Here it is a deadline like any other.
        ...describe(task ? { ...e, eventtype: 'due' } : e), id: known.event, timesort: known.due,
        ...(task && { task }), ...((known.shut || known.graded) && { passes: true })
      });
    }
    return [...list.values()].filter((d) => d.timesort >= now - SINCE).sort((a, b) => a.timesort - b.timesort);
  }

  /** The user's own assignments among the deadlines, for unsure() */
  const asTasks = (list) => list.filter((d) => d.task).map((d) => ({ id: d.task, name: d.name, courseId: d.courseId, due: d.timesort, state: 'todo', shut: Boolean(d.passes) }));

  /** The assignments from the list of a course, with the user's own days. `own` is from fromEvents(), `said` from lookUp(). */
  const withDays = (tasks, own, said, now) => tasks.map((t) => {
    const { due, shut = false } = settle({ ...own[t.id], due: Math.max(t.due, own[t.id]?.due || 0) }, said[t.id], now);
    return { ...t, due, shut };
  });

  /** The deadlines that still are ones: a quiz that has opened, work on paper or work with a grade is not late once its day is over. */
  const stillDue = (list, now) => list.filter((d) => !(d.passes && d.timesort < now));

  /** "Holnap", "Dec. 22.", "2025. nov. 3.": the same words as Format.listDay() in the Android app. */
  function dayOf(seconds, now) {
    const date = new Date(seconds * 1000);
    const today = new Date(now * 1000);
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const near = { '-1': tr('Tegnap'), 0: tr('Ma'), 1: tr('Holnap') }[Math.round((midnight(date) - midnight(today)) / 86400000)];
    if (near) return near;
    return BetterMoodleI18n.upper(BetterMoodleI18n.date(date, { ...(date.getFullYear() === today.getFullYear() ? {} : { year: 'numeric' }), month: 'short', day: 'numeric' }));
  }

  /** "Még 1 nap 18 óra": the same words as Format.span() in the Android app. */
  function timeLeft(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (days >= 7 || (days > 0 && hours === 0)) return tr('Még {1} nap', days);
    if (days > 0) return tr('Még {1} nap {2} óra', days, hours);
    if (hours > 0) return minutes > 0 ? tr('Még {1} óra {2} perc', hours, minutes) : tr('Még {1} óra', hours);
    return tr('Még {1} perc', minutes);
  }

  /**
   * The right side of a row: "Holnap" over "20:00", "Vasárnap" over "10:15", "2 napja lejárt" over "dec. 22.".
   * The same words as Format.dueSide() in the Android app.
   */
  function dueSide(due, now) {
    const date = new Date(due * 1000);
    const today = new Date(now * 1000);
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const days = Math.round((midnight(date) - midnight(today)) / 86400000);
    const time = BetterMoodleI18n.time(date);
    if (due < now) {
      const sameYear = date.getFullYear() === today.getFullYear();
      return days >= -1
        ? { main: days === 0 ? tr('Ma lejárt') : tr('Tegnap lejárt'), small: time, tone: 'late' }
        : { main: tr('{1} napja lejárt', -days), small: BetterMoodleI18n.date(date, { ...(sameYear ? {} : { year: 'numeric' }), month: 'short', day: 'numeric' }), tone: 'late' };
    }
    const weekday = days > 1 && days < 7 && BetterMoodleI18n.upper(BetterMoodleI18n.date(date, { weekday: 'long' }));
    return { main: weekday || dayOf(due, now), small: time, tone: due - now < 86400 ? 'soon' : '' };
  }

  /** A course as its textbook cover (covers.js). Without a course, it stays blank. */
  function cover(courseId, name) {
    const el = Object.assign(document.createElement('span'), { className: 'cover' });
    el.setAttribute('aria-hidden', 'true');
    if (courseId) {
      // The original look draws a bar in this colour instead.
      el.dataset.colour = BetterMoodleCovers.colourOf(courseId);
      el.append(BetterMoodleCovers.draw(courseId, name));
    }
    return el;
  }

  /** A deadline in the popup and the side panel. Built from nodes, because its words come from the school. */
  function deadlineRow(d, courses, now, styles = {}) {
    const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const url = d.actionUrl && d.actionUrl !== '#' ? d.actionUrl : d.url;
    const due = dueSide(d.timesort, now);
    const row = make('a', 'due-row', '');
    row.href = /^https?:/.test(url) ? url : '#';
    row.title = `${d.name}, ${new Date(d.timesort * 1000).toLocaleString(BetterMoodleI18n.locale)}`;
    const main = make('span', 'due-main', '');
    const side = make('span', 'due-side', '');
    const day = make('b', '', due.main);
    if (due.tone) day.dataset.tone = due.tone;
    side.append(day, make('span', '', due.small));
    // The course's own name decides its picture, so that it is the same in every list.
    const course = (courses || []).find((c) => (d.courseId ? String(c.id) === String(d.courseId) : c.title === d.courseName));
    main.append(make('span', 'due-name', d.name || tr('Feladat')), make('span', 'due-course', styles[d.courseId || course?.id]?.name || d.courseName || tr('Határidő')));
    row.append(cover(d.courseId || course?.id, course?.title || d.courseName), main, side);
    return row;
  }

  return { STATE_STRINGS, stateNames, fromOverview, closedIn, fromPage, readDate, partOf, isOpen, parts, waiting, handedIn, toGrade, MORE_TIME, SINCE, fromEvents, wordsOf, unsure, lookUp, deadlines, asTasks, withDays, stillDue, dayOf, timeLeft, dueSide, cover, deadlineRow };
})();

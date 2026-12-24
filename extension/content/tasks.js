// ==========================================================================
// BetterMoodle - Assignments of every course: reading and sorting
// Loaded before content.js, which asks Moodle and draws the "Feladatok" page.
// Nothing here touches the page or the network, so scripts/test-tasks.mjs can run it in Node.
// ==========================================================================
globalThis.BetterMoodleTasks = (() => {
  'use strict';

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
   * Moodle 5.1 and later: the answer of core_courseformat_get_overview_information.
   * @param {(html: string) => string} text turns Moodle's formatted text into plain text
   */
  function fromOverview(course, data, names, text) {
    return (data?.activities || []).filter((a) => a.url && !a.haserror).map((a) => {
      const items = new Map((a.items || []).map((item) => {
        let content = {};
        try { content = JSON.parse(item.contentjson) || {}; } catch (_) {}
        return [item.key, { item, content }];
      }));
      // A grade column has no key of its own, only its name in the course's language.
      const grade = [...items.values()].find(({ item, content }) => item.key === item.name && content.value != null)?.content;
      return task(
        course, a.cmid, text(a.name), a.url, Number(items.get('duedate')?.content.timestamp) || 0, '',
        text(items.get('submissionstatus')?.content.content), text(grade?.content), names
      );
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
        const known = ['name', 'duedate', 'completion', 'submissionstatus', 'submissions', 'actions'];
        const grade = marked.find((c) => !known.includes(c.getAttribute('data-mdl-overview-item')) && c.getAttribute('data-mdl-overview-value'));
        found.push(task(
          course, id, link.textContent, link.href, Number(cell('duedate')?.getAttribute('data-mdl-overview-value')) || 0, '',
          cell('submissionstatus')?.textContent, grade?.textContent, names
        ));
        continue;
      }
      const cells = [...row.children];
      const at = cells.findIndex((c) => c.contains(link));
      const [due, state, grade] = [1, 2, 3].map((n) => cells[at + n]?.textContent);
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
    ['late', 'Lejárt, még nincs kész'], ['coming', 'Közelgő'], ['undated', 'Határidő nélkül'], ['past', 'Kész és korábbi']
  ];

  function partOf(t, now) {
    if (t.state === 'submitted' || t.state === 'graded') return 'past';
    if (!t.due) return 'undated';
    if (t.due >= now) return 'coming';
    // A state we cannot read is no reason to say that something is missing.
    return t.state === 'unknown' ? 'past' : 'late';
  }

  /** What still needs doing comes first, soonest first; what is over follows, newest first. */
  function parts(tasks, now) {
    return PARTS.map(([key, title]) => ({
      key, title,
      tasks: tasks.filter((t) => partOf(t, now) === key).sort((a, b) => (
        (key === 'past' ? b.due - a.due : a.due - b.due)
        || a.courseName.localeCompare(b.courseName, 'hu') || a.name.localeCompare(b.name, 'hu')
      ))
    })).filter((p) => p.tasks.length > 0);
  }

  /** "Holnap", "Dec. 22.", "2025. nov. 3.": the same words as Format.listDay() in the Android app. */
  function dayOf(seconds, now) {
    const date = new Date(seconds * 1000);
    const today = new Date(now * 1000);
    const midnight = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const near = { '-1': 'Tegnap', 0: 'Ma', 1: 'Holnap' }[Math.round((midnight(date) - midnight(today)) / 86400000)];
    if (near) return near;
    const text = date.toLocaleDateString('hu-HU', { month: 'short', day: 'numeric' });
    return date.getFullYear() === today.getFullYear() ? text[0].toUpperCase() + text.slice(1) : `${date.getFullYear()}. ${text}`;
  }

  /** "Még 1 nap 18 óra": the same words as Format.span() in the Android app. */
  function timeLeft(seconds) {
    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    if (days >= 7 || (days > 0 && hours === 0)) return `Még ${days} nap`;
    if (days > 0) return `Még ${days} nap ${hours} óra`;
    if (hours > 0) return minutes > 0 ? `Még ${hours} óra ${minutes} perc` : `Még ${hours} óra`;
    return `Még ${minutes} perc`;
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
    const time = date.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
    if (due < now) {
      const sameYear = date.getFullYear() === today.getFullYear();
      return days >= -1
        ? { main: days === 0 ? 'Ma lejárt' : 'Tegnap lejárt', small: time, tone: 'late' }
        : { main: `${-days} napja lejárt`, small: date.toLocaleDateString('hu-HU', { ...(sameYear ? {} : { year: 'numeric' }), month: 'short', day: 'numeric' }), tone: 'late' };
    }
    const weekday = days > 1 && days < 7 && date.toLocaleDateString('hu-HU', { weekday: 'long' });
    return { main: weekday ? weekday[0].toUpperCase() + weekday.slice(1) : dayOf(due, now), small: time, tone: due - now < 86400 ? 'soon' : '' };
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
  function deadlineRow(d, courses, now) {
    const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
    const url = d.actionUrl && d.actionUrl !== '#' ? d.actionUrl : d.url;
    const due = dueSide(d.timesort, now);
    const row = make('a', 'due-row', '');
    row.href = /^https?:/.test(url) ? url : '#';
    row.title = `${d.name}, ${new Date(d.timesort * 1000).toLocaleString('hu-HU')}`;
    const main = make('span', 'due-main', '');
    main.append(make('span', 'due-name', d.name || 'Feladat'), make('span', 'due-course', d.courseName || 'Határidő'));
    const side = make('span', 'due-side', '');
    const day = make('b', '', due.main);
    if (due.tone) day.dataset.tone = due.tone;
    side.append(day, make('span', '', due.small));
    // The course's own name decides its picture, so that it is the same in every list.
    const course = (courses || []).find((c) => (d.courseId ? String(c.id) === String(d.courseId) : c.title === d.courseName));
    row.append(cover(d.courseId || course?.id, course?.title || d.courseName), main, side);
    return row;
  }

  return { STATE_STRINGS, stateNames, fromOverview, fromPage, readDate, partOf, parts, dayOf, timeLeft, dueSide, cover, deadlineRow };
})();

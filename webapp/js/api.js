// BetterMoodle web app: Moodle mobile web-service client.
//
// Endpoints (all send Access-Control-Allow-Origin: *, so no proxy is needed):
//   POST <site>/login/token.php                 username, password, service -> { token }
//   POST <site>/webservice/rest/server.php      wstoken, wsfunction, params  -> JSON
//   POST <site>/webservice/upload.php           token, itemid, files         -> [{ itemid, filename, ... }]
//   GET  <site>/webservice/pluginfile.php/...?token=                         -> file bytes
//
// Moodle answers CORS for simple requests only, so every request uses a
// URLSearchParams or FormData body and no custom headers (no preflight).
// The token travels in the POST body; only file downloads put it in the URL.
'use strict';

(function (root) {
  const { tr } = BetterMoodleI18n;
  const SERVICE = 'moodle_mobile_app';

  const TROUBLE = /^(sitemaintenance|upgraderunning|dbconnectionfailed|dml.*)$/; // Moodle's own words for "not now"

  class MoodleError extends Error {
    constructor(errorcode, message, { auth = false, network = false, told = false } = {}) {
      super(message || errorcode || tr('Ismeretlen hiba'));
      this.name = 'MoodleError';
      this.errorcode = errorcode || '';
      this.auth = auth; // token no longer valid: the app sends the user back to login
      this.network = network;
      // Until the user has done what the message says on Moodle's website, Moodle refuses everything with this.
      this.onSite = ['forcepasswordchangenotice', 'usernotfullysetup', 'sitepolicynotagreed'].includes(this.errorcode);
      // Moodle itself said no to this one question, and would say it again. Everything else is trouble that passes,
      // also what Moodle has no name for: something broke while it looked for the answer.
      this.refused = told && Boolean(this.errorcode) && !auth && !this.onSite && !TROUBLE.test(this.errorcode);
    }
  }
  /** What the user is told. The words of a program, such as "x is not a function", are for the console. */
  const wordsOf = (err) => (err instanceof MoodleError && err.message) || tr('Hiba történt.');

  // Hungarian messages for the error codes a student is likely to meet.
  const MESSAGES = {
    invalidlogin: tr('Hibás felhasználónév vagy jelszó.'),
    servicenotavailable: tr('Ezen a Moodle-oldalon nincs engedélyezve a mobilalkalmazás-szolgáltatás.'),
    enablewsdescription: tr('Ezen a Moodle-oldalon ki vannak kapcsolva a webszolgáltatások.'),
    passwordisexpired: tr('A jelszavad lejárt. Változtasd meg a Moodle weboldalán, majd próbáld újra.'),
    sitemaintenance: tr('A Moodle-oldal karbantartás alatt áll.'),
    usernotconfirmed: tr('A fiókod még nincs megerősítve.'),
    restoredaccountresetpassword: tr('A fiókodhoz új jelszót kell beállítanod a Moodle weboldalán.'),
    noguest: tr('Vendégfiókkal nem lehet bejelentkezni.'),
    forcepasswordchangenotice: tr('Előbb új jelszót kell megadnod a Moodle weboldalán.'),
    usernotfullysetup: tr('Előbb ki kell töltened a hiányzó adataidat a Moodle weboldalán.'),
    sitepolicynotagreed: tr('Előbb el kell fogadnod a szabályzatot a Moodle weboldalán.'),
    invalidtoken: tr('A bejelentkezésed lejárt. Jelentkezz be újra.'),
    userquotalimit: tr('Elfogyott a tárhelyed a Moodle-oldalon.'),
    filenameexist: tr('Ilyen nevű fájl már van a piszkozatban.'),
    fileoversized: tr('A fájl nagyobb a megengedettnél.'),
    nopermissions: tr('Ehhez nincs jogosultságod.'),
    requireloginerror: tr('Ehhez a kurzushoz nincs hozzáférésed.'),
    errorcoursecontextnotvalid: tr('Ehhez a kurzushoz nincs hozzáférésed.'),
    submissionslocked: tr('A beadás zárolva van.')
  };

  function messageFor(code, fallback) {
    return MESSAGES[code] || fallback || code || tr('Ismeretlen hiba');
  }

  // Encodes nested params the way Moodle's REST server reads them:
  // { courseids: [3], options: [{ name: 'x', value: 1 }] } -> courseids[0]=3&options[0][name]=x&...
  function encode(params, form = new URLSearchParams(), prefix = '') {
    for (const [key, value] of Object.entries(params || {})) {
      if (value === undefined || value === null) continue;
      const name = prefix ? `${prefix}[${key}]` : key;
      if (Array.isArray(value)) {
        value.forEach((v, i) => {
          if (v !== null && typeof v === 'object') encode(v, form, `${name}[${i}]`);
          else form.append(`${name}[${i}]`, scalar(v));
        });
      } else if (typeof value === 'object') {
        encode(value, form, name);
      } else {
        form.append(name, scalar(value));
      }
    }
    return form;
  }
  const scalar = (v) => (typeof v === 'boolean' ? (v ? '1' : '0') : String(v));

  const noConnection = () => new MoodleError('network', tr('Nem sikerült elérni a Moodle-oldalt. Ellenőrizd a címet és az internetkapcsolatot.'), { network: true });

  async function readJson(response) {
    const text = await response.text().catch(() => { throw noConnection(); }); // it broke in the middle
    try {
      return JSON.parse(text);
    } catch {
      throw new MoodleError('invalidresponse', tr('A Moodle-oldal nem a várt választ adta. Ellenőrizd a címet.'));
    }
  }

  /**
   * limit    how long to wait, in milliseconds. Only for reading: what is given up while writing can still have arrived
   * signal   stops it, when the user does not want it any more
   */
  const within = ({ limit = 0, signal }) => (signal ? { signal } : limit && AbortSignal.timeout ? { signal: AbortSignal.timeout(limit) } : {});
  async function post(url, body, options = {}) {
    let response;
    try {
      response = await fetch(url, {
        method: 'POST', body, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer',
        ...within(options)
      });
    } catch {
      throw noConnection();
    }
    if (!response.ok) {
      throw new MoodleError(`http${response.status}`, tr('A Moodle-oldal hibát jelzett (HTTP {1}).', response.status));
    }
    return readJson(response);
  }

  // REST errors are { exception, errorcode, message }; AJAX_SCRIPT endpoints
  // (token.php, upload.php) send { error, errorcode }.
  function errorFrom(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    if (data.exception || data.error) {
      const code = data.errorcode || '';
      const raw = data.message || data.error || '';
      return new MoodleError(code, messageFor(code, raw), { auth: code === 'invalidtoken', told: true });
    }
    return null;
  }

  async function login(site, username, password) {
    const body = new URLSearchParams({ username, password, service: SERVICE });
    const data = await post(`${site}/login/token.php`, body);
    const err = errorFrom(data);
    if (err) throw err;
    if (!data || typeof data.token !== 'string' || !data.token) {
      throw new MoodleError('notoken', tr('A Moodle-oldal nem adott tokent.'));
    }
    // privatetoken is deliberately dropped: the app never needs it.
    return data.token;
  }

  function createClient(site, token) {
    async function rawCall(wsfunction, params, options) {
      const body = encode(params);
      body.append('wstoken', token);
      body.append('wsfunction', wsfunction);
      body.append('moodlewsrestformat', 'json');
      const url = `${site}/webservice/rest/server.php?moodlewsrestformat=json&wsfunction=${encodeURIComponent(wsfunction)}`;
      const data = await post(url, body, options);
      const err = errorFrom(data);
      if (err) throw err;
      return data;
    }

    // While the user has something to do on the website first, Moodle does not say so to every question: the lists of
    // courses are empty, as if there were none, and a course is just "not valid". The calendar tells which it is.
    const COURSE_LISTS = ['core_enrol_get_users_courses', 'mod_assign_get_assignments'];
    const hasNoCourses = (data) => (Array.isArray(data) ? data : data?.courses)?.length === 0;
    async function askCalendar() {
      try {
        await rawCall('core_calendar_get_action_events_by_timesort', { timesortfrom: Math.floor(Date.now() / 1000), limitnum: 1 });
      } catch (err) {
        if (err.onSite || err.network) throw err;
      }
    }

    // An expired token arrives as the generic "accessexception", which also covers
    // other refusals. Re-probe site info: if that fails too, the token is dead.
    async function call(wsfunction, params = {}, options = {}) {
      try {
        const data = await rawCall(wsfunction, params, options);
        if (COURSE_LISTS.includes(wsfunction) && hasNoCourses(data)) await askCalendar();
        return data;
      } catch (err) {
        if (err.errorcode === 'errorcoursecontextnotvalid') await askCalendar();
        if (err instanceof MoodleError && err.errorcode === 'accessexception' && wsfunction !== 'core_webservice_get_site_info') {
          try {
            await rawCall('core_webservice_get_site_info', {});
          } catch (probe) {
            if (probe instanceof MoodleError && (probe.auth || probe.errorcode === 'accessexception')) {
              throw new MoodleError(probe.errorcode, messageFor('invalidtoken'), { auth: true });
            }
          }
        } else if (err instanceof MoodleError && err.errorcode === 'accessexception') {
          throw new MoodleError(err.errorcode, messageFor('invalidtoken'), { auth: true });
        }
        throw err;
      }
    }

    // Uploads files into one draft area, a new one without an itemid: { itemid, names }, as Moodle calls them. A file-level
    // error (oversized, duplicate name) comes back inside a 200 response and is thrown here.
    async function upload(files, itemid = 0, options = {}) {
      const body = new FormData();
      body.append('token', token);
      body.append('filearea', 'draft');
      body.append('itemid', String(itemid));
      files.forEach((f, i) => body.append(`file_${i + 1}`, f.blob, f.name));
      const data = await post(`${site}/webservice/upload.php`, body, options);
      const err = errorFrom(data);
      if (err) throw err;
      if (!Array.isArray(data) || !data.length) throw new MoodleError('uploadfailed', tr('A feltöltés nem sikerült.'));
      const bad = data.find((r) => r && r.error);
      if (bad) {
        throw new MoodleError(bad.errortype || 'uploadfailed', `${bad.filename || tr('Fájl')}: ${messageFor(bad.errortype, bad.error)}`);
      }
      return { itemid: Number(data[0].itemid), names: data.map(({ filename }, i) => filename || files[i]?.name) };
    }

    // Moodle returns file URLs for web-service clients under /webservice/pluginfile.php;
    // a plain /pluginfile.php URL is rewritten. Only URLs on this site get the token.
    function fileUrl(url) {
      let u;
      try {
        u = new URL(url, site + '/');
      } catch {
        return null;
      }
      const siteUrl = new URL(site + '/');
      if (u.origin !== siteUrl.origin) return null;
      const base = siteUrl.pathname.replace(/\/$/, '');
      if (u.pathname.startsWith(`${base}/pluginfile.php/`)) {
        u.pathname = `${base}/webservice/pluginfile.php/` + u.pathname.slice(`${base}/pluginfile.php/`.length);
      }
      if (!u.pathname.startsWith(`${base}/webservice/pluginfile.php/`)) return null;
      u.searchParams.set('token', token);
      return u.toString();
    }

    async function fetchFile(url, options = {}) {
      const signed = fileUrl(url);
      if (!signed) throw new MoodleError('badfileurl', tr('Ez a fájl nem tölthető le az alkalmazásból.'));
      const broken = () => { throw new MoodleError('network', tr('Nem sikerült letölteni a fájlt.'), { network: true }); };
      let response;
      try {
        response = await fetch(signed, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', ...within(options) });
      } catch {
        return broken();
      }
      const blob = await response.blob().catch(broken); // the connection can also break in the middle
      if ((response.headers.get('content-type') || '').includes('application/json')) { // what Moodle says instead of a file, or a file of this kind
        const err = errorFrom(await blob.text().then(JSON.parse).catch(() => null));
        if (err?.errorcode) throw err;
      }
      if (!response.ok) throw new MoodleError(`http${response.status}`, tr('A letöltés nem sikerült (HTTP {1}).', response.status));
      return blob;
    }

    let isLeft = false;
    /** After leave() nothing is asked any more, and what waits for an answer goes no further: nothing of it may get to whoever comes next. */
    const whileHere = (task) => (...args) => new Promise((resolve, reject) => {
      if (!isLeft) task(...args).then((data) => isLeft || resolve(data), (err) => isLeft || reject(err));
    });
    return { site, call: whileHere(call), upload: whileHere(upload), fileUrl, fetchFile: whileHere(fetchFile), leave() { isLeft = true; } };
  }

  const FRESH = 5 * 60000;
  const SETTLED = 6 * 3600000; // for what hardly changes, and for what Moodle refused
  const PATIENCE = 4000; // after that an older answer is better than none, and what is shown from memory says so
  /**
   * Moodle's answers in memory, so that going back and forth asks nothing twice. The app can stay open for days: after
   * a few minutes a question is asked again. When there is trouble, the older answer has to do.
   * `store` keeps them on this device too, for the next time that the app is opened (js/keep.js).
   */
  function createMemory(store = null) {
    /** Whether an answer from `at` does without asking again. The clock can have been put back since. */
    const isGood = (at, age) => Math.abs(Date.now() - at) < age;
    // question -> { at: how fresh it counts, answer: a promise, last: { at, answer } that is there, isOpen: while it is on its way, sent }
    const kept = new Map();
    const refusals = new Map(); // question -> when
    let isLeft = false;
    const isOf = (key, start) => !start || key === start || key.startsWith(`${start} `);
    for (const [key, last] of store?.answers || []) {
      const isOld = [...store.marks].some(([start, at]) => isOf(key, start) && last.at <= at);
      kept.set(key, { at: isOld ? 0 : last.at, answer: Promise.resolve(last.answer), last });
    }

    /** Asks a question. After trouble everything is as it was. */
    function send(key, loader, old) {
      const at = Date.now(); // what was changed after this is not in the answer
      const entry = { at, sent: at, last: old?.last || null, isOpen: true };
      entry.answer = loader().then((answer) => {
        Object.assign(entry, { last: { at, answer }, isOpen: false });
        refusals.delete(key);
        if (kept.get(key) === entry) store?.save(key, entry.last);
        return answer;
      }, (err) => {
        if (err.refused) refusals.set(key, Date.now());
        if (kept.get(key) === entry) {
          if (old) kept.set(key, old);
          else kept.delete(key);
        }
        throw err;
      });
      entry.answer.catch(() => {}); // nobody may be waiting for it any more
      kept.set(key, entry);
      return entry;
    }
    /** The answer that is on its way, or the one before it when there is trouble or it takes long. */
    async function orOlder({ answer, sent, last }, onOld) {
      const SLOW = {};
      let timer = 0;
      const slow = new Promise((resolve) => { timer = setTimeout(resolve, sent + PATIENCE - Date.now(), SLOW); });
      try {
        const first = await Promise.race([answer, slow]);
        if (first !== SLOW) return first;
        if (isLeft) await new Promise(() => {});
        onOld(null, last.at, answer);
      } catch (err) {
        if (err.auth || err.onSite || err.refused) throw err;
        onOld(err, last.at);
      } finally {
        clearTimeout(timer);
      }
      return last.answer;
    }

    return {
      /** Asks all questions of this function again next time, or this one, or every one. Without a connection the answers are still there. */
      expire(start = '') {
        for (const [key, entry] of kept) if (isOf(key, start)) entry.at = 0;
        store?.mark(start);
      },
      /**
       * `age`: how old an answer may be. `must`: an older one is no help, whatever happens; without an age only a new one will do.
       * Otherwise onOld(err, at, later) hears that one from `at` has to do. There was the trouble `err`, or the new one takes long: that is `later`.
       */
      ask(key, loader, { must = false, age = must ? 0 : FRESH, onOld = () => {} } = {}) {
        const old = kept.get(key);
        const entry = old && isGood(old.at, age) ? old : send(key, loader, old);
        return must || !entry.isOpen || !entry.last ? entry.answer : orOlder(entry, onOld);
      },
      /** What `find` looks for in an answer. What is new since that answer is found by asking again. */
      async look(key, loader, find, options) {
        const known = kept.has(key);
        const found = find(await this.ask(key, loader, options));
        return found || !known ? found : find(await this.ask(key, loader, { must: true }));
      },
      /** The last answer and from when it is, or null. */
      peek: (key) => kept.get(key)?.last || null,
      /** The same, but only if it is not to be asked again. */
      fresh(key) {
        const one = kept.get(key);
        return one && !one.isOpen && isGood(one.at, FRESH) ? one.last : null;
      },
      /** Whether Moodle said no to it in the last hours. */
      refusedLately: (key) => Date.now() - (refusals.get(key) || 0) < SETTLED,
      forget(key) {
        kept.delete(key);
        store?.drop(key);
      },
      /** The same as for the client: whoever waits for a new answer does not get an older one any more either. */
      leave() { isLeft = true; }
    };
  }

  const MOST = 50; // Moodle tells no more deadlines at once
  /** Two weeks back. From the start of the day, so that a question with it stays the same all day. */
  const lately = () => Math.floor(new Date().setHours(0, 0, 0, 0) / 1000) - 14 * 86400;
  /**
   * What the app asks, each in one place, so that two pages that need the same answer ask once.
   * Every question is [function, parameters].
   */
  const questions = (session) => ({
    courses: () => ['core_enrol_get_users_courses', { userid: session.userid, ...(Number(session.version) >= 2021051700 ? { returnusercount: false } : {}) }],
    /** What has a deadline. */
    events: () => ['core_calendar_get_action_events_by_timesort', { timesortfrom: lately(), limitnum: MOST }],
    /** What is in the calendar for this user alone. Since Moodle 4.5 more time for an assignment is there. Null for an older one: it has nothing to tell. */
    ownEvents: () => ((Number(session.version) || Infinity) < 2024100700 ? null : ['core_calendar_get_calendar_events', { options: { userevents: true, siteevents: false, timestart: lately() } }]),
    /** One entry with everything in it. Those of the question before have little more than a number and a time. */
    event: (eventid) => ['core_calendar_get_calendar_event_by_id', { eventid }],
    contents: (courseid) => ['core_course_get_contents', { courseid }],
    /** The assignments of one course, also for whoever looks after it without being enrolled, or those of all. */
    assignments: (courseid) => ['mod_assign_get_assignments', courseid ? { courseids: [courseid], includenotenrolledcourses: true } : {}],
    /** Those of the courses where the user grades. */
    gradable: () => ['mod_assign_get_assignments', { capabilities: ['mod/assign:grade'] }],
    status: (assignid, groupid) => ['mod_assign_get_submission_status', groupid ? { assignid, groupid } : { assignid }],
    overview: (courseid) => [OVERVIEW, { courseid, modname: 'assign' }],
    groups: (cmid) => [GROUPS, { cmid }],
    module: (cmid) => ['core_course_get_course_module', { cmid }],
    month: (year, month) => ['core_calendar_get_calendar_monthly_view', { year, month, includenavigation: false }],
    gradeTotals: () => ['gradereport_overview_get_course_grades', { userid: session.userid }],
    grades: (courseid) => ['gradereport_user_get_grade_items', { courseid, userid: session.userid }],
    forum: (forumid, page = 0) => ['mod_forum_get_forum_discussions', { forumid, page, perpage: 50 }],
    posts: (discussionid) => ['mod_forum_get_discussion_posts', { discussionid, sortby: 'created', sortdirection: 'ASC' }]
  });
  /** What an answer is remembered under. The day in a question is left out: without a connection the answer of yesterday has to do. */
  const keyOf = ([name, args]) => `${name} ${JSON.stringify(args, (key, value) => (/^time(sortfrom|start)$/.test(key) ? undefined : value))}`;

  // ---------------------------------------------------------------- what the answers mean
  const opens = (event) => /^(open|meeting_start)/.test(event.eventtype || '');
  /**
   * "<activity> is due": the date says that already. The rest Moodle says best: it opens, it is due to be graded, it is due later for this user.
   * Of an online lesson it has only half a sentence, "<activity> is scheduled for".
   */
  const eventName = (event) => (/^(due|close|meeting_start|)$/.test(event.eventtype || '') && event.activityname) || event.name;
  const timeOf = (event) => event.timesort || event.timestart;

  function idIn(url) {
    try { return Number(new URL(url).searchParams.get('id')) || 0; } catch { return 0; }
  }
  /** What the pages need of an event, from the deadlines and from the calendar alike. `text` makes plain text of what Moodle wrote. */
  function eventOf(event, text = String) {
    const url = event.url || event.viewurl || '';
    const inCourse = event.course?.id > 1; // 1 is the front page of the site
    return {
      id: event.id, name: text(eventName(event) || ''), time: timeOf(event), type: event.modulename || '', opens: opens(event),
      own: /^(due|extension)$/.test(event.eventtype || ''), // the user is to hand it in
      courseid: inCourse ? event.course.id : 0, course: inCourse ? text(event.course.fullname || '') : '', url, cmid: event.modulename ? idIn(url) : 0
    };
  }
  /** Whether nothing is to be done about it after its time: it has opened or begun, Moodle takes nothing (any more), or all of it is graded. */
  const isDone = (event) => opens(event) || event.action?.actionable === false || (event.eventtype === 'gradingdue' && event.action?.itemcount === 0);
  const isExtension = ({ eventtype }) => eventtype === 'extension';
  /** The day in Moodle's list that everybody has for what this user got more time for. */
  const oldDay = (answer, { url }) => (answer?.events || []).find((event) => event.eventtype === 'due' && event.url === url);
  /**
   * What has a deadline, the earliest first. Moodle's list has only the old day of whoever got more time. The new one is an entry of its own,
   * and comes in `longer`. The later of the two counts, for the teacher can also have put it off for everybody since then. An entry without
   * an action is for work that is handed in: then neither counts.
   */
  function deadlinesOf(answer, now, text, longer = []) {
    const all = new Map([...(answer?.events || []), ...longer].map((event) => [event.id, event]));
    for (const event of [...all.values()].filter(isExtension)) {
      const both = [event, oldDay(answer, event)].filter(Boolean).sort((a, b) => timeOf(b) - timeOf(a));
      for (const { id } of event.action ? both.slice(1) : both) all.delete(id);
    }
    return [...all.values()].filter((event) => timeOf(event) >= now || !isDone(event))
      .map((event) => eventOf(isExtension(event) ? { ...event, eventtype: 'due' } : event, text)).sort((a, b) => a.time - b.time);
  }
  /** There can be more of them than Moodle has told. */
  const isCut = (answer) => (answer?.events || []).length >= MOST;
  /**
   * What is on a day, the earliest first, from the answers for its month and the ones beside it. Moodle has sorted them into days too, but
   * into those of the time zone that it knows: elsewhere midnight is a time of the day before, and the wrong day would stand beside it.
   */
  function onDay(answers, day) {
    const all = answers.flatMap((answer) => answer?.weeks || []).flatMap((week) => week.days || []).flatMap((one) => one.events || []);
    const [from, to] = [0, 1].map((n) => new Date(day.getFullYear(), day.getMonth(), day.getDate() + n) / 1000);
    return [...new Map(all.map((event) => [event.id, event])).values()].filter(({ timestart, timeduration = 0 }) => timestart < to && timestart + timeduration >= from)
      .sort((a, b) => timeOf(a) - timeOf(b));
  }

  // ---- grades
  const NONE = /^(-|–|)$/;
  /** The grades of a course: how the user stands in all of it, and what was graded one by one. No grade yet is ''. */
  function gradesOf(answer, text) {
    const all = (answer?.usergrades?.[0]?.gradeitems || []).map((item) => {
      const [grade, percentage] = [item.gradeformatted, item.percentageformatted].map((one) => text(one || '')).map((one) => (NONE.test(one) ? '' : one));
      const isTotal = item.itemtype === 'course' || item.itemtype === 'category';
      return {
        isTotal, isWhole: item.itemtype === 'course', grade, percentage, range: text(item.rangeformatted || ''), feedback: text(item.feedback || ''),
        name: text(item.itemname || '') || (item.itemtype === 'course' ? tr('Kurzus összesen') : isTotal ? tr('Kategória összesen') : tr('Névtelen'))
      };
    });
    const totals = all.filter((item) => item.isTotal && item.grade);
    return { total: totals.find((item) => item.isWhole) || totals[0] || null, rows: all.filter((item) => !item.isTotal) };
  }
  /** Course -> how the user stands in it. Courses without a grade are left out. */
  const totalsOf = (answer, text) => new Map((answer?.grades || []).map(({ courseid, grade }) => [courseid, text(grade || '')]).filter(([, grade]) => !NONE.test(grade)));

  // ---- forums
  /** The posts of a discussion, each reply after what it answers: [{ post, depth }]. */
  function threadOf(answer) {
    const when = (post) => post.timecreated ?? post.timemodified ?? 0; // one that is still hidden from the user only says when it was changed
    const posts = (answer.posts || []).filter((post) => !post.isdeleted).sort((a, b) => when(a) - when(b) || a.id - b.id);
    const ids = new Set(posts.map((post) => post.id));
    const above = (post) => (ids.has(post.parentid) ? post.parentid : 0);
    const [thread, seen] = [[], new Set()];
    function walk(post, depth) {
      if (seen.has(post.id)) return;
      seen.add(post.id);
      thread.push({ post, depth });
      for (const reply of posts) if (above(reply) === post.id) walk(reply, depth + 1);
    }
    for (const post of posts) if (!above(post)) walk(post, 0);
    for (const post of posts) walk(post, 0); // what answers itself in a circle
    return thread;
  }
  /** Whether a post of the user's is there. Moodle lays its text out anew, so only the words count. */
  function hasPosted(answer, { parentid, userid, text }, toText) {
    const words = (one) => one.replace(/\s+/g, '');
    return (answer?.posts || []).some((post) => post.parentid === parentid && post.author?.id === userid && words(toText(post.message)) === words(text));
  }

  const OVERVIEW = 'core_courseformat_get_overview_information'; // Moodle 5.1 and later
  const GROUPS = 'core_group_get_activity_allowed_groups';

  /**
   * The numbers of an assignment in the overview of its course, null when the user does not grade it, undefined when
   * the overview does not have it.
   */
  function inOverview(data, cmid) {
    const activity = (data?.activities || []).find((one) => one.cmid === cmid);
    if (!activity) return undefined;
    const items = new Map((activity.items || []).map((item) => [item.key, item]));
    let works = null;
    try {
      works = JSON.parse(items.get('submissions')?.contentjson);
    } catch {
      // Nothing about works: the user does not grade them.
    }
    if (activity.haserror || works?.value == null) return null;
    const submitted = Number(works.value) || 0;
    // All of them stand only in Moodle's sentence: "20, összesen 22" or "20 of 22".
    const numbers = (String(works.content ?? '').replace(/<[^>]*>/g, ' ').match(/\d+/g) || []).map(Number);
    const at = numbers.indexOf(submitted);
    if (at >= 0) numbers.splice(at, 1);
    const total = at >= 0 && numbers.length === 1 && numbers[0] >= submitted ? numbers[0] : 0;
    return { submitted, total, waiting: Number(items.get('actions')?.alertcount) || 0 };
  }

  /**
   * The sections of a course. A section inside a section comes at the end of Moodle's answer, and where it belongs there is a row that
   * leads nowhere: here the section hangs on that row.
   */
  function sectionsOf(answer) {
    const rows = new Map(answer.flatMap((s) => s.modules || []).filter((m) => m.modname === 'subsection').map((m) => [m.instance, m]));
    return answer.filter((s) => {
      const row = s.component === 'mod_subsection' && rows.get(s.itemid);
      if (row) row.section = s;
      return !row;
    });
  }

  // What a student has handed in. Saving replaces all of it, so nothing of it may be overlooked.
  /** Whether [html] has nothing in it. A pasted photo is an answer too, although it has no letters. */
  const isBlank = (html) => !String(html || '').replace(/<\/?(p|br|div|span)\b[^>]*>|&nbsp;|\s/gi, '');
  /** Whether [html] has more in it than its words. */
  const hasMore = (html) => /<(img|iframe|video|audio|table|object|embed|svg|math)\b/i.test(html || '');
  /** The answer in Moodle's [status] of the assignment, with its files and its text. */
  function answerOf(assignment, status) {
    const last = status.lastattempt || {};
    const submission = (assignment.teamsubmission && last.teamsubmission) || last.submission || last.teamsubmission || null;
    const plugin = (type) => submission?.plugins?.find((p) => p.type === type);
    return {
      submission,
      files: plugin('file')?.fileareas?.find((area) => area.area === 'submission_files')?.files || [],
      text: plugin('onlinetext')?.editorfields?.[0]?.text || ''
    };
  }
  /** Whether an answer is still the one that was seen before. */
  function sameAnswer(before, now) {
    const [a, b] = [before, now].map(({ text, files }) => JSON.stringify([text, files.map((f) => [f.filepath, f.filename, f.filesize, f.timemodified])]));
    return a === b;
  }

  root.BMApi = { login, createClient, createMemory, MoodleError, wordsOf, messageFor, encode, deadlinesOf, oldDay, isExtension, isCut, eventName, eventOf, onDay, gradesOf, totalsOf, threadOf, hasPosted, inOverview, sectionsOf, isBlank, hasMore, answerOf, sameAnswer, questions, keyOf, FRESH, SETTLED, PATIENCE };
})(globalThis);

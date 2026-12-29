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
      // Moodle itself said no to this one question, and would say it again. Everything else is trouble that passes.
      this.refused = told && !auth && !this.onSite && !TROUBLE.test(this.errorcode);
    }
  }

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

  async function readJson(response) {
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new MoodleError('invalidresponse', tr('A Moodle-oldal nem a várt választ adta. Ellenőrizd a címet.'));
    }
  }

  async function post(url, body) {
    let response;
    try {
      response = await fetch(url, { method: 'POST', body, credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
    } catch {
      throw new MoodleError('network', tr('Nem sikerült elérni a Moodle-oldalt. Ellenőrizd a címet és az internetkapcsolatot.'), { network: true });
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
    async function rawCall(wsfunction, params) {
      const body = encode(params);
      body.append('wstoken', token);
      body.append('wsfunction', wsfunction);
      body.append('moodlewsrestformat', 'json');
      const url = `${site}/webservice/rest/server.php?moodlewsrestformat=json&wsfunction=${encodeURIComponent(wsfunction)}`;
      const data = await post(url, body);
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
    async function call(wsfunction, params = {}) {
      try {
        const data = await rawCall(wsfunction, params);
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

    // Uploads files into one draft area; returns its itemid. A file-level error
    // (oversized, duplicate name) comes back inside a 200 response and is thrown here.
    async function upload(files, itemid = 0) {
      const body = new FormData();
      body.append('token', token);
      body.append('filearea', 'draft');
      body.append('itemid', String(itemid));
      files.forEach((f, i) => body.append(`file_${i + 1}`, f.blob, f.name));
      const data = await post(`${site}/webservice/upload.php`, body);
      const err = errorFrom(data);
      if (err) throw err;
      if (!Array.isArray(data) || !data.length) throw new MoodleError('uploadfailed', tr('A feltöltés nem sikerült.'));
      const bad = data.find((r) => r && r.error);
      if (bad) {
        throw new MoodleError(bad.errortype || 'uploadfailed', `${bad.filename || tr('Fájl')}: ${messageFor(bad.errortype, bad.error)}`);
      }
      return Number(data[0].itemid);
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

    async function fetchFile(url) {
      const signed = fileUrl(url);
      if (!signed) throw new MoodleError('badfileurl', tr('Ez a fájl nem tölthető le az alkalmazásból.'));
      let response;
      try {
        response = await fetch(signed, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      } catch {
        throw new MoodleError('network', tr('Nem sikerült letölteni a fájlt.'), { network: true });
      }
      const type = response.headers.get('content-type') || '';
      if (type.includes('application/json')) {
        const err = errorFrom(await readJson(response));
        if (err) throw err;
      }
      if (!response.ok) throw new MoodleError(`http${response.status}`, tr('A letöltés nem sikerült (HTTP {1}).', response.status));
      return response.blob();
    }

    return { site, call, upload, fileUrl, fetchFile };
  }

  const FRESH = 5 * 60000;
  /**
   * Moodle's answers in memory, so that going back and forth asks nothing twice. The app can stay open for days: after
   * a few minutes a question is asked again. When there is trouble, the older answer has to do.
   * @param {(err: Error) => void} [onOld] is told about it, so that the page can say so
   */
  function createMemory(onOld = () => {}) {
    const kept = new Map(); // question -> { at, answer }
    return {
      /** Asks this question again next time, or every one. Without a connection the answers are still there. */
      expire(key) {
        for (const [one, answer] of kept) if (key === undefined || one === key) answer.at = 0;
      },
      /** `must`: only a fresh answer will do. */
      ask(key, loader, must = false) {
        const old = kept.get(key);
        if (old && !must && Date.now() - old.at < FRESH) return old.answer;
        const answer = loader().catch((err) => {
          if (kept.get(key)?.answer === answer) {
            if (old) kept.set(key, old);
            else kept.delete(key);
          }
          if (!old || must || err.auth || err.onSite || err.refused) throw err;
          onOld(err);
          return old.answer;
        });
        kept.set(key, { at: Date.now(), answer });
        return answer;
      },
      /** What `find` looks for in an answer. What is new since that answer is found by asking again. */
      async look(key, loader, find) {
        const known = kept.has(key);
        const found = find(await this.ask(key, loader));
        return found || !known ? found : find(await this.ask(key, loader, true));
      }
    };
  }

  // ---------------------------------------------------------------- what the answers mean
  /** A quiz that opens, or an online lesson that begins. Once that has happened, it is not a deadline that is over. */
  const isOver = (event, now) => /^(open|meeting_start)/.test(event.eventtype || '') && event.timesort < now;

  /**
   * "<activity> is due": the date says that already. The rest Moodle says best: it opens, it is due to be graded.
   * Of an online lesson it has only half a sentence, "<activity> is scheduled for".
   */
  const eventName = (event) => (/^(due|close|meeting_start|)$/.test(event.eventtype || '') && event.activityname) || event.name;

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
   * How the class stands with an assignment, or null for whoever does not grade it. When there is trouble it fails, for
   * that is not the same as null. The overview of the course has the right numbers. An older Moodle has only those of the
   * assignment's own answer: it counts a person in two groups twice, no groups that hand in together, and tells them also
   * to whoever may only look.
   * @param {{ call: Function }} client
   * @param {(name: string) => boolean} has whether the site offers a function
   * @param {object} status the answer of mod_assign_get_submission_status
   */
  async function gradingOf(client, has, courseid, assignment, status) {
    const own = status.gradingsummary;
    if (status.lastattempt && !own) return null; // hands it in and does not grade it
    const unlessRefused = (answer) => answer.catch((err) => {
      if (!err.refused) throw err;
      return null;
    });
    if (has(OVERVIEW)) {
      const found = inOverview(await unlessRefused(client.call(OVERVIEW, { courseid, modname: 'assign' })), assignment.cmid);
      if (found !== undefined) return found && { ...found, total: found.total || Number(own?.participantcount) || 0 };
    }
    let sums = own ? [own] : [];
    // Where groups are separate, Moodle says nothing until it is asked about one of those that the user may see.
    if (!own && has(GROUPS)) {
      const { groups } = await unlessRefused(client.call(GROUPS, { cmid: assignment.cmid })) || {};
      const answers = await Promise.all((groups || []).map((group) => unlessRefused(client.call('mod_assign_get_submission_status', { assignid: assignment.id, groupid: group.id }))));
      sums = answers.map((answer) => answer?.gradingsummary).filter(Boolean);
    }
    if (!sums.length) return null;
    const sum = (key) => sums.reduce((n, one) => n + (Number(one[key]) || 0), 0);
    return {
      submitted: sum('submissionssubmittedcount'), total: sum('participantcount'),
      waiting: Number(assignment.grade) === 0 ? 0 : sum('submissionsneedgradingcount') // without a grade to give, nothing waits for one
    };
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

  root.BMApi = { login, createClient, createMemory, MoodleError, messageFor, encode, isOver, eventName, gradingOf, sectionsOf, isBlank, hasMore, answerOf, sameAnswer, FRESH };
})(globalThis);

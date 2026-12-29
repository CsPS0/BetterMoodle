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

  class MoodleError extends Error {
    constructor(errorcode, message, { auth = false, network = false } = {}) {
      super(message || errorcode || tr('Ismeretlen hiba'));
      this.name = 'MoodleError';
      this.errorcode = errorcode || '';
      this.auth = auth; // token no longer valid: the app sends the user back to login
      this.network = network;
      // Until the user has done what the message says on Moodle's website, Moodle refuses everything with this.
      this.onSite = ['forcepasswordchangenotice', 'usernotfullysetup', 'sitepolicynotagreed'].includes(this.errorcode);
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
      return new MoodleError(code, messageFor(code, raw), { auth: code === 'invalidtoken' });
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

  root.BMApi = { login, createClient, MoodleError, messageFor, encode };
})(globalThis);

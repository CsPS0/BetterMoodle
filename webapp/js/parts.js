// BetterMoodle web app: parts of several pages that know about courses, files and activities.
'use strict';

globalThis.BMParts = (() => {
  const { h, icon, iconButton, moduleIcon, safeHref, fileSize } = BMUi;
  const { tr } = BetterMoodleI18n;
  const Covers = BetterMoodleCovers;

  /** Opens beside this page. Links of Moodle never learn where they were opened from. */
  const out = (href) => ({ href, target: '_blank', rel: 'noopener' });

  // ---------------------------------------------------------------- courses
  /** A course at a glance: its textbook, or in the original look a bar in its colour. `labelled`: with its name on it. */
  function cover(id, name = '', labelled = false) {
    if (BMApp.original) return h('i', { class: 'stripe', 'aria-hidden': 'true', style: { '--bar': BMLook.barOf(id) } });
    const label = labelled ? h('span', { class: 'cover-label' }, BMApp.nameOf(id, name)) : null;
    const [plate, ink] = (label && id && Covers.labelColours(id)) || [];
    if (plate) Object.assign(label.style, { background: plate, color: ink });
    return h('span', { class: 'cover', 'aria-hidden': 'true' }, id ? Covers.draw(id, BMApp.titleOf(id, name), labelled) : null, label);
  }

  /** How far a course is, as a ring around nothing. */
  function ring(percent, id) {
    const svg = icon('todo', 'ring');
    svg.style.setProperty('--bar', BMLook.barOf(id));
    svg.setAttribute('viewBox', '0 0 18 18');
    const circle = () => {
      const el = document.createElementNS(svg.namespaceURI, 'circle');
      for (const [name, value] of Object.entries({ cx: 9, cy: 9, r: 7.5, pathLength: 100 })) el.setAttribute(name, value);
      return el;
    };
    const done = circle();
    done.setAttribute('stroke-dasharray', `${percent} 100`);
    svg.replaceChildren(circle(), done);
    return svg;
  }

  function courseRow({ id, title, progress, favourite }) {
    const share = progress === null ? null : h('span', { class: 'share', role: 'img', 'aria-label': tr('Haladás: {1}%', progress) }, `${progress}%`);
    const star = favourite ? h('span', { class: 'star', title: tr('Kedvenc'), role: 'img', 'aria-label': tr('Kedvenc') }, icon('star')) : null;
    return h('a', { class: 'row', href: `#/course/${id}`, title }, cover(id),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title two-lines' }, BMApp.nameOf(id))), star, share, BMApp.original && share ? ring(progress, id) : null);
  }

  /** The first letters of a name, in the place of a photo. */
  const face = (name) => h('span', { class: 'face', 'aria-hidden': 'true' }, name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toLocaleUpperCase());

  // ---------------------------------------------------------------- the top of a page
  /** On a phone: the title of a tab, on a band that runs to both edges. */
  const band = (title, more = null, below = null) => h('header', { class: 'band' }, h('div', { class: 'band-top' }, h('h1', null, title), more), below);
  /** On a computer. */
  const pageHead = (pic, title, ...more) => h('header', { class: 'page-head' }, BMApp.original ? icon(pic) : null, h('h1', null, title), more);
  /** On a computer, for a course and what is in it: the whole book stands on the edge of the card. */
  const bookHead = ({ course, back: [href, text], title, rename = null, after = null, below = null }) => h('header', { class: 'book-head' }, cover(course),
    h('div', { class: 'book-head-in' }, h('a', { class: 'way-back', href }, icon('back'), text),
      h('div', { class: 'name-line' }, h('h1', { class: rename ? null : 'grow', title }, title), rename, after), below));
  const renameButton = (id) => iconButton('pencil', tr('Átnevezés'), () => BMDialogs.rename(id), { id: 'rename' });
  /** Leads to the same thing in Moodle: as a button on a computer, as a drawing in the title bar of a phone. */
  function inMoodle(url) {
    const text = tr('Megnyitás a Moodle-ben');
    if (!url) return null;
    return BMApp.wide ? h('a', { class: 'btn', ...out(url) }, icon('external'), text) : h('a', { class: 'icon-btn', ...out(url), title: text, 'aria-label': text }, icon('external'));
  }

  /** What belongs to the user and to this app: the tab Profil of a phone, the name at the bottom of the menu. */
  const meEntries = () => [
    { pic: 'theme', text: tr('Megjelenés'), note: tr('Téma, borítók, rövid nevek'), act: BMDialogs.look },
    BMDialogs.installed() ? null : { pic: 'download', text: tr('Telepítés'), note: tr('Saját ikonnal, külön ablakban indul'), act: BMDialogs.install },
    { pic: 'globe', text: tr('Moodle weboldal'), note: tr('Üzenetek, tesztek és minden más'), href: `${BMApp.session.site}/my/` },
    { pic: 'alert', text: tr('Hibabejelentés'), act: BMDialogs.report },
    { pic: 'signout', text: tr('Kijelentkezés'), act: BMDialogs.signOut }
  ].filter(Boolean);

  // ---------------------------------------------------------------- files
  function save(blob, name) {
    // An iPhone offers to open what comes down, and that would be a page of this app. What can carry a script comes as mere bytes.
    const url = URL.createObjectURL(/\bhtml\b|[+/]xml\b/i.test(blob.type) ? blob.slice(0, blob.size, 'application/octet-stream') : blob);
    const link = h('a', { href: url, download: name || 'fajl', hidden: true });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }
  /** Brings a file onto the device. `then`: what else happens when it is there. */
  const download = (file, button, then = null) => BMApp.work(button, async () => {
    BMApp.announce(tr('Letöltés: {1}…', file.filename));
    save(await BMApp.client.fetchFile(file.fileurl), file.filename);
    BMApp.announce(tr('Letöltve: {1}', file.filename), 'success');
    then?.();
  });
  /** `text`: written on the button, otherwise it is a drawing only. */
  function downloadButton(file, text = '', { more = '', then = null } = {}) {
    if (!BMApp.session.downloadfiles) return null;
    const label = tr('Letöltés: {1}', file.filename);
    return h('button', { class: `${text ? 'btn' : 'icon-btn'} ${more}`.trim(), type: 'button', title: label, 'aria-label': label, onclick: (event) => download(file, event.currentTarget, then) }, icon('download'), text ? h('span', null, text) : null);
  }
  const fileRow = (file, then = null) => h('div', { class: 'file' }, icon('file'),
    h('span', { class: 'file-name', title: file.filename }, h('b', null, file.filename), ' ', h('small', { class: 'num' }, fileSize(file.filesize))), downloadButton(file, '', { then }));
  /** Files with the folders that they are in. */
  function fileList(files, then = null) {
    const folders = new Map();
    for (const file of files) folders.set(file.filepath || '/', [...(folders.get(file.filepath || '/') || []), file]);
    return [...folders].sort(([a], [b]) => BetterMoodleI18n.compare(a, b)).map(([path, some]) => [path === '/' ? null : h('b', { class: 'file-folder' }, path.replace(/^\/|\/$/g, '')), some.map((file) => fileRow(file, then))]);
  }

  // ---------------------------------------------------------------- what has a date
  const PAGES = { assign: 'assign', forum: 'forum', page: 'page', folder: 'page', resource: 'page', supervideo: 'video' };
  /** The page of this app for a kind of activity, or null when it opens on Moodle's website. */
  const pageOf = (type) => (PAGES[type] && BMApp.offers(PAGES[type]) && (type !== 'supervideo' || BMApp.has('mod_supervideo_get_playback_data')) ? PAGES[type] : null);
  /** Where something with a date leads. */
  function lead({ type, courseid, cmid, url }) {
    if (courseid && cmid && pageOf(type)) return { href: `#/${pageOf(type)}/${courseid}/${cmid}` };
    const href = safeHref(url);
    return href ? out(href) : {};
  }
  /** What it is, and in which course. */
  const words = ({ name, courseid, course }, ...more) => h('span', { class: 'row-main' }, h('span', { class: 'row-title two-lines', title: name }, name), h('span', { class: 'row-meta' }, BMApp.nameOf(courseid, course)), more);

  /** One deadline: what it is on the left, how long there is on the right. */
  function eventRow(event) {
    const { main, small, late, soon } = BMDates.dueSide(event.time);
    return h('a', { class: 'row deadline', ...lead(event) }, cover(event.courseid, event.course), words(event),
      h('span', { class: 'when' }, h('b', { class: late ? 'is-late' : soon ? 'is-soon' : null }, main), h('span', null, small)));
  }
  /** The same in the original look, with the time in front. `day`: and the day, where no title says it. */
  function timeRow(event, day = false) {
    const late = day && event.time < BMDates.now();
    return h('a', { class: `row deadline${late ? ' is-late' : ''}`, ...lead(event) },
      h('span', { class: 'before' }, day ? h('span', null, BMDates.shortDay(event.time)) : null, h('span', null, BMDates.time(event.time))),
      cover(event.courseid), words(event), event.type ? icon(moduleIcon(event.type), 'icon-dim') : null);
  }
  /** Under a day of the calendar: the day is known, and what is over there may well have been done. */
  const dayRow = (event) => (BMApp.original ? timeRow(event)
    : h('a', { class: 'row deadline', ...lead(event) }, cover(event.courseid, event.course), words(event), h('span', { class: 'when' }, h('b', null, BMDates.time(event.time)))));

  // ---------------------------------------------------------------- assignments
  const assignmentUrl = (a) => `${BMApp.session.site}/mod/assign/view.php?id=${a.cmid}`;
  /** Where the works stand that were handed in, on Moodle's website. */
  const worksOf = (a) => `${assignmentUrl(a)}&action=grading`;
  const toAssignment = (a) => lead({ type: 'assign', courseid: a.course, cmid: a.cmid, url: assignmentUrl(a) });
  /** What a page says when some of the assignments could not be asked about, or even their list is an older one. */
  const late = (trouble, at) => trouble && { err: trouble, at, why: at || trouble.network ? '' : tr('Néhány feladat állapotát most nem sikerült lekérdezni.') };
  /** One assignment: what it is on the left, how it stands on the right (js/tasks.js). `part`: the part of the list that it is in. */
  function taskRow(task, part, now, props = {}) {
    const { a } = task;
    const side = (lines) => h('span', { class: 'when' }, lines);
    let end;
    if (BMApp.original) {
      const { when, state, tone } = BMTasks.stateSide(task, part, now);
      end = side([when ? h('span', null, when) : null, state.map((line) => h('span', { class: tone && `is-${tone}` }, line))]);
    } else {
      const { main, small, tone, tight } = BMTasks.sideOf(task, part, now);
      const text = tight ? [h('span', { class: 'when-roomy' }, main), h('span', { class: 'when-tight' }, tight)] : main;
      end = side([main ? h('b', { class: tone && `is-${tone}` }, text) : null, small.map((line) => h('span', null, line))]);
    }
    return h('a', { class: 'row deadline', ...toAssignment(a), ...props }, cover(a.course, a.coursename), words({ name: a.name, courseid: a.course, course: a.coursename }), end);
  }

  // ---------------------------------------------------------------- activities
  const VIEWS = { assign: 'assignid', resource: 'resourceid', folder: 'folderid', page: 'pageid', forum: 'forumid', supervideo: 'supervideoid', url: 'urlid' };
  /** An activity of a course. One that is newer than the last answer is found by asking again. */
  const findModule = (courseid, cmid, fits = (one) => one.id === cmid) => BMApp.look(BMApp.q.contents(courseid), (sections) => sections.flatMap((one) => one.modules || []).find(fits));
  /** What to say when there is no such activity (any more). */
  const missing = (what) => new BMApi.MoodleError('notfound', `${what}. ${tr('Lehet, hogy a tanár elrejtette vagy törölte.')}`);
  /** Tells Moodle that the user has looked at an activity. For some of them that is all there is to be done. */
  function seen({ modname, instance }) {
    const name = `mod_${modname}_view_${modname}`;
    if (!VIEWS[modname] || !instance || !BMApp.has(name)) return;
    const { memory } = BMApp;
    BMApp.client.call(name, { [VIEWS[modname]]: instance }).then(() => memory.expire('core_course_get_contents'), () => {});
  }

  // ---------------------------------------------------------------- links into this Moodle
  // An address in Moodle does not say which course it is in, so Moodle is asked.
  async function activityAt({ type, cmid }) {
    const { cm } = await BMApp.ask(BMApp.q.module(cmid));
    return `#/${pageOf(type)}/${cm.course}/${cmid}`;
  }
  async function topicAt({ discussion, post }) {
    const { courseid, forumid } = await BMApp.ask(BMApp.q.posts(discussion));
    const forum = await findModule(courseid, 0, (one) => one.modname === 'forum' && one.instance === forumid);
    return `#/forum/${courseid}/${forum.id}/${discussion}${post ? `/${post}` : ''}`;
  }
  let followed = null; // the link that is being looked up: { url, here }
  const isFollowed = (url) => followed?.url === url && followed.here();
  function follow(next) {
    followed = next;
    for (const link of document.querySelectorAll('a[aria-disabled]')) link.removeAttribute('aria-disabled');
  }
  /** Opens here what an address shows, or beside this page when it is not found: Moodle says best what has become of it. */
  async function openHere(event, place, url) {
    if ((!place.discussion && !BMApp.has('core_course_get_course_module')) || event.button || event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    if (isFollowed(url)) return;
    const mine = { url, here: BMApp.here() };
    follow(mine);
    event.currentTarget.setAttribute('aria-disabled', 'true');
    let [to, trouble] = ['', {}];
    try {
      to = await (place.discussion ? topicAt(place) : activityAt(place));
    } catch (err) {
      trouble = err;
    }
    if (followed !== mine) return; // another one was tapped meanwhile
    follow(null);
    if (!mine.here()) return;
    if (to) return BMApp.go(to);
    if (trouble.auth || trouble.network) return BMApp.failed(trouble); // Moodle could not say anything either
    const tab = window.open(url, '_blank');
    if (tab) tab.opener = null;
    else location.assign(url); // so long after the tap the browser opens nothing beside this page
  }
  /** What a link to something in this Moodle needs: it opens here where there is a page for it, and beside this page otherwise. */
  function onSite(url) {
    const place = BMRich.placeOf(url, BMApp.session.site);
    if (place?.courseid && BMApp.titleOf(place.courseid)) return { href: `#/course/${place.courseid}${place.grades ? '/grades' : ''}` };
    return { ...out(url), 'aria-disabled': isFollowed(url) ? 'true' : null, onclick: (place?.cmid || place?.discussion) && pageOf(place.type) ? (event) => openHere(event, place, url) : null };
  }

  return { out, cover, courseRow, face, band, pageHead, bookHead, renameButton, inMoodle, meEntries, download, downloadButton, fileRow, fileList, pageOf, lead, words, eventRow, timeRow, dayRow, assignmentUrl, worksOf, toAssignment, late, taskRow, findModule, missing, seen, openHere, onSite };
})();

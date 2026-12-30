// BetterMoodle web app: one assignment: what is to be done, how the user stands with it, and handing it in (js/edit.js).
'use strict';

{
  const { h, fill, put, icon, iconButton, part, list, quiet, fileSize, toText, area, fit, rest } = BMUi;
  const { tr } = BetterMoodleI18n;
  const { MoodleError, wordsOf, keyOf } = BMApi;
  const T = BMTasks;
  const E = BMEdit;
  const EMPTY = 'core_files_get_unused_draft_itemid';

  const warning = (text) => h('p', { class: 'warn' }, icon('alert'), text);

  // ---------------------------------------------------------------- handing in
  const isFinal = (a) => !a.submissiondrafts; // or else saving makes a draft of it

  /** Why nothing can be handed in here, or null. */
  const closedFor = (a, state) => (state.canedit ? E.why(a, state, BMApp.session, BMApp.has, toText) : state.locked ? tr('A tanár lezárta a beadást.') : tr('A beadás most nem szerkeszthető.'));

  /** Asks before anything is sent. */
  async function confirm(a, edit) {
    const names = edit.kept.map(({ name }) => name);
    const statement = isFinal(a) && a.requiresubmissionstatement ? BMRich.show(a.submissionstatement) : null;
    return await BMDialogs.ask(isFinal(a) ? tr('Beadod a megoldást?') : tr('Mented a piszkozatot?'), h('div', { class: 'dialog-stack' },
      names.length ? [h('p', null, tr('A beadásodban ezek a fájlok lesznek:')), h('ul', { class: 'names' }, names.map((name) => h('li', null, name)))] : edit.base.files.length ? warning(tr('A korábban beadott fájljaid törlődnek.')) : null,
      names.length && edit.text.trim() ? h('p', null, tr('A szöveges megoldásod is elküldjük.')) : null,
      statement ? [h('p', null, tr('A beadással ezt a nyilatkozatot is elfogadod:')), h('blockquote', null, statement)] : null,
      isFinal(a) ? warning(tr('A mentés egyben be is adja a munkát értékelésre.')) : h('p', { class: 'muted' }, tr('Értékelésre a weboldalon tudod véglegesen beadni.'))),
    [['cancel', tr('Mégse')], ['ok', isFinal(a) ? tr('Beadás') : tr('Mentés'), 'btn-primary']]) === 'ok';
  }

  /**
   * Hands in what the user has put together. The files go to a place of their own first: until the last step nothing changes in the
   * answer that Moodle has. Whether that is still the one that the user has started from is asked before the files are sent, and right
   * before the end again. The work belongs to the answer and not to the page: it goes on when the user looks at something else.
   */
  async function handIn(a, edit) {
    if (edit.work) return;
    edit.trouble = E.problem(a, edit) || '';
    if (edit.trouble) return paint(a, edit);
    const { client, memory, desk, q } = BMApp;
    const control = new AbortController(); // for "Mégse", and for signing out
    const { signal } = control;
    edit.work = { control, words: '', canStop: false }; // from here on it stays as it is: what the user says yes to is what is handed in
    if (!await confirm(a, edit)) {
      edit.work = null;
      return BMApp.redraw();
    }

    const here = BMApp.here();
    const say = (words, canStop = true) => {
      signal.throwIfAborted();
      Object.assign(edit.work, { words, canStop });
      paint(a, edit);
    };
    /** What Moodle has now. Never from memory. */
    const ask = async () => {
      signal.throwIfAborted(); // or else somebody else could be asked for it
      const answer = await BMApp.ask(q.status(a.id), { must: true, age: 0 });
      signal.throwIfAborted();
      return T.readOf(a, answer, toText);
    };
    /** Whether it is still what the user has started from. True when an earlier try got there after all. */
    async function check() {
      const state = await ask();
      if (edit.hasArrived(state)) return true;
      const isMine = edit.isSent(state); // it got there, but the user has gone on since
      const isOther = edit.rebase(state) && !isMine;
      const reason = closedFor(a, state);
      if (isOther) throw new MoodleError('changed', tr('A beadásod közben megváltozott a Moodle-ben, ezért még nem mentettünk semmit.'));
      if (reason) throw new MoodleError('closed', reason);
      return false;
    }
    async function send() {
      const { files, empty, html } = E.plan(a, edit);
      let itemid = 0;
      for (const [i, one] of (files || []).entries()) {
        say(files.length > 1 ? tr('Feltöltés ({1}/{2})…', i + 1, files.length) : tr('Feltöltés…'));
        const blob = one.added ? one.file : await client.fetchFile(one.file.fileurl, { signal });
        // It takes the place of the one in Moodle, so it has to be all of it.
        if (!one.added && blob.size !== one.size) throw new MoodleError('cut', tr('Nem sikerült letölteni ezt a fájlt: {1}', one.name));
        // If a picked file was changed since, it would only seem that Moodle cannot be reached.
        const stillGood = async () => {
          if (one.added && !await E.isAsPicked(one)) throw new MoodleError('filechanged', tr('Ez a fájl megváltozott, mióta kiválasztottad: {1}. Vedd ki a listából, és add hozzá újra.', one.name));
        };
        await stillGood();
        const stored = await client.upload([{ name: one.name, blob }], itemid, { signal }).catch(async (err) => { await stillGood(); throw err; });
        itemid = stored.itemid;
        one.name = stored.names[0]; // Moodle leaves some characters out
      }
      if (empty) {
        if (!BMApp.has(EMPTY)) throw new MoodleError('nodraft', tr('Az összes fájlt csak a weboldalon tudod eltávolítani.'));
        itemid = (await client.call(EMPTY)).itemid;
      }
      say(tr('Mentés…'));
      if (await check()) return;

      say(tr('Mentés…'), false); // what is on its way from here on cannot be called back
      edit.sent = { files: edit.kept.map(({ name, size }) => [name, size]), html, text: edit.text };
      const plugindata = { ...(files && { files_filemanager: itemid }), ...(html !== undefined && { onlinetext_editor: { text: html, format: 1, itemid: 0 } }) };
      let answer;
      try {
        answer = await client.call('mod_assign_save_submission', { assignmentid: a.id, plugindata });
      } catch (err) {
        // Only Moodle's own "no" is clear. After anything else it can still have been saved.
        if (err.refused || err.auth || err.onSite) throw err;
        if (edit.hasArrived(await ask().catch(() => edit.base))) return;
        throw !err.network ? err : new MoodleError('lost', tr('Mentés közben megszakadt a kapcsolat, ezért nem biztos, hogy a beadásod megérkezett. Próbáld újra: előbb megnézzük, mi van a Moodle-ben.'), { network: true });
      }
      // Moodle tells in a normal answer that it did not save, and why.
      const refusals = (Array.isArray(answer) ? answer : answer?.warnings || []).map(({ item, message, warningcode }) => toText(item) || toText(message) || warningcode);
      if (refusals.length) throw new MoodleError('notsaved', tr('A Moodle nem fogadta el a beadást: {1}', [...new Set(refusals)].join(' ')));
    }

    try {
      say(edit.picked ? tr('Feltöltés…') : tr('Mentés…'));
      BMApp.redraw();
      if (!await check()) await send();
      const state = await ask().catch(() => memory.forget(keyOf(q.status(a.id)))); // what Moodle had before is no help any more
      signal.throwIfAborted();
      if (state?.status === 'new') throw new MoodleError('notsaved', tr('A Moodle nem mentette el a beadást.'));
      const lacking = state ? edit.lacking(state) : [];
      edit.work = null;
      desk.close(a.id);
      for (const name of ['core_calendar_get_action_events_by_timesort', 'core_calendar_get_calendar_monthly_view', 'core_course_get_contents']) memory.expire(name);
      if (lacking.length) BMApp.announce(tr('A mentés megtörtént, de ezek nem kerültek bele: {1}', lacking.join(', ')), 'error');
      else BMApp.announce((state ? state.status === 'submitted' : isFinal(a)) ? tr('Beadva.') : tr('A piszkozat mentve.'), 'success'); // the teacher can have changed it meanwhile
      BMApp.open({ again: true }); // whatever page it is: there is one thing less to be done
    } catch (err) {
      if (signal.aborted) return;
      edit.work = null;
      if (err.auth) return BMApp.failed(err);
      console.error(err);
      edit.trouble = wordsOf(err);
      if (!here()) return BMApp.announce(`${a.name}: ${edit.trouble}`, 'error');
      BMApp.redraw();
      if (!err.network) BMApp.open({ again: true }); // what Moodle has can be something else now
    }
  }
  function stop(edit) {
    edit.work?.control.abort();
    edit.work = null;
    BMApp.redraw();
    controls.get(edit)?.send.focus({ preventScroll: true }); // the button that was pressed is gone
  }
  addEventListener('beforeunload', (event) => {
    if (BMApp.desk?.atRisk()) event.preventDefault();
  });

  // ---------------------------------------------------------------- the user's own part
  /** The camera gives every photo the same name. */
  function photoName(file) {
    const now = new Date();
    const two = (value) => String(value).padStart(2, '0');
    const day = `${now.getFullYear()}${two(now.getMonth() + 1)}${two(now.getDate())}`;
    return `foto_${day}_${two(now.getHours())}${two(now.getMinutes())}${two(now.getSeconds())}${/\.\w+$/.exec(file.name)?.[0].toLowerCase() || '.jpg'}`;
  }

  const controls = new WeakMap(); // answer -> what stays in the page while the page is drawn again: nobody is interrupted while writing
  function controlsOf(a, edit) {
    const rules = E.rulesOf(a);
    const mark = JSON.stringify([rules, isFinal(a)]);
    const last = controls.get(edit);
    if (last?.mark === mark) return Object.assign(last, { a });
    // The first time, or the teacher has changed what is allowed.
    const { files, text, types, maxWords } = rules;
    const allowed = E.plainTypes(types);
    const input = (props, named) => h('input', { type: 'file', hidden: true, ...props, onchange: ({ target }) => {
      edit.trouble = '';
      edit.add([...target.files], { allowed, named });
      target.value = ''; // the same file can be picked again
      BMApp.redraw();
    } });
    const takesPhotos = files && (!allowed || allowed.some((type) => /^\.jpe?g$/i.test(type))) && matchMedia('(pointer: coarse)').matches;
    const ui = {
      a, mark, part: part(tr('Beadásom'), '', null), card: h('div', { class: 'card pad stack' }),
      area: !text ? null : area({ id: 'answer', placeholder: tr('Szöveges megoldás'), 'aria-label': tr('Szöveges megoldás'), oninput: ({ target }) => {
        edit.trouble = '';
        BMApp.desk.write(a.id, target.value);
        paint(a, edit);
      } }),
      count: maxWords ? h('p', { class: 'fine num' }) : null,
      pick: files ? input({ multiple: true, accept: allowed?.join(',') }) : null,
      shoot: takesPhotos ? input({ accept: 'image/*', capture: 'environment' }, photoName) : null,
      trouble: h('p', { class: 'warn', role: 'alert' }),
      progress: h('p', { class: 'fine', role: 'status' }),
      send: h('button', { id: 'hand-in', class: 'btn btn-primary btn-block', type: 'button', onclick: () => handIn(ui.a, edit) }, icon('upload'), isFinal(a) ? tr('Beadás') : tr('Mentés piszkozatként')),
      stop: h('button', { class: 'btn btn-block', type: 'button', onclick: () => stop(edit) }, tr('Mégse'))
    };
    controls.set(edit, ui);
    return ui;
  }
  /** Shows how far it is, without drawing the page again. */
  function paint(a, edit) {
    const ui = controls.get(edit);
    if (!ui) return;
    const { work } = edit;
    if (ui.area) {
      if (ui.area.value !== edit.text) {
        ui.area.value = edit.text;
        fit(ui.area);
      }
      ui.area.readOnly = Boolean(work);
    }
    if (ui.count) ui.count.textContent = tr('{1} / {2} szó', E.countWords(edit.text), E.rulesOf(a).maxWords);
    fill(ui.trouble, edit.trouble ? [icon('alert'), edit.trouble] : null);
    ui.trouble.hidden = !edit.trouble;
    ui.progress.textContent = work?.words || '';
    ui.progress.hidden = !work?.words;
    ui.send.hidden = !work && !edit.changed;
    rest(ui.send, Boolean(work));
    ui.send.classList.toggle('is-busy', Boolean(work?.words));
    ui.stop.hidden = !work?.canStop;
  }

  /** A file of the answer, with what will become of it. */
  function myFile(one, i, edit, handedIn) {
    const { name, size, file, added, keep } = one;
    const state = added ? tr('Új') : !keep ? tr('Törlődik mentéskor') : handedIn ? tr('Beadva') : tr('Piszkozat, még nincs beadva');
    return h('div', { class: `my-file${added ? ' is-new' : keep ? '' : ' is-gone'}` }, icon(added ? 'upload' : 'file'),
      h('span', { class: 'grow' }, h('span', null, name), h('small', { class: 'num' }, state, fileSize(size) ? [', ', h('span', { class: 'keep' }, fileSize(size))] : null)),
      added ? null : BMParts.downloadButton(file),
      iconButton(keep ? 'close' : 'undo', keep ? tr('Eltávolítás: {1}', name) : tr('Visszaállítás: {1}', name), () => {
        edit.trouble = '';
        edit.toggle(one);
        BMApp.redraw();
      }, { id: `my-file-${i}`, disabled: Boolean(edit.work) }));
  }

  function answerPart(a, state, edit) {
    const { files } = E.rulesOf(a);
    const handedIn = ['graded', 'handedIn'].includes(T.taskOf(a, state).work);
    const reason = closedFor(a, state);
    const ui = controlsOf(a, edit);
    const isBusy = Boolean(edit.work);
    const draft = state.status === 'draft' ? h('p', { class: 'fine' }, tr('Értékelésre a weboldalon tudod véglegesen beadni.')) : null;
    const rows = edit.items.map((one, i) => [one, myFile(one, i, edit, handedIn)]);
    const limits = E.limits(a);
    let body = ui.card;
    if (reason) {
      const words = BMRich.show(state.text, `answer-${a.id}`);
      body = list([words ? h('div', { class: 'pad' }, words) : null, BMParts.fileList(state.files), h('div', { class: 'pad stack' },
        words || state.files.length ? null : h('p', null, tr('Még nem adtál be semmit.')), h('p', { class: 'muted' }, reason), draft,
        // What the user has put together here meanwhile is still theirs.
        edit.wrote && ui.area ? [warning(tr('Amit itt írtál, még nincs beadva. Másold át a weboldalra.')), ui.area] : null,
        rows.filter(([{ added }]) => added).map(([, row]) => row),
        state.canedit ? h('a', { class: 'btn btn-block', ...BMParts.out(BMParts.assignmentUrl(a)) }, icon('external'), tr('Megnyitás a Moodle-ben')) : null)]);
    } else {
      put(ui.card,
        edit.moved && edit.changed && !edit.trouble && !isBusy ? warning(tr('A beadásod közben megváltozott a Moodle-ben. Nézd át, mielőtt beadod.')) : null,
        rows.map(([, row]) => row), files && !rows.length ? h('p', { class: 'muted' }, tr('Még nincs fájl.')) : null, limits ? h('p', { class: 'fine' }, limits) : null,
        files ? h('div', { class: 'pair' },
          h('button', { id: 'pick', class: 'btn btn-block', type: 'button', disabled: isBusy, onclick: () => ui.pick.click() }, icon('file'), ui.shoot ? tr('Fájl') : tr('Fájlok hozzáadása')),
          ui.shoot ? h('button', { id: 'shoot', class: 'btn btn-block', type: 'button', disabled: isBusy, onclick: () => ui.shoot.click() }, icon('camera'), tr('Fénykép')) : null) : null,
        ui.pick, ui.shoot, ui.area, ui.count, draft, ui.trouble, ui.progress, ui.send, ui.stop);
    }
    paint(a, edit);
    return put(ui.part, ui.part.firstChild, body);
  }

  // ---------------------------------------------------------------- the page
  /** A text with files under it. */
  const together = (text, files) => (text || files.length ? list([text ? h('div', { class: 'pad stack' }, text) : null, BMParts.fileList(files)]) : null);

  let about = null; // the description on the page: { intro, files, part }. A video in it goes on while the page is drawn again
  function aboutPart(a, state) {
    const intro = BMRich.show(a.intro, `intro-${a.id}`);
    const files = a.introattachments || [];
    const mark = JSON.stringify([a.id, files]);
    if (!intro && !files.length) return BMApp.wide ? part(tr('Leírás'), '', quiet(state?.grading ? tr('Ennek a feladatnak nincs leírása.') : tr('A tanárod nem írt leírást.'))) : null;
    if (about?.intro !== intro || about.mark !== mark) about = { intro, mark, part: part(tr('Leírás'), '', together(intro, files)) };
    return about.part;
  }
  const sides = h('div', { class: 'sides' }, h('div'), h('div'));

  BMApp.page('assign', {
    needs: 2,
    course: true,
    live: true,
    offered: () => BMApp.has('mod_assign_get_assignments', 'mod_assign_get_submission_status'),
    title: ([courseid]) => BMApp.nameOf(courseid) || tr('Feladat'),
    parent: ([courseid]) => `#/course/${courseid}`,
    forget() {
      about = null;
      for (const side of sides.children) side.replaceChildren();
    },
    async load([courseid, cmid], show) {
      const { q, memory, desk } = BMApp;
      const inList = (answer) => T.listOf(answer, toText).find((one) => one.cmid === cmid);
      // The list of all courses has it too, when it was asked for a moment ago, or when nothing better can be had.
      const list = keyOf(q.assignments());
      const all = memory.peek(list);
      let late = null;
      const [a] = await Promise.all([
        (memory.fresh(list) && inList(all.answer)) || BMApp.look(q.assignments(courseid), inList).catch((err) => {
          if (!all || !inList(all.answer) || err.auth || err.onSite) throw err;
          late = { err, at: all.at };
          return inList(all.answer);
        }),
        BMApp.courses().catch(() => []) // for the name and the cover, when this page is opened directly
      ]);
      if (!a) throw BMParts.missing(tr('Ez a feladat nem érhető el'));
      BMParts.seen({ modname: 'assign', instance: a.id });
      const known = BMApp.tasks.stateOf(a);
      if (known?.own) desk.open(a.id, known, false);
      show({ a, state: known, isWaiting: !known, at: memory.peek(keyOf(q.status(a.id)))?.at });
      const { state, trouble } = await BMApp.tasks.one(a, true);
      if (state?.own) desk.open(a.id, state, !trouble);
      return { a, state, late: trouble ? { err: trouble, at: memory.peek(keyOf(q.status(a.id)))?.at } : late };
    },
    draw({ a, state, isWaiting = false }, [courseid]) {
      const { wide, desk } = BMApp;
      const now = BMDates.now();
      const task = T.taskOf(a, state);
      const course = BMApp.nameOf(courseid, a.coursename);
      const { text, tone } = isWaiting ? { text: tr('Állapot betöltése'), tone: '' } : T.headline(task, now);
      const facts = T.facts(task, now);
      const link = BMParts.inMoodle(BMParts.assignmentUrl(a));
      // Moodle has a page of the works, where each of them opens and gets its grade.
      const works = state?.grading ? h('a', { class: 'btn btn-primary', ...BMParts.out(BMParts.worksOf(a)) }, icon('external'), tr('Leadott munkák')) : null;

      const description = aboutPart(a, state);
      const remarks = (state?.feedback || []).map((html, i) => BMRich.show(html, `remark-${a.id}-${i}`)).filter(Boolean);
      const mark = state?.grade ? h('b', { class: 'headline num' }, state.grade) : null;
      const judged = together(mark || remarks.length ? [mark, remarks] : null, state?.feedbackFiles || []);
      const grade = judged ? part(tr('Értékelés'), '', judged) : null;
      const own = state?.own && (!T.isOffline(a) || state.files.length) ? answerPart(a, state, desk.get(a.id) || desk.open(a.id, state, false)) : null;

      if (wide) {
        if (task.work === 'todo' && task.due) facts.push(facts.shift()); // in one line the date comes first
        const line = h('p', { class: 'state-line' }, h('b', { class: tone && `is-${tone}` }, text), facts.map((one) => h('span', null, one)));
        put(sides.firstChild, description);
        put(sides.lastChild, grade, own);
        return { title: a.name, head: BMParts.bookHead({ course: courseid, back: [`#/course/${courseid}`, course], title: a.name, after: [works, link], below: line }), body: grade || own ? sides : description };
      }
      return {
        title: a.name,
        bar: { title: course, after: link, named: true },
        head: h('div', { class: 'band is-under-bar' }, h('div', { class: 'work-head' }, BMParts.cover(courseid, a.coursename), h('h1', null, a.name))),
        body: [
          h('div', { class: 'card pad' }, h('b', { class: `headline${tone ? ` is-${tone}` : ''}` }, text), facts.map((one) => h('p', { class: 'muted' }, one)), works ? h('div', { class: 'actions' }, works) : null),
          grade, description, own
        ]
      };
    }
  });
}

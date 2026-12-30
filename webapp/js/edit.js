// BetterMoodle web app: an answer to an assignment while the user puts it together: files, a text, or both.
// Moodle replaces the whole answer at once. So it is always built on what Moodle has now, and nothing of that may be overlooked.
'use strict';

globalThis.BMEdit = (() => {
  const { tr } = BetterMoodleI18n;
  const { isBlank, sameAnswer } = BMApi;
  const { fromPlain, toPlain } = BMRich;
  const { fileSize } = BMUi;
  const SAVE = 'mod_assign_save_submission';

  // ---------------------------------------------------------------- what the teacher allows
  /** `onSiteOnly`: there is more to it than this app can do. Of a time limit only the website lets the clock run. */
  function rulesOf(a) {
    const configs = (a.configs || []).filter(({ subtype }) => subtype === 'assignsubmission');
    const value = (plugin, name) => String(configs.find((one) => one.plugin === plugin && one.name === name)?.value ?? '');
    const isOn = (plugin) => value(plugin, 'enabled') === '1';
    return {
      files: isOn('file'), text: isOn('onlinetext'),
      maxFiles: Number(value('file', 'maxfilesubmissions')) || 0, maxBytes: Number(value('file', 'maxsubmissionsizebytes')) || 0,
      types: value('file', 'filetypeslist').split(/[,;\s]+/).filter(Boolean),
      maxWords: value('onlinetext', 'wordlimitenabled') === '1' ? Number(value('onlinetext', 'wordlimit')) || 0 : 0,
      onSiteOnly: a.timelimit > 0 || configs.some(({ plugin, name }) => name === 'enabled' && isOn(plugin) && !['file', 'onlinetext', 'comments'].includes(plugin))
    };
  }
  /** Only plain extensions can be checked here. What "document" is, the school's Moodle decides. */
  const plainTypes = (types) => (types.length && types.every((type) => type.startsWith('.')) ? types : null);
  /** The same for the user, in one line. */
  function limits(a) {
    const { files, maxFiles, maxBytes, types } = rulesOf(a);
    if (!files) return '';
    const line = [maxFiles ? tr('legfeljebb {1} fájl', maxFiles) : '', maxBytes ? tr('fájlonként {1}', fileSize(maxBytes)) : '', ...types].filter(Boolean).join(', ');
    return line.charAt(0).toUpperCase() + line.slice(1);
  }
  /** Moodle's own way to count words, so that both come to the same number. */
  const countWords = (text) => (text.match(/[^\p{Z}\p{Cc}—–]+/gu) || []).length;

  /** Why this answer can only be changed on Moodle's website, or null. */
  function why(a, answer, session, has, text = String) {
    const rules = rulesOf(a);
    if (rules.onSiteOnly) return tr('Ezt a feladatot csak a weboldalon tudod beadni.');
    if (!rules.files && !rules.text) return tr('Ezt a feladatot nem az alkalmazásban kell beadni.');
    if (!has(SAVE) || (rules.files && !session.uploadfiles)) return tr('Ez a Moodle-oldal nem engedi a beadást az alkalmazásokból.');
    if (rules.text && toPlain(answer.text, text) === null) return tr('Ehhez a beadáshoz szöveg is tartozik. Hogy ne vesszen el, a weboldalon szerkeszd.');
    if (rules.files && answer.files.some((file) => (file.filepath || '/') !== '/')) return tr('A beadásodban mappák is vannak. Hogy megmaradjanak, a weboldalon szerkeszd.'); // what is handed in here has none
    return null;
  }

  // ---------------------------------------------------------------- one answer
  const idOf = (file) => JSON.stringify([file.filepath || '/', file.filename, file.filesize, file.timemodified]);
  const existing = ({ files }, gone = []) => files.map((file) => ({ name: file.filename, size: file.filesize, file, added: false, keep: !gone.includes(idOf(file)) }));
  /** .jpg and .jpeg are the same thing, but Moodle takes only the one that the teacher wrote down. */
  function fitting(name, allowed) {
    const [, start, end] = /^(.*)(\.jpe?g)$/i.exec(name) || [];
    if (!end || !allowed || allowed.some((type) => type.toLowerCase() === end.toLowerCase())) return name;
    const other = allowed.find((type) => /^\.jpe?g$/i.test(type));
    return other ? start + other.toLowerCase() : name;
  }
  /** An iPhone calls every photo image.jpg. */
  function freeName(name, taken) {
    const [, start, end] = /^(image)(\.\w+)$/i.exec(name) || [];
    if (!start) return name;
    let free = name;
    for (let i = 2; taken.includes(free); i++) free = `${start}-${i}${end}`;
    return free;
  }

  /**
   * An answer that starts from what Moodle has, `{ files, text }`. `text` makes plain text of HTML.
   *   items   { name, size, file, added, keep }: what is there or was picked, also what is to be taken out
   *   moved   somebody changed it on Moodle meanwhile, while there was work of the user in it
   *   sent    what Moodle was last asked to save: { files: [[name, size]], html, text }
   *   work    that it is being handed in right now, or null: { control, words, canStop } (js/pages/assign.js). Nothing else may change it then
   *   trouble what went wrong last, in words
   */
  function create(answer, text = String) {
    const plainOf = ({ text: html }) => toPlain(html, text) || '';
    const letters = (html) => text(html).replace(/\s+/g, '');
    const same = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
    const isOf = (file) => ({ name, size }) => name === file.filename && size === file.filesize;
    const edit = {
      base: answer, items: existing(answer), text: plainOf(answer), moved: false, sent: null, work: null, trouble: '',
      get kept() { return edit.items.filter(({ added, keep }) => added || keep); },
      /** Whether the files are other ones than in Moodle. */
      get picked() { return edit.items.some(({ added, keep }) => added || !keep); },
      /** Whether the text is another one. */
      get wrote() { return fromPlain(edit.text) !== fromPlain(plainOf(edit.base)); },
      get changed() { return edit.picked || edit.wrote; },
      /** `allowed`: the only extensions that will do. `named`: what a file is to be called. */
      add(files, { allowed = null, named = ({ name }) => name } = {}) {
        for (const file of files) {
          const name = freeName(fitting(named(file).normalize('NFC'), allowed), edit.items.map((one) => one.name));
          edit.items.push({ name, size: file.size, file, added: true, keep: true });
        }
      },
      /** Takes a file out, or brings it back. */
      toggle(item) {
        if (item.added) edit.items = edit.items.filter((one) => one !== item);
        else item.keep = !item.keep;
      },
      write(words) { edit.text = words; },

      /** Goes on from what Moodle has now. What the user has added, taken out and written stays. True when it is not what it was. */
      rebase(now) {
        const isOther = !sameAnswer(edit.base, now);
        if (isOther) {
          const [had, isMine] = [edit.changed, edit.isSent(now)];
          const [was, is, mine] = [plainOf(edit.base), plainOf(now), edit.text].map((words) => words.trim());
          const out = isMine ? now.files.filter((file) => !edit.kept.some(isOf(file))) : edit.items.filter(({ added, keep }) => !added && !keep).map(({ file }) => file);
          const isThere = (one) => edit.sent && now.files.some((file) => isOf(file)(one)); // it got there with an earlier try
          edit.items = [...existing(now, out.map(idOf)), ...edit.items.filter((one) => one.added && !isThere(one))];
          const isNew = is !== was && is !== edit.sent?.text.trim() && !mine.includes(is); // words that the user has not seen here
          if (mine === was || mine === is || (isNew && !mine)) edit.text = plainOf(now);
          else if (isNew) edit.text = `${is}\n\n${edit.text}`; // both have something new in them: the user decides
          edit.base = now;
          edit.moved = !isMine && edit.changed && (had || edit.moved);
        } else edit.base = now;
        return isOther;
      },

      /** Whether Moodle has just what it was last asked to save. After a connection that broke meanwhile, nobody has told. */
      isSent: (now) => Boolean(edit.sent) && same(now.files.map((file) => [file.filename, file.filesize]), edit.sent.files) && (edit.sent.html === undefined || letters(now.text) === letters(edit.sent.html)),
      /** Whether that is all of the user's work, and nothing is left to be done. */
      hasArrived: (now) => edit.isSent(now) && !sameAnswer(edit.base, now) && edit.text === edit.sent.text && same(edit.kept.map(({ name, size }) => [name, size]), edit.sent.files),
      /** The names of files that Moodle left out, although it did not complain. */
      lacking: (now) => edit.sent.files.map(([name]) => name).filter((name) => !now.files.some((file) => file.filename === name))
    };
    return edit;
  }

  /** What stands in the way of handing it in, or null. Moodle checks most of this too late, or not at all. */
  function problem(a, edit) {
    const { files, maxFiles, maxBytes, types, maxWords } = rulesOf(a);
    const { kept } = edit;
    if (!kept.length && !edit.text.trim()) return files ? tr('Adj hozzá legalább egy fájlt.') : tr('Írd be a megoldásod.');
    if (maxFiles && kept.length > maxFiles) return tr('Legfeljebb {1} fájlt adhatsz be.', maxFiles);
    const names = kept.map(({ name }) => name);
    const twice = names.find((name, i) => names.indexOf(name) !== i);
    if (twice) return tr('Két fájlnak ugyanaz a neve: {1}', twice);
    const added = kept.filter((one) => one.added);
    const big = maxBytes && added.find(({ size }) => size > maxBytes);
    if (big) return tr('Túl nagy fájl: {1} (legfeljebb {2})', big.name, fileSize(maxBytes));
    const allowed = plainTypes(types);
    const wrong = allowed && added.find(({ name }) => !allowed.some((type) => name.toLowerCase().endsWith(type.toLowerCase())));
    if (wrong) return tr('Nem megengedett fájltípus: {1} (megengedett: {2})', wrong.name, types.join(', '));
    const words = countWords(edit.text);
    if (maxWords && words > maxWords) return tr('Legfeljebb {1} szót írhatsz, ez most {2}.', maxWords, words);
    return null;
  }

  /**
   * What Moodle has to get: { files, empty, html }.
   *   files   those that go into a new draft area. None: Moodle leaves its files alone. Undefined: this assignment takes no files
   *   empty   all files are taken out, and that takes an empty draft area
   *   html    the text. Undefined: this assignment takes none
   */
  function plan(a, edit) {
    const rules = rulesOf(a);
    const html = !rules.text ? undefined : edit.wrote ? fromPlain(edit.text) : edit.base.text;
    if (!rules.files) return { files: undefined, empty: false, html };
    const { kept } = edit;
    // Without a file and without a text Moodle would take the answer for an empty one, although its files are there.
    const stay = !edit.picked && !isBlank(html);
    return { files: stay ? [] : kept, empty: !stay && !kept.length && edit.base.files.length > 0, html };
  }

  /**
   * Whether a picked file is still what it was. Chrome and Safari do not read one any more that was changed. Firefox sends what is in it
   * now with the length that it had, so that Moodle gets a part of it or waits for the rest in vain.
   */
  async function isAsPicked({ file, size }) {
    let length = 0;
    try {
      for (const reader = file.stream().getReader(); ;) {
        const { done, value } = await reader.read();
        if (done) return !size || length === size; // the app that a file comes from does not always say how long it is
        length += value.length;
      }
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------- all of them
  const WRITING = 'bm.writing';
  const MONTH = 30 * 86400000;
  /**
   * The answers that one person is working on. What is written stays on this device until it is handed in: a tab that is closed, or that
   * a phone throws away to have more room, must not take it along. Files cannot be kept like that.
   */
  function desk(store, who, text = String) {
    const edits = new Map(); // assignment -> its answer
    const notes = new Map(); // what else the user writes to others and has not sent yet: its name -> the text
    const written = () => Object.fromEntries(Object.entries(store.get(WRITING) || {}).filter(([, one]) => one.who === who && Date.now() - one.at < MONTH));
    function save(id, one) {
      const all = written();
      if (one) all[id] = { who, at: Date.now(), ...one };
      else delete all[id];
      if (Object.keys(all).length) store.set(WRITING, all);
      else store.remove(WRITING);
    }
    function keep(id) {
      const edit = edits.get(id);
      save(id, edit?.wrote ? { text: edit.text, was: edit.base.text } : null);
    }
    if (store.get(WRITING)) keep(); // what somebody else has left here goes
    return {
      all: () => [...edits.values()],
      /** Whether there is something of the user's that Moodle does not have. */
      isEmpty: () => !Object.keys(written()).length && !notes.size && ![...edits.values()].some(({ changed }) => changed),
      /** Whether something would be lost with this tab: work that is on its way, files that are only picked, a text that could not be kept. */
      atRisk: () => [...edits].some(([id, edit]) => edit.work || edit.items.some(({ added }) => added) || (edit.wrote && written()[id]?.text !== edit.text))
        || [...notes].some(([id, words]) => written()[id]?.text !== words),
      get: (id) => edits.get(id),
      /** The user's answer on top of what Moodle has. `sure`: that was asked just now; an older one only has to do for the start. */
      open(id, now, sure = true) {
        const known = edits.get(id);
        if (known && sure && !known.work && known.hasArrived(now)) this.close(id); // it was saved after all
        else if (known) {
          if (sure && !known.work && known.rebase(now)) keep(id);
          return known;
        }
        const last = written()[id];
        const edit = create(last ? { ...now, text: last.was } : now, text);
        edits.set(id, edit);
        if (last) {
          edit.write(last.text);
          edit.rebase(now);
          keep(id); // it can have got there, just before the tab was closed
        }
        return edit;
      },
      write(id, words) {
        edits.get(id).write(words);
        keep(id);
      },
      /** It is handed in. */
      close(id) {
        edits.delete(id);
        keep(id);
      },
      /** Something else that the user writes, such as an answer in a forum. It is kept until it is empty. */
      note: (id) => notes.get(id) ?? written()[id]?.text ?? '',
      jot(id, words) {
        if (words.trim()) notes.set(id, words);
        else notes.delete(id);
        save(id, words.trim() ? { text: words } : null);
      }
    };
  }

  return { WRITING, rulesOf, plainTypes, limits, countWords, why, create, problem, plan, isAsPicked, desk };
})();

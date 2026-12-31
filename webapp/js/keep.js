// BetterMoodle web app: keeps what Moodle answered last on this device, for the times without a connection.
// Only answers, never the token and no files. They belong to one person at one Moodle, and go when that one signs out, when
// somebody else signs in, or after 30 days. The app works without them too, so trouble in here is not told to anybody.
'use strict';

globalThis.BMKeep = (() => {
  const LONGEST = 30 * 86400000;
  const PATIENCE = 1500; // how long the app waits for it when it starts
  const MARK = 'mark ';

  const quietly = (task) => Promise.resolve().then(task).catch(() => {});
  /** What a task finds. Nothing when there is trouble, or when it takes too long: some versions of Safari never answer. */
  function soon(task) {
    let timer = 0;
    const late = new Promise((resolve) => { timer = setTimeout(resolve, PATIENCE); });
    return Promise.race([quietly(task), late]).then((found) => found || []).finally(() => clearTimeout(timer));
  }

  /**
   * What is kept for somebody:
   *   answers  question -> { at: when it was asked, answer }
   *   marks    what was to be asked again -> since when: a function, one question, or '' for everything
   * and how to change it. `database` is what browser() gives, `who` one person at one Moodle, and `isHere` tells whether that person
   * is still signed in: another tab can have changed that.
   */
  async function open(database, who, isHere = () => true) {
    const [answers, marks, gone] = [new Map(), new Map(), []];
    const now = Date.now();
    for (const { key, who: whose, at, answer } of await soon(database.all)) {
      if (whose !== who || at > now || now - at > LONGEST) gone.push(key);
      else if (key.startsWith(MARK)) marks.set(key.slice(MARK.length), at);
      else answers.set(key, { at, answer });
    }
    if (gone.length) quietly(() => database.remove(gone));

    let isOpen = true;
    const change = (task) => { if (isOpen && isHere()) quietly(task); };
    return {
      answers,
      marks,
      save(key, { at, answer }) { change(() => database.put({ key, who, at, answer })); },
      drop(key) { change(() => database.remove([key])); },
      mark(start) {
        const at = Date.now();
        change(() => database.put({ key: MARK + start, who, at }));
      },
      /** What is still on its way does not come in any more. */
      close() { isOpen = false; },
      /** And nothing stays. */
      clear() {
        isOpen = false;
        return quietly(database.clear);
      }
    };
  }

  /** The browser's own database. Where there is none, each of its functions fails. */
  function browser() {
    const TABLE = 'answers';
    let opened = null;
    const connect = () => opened ||= new Promise((resolve, reject) => {
      const request = indexedDB.open('bettermoodle', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(TABLE, { keyPath: 'key' });
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        db.onclose = () => { opened = null; }; // the browser can lose it while the app is in the background
        db.onversionchange = () => { // a newer version of the app in another tab needs it
          db.close();
          opened = null;
        };
        resolve(db);
      };
    });
    async function run(mode, task) {
      const db = await connect();
      return new Promise((resolve, reject) => {
        const work = db.transaction(TABLE, mode);
        const request = task(work.objectStore(TABLE));
        work.oncomplete = () => resolve(request?.result);
        work.onabort = () => reject(work.error);
      });
    }
    return {
      all: () => run('readonly', (table) => table.getAll()),
      put: (row) => run('readwrite', (table) => table.put(row)),
      remove: (keys) => run('readwrite', (table) => { for (const key of keys) table.delete(key); }),
      clear: () => run('readwrite', (table) => table.clear())
    };
  }

  return { open, browser };
})();

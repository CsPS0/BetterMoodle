// BetterMoodle, official plugin: deadlines as a calendar file
'use strict';

BetterMoodlePlugins.define('naptar', (bm) => {
  const { tr } = BetterMoodleI18n;
  let tasks = null;
  let left = new Set(); // what the user does not want in the file
  let own = [];
  const data = bm.data;
  data.day ??= true;
  bm.on('data', () => { data.day ??= true; });

  const two = (n) => String(n).padStart(2, '0');
  const utc = (ms) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '');
  const plain = (text) => String(text).replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1');
  /** Lines of a calendar file may be 75 bytes long; the rest goes on after a space. */
  function fold(line) {
    const parts = [];
    let part = '';
    for (const c of line) {
      if (new TextEncoder().encode(part + c).length > 73) { parts.push(part); part = ''; }
      part += c;
    }
    return [...parts, part].join('\r\n ');
  }
  function file(items) {
    const alarm = data.day ? ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${tr('Holnap lejár')}`, 'TRIGGER:-P1D', 'END:VALARM'] : [];
    const events = items.flatMap((i) => ['BEGIN:VEVENT', `UID:${i.id}@bettermoodle`, `DTSTAMP:${utc(Date.now())}`,
      ...(i.allDay ? [`DTSTART;VALUE=DATE:${i.allDay.replace(/-/g, '')}`] : [`DTSTART:${utc(i.due - 1800000)}`, `DTEND:${utc(i.due)}`]),
      `SUMMARY:${plain(i.name)}`, `DESCRIPTION:${plain([i.course, i.url].filter(Boolean).join('\n'))}`, ...(i.url ? [`URL:${i.url}`] : []), ...alarm, 'END:VEVENT']);
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BetterMoodle//HU', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${tr('Moodle-határidők')}`, ...events, 'END:VCALENDAR'].map(fold).join('\r\n');
  }
  const items = () => [...(tasks || []), ...own];
  const chosen = () => items().filter((i) => !left.has(i.id));
  const when = (i) => (i.allDay ? BetterMoodleI18n.date(new Date(`${i.allDay}T12:00`), { month: 'short', day: 'numeric' }) : BetterMoodleI18n.date(i.due, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }));

  bm.show('panel', (ui) => (!tasks ? ui.text(tr('A határidők betöltése…')) : !items().length ? ui.empty(tr('Nincs közelgő határidőd, amit naptárba lehetne tenni.'), { art: 'naptar', colour: 6 }) : ui.stack(
    ui.text(tr('Pipáld ki, ami nem kell, mentsd el a fájlt, és nyisd meg a telefonodon vagy a naptáradban.')),
    ui.list(items().map((i) => ui.item(i.name, { key: i.id, check: !left.has(i.id), onCheck: (on) => { if (on) left.delete(i.id); else left.add(i.id); }, note: i.course || tr('Saját teendő'), side: when(i) }))),
    ui.check(data.day, tr('A naptár figyelmeztessen egy nappal előtte'), (v) => { data.day = v; }),
    ui.button(tr('Mentés naptárfájlba ({1})', chosen().length), () => bm.download('moodle-hataridok.ics', file(chosen())), { kind: 'main', icon: 'download', disabled: !chosen().length }))));

  async function read() {
    tasks = (await bm.tasks().catch(() => { bm.toast(tr('A Moodle most nem adja a feladataidat. Próbáld később.')); return []; })).filter((t) => !t.done && t.due > Date.now()).sort((a, b) => a.due - b.due).map(({ id, name, course, url, due }) => ({ id: `feladat-${id}`, name, course, url, due }));
    const { 'bm_plugin:teendok': mine } = await chrome.storage.local.get('bm_plugin:teendok');
    const now = new Date();
    const today = `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
    own = (mine?.items || []).filter((i) => i.due && !i.done && i.due >= today).map((i) => ({ id: `teendo-${i.id}`, name: i.text, allDay: i.due, course: '', url: '' }));
  }
  bm.on('panel', (open) => (open ? read() : null));
  bm.command('ics', tr('Határidők mentése naptárfájlba'), bm.openPanel, tr('export google outlook ics'));
});

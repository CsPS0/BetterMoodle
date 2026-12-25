// BetterMoodle, official plugin: on how many days in a row something was studied
'use strict';

BetterMoodlePlugins.define('sorozat', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const DAY = 86400000;
  const KINDS = { leadas: '{1} leadott feladat', kartyak: '{1} kártya', fokusz: '{1} perc fókuszidő', teendok: '{1} kész teendő' };
  let days = {};
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const back = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); return new Date(d.getTime() - n * DAY); };
  const did = (d) => Object.values(days[key(d)] || {}).some((n) => n > 0);
  const free = (d) => bm.settings.hetvege && [0, 6].includes(d.getDay());

  function streak(from = 0) {
    let count = 0;
    for (let n = from; n < 400; n++) {
      const d = back(n);
      if (did(d)) count++;
      else if (n !== 0 && !free(d)) break; // today is not over yet
    }
    return count;
  }
  function best() {
    let [most, run] = [0, 0];
    for (let n = 399; n >= 0; n--) {
      const d = back(n);
      if (did(d)) run++;
      else if (!free(d) && n !== 0) run = 0;
      most = Math.max(most, run);
    }
    return most;
  }
  const level = (day) => (day ? Math.min(4, Math.ceil((day.leadas || 0) * 1.5 + (day.kartyak || 0) / 12 + (day.fokusz || 0) / 25 + (day.teendok || 0) / 2)) : 0);
  const words = (day) => Object.entries(day || {}).filter(([, n]) => n > 0).map(([kind, n]) => tr(KINDS[kind] || `{1} ${kind}`, Math.round(n))).join(', ');

  bm.show('dashboard', (ui) => {
    const now = streak();
    const weekday = (new Date().getDay() + 6) % 7;
    const WEEKS = 15;
    const cells = Array.from({ length: WEEKS * 7 }, (_, i) => {
      const n = (WEEKS - 1) * 7 + weekday - i;
      if (n < 0) return null;
      const d = back(n);
      return { level: level(days[key(d)]), now: n === 0, hint: `${BetterMoodleI18n.date(d, { month: 'short', day: 'numeric' })}: ${words(days[key(d)]) || tr('semmi')}` };
    });
    return ui.stack(
      ui.row({ wrap: false }, ui.number(now), ui.stack({ gap: 'none' }, ui.title(now ? tr('nap egyhuzamban', now) : tr('Ma kezdődhet egy új sorozat')), ui.text(did(back(0)) ? tr('Ma: {1}', words(days[key(back(0))])) : now ? tr('Ma még nem tanultál. Egy kártya is számít.') : tr('Adj le egy feladatot, vagy indítsd el a fókuszidőt.'), { size: 'small' }))),
      ui.days(cells, { label: tr('Tanulás az elmúlt {1} hétben', WEEKS) }),
      best() > now ? ui.text(tr('A leghosszabb sorozatod {1} nap volt.', best()), { size: 'small', tone: 'muted' }) : null);
  });

  const read = async () => { days = (await chrome.storage.local.get('bm_activity')).bm_activity || {}; bm.redraw(); };
  const heard = (changes, area) => { if (area === 'local' && changes.bm_activity) read(); };
  chrome.storage.onChanged.addListener(heard);
  bm.onStop(() => chrome.storage.onChanged.removeListener(heard));
  await read();

  /** Tasks that were not handed in the last time and are now. The first time there is nothing to compare with. */
  async function submitted() {
    const tasks = await bm.tasks().catch(() => null);
    const before = bm.data.done;
    if (!tasks || (!before && !bm.host.tasksAreWhole())) return;
    const done = tasks.filter((t) => t.done).map((t) => t.id);
    // Those of a course that did not answer now are remembered, or they would count again the next time.
    bm.data.done = [...new Set([...(before || []), ...done])].slice(-3000);
    const news = before ? done.filter((id) => !before.includes(id)).length : 0;
    if (news) await bm.host.did('leadas', news);
  }
  bm.on('tasks', submitted);
  await submitted();
});

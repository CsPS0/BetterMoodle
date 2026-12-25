// BetterMoodle, official plugin: notifications before a deadline. The background script shows them, also when no Moodle page is open.
'use strict';

BetterMoodlePlugins.define('emlekezteto', (bm) => {
  const { tr } = BetterMoodleI18n;
  const HOUR = 3600000;
  // A notification may come late, when the computer was asleep. So it says when the deadline is, not how much is left.
  const time = (at) => `${BetterMoodleI18n.date(at, { weekday: 'long' })} ${BetterMoodleI18n.time(at)}`;

  async function plan() {
    const list = [];
    const tasks = await bm.tasks().catch(() => null);
    if (!tasks) return; // what is planned already stays
    for (const task of tasks) {
      if (task.done || !task.due || task.due < Date.now()) continue;
      const before = (ms, id) => { if (task.due - ms > Date.now()) list.push({ id: `${task.id}-${id}`, task: task.id, at: task.due - ms, until: task.due, title: task.name, text: tr('Határidő: {1}. {2}', time(task.due), task.course), url: task.url }); };
      if (bm.settings.elozo) before(24 * HOUR, 'nap');
      before(bm.settings.orak * HOUR, 'ora');
    }
    // When a course did not answer, its reminders stay as they were.
    if (!bm.host.tasksAreWhole()) list.push(...(bm.data.planned || []).filter((r) => r.at > Date.now() && !tasks.some((t) => t.id === r.task)));
    bm.data.planned = [...list];
    if (bm.settings.teendok) {
      const { 'bm_plugin:teendok': own } = await chrome.storage.local.get('bm_plugin:teendok');
      for (const item of own?.items || []) {
        const at = item.due && !item.done ? new Date(`${item.due}T17:00`).getTime() - 24 * HOUR : 0;
        if (at > Date.now()) list.push({ id: `sajat-${item.id}`, at, until: at + 31 * HOUR, title: item.text, text: tr('Erre a napra: {1}.', BetterMoodleI18n.date(new Date(`${item.due}T12:00`), { weekday: 'long' })), url: '/my/' });
      }
    }
    const { allowed } = await bm.remind(list);
    if (allowed) return;
    // Without the permission the least it can do is to speak up on the page, once for each task.
    const said = (bm.data.said ??= {});
    const soon = tasks.filter((t) => !t.done && t.due > Date.now() && t.due < Date.now() + 24 * HOUR && !said[t.id]);
    for (const old of Object.keys(said)) if (said[old] < Date.now() - 48 * HOUR) delete said[old];
    if (!soon.length) return;
    for (const t of soon) said[t.id] = t.due;
    bm.toast(soon.length === 1 ? tr('Hamarosan lejár: {1}', soon[0].name) : tr('{1} feladat jár le egy napon belül', soon.length));
  }
  const heard = (changes, area) => { if (area === 'local' && changes['bm_plugin:teendok'] && bm.settings.teendok) plan().catch(() => {}); };
  chrome.storage.onChanged.addListener(heard);
  bm.onStop(() => chrome.storage.onChanged.removeListener(heard));
  bm.on('settings', plan);
  bm.on('tasks', plan);
  bm.every(1800, plan);
  return plan();
});

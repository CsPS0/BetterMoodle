// ==========================================================================
// BetterMoodle - The settings as a page of their own
// The same window as on the Moodle pages (core/settings.js), filling the tab.
// ==========================================================================
'use strict';

(async () => {
  const { tr } = BetterMoodleI18n;
  const state = await BetterMoodleDress.read(BetterMoodleState.KEYS);
  // These put their texts together as they load, so the language has to be known first.
  for (const file of ['content/covers.js', 'content/loader.js', 'core/cover-sets.js', 'core/plugins.js', 'core/settings-css.js', 'core/settings.js', 'core/report.js', 'core/settings-pages.js', 'core/settings-plugins.js']) {
    await new Promise((resolve, reject) => { document.head.append(Object.assign(document.createElement('script'), { src: `../${file}`, onload: resolve, onerror: reject })); });
  }
  const toast = document.getElementById('toast');
  let hiding = 0;

  const show = () => {
    BetterMoodleCovers.use(state);
    BetterMoodleDress.dress(state);
  };

  const host = {
    page: true,
    state: () => state,
    apply(patch) {
      Object.assign(state, patch);
      return show;
    },
    save: (patch) => chrome.storage.local.set(patch).catch(() => host.toast(tr('Nem sikerült elmenteni. Lehet, hogy megtelt a böngésző tárhelye.'), 'alert-circle')),
    reload(at) {
      location.hash = at;
      location.reload();
    },
    toast(text, icon) {
      toast.replaceChildren(...(icon ? [BetterMoodleUI.icon(icon, 17)] : []), text);
      toast.hidden = false;
      clearTimeout(hiding);
      hiding = setTimeout(() => { toast.hidden = true; }, 3200);
    },
    ask: (message) => chrome.runtime.sendMessage(message),
    courses: () => state.cachedCourses.map(({ id, title }) => ({ id: String(id), title }))
  };

  show();
  const [section, plugin] = location.hash.slice(1).split(':'); // #kiegeszitok:emlekezteto opens one plugin
  const settings = BetterMoodleSettings.open(host, document.body, section);
  if (plugin) BetterMoodleSettings.openPlugin(plugin);

  // Changed on a Moodle page or in the popup
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if ('language' in changes && BetterMoodleI18n.idOf(changes.language.newValue) !== BetterMoodleI18n.language) { location.reload(); return; }
    const fresh = Object.entries(changes).filter(([key, change]) => key in state && JSON.stringify(state[key]) !== JSON.stringify(change.newValue));
    if (!fresh.length) return;
    Object.assign(state, BetterMoodleState.complete({ ...state, ...Object.fromEntries(fresh.map(([key, change]) => [key, change.newValue])) }));
    show();
    settings.sync();
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', show);
})();

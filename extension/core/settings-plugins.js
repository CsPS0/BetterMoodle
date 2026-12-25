// ==========================================================================
// BetterMoodle - The plugins in the settings: switching them on, their own settings, installing
// one from somebody else, and writing one.
// ==========================================================================
'use strict';

(() => {
  const { tr } = BetterMoodleI18n;
  const { h, icon } = BetterMoodleUI;
  const Plugins = BetterMoodlePlugins;
  const { pages, parts: { button, iconButton, note, cover, rows } } = BetterMoodleSettings;
  const win = () => BetterMoodleSettings.window;
  const state = () => win().host.state();
  const GUIDE = 'https://github.com/CsPS0/BetterMoodle/blob/main/docs/plugins.md';
  const guide = () => h('a', { class: 'bms-btn', href: GUIDE, target: '_blank', rel: 'noopener noreferrer' }, icon('external-link', 16), tr('Útmutató'));
  const warn = (...text) => h('div', { class: 'bms-warn', role: 'alert' }, icon('alert-circle', 18), h('span', null, text));

  const { colourOf } = Plugins;
  const own = (id) => state().plugins[id] || {};
  /** Changes what is kept about one plugin. */
  const change = (id, patch, live) => win().set({ plugins: { ...state().plugins, [id]: { ...own(id), ...patch } } }, live);

  // ---- The list --------------------------------------------------------------------------------------
  const line = (plugin) => ({
    title: plugin.name, desc: plugin.description, type: 'switch', words: tr('kiegészítő bővítmény plugin {1}', plugin.settings.map((s) => s.title).join(' ')),
    lead: () => cover(plugin.art, colourOf(plugin)), open: () => openPlugin(plugin.id), openLabel: tr('{1}: részletek és beállítások', plugin.name),
    // One that came with a backup shows first what it would see.
    get: (s) => Plugins.isOn(s, plugin), set: (on) => { if (on && own(plugin.id).unseen) openPlugin(plugin.id); else change(plugin.id, { on }); }
  });
  const community = (s) => Plugins.all(s).filter((p) => !p.official);

  /** The order of the cards on the pages and of the tabs at the edge. */
  function order() {
    const list = h('div', { class: 'bms-list' });
    const draw = () => {
      const on = Plugins.inOrder(state(), Plugins.all(state()).filter((p) => Plugins.isOn(state(), p) && p.places.length));
      const move = (from, to) => {
        const moved = [...on];
        moved.splice(to, 0, ...moved.splice(from, 1));
        win().set({ plugins: { ...state().plugins, ...Object.fromEntries(moved.map((p, at) => [p.id, { ...own(p.id), on: true, at }])) } });
        draw();
        list.children[to]?.querySelector(to < from ? 'button' : 'button:last-child')?.focus();
      };
      list.replaceChildren(...on.map((p, i) => h('div', { class: 'bms-item' }, cover(p.art, colourOf(p)), h('span', { class: 'bms-row-text' }, h('b', null, p.name), h('span', null, p.places.filter((place) => Plugins.isShown(state(), p, place)).map((place) => Plugins.PLACES[place]).join(', ') || tr('Sehol sem látszik'))),
        h('span', { class: 'bms-row-control' }, i ? iconButton('chevron-up', tr('{1} feljebb', p.name), () => move(i, i - 1)) : null, i < on.length - 1 ? iconButton('chevron-down', tr('{1} lejjebb', p.name), () => move(i, i + 1)) : null))));
      if (!on.length) list.append(h('p', { class: 'bms-empty' }, tr('Kapcsolj be egyet fent, és itt sorba rakhatod őket.')));
    };
    draw();
    return list;
  }

  /** What is written in the plugins belongs to the user's own school. Another site only gets it with their yes, given with a real click. */
  const unknownSite = () => h('div', { class: 'bms-fields' }, note(tr('A kiegészítőidben személyes dolgok vannak, ezért csak azon a Moodle-on futnak, ahol először használtad őket. Ez egy másik: {1}. Csak akkor engedd, ha ez is a te iskoládé.', location.host)),
    h('div', { class: 'bms-actions' }, button(tr('Fussanak itt is'), (e) => { if (e.isTrusted) { win().host.know(); win().refresh(); } }, { icon: 'check' })));

  const chapter = {
    id: 'kiegeszitok', group: 'Moodle', title: tr('Kiegészítők'), art: 'kiegeszitok', desc: tr('Olyasmi, amit a Moodle nem tud. Kapcsold be, ami kell, vagy telepíts másoktól.'),
    groups: (s) => [
      win().host.isKnown?.() === false ? { title: tr('Ezen az oldalon nem futnak'), node: unknownSite } : null,
      { title: tr('A BetterMoodle kiegészítői'), note: tr('Ezek a gépeden dolgoznak, és minden adatuk ebben a böngészőben marad.'), items: Plugins.OFFICIAL.map(line) },
      { title: tr('Másoktól'), note: Plugins.canSandbox() ? tr('Bárki írhat kiegészítőt. Elzárva futnak: nem érik el az internetet, és csak azt látják, amit telepítéskor megengedsz.') : tr('Mások kiegészítőit elzárva futtatnánk, de ezt a Firefox még nem tudja. Chrome-ban, Edge-ben és Brave-ben működnek.'), words: tr('telepítés plugin kiegészítő'), items: community(s).length ? community(s).map(line) : null, node: () => h('div', { class: 'bms-actions' }, button(tr('Telepítés kódból vagy fájlból'), () => BetterMoodleSettings.receive(), { icon: 'plus', main: !community(s).length }), button(tr('Sajátot írok'), () => write(), { icon: 'terminal' }), guide()) },
      { title: tr('Sorrend'), note: tr('Ebben a sorrendben állnak a kártyák az oldalakon és a könyvjelzők a jobb szélen.'), words: tr('könyvjelző kártya sorrend'), node: order }
    ]
  };
  pages.splice(pages.findIndex((p) => p.id === 'tananyag') + 1, 0, chapter);

  // ---- One plugin -------------------------------------------------------------------------------------
  const TYPES = { switch: 'switch', number: 'range', choice: 'segment', text: 'text', colour: 'colour' };
  const setting = (plugin, s) => ({
    ...s, type: s.type === 'choice' && (s.options.length > 4 || s.options.some(([, label]) => label.length > 14)) ? 'pick' : TYPES[s.type], required: true,
    get: (all) => Plugins.settingsOf(all, plugin)[s.id], set: (value, live) => { if (Plugins.fitsSetting(s, value)) change(plugin.id, { settings: { ...own(plugin.id).settings, [s.id]: value } }, live); }
  });

  /** Notifications are a permission of the browser. It can only be asked for on the extension's own page. */
  function notifications(plugin) {
    const el = h('span', { class: 'bms-row-control' });
    const draw = async () => {
      const allowed = (await win().host.ask({ type: 'CAN_NOTIFY' }).catch(() => null))?.allowed;
      if (allowed) el.replaceChildren(h('span', { class: 'bms-ratio', 'data-tone': 'ok' }, icon('check', 16), tr('Engedélyezve')));
      else if (win().host.page) el.replaceChildren(button(tr('Engedélyezés'), async () => { await chrome.permissions.request({ permissions: ['notifications'] }); draw(); }, { small: true, main: true }));
      else el.replaceChildren(button(tr('Engedélyezés'), () => win().host.ask({ type: 'OPEN_OPTIONS', section: `kiegeszitok:${plugin.id}` }), { small: true, main: true, icon: 'external-link' }));
    };
    draw();
    return el;
  }

  function openPlugin(id) {
    const find = () => Plugins.all(state()).find((p) => p.id === id);
    if (!find()) return;
    win().sub(find().name, () => {
      const plugin = find();
      const code = state().userPlugins.find((p) => p.id === id)?.code;
      const about = [plugin.author && !plugin.official ? tr('Készítette: {1}', plugin.author) : plugin.official ? tr('A BetterMoodle saját kiegészítője') : '', plugin.version ? tr('{1} változat', plugin.version) : ''].filter(Boolean).join(', ');
      const group = (title, ...nodes) => h('section', { class: 'bms-group' }, title ? h('h3', null, title) : null, nodes);
      return [
        h('div', { class: 'bms-plugin' }, cover(plugin.art, colourOf(plugin)), h('div', null, h('p', null, plugin.description), about ? h('p', { class: 'bms-note' }, about) : null)),
        group('', rows([
          { title: tr('Bekapcsolva'), desc: own(id).unseen ? tr('Egy mentésből jött. Nézd meg lent, mit láthat, mielőtt bekapcsolod.') : '', type: 'switch', get: (s) => Plugins.isOn(s, plugin), set: (on) => change(id, { on, unseen: undefined }) },
          ...(plugin.needs.includes('notifications') ? [{ title: tr('Értesítések'), desc: tr('A böngésző ehhez külön engedélyt kér.'), node: () => notifications(plugin) }] : []),
          ...plugin.settings.map((s) => setting(plugin, s))
        ])),
        plugin.places.length ? group(tr('Hol látsszon?'), rows(plugin.places.map((place) => ({
          title: Plugins.PLACES[place], type: 'switch', get: (s) => Plugins.isShown(s, plugin, place),
          set: (on) => change(id, { hide: on ? (own(id).hide || []).filter((p) => p !== place) : [...(own(id).hide || []), place] })
        })))) : null,
        plugin.official ? null : group(tr('Mit láthat?'), permissions(plugin)),
        group(tr('Adatai'), rows([
          { title: tr('Mentés fájlba'), desc: tr('Minden, amit ebben a kiegészítőben felírtál.'), type: 'button', label: tr('Mentés'), run: async () => { const data = Object.assign({}, ...Object.values(await chrome.storage.local.get(Plugins.keysOf(id)))); if (Object.keys(data).length) BetterMoodleSettings.saveFile(`bettermoodle-${id}.json`, JSON.stringify(data, null, 2)); else win().toast(tr('Ennek a kiegészítőnek még nincs adata.'), 'file'); } },
          { title: tr('Törlés'), desc: tr('Nem lehet visszavonni.'), type: 'button', label: tr('Adatok törlése'), danger: true, run: () => sure(tr('Minden törlődik, amit ebben a kiegészítőben felírtál.'), tr('Törlés'), async () => { await chrome.storage.local.remove(Plugins.keysOf(id)); openPlugin(id); win().toast(tr('Törölve'), 'trash'); }, () => openPlugin(id)) }
        ])),
        plugin.official ? null : h('div', { class: 'bms-actions' }, button(tr('Megosztás'), () => BetterMoodleSettings.share('plugin', plugin.name, { code }), { icon: 'copy' }), button(tr('Kód szerkesztése'), () => write(code), { icon: 'terminal' }),
          button(tr('Eltávolítás'), () => sure(tr('A(z) „{1}” kiegészítő és minden adata törlődik.', plugin.name), tr('Eltávolítás'), () => remove(id), () => openPlugin(id)), { icon: 'trash', danger: true }))
      ];
    });
  }
  function sure(text, label, yes, no) {
    win().sub(tr('Biztos?'), () => [h('div', { class: 'bms-fields' }, note(text), h('div', { class: 'bms-actions' }, button(label, yes, { danger: true }), button(tr('Mégse'), no)))]);
  }
  function remove(id) {
    const { [id]: _, ...plugins } = state().plugins;
    win().set({ userPlugins: state().userPlugins.filter((p) => p.id !== id), plugins });
    chrome.storage.local.remove(Plugins.dataKey(id));
    win().fillToc();
    win().show('kiegeszitok');
    win().toast(tr('Eltávolítva'), 'trash');
  }
  const permissions = (plugin) => h('ul', { class: 'bms-needs' }, plugin.needs.length ? plugin.needs.map((need) => h('li', null, icon('eye', 17), Plugins.NEEDS[need])) : h('li', null, icon('check', 17), tr('Semmit sem lát a Moodle-ból.')));

  // ---- Installing ---------------------------------------------------------------------------------------
  function put(plugin, code) {
    win().set({ userPlugins: [...state().userPlugins.filter((p) => p.id !== plugin.id), { id: plugin.id, code }], plugins: { ...state().plugins, [plugin.id]: { ...own(plugin.id), on: true, unseen: undefined } } });
  }
  /** Shows what somebody else's plugin is and may do. Nothing of it runs before the user says yes. */
  function install(code) {
    win().sub(tr('Kiegészítő telepítése'), () => {
      let plugin;
      try { plugin = Plugins.read(code); } catch (err) { return [warn(err.message)]; }
      const old = community(state()).find((p) => p.id === plugin.id);
      const more = old ? plugin.needs.filter((need) => !old.needs.includes(need)) : [];
      return [
        h('div', { class: 'bms-plugin' }, cover(plugin.art, colourOf(plugin)), h('div', null, h('h3', null, plugin.name), h('p', null, plugin.description || tr('A készítője nem írt hozzá leírást.')),
          h('p', { class: 'bms-note' }, [plugin.author ? tr('Készítette: {1}', plugin.author) : tr('Ismeretlen készítő'), plugin.version && tr('{1} változat', plugin.version), old && tr('nálad most: {1}', old.version || tr('változat nélkül'))].filter(Boolean).join(', ')))),
        h('section', { class: 'bms-group' }, h('h3', null, tr('Mit láthat?')), permissions(plugin), more.length ? warn(tr('Az új változat többet szeretne látni, mint a régi.')) : null,
          note(tr('Az internetet és a jelszavaidat nem éri el. A BetterMoodle nem ellenőrizte: csak olyantól telepíts, akiben megbízol.'))),
        Plugins.canSandbox() ? null : warn(tr('Ebben a böngészőben mások kiegészítői nem futnak.')),
        h('div', { class: 'bms-actions' }, button(old ? tr('Frissítés') : tr('Telepítés'), () => { put(plugin, code); win().fillToc(); openPlugin(plugin.id); win().toast(old ? tr('Frissítve') : Plugins.canSandbox() ? tr('Telepítve és bekapcsolva') : tr('Telepítve, de ebben a böngészőben nem fut'), 'check'); }, { main: true, icon: 'plus' }), button(tr('Mégse'), () => win().show('kiegeszitok'))),
        h('details', { class: 'bms-code' }, h('summary', null, tr('A kiegészítő kódja')), h('pre', null, code))
      ];
    });
  }

  // ---- Writing one --------------------------------------------------------------------------------------
  const FIRST = `/* @bettermoodle
{
  "id": "${tr('elso-kiegeszitom')}",
  "name": "${tr('Első kiegészítőm')}",
  "version": "1.0",
  "author": "",
  "description": "${tr('Megszámolja, hány feladatod van még.')}",
  "needs": ["tasks"],
  "places": ["dashboard"],
  "art": "lampa"
}
*/
BetterMoodle.plugin(async (bm) => {
  let open = null;

  bm.show('dashboard', (ui) => ui.stack(
    open === null ? ui.text('${tr('Számolok…')}') : ui.row(ui.number(open), ui.text('${tr('feladat vár még rád')}')),
    ui.button('${tr('Kihívás elfogadva')}', () => {
      bm.data.clicks = (bm.data.clicks || 0) + 1;
      bm.toast(\`${tr('Ez a(z) {1}. nekifutás', '${bm.data.clicks}')}\`);
    }, { kind: 'main' })
  ));

  open = (await bm.tasks()).filter((task) => !task.done).length;
});
`;
  const drafts = new Map(); // what was written but not run yet, until the page is left
  function write(start = '') {
    const area = h('textarea', { class: 'bms-area is-code', spellcheck: 'false', 'aria-label': tr('A kiegészítő kódja'), value: drafts.get(start) || start || FIRST, oninput: () => drafts.set(start, area.value), onkeydown: (e) => {
      if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); area.setRangeText('  ', area.selectionStart, area.selectionEnd, 'end'); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); run(); }
    } });
    const log = h('pre', { class: 'bms-log', 'aria-label': tr('Napló') });
    const answer = h('div');
    let id = '';
    const host = globalThis.BetterMoodlePluginHost;
    const lines = () => {
      const all = (id && host?.logs.get(id)) || [];
      log.textContent = all.join('\n') || (win().host.page ? tr('A naplót a Moodle-ban megnyitott beállításokban látod.') : tr('Itt jelenik meg, amit a bm.log() kiír, és ha hiba van.'));
      log.scrollTop = log.scrollHeight;
    };
    const run = () => {
      let plugin;
      try { plugin = Plugins.read(area.value); } catch (err) { answer.replaceChildren(warn(err.message)); return; }
      answer.replaceChildren();
      drafts.delete(start);
      id = plugin.id;
      host?.logs.delete(id);
      put(plugin, area.value);
      lines();
      if (!Plugins.canSandbox()) win().toast(tr('Elmentve. Ebben a böngészőben nem fut: próbáld Chrome-ban, Edge-ben vagy Brave-ben.'), 'check');
      else win().toast(win().host.page ? tr('Elmentve. A megnyitott Moodle-oldalakon már fut.') : tr('Fut. Az ablak mögött látod.'), 'play');
    };
    const timer = setInterval(() => { if (log.isConnected) lines(); else if (id || !win()) clearInterval(timer); }, 700);
    win().sub(start ? tr('Kód szerkesztése') : tr('Saját kiegészítő'), () => h('div', { class: 'bms-fields' },
      note(tr('A leírás a kód elején mondja meg, ki ő és mit láthat. Mentés után rögtön fut. Ctrl+Enter is elindítja.')), area,
      h('div', { class: 'bms-actions' }, button(tr('Mentés és futtatás'), run, { main: true, icon: 'play' }), win().host.page ? null : button(tr('Az oldal megnézése'), () => win().peek(true), { icon: 'eye' }), guide()), answer, h('div', { class: 'bms-field' }, h('b', null, tr('Napló')), log)));
    lines();
  }

  Object.assign(BetterMoodleSettings, { openPlugin, installPlugin: install, writePlugin: write, cleanPluginStates: Plugins.cleanStates });
})();

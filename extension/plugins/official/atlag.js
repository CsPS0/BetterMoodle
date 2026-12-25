// BetterMoodle, official plugin: averages of marks, 1 to 5
'use strict';

BetterMoodlePlugins.define('atlag', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const marks = () => (bm.data.marks ??= {}); // { courseId: [{ v, w, id, from }] }, w is the weight in %
  const own = () => (bm.data.own ??= []); // subjects that are not in this Moodle: [{ id, name }]
  let courses = [];
  let offered = [];
  let at = '';
  let weight = 100;
  let target = '5';
  let naming = null;

  const of = (id) => marks()[id] || [];
  const average = (list) => { const all = list.reduce((sum, m) => sum + m.w, 0); return all ? list.reduce((sum, m) => sum + m.v * m.w, 0) / all : 0; };
  const show = (n) => BetterMoodleI18n.number(n, 2);
  /** The mark at the end of the term, by the limit in the settings. */
  const rounded = (n) => Math.min(5, Math.floor(n + 1 - bm.settings.hatar / 100 + 1e-9));
  const COLOURS = [, 0, 0, 1, 4, 6];
  const NTH = ['', tr('1-es'), tr('2-es'), tr('3-as'), tr('4-es'), tr('5-ös')];
  const subjects = () => [...courses.map((c) => ({ id: c.id, name: c.name })), ...own()];
  const nameOf = (id) => subjects().find((s) => s.id === id)?.name || tr('Régebbi kurzus');
  const add = (v) => { (marks()[at] ??= []).push({ v, w: weight, id: bm.newId() }); };
  /** How many fives (or how many of the target) it takes until the average reaches the target. */
  function needed(goal) {
    const list = [...of(at)];
    if (list.length && rounded(average(list)) >= goal) return 0;
    for (let n = 1; n <= 30; n++) {
      list.push({ v: 5, w: 100 });
      if (rounded(average(list)) >= goal) return n;
    }
    return Infinity;
  }

  const panel = (ui) => {
    const list = of(at);
    const mean = average(list);
    const goal = Number(target);
    const need = needed(goal);
    const next = [1, 2, 3, 4, 5].map((v) => [v, average([...list, { v, w: weight }])]);
    const enough = list.length ? next.find(([, a]) => rounded(a) >= goal)?.[0] : 0;
    const news = offered.filter((o) => o.courseId === at && !of(at).some((m) => m.from === o.from));
    return ui.stack({ gap: 'large' },
      ui.stack({ gap: 'small' },
        ui.select(at, [...subjects().map((s) => [s.id, `${s.name}${of(s.id).length ? ` (${show(average(of(s.id)))})` : ''}`])], (v) => { at = v; }, { label: tr('Tantárgy') }),
        naming === null ? ui.row(ui.button(tr('Másik tantárgy'), () => { naming = ''; }, { small: true, kind: 'quiet', icon: 'plus' }), own().some((s) => s.id === at) ? ui.button(tr('Tantárgy törlése'), () => { bm.data.own = own().filter((s) => s.id !== at); delete marks()[at]; at = subjects()[0]?.id || ''; }, { small: true, kind: 'quiet', sure: tr('A jegyeivel együtt?') }) : null)
          : ui.row({ wrap: false }, ui.field(naming, (v) => { naming = v; }, { key: 'naming', placeholder: tr('A tantárgy neve'), max: 60 }), ui.button(tr('Hozzáadás'), () => { const name = naming.trim(); naming = null; if (name) { at = `sajat-${Date.now().toString(36)}`; own().push({ id: at, name }); } }, { kind: 'main' }))),
      at ? [
        list.length ? ui.row({ gap: 'large', wrap: false }, ui.number(show(mean), { size: 'large' }), ui.stack({ gap: 'small' }, ui.badge(tr('Így {1} lenne', NTH[rounded(mean)]), { colour: COLOURS[rounded(mean)] }), ui.text(tr('{1} jegyből', list.length), { size: 'small' }))) : ui.text(tr('Kattints a jegyeidre sorban, ahogy kaptad őket.')),
        ui.stack({ gap: 'small' }, ui.title(tr('Új jegy')), ui.grid({ columns: 5 }, [1, 2, 3, 4, 5].map((v) => ui.button(String(v), () => add(v), { colour: COLOURS[v], wide: true }))),
          ui.segment(String(weight), [['50', '50%'], ['100', '100%'], ['200', '200%'], ['300', '300%']], (v) => { weight = Number(v); }, { label: tr('Súly') })),
        news.length ? ui.box(ui.text(tr('A Moodle-ban {1} jegyed van ehhez: {2}.', news.length, news.map((o) => o.v).join(', '))), ui.button(tr('Hozzáadás'), () => { (marks()[at] ??= []).push(...news.map((o) => ({ v: o.v, w: 100, id: bm.newId(), from: o.from }))); }, { small: true })) : null,
        list.length ? ui.stack({ gap: 'small' }, ui.title(tr('Jegyeid')), ui.row({ gap: 'small' }, list.map((m) => ui.button(m.w === 100 ? String(m.v) : `${m.v} (${m.w}%)`, () => { marks()[at] = of(at).filter((x) => x !== m); if (!of(at).length) delete marks()[at]; }, { key: m.id, small: true, sure: tr('Törlöd?'), hint: tr('Kattints rá a törléshez') })))) : null,
        list.length ? ui.stack({ gap: 'small' }, ui.title(tr('Mi lenne, ha a következő…')), ui.bars(next.map(([v, a]) => ({ label: NTH[v], value: a, text: show(a), colour: COLOURS[rounded(a)] })), { max: 5, label: tr('Az új átlag') })) : null,
        list.length ? ui.stack({ gap: 'small' }, ui.row(ui.title(tr('Szeretnék')), ui.segment(target, ['2', '3', '4', '5'], (v) => { target = v; }, { label: tr('Cél') })),
          ui.text(need === 0 ? tr('Megvan, ez már {1}.{2}', NTH[goal], enough === 1 ? tr(' A következő jegyed akármilyen lehet, így marad.') : enough ? tr(' A következő jegyed akár {1} is lehet, így marad.', NTH[enough]) : '')
            : need === Infinity ? tr('Ehhez harminc ötös sem lenne elég.') : need === 1 && enough ? tr('Ehhez a következő legyen legalább {1}.', NTH[enough]) : tr('Ehhez {1} darab ötös kell.', need))) : null
      ] : ui.text(tr('Vegyél fel egy tantárgyat, és írd be a jegyeidet.')));
  };
  bm.show('panel', panel);
  bm.show('dashboard', (ui) => {
    const with_ = subjects().filter((s) => of(s.id).length);
    if (!with_.length) return ui.stack(ui.text(tr('Írd be a jegyeidet, és itt látod majd tantárgyanként az átlagodat.')), ui.row(ui.button(tr('Jegyek beírása'), bm.openPanel, { kind: 'main' })));
    const means = with_.map((s) => average(of(s.id)));
    return ui.stack(ui.list(with_.map((s, i) => ui.item(s.name, { key: s.id, course: s.id.startsWith('sajat') ? undefined : s.id, icon: 'grades', side: show(means[i]), onClick: () => { at = s.id; bm.openPanel(); } }))),
      ui.line(), ui.row({ align: 'between' }, ui.text(tr('Összesen'), { strong: true }), ui.text(show(means.reduce((a, b) => a + b, 0) / means.length), { strong: true, size: 'large' })));
  });
  bm.command('atlag', tr('Átlagszámító megnyitása'), bm.openPanel, tr('jegy osztályzat'));

  // Marks that teachers gave in Moodle as "4,00"; anything that is not a whole mark from 1 to 5 stays out.
  const read = async () => { offered = (await bm.tasks().catch(() => [])).map((t) => ({ from: t.id, courseId: t.courseId, v: Number((/^([1-5])(?:[.,]0+)?(?:\s*\/\s*5(?:[.,]0+)?)?$/.exec(t.grade) || [])[1]) })).filter((o) => o.v); };
  bm.on('panel', (open) => { if (open) return read(); });

  courses = await bm.courses();
  const { courseId } = await bm.page();
  at = subjects().find((s) => s.id === courseId)?.id || Object.keys(marks())[0] || subjects()[0]?.id || '';
  bm.redraw();
});

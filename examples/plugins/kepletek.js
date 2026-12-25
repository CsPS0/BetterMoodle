/* @bettermoodle
{
  "id": "kepletek",
  "name": "Képletgyűjtemény",
  "version": "1.0",
  "author": "BetterMoodle",
  "description": "A saját képleteid kurzusonként. A kurzus oldalán mindig ott vannak, ami oda való.",
  "needs": ["courses", "page"],
  "places": ["course", "panel"],
  "art": [
    ["shade", "M-10 124h120v60h-120z"],
    ["light", "M22 48h56v62h-56z"],
    ["dark", "M34 82l7 14l12 -34h16", 5],
    ["main", "M56 88l12 14M68 88l-12 14", 5]
  ]
}
*/
BetterMoodle.plugin(async (bm) => {
  // { id, course, name, text }
  const all = () => (bm.data.formulas ??= []);
  let courses = [];
  let here = '';
  let chosen = '';
  let query = '';
  let name = '';
  let text = '';

  const add = () => {
    if (!name.trim() || !text.trim()) return;
    all().push({ id: Date.now(), course: chosen, name: name.trim(), text: text.trim() });
    name = '';
    text = '';
  };
  const row = (ui, f) => ui.item(f.name, {
    key: f.id, note: f.text, course: f.course || undefined,
    end: [
      ui.button('', async () => { await bm.copy(f.text); bm.toast('Kimásolva'); }, { icon: 'copy', kind: 'quiet', small: true, hint: 'Másolás' }),
      ui.button('', () => { bm.data.formulas = all().filter((x) => x !== f); }, { icon: 'trash', kind: 'quiet', small: true, hint: 'Törlés', sure: 'Törlöd?' })
    ]
  });

  bm.show('panel', (ui) => {
    const words = query.toLowerCase();
    const found = all().filter((f) => `${f.name} ${f.text}`.toLowerCase().includes(words));
    return ui.stack(
      all().length > 4 ? ui.field(query, (v) => { query = v; }, { placeholder: 'Keresés' }) : null,
      found.length ? ui.list(found.map((f) => row(ui, f))) : ui.empty(all().length ? 'Nincs ilyen képlet.' : 'Írd fel az elsőt, például: Pitagorasz-tétel, a² + b² = c²'),
      ui.box(
        ui.field(name, (v) => { name = v; }, { label: 'A neve', key: 'name' }),
        ui.field(text, (v) => { text = v; }, { label: 'A képlet', key: 'text', onEnter: (v) => { text = v; add(); } }),
        ui.select(chosen, [['', 'Mindenhová'], ...courses.map((c) => [c.id, c.name])], (v) => { chosen = v; }, { label: 'Kurzus' }),
        ui.button('Hozzáadás', add, { kind: 'main', disabled: !name.trim() || !text.trim() })));
  });

  // What the page is about and which courses there are comes from BetterMoodle; both are in "needs".
  courses = await bm.courses();
  here = (await bm.page()).courseId;
  chosen = here;
  if (here && all().some((f) => f.course === here)) bm.show('course', (ui) => ui.list(all().filter((f) => f.course === here).map((f) => row(ui, f))));
  bm.command('megnyitas', 'Képletgyűjtemény megnyitása', bm.openPanel, 'formula');
});

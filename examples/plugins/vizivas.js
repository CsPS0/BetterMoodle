/* @bettermoodle
{
  "id": "vizivas",
  "name": "Igyál vizet!",
  "version": "1.0",
  "author": "BetterMoodle",
  "description": "Számolja, hány pohár vizet ittál ma, és szól, ha rég nem ittál.",
  "places": ["dashboard", "sidebar"],
  "settings": [
    { "id": "cel", "type": "number", "title": "Napi cél", "value": 8, "min": 3, "max": 15, "unit": " pohár" },
    { "id": "szol", "type": "number", "title": "Szóljon ennyi idő után", "value": 60, "min": 15, "max": 180, "step": 15, "unit": " perc" }
  ],
  "art": [
    ["shade", "M-10 118h120v60h-120z"],
    ["light", "M28 54h44l-6 64h-32z"],
    ["main", "M32 76q10 -7 20 0t18 0l-4 40h-30z"],
    ["dark", "M60 40l12 -14", 5]
  ]
}
*/
BetterMoodle.plugin((bm) => {
  const today = () => new Date().toDateString();
  const glasses = () => (bm.data.day === today() ? bm.data.glasses : 0);

  function drink(n) {
    bm.data.glasses = Math.max(0, glasses() + n);
    bm.data.day = today();
    if (n > 0) bm.data.last = Date.now();
  }

  bm.show('dashboard', (ui) => ui.row({ gap: 'large', wrap: false },
    ui.ring(glasses() / bm.settings.cel, { label: String(glasses()), note: `a ${bm.settings.cel}-ból`, size: 'small', colour: 3 }),
    ui.stack({ gap: 'small' },
      ui.text(glasses() >= bm.settings.cel ? 'Mára megvan!' : `Még ${bm.settings.cel - glasses()} pohár.`),
      ui.row(ui.button('Ittam egyet', () => drink(1), { kind: 'main' }), ui.button('−', () => drink(-1), { hint: 'Eggyel kevesebb' })))));
  bm.show('sidebar', (ui) => ui.bar(glasses() / bm.settings.cel, { label: 'Víz', side: `${glasses()} / ${bm.settings.cel}`, colour: 3 }));

  // Every minute: was the last one long ago? It speaks up once, then waits for the next glass.
  bm.every(60, () => {
    const last = Math.max(bm.data.last || 0, bm.data.told || 0);
    if (!last) bm.data.told = Date.now();
    else if (glasses() < bm.settings.cel && Date.now() - last > bm.settings.szol * 60_000) {
      bm.data.told = Date.now();
      bm.toast('Rég ittál. Egy pohár víz most jól jönne.');
    }
  });
});

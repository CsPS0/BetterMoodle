/* @bettermoodle
{
  "id": "dobokocka",
  "name": "Mivel kezdjem?",
  "version": "1.0",
  "author": "BetterMoodle",
  "description": "Ha nem tudsz dönteni, kisorsolja, melyik feladattal kezdd.",
  "needs": ["tasks"],
  "places": ["dashboard", "panel"],
  "settings": [
    { "id": "kozeli", "type": "switch", "title": "Csak a hét napon belül esedékes feladatokból", "value": false }
  ],
  "art": [
    ["shade", "M-10 116h120v64h-120z"],
    ["light", "M30 62h44a8 8 0 0 1 8 8v44a8 8 0 0 1 -8 8h-44a8 8 0 0 1 -8 -8v-44a8 8 0 0 1 8 -8z"],
    ["main", "M32 77a5 5 0 1 0 10 0a5 5 0 1 0 -10 0zM62 107a5 5 0 1 0 10 0a5 5 0 1 0 -10 0zM47 92a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z"]
  ]
}
*/
BetterMoodle.plugin((bm) => {
  let chosen = null;

  async function draw() {
    const week = Date.now() + 7 * 24 * 3600 * 1000;
    const open = (await bm.tasks()).filter((task) => !task.done && (!bm.settings.kozeli || (task.due && task.due < week)));
    chosen = open.length ? open[Math.floor(Math.random() * open.length)] : 'none';
    // Everything in bm.data is still there the next time
    if (open.length) bm.data.count = (bm.data.count || 0) + 1;
  }

  const card = (ui) => ui.stack(
    chosen === null ? ui.text('Nyomd meg a gombot, és kapsz egy feladatot a teendőid közül.')
      : chosen === 'none' ? ui.empty('Nincs miből választani: mindennel kész vagy.')
        : ui.item(chosen.name, { note: chosen.course, course: chosen.courseId, url: chosen.url }),
    ui.row({ align: 'between' },
      ui.button(chosen ? 'Másikat kérek' : 'Sorsolás', draw, { kind: 'main' }),
      bm.data.count ? ui.text(`${bm.data.count} sorsolás eddig`, { size: 'small', tone: 'muted' }) : null)
  );

  bm.show('dashboard', card);
  bm.show('panel', card);
  bm.command('sorsolas', 'Sorsolj nekem egy feladatot', async () => { await draw(); if (chosen !== 'none') bm.toast(chosen.name); });
});

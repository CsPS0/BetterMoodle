// BetterMoodle, official plugin: flash cards in five boxes. A card that was known waits longer in the next box; one that was not starts again.
'use strict';

BetterMoodlePlugins.define('kartyak', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const DAY = 86400000;
  const WAIT = [0, 1, 3, 7, 16, 35]; // days until a card in this box comes back
  const decks = () => (bm.data.decks ??= []);
  let courses = [];
  let view = 'decks'; // 'decks' | 'deck' | 'learn' | 'write'
  let deck = null;
  let turned = false;
  let queue = [];
  let right = 0;
  let asked = 0;
  let draft = { q: '', a: '' };
  let pasted = '';

  const morning = () => new Date().setHours(0, 0, 0, 0);
  const dueOf = (d) => d.cards.filter((c) => (c.due || 0) <= Date.now());
  const waiting = () => decks().reduce((sum, d) => sum + dueOf(d).length, 0);
  const shuffle = (list) => list.map((c) => [Math.random(), c]).sort((a, b) => a[0] - b[0]).map(([, c]) => c);

  function learn(d, all) {
    deck = d;
    queue = shuffle(all ? d.cards : dueOf(d));
    [right, asked, turned, view] = [0, queue.length, false, 'learn'];
  }
  function answer(known) {
    const card = queue.shift();
    turned = false;
    if (known) {
      card.box = Math.min(5, (card.box || 0) + 1);
      card.due = morning() + WAIT[card.box] * DAY;
      if (!card.missed) right++;
      delete card.missed;
      bm.host.did('kartyak');
    } else {
      Object.assign(card, { box: 0, due: 0, missed: true });
      queue.splice(Math.min(queue.length, 3), 0, card); // it comes again in a moment
    }
  }
  const card = (q, a) => ({ id: bm.newId(), q: q.trim().slice(0, 2000), a: a.trim().slice(0, 2000), box: 0, due: 0 });
  function add() {
    if (!draft.q.trim() || !draft.a.trim()) return;
    deck.cards.push(card(draft.q, draft.a));
    draft = { q: '', a: '' };
  }
  /** "question; answer" on every line, also with a tab, as spreadsheets copy it. A dash only counts where there is neither. */
  const readLines = (text) => text.split('\n').map((line) => {
    const between = [/\t/, /;/, /\s[–-]\s/, /\s=\s/].map((sign) => sign.exec(line.trim())).find(Boolean);
    if (!between) return null;
    const [q, a] = [line.trim().slice(0, between.index), line.trim().slice(between.index + between[0].length)];
    return q.trim() && a.trim() ? card(q, a) : null;
  }).filter(Boolean);
  const asLines = (d) => d.cards.map((c) => `${c.q.replace(/[\n;\t]+/g, ' ')}; ${c.a.replace(/[\n;\t]+/g, ' ')}`).join('\n');

  const back = (ui, to, label) => ui.row(ui.button(label, () => { view = to; }, { icon: 'arrow-left', kind: 'quiet', small: true }));

  const VIEWS = {
    decks: (ui) => [
      decks().length ? ui.list(decks().map((d) => ui.item(d.name, {
        key: d.id, course: d.course || undefined, art: 'kartyak', colour: 1, note: tr('{1} kártya', d.cards.length), side: dueOf(d).length ? tr('{1} vár', dueOf(d).length) : tr('kész'), tone: dueOf(d).length ? 'accent' : 'muted', onClick: () => { deck = d; view = 'deck'; }
      }))) : ui.empty(tr('Csinálj egy paklit szavakból, évszámokból vagy képletekből. Naponta pár perc, és megmaradnak.'), { art: 'kartyak', colour: 1 }),
      ui.button(tr('Új pakli'), () => { deck = { id: bm.newId(), name: tr('Új pakli'), course: '', cards: [] }; decks().push(deck); view = 'write'; }, { icon: 'plus', kind: decks().length ? '' : 'main' })
    ],
    deck: (ui) => [
      back(ui, 'decks', tr('Paklik')), ui.title(deck.name, { size: 'large' }),
      ui.bars([0, 1, 2, 3, 4, 5].map((box) => { const n = deck.cards.filter((c) => (c.box || 0) === box).length; return { label: [tr('Új'), tr('1 nap'), tr('3 nap'), tr('1 hét'), tr('2 hét'), tr('1 hó')][box], value: n, text: n ? String(n) : '', colour: [0, 1, 1, 3, 4, 6][box] }; }), { label: tr('Kártyák dobozonként') }),
      ui.row(ui.button(dueOf(deck).length ? tr('Tanulás: {1} kártya', dueOf(deck).length) : tr('Ma ezzel kész vagy'), () => learn(deck), { kind: 'main', icon: 'play', disabled: !dueOf(deck).length }), deck.cards.length ? ui.button(tr('Mind, sorban'), () => learn(deck, true)) : null),
      ui.row(ui.button(tr('Kártyák szerkesztése'), () => { view = 'write'; }, { icon: 'pencil', small: true }), deck.cards.length ? ui.button(tr('Pakli másolása'), async () => { await bm.copy(asLines(deck)); bm.toast(tr('A pakli a vágólapon. Bárki beillesztheti a sajátjába.')); }, { icon: 'copy', small: true }) : null,
        ui.button(tr('Törlés'), () => { bm.data.decks = decks().filter((d) => d !== deck); view = 'decks'; }, { small: true, kind: 'danger', sure: tr('A kártyákkal együtt?') }))
    ],
    learn: (ui) => {
      const now = queue[0];
      if (!now) return [back(ui, 'deck', deck.name), ui.empty(asked ? tr('Kész. {1} kártyából {2} elsőre megvolt.', asked, right) : tr('Ma ezzel kész vagy.'), { art: 'sorozat', colour: 1 }), ui.button(tr('Vissza a paklikhoz'), () => { view = 'decks'; }, { kind: 'main' })];
      return [back(ui, 'deck', deck.name), ui.bar((asked - queue.length) / asked, { side: `${Math.max(0, asked - queue.length)} / ${asked}` }),
        ui.flip(now.q, now.a, turned, () => { turned = !turned; }, { key: now.id, colour: 1, frontLabel: tr('Kérdés'), backLabel: tr('Válasz') }),
        turned ? ui.grid({ columns: 2 }, ui.button(tr('Nem tudtam'), () => answer(false), { wide: true, colour: 0 }), ui.button(tr('Tudtam'), () => answer(true), { wide: true, colour: 6 })) : ui.button(tr('Válasz megfordítása'), () => { turned = true; }, { wide: true })];
    },
    write: (ui) => [
      back(ui, deck.cards.length ? 'deck' : 'decks', tr('Vissza')),
      ui.field(deck.name, (v) => { deck.name = v.slice(0, 60) || tr('Névtelen pakli'); }, { key: 'name', label: tr('A pakli neve'), max: 60 }),
      ui.select(deck.course, [['', tr('Nincs kurzushoz kötve')], ...courses.map((c) => [c.id, c.name])], (v) => { deck.course = v; }, { label: tr('Kurzus') }),
      ui.box(ui.field(draft.q, (v) => { draft.q = v; }, { key: 'q', label: tr('Kérdés'), max: 2000 }), ui.field(draft.a, (v) => { draft.a = v; }, { key: 'a', label: tr('Válasz'), max: 2000, onEnter: (v) => { draft.a = v; add(); } }), ui.button(tr('Kártya hozzáadása'), add, { kind: 'main', disabled: !draft.q.trim() || !draft.a.trim() })),
      ui.box(ui.field(pasted, (v) => { pasted = v; }, { key: 'pasted', type: 'area', rows: 4, label: tr('Vagy sok kártya egyszerre, soronként egy'), placeholder: tr('alma; apple\n1848; a forradalom éve') }),
        ui.button(readLines(pasted).length ? tr('{1} kártya hozzáadása', readLines(pasted).length) : tr('Hozzáadás'), () => { deck.cards.push(...readLines(pasted)); pasted = ''; }, { disabled: !readLines(pasted).length })),
      deck.cards.length ? ui.list(deck.cards.map((c) => ui.item(c.q, { key: c.id, note: c.a, end: [ui.button('', () => { deck.cards = deck.cards.filter((x) => x !== c); }, { icon: 'x', kind: 'quiet', small: true, hint: tr('Kártya törlése') })] }))) : null
    ]
  };

  bm.show('panel', (ui) => ui.stack(VIEWS[view](ui)));
  bm.show('dashboard', (ui) => {
    const n = waiting();
    if (!decks().length) return VIEWS.decks(ui).slice(0, 1).concat(ui.button(tr('Új pakli'), bm.openPanel, { kind: 'main', icon: 'plus' }));
    return ui.row({ align: 'between' }, ui.stack({ gap: 'small' }, ui.number(n, { size: 'small' }), ui.text(n ? tr('kártya vár ma rád', n) : tr('Mára minden kártya megvolt.'))),
      n ? ui.button(tr('Tanulás'), () => { learn(decks().reduce((most, d) => (dueOf(d).length > dueOf(most).length ? d : most))); bm.openPanel(); }, { kind: 'main', icon: 'play' }) : null);
  });
  // Another tab changed the cards: what is open here has to be found again among them.
  bm.on('data', () => {
    if (deck) deck = decks().find((d) => d.id === deck.id) || null;
    if (!deck) view = 'decks';
    else queue = queue.map((c) => deck.cards.find((x) => x.id === c.id)).filter(Boolean);
  });
  bm.command('kartyak', tr('Tanulókártyák megnyitása'), bm.openPanel, tr('szavak szókártya memória'));
  courses = await bm.courses();
  bm.on('courses', async () => { courses = await bm.courses(); });
});

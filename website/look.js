// The live part of "Kinézet": the visitor changes a small Moodle page, and takes the look along as a code.
// script.js loads this, i18n.js, words.js, covers.js, cover-sets.js and themes.js when the section comes near. All but this one are
// the extension's own files, copied by scripts/covers.mjs, so the code shows the same look there.
(() => {
  const { tr } = BetterMoodleI18n;
  BetterMoodleI18n.use(document.documentElement.lang); // each language has its own page
  const Themes = globalThis.BetterMoodleThemes;
  const Covers = globalThis.BetterMoodleCovers;
  const { SETS, find: setOf } = globalThis.BetterMoodleCoverSets;
  const stage = document.querySelector('.stage');
  const note = document.getElementById('tryNote');
  const said = [...note.childNodes];
  const colourOf = (cover) => Number(cover.dataset.colour);
  // Until something is chosen, the page follows the colour mode of the site.
  const siteTheme = () => (getComputedStyle(document.documentElement).colorScheme === 'light' ? 'light' : 'midnight');
  const look = { theme: '', set: 'tankonyv', style: 'sik', inks: 'tankonyv' };

  const tokensOf = (theme) => Themes.current({ theme, themeAuto: false, customAccent: '', customBg: '', customThemes: [] }).tokens;
  const make = (tag, name, ...children) => {
    const el = document.createElement(tag);
    if (name) el.className = name;
    el.append(...children);
    return el;
  };
  const picture = (art, colour, { set, style, inks }, labelled) => Covers.picture(art, Covers.inksOf(inks)[colour], { set: setOf(set), style, labelled });

  const THEMES = Themes.THEMES.map((theme) => [theme.id, Themes.nameOf(theme), () => {
    const el = make('span', 'mini', make('i'), make('i'), make('i'));
    Themes.apply(el, tokensOf(theme.id));
    return el;
  }]);
  const PICTURES = SETS.map(({ id, name }) => [id, tr(name), () => make('span', 'mini-book', picture('matek', 1, { ...look, set: id }))]);
  const STYLES = Covers.STYLES.map(([id, name]) => [id, tr(name), () => make('span', 'mini-book', picture('matek', 1, { ...look, style: id }))]);
  const INKS = Covers.INK_SETS.map(([id, name, inks]) => [id, tr(name), () => make('span', 'mini-inks', ...inks.slice(0, 6).map((ink) => {
    const spine = make('i');
    spine.style.background = ink[0];
    return spine;
  }))]);

  const redrawn = []; // the pictures of the choices show the other choices too
  /** A row of pictures to choose from. Real radio buttons, so that the arrow keys work. */
  function pick(id, key, list) {
    const field = document.getElementById(id);
    field.querySelector('.pick-row').replaceChildren(...list.map(([value, name, show]) => {
      const [label, input] = [make('label'), make('input')];
      Object.assign(input, { type: 'radio', name: key, value });
      input.addEventListener('change', () => { look[key] = value; draw(); });
      redrawn.push(() => { if (id !== 'pickTheme' && id !== 'pickInks') label.children[1].replaceWith(show()); });
      const text = make('span', 'sr', name);
      label.append(input, show(), text);
      label.title = name;
      return label;
    }));
  }

  function draw() {
    const theme = look.theme || siteTheme();
    Themes.apply(stage, tokensOf(theme));
    stage.style.colorScheme = Themes.find(theme).dark ? 'dark' : 'light';
    for (const cover of stage.querySelectorAll('.cover')) {
      const name = cover.querySelector('b');
      cover.querySelector('svg')?.remove();
      cover.prepend(picture(cover.dataset.art, colourOf(cover), look, Boolean(name)));
      cover.classList.add('is-drawn');
      if (!name) continue;
      const [plate = '', ink = ''] = Covers.labelOf(look.style, Covers.inksOf(look.inks)[colourOf(cover)]) || [];
      name.style.background = plate;
      name.style.color = ink;
    }
    redrawn.forEach((show) => show());
    for (const [id, key, list, now] of [['pickTheme', 'theme', THEMES, theme], ['pickSet', 'set', PICTURES, look.set], ['pickStyle', 'style', STYLES, look.style], ['pickInks', 'inks', INKS, look.inks]]) {
      const field = document.getElementById(id);
      field.querySelector(`input[name="${key}"][value="${now}"]`).checked = true;
      field.querySelector('legend span').textContent = list.find(([value]) => value === now)[1];
    }
    note.replaceChildren(...said);
  }

  async function copy() {
    const code = await Themes.encode('setup', {
      settings: { look: 'tankonyv', theme: look.theme || siteTheme(), themeAuto: false, customAccent: '', customBg: '', coverSet: look.set, coverStyle: look.style, coverInks: look.inks }, themes: [], packs: []
    });
    try {
      await navigator.clipboard.writeText(code);
      note.replaceChildren(tr('A kód a vágólapodon van. '), ...said.map((node) => node.cloneNode(true)));
    } catch {
      const field = Object.assign(make('input', 'code-field'), { value: code, readOnly: true });
      field.setAttribute('aria-label', tr('A kinézet kódja'));
      note.replaceChildren(tr('Másold ki innen: '), field);
      field.select();
    }
  }

  const any = (list, but) => {
    const others = list.filter(([id]) => id !== but);
    return others[Math.floor(Math.random() * others.length)][0];
  };

  pick('pickTheme', 'theme', THEMES);
  pick('pickSet', 'set', PICTURES);
  pick('pickStyle', 'style', STYLES);
  pick('pickInks', 'inks', INKS);
  document.getElementById('copyLook').addEventListener('click', copy);
  document.getElementById('anyLook').addEventListener('click', () => {
    Object.assign(look, { theme: any(THEMES, look.theme), set: any(PICTURES, look.set), style: any(STYLES, look.style), inks: any(INKS, look.inks) });
    draw();
  });
  // The colour mode of the site can change while nothing has been chosen here.
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ui-scheme'] });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', draw);
  draw();
  document.getElementById('picks').classList.add('is-ready');
})();

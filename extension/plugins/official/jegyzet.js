// BetterMoodle, official plugin: notes for every course
'use strict';

BetterMoodlePlugins.define('jegyzet', async (bm) => {
  const { tr } = BetterMoodleI18n;
  const notes = () => (bm.data.notes ??= {}); // { courseId: { text, at } }; 'egyeb' is for what belongs to no course
  let courses = [];
  let here = '';
  let at = '';
  let open = false;
  let query = '';

  const textOf = (id) => notes()[id]?.text || '';
  const write = (id) => (text) => {
    if (text.trim()) notes()[id] = { text, at: Date.now() };
    else delete notes()[id];
  };
  const nameOf = (id) => courses.find((c) => c.id === id)?.name || (id === 'egyeb' ? tr('Egyéb') : tr('Régebbi kurzus'));
  const words = (text) => (text.trim() ? text.trim().split(/\s+/).length : 0);
  const rows = (text, least, most) => Math.min(most, Math.max(least, text.split('\n').length + 1));
  const file = (id) => bm.download(`${nameOf(id)} jegyzet.txt`, textOf(id));

  const page = (ui) => {
    const text = textOf(here);
    if (!text && !open) return ui.row({ align: 'between' }, ui.text(tr('Még nincs jegyzeted ehhez a kurzushoz.')), ui.button(tr('Jegyzet írása'), () => { open = true; }, { icon: 'pencil', small: true }));
    return ui.stack({ gap: 'small' }, ui.field(text, write(here), { key: here, type: 'area', rows: rows(text, 4, 16), placeholder: tr('Mit mondott a tanár, mi lesz a dolgozatban…'), label: '' }),
      ui.row({ align: 'between' }, ui.text(text ? tr('{1} szó', words(text)) : tr('Magától ment, miközben írsz.'), { size: 'small', tone: 'muted' }), text ? ui.button(tr('Mentés fájlba'), () => file(here), { small: true, kind: 'quiet', icon: 'download' }) : null));
  };

  const panel = (ui) => {
    const ids = [...courses.map((c) => c.id), 'egyeb', ...Object.keys(notes()).filter((id) => id !== 'egyeb' && !courses.some((c) => c.id === id))];
    const looking = query.trim().toLowerCase();
    const found = looking ? ids.filter((id) => `${nameOf(id)}\n${textOf(id)}`.toLowerCase().includes(looking)) : [];
    const around = (text) => { const i = text.toLowerCase().indexOf(looking); return i < 0 ? text.slice(0, 70) : `${i > 25 ? '…' : ''}${text.slice(Math.max(0, i - 25), i + 60).replace(/\s+/g, ' ')}`; };
    return ui.stack(
      ui.field(query, (v) => { query = v; }, { key: 'query', placeholder: tr('Keresés a jegyzetekben') }),
      looking ? (found.length ? ui.list(found.map((id) => ui.item(nameOf(id), { key: id, course: id === 'egyeb' ? undefined : id, icon: 'file', note: around(textOf(id)), onClick: () => { at = id; query = ''; } }))) : ui.text(tr('Egyik jegyzetedben sincs ilyen.')))
        : [ui.select(at, ids.map((id) => [id, `${nameOf(id)}${textOf(id) ? tr(' ({1} szó)', words(textOf(id))) : ''}`]), (v) => { at = v; }, { label: tr('Kurzus') }),
          ui.field(textOf(at), write(at), { key: `note-${at}`, type: 'area', rows: 18, placeholder: tr('Írj ide bármit. Magától ment.') }),
          ui.row(ui.button(tr('Mentés fájlba'), () => file(at), { icon: 'download', disabled: !textOf(at) }), ui.button(tr('Másolás'), async () => { await bm.copy(textOf(at)); bm.toast(tr('A jegyzet a vágólapon')); }, { icon: 'copy', disabled: !textOf(at) }))]);
  };

  const { courseId } = await bm.page();
  here = courseId;
  at = here || Object.entries(notes()).sort(([, a], [, b]) => b.at - a.at)[0]?.[0] || 'egyeb';
  if (here) {
    bm.show('course', page);
    bm.show('activity', page);
  }
  bm.show('panel', panel);
  bm.command('jegyzet', tr('Jegyzetek megnyitása'), bm.openPanel, tr('füzet írás'));
  bm.on('courses', async () => { courses = await bm.courses(); });
  courses = await bm.courses();
});

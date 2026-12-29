// BetterMoodle, official plugin: every file of a course at once
'use strict';

BetterMoodlePlugins.define('letolto', (bm) => {
  const { tr } = BetterMoodleI18n;
  let found = null; // [{ section, items: [{ id, type, name, href, on }] }]
  let picking = false;
  let work = null; // { at, all, failed }

  const clean = (name, max = 80) => String(name).normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f\u200b-\u200f\u202a-\u202e]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+|[. ]+$/g, '').slice(0, max).trim() || tr('Névtelen');

  /** A long name loses its end, but not the part that says what kind of file it is. */
  const cleanFile = (name) => {
    const whole = clean(name, 500);
    const kind = /\.[a-z0-9]{1,8}$/i.exec(whole)?.[0] || '';
    return `${clean(whole.slice(0, whole.length - kind.length), 100 - kind.length)}${kind}`;
  };

  /** What the page of the course lists. Its sections come one by one in some courses, so it is read again before every use. */
  function look() {
    const before = new Map((found || []).flatMap((s) => s.items).map((i) => [i.id, i.on]));
    found = [...document.querySelectorAll('#region-main li.section, #region-main .course-section')].map((section) => ({
      section: section.querySelector('.sectionname, [data-for="section_title"] h3, h3, h2')?.textContent.replace(/\s+/g, ' ').trim() || tr('Általános'),
      // What is in a section inside this one is listed there.
      items: [...section.querySelectorAll('li.activity')].filter((act) => act.closest('li.section, .course-section') === section).map((act) => {
        const type = /modtype_([a-z]+)/.exec(act.className)?.[1];
        const link = BetterMoodleUI.linkOfActivity(act);
        if (!link || !['resource', 'folder'].includes(type)) return null;
        const name = act.querySelector('[data-activityname]')?.dataset.activityname || link.textContent.trim();
        return { id: act.id || link.href, type, name, href: link.href, on: before.get(act.id || link.href) ?? true };
      }).filter(Boolean)
    })).filter((s) => s.items.length);
  }
  const items = () => (found || []).flatMap((s) => s.items);
  const chosen = () => items().filter((i) => i.on);

  const nameIn = (url) => { try { return decodeURIComponent(new URL(url).pathname.split('/').pop().replace(/\+/g, ' ')); } catch { return ''; } };
  const isFile = (url) => /\/pluginfile\.php\//.test(url);
  /** The files behind an activity: a page that leads to a file, or a folder that lists several. */
  async function filesOf(item) {
    if (item.type === 'resource') {
      const abort = new AbortController();
      const answer = await fetch(`${item.href}${item.href.includes('?') ? '&' : '?'}redirect=1`, { credentials: 'same-origin', signal: abort.signal });
      if (isFile(answer.url)) { abort.abort(); return [answer.url]; }
      return linksIn(await answer.text(), answer.url).slice(0, 1);
    }
    const answer = await fetch(item.href, { credentials: 'same-origin' });
    return linksIn(await answer.text(), answer.url);
  }
  function linksIn(html, base) {
    const page = new DOMParser().parseFromString(html, 'text/html');
    const main = page.querySelector('#region-main') || page.body;
    const urls = [...main.querySelectorAll('a[href*="pluginfile.php"], object[data*="pluginfile.php"], iframe[src*="pluginfile.php"], .resourcecontent img[src*="pluginfile.php"]')]
      .map((el) => new URL(el.getAttribute('href') || el.getAttribute('data') || el.getAttribute('src'), base).href.replace(/[?&]forcedownload=1/, ''));
    return [...new Set(urls)];
  }

  async function start() {
    look();
    const list = found.flatMap((s, i) => s.items.filter((item) => item.on).map((item) => ({ item, folder: `${String(i + 1).padStart(2, '0')} ${clean(s.section, 60)}` })));
    if (!list.length) return;
    const course = clean(bm.host.about().course || bm.host.about().title, 60);
    work = { at: 0, all: list.length, files: 0, failed: [] };
    picking = false;
    bm.redraw();
    const taken = new Set();
    await bm.host.each(list.map(({ item, folder }) => async () => {
      try {
        const urls = (await filesOf(item)).filter((url) => bm.host.host().address(url));
        if (!urls.length) throw new Error(tr('nincs fájl'));
        for (const url of urls) {
          const inner = item.type === 'folder' ? `${clean(item.name, 60)}/` : '';
          let name = `${folder}/${inner}${cleanFile(nameIn(url))}`;
          for (let n = 2; taken.has(name.toLowerCase()); n++) name = name.replace(/( \(\d+\))?(\.[^./]*)?$/, (_, __, end = '') => ` (${n})${end}`);
          taken.add(name.toLowerCase());
          const answer = await bm.host.ask({ type: 'DOWNLOAD_FILE', url: `${url}${url.includes('?') ? '&' : '?'}forcedownload=1`, filename: `Moodle/${course}/${name}` });
          if (!answer?.ok) throw new Error(tr('nem indult el'));
          work.files++;
        }
      } catch {
        work.failed.push(item.name);
      }
      work.at++;
      bm.redraw();
    }), 3);
    const { files, failed } = work;
    work = { ...work, done: true };
    bm.toast(failed.length ? tr('{1} fájl letöltve, {2} nem sikerült', files, failed.length) : tr('{1} fájl letöltve', files));
  }

  bm.show('course', (ui) => {
    if (!found) return ui.text(tr('A kurzus fájljainak keresése…'));
    if (work && !work.done) return ui.bar(work.at / work.all, { label: tr('Letöltés…'), side: `${work.at} / ${work.all}` });
    if (!items().length) return ui.text(tr('Ebben a kurzusban nincs letölthető fájl.'));
    return ui.stack(
      work?.failed.length ? ui.text(tr('Ezt nem sikerült letölteni: {1}.', work.failed.join(', ')), { tone: 'danger', size: 'small' }) : work ? ui.text(tr('Kész: {1} fájl a letöltések között, a Moodle mappában.', work.files), { size: 'small' }) : null,
      picking ? found.map((s) => ui.stack({ gap: 'none' }, ui.check(s.items.every((i) => i.on), s.section, (on) => { for (const i of s.items) i.on = on; }, { key: `s-${s.section}` }), ui.list(s.items.map((i) => ui.item(i.name, { key: i.id, check: i.on, onCheck: (on) => { i.on = on; }, note: i.type === 'folder' ? tr('Mappa') : '' }))))) : null,
      ui.row(ui.button(picking ? tr('Letöltés ({1})', chosen().length) : tr('Mind a {1} letöltése', items().length), start, { kind: 'main', icon: 'download', disabled: !chosen().length }), ui.button(picking ? tr('Mégse') : tr('Válogatok'), () => { picking = !picking; look(); if (!picking) for (const i of items()) i.on = true; })));
  });
  look();
  bm.after(1.5, look);
  bm.command('kurzus', tr('A kurzus összes fájljának letöltése'), () => { look(); if (items().length) return start(); bm.toast(tr('Ezen az oldalon nincs letölthető fájl.')); }, tr('mentés pdf'));
});

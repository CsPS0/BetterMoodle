// BetterMoodle web app: a page that a teacher wrote in Moodle, and the files of a folder or of a file activity that has several.
'use strict';

{
  const { h, icon, toText, safeHref, list, empty } = BMUi;
  const { tr } = BetterMoodleI18n;

  BMApp.page('page', {
    needs: 2,
    course: true,
    title: () => tr('Tananyag'),
    parent: ([courseid]) => `#/course/${courseid}`,
    async load([courseid, cmid]) {
      const [module] = await Promise.all([BMParts.findModule(courseid, cmid), BMApp.courses().catch(() => [])]);
      if (!module || module.uservisible === false) throw BMParts.missing(tr('Ez az anyag nem érhető el'));
      const files = (module.contents || []).filter((one) => one.type === 'file');
      const text = module.modname === 'page' ? files.find((one) => one.filename === 'index.html') : null;
      // The page itself is a file, and it is kept like every other answer.
      const html = text ? await BMApp.recall(`page ${text.fileurl}`, async () => (await BMApp.client.fetchFile(text.fileurl, { limit: 30000 })).text()) : '';
      BMParts.seen(module);
      return { module, files: text ? null : files, all: files, html };
    },
    draw({ module, files, all, html }, [courseid]) {
      const title = toText(module.name);
      const link = BMParts.inMoodle(safeHref(module.url));
      const [about, text] = [BMRich.show(module.description, 'about'), BMRich.show(html, 'text', { files: all })];
      return {
        title,
        bar: { cover: BMParts.cover(courseid), after: link },
        head: BMApp.wide ? BMParts.bookHead({ course: courseid, back: [`#/course/${courseid}`, BMApp.nameOf(courseid) || tr('Kurzus')], title, after: link }) : null,
        body: [
          about ? h('div', { class: 'card pad' }, about) : null,
          files?.length ? list(h('div', { class: 'files' }, BMParts.fileList(files))) : null,
          text ? h('article', { class: 'card pad page-text' }, text) : null,
          files?.length || text || (about && !files) ? null : files ? empty('folder', tr('Nincs benne fájl'), tr('A tanár még nem töltött fel semmit.')) : empty('page', tr('Ez az oldal üres'))
        ]
      };
    }
  });
}

// BetterMoodle web app: a video. SuperVideo activities say where theirs is (mod_supervideo_get_playback_data, which Moodle's own app
// asks too). Drive, YouTube and Vimeo play in their own players, uploaded files straight from the school's Moodle, also those that
// are only a file in the course.
'use strict';

globalThis.BMVideo = (() => {
  const { h, icon, toText, safeHref } = BMUi;
  const { tr } = BetterMoodleI18n;
  const PLAYBACK = 'mod_supervideo_get_playback_data';
  const PLAYERS = {
    // The Drive player briefly frames accounts.google.com to check the Google sign-in (CSP frame-src).
    drive: ['https://drive.google.com'],
    youtube: ['https://www.youtube.com', 'https://www.youtube-nocookie.com'],
    vimeo: ['https://player.vimeo.com']
  };
  const MEDIA = /\.(mp4|m4v|webm|ogv|mov|mp3|m4a|aac|ogg|wav)$/i;
  const isPlayable = (file) => /^(video|audio)\//.test(file.mimetype || '') || MEDIA.test(file.filename || '');

  function framed(type, url) {
    try {
      const { origin, href } = new URL(url);
      return PLAYERS[type]?.includes(origin) ? href : null;
    } catch {
      return null;
    }
  }
  /** What plays it, or null. */
  function playerOf(content, title) {
    const { type, fileurl, isaudio } = content;
    const media = (src) => h(isaudio ? 'audio' : 'video', { class: isaudio ? 'player-audio' : 'player-video', src, controls: true, playsinline: true, preload: 'metadata' });
    if (PLAYERS[type]) {
      const src = framed(type, fileurl);
      return src && h('iframe', {
        class: 'player-frame', src, title, allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
        referrerpolicy: 'strict-origin-when-cross-origin' // YouTube refuses embeds without a referrer; the page itself sends none
      });
    }
    const src = type === 'file' ? BMApp.client.fileUrl(fileurl) : type === 'link' && !content.ishls ? safeHref(fileurl) : null;
    return src && (type === 'file' || isaudio || MEDIA.test(new URL(src).pathname)) ? media(src) : null;
  }

  // The players of Drive, YouTube and Vimeo keep their own controls, which a page cannot restyle. In full screen, with the
  // phone held sideways, they have the room that they are made for.
  async function enlarge(box) {
    try {
      await box.requestFullscreen({ navigationUI: 'hide' });
      await screen.orientation?.lock?.('landscape').catch(() => {});
    } catch {
      BMApp.announce(tr('A teljes képernyő itt nem érhető el.'), 'error');
    }
  }
  function build(content, title) {
    const player = playerOf(content, title);
    if (!player) return { box: null, larger: null };
    const box = h('div', { class: `player${content.isaudio ? ' player-is-audio' : content.type === 'drive' ? ' player-drive' : ''}` }, player);
    if (!PLAYERS[content.type] || typeof box.requestFullscreen !== 'function') return { box, larger: null };
    box.append(h('button', { class: 'player-exit', type: 'button', title: tr('Kilépés a teljes képernyőből'), 'aria-label': tr('Kilépés a teljes képernyőből'), onclick: () => document.exitFullscreen().catch(() => {}) }, icon('close')));
    return { box, larger: () => enlarge(box) };
  }

  /** The other ways to it. */
  function ways(content) {
    const id = content.providerid || /\/file\/d\/([\w-]+)/.exec(content.fileurl || '')?.[1];
    const link = (href, text, pic = 'external') => (href ? h('a', { class: 'btn', ...BMParts.out(href) }, icon(pic), text) : null);
    const part = encodeURIComponent(id || '');
    if (content.type === 'drive' && id) return [link(`https://drive.usercontent.google.com/download?id=${part}&export=download`, tr('Letöltés'), 'download'), link(`https://drive.google.com/file/d/${part}/view`, tr('Megnyitás a Drive-ban'))];
    if (content.type === 'youtube' && id) return link(`https://www.youtube.com/watch?v=${part}`, tr('Megnyitás a YouTube-on'));
    if (content.type === 'vimeo' && id) return link(`https://vimeo.com/${part}`, tr('Megnyitás a Vimeón'));
    if (content.type === 'file') return BMParts.downloadButton({ filename: content.filename || 'video', fileurl: content.fileurl }, tr('Letöltés'));
    return content.type === 'link' && !content.ishls ? link(safeHref(content.fileurl), tr('Megnyitás új lapon')) : null;
  }

  BMApp.page('video', {
    needs: 2,
    course: true,
    title: () => tr('Videó'),
    parent: ([courseid]) => `#/course/${courseid}`,
    async load([courseid, cmid]) {
      const [module] = await Promise.all([BMParts.findModule(courseid, cmid), BMApp.courses().catch(() => [])]);
      const missing = (text) => new BMApi.MoodleError('notfound', text);
      if (!module) throw missing(tr('A videó nem található, vagy nincs hozzá hozzáférésed.'));
      let content = null;
      if (module.modname === 'supervideo') content = (await BMApp.ask([PLAYBACK, { cmid }]))?.content || {};
      else {
        const file = (module.contents || []).find((one) => one.type === 'file');
        if (!file) throw missing(tr('Ebben az anyagban nincs fájl.'));
        content = { type: 'file', fileurl: file.fileurl, filename: file.filename, isaudio: /^audio\//.test(file.mimetype || '') };
      }
      BMParts.seen(module);
      return { module, content };
    },
    draw(data, [courseid]) {
      const { module, content } = data;
      const title = toText(module.name);
      data.player ??= build(content, title); // made once: a player that is made again starts again
      const { box, larger } = data.player;
      const full = larger ? h('button', { id: 'larger', class: 'btn btn-primary', type: 'button', onclick: larger }, icon('fullscreen'), tr('Teljes képernyő')) : null;
      const more = [
        content.type === 'drive' ? h('p', { class: 'fine' }, tr('A Google Drive-videók csak akkor indulnak, ha a böngészőben be vagy jelentkezve egy olyan Google-fiókkal, amely hozzáfér a fájlhoz.'), ' ', tr('Ha a tulajdonosa letiltotta a letöltést, a Letöltés gomb sem segít.')) : null,
        h('div', { class: 'actions' }, full, ways(content))
      ];
      return {
        title,
        bar: { cover: BMParts.cover(courseid), after: BMParts.inMoodle(safeHref(module.url)) },
        head: BMApp.wide ? BMParts.bookHead({ course: courseid, back: [`#/course/${courseid}`, BMApp.nameOf(courseid) || tr('Kurzus')], title, after: BMParts.inMoodle(safeHref(module.url)) }) : null,
        body: [box || h('p', { class: 'note' }, tr('Ez a videótípus az alkalmazásban nem játszható le. Nyisd meg a Moodle weboldalán.')), more]
      };
    }
  });

  return { isPlayable, PLAYBACK };
})();

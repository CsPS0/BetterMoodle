// ==========================================================================
// BetterMoodle - Reporting a problem
// Two questions, and below them what is needed to find a mistake: the version, the browser, the language and
// the theme. GitHub's page for a new report opens with it, or the user sends it to somebody. The user's name,
// the school's address and the courses are never in it.
// The same file is in the web app (webapp/js/report.js, written by scripts/covers.mjs).
// ==========================================================================
'use strict';

globalThis.BetterMoodleReport = (() => {
  const { tr } = BetterMoodleI18n;
  const NEW = 'https://github.com/CsPS0/BetterMoodle/issues/new';
  /** The extension has its version in the manifest. In the copy for the web app the same number stands here. */
  const VERSION = '1.4.0';

  // The first that fits: many browsers also say that they are Chrome, and Chrome that it is Safari.
  const BROWSERS = [
    ['Firefox', /(?:Firefox|FxiOS)\/(\d+)/], ['Edge', /Edg(?:A|iOS)?\/(\d+)/], ['Opera', /OPR\/(\d+)/], ['Vivaldi', /Vivaldi\/(\d+)/],
    ['Samsung Internet', /SamsungBrowser\/(\d+)/], ['Chrome', /(?:Chrome|CriOS)\/(\d+)/], ['Safari', /Version\/(\d+)[\d.]* (?:Mobile\/\w+ )?Safari/]
  ];
  // Without a number: browsers no longer tell the real one.
  const SYSTEMS = [['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['ChromeOS', /CrOS/], ['Windows', /Windows/], ['macOS', /Macintosh/], ['Linux', /Linux/]];
  const find = (list, text) => {
    for (const [name, sign] of list) {
      const found = sign.exec(text);
      if (found) return [name, found[1]].filter(Boolean).join(' ');
    }
    return '';
  };

  /** "Chrome 143, Windows" */
  function device({ userAgent, brave, maxTouchPoints } = navigator) {
    const browser = find(BROWSERS, userAgent);
    const system = find(SYSTEMS, userAgent);
    return [brave ? browser.replace('Chrome', 'Brave') : browser, system === 'macOS' && maxTouchPoints > 1 ? 'iPad' : system].filter(Boolean).join(', ') || userAgent;
  }

  /**
   * @param {string} where which BetterMoodle this is
   * @param {{ id: string, name: string, base?: boolean }} theme the one that is on; an own one keeps its name to itself
   * @param {string[]} more further lines
   */
  function text({ where, version = VERSION, theme, original = false, more = [] }) {
    const look = theme.id.startsWith('sajat-') ? tr('saját téma') : tr(theme.name);
    return [
      tr('Mi történt?'), '', '',
      tr('Mit csináltál előtte?'), '', '',
      `BetterMoodle ${version} (${where})`,
      device(),
      tr('Nyelv: {1}', BetterMoodleI18n.locale),
      tr('Kinézet: {1}', original ? `${look}, ${tr('eredeti')}` : look),
      ...more
    ].join('\n');
  }

  const address = (report) => `${NEW}?body=${encodeURIComponent(report)}`;

  return { device, text, address };
})();

// ==========================================================================
// BetterMoodle - The extension's own pages (popup, side panel, settings, download) in the chosen colours
// ==========================================================================
'use strict';

globalThis.BetterMoodleDress = (() => {
  const root = document.documentElement;
  // The picture behind the Moodle page can be megabytes, and only the settings need it.
  const KEYS = BetterMoodleState.KEYS.filter((key) => key !== 'wallpaperData');

  /** The settings; from here on the page speaks the user's language. */
  async function read(keys = KEYS) {
    const state = BetterMoodleState.complete(await chrome.storage.local.get(keys));
    speak(state);
    return state;
  }
  function speak(state) {
    BetterMoodleI18n.use(state.language);
    BetterMoodleI18n.page();
  }

  /** Colours, font and icon as the settings say. */
  function dress(state) {
    const follow = state.uiScheme === 'theme';
    const { theme, tokens } = BetterMoodleThemes.current(state);
    if (follow) BetterMoodleThemes.apply(root, tokens);
    else BetterMoodleThemes.clear(root);
    const scheme = follow ? (theme.dark ? 'dark' : 'light') : state.uiScheme;
    if (scheme === 'auto') delete root.dataset.uiScheme;
    else root.dataset.uiScheme = scheme;
    if (state.look === 'eredeti') root.dataset.look = state.look;
    else delete root.dataset.look;
    const font = BetterMoodleUI.FONTS[state.font];
    if (font) root.style.setProperty('--font-sans', font);
    else root.style.removeProperty('--font-sans');
    // Only on the pages that show something of Moodle's
    globalThis.BetterMoodleNames?.use(state);
    globalThis.BetterMoodleNames?.watch(document.body);
    root.toggleAttribute('data-still', BetterMoodleState.motionOf(state) === 'nincs');
    const mark = document.querySelector('.monogram');
    if (mark && (state.toolbarIcon !== 'klasszikus' || mark.dataset.icon)) {
      mark.dataset.icon = state.toolbarIcon;
      mark.replaceChildren(BetterMoodleUI.logo(state.toolbarIcon, 28));
    }
  }

  /** The courses to show, the pinned ones first, with the names the user gave them. */
  function coursesOf(state) {
    const rank = (course) => (state.pinnedCourses.includes(course.id) ? 0 : 1);
    return state.cachedCourses.filter((course) => !state.courseStyles[course.id]?.hidden)
      .map((course) => ({ ...course, full: course.title, title: state.courseStyles[course.id]?.name || course.title }))
      .sort((a, b) => rank(a) - rank(b) || BetterMoodleI18n.compare(a.title, b.title));
  }

  return { read, speak, dress, coursesOf };
})();

// ==========================================================================
// BetterMoodle - Pages of teachers: what stands in their header
// Loaded before content.js, which reads the page and draws the header.
// Nothing here touches the page or the network, so scripts/test-teacher.mjs can run it in Node.
// ==========================================================================
globalThis.BetterMoodleTeacher = (() => {
  'use strict';

  const plain = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

  /**
   * On a page where a teacher works the header is one low row, so that the table or the form starts higher. The page of
   * an activity itself, and a discussion, keep the big book that students see there.
   * @param {string} path
   * @param {string} search
   */
  function isWorkPage(path, search) {
    if (!/\/mod\/[^/]+\/(view|discuss)\.php$/.test(path)) return true;
    return new URLSearchParams(search).has('action');
  }

  /**
   * What to call a page around the course. Moodle's own header has only the name of the course there.
   * @param {{activity?: string, course?: string, h1?: string, tab?: string, selector?: string, heading?: string, crumb?: string, tabOfBrowser?: string}} page
   *   what stands on the page: its tab, the selector under the tabs, its first heading, and the end of the breadcrumbs;
   *   and what the browser calls it, for the few pages that say their name nowhere else
   * @returns {{title: string, said: boolean}} said: the heading is the title now, and need not stand there again
   */
  function titleOf(page) {
    const { activity, course, h1, tab, selector, heading, crumb, tabOfBrowser } = Object.fromEntries(Object.entries(page).map(([key, value]) => [key, plain(value)]));
    if (activity) return { title: activity, said: false };
    // "Course name: Recycle bin"
    const short = (text) => (course && text?.startsWith(`${course}: `) ? text.slice(course.length + 2) : text || '');
    const other = (text) => (text && text !== course ? text : '');
    if (selector) return { title: other(tab) || selector, said: false };
    if (other(heading)) return { title: short(heading), said: true };
    return { title: other(crumb) || other(tab) || other(short(h1)) || (!tabOfBrowser?.includes(course) && tabOfBrowser) || course || h1 || '', said: false };
  }

  return { isWorkPage, titleOf };
})();

// What administrators see of the extension: node scripts/test-admin.mjs
// Which pages stay Moodle's own, and what is kept while somebody is signed in as another user (extension/content/admin.js).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.BetterMoodleI18n = { tr: (text) => text };
globalThis.BetterMoodleUI = { h: () => null, icon: () => null };
runInThisContext(file('extension/content/admin.js'));
const { kindOf, toKeep, isAdminTab } = globalThis.BetterMoodleAdmin;
const kind = (path, id, classes = '', more = {}) => kindOf({ path, id, classes: classes.split(' '), ...more });
const admin = { site: true };
const open = { site: true, own: true };

// A student's pages are none of this, whatever they are called.
for (const [path, id, classes] of [
  ['/my/', 'page-my-index', 'path-my pagelayout-mydashboard'],
  ['/user/profile.php', 'page-user-profile', 'pagelayout-mypublic'],
  ['/user/preferences.php', 'page-user-preferences', 'pagelayout-admin'],
  ['/admin/tool/dataprivacy/mydatarequests.php', 'page-admin-tool-dataprivacy-mydatarequests', 'path-admin pagelayout-standard'],
  ['/admin/tool/lp/plans.php', 'page-admin-tool-lp-plans', 'path-admin pagelayout-standard'],
  ['/mod/assign/view.php', 'page-mod-assign-view', 'path-mod-assign course-2'],
  ['/course/index.php', 'page-course-index-category', 'pagelayout-coursecategory'],
  // The notice of a closed Moodle has the layout of an update, but it is not one.
  ['/my/', 'page-my-index', 'pagelayout-maintenance']
]) assert.deepEqual(kind(path, id, classes), { bare: false, defaults: false, page: false, other: false, visitor: false, sees: false }, path);

// The administration: by the mark in Moodle's own menu, also under /mod/, where an activity would get another header.
assert(kind('/admin/search.php', 'page-admin-search', 'pagelayout-admin', open).page);
assert(kind('/mod/assign/adminmanageplugins.php', 'page-admin-mod-assign-adminmanageplugins', 'pagelayout-admin', open).page);
assert(kind('/admin/tool/task/scheduledtasks.php', 'page-admin-tool-task-scheduledtasks', 'pagelayout-report', admin).page);
assert(!kind('/mod/assign/view.php', 'page-mod-assign-view', 'path-mod-assign course-2', admin).page);
assert(!kind('/my/', 'page-my-index', 'path-my', admin).page);
assert(!kind('/course/view.php', 'page-course-view-topics', 'course-2', admin).page);
// A manager of one category has no link to the administration, but has these pages.
assert(kind('/course/management.php', 'page-course-management', 'pagelayout-admin').page);
assert(kind('/admin/roles/assign.php', 'page-admin-roles-assign', 'pagelayout-admin course-1').page);
assert(kind('/cohort/index.php', 'page-cohort-index', 'pagelayout-admin').page);
// The same page for the rights in a course has the tabs of the course, for a teacher and for an administrator.
for (const who of [{}, admin]) assert(!kind('/admin/roles/permissions.php', 'page-admin-roles-permissions', 'pagelayout-admin course-2', who).page);

// The dashboard and the profile that everybody starts with, also where Moodle is in a folder.
for (const path of ['/my/indexsys.php', '/moodle/my/indexsys.php', '/user/profilesys.php']) assert(kind(path, 'page-my-index', 'path-my', admin).defaults && kind(path, 'page-my-index', 'path-my', admin).page, path);
assert(!kind('/my/index.php', 'page-my-index', 'path-my', admin).defaults);

// An update of Moodle: its page has no menu, so nothing in it says who is there.
const update = kind('/admin/index.php', 'page-admin-index', 'pagelayout-maintenance');
assert(update.bare && update.page && update.sees);
assert(!kind('/admin/index.php', 'page-admin-index', 'pagelayout-admin', open).bare);
// A quiz in Moodle's secure window has no menu, and that has nothing to do with rights.
assert.deepEqual(kind('/mod/quiz/attempt.php', 'page-mod-quiz-attempt', 'path-mod-quiz course-2 pagelayout-secure quiz-secure-window'), { bare: true, defaults: false, page: false, other: false, visitor: false, sees: false });

// Signed in as another user: what belongs to that user is shown, but not kept.
const other = kind('/my/', 'page-my-index', 'path-my userloggedinas');
assert(other.other && !other.page && !other.sees);
const patch = { cachedCourses: [1], cachedDeadlines: [2], pluginSites: ['x'], theme: 'light' };
assert.deepEqual(toKeep(patch, other), { theme: 'light' });
assert.equal(toKeep(patch, kind('/my/', 'page-my-index', 'path-my')), patch);

// Nobody is signed in, or only a guest, whom Moodle does not mark but still offers to sign in: neither has courses, and the kept ones stay.
for (const visitor of [kind('/', 'page-site-index', 'pagelayout-frontpage notloggedin'), kind('/course/view.php', 'page-course-view-topics', 'course-2', { signIn: true })]) {
  assert(visitor.visitor && !visitor.other && !visitor.page && !visitor.sees);
  assert.deepEqual(toKeep(patch, visitor), { theme: 'light' });
}

// Moodle's tabs of the administration keep their words on a phone; those of a course have icons.
for (const href of ['#linkgrades', 'https://moodle.example.org/admin/search.php#linkusers', '/iskola/admin/search.php?lang=hu#linkcourses']) assert(isAdminTab(href), href);
for (const href of ['#', '', null, '/course/view.php?id=2', '/grade/report/index.php?id=2', '/course/view.php?id=2#linkx', '/admin/search.php']) assert(!isAdminTab(href), String(href));

// While Moodle is being updated, its page must not be covered by the loading screen.
const loader = file('extension/content/loader.js');
assert(/updating = .*admin\\\/index.*confirm/.test(loader) && loader.includes('if (!updating && '), 'loader.js leaves an update alone');

console.log('test-admin: ok');

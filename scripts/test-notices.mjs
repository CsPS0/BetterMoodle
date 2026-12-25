// The notifications of the extension and the web app: node scripts/test-notices.mjs
// A pretend Moodle answers as the real one does (message/externallib.php and message/output/popup/externallib.php).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
runInThisContext(file('extension/content/notices.js'));
const Notices = globalThis.BetterMoodleNotices;
assert.equal(file('webapp/js/notices.js'), file('extension/content/notices.js'), 'the web app has the same file: node scripts/covers.mjs');

const ROOT = 'https://moodle.example.org/iskola';
const USER = 5;
/** ids from 1 to n, the newest one last; every third one is read. */
function moodle(n) {
  const all = Array.from({ length: n }, (_, i) => ({ id: i + 1, subject: `Értesítés ${i + 1}`, smallmessage: 'röviden', fullmessagehtml: '<p>hosszan</p>', contexturl: `${ROOT}/mod/assign/view.php?id=${i + 1}`, component: 'mod_assign', timecreated: 1000 + i, read: i % 3 === 0 }));
  const calls = [];
  const ask = async (name, args) => {
    calls.push([name, args]);
    if (site.refuses) throw new Error('servicenotavailable');
    if (name === 'message_popup_get_popup_notifications') return { notifications: [...all].reverse().slice(args.offset, args.offset + args.limit).map((x) => ({ ...x })), unreadcount: all.filter((x) => !x.read).length };
    if (name === 'core_message_mark_notification_read') { all.find((x) => x.id === args.notificationid).read = true; return {}; }
    // For somebody who is not an administrator 0 is another user.
    if (args.useridto !== USER) throw new Error('accessdenied');
    for (const x of all) if (!args.timecreatedto || x.timecreated <= args.timecreatedto) x.read = true;
    return true;
  };
  const site = { all, calls, ask, refuses: false, unread: () => all.filter((x) => !x.read).map((x) => x.id) };
  return site;
}
let kept = null;
const open = (site, gone, user = USER) => new Notices({ ask: site.ask, root: ROOT, user, gone, keep: (value) => { kept = value; }, toText: (html) => String(html ?? '').replace(/<[^>]*>/g, '').trim() });
const ids = (notices) => notices.list.map(({ id }) => id);

// In pages, the newest one first.
let site = moodle(45);
let notices = open(site);
await notices.load();
assert.deepEqual([ids(notices)[0], notices.list.length, notices.more, notices.unread], [45, 20, true, 30]);
assert.deepEqual(notices.list[0], { id: 45, subject: 'Értesítés 45', small: 'röviden', text: 'hosszan', time: 1044, read: false, url: `${ROOT}/mod/assign/view.php?id=45`, type: 'assign' });
// One that arrives meanwhile moves the pages, and none is there twice.
site.all.push({ ...site.all[0], id: 46, timecreated: 2000, read: false });
await notices.older();
await notices.older();
assert.deepEqual(ids(notices), Array.from({ length: 45 }, (_, i) => 45 - i));
assert.equal(notices.more, false);

// Taken off the list: read in Moodle, remembered here, and undo() brings it back.
await notices.remove(notices.list[1]);
assert(site.all[43].read);
assert.deepEqual(kept, { to: 0, ids: [44] });
assert(!ids(notices).includes(44));
notices.undo();
assert.deepEqual([kept, ids(notices)[1]], [{ to: 0, ids: [] }, 44]);
await notices.remove(notices.list[1]);
notices = open(site, kept);
await notices.load();
assert.deepEqual(ids(notices).slice(0, 3), [46, 45, 43]);

// All of them, also those that were never loaded. One that nobody has seen yet stays, and stays unread.
site.all.push({ ...site.all[0], id: 47, timecreated: 3000, read: false });
await notices.clear();
assert.deepEqual([kept, notices.list, notices.more], [{ to: 46, ids: [] }, [], false]);
assert.deepEqual(site.unread(), [47]);
notices = open(site, kept);
await notices.load();
assert.deepEqual([ids(notices), notices.more, notices.unread], [[47], false, 1]);
notices.undo(); // there is nothing to undo any more
assert.deepEqual(kept, { to: 46, ids: [] });

// A whole page that is off the list already does not look like the end.
site = moodle(50);
notices = open(site, { to: 0, ids: Array.from({ length: 25 }, (_, i) => 50 - i) });
await notices.load();
assert.equal(ids(notices)[0], 25);
assert(notices.list.length >= 8 && notices.more);

// Moodle marks all of them only for the id of who is signed in. Without it each one is marked.
site = moodle(6);
notices = open(site, null, 0);
await notices.load();
await notices.markAllRead();
assert.deepEqual([site.unread(), notices.unread], [[], 0]);
assert(!site.calls.some(([name]) => name.includes('mark_all')));

// When Moodle refuses, nothing disappears.
site = moodle(6);
notices = open(site);
await notices.load();
site.refuses = true;
kept = 'untouched';
await assert.rejects(notices.remove(notices.list[0]));
await assert.rejects(notices.clear());
assert.deepEqual([notices.list.length, kept, notices.list[0].read], [6, 'untouched', false]);

// A link leads only to pages of this Moodle.
const linkOf = async (contexturl) => {
  const one = moodle(1);
  one.all[0].contexturl = contexturl;
  const list = open(one);
  await list.load();
  return list.list[0].url;
};
assert.equal(await linkOf(`${ROOT}/mod/forum/discuss.php?d=1&amp;parent=2`), `${ROOT}/mod/forum/discuss.php?d=1&parent=2`);
for (const wrong of ['javascript:alert(1)', 'https://moodle.example.org.evil.test/', 'http://moodle.example.org/', 'data:text/html,x', '//evil.test/x', null]) assert.equal(await linkOf(wrong), '', String(wrong));

// What is remembered does not grow for ever, and what is broken in the storage does no harm.
site = moodle(1);
notices = open(site, { to: 'x', ids: Array.from({ length: Notices.KEPT }, (_, i) => 1000 + i) });
await notices.load();
await notices.remove(notices.list[0]);
assert.deepEqual([kept.to, kept.ids.length, kept.ids.at(-1)], [0, Notices.KEPT, 1]);
assert.deepEqual(open(site, { ids: 'x' }).gone, { to: 0, ids: [] });

console.log('Notifications: OK');

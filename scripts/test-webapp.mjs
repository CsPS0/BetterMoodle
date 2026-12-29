// How the web app reads Moodle's refusals: node scripts/test-webapp.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInThisContext } from 'node:vm';

const file = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
globalThis.document = { documentElement: { lang: '' } };
for (const name of ['i18n', 'words', 'api']) runInThisContext(file(`webapp/js/${name}.js`));
const { createClient } = globalThis.BMApi;

// A small Moodle: what it answers to each question.
const refusal = (errorcode, message = '') => ({ exception: 'x', errorcode, message });
let answers = {};
let asked = [];
globalThis.fetch = async (url, { body }) => {
  const name = body.get('wsfunction');
  asked.push(name);
  return { ok: true, text: async () => JSON.stringify(answers[name] ?? refusal('accessexception')) };
};
const client = createClient('https://moodle.example', 'token');
const failure = (name) => client.call(name).then(() => assert.fail(`${name}: no error`), (err) => err);

const COURSES = 'core_enrol_get_users_courses';
const ASSIGNMENTS = 'mod_assign_get_assignments';
const CONTENTS = 'core_course_get_contents';
const CALENDAR = 'core_calendar_get_action_events_by_timesort';

// A user without courses, also where Moodle does not offer its calendar.
answers = { [COURSES]: [], [ASSIGNMENTS]: { courses: [], warnings: [] }, [CONTENTS]: refusal('errorcoursecontextnotvalid', 'Not in this course'), core_webservice_get_site_info: {} };
assert.deepEqual(await client.call(COURSES), []);
assert.deepEqual(await client.call(ASSIGNMENTS), { courses: [], warnings: [] });
assert.equal((await failure(CONTENTS)).message, 'Not in this course');

// The same answers while the user has something to do on the website first: now they are not believed.
for (const code of ['forcepasswordchangenotice', 'usernotfullysetup', 'sitepolicynotagreed']) {
  answers[CALENDAR] = refusal(code, `error/${code}`);
  for (const name of [COURSES, ASSIGNMENTS, CONTENTS, CALENDAR]) {
    const err = await failure(name);
    assert.ok(err.onSite && !err.auth && !err.message.includes(code), `${name}: ${err.message}`);
  }
}

// Who has courses is not asked again.
answers[COURSES] = [{ id: 1 }];
asked = [];
await client.call(COURSES);
assert.deepEqual(asked, [COURSES]);

// Only a refusal that also meets the question about the site is the end of the sign-in.
assert.ok(!(await failure('something')).auth);
delete answers.core_webservice_get_site_info;
assert.ok((await failure('something')).auth);

console.log('Web app: all checks passed');

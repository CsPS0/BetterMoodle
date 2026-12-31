// BetterMoodle web app: a forum with its topics, and a topic with its posts, which the user can answer here.
'use strict';

{
  const { h, fill, icon, toText, safeHref, list, empty, rest } = BMUi;
  const { tr, lower } = BetterMoodleI18n;
  const { MoodleError, wordsOf, threadOf, hasPosted } = BMApi;
  const [TOPICS, POSTS, ANSWER] = ['mod_forum_get_forum_discussions', 'mod_forum_get_discussion_posts', 'mod_forum_add_discussion_post'];

  const nameOf = (person) => toText(person) || tr('Ismeretlen');

  // ---------------------------------------------------------------- the topics of a forum
  const older = new Map(); // forum → how many times the user has asked for older ones

  async function loadForum(forum) {
    const { q } = BMApp;
    const parts = await Promise.all(Array.from({ length: 1 + (older.get(forum.id) || 0) }, (_, page) => BMApp.ask(q.forum(forum.instance, page))));
    // One that got a new post meanwhile has moved to another page.
    const topics = new Map(parts.flatMap((part) => part.discussions || []).map((topic) => [topic.discussion, topic]));
    const { discussions = [], warnings = [] } = parts[parts.length - 1]; // Moodle leaves out those that the user must not see, and says so
    return { topics: [...topics.values()], more: discussions.length + warnings.length >= 50 };
  }

  function topicRow(topic, base) {
    const name = toText(topic.name);
    const about = [nameOf(topic.userfullname), lower(BMDates.ago(topic.timemodified)), topic.numreplies ? tr('{1} válasz', topic.numreplies) : ''].filter(Boolean).join(', ');
    return h('a', { class: 'row act', href: `${base}/${topic.discussion}` }, h('span', { class: `row-icon${topic.numunread ? ' is-new' : ''}` }, icon(topic.locked ? 'lock' : 'forum')),
      h('span', { class: 'row-main' }, h('span', { class: 'row-title two-lines', title: name }, name), h('span', { class: 'row-meta num' }, about)),
      topic.numunread ? h('b', { class: 'new-count' }, tr('{1} új', topic.numunread)) : null, BMApp.wide ? null : h('span', { class: 'act-end' }, icon('right', 'icon-dim')));
  }

  // ---------------------------------------------------------------- what the user answers
  const replies = new Map(); // post → the answer to it. Its parts stay while the page is drawn again: nobody is interrupted while writing.

  function replyTo(post, topic) {
    if (replies.has(post.id)) return replies.get(post.id);
    const kept = BMApp.desk.note(`post-${post.id}`);
    const reply = {
      post, topic, isOpen: Boolean(kept), isBusy: false, trouble: '',
      isUnsure: Boolean(kept), // whether it may have been posted already: the tab can have been closed in the middle of that
      area: BMUi.area({ id: `text-${post.id}`, placeholder: tr('Üzenet'), 'aria-label': tr('Válasz: {1}', nameOf(post.author?.fullname)), oninput: () => {
        reply.trouble = '';
        BMApp.desk.jot(`post-${post.id}`, reply.area.value);
        paint(reply);
      } }),
      warning: h('p', { class: 'warn', role: 'alert' }),
      send: h('button', { class: 'btn btn-primary', type: 'button', onclick: () => send(reply) }, tr('Válasz küldése')),
      close: h('button', { class: 'btn', type: 'button', onclick: () => turn(reply, false) }, tr('Mégse'))
    };
    reply.area.value = kept;
    reply.card = h('div', { class: 'reply stack' }, h('p', { class: 'fine' }, tr('A válaszodat a fórum minden tagja láthatja.')), reply.area, reply.warning, h('div', { class: 'actions' }, reply.send, reply.close));
    replies.set(post.id, reply);
    paint(reply);
    return reply;
  }
  function paint({ area, warning, send, close, isBusy, trouble }) {
    area.readOnly = isBusy;
    fill(warning, trouble ? [icon('alert'), trouble] : null);
    warning.hidden = !trouble;
    send.disabled = !area.value.trim();
    rest(send, isBusy);
    send.classList.toggle('is-busy', isBusy);
    close.disabled = isBusy;
  }
  /** Opens or closes the field for an answer. One that is given up is forgotten with the tab, but it is still there when it is opened again. */
  function turn(reply, isOpen) {
    reply.isOpen = isOpen;
    BMApp.desk.jot(`post-${reply.post.id}`, isOpen ? reply.area.value : '');
    BMApp.redraw();
    (isOpen ? reply.area : document.getElementById(`answer-${reply.post.id}`))?.focus();
  }

  async function send(reply) {
    if (reply.isBusy) return;
    const { post, topic, area } = reply;
    const { client, desk, memory, q, session } = BMApp;
    const here = BMApp.here();
    const isMine = () => BMApp.session === session; // and nobody else has signed in meanwhile
    const isThere = async () => hasPosted(await BMApp.ask(q.posts(topic), { must: true, age: 0 }), { parentid: post.id, userid: session.userid, text: area.value }, toText);
    async function deliver() {
      // Without a connection this is where it ends, and nothing has been sent.
      if (await isThere() && reply.isUnsure) return 0;
      try {
        const { postid = 0 } = await client.call(ANSWER, { postid: post.id, subject: toText(post.replysubject) || toText(post.subject), message: BMRich.fromPlain(area.value) });
        return postid;
      } catch (err) {
        // Only Moodle's own "no" is clear. After anything else it can still have been posted.
        if (err.refused || err.auth || err.onSite) throw err;
        reply.isUnsure = true;
        const isPosted = await isThere().catch(() => null);
        if (isPosted) return 0;
        throw isPosted === false ? err : new MoodleError('lost', tr('Küldés közben megszakadt a kapcsolat, ezért nem biztos, hogy a válaszod megérkezett. Próbáld újra: előbb megnézzük, hogy ott van-e.'), { network: true });
      }
    }
    Object.assign(reply, { isBusy: true, trouble: '' });
    paint(reply);
    try {
      const id = await deliver();
      if (!isMine()) return;
      desk.jot(`post-${post.id}`, '');
      replies.delete(post.id);
      for (const name of [TOPICS, POSTS, 'core_course_get_contents', 'core_calendar_get_action_events_by_timesort']) memory.expire(name); // answering can be what was to be done
      BMApp.announce(tr('Elküldve.'), 'success');
      if (!here()) return;
      await BMApp.open({ again: true });
      if (!here()) return;
      document.getElementById(`post-${id}`)?.scrollIntoView({ block: 'nearest' });
      if (document.activeElement === BMApp.view) document.getElementById(`answer-${id}`)?.focus({ preventScroll: true });
    } catch (err) {
      if (!isMine()) return;
      Object.assign(reply, { isBusy: false, trouble: wordsOf(err) });
      paint(reply);
      if (err.auth) return BMApp.failed(err);
      console.error(err);
      if (!here()) BMApp.announce(reply.trouble, 'error');
    }
  }

  // ---------------------------------------------------------------- the posts of a topic
  async function loadTopic(topic) {
    const { desk, memory, q, session } = BMApp;
    const answer = await BMApp.ask(q.posts(topic));
    const thread = threadOf(answer);
    if (thread.some(({ post }) => post.unread)) memory.expire(TOPICS); // by asking for them they count as read
    // What nobody could tell about, or was on its way when the tab was closed, may have got there.
    for (const { post } of thread) {
      const [text, reply] = [desk.note(`post-${post.id}`), replies.get(post.id)];
      if (!text || (reply && (reply.isBusy || !reply.isUnsure)) || !hasPosted(answer, { parentid: post.id, userid: session.userid, text }, toText)) continue;
      desk.jot(`post-${post.id}`, '');
      replies.delete(post.id);
    }
    return { topic, thread };
  }

  function postPart({ post, depth }, topic) {
    const at = post.timecreated;
    const reply = post.capabilities?.reply && BMApp.has(ANSWER) ? replyTo(post, topic) : null;
    const files = (post.attachments || []).map((file) => ({ ...file, fileurl: file.fileurl || file.url }));
    return h('article', { id: `post-${post.id}`, class: 'post', style: { '--depth': String(Math.min(depth, 4)) } },
      h('header', { class: 'post-head' }, depth ? icon('reply') : null, h('h2', null, nameOf(post.author?.fullname)), post.unread ? h('b', { class: 'new-count' }, tr('Új')) : null,
        at ? h('span', { class: 'post-time num', title: BMDates.full(at) }, BMDates.ago(at)) : null),
      post.isprivatereply ? h('p', { class: 'fine' }, tr('Privát válasz: a többiek nem látják.')) : null,
      BMRich.show(post.message, `post-${post.id}`), files.length ? h('div', { class: 'files' }, BMParts.fileList(files)) : null,
      !reply ? null : reply.isOpen ? reply.card : h('button', { id: `answer-${post.id}`, class: 'btn is-quiet', type: 'button', onclick: () => turn(reply, true) }, icon('reply'), tr('Válasz írása')));
  }

  // ---------------------------------------------------------------- the page
  BMApp.page('forum', {
    needs: 2, // #/forum/<course>/<activity>, then perhaps /<topic>, and /<post> to begin with
    course: true,
    live: true,
    offered: () => BMApp.has(TOPICS, POSTS),
    title: ([courseid]) => BMApp.nameOf(courseid) || tr('Fórum'),
    parent: ([courseid, cmid, topic]) => (topic ? `#/forum/${courseid}/${cmid}` : `#/course/${courseid}`),
    forget() {
      replies.clear();
      older.clear();
    },
    async load([courseid, cmid, topic]) {
      const [forum] = await Promise.all([BMParts.findModule(courseid, cmid), BMApp.courses().catch(() => [])]);
      if (!forum || forum.uservisible === false) throw BMParts.missing(tr('Ez az anyag nem érhető el'));
      const answers = Number.isInteger(topic) ? await loadTopic(topic) : await loadForum(forum);
      BMParts.seen(forum);
      return { forum, ...answers };
    },
    draw({ forum, topics, more, topic, thread }, [courseid, cmid, , post]) {
      const [base, name] = [`#/forum/${courseid}/${cmid}`, toText(forum.name)];
      const title = thread ? toText(thread[0]?.post.subject) || name : name;
      const link = BMParts.inMoodle(thread ? `${BMApp.session.site}/mod/forum/discuss.php?d=${topic}` : safeHref(forum.url));
      const back = thread ? [base, name] : [`#/course/${courseid}`, BMApp.nameOf(courseid) || tr('Kurzus')];
      const frame = { title, bar: { cover: BMParts.cover(courseid), after: link }, head: BMApp.wide ? BMParts.bookHead({ course: courseid, back, title, after: link }) : null };
      if (thread) return { ...frame, first: post ? `#post-${post}` : '', body: thread.length ? list(thread.map((one) => postPart(one, topic))) : empty('forum', tr('Ez az oldal üres')) };
      const about = BMRich.show(forum.description, 'about');
      return {
        ...frame,
        body: [
          about ? h('div', { class: 'card pad' }, about) : null,
          topics.length ? list(topics.map((one) => topicRow(one, base))) : empty('forum', tr('Még nincs téma'), tr('Az új bejegyzések itt jelennek meg.')),
          more ? h('div', { class: 'actions' }, h('button', { id: 'older', class: 'btn', type: 'button', onclick: (event) => BMApp.work(event.currentTarget, async () => {
            older.set(cmid, 1 + (older.get(cmid) || 0));
            await BMApp.open({ again: true });
          }) }, tr('Régebbiek'))) : null
        ]
      };
    }
  });
}

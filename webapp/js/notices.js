// ==========================================================================
// BetterMoodle - Notifications
// What Moodle's own bell shows: read, mark as read, take off the list. Moodle has no function that deletes a
// notification. It clears them away itself, those that were read sooner, so one that is taken off the list is
// marked as read in Moodle, and that it is gone is remembered here. The web app has a copy of this file (scripts/covers.mjs).
// ==========================================================================
'use strict';

globalThis.BetterMoodleNotices = class Notices {
  static PAGE = 20;
  /** How many single ones are remembered as gone. By the time there are more, Moodle has cleared the first ones away. */
  static KEPT = 500;

  /** What is in a notification is never trusted, so it is shown as text, with the lines that it had. */
  static toText(html) {
    const lines = String(html ?? '').replace(/<(br|\/(p|div|li|tr|h[1-6]))\b/gi, '\n$&');
    const { body } = new DOMParser().parseFromString(lines, 'text/html');
    body.querySelectorAll('script, style').forEach((el) => el.remove());
    return body.textContent.split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  /**
   * ask(name, args): Moodle's answer, or an error. user: the id of who is signed in, or 0.
   * gone: { to, ids }, what is off the list; keep(gone) saves it.
   */
  constructor({ ask, root, user = 0, gone, keep, toText = Notices.toText }) {
    Object.assign(this, { ask, toText, root, keep, user: Number(user) || 0 });
    this.gone = { to: Number(gone?.to) || 0, ids: (Array.isArray(gone?.ids) ? gone.ids : []).map(Number).filter(Number.isFinite) };
    this.list = [];
    this.asked = 0; // how many Moodle was asked for
    this.more = false;
    this.unread = 0;
    this.before = null; // what undo() goes back to
  }

  isGone(id) { return id <= this.gone.to || this.gone.ids.includes(id); }

  #from(raw) {
    let url = '';
    try {
      // Only pages of this Moodle: a link to anywhere else could look like one of them.
      const full = raw.contexturl && new URL(String(raw.contexturl).replaceAll('&amp;', '&'), `${this.root}/`);
      if (full && /^https?:$/.test(full.protocol) && full.origin === new URL(this.root).origin) url = full.href;
    } catch {}
    const subject = this.toText(raw.subject);
    const small = this.toText(raw.smallmessage);
    const text = this.toText(raw.fullmessagehtml || raw.text || raw.fullmessage) || small;
    return {
      id: Number(raw.id), subject: subject || small || text.slice(0, 120), small: small === subject ? '' : small, text: text === subject ? '' : text,
      time: Number(raw.timecreated) || 0, read: Boolean(raw.read), url, type: /^mod_([a-z0-9_]+)$/.exec(raw.component || '')?.[1] || ''
    };
  }

  /** Goes on asking while everything that comes is off the list already. */
  async #fill(into) {
    for (let found = 0, tries = 0; into.more && found < 8 && tries < 5; tries++) {
      const answer = await this.ask('message_popup_get_popup_notifications', { useridto: this.user, newestfirst: true, limit: Notices.PAGE, offset: into.asked });
      const page = (answer?.notifications || []).map((raw) => this.#from(raw));
      this.unread = Number(answer?.unreadcount) || 0;
      into.asked += page.length;
      into.more = page.length === Notices.PAGE && page.some((n) => n.id > this.gone.to);
      for (const notice of page) {
        // One that arrived meanwhile moves the others to the next page.
        if (this.isGone(notice.id) || into.list.some(({ id }) => id === notice.id)) continue;
        into.list.push(notice);
        found++;
      }
    }
  }

  /** The newest ones, from the start. */
  async load() {
    const fresh = { list: [], asked: 0, more: true };
    await this.#fill(fresh);
    Object.assign(this, fresh, { before: null });
  }
  async older() { await this.#fill(this); }

  async markRead(notice) {
    if (notice.read) return;
    await this.ask('core_message_mark_notification_read', { notificationid: notice.id });
    notice.read = true;
    this.unread = Math.max(0, this.unread - 1);
  }
  async markAllRead() {
    if (this.user) {
      // One that arrived after the list was read stays unread: nobody has seen it.
      await this.ask('core_message_mark_all_notifications_as_read', { useridto: this.user, timecreatedto: Math.max(0, ...this.list.map((n) => n.time)) });
      for (const notice of this.list) notice.read = true;
      this.unread = 0;
    } else {
      // Moodle marks all of them only for somebody whose id is given.
      for (const notice of this.list) await this.markRead(notice);
    }
  }

  #take(gone, list, more) {
    this.before = { gone: this.gone, list: this.list, more: this.more };
    Object.assign(this, { gone, list, more });
    this.keep(gone);
  }
  async remove(notice) {
    await this.markRead(notice);
    this.#take({ to: this.gone.to, ids: [...this.gone.ids, notice.id].slice(-Notices.KEPT) }, this.list.filter((n) => n !== notice), this.more);
  }
  /** Everything up to the newest one goes, also what was not loaded yet. */
  async clear() {
    if (this.unread || this.list.some((n) => !n.read)) await this.markAllRead();
    const to = Math.max(this.gone.to, ...this.list.map((n) => n.id));
    this.#take({ to, ids: this.gone.ids.filter((id) => id > to) }, [], false);
  }
  /** Puts back what was taken off last. It stays read. */
  undo() {
    if (!this.before) return;
    Object.assign(this, this.before, { before: null });
    this.keep(this.gone);
  }
};

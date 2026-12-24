// ==========================================================================
// BetterMoodle - Google Drive player, page side (MAIN world)
// ==========================================================================
// The Drive player asks Google which streams it may play. This passes a copy of that answer to
// drive-relay.js, so the download button can save the video the user is already allowed to watch.
// Nothing is requested here, and the request (which carries the sign-in) is never read.

(() => {
  'use strict';

  if (window === window.top) return; // only players embedded in another page

  const PLAYBACK = /\/v1\/drive\/media\/([\w-]+)\/playback(?:\?|$)/;
  const pass = (id, answer) => window.postMessage({ source: 'bettermoodle-drive', id, answer }, window.location.origin);

  const { open } = XMLHttpRequest.prototype;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    const match = PLAYBACK.exec(String(url));
    if (match) {
      this.addEventListener('load', () => {
        if (this.status !== 200) return;
        try {
          pass(match[1], this.responseType === 'json' ? JSON.stringify(this.response) : this.responseText);
        } catch (_) {}
      });
    }
    return open.call(this, method, url, ...rest);
  };

  const { fetch } = window;
  window.fetch = async function (...args) {
    const response = await fetch.apply(this, args);
    const match = PLAYBACK.exec(String(args[0]?.url || args[0]));
    if (match && response.ok) response.clone().text().then((text) => pass(match[1], text)).catch(() => {});
    return response;
  };
})();

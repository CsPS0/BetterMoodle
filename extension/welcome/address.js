// ==========================================================================
// BetterMoodle - Finds the Moodle at an address that the user typed or pasted
// Asks only the site of that address, without cookies.
// ==========================================================================
'use strict';

globalThis.BetterMoodleAddress = (() => {
  // What Moodle's own pages start with: a link from the middle of a Moodle ends in front of these.
  const OWN = /\/(?:admin|badges|blog|calendar|cohort|course|enrol|grade|group|lib|local|login|message|mod|my|notes|question|report|tag|theme|user|webservice)(?:\/|$)|\/[^/]*\.php/;

  /** The addresses to try, the likeliest first; none when the text is not an address. */
  function candidates(text) {
    const typed = text.trim();
    let url;
    try { url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(typed) ? typed : `https://${typed}`); } catch { return []; }
    if (!/^https?:$/.test(url.protocol) || !/^(?:.+\..+|localhost|\[.+\])$/.test(url.hostname) || /\s/.test(typed)) return [];
    const at = url.pathname.search(OWN);
    const path = (at < 0 ? url.pathname : url.pathname.slice(0, at)).replace(/\/+$/, '');
    return [...new Set([url.origin + path, url.origin, `${url.origin}/moodle`])];
  }

  const get = (url, options) => fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(12_000), ...options });
  /** Moodle's own word for its address, if it is on the site that answered. */
  const rootOf = (wwwroot, answer) => {
    try { return new URL(wwwroot).origin === new URL(answer.url).origin ? wwwroot.replace(/\/+$/, '') : ''; } catch { return ''; }
  };

  /** What a Moodle tells to anybody: the way its own app asks. */
  async function ask(root) {
    const answer = await get(`${root}/lib/ajax/service-nologin.php?info=tool_mobile_get_public_config`, {
      method: 'POST', body: JSON.stringify([{ index: 0, methodname: 'tool_mobile_get_public_config', args: {} }])
    });
    const { wwwroot, sitename } = (await answer.json())[0].data;
    return { wwwroot: rootOf(wwwroot, answer), name: String(sitename || '') };
  }

  /** For a Moodle that does not answer that: every page of it carries its address. */
  async function look(root) {
    const answer = await get(`${root}/login/index.php`);
    const html = await answer.text();
    const found = /"wwwroot"\s*:\s*"([^"]+)"/.exec(html);
    const page = new DOMParser().parseFromString(html, 'text/html');
    return { wwwroot: found ? rootOf(found[1].replace(/\\\//g, '/'), answer) : '', name: page.title.split(/ [|:] |: /).at(-1).trim() };
  }

  /** @returns {Promise<{wwwroot: string, name: string} | null>} */
  async function find(text) {
    for (const root of candidates(text)) {
      for (const way of [ask, look]) {
        try {
          const site = await way(root);
          if (site.wwwroot) return { wwwroot: site.wwwroot, name: site.name.replace(/<[^>]*>/g, '').slice(0, 120) || new URL(site.wwwroot).hostname };
        } catch { /* not there, or not a Moodle: the next one */ }
      }
    }
    return null;
  }

  return { candidates, find };
})();

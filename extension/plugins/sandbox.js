// ==========================================================================
// BetterMoodle - Where the plugins made by others run
// This page has an origin of its own that shares nothing with Moodle or with the extension, and its
// rules (manifest.json, content_security_policy.sandbox) let it load nothing. Every plugin runs here in
// a worker: that has no page, no window and no way to open an address. All it can do is send messages.
// ==========================================================================
'use strict';

const BEFORE = `'use strict';(() => { const api = (${BetterMoodleApi})((message) => postMessage(message)); onmessage = (e) => api.receive(e.data); globalThis.BetterMoodle = Object.freeze({ plugin: api.plugin }); })();\n`;
const LINES = BEFORE.split('\n').length - 1;

/** An error and the line in the plugin's own file, not in ours. */
function where(text) {
  const [first, ...rest] = String(text).split('\n');
  const line = rest.map((l) => /^\s*at .*blob:.*:(\d+):\d+\)?$/.exec(l)).find((m) => m && Number(m[1]) > LINES);
  return [first, line ? line[1] - LINES : 0];
}

// This page answers only on the ports it is given, never with parent.postMessage: that would hand its window to the
// Moodle page (core/plugin-host.js, sandbox()).
addEventListener('message', (e) => {
  const [port] = e.ports;
  if (e.source !== parent || !port) return;
  if (e.data === 'ready?') { port.postMessage('ready'); return; }
  if (typeof e.data?.code !== 'string') return;
  const address = URL.createObjectURL(new Blob([BEFORE, e.data.code], { type: 'text/javascript' }));
  const worker = new Worker(address);
  worker.onmessage = (m) => port.postMessage(m.data?.[0] === 'error' ? ['error', ...where(m.data[1])] : m.data);
  worker.onerror = (m) => {
    m.preventDefault();
    port.postMessage(['error', m.message || 'A kód nem indult el.', m.lineno > LINES ? m.lineno - LINES : 0]);
  };
  port.onmessage = (m) => {
    if (m.data?.[0] !== 'end') { worker.postMessage(m.data); return; }
    worker.terminate();
    port.close();
    URL.revokeObjectURL(address);
  };
});

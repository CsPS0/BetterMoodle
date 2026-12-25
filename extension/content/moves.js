// ==========================================================================
// BetterMoodle - Small animations that answer something the user did:
// a paper plane when an assignment is handed in, a stamp when something is marked as done.
// ==========================================================================
'use strict';

globalThis.BetterMoodleMoves = (() => {
  const HANDED_IN = 'bm-handed-in';
  const PLANE = '<svg viewBox="0 0 64 64" width="64" height="64" fill="none"><path d="M3 30L61 6L38 60L28 38z" fill="var(--plane)"/><path d="M28 38L61 6L22 34z" fill="#000" fill-opacity=".28"/><path d="M22 34L20 55L28 38z" fill="var(--plane)"/><path d="M22 34L20 55L28 38z" fill="#000" fill-opacity=".42"/></svg>';

  /** Flies a paper plane across the window, over a dotted line. Nothing on the page moves, and it can be clicked through. */
  function plane({ colour = '#f26b38', line = '#888888' } = {}) {
    const [w, h] = [innerWidth, innerHeight];
    const r = Math.min(w, h) * 0.13;
    const [x, y] = [w * 0.47, h * 0.56];
    const way = `M${-60} ${h * 0.86} C${w * 0.16} ${h * 0.84} ${w * 0.32} ${h * 0.76} ${x} ${y} c${r * 0.9} ${-r * 0.9} ${r * 0.7} ${-r * 2.3} ${-r * 0.5} ${-r * 2.2} c${-r * 1.2} ${r * 0.1} ${-r * 1.2} ${r * 2} ${r * 0.6} ${r * 2.1} C${w * 0.68} ${h * 0.55} ${w * 0.86} ${h * 0.3} ${w + 80} ${h * 0.08}`;
    const host = document.createElement('div');
    host.id = 'mp-plane';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'all: initial; position: fixed; inset: 0; z-index: 2147483647; overflow: hidden; pointer-events: none;';
    const root = host.attachShadow({ mode: 'closed' });
    root.innerHTML = `
      <svg width="${w}" height="${h}" style="position:absolute;inset:0" fill="none">
        <mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><path d="${way}" stroke="#fff" stroke-width="12" pathLength="1" stroke-dasharray="1 1" stroke-dashoffset="1"/></mask>
        <path d="${way}" mask="url(#m)" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 11"/>
      </svg>
      <div style="position:absolute;left:0;top:0;width:64px;height:64px">${PLANE}</div>`;
    const flying = root.querySelector('div');
    flying.style.setProperty('--plane', colour);
    flying.style.offsetPath = `path("${way}")`;
    flying.style.offsetRotate = 'auto 22deg'; // the drawing points up and to the right
    const [behind, dots] = root.querySelectorAll('path');
    dots.style.stroke = line;
    document.documentElement.append(host);
    const timing = { duration: 2100, easing: 'cubic-bezier(0.35, 0.1, 0.5, 0.95)', fill: 'forwards' };
    behind.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], timing);
    dots.animate([{ opacity: 0.8 }, { opacity: 0.8, offset: 0.8 }, { opacity: 0 }], { duration: 2700, fill: 'forwards' });
    const flight = flying.animate([{ offsetDistance: '0%' }, { offsetDistance: '100%' }], timing);
    setTimeout(() => host.remove(), 2800);
    return flight;
  }

  /** Sending the form of an assignment is remembered until the next page tells whether Moodle took it. */
  function watchHandIn() {
    document.addEventListener('submit', (e) => {
      const field = (name) => e.target.querySelector?.(`input[type="hidden"][name="${name}"]`)?.value;
      if (!['savesubmission', 'confirmsubmit'].includes(field('action')) || e.submitter?.name === 'cancel') return;
      try { sessionStorage.setItem(HANDED_IN, JSON.stringify({ id: field('id'), at: Date.now() })); } catch { /* storage is off: no plane */ }
    }, true);
  }
  /** True once, on the page of an assignment that has just been handed in. A saved draft is not handed in. */
  function justHandedIn() {
    try {
      const sent = JSON.parse(sessionStorage.getItem(HANDED_IN) || 'null');
      if (!sent) return false;
      const here = new URLSearchParams(location.search);
      if (here.get('action') === 'submit') return false; // Moodle asks once more before it takes it
      sessionStorage.removeItem(HANDED_IN);
      return here.get('id') === sent.id && Date.now() - sent.at < 5 * 60_000 && Boolean(document.querySelector('.submissionstatustable .submissionstatussubmitted'));
    } catch {
      return false;
    }
  }

  /** "Mark as done": Moodle draws the button again, so the class goes on what is around it. */
  function watchDone(isOn) {
    document.addEventListener('click', (e) => {
      const button = e.target.closest?.('[data-action="toggle-manual-completion"][data-toggletype="manual:mark-done"]');
      const around = button?.closest('[data-region="completion-info"], .completion-info, .activity-completion') || button?.parentElement;
      if (!around || !isOn()) return;
      around.classList.add('mp-just-done');
      setTimeout(() => around.classList.remove('mp-just-done'), 4000);
    }, true);
  }

  return { plane, watchHandIn, justHandedIn, watchDone };
})();

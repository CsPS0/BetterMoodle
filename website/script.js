(() => {
  // Colour mode: the choice is kept in this browser, "Rendszer" follows the device.
  const KEY = 'color-scheme';
  const select = document.getElementById('schemeSelect');
  const sources = document.querySelectorAll('source[data-theme-source]');
  const LIGHT = '(prefers-color-scheme: light)';

  function stored() {
    try {
      const value = localStorage.getItem(KEY);
      return value === 'light' || value === 'dark' ? value : 'auto';
    } catch (_) {
      return 'auto';
    }
  }

  function apply(scheme) {
    if (scheme === 'auto') delete document.documentElement.dataset.uiScheme;
    else document.documentElement.dataset.uiScheme = scheme;
    // The pictures come in both modes too.
    sources.forEach((source) => { source.media = scheme === 'light' ? 'all' : scheme === 'dark' ? 'not all' : LIGHT; });
    select.value = scheme;
  }

  select.addEventListener('change', () => {
    try {
      if (select.value === 'auto') localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, select.value);
    } catch (_) {}
    apply(select.value);
  });
  window.addEventListener('storage', (e) => { if (e.key === KEY) apply(stored()); });
  apply(stored());

  // The Android file is no use on an iPhone; there the button leads to the web app. An iPad calls itself a Mac.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    document.getElementById('phoneLink').hash = '#web';
  }

  // Pictures of the extension
  const tabs = [...document.querySelectorAll('.tab')];
  function show(tab) {
    tabs.forEach((other) => {
      const on = other === tab;
      other.setAttribute('aria-selected', String(on));
      other.tabIndex = on ? 0 : -1;
      document.getElementById(other.getAttribute('aria-controls')).hidden = !on;
    });
  }
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => show(tab));
    tab.addEventListener('keydown', (e) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (!step) return;
      e.preventDefault();
      const next = tabs[(i + step + tabs.length) % tabs.length];
      show(next);
      next.focus();
    });
  });
})();

(() => {
  const HERE = document.currentScript.src; // the pages in other languages are in folders of their own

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

  // Somebody whose browser speaks another of our languages is told, once: search engines and links stay where they are.
  const LANGUAGE = 'site-language';
  const SAYS = { hu: 'Ez az oldal magyarul is megvan', en: 'This page is also in English', de: 'Diese Seite gibt es auch auf Deutsch' };
  const languages = [...document.querySelectorAll('.languages a')];
  const remember = (id) => { try { localStorage.setItem(LANGUAGE, id); } catch (_) {} };
  languages.forEach((link) => link.addEventListener('click', () => remember(link.lang)));
  let chosen = null;
  try { chosen = localStorage.getItem(LANGUAGE); } catch (_) {}
  const spoken = navigator.languages.map((tag) => tag.slice(0, 2).toLowerCase()).find((tag) => tag in SAYS) || 'en';
  if (!chosen && spoken !== document.documentElement.lang) {
    const offer = Object.assign(document.createElement('a'), { className: 'offer', lang: spoken, href: languages.find((link) => link.lang === spoken).href, textContent: SAYS[spoken] });
    offer.addEventListener('click', () => remember(spoken));
    document.querySelector('.page').prepend(offer);
  }

  // The menu on narrow screens (styles.css hides the button on wide ones)
  const menuButton = document.getElementById('menuBtn');
  const header = menuButton.closest('.site-header');
  const setMenu = (open) => menuButton.setAttribute('aria-expanded', String(open));
  const menuIsOpen = () => menuButton.getAttribute('aria-expanded') === 'true';
  menuButton.hidden = false;
  menuButton.addEventListener('click', () => setMenu(!menuIsOpen()));
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !menuIsOpen()) return;
    setMenu(false);
    menuButton.focus();
  });
  document.addEventListener('pointerdown', (e) => { if (!header.contains(e.target)) setMenu(false); });
  document.getElementById('menu').addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  // Over the page it needs an edge: the cards are the same colour.
  const markScrolled = () => header.toggleAttribute('data-over', window.scrollY > 8);
  window.addEventListener('scroll', markScrolled, { passive: true });
  markScrolled();
  // Leaving it with the keyboard closes it too: it would cover what has the focus.
  header.addEventListener('focusout', (e) => { if (e.relatedTarget && !header.contains(e.relatedTarget)) setMenu(false); });

  // The Android file is no use on an iPhone; there the button leads to the web app. An iPad calls itself a Mac.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)) {
    document.getElementById('phoneLink')?.setAttribute('href', '#web');
  }

  // Trying the looks: what it needs is only loaded when the visitor gets near
  const near = new IntersectionObserver((seen) => {
    if (!seen.some((one) => one.isIntersecting)) return;
    near.disconnect();
    for (const file of ['i18n.js', 'words.js', 'covers.js', 'cover-sets.js', 'themes.js', 'look.js']) {
      const script = document.createElement('script');
      script.src = new URL(file, HERE);
      script.async = false; // in this order
      document.body.append(script);
    }
  }, { rootMargin: '900px' });
  const trying = document.getElementById('try'); // only the first page has it
  if (trying) near.observe(trying);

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

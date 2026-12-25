// ==========================================================================
// BetterMoodle - Side Panel Script
// ==========================================================================

document.addEventListener('DOMContentLoaded', async () => {
  const { tr } = BetterMoodleI18n;
  const KINDS = { drive: 'Google Drive', youtube: 'YouTube', html5: 'Videó', mp4: 'Videó' };

  const hasChromeStorage = Boolean(
    typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local
  );

  // Opened as a plain file while working on it, there is no storage; sample courses stand in.
  const SAMPLE = {
    lastMoodleOrigin: 'https://moodle.example.edu',
    pinnedCourses: ['166'],
    cachedCourses: [
      { id: '166', title: 'Szoftverfejlesztési gyakorlatok', category: 'Informatika', url: '#course-166', hasprogress: true, progress: 78 },
      { id: '142', title: 'Adatbázis-kezelő rendszerek', category: 'Adatbázisok', url: '#course-142', hasprogress: true, progress: 62 },
      { id: '188', title: 'Számítógép-hálózatok II.', category: 'Hálózatok', url: '#course-188', hasprogress: true, progress: 45 }
    ],
    cachedDeadlines: [
      { id: 'd1', name: 'REST API beadandó', courseName: 'Szoftverfejlesztési gyakorlatok', url: '#d1', actionUrl: '#d1', timesort: Math.floor(Date.now() / 1000) + 18 * 3600 },
      { id: 'd2', name: 'SQL optimalizálás ZH', courseName: 'Adatbázis-kezelő rendszerek', url: '#d2', actionUrl: '#d2', timesort: Math.floor(Date.now() / 1000) + 72 * 3600 }
    ]
  };

  const state = hasChromeStorage ? await BetterMoodleDress.read() : BetterMoodleState.complete(SAMPLE);
  let activeTab = null;
  let pageContext = null;
  let pageMedia = [];

  BetterMoodleCovers.use(state);
  BetterMoodleDress.dress(state);
  showShortcuts();

  document.getElementById('spSignOutBtn').addEventListener('click', async () => {
    if (!activeTab?.id || !pageContext?.ok) return;
    try {
      await chrome.tabs.sendMessage(activeTab.id, { type: 'PERFORM_SIGN_OUT' });
    } catch (_) {
      if (pageContext.logoutUrl) {
        chrome.tabs.update(activeTab.id, { url: pageContext.logoutUrl });
      }
    }
  });

  document.getElementById('spOptionsBtn').addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.openOptionsPage === 'function') {
      chrome.runtime.openOptionsPage();
    } else {
      window.open('../options/options.html', '_blank');
    }
  });

  document.getElementById('spRescanBtn').addEventListener('click', () => {
    scanActiveTab();
  });

  function moodleRoot() {
    const root = pageContext?.wwwroot || pageContext?.origin || state.lastMoodleWwwroot || state.lastMoodleOrigin || '';
    return String(root).replace(/\/+$/, '');
  }

  document.getElementById('spTasksBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: `${moodleRoot()}/my/#bm-feladatok` });
  });

  /** The list opens on the page that is already there, or on the dashboard. */
  document.getElementById('spNoticesBtn').addEventListener('click', async () => {
    const opened = pageContext?.ok && await chrome.tabs.sendMessage(activeTab.id, { type: 'OPEN_NOTICES' }).catch(() => null);
    if (!opened?.ok) chrome.tabs.create({ url: `${moodleRoot()}/my/#bm-ertesitesek` });
  });
  function showBell() {
    const bell = document.getElementById('spNoticesBtn');
    const unread = pageContext?.notices;
    bell.hidden = !moodleRoot() || unread === null || Boolean(pageContext?.isLogin);
    bell.querySelector('b').textContent = unread > 99 ? '99+' : unread || '';
    bell.title = unread ? tr('Értesítések, {1} olvasatlan', unread) : tr('Értesítések');
    bell.setAttribute('aria-label', bell.title);
  }

  document.getElementById('spCourseSearch').addEventListener('input', renderCourses);

  if (hasChromeStorage && chrome.storage.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if ('language' in changes && BetterMoodleI18n.idOf(changes.language.newValue) !== BetterMoodleI18n.language) { location.reload(); return; }
      Object.assign(state, BetterMoodleState.complete({ ...state, ...Object.fromEntries(Object.entries(changes).map(([key, change]) => [key, change.newValue])) }));
      if ('wallpaperData' in changes && Object.keys(changes).length === 1) return;
      BetterMoodleCovers.use(state);
      BetterMoodleDress.dress(state);
      showShortcuts();
      renderCourses();
      renderDeadlines();
    });
  }

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    chrome.tabs.onActivated?.addListener(() => {
      scanActiveTab();
    });

    chrome.tabs.onUpdated?.addListener((tabId, changeInfo) => {
      if (activeTab && tabId === activeTab.id && changeInfo.status === 'complete') {
        scanActiveTab();
      }
    });
  }

  await scanActiveTab();
  renderCourses();
  renderDeadlines();

  /** The keys can be changed in the settings. */
  function showShortcuts() {
    document.querySelectorAll('[data-shortcut]').forEach((hint) => {
      const keys = state.shortcutsOn && state.shortcuts[hint.dataset.shortcut];
      hint.hidden = !keys;
      hint.querySelector('kbd').textContent = keys || '';
    });
  }

  async function scanActiveTab() {
    const dot = document.getElementById('spStatusDot');
    const hostText = document.getElementById('spHostText');
    const signOutBtn = document.getElementById('spSignOutBtn');

    pageContext = null;
    pageMedia = [];

    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTab = tab || null;
    } catch (_) {
      activeTab = null;
    }

    const urlStr = activeTab?.url || '';
    const isHttp = /^https?:\/\//i.test(urlStr);

    if (isHttp && activeTab?.id) {
      try {
        const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'GET_PAGE_CONTEXT' });
        if (res && res.ok) {
          pageContext = res;
          if (Array.isArray(res.media)) {
            pageMedia = res.media;
          }
        }
      } catch (_) {}
    }

    if (!hasChromeStorage && !pageContext) {
      pageContext = {
        ok: true,
        hostname: 'moodle.example.edu',
        path: '/course/view.php?id=166',
        isLogin: false
      };
      pageMedia = [
        { title: '04. előadás — REST API (1080p)', sourceType: 'mp4', canDownload: true, downloadUrl: '#video-dl', viewUrl: '#video', filename: '04_eloadas.mp4' },
        { title: 'Gyakorlati segédanyag.pdf', sourceType: 'resource', canDownload: true, downloadUrl: '#pdf-dl', viewUrl: '#pdf', filename: 'segedanyag.pdf' }
      ];
    }

    if (pageContext) {
      dot.classList.add('active');
      if (signOutBtn) {
        signOutBtn.disabled = Boolean(pageContext.isLogin);
      }
      const host = pageContext.hostname || 'Moodle';
      hostText.textContent = host;
      hostText.title = urlStr;
    } else {
      dot.classList.remove('active');
      if (signOutBtn) signOutBtn.disabled = true;
      const savedHost = (() => {
        try { return state.lastMoodleOrigin ? new URL(state.lastMoodleOrigin).hostname : ''; } catch (_) { return ''; }
      })();
      hostText.textContent = savedHost || tr('Nem Moodle oldal');
      hostText.title = tr('Most nem Moodle oldal van megnyitva');
    }

    // The page is part of the redesign, so without that there is nothing to open.
    document.getElementById('spTasksBtn').hidden = !moodleRoot() || !state.overhaulMode;
    showBell();
    renderMedia();
  }

  function renderMedia() {
    const listEl = document.getElementById('spMediaList');
    const countEl = document.getElementById('spMediaCount');
    countEl.textContent = String(pageMedia.length);
    listEl.innerHTML = '';
    listEl.classList.toggle('is-empty', pageMedia.length === 0);

    if (pageMedia.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = tr('Nyiss meg egy kurzust vagy videót, és itt letöltheted a fájljait.');
      listEl.appendChild(empty);
      return;
    }

    pageMedia.forEach((item) => {
      const row = document.createElement('div');
      row.className = 'list-row';
      row.setAttribute('role', 'listitem');

      const main = document.createElement('div');
      main.className = 'row-main';

      const title = document.createElement('span');
      title.className = 'row-title-text';
      title.textContent = item.title || tr('Médiafájl');
      title.title = item.title || tr('Médiafájl');

      const meta = document.createElement('span');
      meta.className = 'row-meta tabular';
      meta.textContent = tr(KINDS[item.sourceType] || 'Fájl');
      meta.title = meta.textContent;

      main.appendChild(title);
      main.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      if (item.downloadUrl) {
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn-icon';
        dlBtn.title = tr('Letöltés: {1}', item.title);
        dlBtn.setAttribute('aria-label', tr('Letöltés: {1}', item.title));
        dlBtn.innerHTML = getDownloadSvg();
        dlBtn.addEventListener('click', () => triggerDownload(item.downloadUrl, item.filename, item.title));
        actions.appendChild(dlBtn);
      }

      if (item.viewUrl) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn-icon';
        openBtn.title = tr('Megnyitás: {1}', item.title);
        openBtn.setAttribute('aria-label', tr('Megnyitás: {1}', item.title));
        openBtn.innerHTML = getExternalSvg();
        openBtn.addEventListener('click', () => chrome.tabs.create({ url: item.viewUrl }));
        actions.appendChild(openBtn);
      }

      row.appendChild(main);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
  }

  function renderCourses() {
    const listEl = document.getElementById('spCourseList');
    const countEl = document.getElementById('spCourseCount');
    const q = (document.getElementById('spCourseSearch').value || '').toLowerCase().trim();
    const pinnedSet = new Set(state.pinnedCourses);
    const courses = BetterMoodleDress.coursesOf(state)
      .filter((c) => !q || `${c.title} ${c.full} ${c.category || ''}`.toLowerCase().includes(q));

    countEl.textContent = String(courses.length);
    listEl.innerHTML = '';

    if (courses.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = tr('Nincs találat vagy még nincs betöltött kurzus.');
      listEl.appendChild(empty);
      return;
    }

    courses.forEach((course) => {
      const isPinned = pinnedSet.has(course.id);
      const row = document.createElement('div');
      row.className = 'list-row';
      row.setAttribute('role', 'listitem');

      const main = document.createElement('div');
      main.className = 'row-main';

      const link = document.createElement('a');
      link.className = 'row-title-link';
      link.href = course.url;
      link.textContent = course.title;
      link.title = course.title;
      link.addEventListener('click', (e) => {
        e.preventDefault();
        if (activeTab?.id && pageContext?.ok && pageContext.origin && course.url.startsWith(pageContext.origin)) {
          chrome.tabs.update(activeTab.id, { url: course.url });
        } else {
          chrome.tabs.create({ url: course.url });
        }
      });

      const meta = document.createElement('span');
      meta.className = 'row-meta tabular';
      meta.textContent = [course.category, course.hasprogress && course.progress !== null ? tr('{1}% kész', course.progress) : ''].filter(Boolean).join(', ');
      meta.title = meta.textContent;

      main.appendChild(link);
      if (meta.textContent) main.appendChild(meta);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `btn-icon ${isPinned ? 'pinned' : ''}`;
      pinBtn.title = isPinned ? tr('Kitűzés levétele') : tr('Kitűzés felülre');
      pinBtn.setAttribute('aria-label', isPinned ? tr('Kitűzés levétele: {1}', course.title) : tr('Kitűzés: {1}', course.title));
      pinBtn.innerHTML = getStarSvg(isPinned);
      pinBtn.addEventListener('click', async () => {
        const nextSet = new Set(state.pinnedCourses || []);
        if (nextSet.has(course.id)) nextSet.delete(course.id);
        else nextSet.add(course.id);
        state.pinnedCourses = Array.from(nextSet);
        await chrome.storage.local.set({ pinnedCourses: state.pinnedCourses });
        renderCourses();
      });

      actions.appendChild(pinBtn);
      row.append(BetterMoodleTasks.cover(course.id, course.full), main, actions);
      listEl.appendChild(row);
    });
  }

  function renderDeadlines() {
    const listEl = document.getElementById('spDeadlineList');
    const countEl = document.getElementById('spDeadlineCount');
    const deadlines = [...(state.cachedDeadlines || [])].sort((a, b) => (a.timesort || Infinity) - (b.timesort || Infinity));

    countEl.textContent = String(deadlines.length);
    listEl.innerHTML = '';

    if (deadlines.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = tr('Nincs közelgő határidőd.');
      listEl.appendChild(empty);
      return;
    }

    const now = Math.floor(Date.now() / 1000);
    const late = deadlines.filter((d) => d.timesort && d.timesort < now);
    for (const [title, items] of [[tr('Lejárt, még nincs kész'), late], [tr('Közelgő'), deadlines.filter((d) => d.timesort && d.timesort >= now)]]) {
      if (items.length === 0) continue;
      const heading = document.createElement('h3');
      heading.className = items === late ? 'due-part late' : 'due-part';
      heading.textContent = title;
      const group = document.createElement('div');
      group.className = 'due-list';
      group.append(...items.map((d) => {
        const row = BetterMoodleTasks.deadlineRow(d, state.cachedCourses, now, state.courseStyles);
        row.addEventListener('click', (e) => {
          e.preventDefault();
          chrome.tabs.create({ url: row.href });
        });
        return row;
      }));
      listEl.append(heading, group);
    }
  }

  async function triggerDownload(url, filename, title) {
    try {
      // The page handles Drive videos: it may have to load the player first.
      if (activeTab?.id && url.startsWith('https://drive.usercontent.google.com/')) {
        await chrome.tabs.sendMessage(activeTab.id, { type: 'DOWNLOAD_DRIVE_VIDEO', url, title });
        return;
      }
      await chrome.runtime.sendMessage({ type: 'DOWNLOAD_FILE', url, filename });
    } catch (_) {
      chrome.downloads.download({ url, filename: filename || undefined });
    }
  }

  function getDownloadSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>';
  }

  function getExternalSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>';
  }

  function getStarSvg(filled) {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>`;
  }
});

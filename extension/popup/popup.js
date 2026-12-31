// ==========================================================================
// BetterMoodle - Action Popup Script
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
    ]
  };
  const writeStorage = async (patch) => { if (hasChromeStorage) await chrome.storage.local.set(patch); };

  let activeTab = null;
  let activeFilter = 'all';
  let pageMediaItems = [];
  let activePageContext = null;
  const settings = hasChromeStorage ? await BetterMoodleDress.read() : BetterMoodleState.complete(SAMPLE);

  BetterMoodleCovers.use(settings);
  BetterMoodleDress.dress(settings);
  bindSettingsControls();

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    activeTab = tab || null;
  } catch (_) {}

  await refreshActiveTabContext();
  showBell();
  showNewVersion();
  renderDeadlines();
  renderExplorer();

  // Bind quick filter & segment tabs
  const filterInput = document.getElementById('quickFilterInput');
  filterInput.addEventListener('input', renderExplorer);

  document.querySelectorAll('.segment-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.segment-btn').forEach((b) => {
        b.classList.remove('active');
        b.setAttribute('aria-selected', 'false');
      });
      btn.classList.add('active');
      btn.setAttribute('aria-selected', 'true');
      activeFilter = btn.dataset.filter || 'all';
      renderExplorer();
    });
  });

  // Primary Action Button & Sign Out Button
  document.getElementById('signOutBtn').addEventListener('click', async () => {
    if (!activeTab?.id || !activePageContext?.ok) return;
    try {
      await chrome.tabs.sendMessage(activeTab.id, { type: 'PERFORM_SIGN_OUT' });
    } catch (_) {
      if (activePageContext.logoutUrl) {
        chrome.tabs.update(activeTab.id, { url: activePageContext.logoutUrl });
      }
    }
    window.close();
  });

  function moodleRoot() {
    const root = activePageContext?.wwwroot || activePageContext?.origin || settings.lastMoodleWwwroot || settings.lastMoodleOrigin || '';
    return String(root).replace(/\/+$/, '');
  }

  document.getElementById('tasksBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: `${moodleRoot()}/my/#bm-feladatok` });
  });

  /** The list opens on the page that is already there, or on the dashboard. */
  document.getElementById('noticesBtn').addEventListener('click', async () => {
    const opened = activePageContext?.ok && await chrome.tabs.sendMessage(activeTab.id, { type: 'OPEN_NOTICES' }).catch(() => null);
    if (!opened?.ok) chrome.tabs.create({ url: `${moodleRoot()}/my/#bm-ertesitesek` });
    window.close();
  });
  function showBell() {
    const bell = document.getElementById('noticesBtn');
    const unread = activePageContext?.notices;
    bell.hidden = !moodleRoot() || unread === null || Boolean(activePageContext?.isLogin);
    bell.querySelector('b').textContent = unread > 99 ? '99+' : unread || '';
    bell.title = unread ? tr('Értesítések, {1} olvasatlan', unread) : tr('Értesítések');
    bell.setAttribute('aria-label', bell.title);
  }

  /** Whoever loaded the ZIP has to get a later version too; the way to it is in the settings. */
  function showNewVersion() {
    const version = BetterMoodleState.newVersion(settings);
    const line = document.getElementById('newer');
    line.hidden = !version;
    line.querySelector('b').textContent = tr('Új változat: {1}', version);
  }
  document.getElementById('newerBtn').addEventListener('click', () => {
    chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#nevjegy') });
    window.close();
  });

  document.getElementById('primaryActionBtn').addEventListener('click', async () => {
    const downloadable = pageMediaItems.find((item) => item.downloadUrl);
    if (downloadable) {
      await triggerDownload(downloadable.downloadUrl, downloadable.filename, downloadable.title);
      return;
    }
    if (pageMediaItems[0]?.viewUrl) {
      chrome.tabs.create({ url: pageMediaItems[0].viewUrl });
      return;
    }
    if (moodleRoot()) {
      chrome.tabs.create({ url: `${moodleRoot()}/my/` });
    } else {
      chrome.runtime.openOptionsPage();
    }
  });

  // Side Panel & Options Navigation
  document.getElementById('openSidePanelBtn').addEventListener('click', async () => {
    // Firefox has a sidebar instead of the side panel; open() must run synchronously in the click handler.
    const sidebar = (globalThis.browser || chrome).sidebarAction;
    if (!chrome.sidePanel && sidebar && typeof sidebar.open === 'function') {
      sidebar.open().catch(() => {}).finally(() => window.close());
      return;
    }
    try {
      if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function' && activeTab?.windowId) {
        await chrome.sidePanel.open({ windowId: activeTab.windowId });
        window.close();
        return;
      }
    } catch (_) {}
    await chrome.runtime.sendMessage({ type: 'OPEN_SIDE_PANEL', windowId: activeTab?.windowId });
    window.close();
  });

  document.getElementById('reportBtn').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#nevjegy') }));

  document.getElementById('openOptionsBtn').addEventListener('click', () => {
    if (typeof chrome !== 'undefined' && chrome.runtime && typeof chrome.runtime.openOptionsPage === 'function') {
      chrome.runtime.openOptionsPage();
    } else {
      window.open('../options/options.html', '_blank');
    }
  });

  function bindSettingsControls() {
    const theme = document.getElementById('theme');
    const group = (label, themes) => {
      const el = Object.assign(document.createElement('optgroup'), { label });
      el.append(...themes.map((one) => new Option(BetterMoodleThemes.nameOf(one), one.id)));
      return el;
    };
    theme.replaceChildren(...(settings.customThemes.length ? [group(tr('Saját'), settings.customThemes)] : []),
      group(tr('Sötét'), BetterMoodleThemes.THEMES.filter((one) => one.dark)), group(tr('Világos'), BetterMoodleThemes.THEMES.filter((one) => !one.dark)));
    theme.value = BetterMoodleThemes.current(settings).theme.id;
    theme.addEventListener('change', async () => {
      const patch = { theme: theme.value, themeAuto: false, customAccent: '', customBg: '' };
      Object.assign(settings, patch);
      BetterMoodleDress.dress(settings);
      await writeStorage(patch);
    });

    const hint = document.getElementById('downloadHint');
    hint.querySelector('kbd').textContent = settings.shortcuts.download || '';
    hint.hidden = !settings.shortcutsOn || !settings.shortcuts.download;

    const overhaul = document.getElementById('overhaulMode');
    overhaul.checked = settings.overhaulMode;
    overhaul.addEventListener('change', async () => {
      settings.overhaulMode = overhaul.checked;
      renderDeadlines();
      await writeStorage({ overhaulMode: overhaul.checked });
    });

    const decBtn = document.getElementById('popupScaleDec');
    const incBtn = document.getElementById('popupScaleInc');
    const valEl = document.getElementById('popupScaleVal');

    const updateScaleUi = (raw) => {
      const clamped = Math.max(85, Math.min(125, Number(raw) || 100));
      settings.uiScale = clamped;
      if (valEl) valEl.textContent = `${clamped}%`;
      if (decBtn) decBtn.disabled = clamped <= 85;
      if (incBtn) incBtn.disabled = clamped >= 125;
      return clamped;
    };

    updateScaleUi(settings.uiScale);

    decBtn?.addEventListener('click', async () => {
      const next = updateScaleUi((Number(settings.uiScale) || 100) - 5);
      await writeStorage({ uiScale: next });
    });

    incBtn?.addEventListener('click', async () => {
      const next = updateScaleUi((Number(settings.uiScale) || 100) + 5);
      await writeStorage({ uiScale: next });
    });
  }

  async function refreshActiveTabContext() {
    const statusDot = document.getElementById('moodleStatusDot');
    const hostText = document.getElementById('activeHostText');
    const primaryBtn = document.getElementById('primaryActionBtn');
    const primaryLabel = document.getElementById('primaryActionLabel');
    const signOutBtn = document.getElementById('signOutBtn');

    activePageContext = null;
    pageMediaItems = [];

    const urlStr = activeTab?.url || '';
    const isHttp = /^https?:\/\//i.test(urlStr);

    if (isHttp && activeTab?.id) {
      try {
        const res = await chrome.tabs.sendMessage(activeTab.id, { type: 'GET_PAGE_CONTEXT' });
        if (res && res.ok) {
          activePageContext = res;
          if (Array.isArray(res.media)) {
            pageMediaItems = res.media;
          }
        }
      } catch (_) {}
    }

    if (!hasChromeStorage && !activePageContext) {
      activePageContext = {
        ok: true,
        hostname: 'moodle.example.edu',
        path: '/course/view.php?id=166',
        isLogin: false
      };
      pageMediaItems = [
        { title: '04. előadás — REST API (1080p)', sourceType: 'mp4', canDownload: true, downloadUrl: '#video-dl', viewUrl: '#video', filename: '04_eloadas.mp4' },
        { title: 'Gyakorlati segédanyag.pdf', sourceType: 'resource', canDownload: true, downloadUrl: '#pdf-dl', viewUrl: '#pdf', filename: 'segedanyag.pdf' }
      ];
    }

    if (activePageContext) {
      statusDot.classList.add('active');
      if (signOutBtn) {
        signOutBtn.disabled = Boolean(activePageContext.isLogin);
      }

      const host = activePageContext.hostname || 'Moodle';
      hostText.textContent = host;
      hostText.title = urlStr;

      const downloadable = pageMediaItems.find((item) => item.downloadUrl);
      if (downloadable) {
        primaryLabel.textContent = tr('Letöltés');
        primaryBtn.title = tr('Letöltés: {1}', downloadable.title);
      } else if (pageMediaItems.length > 0) {
        primaryLabel.textContent = tr('Megnyitás');
        primaryBtn.title = tr('Megnyitás: {1}', pageMediaItems[0].title);
      } else {
        primaryLabel.textContent = 'Moodle';
        primaryBtn.title = tr('Moodle Irányítópult megnyitása');
      }
    } else {
      statusDot.classList.remove('active');
      if (signOutBtn) signOutBtn.disabled = true;

      const savedHost = (() => {
        try { return settings.lastMoodleOrigin ? new URL(settings.lastMoodleOrigin).hostname : ''; } catch (_) { return ''; }
      })();
      hostText.textContent = savedHost || tr('Nincs aktív Moodle lap');
      hostText.title = settings.lastMoodleOrigin
        ? tr('Most nem ez van megnyitva. Legutóbbi Moodle: {1}', settings.lastMoodleOrigin)
        : tr('Nyisd meg az iskolád Moodle oldalát');
      primaryLabel.textContent = settings.lastMoodleOrigin ? 'Moodle' : tr('Beállítások');
      primaryBtn.title = settings.lastMoodleOrigin
        ? tr('Irányítópult megnyitása: {1}', settings.lastMoodleOrigin)
        : tr('BetterMoodle beállítások megnyitása');
    }
    // The page is part of the redesign, so without that there is nothing to open.
    document.getElementById('tasksBtn').hidden = !moodleRoot() || !settings.overhaulMode;
  }

  // Three rows: what is late and not done, then what is due next.
  function renderDeadlines() {
    const now = Math.floor(Date.now() / 1000);
    // The list is part of the redesign, so without that there is nothing to open.
    document.getElementById('dueSection').hidden = !moodleRoot() || !settings.overhaulMode;
    const sorted = BetterMoodleTasks.stillDue(settings.cachedDeadlines || [], now).filter((d) => d.timesort).sort((a, b) => a.timesort - b.timesort);
    const coming = sorted.filter((d) => d.timesort >= now);
    // Many late ones must not hide what is still ahead.
    const late = sorted.filter((d) => d.timesort < now).slice(coming.length > 0 ? -2 : -3);
    const next = [...late, ...coming].slice(0, 3);
    document.getElementById('dueEmpty').hidden = next.length > 0;
    document.getElementById('dueList').replaceChildren(...next.map((d) => {
      const row = BetterMoodleTasks.deadlineRow(d, settings.cachedCourses, now, settings.courseStyles);
      row.addEventListener('click', (e) => {
        e.preventDefault();
        chrome.tabs.create({ url: row.href });
      });
      return row;
    }));
  }

  function renderExplorer() {
    const listEl = document.getElementById('explorerList');
    const countEl = document.getElementById('explorerCount');
    const query = (document.getElementById('quickFilterInput').value || '').toLowerCase().trim();
    const courses = BetterMoodleDress.coursesOf(settings);

    const combined = [];
    if (activeFilter === 'all' || activeFilter === 'media') {
      pageMediaItems.forEach((m) => combined.push({ kind: 'media', ...m }));
    }
    if (activeFilter === 'all' || activeFilter === 'courses') {
      courses.forEach((c) => combined.push({ kind: 'course', ...c }));
    }

    const filtered = combined.filter((item) => {
      if (!query) return true;
      const hay = `${item.title || ''} ${item.full || ''} ${item.category || ''} ${item.sourceType || ''}`.toLowerCase();
      return hay.includes(query);
    });

    countEl.textContent = String(filtered.length);
    listEl.innerHTML = '';

    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'explorer-empty';
      empty.textContent = activeFilter === 'media'
        ? tr('Nincs észlelt videó vagy fájl ezen az oldalon.')
        : tr('Nincs megjeleníthető elem.');
      listEl.appendChild(empty);
      return;
    }

    filtered.slice(0, 40).forEach((item) => {
      const row = document.createElement('div');
      row.className = 'explorer-row';
      row.setAttribute('role', 'listitem');

      const main = document.createElement('div');
      main.className = 'row-main';

      let iconWrap;
      if (item.kind === 'media') {
        iconWrap = document.createElement('span');
        iconWrap.className = 'row-icon';
        iconWrap.setAttribute('aria-hidden', 'true');
        iconWrap.innerHTML = getVideoSvg();
      } else {
        iconWrap = BetterMoodleTasks.cover(item.id, item.full);
      }

      const textCol = document.createElement('div');
      textCol.className = 'row-text';

      const titleEl = document.createElement('span');
      titleEl.className = 'row-title';
      titleEl.textContent = item.title || tr('Névtelen elem');
      titleEl.title = item.title || tr('Névtelen elem');

      const metaEl = document.createElement('span');
      metaEl.className = 'row-meta tabular';
      metaEl.textContent = item.kind === 'media'
        ? tr(KINDS[item.sourceType] || 'Fájl')
        : [item.category, item.hasprogress && item.progress !== null ? tr('{1}% kész', item.progress) : ''].filter(Boolean).join(', ');
      metaEl.title = metaEl.textContent;

      textCol.appendChild(titleEl);
      if (metaEl.textContent) textCol.appendChild(metaEl);
      main.appendChild(iconWrap);
      main.appendChild(textCol);

      const actions = document.createElement('div');
      actions.className = 'row-actions';

      if (item.kind === 'media' && item.downloadUrl) {
        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn-icon';
        dlBtn.title = tr('Letöltés: {1}', item.title);
        dlBtn.setAttribute('aria-label', tr('Letöltés: {1}', item.title));
        dlBtn.innerHTML = getDownloadSvg();
        dlBtn.addEventListener('click', () => triggerDownload(item.downloadUrl, item.filename, item.title));
        actions.appendChild(dlBtn);
      }

      const openUrl = item.viewUrl || item.url;
      if (openUrl) {
        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'btn-icon';
        openBtn.title = tr('Megnyitás: {1}', item.title);
        openBtn.setAttribute('aria-label', tr('Megnyitás: {1}', item.title));
        openBtn.innerHTML = getExternalSvg();
        openBtn.addEventListener('click', () => {
          if (item.kind === 'course' && activeTab?.id && activePageContext?.ok && activePageContext.origin && openUrl.startsWith(activePageContext.origin)) {
            chrome.tabs.update(activeTab.id, { url: openUrl });
            window.close();
          } else {
            chrome.tabs.create({ url: openUrl });
          }
        });
        actions.appendChild(openBtn);
      }

      row.appendChild(main);
      row.appendChild(actions);
      listEl.appendChild(row);
    });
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

  function getVideoSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3" /></svg>';
  }

  function getDownloadSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>';
  }

  function getExternalSvg() {
    return '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></svg>';
  }
});

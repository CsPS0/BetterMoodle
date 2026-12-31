// ==========================================================================
// BetterMoodle - Background Service Worker
// ==========================================================================

// In Firefox these come from the manifest that scripts/package.mjs writes.
if (typeof importScripts === 'function') importScripts('core/i18n.js', 'core/state.js', 'core/ui.js', 'core/themes.js', 'core/names.js', 'core/download-name.js');

// Stream links work for a few hours; older ones are fetched again by reloading the player.
const STREAMS_MAX_AGE = 3 * 60 * 60 * 1000;
const DRIVE_ID = /^[\w-]{15,100}$/;

/** What Drive says of the original file, or '' when the owner does not allow downloading it. */
async function canDownloadOriginal(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const response = await fetch(url, { credentials: 'include', signal: abort.signal });
    const said = response.headers.get('content-disposition') || '';
    return response.ok && /attachment/i.test(said) ? said : '';
  } catch (_) {
    return '';
  } finally {
    clearTimeout(timer);
    abort.abort(); // only the headers were needed
  }
}

// Firefox does not ask the server for the name of a download, see core/download-name.js.
const NAMES_DOWNLOADS = Boolean(chrome.runtime.getManifest().sidebar_action);
async function nameOnServer(url) {
  if (!NAMES_DOWNLOADS || BetterMoodleDownloadName.isFile(url)) return undefined;
  try {
    const response = await fetch(url, { method: 'HEAD', credentials: 'include', signal: AbortSignal.timeout(8000) });
    return (response.ok && BetterMoodleDownloadName.of(response.url, response.headers.get('content-disposition'))) || undefined;
  } catch (_) {
    return undefined;
  }
}

async function openDownloadWindow(id, title) {
  const url = chrome.runtime.getURL(`download/download.html?${new URLSearchParams({ id, title })}`);
  if (chrome.windows?.create) await chrome.windows.create({ url, type: 'popup', width: 440, height: 280 });
  else await chrome.tabs.create({ url }); // Firefox for Android has no windows
}

async function downloadDriveVideo({ id, title, original }) {
  if (!DRIVE_ID.test(id)) return { ok: false };
  if (original) {
    const url = `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`;
    const said = await canDownloadOriginal(url);
    if (said) {
      await chrome.downloads.download({ url, filename: (NAMES_DOWNLOADS && BetterMoodleDownloadName.of(url, said)) || undefined });
      return { ok: true, original: true };
    }
  }
  const key = `drive:${id}`;
  const video = (await chrome.storage.session.get(key))[key];
  if (!video || Date.now() - video.at > STREAMS_MAX_AGE) return { ok: false, needsPlayer: true };
  await openDownloadWindow(id, String(title || '').slice(0, 200));
  return { ok: true };
}

// Parts of the extension that a page fetches only when they are needed.
const PARTS = {
  settings: ['core/words-plugins.js', 'core/words-settings.js', 'core/cover-sets.js', 'core/plugins.js', 'core/settings-css.js', 'core/settings.js', 'core/report.js', 'core/settings-pages.js', 'core/settings-plugins.js'],
  plugins: ['core/words-plugins.js', 'core/plugins.js', 'plugins/api.js', 'core/plugin-view.js', 'core/plugin-host.js'],
  notices: ['content/notices.js', 'content/notices-panel.js']
};
/** The files of a part; "plugin:fokusz" is the code of an official plugin. */
const filesOf = (part) => (Object.hasOwn(PARTS, part) ? PARTS[part] : /^plugin:[a-z]+$/.test(part) ? [`plugins/official/${part.slice(7)}.js`] : null);

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'LOAD_PART' && filesOf(String(message.part)) && sender.tab) {
    chrome.scripting.executeScript({ target: { tabId: sender.tab.id, frameIds: [sender.frameId] }, files: filesOf(String(message.part)).filter((file) => message.language !== 'hu' || !file.startsWith('core/words-')) })
      .then(() => sendResponse({ ok: true }), () => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === 'SET_REMINDERS') {
    setReminders(String(message.id), Array.isArray(message.list) ? message.list : []).then(sendResponse, () => sendResponse({ allowed: false }));
    return true;
  }

  if (message?.type === 'LOOK_FOR_UPDATE') {
    lookForUpdate(true).then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }
  // The user copied the files of a later version over the old ones: this reads them again.
  if (message?.type === 'RELOAD_EXTENSION') {
    chrome.runtime.reload();
    return false;
  }

  if (message?.type === 'CAN_NOTIFY') {
    sendResponse({ allowed: Boolean(chrome.notifications) });
    return false;
  }
  if (message?.type === 'OPEN_WELCOME') {
    openWelcome();
    return false;
  }
  if (message?.type === 'OPEN_OPTIONS') {
    chrome.tabs.create({ url: chrome.runtime.getURL(`options/options.html#${String(message.section || '').replace(/[^a-z:-]/g, '')}`) });
    return false;
  }

  // From content/drive-relay.js, inside an embedded Drive player. Such players stand in other websites too, and what somebody
  // watches there is nobody's business: the list is kept only when content/content.js answers, which it does only in a Moodle.
  if (message?.type === 'DRIVE_STREAMS') {
    if (String(sender?.url).startsWith('https://drive.google.com/') && DRIVE_ID.test(message.id)) {
      const { id, title, streams } = message;
      chrome.tabs.sendMessage(sender.tab.id, { type: 'GET_PAGE_CONTEXT' }, { frameId: 0 })
        .then((page) => page?.ok && chrome.storage.session.set({ [`drive:${id}`]: { title: String(title), streams, at: Date.now() } }))
        .catch(() => {}); // another website: nobody answers
    }
    return false;
  }

  if (message?.type === 'DOWNLOAD_DRIVE_VIDEO') {
    downloadDriveVideo(message).then(sendResponse, () => sendResponse({ ok: false }));
    return true;
  }

  if (message?.type === 'DOWNLOAD_FILE') {
    (async () => {
      try {
        const downloadId = await chrome.downloads.download({
          url: message.url,
          filename: message.filename || await nameOnServer(message.url),
          saveAs: Boolean(message.saveAs)
        });
        sendResponse({ ok: true, downloadId });
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Download failed' });
      }
    })();
    return true;
  }

  if (message?.type === 'OPEN_SIDE_PANEL') {
    // Firefox: sidebar instead of side panel. It only opens from a user action, so this may be refused.
    const sidebar = (globalThis.browser || chrome).sidebarAction;
    if (!chrome.sidePanel && sidebar && typeof sidebar.open === 'function') {
      sidebar.open()
        .then(() => sendResponse({ ok: true }))
        .catch((err) => sendResponse({ ok: false, error: err?.message || 'Unable to open sidebar' }));
      return true;
    }
    (async () => {
      try {
        let windowId = sender?.tab?.windowId || message.windowId;
        if (!windowId) {
          const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
          windowId = activeTab?.windowId;
        }
        if (chrome.sidePanel && typeof chrome.sidePanel.open === 'function' && windowId) {
          await chrome.sidePanel.open({ windowId });
          sendResponse({ ok: true });
        } else {
          sendResponse({ ok: false, error: 'Side panel API unavailable' });
        }
      } catch (err) {
        sendResponse({ ok: false, error: err?.message || 'Unable to open side panel' });
      }
    })();
    return true;
  }

  return false;
});

// ---- The button on the browser's toolbar -----------------------------------------------------------
const BADGE_AHEAD = 2 * 24 * 60 * 60; // seconds

/** The icon the user chose. The browser forgets it when it is closed. */
async function showIcon() {
  const { toolbarIcon } = BetterMoodleState.complete(await chrome.storage.local.get('toolbarIcon'));
  if (toolbarIcon === BetterMoodleState.DEFAULTS.toolbarIcon) await chrome.action.setIcon({ path: chrome.runtime.getManifest().action.default_icon });
  else await chrome.action.setIcon({ imageData: Object.fromEntries([16, 32, 48].map((size) => [size, BetterMoodleUI.logoPixels(toolbarIcon, size)])) });
}

/** How many tasks are due in the next two days, from what the last visit to Moodle found. */
async function showBadge() {
  const state = BetterMoodleState.complete(await chrome.storage.local.get(['badge', 'cachedDeadlines', 'theme', 'themeAuto', 'themeDark', 'customAccent', 'customThemes']));
  const now = Math.floor(Date.now() / 1000);
  const soon = state.badge ? state.cachedDeadlines.filter((d) => d.timesort >= now && d.timesort < now + BADGE_AHEAD).length : 0;
  await chrome.action.setBadgeText({ text: soon ? String(Math.min(soon, 99)) : '' });
  if (soon) {
    const { tokens } = BetterMoodleThemes.current(state);
    await chrome.action.setBadgeBackgroundColor({ color: tokens['--accent-fill'] });
    await chrome.action.setBadgeTextColor?.({ color: tokens['--accent-fg'] });
  }
}

const showButton = () => Promise.allSettled([showIcon(), showBadge()]);
chrome.runtime.onStartup.addListener(showButton);
chrome.runtime.onInstalled.addListener(showButton);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if ('toolbarIcon' in changes) showIcon().catch(() => {});
  if (['badge', 'cachedDeadlines', 'theme', 'customAccent', 'customThemes'].some((key) => key in changes)) showBadge().catch(() => {});
});

// Time passes without a visit to Moodle too.
chrome.alarms.create('badge', { periodInMinutes: 30 });
chrome.alarms.onAlarm.addListener(({ name }) => {
  if (name !== 'badge') return;
  showBadge().catch(() => {});
  lookForUpdate().catch(() => {});
});

// ---- A later version ---------------------------------------------------------------------------------
// The browser updates what came from a store. Whoever loaded the ZIP hears of a later one only from here.
const LATEST_RELEASE = 'https://api.github.com/repos/CsPS0/BetterMoodle/releases/latest';
const DAY = 24 * 60 * 60 * 1000;

/** Asks GitHub for the number of the latest version: once a day, or at once when the user asks for it. */
async function lookForUpdate(now = false) {
  const { updateCheck, bm_update: { next = 0 } = {} } = await chrome.storage.local.get(['updateCheck', 'bm_update']);
  const wait = next - Date.now(); // longer than a day only if the clock was wrong before
  if (!now && (updateCheck === false || BetterMoodleState.updatesItself() || (wait > 0 && wait <= DAY))) return { ok: true };
  let updateFound = '';
  try {
    const response = await fetch(LATEST_RELEASE, { headers: { Accept: 'application/vnd.github+json' }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    updateFound = /^v?(\d+(?:\.\d+){1,3})$/.exec((await response.json()).tag_name)?.[1] || '';
  } catch { /* no network, or GitHub is busy: later again */ }
  await chrome.storage.local.set({ bm_update: { next: Date.now() + (updateFound ? DAY : DAY / 6) }, ...(updateFound && { updateFound }) });
  return { ok: Boolean(updateFound), newer: BetterMoodleState.isNewer(updateFound, chrome.runtime.getManifest().version) };
}
chrome.runtime.onStartup.addListener(() => { lookForUpdate().catch(() => {}); });
chrome.runtime.onInstalled.addListener(() => { lookForUpdate().catch(() => {}); });

// ---- Reminders of the plugins ------------------------------------------------------------------------
// A plugin gives its whole list each time; the next one due wakes this script up through an alarm.
async function setReminders(id, list) {
  const { bm_reminders: all = {} } = await chrome.storage.local.get('bm_reminders');
  const coming = list.filter((r) => Number.isFinite(r?.at) && r.at > Date.now() - 60_000).slice(0, 200);
  if (coming.length) all[id] = coming;
  else delete all[id];
  await chrome.storage.local.set({ bm_reminders: all });
  await planReminders(all);
  return { allowed: Boolean(chrome.notifications) };
}

async function planReminders(all) {
  const next = Math.min(...Object.values(all).flat().map((r) => r.at));
  if (Number.isFinite(next)) await chrome.alarms.create('reminders', { when: Math.max(next, Date.now() + 1000) });
  else await chrome.alarms.clear('reminders');
}

async function showReminders() {
  const { bm_reminders: all = {}, plugins = {}, names } = await chrome.storage.local.get(['bm_reminders', 'plugins', 'names']);
  BetterMoodleNames.use({ names });
  for (const [id, list] of Object.entries(all)) {
    const due = list.filter((r) => r.at <= Date.now());
    all[id] = list.filter((r) => r.at > Date.now());
    if (!all[id].length) delete all[id];
    if (!plugins[id]?.on) continue;
    // After a night with the computer off, what is over is not worth a notification, and one for each thing is enough.
    const worth = due.filter((r) => (r.until ? r.until > Date.now() : r.at > Date.now() - 6 * 3_600_000));
    for (const r of new Map(worth.map((one) => [`${one.title} ${one.url}`, one])).values()) {
      await chrome.notifications?.create(`bm:${r.url}#${id}:${r.id}`, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon-128.png'), title: BetterMoodleNames.say(r.title), message: BetterMoodleNames.say(r.text) || ' ', ...(r.from && { contextMessage: r.from }) });
    }
  }
  await chrome.storage.local.set({ bm_reminders: all });
  await planReminders(all);
}

// The browser may forget alarms when it is closed or when the extension is updated.
const resumeReminders = () => chrome.storage.local.get('bm_reminders').then(({ bm_reminders: all = {} }) => planReminders(all)).catch(() => {});
chrome.runtime.onStartup.addListener(resumeReminders);
chrome.runtime.onInstalled.addListener(resumeReminders);

// ---- First run ---------------------------------------------------------------------------------------
const openWelcome = () => chrome.tabs.create({ url: chrome.runtime.getURL('welcome/welcome.html') });
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  // It spoke only Hungarian before, so whoever used it then goes on in Hungarian. A new user's choice is
  // written down at once, even if it is 'auto': without it the next update would take them for an old one.
  if (['install', 'update'].includes(reason) && !(await chrome.storage.local.get('language')).language) {
    await chrome.storage.local.set({ language: reason === 'install' ? 'auto' : 'hu' });
  }
  if (reason === 'install') await openWelcome();
});


function openNotification(notification) {
  const url = /^bm:(https?:\/\/[^#]+)/.exec(notification)?.[1];
  if (url) chrome.tabs.create({ url });
  chrome.notifications.clear(notification);
}
// The permission is optional: the user gives it in the settings, maybe while this script is running.
const listenToNotifications = () => {
  if (chrome.notifications && !chrome.notifications.onClicked.hasListener(openNotification)) chrome.notifications.onClicked.addListener(openNotification);
};
listenToNotifications();
chrome.permissions.onAdded.addListener(listenToNotifications);
chrome.alarms.onAlarm.addListener((alarm) => { if (alarm.name === 'reminders') showReminders(); });

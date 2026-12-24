// ==========================================================================
// BetterMoodle - Background Service Worker
// ==========================================================================

// Stream links work for a few hours; older ones are fetched again by reloading the player.
const STREAMS_MAX_AGE = 3 * 60 * 60 * 1000;
const DRIVE_ID = /^[\w-]{15,100}$/;

/** True if the owner allows downloading, so the original file is available. */
async function canDownloadOriginal(url) {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 8000);
  try {
    const response = await fetch(url, { credentials: 'include', signal: abort.signal });
    return response.ok && /attachment/i.test(response.headers.get('content-disposition') || '');
  } catch (_) {
    return false;
  } finally {
    clearTimeout(timer);
    abort.abort(); // only the headers were needed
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
    if (await canDownloadOriginal(url)) {
      await chrome.downloads.download({ url });
      return { ok: true, original: true };
    }
  }
  const key = `drive:${id}`;
  const video = (await chrome.storage.session.get(key))[key];
  if (!video || Date.now() - video.at > STREAMS_MAX_AGE) return { ok: false, needsPlayer: true };
  await openDownloadWindow(id, String(title || '').slice(0, 200));
  return { ok: true };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // From content/drive-relay.js, inside an embedded Drive player
  if (message?.type === 'DRIVE_STREAMS') {
    if (String(sender?.url).startsWith('https://drive.google.com/') && DRIVE_ID.test(message.id)) {
      const { id, title, streams } = message;
      chrome.storage.session.set({ [`drive:${id}`]: { title: String(title), streams, at: Date.now() } });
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
          filename: message.filename || undefined,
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

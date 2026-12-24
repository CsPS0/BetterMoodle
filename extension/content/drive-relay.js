// ==========================================================================
// BetterMoodle - Google Drive player, extension side
// ==========================================================================
// Hands the stream list from drive-player.js to the background, which keeps it for this session.

(() => {
  'use strict';

  if (window === window.top) return;

  window.addEventListener('message', (event) => {
    if (event.source !== window || event.data?.source !== 'bettermoodle-drive') return;
    try {
      const answer = JSON.parse(event.data.answer);
      const streams = answer.mediaStreamingData?.formatStreamingData;
      if (streams) {
        chrome.runtime.sendMessage({
          type: 'DRIVE_STREAMS',
          id: event.data.id,
          title: answer.mediaMetadata?.title || '',
          streams
        }).catch(() => {});
      }
    } catch (_) {}
  });
})();

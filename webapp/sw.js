// BetterMoodle web app service worker: the files of the app itself, for the times without a connection.
//
// - Only same-origin GET requests are handled. Moodle lives on another origin, so API calls, uploads
//   and file downloads (all of which carry the token) never get here: the browser handles them.
// - One copy is one version. Files of two versions do not fit together, so all of them are fetched when
//   this file is installed, and nothing changes in the copy after that. `node scripts/covers.mjs` writes
//   a mark of all files into CACHE: every change of the app changes this file too, and brings a new copy.
// - Network first, the copy as fallback, so that a new version is there on the next visit. The browser's
//   own cache is not asked: GitHub Pages lets it keep every file for ten minutes, each from another moment.
//   A page that takes too long is started from the copy, and then all of its files come from there.
'use strict';

const CACHE = 'bettermoodle-shell-dc15d1af';
const PATIENCE = 3000; // how long the network may take, in milliseconds, when the page is in the copy
const FRESH = { cache: 'no-cache' }; // ask whether it is still the same
const SHELL = [
  './',
  './index.html',
  './app.css',
  './gabarito.woff2',
  './manifest.webmanifest',
  './js/i18n.js',
  './js/words.js',
  './js/dates.js',
  './js/site.js',
  './js/api.js',
  './js/keep.js',
  './js/tasks.js',
  './js/rich.js',
  './js/covers.js',
  './js/cover-sets.js',
  './js/themes.js',
  './js/names.js',
  './js/report.js',
  './js/look.js',
  './js/notices.js',
  './js/ui.js',
  './js/edit.js',
  './js/app.js',
  './js/parts.js',
  './js/dialogs.js',
  './js/pages/signin.js',
  './js/pages/calendar.js',
  './js/pages/start.js',
  './js/pages/courses.js',
  './js/pages/tasks.js',
  './js/pages/course.js',
  './js/pages/assign.js',
  './js/pages/page.js',
  './js/pages/forum.js',
  './js/pages/video.js',
  './js/pages/grades.js',
  './js/pages/notices.js',
  './js/pages/profile.js',
  './icons/logo.svg',
  './icons/logo-light.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png'
];

/** All files, or none when one of them cannot be had. */
const fill = async () => (await caches.open(CACHE)).addAll(SHELL.map((file) => new Request(file, FRESH)));

/** What is kept for a request. Every page is the same one. */
async function kept(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match(request, { ignoreSearch: true })) || (request.mode === 'navigate' ? cache.match('./index.html') : undefined);
}

self.addEventListener('install', (event) => {
  event.waitUntil(fill().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('bettermoodle-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.searchParams.has('token') || url.searchParams.has('wstoken')) return;
  const reply = answer(event);
  event.respondWith(reply);
  // Should the browser have thrown the copy away, this file alone would never bring it again.
  if (request.mode === 'navigate') event.waitUntil(reply.then(() => kept(request)).then((copy) => copy || fill()).catch(() => {}));
});

const fromCopy = new Set(); // the pages that were started without the network

async function answer({ request, clientId, resultingClientId }) {
  const isPage = request.mode === 'navigate';
  if (!isPage && fromCopy.has(clientId)) {
    const copy = await kept(request);
    if (copy) return copy;
  }

  // Not every browser lets the request for a page be changed, so it is asked for by its address.
  const network = fetch(isPage ? request.url : request, FRESH);
  const inTime = isPage ? Promise.race([network, new Promise((resolve) => setTimeout(resolve, PATIENCE))]) : network;
  const response = await inTime.catch(() => null);
  if (response) return response;
  const copy = await kept(request);
  if (!copy) return network.catch(() => Response.error());
  network.catch(() => {});
  if (isPage && resultingClientId) fromCopy.add(resultingClientId);
  return copy;
}

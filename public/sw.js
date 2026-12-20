// Service worker of the web app: keeps a copy of the app's files so it opens without network
// after the first visit. Data never passes through here (it lives in IndexedDB).
//  - On install it saves every file listed in precache.json (written by scripts/web-precache.js,
//    which also puts the build id in CACHE below).
//  - Pages: network first, the saved copy when offline (every route is the same index.html).
//  - Files under /_expo/static/ have a hash in their name and never change: saved copy first.
//  - Anything else from this site: network first, the saved copy when offline.
//  - A new version waits until every window of the app is closed before it takes over: an open
//    page of the old version still needs the old files, which the new version deletes.
const CACHE = 'treino-files';

async function saveAppFiles() {
  let urls = ['/', '/manifest.json'];
  try {
    const response = await fetch('/precache.json', { cache: 'no-store' });
    if (response.ok) urls = await response.json();
  } catch {
    // No list (e.g. not built with the script): files are saved as they are used.
  }
  await (await caches.open(CACHE)).addAll(urls);
}

self.addEventListener('install', (event) => {
  event.waitUntil(saveAppFiles());
});

// Drops the files of older versions (no page of theirs is open any more).
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)))),
  );
});

async function networkFirst(request, fallbackUrl) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) cache.put(fallbackUrl ?? request, response.clone());
    return response;
  } catch (error) {
    const saved = await cache.match(fallbackUrl ?? request);
    if (saved) return saved;
    throw error;
  }
}

async function savedFirst(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(networkFirst(request, '/'));
  else if (url.pathname.startsWith('/_expo/static/')) event.respondWith(savedFirst(request));
  else event.respondWith(networkFirst(request));
});

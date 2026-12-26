// Service worker of the web app: keeps a copy of the app's files so it opens without network
// after the first visit. Data never passes through here (it lives in IndexedDB).
//  - On install it saves every file listed in precache.json (written by scripts/web-precache.js,
//    which also puts the build id in CACHE below).
//  - Pages: network first, the saved copy when offline (every route is the same index.html).
//  - Files under /_expo/static/ have a hash in their name and never change: saved copy first.
//  - The exercise photos (16 MB) are not part of the install: when the page asks, they are saved a
//    few at a time in a cache of their own, which new versions keep. Their names have a hash too.
//  - Anything else from this site: network first, the saved copy when offline.
//  - A new version waits until every window of the app is closed before it takes over: an open
//    page of the old version still needs the old files, which the new version deletes.
const CACHE = 'treino-files';
const PHOTO_CACHE = 'treino-photos';
const PHOTO_FOLDER = '/assets/assets/photos/'; // also in scripts/web-precache.js
const PHOTOS_AT_ONCE = 4;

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
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE && key !== PHOTO_CACHE).map((key) => caches.delete(key)))),
  );
});

let savingPhotos = null;

self.addEventListener('message', (event) => {
  if (event.data !== 'save-photos') return;
  savingPhotos ??= savePhotos()
    .catch(() => undefined) // no network, or no list: the next time the app opens it tries again
    .finally(() => (savingPhotos = null));
  event.waitUntil(savingPhotos);
});

/** Saves the photos that are missing and drops the ones the app no longer has. */
async function savePhotos() {
  const list = await (await fetch('/photos.json', { cache: 'no-store' })).json(); // written by scripts/web-precache.js
  const urls = list.map((path) => new URL(path, self.location.origin).href);
  const cache = await caches.open(PHOTO_CACHE);
  const saved = (await cache.keys()).map((request) => request.url);
  await Promise.all(saved.filter((url) => !urls.includes(url)).map((url) => cache.delete(url)));

  const missing = urls.filter((url) => !saved.includes(url));
  const saveNext = async () => {
    while (missing.length > 0) await fetchPhoto(missing.shift()).catch(() => undefined);
  };
  await Promise.all(Array.from({ length: PHOTOS_AT_ONCE }, saveNext));
}

async function fetchPhoto(request) {
  const response = await fetch(request);
  // A photo that no longer exists is answered with the app's page (vercel.json): not to be saved.
  const isPhoto = response.ok && (response.headers.get('content-type') ?? '').startsWith('image/');
  if (isPhoto) await (await caches.open(PHOTO_CACHE)).put(request, response.clone());
  return response;
}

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

async function savedPhotoFirst(request) {
  return (await (await caches.open(PHOTO_CACHE)).match(request)) ?? fetchPhoto(request);
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') event.respondWith(networkFirst(request, '/'));
  else if (url.pathname.startsWith('/_expo/static/')) event.respondWith(savedFirst(request));
  else if (url.pathname.startsWith(PHOTO_FOLDER)) event.respondWith(savedPhotoFirst(request));
  else event.respondWith(networkFirst(request));
});

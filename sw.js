/* Service worker — offline app shell.
 *
 * The dashboard already survived a dead network in one respect: activity data is
 * mirrored into localStorage, so a failed fetch still had something to render. What
 * it could not survive was the *page* being unavailable — open it on a train and you
 * got the browser's offline error, cached data and all. This closes that gap.
 *
 * Three strategies, by what the request is:
 *
 *   app shell (this origin)  network-first, cache fallback. The dashboard is one
 *                            big HTML file that changes on every deploy, so a stale
 *                            copy must never win while the network is up.
 *   gear pictures            stale-while-revalidate, as they can change under one name.
 *   icons / manifest         cache-first. Content-addressed in practice; refetching
 *                            them costs more than it can possibly gain.
 *   CDN libraries            stale-while-revalidate. Chart.js and Leaflet are pinned
 *                            to exact versions, so the cached copy is always correct,
 *                            and having them offline is what makes the shell useful
 *                            rather than merely present.
 *
 * The Worker API is deliberately NOT cached here. Activity data has its own cache in
 * localStorage with its own freshness rules, and a second, invisible copy at the
 * network layer would make "why am I seeing yesterday's numbers" unanswerable.
 *
 * Bump CACHE_VERSION when the shell list changes; activate() drops every older cache.
 */
// v5: gear pictures refresh themselves in the background instead of being kept for good.
// v4: review.js (the Year in Review tab) joins the shell, so it opens offline too.
// v3: calc.js is requested with a content stamp (calc.js?v=…), and the shell's offline
// fallback matches it ignoring the query. v2: the app icons changed (the Signal mark).
const CACHE_VERSION = 'v5';
const SHELL_CACHE = `fitness-shell-${CACHE_VERSION}`;
const ASSET_CACHE = `fitness-assets-${CACHE_VERSION}`;
const LIB_CACHE = `fitness-libs-${CACHE_VERSION}`;
const ALL_CACHES = [SHELL_CACHE, ASSET_CACHE, LIB_CACHE];

const SHELL = ['/', '/index.html', '/calc.js', '/review.js'];
const ASSETS = [
  '/manifest.webmanifest',
  '/icons/icon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

const LIB_HOSTS = ['cdnjs.cloudflare.com', 'unpkg.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    // addAll is all-or-nothing; one 404 in the asset list would leave the whole
    // install failed and the worker permanently stuck, so each is added on its own.
    const shell = await caches.open(SHELL_CACHE);
    await Promise.all(SHELL.map((u) => shell.add(u).catch(() => {})));
    const assets = await caches.open(ASSET_CACHE);
    await Promise.all(ASSETS.map((u) => assets.add(u).catch(() => {})));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((n) => n.startsWith('fitness-') && !ALL_CACHES.includes(n))
      .map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

// The page asks for this after a user-visible action, so the swap is never a
// surprise mid-session.
self.addEventListener('message', (event) => {
  if (event.data === 'skip-waiting') self.skipWaiting();
});

function isShellRequest(url, request) {
  if (url.origin !== self.location.origin) return false;
  return request.mode === 'navigate' || SHELL.includes(url.pathname);
}

async function networkFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(request);
    if (res && res.ok) {
      cache.put(request, res.clone());
      // A stamped script (calc.js?v=…) gets a new URL every time it changes; the
      // copies under the old stamps are dead weight, so they go as the new one lands.
      cache.keys(request, { ignoreSearch: true }).then((keys) =>
        Promise.all(keys.filter((k) => k.url !== request.url).map((k) => cache.delete(k)))
      ).catch(() => {});
    }
    return res;
  } catch (err) {
    // Offline, whichever stamp of a script is cached is the best there is, so the
    // match ignores the query; only a navigation may fall back to the cached page.
    const hit = await cache.match(request, { ignoreSearch: true })
      || (request.mode === 'navigate' ? await cache.match('/index.html') : null);
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res && res.ok) cache.put(request, res.clone());
  return res;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(request);
  const fetching = fetch(request).then((res) => {
    // Opaque cross-origin responses still serve fine from cache; ok is false for
    // them, so status 0 is treated as cacheable rather than discarded.
    if (res && (res.ok || res.type === 'opaque')) cache.put(request, res.clone());
    return res;
  }).catch(() => null);

  // A cached copy answers immediately and the refetch carries on behind it.
  if (hit) return hit;

  // Nothing cached, so the network is the only answer. `fetching` swallows its own
  // rejection to keep the background refresh quiet, which means it resolves to null
  // on failure — and returning that null to respondWith() fails the request with a
  // TypeError instead of a network error. The page then sees a script or stylesheet
  // that "loaded" as nothing, which is materially harder to diagnose than an
  // ordinary offline error. Rethrow so the failure looks exactly as it would if
  // this worker were not installed at all.
  const res = await fetching;
  if (res) return res;
  throw new Error('Not cached and the network is unavailable: ' + request.url);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try { url = new URL(request.url); } catch (e) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // Activity and Zwift data belong to localStorage, not to this layer; health data
  // is never stored on the device at all.
  if (/\/(activities|zwift-routes|sync-training-log|backfill-prs|prefs|refresh-status|health)\b/.test(url.pathname)) return;
  // Map tiles are numerous, large and change rarely — but caching them silently
  // would grow without bound, so they are left to the browser's own HTTP cache.
  if (/tile\.openstreetmap\.org$/.test(url.hostname)) return;

  if (isShellRequest(url, request)) {
    event.respondWith(networkFirst(request, SHELL_CACHE));
    return;
  }
  // A gear picture keeps its filename when it is replaced, so the held copy is shown at
  // once and refreshed behind it.
  if (url.origin === self.location.origin && url.pathname.startsWith('/gear-images/')) {
    event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
    return;
  }
  if (url.origin === self.location.origin) {
    event.respondWith(cacheFirst(request, ASSET_CACHE));
    return;
  }
  if (LIB_HOSTS.includes(url.hostname)) {
    event.respondWith(staleWhileRevalidate(request, LIB_CACHE));
  }
});

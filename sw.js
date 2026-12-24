/* Instant tab navigation: cache-first for pages and assets, refresh in the background. */
const CACHE = 'hub-shell-v280';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];
const TABS = ['/dash.html', '/library.html', '/publish.html', '/social.html', '/platform-center.html', '/more.html'];
const ASSETS = ['/assets/hub.css', '/assets/hub.js', '/fonts.css', '/design.css'];
const PRECACHE = SHELL.concat(TABS, ASSETS);

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => Promise.all(PRECACHE.map((u) =>
      fetch(new Request(u, { cache: 'reload' })).then((r) => { if (r && r.ok) return c.put(u, r); }).catch(() => {})
    ))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function put(req, res) {
  if (!res || !res.ok) return;
  const ct = (res.headers.get('content-type') || '').toLowerCase();
  if (!/text\/html|text\/css|javascript|json|webmanifest/.test(ct)) return;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
}

function refresh(req) {
  fetch(req).then((res) => put(req, res)).catch(() => {});
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  if (url.pathname === '/sw.js' || url.pathname.startsWith('/api/') || /data\.json|library\.json/.test(url.pathname)) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) { refresh(req); return hit; }
      return fetch(req).then((res) => { put(req, res); return res; })
        .catch(() => caches.match('/index.html', { ignoreSearch: true }));
    })
  );
});

/*
 * Service worker hry: díky němu jde Guild Master nainstalovat jako aplikace
 * a spustit i bez připojení. Šablonu doplní při sestavení plugin ve
 * vite.config.ts (seznam souborů a verzi), v režimu vývoje se nepoužívá.
 *
 * - Celá hra (HTML, skripty, styly, ikony) se uloží předem při instalaci.
 * - Stránka se načítá z uložené verze, takže skripty vždy patří k sobě;
 *   nová verze se stáhne na pozadí a hra nabídne „Aktualizovat“.
 * - Písma z Google Fonts se ukládají po prvním načtení.
 */
const VERSION = '__CACHE_VERSION__';
const PRECACHE_FILES = __PRECACHE_FILES__;

const PREFIX = 'guild-master-';
const PRECACHE = `${PREFIX}precache-${VERSION}`;
const RUNTIME = `${PREFIX}runtime-${VERSION}`;
const FONTS = `${PREFIX}fonts`;

const toUrl = path => new URL(path, self.location.href).href;
const APP_SHELL = toUrl('./');
const PRECACHE_URLS = PRECACHE_FILES.map(toUrl);

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(PRECACHE).then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, { cache: 'reload' }))))
  );
  // Nová verze čeká, až hráč klikne na „Aktualizovat“ (nebo zavře všechny karty).
});

self.addEventListener('message', event => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PRECACHE, RUNTIME, FONTS]);
      const keys = await caches.keys();
      await Promise.all(keys.filter(key => key.startsWith(PREFIX) && !keep.has(key)).map(key => caches.delete(key)));
      await self.clients.claim();
    })()
  );
});

async function fromCache(request, cacheName) {
  const cache = await caches.open(cacheName);
  return cache.match(request);
}

async function cacheFirst(event, cacheName) {
  const cached = (await caches.match(event.request)) || undefined;
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) {
    const copy = response.clone();
    event.waitUntil(caches.open(cacheName).then(cache => cache.put(event.request, copy)));
  }
  return response;
}

async function staleWhileRevalidate(event, cacheName) {
  const cached = await fromCache(event.request, cacheName);
  const network = fetch(event.request)
    .then(response => {
      if (response.ok) {
        const copy = response.clone();
        return caches.open(cacheName).then(cache => cache.put(event.request, copy)).then(() => response);
      }
      return response;
    })
    .catch(() => undefined);
  event.waitUntil(network);
  return cached || (await network) || Response.error();
}

async function navigate(event) {
  const url = new URL(event.request.url);
  const isShell = url.href.split('#')[0].split('?')[0] === APP_SHELL || url.pathname.endsWith('/index.html');
  if (isShell) {
    const shell = await fromCache(APP_SHELL, PRECACHE);
    if (shell) return shell;
  }
  try {
    return await fetch(event.request);
  } catch (error) {
    const shell = await fromCache(APP_SHELL, PRECACHE);
    if (shell) return shell;
    throw error;
  }
}

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (url.origin === 'https://fonts.gstatic.com') {
    event.respondWith(cacheFirst(event, FONTS));
    return;
  }
  if (url.origin === 'https://fonts.googleapis.com') {
    event.respondWith(staleWhileRevalidate(event, FONTS));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(navigate(event));
    return;
  }
  event.respondWith(cacheFirst(event, RUNTIME));
});

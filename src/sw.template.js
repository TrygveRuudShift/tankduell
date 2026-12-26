/* Service worker. Keeps the game playable without a connection once it has been opened. Filled in by vite.config.ts. */
const VERSION = __VERSION__, FILES = __FILES__, SHELL = 'tankduell-shell-' + VERSION, ART = 'tankduell-art-1';

self.addEventListener('install', e => {
  // The page and its code have to be there. Pictures are nice to have, so a failed one does not stop the install.
  e.waitUntil((async () => {
    const c = await caches.open(SHELL);
    await c.addAll(['/', ...FILES.filter(f => !f.startsWith('/art/')).map(f => new Request(f, { cache: 'reload' }))]);
    const a = await caches.open(ART);
    await Promise.all(FILES.filter(f => f.startsWith('/art/')).map(async f => { if (!(await a.match(f))) await a.add(f).catch(() => {}); }));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('tankduell-') && k !== SHELL && k !== ART) await caches.delete(k);
    await self.clients.claim();
  })());
});

const wait = ms => new Promise(r => setTimeout(r, ms));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Firebase's own paths, Wi-Fi rooms and the old game look after themselves.
  if (e.request.method !== 'GET' || u.origin !== location.origin || /^\/(__|lan|classic|sw\.js)/.test(u.pathname)) return;
  if (e.request.mode === 'navigate') {
    // Fresh page when the network answers quickly, otherwise the one we have.
    e.respondWith((async () => {
      const old = await caches.match('/', { cacheName: SHELL }), net = fetch(e.request).catch(() => null), r = await Promise.race([net, wait(old ? 3500 : 60000)]);
      return r && r.ok ? r : old || (await net) || Response.error();
    })());
    return;
  }
  if (u.pathname.startsWith('/art/')) {
    // Show the saved picture at once and refresh it for next time.
    e.respondWith((async () => {
      const c = await caches.open(ART), old = await c.match(u.pathname), net = fetch(e.request).then(r => { if (r.ok) c.put(u.pathname, r.clone()); return r; });
      if (old) { net.catch(() => {}); return old; }
      return net;
    })());
    return;
  }
  // Built files never change under the same name, so one we have is as good as new.
  e.respondWith((async () => {
    const old = await caches.match(u.pathname, { cacheName: SHELL });
    if (old) return old;
    const r = await fetch(e.request);
    if (r.ok && r.status === 200 && u.pathname.startsWith('/assets/')) { const c = await caches.open(SHELL); c.put(u.pathname, r.clone()).catch(() => {}); }
    return r;
  })());
});

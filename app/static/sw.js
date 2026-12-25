// Tiene una copia della sola interfaccia. I dati personali (/api) non vengono mai salvati qui.
const CACHE = "agenda-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const shell = url.pathname === "/" || url.pathname.startsWith("/static/");
  if (e.request.method !== "GET" || url.origin !== location.origin || !shell) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok && !url.search) await cache.put(e.request, res.clone());
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

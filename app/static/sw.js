// Tiene una copia della sola interfaccia. I dati personali (/api) non vengono mai salvati qui.
const CACHE = "agenda-v2";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
  await self.clients.claim();
})()));

/** Toglie i file delle versioni precedenti: /static/<versione>/file */
async function prune(cache, path) {
  const version = path.split("/")[2];
  for (const req of await cache.keys()) {
    const old = new URL(req.url).pathname.split("/");
    if (old[1] === "static" && old[2] !== version) await cache.delete(req);
  }
}
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  const shell = url.pathname === "/" || url.pathname.startsWith("/static/");
  if (e.request.method !== "GET" || url.origin !== location.origin || !shell) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(e.request);
      if (res.ok && !url.search) {
        await cache.put(e.request, res.clone());
        if (url.pathname.endsWith("/app.js")) await prune(cache, url.pathname);
      }
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});

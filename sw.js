// Offline-first service worker. Bump CACHE_VERSION after every content/app change.
const CACHE_VERSION = "v1rev-2026-12-03g";
const ASSETS = [
  "./", "index.html", "style.css", "app.js", "manifest.webmanifest",
  "vendor/marked.min.js", "data/content.js", "data/study.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];
self.addEventListener("install", (e) => {
  // cache: "reload" bypasses the browser's HTTP cache (Pages sends max-age=600),
  // otherwise a new version can be saved with stale files mixed in.
  e.waitUntil(caches.open(CACHE_VERSION)
    .then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: "reload" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE_VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// cache-first, fall back to network, then to the app shell
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request).then((res) => {
      if (res.ok && new URL(e.request.url).origin === location.origin) {
        const copy = res.clone(); caches.open(CACHE_VERSION).then((c) => c.put(e.request, copy));
      }
      return res;
    }).catch(() => caches.match("index.html")))
  );
});

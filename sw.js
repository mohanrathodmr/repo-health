/* RepoHealth service worker — caches the app shell for offline/demo use.
   GitHub API responses are never cached: analysis data should be fresh. */
const CACHE = "repo-health-v4-motion";
const SHELL = [
  ".", "index.html", "manifest.json", "icon.svg",
  "assets/css/styles.css",
  "assets/js/app.js", "assets/js/core.js", "assets/js/api.js",
  "assets/js/store.js", "assets/js/charts.js", "assets/js/utils.js",
  "assets/js/motion.js", "assets/illustration.svg",
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.hostname === "api.github.com") return; // always live
  if (event.request.method !== "GET") return;
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request))
  );
});

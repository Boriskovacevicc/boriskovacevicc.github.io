const CACHE = "resolutions-2027-v10";
const ASSETS = [
  "./",
  "./index.html",
  "./app.css",
  "./app.js",
  "./cloud.js",
  "./fonts.css",
  "./fonts/baloo-2-600.woff2",
  "./fonts/baloo-2-800.woff2",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icons/favicon-32.png",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(event.request).then((hit) => {
      const fetched = fetch(event.request)
        .then((res) => {
          if (res && res.ok) cache.put(event.request, res.clone());
          return res;
        })
        .catch(() => hit || cache.match("./index.html"));
      return hit || fetched;
    })),
  );
});

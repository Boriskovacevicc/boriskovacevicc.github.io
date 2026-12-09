const CACHE = "tennis-draft-v26";
const ASSETS = [
  "./",
  "./index.html",
  "./privacy.html",
  "./css/app.css",
  "./js/app.js",
  "./js/engine.js",
  "./js/storage.js",
  "./js/board.js",
  "./js/cloud.js",
  "./js/names.js",
  "./js/avatars.js",
  "./js/profile.js",
  "./js/achievements.js",
  "./assets/avatars/manifest.json",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./data/atp-players.json",
  "./data/wta-players.json",
  "./flags/4x3/cn.svg", "./flags/4x3/by.svg", "./flags/4x3/kz.svg", "./flags/4x3/tn.svg",
  "./flags/4x3/hu.svg", "./flags/4x3/pt.svg", "./flags/4x3/kr.svg", "./flags/4x3/nz.svg",
  "./flags/4x3/tr.svg", "./flags/4x3/tw.svg", "./flags/4x3/eg.svg", "./flags/4x3/il.svg",
  "./fonts/outfit-500.woff2",
  "./fonts/outfit-700.woff2",
  "./fonts/outfit-800.woff2",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable.png",
  "./flags/4x3/us.svg", "./flags/4x3/es.svg", "./flags/4x3/fr.svg", "./flags/4x3/au.svg",
  "./flags/4x3/se.svg", "./flags/4x3/ar.svg", "./flags/4x3/cz.svg", "./flags/4x3/de.svg",
  "./flags/4x3/ru.svg", "./flags/4x3/gb.svg", "./flags/4x3/it.svg", "./flags/4x3/hr.svg",
  "./flags/4x3/ch.svg", "./flags/4x3/za.svg", "./flags/4x3/rs.svg", "./flags/4x3/ec.svg",
  "./flags/4x3/pl.svg", "./flags/4x3/at.svg", "./flags/4x3/cl.svg", "./flags/4x3/ca.svg",
  "./flags/4x3/nl.svg", "./flags/4x3/br.svg", "./flags/4x3/ua.svg", "./flags/4x3/bg.svg",
  "./flags/4x3/be.svg", "./flags/4x3/gr.svg", "./flags/4x3/pe.svg", "./flags/4x3/ro.svg",
  "./flags/4x3/mx.svg", "./flags/4x3/in.svg", "./flags/4x3/sk.svg", "./flags/4x3/cy.svg",
  "./flags/4x3/th.svg", "./flags/4x3/jp.svg", "./flags/4x3/lv.svg", "./flags/4x3/no.svg",
  "./flags/4x3/dk.svg", "./flags/4x3/ge.svg", "./flags/4x3/su.svg", "./flags/4x3/yu.svg",
  "./flags/4x3/dd.svg",
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))),
    ),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    caches.match(event.request).then((hit) => {
      const fetched = fetch(event.request)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((cache) => cache.put(event.request, copy));
          }
          return res;
        })
        .catch(() => hit || caches.match("./index.html"));
      return hit || fetched;
    }),
  );
});

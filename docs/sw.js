// Service Worker von GymLog (wird von build.js erzeugt, nicht von Hand ändern)
// Speichert beim Installieren alle Dateien auf dem Gerät; danach lädt die App komplett ohne Internet.
const VERSION = "gymlog-78f4dae93717";
const DATEIEN = [
  "./",
  "./icons/icon-180.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png",
  "./index.html",
  "./lib/body-muscles.umd.min.js",
  "./lib/chart.umd.js",
  "./lib/inter/files/inter-latin-ext-opsz-normal.woff2",
  "./lib/inter/files/inter-latin-opsz-normal.woff2",
  "./lib/inter/inter.css",
  "./manifest.webmanifest"
];

// cache: "reload" holt jede Datei frisch vom Server (GitHub Pages erlaubt sonst 10 Minuten alte Kopien)
self.addEventListener("install", function (e) {
  const frisch = DATEIEN.map(function (d) { return new Request(d, { cache: "reload" }); });
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(frisch); }).then(function () { return self.skipWaiting(); }));
});

// eigene alte Versionen löschen und sofort übernehmen; Speicher anderer Apps unter derselben Adresse bleiben
const EIGENE = /^gymlog-[0-9a-f]{12}/;
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (namen) {
    return Promise.all(namen.filter(function (n) { return EIGENE.test(n) && n !== VERSION; }).map(function (n) { return caches.delete(n); }));
  }).then(function () { return self.clients.claim(); }));
});

// zuerst aus dem Speicher, sonst aus dem Netz; Seitenaufrufe bekommen immer index.html
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  const anfrage = e.request.mode === "navigate" ? "./index.html" : e.request;
  e.respondWith(caches.match(anfrage, { ignoreSearch: true }).then(function (treffer) { return treffer || fetch(e.request); }));
});

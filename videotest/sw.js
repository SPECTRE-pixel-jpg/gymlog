// Service Worker der Testseite: Seite zuerst aus dem Netz (sonst aus dem Speicher), Videos über sw-medien.js.
// Eigene Speichernamen, weil sich die Testseite die Adresse github.io mit GymLog teilt.
self.MEDIEN_NAME = "gymlog-videotest-medien";
importScripts("sw-medien.js");
const SEITE = "gymlog-videotest";

self.addEventListener("install", e => e.waitUntil(caches.open(SEITE).then(c => c.addAll(["./"])).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", e => {
  if (new URL(e.request.url).pathname.endsWith(".mp4")) e.respondWith(videoAntwort(e.request));
  else if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(async () => (await caches.open(SEITE)).match("./")));
});

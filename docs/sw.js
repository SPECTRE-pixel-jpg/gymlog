// Service Worker von GymLog (wird von build.js erzeugt, nicht von Hand ändern)
// Speichert beim Installieren alle Dateien auf dem Gerät; danach lädt die App komplett ohne Internet.
const VERSION = "gymlog-9f1c5eced2e7";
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
  "./manifest.webmanifest",
  "./uebungen/beinbeuger-73c4b6ce.webp",
  "./uebungen/beinstrecker-04bde799.webp",
  "./uebungen/bizepscurls-a9fac440.webp",
  "./uebungen/breites-rudern-b6d64151.webp",
  "./uebungen/butterfly-8c3d6ddc.webp",
  "./uebungen/face-pulls-1821cf5f.webp",
  "./uebungen/hammer-curls-fef808d7.webp",
  "./uebungen/kabel-crunches-05328c36.webp",
  "./uebungen/kabel-curls-4d86fdc5.webp",
  "./uebungen/katana-extensions-1a8ee3c1.webp",
  "./uebungen/kh-schulterdruecken-078072c3.webp",
  "./uebungen/klimmzuege-52b9ad7a.webp",
  "./uebungen/kniebeugen-cee74c32.webp",
  "./uebungen/latzug-325fd329.webp",
  "./uebungen/rumaenisches-kh-4f7ab882.webp",
  "./uebungen/schraegbank-3bf0777d.webp",
  "./uebungen/seitheben-682eed0e.webp",
  "./uebungen/trizepsdruecken-c17ad9d8.webp"
];
const VIDEOS = [
  "./uebungen/beinbeuger-703536e9.mp4",
  "./uebungen/beinstrecker-adced0c1.mp4",
  "./uebungen/bizepscurls-4d9a0398.mp4",
  "./uebungen/breites-rudern-215e6b45.mp4",
  "./uebungen/butterfly-66ff9172.mp4",
  "./uebungen/face-pulls-454cfbb3.mp4",
  "./uebungen/hammer-curls-49d42e12.mp4",
  "./uebungen/kabel-crunches-7ebc5667.mp4",
  "./uebungen/kabel-curls-e36bdf58.mp4",
  "./uebungen/katana-extensions-45523f9c.mp4",
  "./uebungen/kh-schulterdruecken-93dd45ee.mp4",
  "./uebungen/klimmzuege-66b659f5.mp4",
  "./uebungen/kniebeugen-16567fb1.mp4",
  "./uebungen/latzug-9a5f7043.mp4",
  "./uebungen/rumaenisches-kh-39a3967e.mp4",
  "./uebungen/schraegbank-b15f2ff2.mp4",
  "./uebungen/seitheben-34bfe44b.mp4",
  "./uebungen/trizepsdruecken-2a1b2cac.mp4"
];

// Übungsvideos im Service Worker: einmal ganz holen, speichern und danach stückweise ausliefern.
// Safari fragt Videos nur in Stücken an (Range) und spielt sie ohne passende Teilantwort (206) nicht ab.
// build.js setzt diese Datei in docs/sw.js ein; die Testseite videotest/ lädt sie direkt.
const MEDIEN_SPEICHER = self.MEDIEN_NAME || "gymlog-medien";
const holtGerade = new Map();   // Adresse -> laufender Abruf, damit dasselbe Video nie doppelt geladen wird

// Adresse ohne ?… und #…
const videoAdresse = adresse => { const u = new URL(adresse); return u.origin + u.pathname; };

// Holt das ganze Video vom Server und speichert es. Erst wenn alles da ist, wird gespeichert: nie ein halbes Video.
async function ladeVideo(adresse) {
  const antwort = await fetch(adresse, { cache: "no-store" });
  if (antwort.status !== 200) return antwort;
  const inhalt = await antwort.blob();
  const ganz = () => new Response(inhalt, { headers: { "Content-Type": "video/mp4", "Content-Length": String(inhalt.size) } });
  try { await (await caches.open(MEDIEN_SPEICHER)).put(adresse, ganz()); } catch (e) { /* Speicher voll: läuft trotzdem, nur nicht offline */ }
  return ganz();
}

// Schneidet das angefragte Stück aus dem Video (bereich wie "bytes=0-1", "bytes=100-" oder "bytes=-50")
async function videoStueck(antwort, bereich) {
  const [, von, bis] = bereich.match(/^bytes=(\d*)-(\d*)$/) || [];
  if (!von && !bis) return antwort;   // unbekannte Schreibweise: das ganze Video
  const inhalt = await antwort.blob();
  const n = inhalt.size;
  const start = von ? Number(von) : Math.max(0, n - Number(bis));
  const ende = von && bis ? Math.min(Number(bis), n - 1) : n - 1;
  if (start > ende) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${n}` } });
  return new Response(inhalt.slice(start, ende + 1), { status: 206, headers: {
    "Content-Type": "video/mp4", "Content-Length": String(ende - start + 1), "Content-Range": `bytes ${start}-${ende}/${n}`, "Accept-Ranges": "bytes"
  } });
}

// Antwort auf eine Videoanfrage: aus dem Speicher, sonst aus dem Netz
async function videoAntwort(anfrage) {
  const adresse = videoAdresse(anfrage.url);
  let antwort = await caches.open(MEDIEN_SPEICHER).then(s => s.match(adresse)).catch(() => undefined);
  if (!antwort) {
    if (!holtGerade.has(adresse)) holtGerade.set(adresse, ladeVideo(adresse).finally(() => holtGerade.delete(adresse)));
    antwort = (await holtGerade.get(adresse)).clone();
  }
  const bereich = anfrage.headers.get("Range");
  return bereich && antwort.status === 200 ? videoStueck(antwort, bereich) : antwort;
}

// Löscht gespeicherte Videos, die nicht mehr in der Liste stehen (Adressen wie "./uebungen/latzug-1a2b3c4d.mp4")
async function raeumeMedienAuf(liste) {
  const bleibt = new Set(liste.map(d => new URL(d, self.location.href).href));
  const speicher = await caches.open(MEDIEN_SPEICHER);
  await Promise.all((await speicher.keys()).filter(a => !bleibt.has(a.url)).map(a => speicher.delete(a)));
}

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
  }).then(function () { return raeumeMedienAuf(VIDEOS); }).catch(function () {}).then(function () { return self.clients.claim(); }));
});

// zuerst aus dem Speicher, sonst aus dem Netz; Seitenaufrufe bekommen immer index.html
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== self.location.origin) return;
  if (/\/uebungen\/[^/]+\.mp4$/.test(new URL(e.request.url).pathname)) { e.respondWith(videoAntwort(e.request)); return; }
  const anfrage = e.request.mode === "navigate" ? "./index.html" : e.request;
  e.respondWith(caches.match(anfrage, { ignoreSearch: true }).then(function (treffer) { return treffer || fetch(e.request); }));
});

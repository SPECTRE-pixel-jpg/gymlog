// Service Worker von GymLog (wird von build.js erzeugt, nicht von Hand ändern)
// Speichert beim Installieren alle Dateien auf dem Gerät; danach lädt die App komplett ohne Internet.
const VERSION = "gymlog-f9211a85d0b9";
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
  "./uebungen/abduktoren-ece1df8a.webp",
  "./uebungen/adduktoren-c78f1a43.webp",
  "./uebungen/arnold-press-4b169694.webp",
  "./uebungen/aufrechtes-rudern-5b4f32b9.webp",
  "./uebungen/aufrechtes-rudern-kabel-08343628.webp",
  "./uebungen/aufrechtes-rudern-kh-3ec121ed.webp",
  "./uebungen/ausfallschritte-1fc4b887.webp",
  "./uebungen/ausfallschritte-lh-03cd19b2.webp",
  "./uebungen/bank-dips-b93a9e07.webp",
  "./uebungen/bankdruecken-370855e8.webp",
  "./uebungen/bankdruecken-multipresse-97a03e78.webp",
  "./uebungen/beinbeuger-73c4b6ce.webp",
  "./uebungen/beinbeuger-liegend-6c1dc2d5.webp",
  "./uebungen/beinheben-0374729d.webp",
  "./uebungen/beinheben-liegend-29b22407.webp",
  "./uebungen/beinpresse-4a521933.webp",
  "./uebungen/beinstrecker-04bde799.webp",
  "./uebungen/bizepscurls-a9fac440.webp",
  "./uebungen/bizepsmaschine-fa72b896.webp",
  "./uebungen/breites-rudern-b6d64151.webp",
  "./uebungen/brustpresse-1d0079f3.webp",
  "./uebungen/bulgarian-split-2e469b9f.webp",
  "./uebungen/bulgarian-split-lh-0335670d.webp",
  "./uebungen/butterfly-8c3d6ddc.webp",
  "./uebungen/chin-ups-cec4260d.webp",
  "./uebungen/crunches-2c68d078.webp",
  "./uebungen/dips-a9b82065.webp",
  "./uebungen/enge-liegestuetze-d116573f.webp",
  "./uebungen/enges-bankdruecken-58f53057.webp",
  "./uebungen/enges-bankdruecken-multipresse-70d3a278.webp",
  "./uebungen/face-pulls-1821cf5f.webp",
  "./uebungen/farmers-walk-a86a4bfa.webp",
  "./uebungen/fliegende-940ec47a.webp",
  "./uebungen/french-press-748fe3b3.webp",
  "./uebungen/french-press-kh-e5bbd500.webp",
  "./uebungen/frontheben-593b2113.webp",
  "./uebungen/frontheben-kabel-4785e1ae.webp",
  "./uebungen/frontheben-lh-341623f8.webp",
  "./uebungen/frontkniebeugen-866fde6b.webp",
  "./uebungen/glute-bridge-ef34285d.webp",
  "./uebungen/glute-bridge-lh-1221b2dd.webp",
  "./uebungen/goblet-squats-69345a6f.webp",
  "./uebungen/good-mornings-1b78c1e5.webp",
  "./uebungen/hammer-curls-fef808d7.webp",
  "./uebungen/hammer-curls-kabel-1f44ae65.webp",
  "./uebungen/hipthrust-4fa1e13e.webp",
  "./uebungen/hipthrust-maschine-2dd69e78.webp",
  "./uebungen/hyperextensions-a517bea2.webp",
  "./uebungen/kabel-crunches-05328c36.webp",
  "./uebungen/kabel-curls-4d86fdc5.webp",
  "./uebungen/kabel-curls-einarmig-0b9b13e2.webp",
  "./uebungen/kabel-kickback-dffcdc18.webp",
  "./uebungen/kabelzug-brust-d9bb617b.webp",
  "./uebungen/kabelzug-brust-oben-590885b5.webp",
  "./uebungen/kabelzug-brust-unten-4071af51.webp",
  "./uebungen/katana-extensions-1a8ee3c1.webp",
  "./uebungen/kh-bankdruecken-8ad093b9.webp",
  "./uebungen/kh-rudern-66297d18.webp",
  "./uebungen/kh-schulterdruecken-078072c3.webp",
  "./uebungen/kickbacks-99fa2142.webp",
  "./uebungen/klimmzuege-52b9ad7a.webp",
  "./uebungen/klimmzuege-neutral-1b1305b2.webp",
  "./uebungen/kniebeugen-cee74c32.webp",
  "./uebungen/kniebeugen-multipresse-ef1ce296.webp",
  "./uebungen/kniebeugen-ohne-gewicht-40d31523.webp",
  "./uebungen/knieheben-haengend-28ada4a5.webp",
  "./uebungen/konzentrations-curls-55cd5be9.webp",
  "./uebungen/kreuzheben-5ac86dd0.webp",
  "./uebungen/kreuzheben-gestreckt-66896396.webp",
  "./uebungen/kreuzheben-kh-af0e93ea.webp",
  "./uebungen/latzug-325fd329.webp",
  "./uebungen/latzug-eng-4d51f9bf.webp",
  "./uebungen/latzug-neutral-9b6ecb44.webp",
  "./uebungen/latzug-untergriff-a65d9753.webp",
  "./uebungen/lh-curls-0c5fd612.webp",
  "./uebungen/liegestuetze-c3933af1.webp",
  "./uebungen/muskel-bauch-8a5d6c76.webp",
  "./uebungen/muskel-biz-0f5aa042.webp",
  "./uebungen/muskel-brust-abd2d07c.webp",
  "./uebungen/muskel-dh-f4ecfe90.webp",
  "./uebungen/muskel-ds-34f3a9ad.webp",
  "./uebungen/muskel-dv-a24e67c4.webp",
  "./uebungen/muskel-glut-4f097ea6.webp",
  "./uebungen/muskel-ham-2d52afb6.webp",
  "./uebungen/muskel-lat-0ec5d5d9.webp",
  "./uebungen/muskel-quad-3632715e.webp",
  "./uebungen/muskel-ruecken-eb8e98d7.webp",
  "./uebungen/muskel-trap-8ae9178b.webp",
  "./uebungen/muskel-triz-f48d4291.webp",
  "./uebungen/muskel-ua-cd466ede.webp",
  "./uebungen/muskel-wade-29e7fc65.webp",
  "./uebungen/overhead-trizeps-f4668435.webp",
  "./uebungen/overhead-trizeps-kh-0d618816.webp",
  "./uebungen/overhead-trizeps-sz-e6bfe790.webp",
  "./uebungen/pendlay-rudern-517fb922.webp",
  "./uebungen/plank-660755f4.webp",
  "./uebungen/pullover-56ee2da6.webp",
  "./uebungen/rack-pulls-505873ec.webp",
  "./uebungen/rdl-kurzhantel-9a3f1b92.webp",
  "./uebungen/rdl-multipresse-a4cd4151.webp",
  "./uebungen/reverse-butterfly-3b009ee3.webp",
  "./uebungen/reverse-curls-11d1a6ef.webp",
  "./uebungen/reverse-curls-kh-0878c284.webp",
  "./uebungen/reverse-fly-672024f2.webp",
  "./uebungen/reverse-fly-kabel-64850334.webp",
  "./uebungen/rudern-eefa0568.webp",
  "./uebungen/rudern-kabel-260d450f.webp",
  "./uebungen/rudern-kabel-einarmig-7aed996b.webp",
  "./uebungen/rudern-maschine-0d7247f1.webp",
  "./uebungen/rudern-untergriff-df8142e8.webp",
  "./uebungen/rumaenisches-kh-4f7ab882.webp",
  "./uebungen/russian-twist-46264823.webp",
  "./uebungen/schraeg-fliegende-25aa9ae9.webp",
  "./uebungen/schraegbank-3bf0777d.webp",
  "./uebungen/schraegbank-curls-0123e26b.webp",
  "./uebungen/schraegbank-lh-4db5de96.webp",
  "./uebungen/schraegbank-multipresse-158baa0e.webp",
  "./uebungen/schulterdruecken-aac481a6.webp",
  "./uebungen/schulterdruecken-einarmig-bb89127a.webp",
  "./uebungen/schulterdruecken-multipresse-49449d01.webp",
  "./uebungen/schulterdruecken-sitzend-8db6724b.webp",
  "./uebungen/schulterpresse-399e139b.webp",
  "./uebungen/scott-curls-sz-6f71c73d.webp",
  "./uebungen/seitheben-682eed0e.webp",
  "./uebungen/seitheben-kabel-72f3b71d.webp",
  "./uebungen/seitheben-sitzend-dce535c1.webp",
  "./uebungen/seitstuetz-d1af8a20.webp",
  "./uebungen/shrugs-ba537746.webp",
  "./uebungen/shrugs-lh-ea0bdc51.webp",
  "./uebungen/sit-ups-1ab17374.webp",
  "./uebungen/sumo-kniebeugen-25560b49.webp",
  "./uebungen/sumo-kreuzheben-a64b8c03.webp",
  "./uebungen/sz-curls-8757aae1.webp",
  "./uebungen/tbar-rudern-ed4192ff.webp",
  "./uebungen/trizepsdruecken-c17ad9d8.webp",
  "./uebungen/trizepsdruecken-einarmig-9bf02fd6.webp",
  "./uebungen/trizepsdruecken-seil-4273ddd0.webp",
  "./uebungen/trizepsdruecken-untergriff-2f285fb7.webp",
  "./uebungen/ueberzuege-kh-f5364ff5.webp",
  "./uebungen/wadenheben-b68074bf.webp",
  "./uebungen/wadenheben-multipresse-2a0df440.webp",
  "./uebungen/wadenheben-sitzend-d8456326.webp",
  "./uebungen/wadenpresse-4b8c1742.webp",
  "./uebungen/zercher-kniebeugen-b03875e3.webp"
];
const VIDEOS = [
  "./uebungen/abduktoren-3ed4889e.mp4",
  "./uebungen/adduktoren-3e9af656.mp4",
  "./uebungen/arnold-press-d8655a1d.mp4",
  "./uebungen/aufrechtes-rudern-cbc21a02.mp4",
  "./uebungen/aufrechtes-rudern-kabel-1b10f9b0.mp4",
  "./uebungen/aufrechtes-rudern-kh-4bd4d347.mp4",
  "./uebungen/ausfallschritte-f25ae713.mp4",
  "./uebungen/ausfallschritte-lh-152b8d26.mp4",
  "./uebungen/bank-dips-2f38118b.mp4",
  "./uebungen/bankdruecken-7db7fd2b.mp4",
  "./uebungen/bankdruecken-multipresse-5946f5a0.mp4",
  "./uebungen/beinbeuger-703536e9.mp4",
  "./uebungen/beinbeuger-liegend-cabd3f1a.mp4",
  "./uebungen/beinheben-ff37e8f5.mp4",
  "./uebungen/beinheben-liegend-18f109bc.mp4",
  "./uebungen/beinpresse-a080bd64.mp4",
  "./uebungen/beinstrecker-adced0c1.mp4",
  "./uebungen/bizepscurls-4d9a0398.mp4",
  "./uebungen/bizepsmaschine-24e3ccab.mp4",
  "./uebungen/breites-rudern-215e6b45.mp4",
  "./uebungen/brustpresse-fa8ae54e.mp4",
  "./uebungen/bulgarian-split-dca7668d.mp4",
  "./uebungen/bulgarian-split-lh-e749ba7b.mp4",
  "./uebungen/butterfly-66ff9172.mp4",
  "./uebungen/chin-ups-f0e3b7ad.mp4",
  "./uebungen/crunches-fbb4d55c.mp4",
  "./uebungen/dips-ac852f5f.mp4",
  "./uebungen/enge-liegestuetze-8bdfd94e.mp4",
  "./uebungen/enges-bankdruecken-4f0430d8.mp4",
  "./uebungen/enges-bankdruecken-multipresse-2d6c934d.mp4",
  "./uebungen/face-pulls-454cfbb3.mp4",
  "./uebungen/farmers-walk-618cd2bc.mp4",
  "./uebungen/fliegende-51656f1b.mp4",
  "./uebungen/french-press-78d84dc5.mp4",
  "./uebungen/french-press-kh-171c7159.mp4",
  "./uebungen/frontheben-9f4bd271.mp4",
  "./uebungen/frontheben-kabel-400247a6.mp4",
  "./uebungen/frontheben-lh-13c50bfd.mp4",
  "./uebungen/frontkniebeugen-789715d0.mp4",
  "./uebungen/glute-bridge-fb10f3bf.mp4",
  "./uebungen/glute-bridge-lh-77c331c9.mp4",
  "./uebungen/goblet-squats-21af62ec.mp4",
  "./uebungen/good-mornings-3b81a5d3.mp4",
  "./uebungen/hammer-curls-49d42e12.mp4",
  "./uebungen/hammer-curls-kabel-6b90861a.mp4",
  "./uebungen/hipthrust-f8f74c35.mp4",
  "./uebungen/hipthrust-maschine-d38aeb8a.mp4",
  "./uebungen/hyperextensions-ec005e5c.mp4",
  "./uebungen/kabel-crunches-7ebc5667.mp4",
  "./uebungen/kabel-curls-e36bdf58.mp4",
  "./uebungen/kabel-curls-einarmig-98a185e3.mp4",
  "./uebungen/kabel-kickback-e399950d.mp4",
  "./uebungen/kabelzug-brust-c0f501d1.mp4",
  "./uebungen/kabelzug-brust-oben-d4090489.mp4",
  "./uebungen/kabelzug-brust-unten-af0be806.mp4",
  "./uebungen/katana-extensions-45523f9c.mp4",
  "./uebungen/kh-bankdruecken-06647438.mp4",
  "./uebungen/kh-rudern-a57b38b6.mp4",
  "./uebungen/kh-schulterdruecken-93dd45ee.mp4",
  "./uebungen/kickbacks-5c285952.mp4",
  "./uebungen/klimmzuege-66b659f5.mp4",
  "./uebungen/klimmzuege-neutral-c9611d91.mp4",
  "./uebungen/kniebeugen-16567fb1.mp4",
  "./uebungen/kniebeugen-multipresse-d6b4b1b0.mp4",
  "./uebungen/kniebeugen-ohne-gewicht-871c1a53.mp4",
  "./uebungen/knieheben-haengend-6b412708.mp4",
  "./uebungen/konzentrations-curls-014eb5aa.mp4",
  "./uebungen/kreuzheben-9f6eebd8.mp4",
  "./uebungen/kreuzheben-gestreckt-044e4aa3.mp4",
  "./uebungen/kreuzheben-kh-2d497f67.mp4",
  "./uebungen/latzug-9a5f7043.mp4",
  "./uebungen/latzug-eng-34a42882.mp4",
  "./uebungen/latzug-neutral-36c198e2.mp4",
  "./uebungen/latzug-untergriff-0a48b063.mp4",
  "./uebungen/lh-curls-a4630a0a.mp4",
  "./uebungen/liegestuetze-e58ca081.mp4",
  "./uebungen/overhead-trizeps-eae9cd05.mp4",
  "./uebungen/overhead-trizeps-kh-6416b8bd.mp4",
  "./uebungen/overhead-trizeps-sz-935b9738.mp4",
  "./uebungen/pendlay-rudern-b3a59c2c.mp4",
  "./uebungen/plank-c567a90c.mp4",
  "./uebungen/pullover-78549416.mp4",
  "./uebungen/rack-pulls-fd0482c4.mp4",
  "./uebungen/rdl-kurzhantel-d320e4df.mp4",
  "./uebungen/rdl-multipresse-931324da.mp4",
  "./uebungen/reverse-butterfly-7b1b43ee.mp4",
  "./uebungen/reverse-curls-46e8c93c.mp4",
  "./uebungen/reverse-curls-kh-8f93ac82.mp4",
  "./uebungen/reverse-fly-5a6d6432.mp4",
  "./uebungen/reverse-fly-kabel-6c036d73.mp4",
  "./uebungen/rudern-7470b9fa.mp4",
  "./uebungen/rudern-kabel-5981077c.mp4",
  "./uebungen/rudern-kabel-einarmig-a284b08a.mp4",
  "./uebungen/rudern-maschine-3aacc2d8.mp4",
  "./uebungen/rudern-untergriff-f5ed624d.mp4",
  "./uebungen/rumaenisches-kh-39a3967e.mp4",
  "./uebungen/russian-twist-aa5b1ce0.mp4",
  "./uebungen/schraeg-fliegende-3cced725.mp4",
  "./uebungen/schraegbank-b15f2ff2.mp4",
  "./uebungen/schraegbank-curls-e5e8a6f1.mp4",
  "./uebungen/schraegbank-lh-14852748.mp4",
  "./uebungen/schraegbank-multipresse-85f23317.mp4",
  "./uebungen/schulterdruecken-600b31cd.mp4",
  "./uebungen/schulterdruecken-einarmig-de32723c.mp4",
  "./uebungen/schulterdruecken-multipresse-a8e24a9b.mp4",
  "./uebungen/schulterdruecken-sitzend-3c6cf590.mp4",
  "./uebungen/schulterpresse-3da28cdb.mp4",
  "./uebungen/scott-curls-sz-58c232e1.mp4",
  "./uebungen/seitheben-34bfe44b.mp4",
  "./uebungen/seitheben-kabel-7be22edd.mp4",
  "./uebungen/seitheben-sitzend-df08bcc2.mp4",
  "./uebungen/seitstuetz-ab7c638d.mp4",
  "./uebungen/shrugs-b649fcf2.mp4",
  "./uebungen/shrugs-lh-1b3e938d.mp4",
  "./uebungen/sit-ups-545c68dd.mp4",
  "./uebungen/sumo-kniebeugen-ce01bfde.mp4",
  "./uebungen/sumo-kreuzheben-734e644f.mp4",
  "./uebungen/sz-curls-f77c56e2.mp4",
  "./uebungen/tbar-rudern-17c007ae.mp4",
  "./uebungen/trizepsdruecken-2a1b2cac.mp4",
  "./uebungen/trizepsdruecken-einarmig-7fdbb2df.mp4",
  "./uebungen/trizepsdruecken-seil-a42fa2b7.mp4",
  "./uebungen/trizepsdruecken-untergriff-7cfb6a3c.mp4",
  "./uebungen/ueberzuege-kh-9bac2c0d.mp4",
  "./uebungen/wadenheben-7611d0f6.mp4",
  "./uebungen/wadenheben-multipresse-9a9e9529.mp4",
  "./uebungen/wadenheben-sitzend-85b1fcdb.mp4",
  "./uebungen/wadenpresse-d29cdb24.mp4",
  "./uebungen/zercher-kniebeugen-7a7615b5.mp4"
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

// Baut die Offline-App (PWA) in den Ordner docs/ (GitHub Pages: Branch main, Ordner /docs).
// Aufruf: npm run build
// Quelle bleibt gym-app.html; hier werden nur die CDN-Adressen durch lokale Dateien ersetzt,
// Manifest, App-Symbole und der Service Worker (Offline-Speicher) kommen dazu.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { spawnSync } = require("node:child_process");

const WURZEL = __dirname;
const ZIEL = path.join(WURZEL, "docs");
const NM = path.join(WURZEL, "node_modules");

// Ersetzt genau eine Stelle; fehlt sie, bricht der Build ab (damit nichts still kaputtgeht)
function ersetze(text, alt, neu) {
  if (!text.includes(alt)) throw new Error("Build: Stelle nicht gefunden: " + alt.slice(0, 80));
  return text.replace(alt, neu);
}

function kopiere(von, nach) {
  fs.mkdirSync(path.dirname(nach), { recursive: true });
  fs.copyFileSync(von, nach);
}

// Bricht ab, wenn die App geändert wurde, ihre Versionsnummer aber schon veröffentlicht ist (Git-Tag v0.x), damit "Über GymLog" immer stimmt
function pruefeVersion() {
  const treffer = fs.readFileSync(path.join(WURZEL, "gym-app.html"), "utf8").match(/const APP_VERSION = "([\d.]+)";/);
  if (!treffer) throw new Error("Build: APP_VERSION fehlt in gym-app.html");
  const git = (...args) => spawnSync("git", args, { cwd: WURZEL }).status;
  const tag = "v" + treffer[1];
  if (git("rev-parse", "--verify", "--quiet", "refs/tags/" + tag) !== 0) return;   // Nummer ist noch frei
  if (git("diff", "--quiet", tag, "--", "gym-app.html", "build.js", "assets", "medien", "sw-medien.js") === 1) throw new Error(`Build: ${tag} ist schon veröffentlicht. Bitte APP_VERSION in gym-app.html erhöhen.`);
}

async function baue() {
  pruefeVersion();
  fs.rmSync(ZIEL, { recursive: true, force: true });
  fs.mkdirSync(ZIEL, { recursive: true });

  // 1. Bibliotheken und Lizenzen lokal
  kopiere(path.join(NM, "chart.js/dist/chart.umd.js"), path.join(ZIEL, "lib/chart.umd.js"));
  kopiere(path.join(NM, "body-muscles/dist/umd/body-muscles.umd.min.js"), path.join(ZIEL, "lib/body-muscles.umd.min.js"));
  kopiere(path.join(NM, "chart.js/LICENSE.md"), path.join(ZIEL, "lib/lizenzen/chart.js-LICENSE.md"));
  kopiere(path.join(NM, "body-muscles/LICENSE"), path.join(ZIEL, "lib/lizenzen/body-muscles-LICENSE"));
  kopiere(path.join(NM, "@fontsource-variable/inter/LICENSE"), path.join(ZIEL, "lib/lizenzen/inter-LICENSE"));
  kopiere(path.join(WURZEL, "medien/LIZENZ.md"), path.join(ZIEL, "lib/lizenzen/uebungsvideos-LIZENZ.md"));

  // 2. Schrift Inter: nur lateinische Zeichen (Deutsch), Display-Schnitt (opsz)
  const fontCss = fs.readFileSync(path.join(NM, "@fontsource-variable/inter/opsz.css"), "utf8");
  const bloecke = fontCss.split("/* ").filter((b) => /^inter-latin(-ext)?-opsz-normal \*\//.test(b));
  if (bloecke.length !== 2) throw new Error("Build: Schrift-Blöcke nicht gefunden");
  fs.mkdirSync(path.join(ZIEL, "lib/inter"), { recursive: true });
  fs.writeFileSync(path.join(ZIEL, "lib/inter/inter.css"), bloecke.map((b) => "/* " + b.trim()).join("\n\n") + "\n");
  for (const datei of ["inter-latin-opsz-normal.woff2", "inter-latin-ext-opsz-normal.woff2"]) {
    kopiere(path.join(NM, "@fontsource-variable/inter/files", datei), path.join(ZIEL, "lib/inter/files", datei));
  }

  // 3. index.html aus gym-app.html
  let html = fs.readFileSync(path.join(WURZEL, "gym-app.html"), "utf8");
  html = ersetze(html, '<script defer src="https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js"></script>', '<script defer src="lib/chart.umd.js"></script>');
  html = ersetze(html, '<script defer src="https://unpkg.com/body-muscles@1.0.0/dist/umd/body-muscles.umd.min.js"></script>', '<script defer src="lib/body-muscles.umd.min.js"></script>');
  html = ersetze(html, '<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>\n', "");
  html = ersetze(html, 'href="https://cdn.jsdelivr.net/npm/@fontsource-variable/inter@5.2.8/opsz.css"', 'href="lib/inter/inter.css"');
  html = ersetze(html, '<title>GymLog</title>', `<title>GymLog</title>
<!-- Offline-App: Name, Symbol und Vollbild auf dem Home-Bildschirm -->
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icons/icon-180.png">
<link rel="icon" type="image/png" sizes="192x192" href="icons/icon-192.png">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="GymLog">
<meta name="apple-mobile-web-app-status-bar-style" content="default">`);
  html = ersetze(html, "</body>", `<script>
// Offline-App: der Service Worker legt alle Dateien auf dem Gerät ab (nur über https oder localhost, nicht beim Öffnen als Datei)
if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
  // Updates (seit v0.4): Beim Öffnen und bei jedem Zurückholen der App fragt sie nach einer neuen Version (iOS lässt die App oft
  // im Hintergrund weiterlaufen, dann gäbe es sonst keine Prüfung). Hat eine neue Version übernommen, lädt die App sie sofort,
  // wenn sie gerade geöffnet oder zurückgeholt wurde und nichts offen ist (appIstRuhig); sonst beim nächsten Zurückholen.
  let hatteVersion = !!navigator.serviceWorker.controller;   // false = erste Installation, dann nichts neu laden
  let updateWartet = false;
  let sichtbarSeit = Date.now();
  const ladeUpdate = function () {
    if (updateWartet && Date.now() - sichtbarSeit < 15000 && appIstRuhig()) { updateWartet = false; location.reload(); }
  };
  navigator.serviceWorker.addEventListener("controllerchange", function () {
    if (!hatteVersion) { hatteVersion = true; return; }
    updateWartet = true;
    ladeUpdate();
  });
  // klappt es nicht (manche eingebauten Browser erlauben es nicht), läuft die App trotzdem, nur eben nicht offline
  window.addEventListener("load", function () {
    // updateViaCache "none": sw.js immer frisch vom Server holen (GitHub Pages erlaubt sonst 10 Minuten alte Kopien)
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).then(function (reg) {
      document.addEventListener("visibilitychange", function () {
        if (document.visibilityState !== "visible") return;
        sichtbarSeit = Date.now();
        ladeUpdate();
        reg.update().catch(function () {});
      });
    }).catch(function () {});
    // Übungsvideos erst laden, wenn die App steht und benutzbar ist; ein Update hat Vorrang und bekommt deshalb auch 3 s
    let uhr;
    const spaeter = function () { clearTimeout(uhr); uhr = setTimeout(ladeVideos, 3000); };
    spaeter();
    navigator.serviceWorker.addEventListener("controllerchange", spaeter);   // erste Installation dauerte länger
    window.addEventListener("online", spaeter);
    document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") spaeter(); });
  });
}
// Holt die fehlenden Übungsvideos nacheinander; der Service Worker speichert sie dabei (sw-medien.js). Bricht das Netz ab,
// geht es beim nächsten Öffnen, Zurückholen oder mit neuem Internet weiter.
let ladenLaeuft = false;
let speicherVoll = false;
async function ladeVideos() {
  if (ladenLaeuft || speicherVoll || !navigator.serviceWorker.controller || !navigator.onLine) return;
  ladenLaeuft = true;
  try {
    const speicher = await caches.open("gymlog-medien");
    const reg = await navigator.serviceWorker.getRegistration();
    for (const video of new Set(Object.values(MEDIEN).map(function (m) { return m[1]; }))) {
      if (reg.installing || reg.waiting) break;   // Solange die alte Version Videos ausliefert, könnte die neue nicht übernehmen
      if (await speicher.match(video)) continue;
      const antwort = await fetch(video);
      await antwort.arrayBuffer();
      if (antwort.ok && !(await speicher.match(video))) { speicherVoll = true; break; }   // nicht alles umsonst laden
    }
  } catch (e) { /* kein Netz: später weiter */ }
  ladenLaeuft = false;
}
// bittet den Browser, die gespeicherten Trainings nicht von selbst zu löschen
if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
</script>
</body>`);
  html = setzeMedienEin(html);
  fs.writeFileSync(path.join(ZIEL, "index.html"), html);

  // 4. Manifest
  fs.writeFileSync(path.join(ZIEL, "manifest.webmanifest"), JSON.stringify({
    name: "GymLog",
    short_name: "GymLog",
    description: "Krafttraining-Log, läuft offline",
    lang: "de",
    start_url: "./",
    scope: "./",
    display: "standalone",
    orientation: "portrait",
    background_color: "#f2f1f6",
    theme_color: "#f2f1f6",
    icons: [
      { src: "icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
    ]
  }, null, 2) + "\n");

  // 5. App-Symbole aus Jakobs Vorlage (assets/app-icon.png)
  await baueSymbole(path.join(ZIEL, "icons"));

  // 6. Service Worker mit Versionsnummer aus dem Inhalt aller Dateien (neue Version = neuer Speicher)
  const dateien = alleDateien(ZIEL).map((d) => path.relative(ZIEL, d).split(path.sep).join("/")).sort();
  const hash = crypto.createHash("sha256");
  for (const d of dateien) hash.update(d).update(fs.readFileSync(path.join(ZIEL, d)));
  const istVideo = (d) => d.endsWith(".mp4");   // Videos lädt die Seite nach der Installation einzeln, sonst würde ein Abbruch das ganze Update verhindern
  const liste = ["./"].concat(dateien.filter((d) => !d.startsWith("lib/lizenzen/") && !istVideo(d)).map((d) => "./" + d));
  const videos = dateien.filter(istVideo).map((d) => "./" + d);
  hash.update(swText("", liste, videos));   // auch eine Änderung am Service Worker selbst ergibt eine neue Version
  const version = "gymlog-" + hash.digest("hex").slice(0, 12);
  fs.writeFileSync(path.join(ZIEL, "sw.js"), swText(version, liste, videos));
  fs.writeFileSync(path.join(ZIEL, ".nojekyll"), "");
  console.log(`Offline-App gebaut: docs/ (${liste.length} Dateien, ${videos.length} Videos, Version ${version})`);
}

// Kopiert Übungsvideos, Vorschaubilder und Muskelbilder mit einer Prüfsumme im Namen (geänderte Datei = neuer Name) und trägt die Namen in die App ein
function setzeMedienEin(html) {
  for (const name of ["MEDIEN", "MUSKEL_BILDER"]) {
    const zeile = html.match(new RegExp(`^const ${name} = (.*);$`, "m"));
    if (!zeile) throw new Error(`Build: Zeile const ${name} fehlt in gym-app.html`);
    const neu = Object.entries(JSON.parse(zeile[1])).map(([id, dateien]) => [id, dateien.map(kopiereMitPruefsumme)]);
    html = ersetze(html, zeile[0], `const ${name} = ${JSON.stringify(Object.fromEntries(neu))};`);
  }
  return html;
}

// Kopiert eine Datei aus medien/ nach docs/uebungen/ und gibt ihren neuen Pfad zurück
function kopiereMitPruefsumme(datei) {
  const endung = path.extname(datei);
  const summe = crypto.createHash("sha256").update(fs.readFileSync(path.join(WURZEL, datei))).digest("hex").slice(0, 8);
  const neu = `uebungen/${path.basename(datei, endung)}-${summe}${endung}`;
  kopiere(path.join(WURZEL, datei), path.join(ZIEL, neu));
  return neu;
}

// Alle Dateien eines Ordners (rekursiv)
function alleDateien(ordner) {
  return fs.readdirSync(ordner, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(ordner, e.name);
    return e.isDirectory() ? alleDateien(p) : [p];
  });
}

// Text des Service Workers: beim Installieren alles speichern, danach immer zuerst aus dem Speicher laden
function swText(version, liste, videos) {
  return `// Service Worker von GymLog (wird von build.js erzeugt, nicht von Hand ändern)
// Speichert beim Installieren alle Dateien auf dem Gerät; danach lädt die App komplett ohne Internet.
const VERSION = ${JSON.stringify(version)};
const DATEIEN = ${JSON.stringify(liste, null, 2)};
const VIDEOS = ${JSON.stringify(videos, null, 2)};

${fs.readFileSync(path.join(WURZEL, "sw-medien.js"), "utf8").trim()}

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
  if (/\\/uebungen\\/[^/]+\\.mp4$/.test(new URL(e.request.url).pathname)) { e.respondWith(videoAntwort(e.request)); return; }
  const anfrage = e.request.mode === "navigate" ? "./index.html" : e.request;
  e.respondWith(caches.match(anfrage, { ignoreSearch: true }).then(function (treffer) { return treffer || fetch(e.request); }));
});
`;
}

// App-Symbol: Jakobs Vorlage assets/app-icon.png (1024 x 1024, Glas-Kachel mit Hantel auf grauem Grund, 17.12.2026)
// Für iPhone und Browser wird genau auf die Kachel zugeschnitten (iOS rundet die Ecken selbst ab);
// das Android-Symbol "maskable" nimmt das ganze Bild, weil Android selbst einen Rand abschneidet.
const SYMBOL_VORLAGE = path.join(WURZEL, "assets", "app-icon.png");
const KACHEL = { x: 145, y: 137, groesse: 734 };   // Lage der Kachel in der Vorlage (vermessen am 17.12.2026)

// Verkleinert die Vorlage mit Chrome (Playwright) auf die nötigen PNG-Größen
async function baueSymbole(ordner) {
  const { chromium } = require("playwright");
  if (!fs.existsSync(SYMBOL_VORLAGE)) throw new Error(`Build: ${SYMBOL_VORLAGE} fehlt`);
  fs.mkdirSync(ordner, { recursive: true });
  const vorlage = "data:image/png;base64," + fs.readFileSync(SYMBOL_VORLAGE).toString("base64");
  const ganz = { x: 0, y: 0, groesse: 1024 };
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  const page = await browser.newPage();
  for (const [name, groesse, ausschnitt] of [["icon-180.png", 180, KACHEL], ["icon-192.png", 192, KACHEL], ["icon-512.png", 512, KACHEL], ["icon-maskable-512.png", 512, ganz]]) {
    const png = await page.evaluate(async ({ vorlage, groesse, a }) => {
      const img = new Image(); img.src = vorlage; await img.decode();
      // in Schritten halbieren, damit das Verkleinern scharf bleibt
      let quelle = img, sx = a.x, sy = a.y, sg = a.groesse;
      while (sg / 2 >= groesse) {
        const z = document.createElement("canvas"); z.width = z.height = Math.round(sg / 2);
        const g = z.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(quelle, sx, sy, sg, sg, 0, 0, z.width, z.height);
        quelle = z; sx = 0; sy = 0; sg = z.width;
      }
      const c = document.createElement("canvas"); c.width = c.height = groesse;
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(quelle, sx, sy, sg, sg, 0, 0, groesse, groesse);
      return c.toDataURL("image/png").split(",")[1];
    }, { vorlage, groesse, a: ausschnitt });
    fs.writeFileSync(path.join(ordner, name), Buffer.from(png, "base64"));
  }
  await browser.close();
}

baue().catch((e) => { console.error(e.message); process.exit(1); });

// Prüft die Offline-App in docs/ (vorher: npm run build): installieren, Netz kappen, weiter benutzen.
// Läuft über einen kleinen Server auf 127.0.0.1, weil der Service Worker nicht mit file:// geht.
const { chromium } = require("playwright");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const DOCS = path.join(__dirname, "..", "docs");
const os = require("node:os");
let quelle = DOCS;   // Ordner, den der Server ausliefert (der Update-Test nimmt eine Kopie)
const TYPEN = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };

// kleiner Server nur für den Ordner docs/ (oder die Kopie); 10 Minuten Zwischenspeicher wie bei GitHub Pages
function starteServer() {
  const server = http.createServer((req, res) => {
    let datei = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (datei.endsWith("/")) datei += "index.html";
    const voll = path.join(quelle, datei);
    if (!voll.startsWith(quelle) || !fs.existsSync(voll)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "Content-Type": TYPEN[path.extname(voll)] || "application/octet-stream", "Cache-Control": "max-age=600" });
    fs.createReadStream(voll).pipe(res);
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(server)));
}

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

test("pwa-dateien-vollstaendig", async (page, url) => {
  const m = await (await page.request.get(url + "manifest.webmanifest")).json();
  assert.strictEqual(m.display, "standalone");
  for (const i of m.icons) assert.strictEqual((await page.request.get(url + i.src)).status(), 200, i.src);
  const html = fs.readFileSync(path.join(DOCS, "index.html"), "utf8");
  assert.ok(!/https?:\/\/(cdn\.jsdelivr|unpkg)/.test(html), "keine CDN-Adressen mehr");
  assert.ok(html.includes('rel="apple-touch-icon"') && html.includes('rel="manifest"'));
});

test("pwa-offline-voll-nutzbar", async (page, url, context) => {
  const fremd = [];
  page.on("request", (r) => { if (!r.url().startsWith(url)) fremd.push(r.url()); });
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();   // jetzt steuert der Service Worker die Seite
  assert.ok(await page.evaluate(() => navigator.serviceWorker.controller !== null), "Service Worker aktiv");
  // ein Training speichern, dann Netz aus
  await page.evaluate(() => { daten.trainings.push({ id: "t1", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
  await context.setOffline(true);
  await page.reload();
  const r = await page.evaluate(async () => {
    await document.fonts.ready;
    return { chart: typeof Chart, figur: typeof BodyMuscles, schrift: document.fonts.check('17px "Inter Variable"'), trainings: daten.trainings.length, start: document.querySelector("#tab-start .titel-zeile h2").textContent };
  });
  assert.deepStrictEqual(r, { chart: "function", figur: "object", schrift: true, trainings: 1, start: "Start" });
  // alle Bereiche lassen sich offline öffnen, Diagramm und Figur sind da
  for (const tab of ["log", "fortschritt", "muskeln", "splits"]) {
    await page.click('nav.leiste button[data-tab="' + tab + '"]');
    assert.ok(await page.isVisible("#tab-" + tab), tab);
  }
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.ok(await page.isVisible("#muskeln-figur-karte svg.figur"), "Figur im Bereich Muskeln");
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  await page.waitForSelector("#chart-wochen");
  assert.deepStrictEqual(fremd, [], "keine Anfragen an fremde Server");
});

test("pwa-fremder-offline-speicher-bleibt", async (page, url) => {
  // Kurs- und Buddy-Version liegen unter derselben Adresse und teilen sich die Liste der Offline-Speicher
  await page.goto(url + "icons/icon-192.png");
  await page.evaluate(() => Promise.all(["gymlog-buddys-0123456789ab", "gymlog-0123456789ab", "andere-app"].map((n) => caches.open(n))));
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => !(await caches.keys()).includes("gymlog-0123456789ab"));
  const namen = await page.evaluate(() => caches.keys());
  assert.ok(namen.includes("gymlog-buddys-0123456789ab") && namen.includes("andere-app"), namen.join());
});

test("variante-buddys-getrennt", async () => {
  // npm run build:buddys baut eine zweite App mit eigenem Speicher, eigenem Namen und Firebase-Angaben; docs/ bleibt unberührt
  const vorher = fs.readFileSync(path.join(DOCS, "index.html"), "utf8");
  const bau = (umgebung) => spawnSync(process.execPath, ["build.js", "buddys"], { cwd: path.join(__dirname, ".."), encoding: "utf8", env: Object.assign({}, process.env, umgebung) });
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "gymlog-variante-"));
  try {
    const ohne = bau({ GYMLOG_ZIEL: ordner, GYMLOG_FB_PROJEKT: "", GYMLOG_FB_SCHLUESSEL: "", GYMLOG_FB_DATEI: path.join(ordner, "fehlt.json") });
    assert.strictEqual(ohne.status, 1);
    assert.ok(ohne.stderr.includes("firebase-config.json"), ohne.stderr);
    const mit = bau({ GYMLOG_ZIEL: ordner, GYMLOG_FB_PROJEKT: "test-projekt", GYMLOG_FB_SCHLUESSEL: "test-schluessel" });
    assert.strictEqual(mit.status, 0, mit.stderr);
    const lies = (d) => fs.readFileSync(path.join(ordner, d), "utf8");
    assert.ok(lies("index.html").includes('const SCHLUESSEL = "gymlog_buddys_daten"'));
    assert.ok(!/"gymlog_(daten|trainings)"/.test(lies("index.html")), "nichts greift auf den Speicher der Kursversion zu");
    assert.ok(lies("index.html").includes('const BUDDYS_FIREBASE = { projekt: "test-projekt", apiKey: "test-schluessel" };'));
    assert.strictEqual(JSON.parse(lies("manifest.webmanifest")).name, "GymLog Buddys");
    assert.match(lies("sw.js").match(/const VERSION = "([^"]+)"/)[1], /^gymlog-buddys-[0-9a-f]{12}$/);
    assert.ok(lies("sw.js").includes("/^gymlog-buddys-[0-9a-f]{12}/"));
  } finally { fs.rmSync(ordner, { recursive: true, force: true }); }
  assert.strictEqual(fs.readFileSync(path.join(DOCS, "index.html"), "utf8"), vorher);
  assert.ok(vorher.includes('const SCHLUESSEL = "gymlog_daten"') && vorher.includes('const BUDDYS_FIREBASE = { projekt: "", apiKey: "" };'));
});

// Legt eine Kopie von docs/ an, die der Server ausliefert; gibt eine Funktion zurück, die dort eine neue Version veröffentlicht
function kopieMitUpdate() {
  const kopie = fs.mkdtempSync(path.join(os.tmpdir(), "gymlog-update-"));
  fs.cpSync(DOCS, kopie, { recursive: true });
  quelle = kopie;
  return {
    kopie,
    veroeffentliche() {
      const idx = path.join(kopie, "index.html");
      fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace("<title>GymLog</title>", "<title>GymLog</title><meta name=\"test-version\" content=\"2\">"));
      const sw = path.join(kopie, "sw.js");
      fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION = "([^"]+)"/, 'const VERSION = "$1-neu"'));
    },
    aufraeumen() { quelle = DOCS; fs.rmSync(kopie, { recursive: true, force: true }); }
  };
}

// Wartet, bis die Seite die neue Version zeigt (die App lädt sich dafür selbst neu); gibt true/false zurück
async function zeigtNeueVersion(page, ms) {
  for (let i = 0; i < ms / 100; i++) {
    const v = await page.evaluate(() => { const m = document.querySelector('meta[name="test-version"]'); return m ? m.content : null; }).catch(() => null);
    if (v === "2") return true;
    await page.waitForTimeout(100);
  }
  return false;
}

// Installiert die App und speichert ein Training
async function installiere(page, url) {
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.evaluate(() => { daten.trainings.push({ id: "u1", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
}

test("pwa-update-beim-ersten-oeffnen", async (page, url) => {
  // vor v0.4 kam ein Update erst beim zweiten Öffnen; jetzt reicht einmal Öffnen
  const u = kopieMitUpdate();
  try {
    await installiere(page, url);
    u.veroeffentliche();
    await page.reload();   // App öffnen: zeigt kurz die alte Version, holt das Update und lädt sich neu
    assert.ok(await zeigtNeueVersion(page, 8000), "neue Version nach einmal Öffnen");
    assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1, "Trainings bleiben beim Update erhalten");
  } finally { u.aufraeumen(); }
});

test("pwa-update-beim-zurueckholen", async (page, url) => {
  // iOS lässt die App oft im Hintergrund laufen; beim Zurückholen fragt sie jetzt nach einem Update
  const u = kopieMitUpdate();
  try {
    await installiere(page, url);
    u.veroeffentliche();
    await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
    assert.ok(await zeigtNeueVersion(page, 8000), "neue Version nach dem Zurückholen");
  } finally { u.aufraeumen(); }
});

test("pwa-update-nicht-im-training", async (page, url) => {
  // während eines Trainings lädt die App nicht neu, sondern erst beim nächsten Zurückholen danach
  const u = kopieMitUpdate();
  try {
    await installiere(page, url);
    await page.evaluate(() => starteTraining(["klimmzuege"]));
    u.veroeffentliche();
    await page.evaluate(() => { window.__alteSeite = true; document.dispatchEvent(new Event("visibilitychange")); });
    let neu = false;
    for (let i = 0; i < 50 && !neu; i++) { neu = await page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith("-neu"))); if (!neu) await page.waitForTimeout(100); }
    assert.ok(neu, "Update im Hintergrund geladen");
    await page.waitForTimeout(800);
    assert.strictEqual(await page.evaluate(() => window.__alteSeite === true && daten.laufend !== null), true, "kein Neuladen im Training");
    await page.evaluate(() => { brecheTrainingAb(); document.dispatchEvent(new Event("visibilitychange")); });
    assert.ok(await zeigtNeueVersion(page, 8000), "neue Version nach dem Training");
  } finally { u.aufraeumen(); }
});

(async () => {
  if (!fs.existsSync(path.join(DOCS, "sw.js"))) { console.log("✗ docs/ fehlt: zuerst npm run build"); process.exit(1); }
  const server = await starteServer();
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  let fehler = 0;
  for (const t of tests) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    const page = await context.newPage();
    const seitenFehler = [];
    page.on("pageerror", (e) => seitenFehler.push(e.message));
    page.on("dialog", (d) => d.accept());
    try {
      await t.fn(page, url, context);
      assert.deepStrictEqual(seitenFehler, [], "pageerror: " + seitenFehler.join("; "));
      console.log("✓ " + t.name);
    } catch (e) {
      fehler++;
      console.log("✗ " + t.name + ": " + String(e.message).split("\n")[0]);
    }
    await context.close();
  }
  await browser.close();
  server.close();
  process.exit(fehler ? 1 : 0);
})();

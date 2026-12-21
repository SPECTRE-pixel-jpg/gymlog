// Prüft die Offline-App in docs/ (vorher: npm run build): installieren, Netz kappen, weiter benutzen.
// Läuft über einen kleinen Server auf 127.0.0.1, weil der Service Worker nicht mit file:// geht.
const { chromium } = require("playwright");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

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

test("pwa-update-kommt-an", async (page, url) => {
  // Kopie von docs/ ausliefern, damit das Update dort eingespielt werden kann
  const kopie = fs.mkdtempSync(path.join(os.tmpdir(), "gymlog-update-"));
  fs.cpSync(DOCS, kopie, { recursive: true });
  quelle = kopie;
  try {
    await page.goto(url);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.evaluate(() => { daten.trainings.push({ id: "u1", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
    // neue Version veröffentlichen: geänderte index.html und neue Versionsnummer im Service Worker
    const idx = path.join(kopie, "index.html");
    fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace("<title>GymLog</title>", "<title>GymLog</title><meta name=\"test-version\" content=\"2\">"));
    const sw = path.join(kopie, "sw.js");
    fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION = "([^"]+)"/, 'const VERSION = "$1-neu"'));
    // App öffnen (zeigt noch die alte Version und holt dabei das Update), bis die neue Version gespeichert ist
    await page.reload();
    let neu = false;
    for (let i = 0; i < 50 && !neu; i++) { neu = await page.evaluate(async () => (await caches.keys()).some((k) => k.endsWith("-neu"))); if (!neu) await page.waitForTimeout(100); }
    assert.ok(neu, "neue Version installiert");
    await page.waitForTimeout(300);
    await page.reload();   // nächster Start: neue Version
    assert.strictEqual(await page.evaluate(() => { const m = document.querySelector('meta[name="test-version"]'); return m ? m.content : null; }), "2", "neue Version wird angezeigt");
    assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1, "Trainings bleiben beim Update erhalten");
  } finally {
    quelle = DOCS;
    fs.rmSync(kopie, { recursive: true, force: true });
  }
});

(async () => {
  if (!fs.existsSync(path.join(DOCS, "sw.js"))) { console.log("✗ docs/ fehlt: zuerst npm run build"); process.exit(1); }
  const server = await starteServer();
  const url = "http://127.0.0.1:" + server.address().port + "/";
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  let fehler = 0;
  for (const t of tests) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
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

// Prüft in der gebauten Offline-App (docs/), dass die Übungsvideos im Hintergrund aufs Gerät kommen (vorher: npm run build).
// Jeder Test hat seinen eigenen Server und seine eigene Kopie von docs/, deshalb laufen alle gleichzeitig.
const { chromium } = require("playwright");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const DOCS = path.join(__dirname, "..", "docs");
const TYPEN = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".webp": "image/webp", ".mp4": "video/mp4", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const VIDEOS = fs.readdirSync(path.join(DOCS, "uebungen")).filter(d => d.endsWith(".mp4"));

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// lage: ordner = was ausgeliefert wird, videos = abgerufene Videos der Reihe nach, zugleich = höchste Zahl gleichzeitiger Abrufe,
// stoerung(nummer) = "abbruch" oder ein Statuscode für den so vielten Videoabruf
function neuerServer(lage) {
  let offen = 0;
  return http.createServer((req, res) => {
    let name = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (name.endsWith("/")) name += "index.html";
    const voll = path.join(lage.ordner, name);
    if (!fs.existsSync(voll)) { res.writeHead(404); res.end(); return; }
    const inhalt = fs.readFileSync(voll);
    const kopf = { "Content-Type": TYPEN[path.extname(voll)] || "application/octet-stream", "Content-Length": inhalt.length };
    if (!name.endsWith(".mp4")) { res.writeHead(200, kopf); res.end(inhalt); return; }
    lage.videos.push(path.basename(name));
    const stoerung = lage.stoerung(lage.videos.length);
    if (typeof stoerung === "number") { res.writeHead(stoerung); res.end(); return; }
    lage.zugleich = Math.max(lage.zugleich, ++offen);
    res.writeHead(200, kopf);
    if (stoerung === "abbruch") { offen--; res.write(inhalt.subarray(0, 500), () => setTimeout(() => res.destroy(), 30)); return; }
    setTimeout(() => { offen--; res.end(inhalt); }, lage.dauer);
  });
}

const imSpeicher = page => page.evaluate(async () => (await (await caches.open("gymlog-medien")).keys()).map(a => a.url.split("/").pop()).sort());
const warteAufVideos = async (page, zahl) => {
  for (let i = 0; i < 150; i++) {
    if ((await imSpeicher(page).catch(() => [])).length === zahl) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`nur ${(await imSpeicher(page)).length} von ${zahl} Videos gespeichert`);
};

test("pwa-videos-im-hintergrund", async (page, url, context, lage) => {
  await page.goto(url);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.ok(await page.isVisible("#tab-muskeln"), "App ist gleich bedienbar");
  assert.strictEqual(lage.videos.length, 0, "Videos kommen erst danach");
  await warteAufVideos(page, VIDEOS.length);
  assert.deepStrictEqual(await imSpeicher(page), VIDEOS.slice().sort());
  assert.strictEqual(lage.zugleich, 1, "nie zwei zugleich");
  assert.strictEqual(lage.videos.length, VIDEOS.length, "jedes nur einmal");
});

test("pwa-videos-nach-abbruch", async (page, url, context, lage) => {
  lage.stoerung = n => n === 3 ? "abbruch" : null;
  await page.goto(url);
  await warteAufVideos(page, 2);
  await page.waitForTimeout(500);
  assert.strictEqual((await imSpeicher(page)).length, 2, "nach dem Abbruch ist für diese Runde Schluss");
  const fertig = lage.videos.slice(0, 2);
  await page.reload();
  await warteAufVideos(page, VIDEOS.length);
  for (const v of fertig) assert.strictEqual(lage.videos.filter(x => x === v).length, 1, v + " nicht noch einmal geladen");
});

test("pwa-videos-ein-kaputtes", async (page, url, context, lage) => {
  lage.stoerung = n => n === 2 ? 404 : null;
  await page.goto(url);
  await warteAufVideos(page, VIDEOS.length - 1);   // ein fehlendes Video hält die anderen nicht auf
});

test("pwa-video-offline", async (page, url, context) => {
  await page.goto(url);
  await warteAufVideos(page, VIDEOS.length);
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(() => oeffneUebungsInfo("latzug"));
  await page.waitForFunction(() => document.querySelector("#uebung-info video").currentTime > 0.1);
  const status = await page.evaluate(async () => (await fetch(MEDIEN.latzug[1], { headers: { Range: "bytes=0-1" } })).status);
  assert.strictEqual(status, 206);
  await page.evaluate(() => { schliesseUebungsInfo(); starteTraining(["latzug"]); });
  await page.waitForFunction(() => document.querySelector(".kachel .vorschau img").naturalWidth > 0);
});

test("pwa-update-behaelt-videos", async (page, url, context, lage) => {
  await page.goto(url);
  await warteAufVideos(page, VIDEOS.length);
  lage.videos.length = 0;
  // neue Version: latzug hat ein geändertes Video, butterfly keins mehr
  const alt = VIDEOS.find(v => v.startsWith("latzug-"));
  const weg = VIDEOS.find(v => v.startsWith("butterfly-"));
  const neu = "latzug-00000000.mp4";
  fs.renameSync(path.join(lage.ordner, "uebungen", alt), path.join(lage.ordner, "uebungen", neu));
  const idx = path.join(lage.ordner, "index.html");
  fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace(alt, neu).replace(/"butterfly":\[[^\]]*\],/, ""));
  const sw = path.join(lage.ordner, "sw.js");
  fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION = "([^"]+)"/, 'const VERSION = "$1-neu"').replace(alt, neu).replace(`  "./uebungen/${weg}",\n`, ""));
  await page.reload();
  for (let i = 0; i < 100 && !(await imSpeicher(page).catch(() => [])).includes(neu); i++) await page.waitForTimeout(100);
  assert.deepStrictEqual(await imSpeicher(page), VIDEOS.filter(v => v !== alt && v !== weg).concat(neu).sort());
  assert.deepStrictEqual(lage.videos, [neu]);
});

test("pwa-update-waehrend-videos-laden", async (page, url, context, lage) => {
  lage.dauer = 500;
  await page.goto(url);
  await warteAufVideos(page, 2);
  const idx = path.join(lage.ordner, "index.html");
  fs.writeFileSync(idx, fs.readFileSync(idx, "utf8").replace("<title>GymLog</title>", "<title>GymLog neu</title>"));
  const sw = path.join(lage.ordner, "sw.js");
  fs.writeFileSync(sw, fs.readFileSync(sw, "utf8").replace(/const VERSION = "([^"]+)"/, 'const VERSION = "$1-neu"'));
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.waitForFunction(() => document.title === "GymLog neu", null, { timeout: 9000 });
  lage.dauer = 10;
  await warteAufVideos(page, VIDEOS.length);   // danach geht das Laden weiter
});

test("info-video-ohne-echtes-internet", async (page, url, context, lage) => {
  // WLAN ohne Internet: navigator.onLine bleibt true, das Video kommt trotzdem nicht
  await page.emulateMedia({ reducedMotion: "reduce" });
  lage.stoerung = () => 503;
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  await page.evaluate(() => oeffneUebungsInfo("latzug"));
  await page.waitForSelector("#uebung-info .info-hinweis", { state: "visible" });
  assert.strictEqual(await page.textContent("#uebung-info .info-hinweis"), "Video braucht einmal Internet");
  assert.strictEqual(await page.evaluate(() => navigator.onLine), true);
  lage.stoerung = () => null;
  // Internet wieder da: von selbst weiter, bei "Bewegung reduzieren" aber erst auf Antippen
  await page.waitForSelector('button[aria-label="Video abspielen"]', { state: "visible" });
  await page.waitForFunction(() => document.querySelector("#uebung-info video").readyState >= 2);
  assert.strictEqual(await page.isVisible("#uebung-info .info-hinweis"), false);
  assert.strictEqual(await page.$eval("#uebung-info video", v => v.paused), true);
  await page.click('button[aria-label="Video abspielen"]');
  await page.waitForFunction(() => document.querySelector("#uebung-info video").currentTime > 0.1);
});

test("info-video-format", async (page, url) => {
  // Gerät kann das Format nicht: Vorschaubild bleibt, keine Meldung, kein Knopf, kein endloses Neuladen
  await page.goto(url);
  await page.evaluate(() => { MEDIEN.latzug[1] = MEDIEN.latzug[0]; window.fehler = 0; oeffneUebungsInfo("latzug"); document.querySelector("#uebung-info video").addEventListener("error", () => window.fehler++); });
  await page.waitForTimeout(2500);
  assert.ok(await page.evaluate(() => window.fehler >= 1 && window.fehler <= 2));
  assert.strictEqual(await page.isVisible("#uebung-info .info-hinweis"), false);
  assert.strictEqual(await page.isVisible('button[aria-label="Video abspielen"]'), false);
});

test("pwa-installation-ohne-videos", async (page, url, context, lage) => {
  lage.stoerung = () => 500;
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => 0));
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  assert.ok(await page.isVisible("#tab-start"));
});

test("pwa-videos-speicher-voll", async (page, url, context, lage) => {
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller);
  await context.serviceWorkers()[0].evaluate(() => { Cache.prototype.put = () => Promise.reject(new Error("voll")); });
  await page.waitForTimeout(4500);
  assert.strictEqual(lage.videos.length, 1, "lädt nicht alle Videos umsonst");
});

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  const ergebnisse = await Promise.all(tests.map(async t => {
    const lage = { ordner: fs.mkdtempSync(path.join(os.tmpdir(), "gymlog-videos-")), videos: [], zugleich: 0, dauer: 30, stoerung: () => null };
    fs.cpSync(DOCS, lage.ordner, { recursive: true });
    const server = neuerServer(lage);
    await new Promise(ok => server.listen(0, "127.0.0.1", ok));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let fehler = null;
    try { await t.fn(page, `http://127.0.0.1:${server.address().port}/`, context, lage); } catch (e) { fehler = String(e.message).split("\n")[0]; }
    console.log(fehler ? `✗ ${t.name}: ${fehler}` : `✓ ${t.name}`);
    await context.close();
    server.close();
    fs.rmSync(lage.ordner, { recursive: true, force: true });
    return fehler === null;
  }));
  await browser.close();
  process.exit(ergebnisse.every(Boolean) ? 0 : 1);
})();

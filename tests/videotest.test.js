// Prüft sw-medien.js (Videos speichern und stückweise ausliefern) über die kleine Testseite videotest/.
// Eigener Server auf 127.0.0.1, weil der Service Worker nicht mit file:// geht.
const { chromium } = require("playwright");
const assert = require("node:assert");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const WURZEL = path.join(__dirname, "..");
const TYPEN = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mp4": "video/mp4" };
const VIDEO = fs.readFileSync(path.join(WURZEL, "videotest", "video.mp4"));

// Eigener Server je Test, damit alle gleichzeitig laufen können. lage.anfragen zählt die Videoabrufe,
// lage.abbrechen = true bricht das Video nach 1000 Bytes ab.
const neuerServer = lage => http.createServer((req, res) => {
  let name = new URL(req.url, "http://x").pathname.slice(1) || "index.html";
  const datei = name === "sw-medien.js" ? path.join(WURZEL, name) : path.join(WURZEL, "videotest", path.basename(name));
  if (!fs.existsSync(datei)) { res.writeHead(404); res.end(); return; }
  if (name === "video.mp4") {
    lage.anfragen++;
    res.writeHead(200, { "Content-Type": "video/mp4", "Content-Length": VIDEO.length });
    if (lage.abbrechen) { res.write(VIDEO.subarray(0, 1000), () => setTimeout(() => res.destroy(), 50)); return; }
    setTimeout(() => res.end(VIDEO), 80);
    return;
  }
  res.writeHead(200, { "Content-Type": TYPEN[path.extname(datei)] });
  res.end(fs.readFileSync(datei));
});

const tests = [];
const test = (name, fn) => tests.push({ name, fn });

// Öffnet die Seite, bis der Service Worker sie steuert, und leert danach Speicher und Zähler
async function bereit(page, url, lage) {
  await page.goto(url);
  await page.waitForFunction(() => navigator.serviceWorker.controller && document.getElementById("stand").dataset.stand === "gespeichert");
  await page.evaluate(() => { document.querySelector("video").removeAttribute("src"); return caches.delete("gymlog-videotest-medien"); });
  lage.anfragen = 0;
}

// Holt das Video in der Seite (über den Service Worker), wenn range gesetzt ist nur dieses Stück
const hole = (page, range) => page.evaluate(async range => {
  const r = await fetch("video.mp4", range ? { headers: { Range: range } } : {});
  return { status: r.status, bereich: r.headers.get("Content-Range"), typ: r.headers.get("Content-Type"), laenge: r.headers.get("Content-Length"), bytes: [...new Uint8Array(await r.arrayBuffer())] };
}, range);
const gespeichert = page => page.evaluate(async () => (await (await caches.open("gymlog-videotest-medien")).keys()).length);
const gleich = (r, von, bis) => assert.ok(Buffer.from(r.bytes).equals(VIDEO.subarray(von, bis)), "falsche Bytes");

test("video-ganz", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  const r = await hole(page);
  assert.strictEqual(r.status, 200);
  gleich(r, 0, VIDEO.length);
  assert.strictEqual(await gespeichert(page), 1);
});

test("video-stueck", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  const n = VIDEO.length;
  const kurz = await hole(page, "bytes=0-1");
  assert.deepStrictEqual([kurz.status, kurz.bereich, kurz.typ, kurz.laenge, kurz.bytes.length], [206, `bytes 0-1/${n}`, "video/mp4", "2", 2]);
  gleich(kurz, 0, 2);
  const ab = await hole(page, "bytes=100-");
  assert.deepStrictEqual([ab.status, ab.bereich], [206, `bytes 100-${n - 1}/${n}`]);
  gleich(ab, 100, n);
  const ende = await hole(page, "bytes=-50");
  assert.deepStrictEqual([ende.status, ende.bereich], [206, `bytes ${n - 50}-${n - 1}/${n}`]);
  gleich(ende, n - 50, n);
  const zuweit = await hole(page, "bytes=10-" + (n + 500));
  assert.strictEqual(zuweit.bereich, `bytes 10-${n - 1}/${n}`);
  const dahinter = await hole(page, `bytes=${n}-`);
  assert.deepStrictEqual([dahinter.status, dahinter.bereich], [416, `bytes */${n}`]);
  assert.strictEqual(lage.anfragen, 1, "nur einmal vom Server geholt");
});

test("video-offline", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  await hole(page);
  await context.setOffline(true);
  const r = await hole(page, "bytes=0-1");
  assert.strictEqual(r.status, 206);
  gleich(r, 0, 2);
});

test("video-doppelt", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  await Promise.all([hole(page), hole(page, "bytes=0-1")]);
  assert.strictEqual(lage.anfragen, 1);
});

test("video-speicher-voll", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  await context.serviceWorkers()[0].evaluate(() => { Cache.prototype.put = () => Promise.reject(new Error("voll")); });
  const r = await hole(page);
  assert.strictEqual(r.status, 200);
  gleich(r, 0, VIDEO.length);
});

test("video-abbruch", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  lage.abbrechen = true;
  assert.strictEqual(await hole(page).then(() => "da", () => "fehler"), "fehler");
  assert.strictEqual(await gespeichert(page), 0, "kein halbes Video im Speicher");
  lage.abbrechen = false;
  assert.strictEqual((await hole(page)).status, 200, "danach neuer Versuch");
});

test("aufraeumen", async (page, url, context, lage) => {
  await bereit(page, url, lage);
  await hole(page);
  await page.evaluate(async () => (await caches.open("gymlog-videotest-medien")).put("alt-0000.mp4", new Response("x")));
  await context.serviceWorkers()[0].evaluate(() => raeumeMedienAuf(["./video.mp4"]));
  assert.strictEqual(await gespeichert(page), 1);
  await context.setOffline(true);
  assert.strictEqual((await hole(page)).status, 200, "das behaltene Video ist noch da");
});

test("seite-offline", async (page, url, context, lage) => {
  await page.goto(url);
  await page.waitForFunction(() => document.getElementById("stand").dataset.stand === "gespeichert");
  await context.setOffline(true);
  await page.reload();
  await page.waitForFunction(() => document.getElementById("stand").dataset.stand === "offline", null, { timeout: 8000 });
  assert.strictEqual(await page.textContent("#stand"), "Läuft ohne Internet ✓");
  assert.strictEqual(await page.evaluate(() => localStorage.length), 0, "fasst den Speicher von GymLog nicht an");
});

(async () => {
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  const ergebnisse = await Promise.all(tests.map(async t => {
    const lage = { anfragen: 0, abbrechen: false };
    const server = neuerServer(lage);
    await new Promise(ok => server.listen(0, "127.0.0.1", ok));
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    let fehler = null;
    try { await t.fn(page, `http://127.0.0.1:${server.address().port}/`, context, lage); } catch (e) { fehler = String(e.message).split("\n")[0]; }
    console.log(fehler ? `✗ ${t.name}: ${fehler}` : `✓ ${t.name}`);
    await context.close();
    server.close();
    return fehler === null;
  }));
  await browser.close();
  process.exit(ergebnisse.every(Boolean) ? 0 : 1);
})();

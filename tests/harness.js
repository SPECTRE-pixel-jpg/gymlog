// Gemeinsamer Mini-Testlauf (Node + Playwright + node:assert).
const { chromium } = require("playwright");
const assert = require("node:assert");

const path = require("node:path");
const { pathToFileURL } = require("node:url");

// Die App liegt eine Ebene über dem tests-Ordner
const URL = pathToFileURL(path.join(__dirname, "..", "gym-app.html")).href;
const filter = process.argv[2] || "";
const teil = (process.env.TEIL || "0/1").split("/").map(Number);   // z. B. TEIL=1/3: nur jeder dritte Test ab dem zweiten (zum gleichzeitigen Laufen)
const tests = [];

// Meldet einen Test an
// opts.offline = true blockiert die CDN-Bibliotheken (für Offline-Tests); sonst werden sie auf lokale Kopien umgeleitet
function test(name, fn, opts) { tests.push({ name, fn, opts: opts || {} }); }

// Lokale Kopien der CDN-Bibliotheken aus node_modules (gleiche Versionen wie in der App)
const CDN_DATEIEN = {
  "https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.js": path.join(__dirname, "..", "node_modules", "chart.js", "dist", "chart.umd.js"),
  "https://unpkg.com/body-muscles@1.0.0/dist/umd/body-muscles.umd.min.js": path.join(__dirname, "..", "node_modules", "body-muscles", "dist", "umd", "body-muscles.umd.min.js")
};

// Leitet die CDN-Adressen auf die lokalen Dateien um oder blockiert sie (offline)
async function richteCdnEin(context, offline) {
  for (const [adresse, datei] of Object.entries(CDN_DATEIEN)) {
    await context.route(adresse, (route) => offline
      ? route.abort()
      : route.fulfill({ path: datei, contentType: "application/javascript" }));
  }
}

// Führt alle angemeldeten Tests aus (frischer Context je Test, 390x844)
function laufeTests() {
return (async () => {
  // Auf Windows: das installierte Google Chrome nutzen (kein eigener Browser-Download nötig)
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  let fehler = 0;
  for (const [nr, t] of tests.entries()) {
    if (nr % teil[1] !== teil[0]) continue;
    if (filter && !t.name.includes(filter)) continue;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: t.opts.locale || "de-DE" });   // Handysprache, entscheidet über die Sprache neuer Nutzer
    await richteCdnEin(context, t.opts.offline === true);
    const page = await context.newPage();
    const seitenFehler = [];
    page.on("pageerror", (e) => seitenFehler.push(e.message));
    page.on("dialog", (d) => d.accept());
    try {
      await page.goto(URL);
      await t.fn(page);
      assert.deepStrictEqual(seitenFehler, [], "pageerror: " + seitenFehler.join("; "));
      console.log("✓ " + t.name);
    } catch (e) {
      fehler++;
      console.log("✗ " + t.name + ": " + String(e.message).split("\n")[0]);
    }
    await context.close();
  }
  await browser.close();
  process.exit(fehler ? 1 : 0);
})();
}

module.exports = { test, laufeTests, CDN_DATEIEN, APP_DATEI: path.join(__dirname, "..", "gym-app.html") };

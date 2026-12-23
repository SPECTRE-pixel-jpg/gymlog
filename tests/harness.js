// Gemeinsamer Mini-Testlauf (Node + Playwright + node:assert).
const { chromium } = require("playwright");
const assert = require("node:assert");

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { neuesFirebase, richteFirebaseEin } = require("./firebase-nachbau");

// Die App liegt eine Ebene über dem tests-Ordner
const URL = pathToFileURL(path.join(__dirname, "..", "gym-app.html")).href;
const filter = process.argv[2] || "";
const teil = (process.env.TEIL || "0/1").split("/").map(Number);   // z. B. TEIL=1/3: nur jeder dritte Test ab dem zweiten (zum gleichzeitigen Laufen)
const tests = [];

// Meldet einen Test an
// opts.buddys = true lädt die App mit nachgebautem Firebase; der Test bekommt es als zweiten Wert: fn(page, fb)
// opts.nutzung = true (zusammen mit buddys) schaltet die Nutzungszählung ein, die sonst nur unter https läuft
// opts.ohneFirebase = true lädt sie mit leeren Firebase-Angaben. An das echte Firebase geht in keinem Test eine Anfrage.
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

// Kopien der App mit den Firebase-Angaben des Nachbaus und mit leeren Angaben
function appKopien() {
  const zeile = /const BUDDYS_FIREBASE = \{ projekt: "[^"]*", apiKey: "[^"]*" \};/;
  const html = fs.readFileSync(path.join(__dirname, "..", "gym-app.html"), "utf8");
  assert.ok(zeile.test(html), "Zeile BUDDYS_FIREBASE fehlt");
  const ordner = fs.mkdtempSync(path.join(os.tmpdir(), "gymlog-buddys-"));
  const hier = 'const NUTZUNG_HIER = location.protocol === "https:";';
  assert.ok(html.includes(hier), "Zeile NUTZUNG_HIER fehlt");
  const schreibe = (datei, projekt, apiKey, quelle = html) => {
    fs.writeFileSync(path.join(ordner, datei), quelle.replace(zeile, 'const BUDDYS_FIREBASE = { projekt: "' + projekt + '", apiKey: "' + apiKey + '" };'));
    return pathToFileURL(path.join(ordner, datei)).href;
  };
  return { ordner, mit: schreibe("mit.html", "test-projekt", "test-schluessel"), ohne: schreibe("ohne.html", "", ""),
    nutzung: schreibe("nutzung.html", "test-projekt", "test-schluessel", html.replace(hier, "const NUTZUNG_HIER = true;")) };
}

// Führt alle angemeldeten Tests aus (frischer Context je Test, 390x844)
function laufeTests() {
return (async () => {
  // Auf Windows: das installierte Google Chrome nutzen (kein eigener Browser-Download nötig)
  const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || "chrome" });
  let fehler = 0;
  const kopien = tests.some((t) => t.opts.buddys || t.opts.ohneFirebase) ? appKopien() : null;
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
      const fb = t.opts.buddys ? neuesFirebase() : null;
      if (fb) await richteFirebaseEin(context, fb);
      else await context.route(/^https:\/\/[a-z]+\.googleapis\.com\//, (route) => route.abort());
      await page.goto(fb && t.opts.nutzung ? kopien.nutzung : fb ? kopien.mit : t.opts.ohneFirebase ? kopien.ohne : URL);
      await t.fn(page, fb);
      assert.deepStrictEqual(seitenFehler, [], "pageerror: " + seitenFehler.join("; "));
      console.log("✓ " + t.name);
    } catch (e) {
      fehler++;
      console.log("✗ " + t.name + ": " + String(e.message).split("\n")[0]);
    }
    await context.close();
  }
  await browser.close();
  if (kopien) fs.rmSync(kopien.ordner, { recursive: true, force: true });
  process.exit(fehler ? 1 : 0);
})();
}

// Sucht auf der Seite nach deutschen Resten: sichtbare Texte, Beschriftungen für Vorleseprogramme und Platzhalter
const deutscheReste = (page) => page.evaluate(() => {
  const woerter = /[äöüßÄÖÜ„“]|\b(und|oder|nicht|kein|keine|noch|Satz|Sätze|Wdh|Woche|Wochen|Tag|Tage|Training läuft|von|zuletzt|heute|gestern|vor|Mo|Di|Mi|Do|Fr|Sa|So|Dez|Dezember|Jan|KW|eigene|Muskel|Muskeln|Gewicht|Datum|Heute|Diese|Neue|Pause|starten|Abbrechen|Speichern)\b/;
  const funde = [];
  const pruefe = (text, wo) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t === "" || t === "Deutsch" || t.includes("Vulović")) return;
    if (woerter.test(t) || (EN[t] !== undefined && EN[t] !== t)) funde.push(wo + ": " + t);
  };
  const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (gang.nextNode()) {
    const e = gang.currentNode.parentElement;
    if (e.closest("script, style")) continue;
    if (e.closest(".tab") && !e.closest(".tab.sichtbar")) continue;   // andere Bereiche werden erst beim Öffnen neu gezeichnet
    pruefe(gang.currentNode.textContent, e.tagName);
  }
  document.querySelectorAll("[aria-label], [placeholder], [title]").forEach((e) => {
    if (e.closest(".tab") && !e.closest(".tab.sichtbar")) return;
    for (const a of ["aria-label", "placeholder", "title"]) if (e.hasAttribute(a)) pruefe(e.getAttribute(a), a);
  });
  document.querySelectorAll(".tab.sichtbar input[type=text]").forEach((e) => pruefe(e.value, "Feld"));
  return funde;
});

module.exports = { test, laufeTests, deutscheReste, CDN_DATEIEN, APP_DATEI: path.join(__dirname, "..", "gym-app.html") };

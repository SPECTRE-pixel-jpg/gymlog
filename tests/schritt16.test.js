// Tests für Schritt 16: Bilder im Split-Editor, in "Deine Übungen" und bei den effektiven Sätzen, Übersicht einer Übung im Fortschritt.
// Aufruf: node tests/schritt16.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const harness = require("./harness");
const test = (name, fn) => harness.test(name, async page => { page.setDefaultTimeout(6000); await fn(page); });

// Fünf Trainings mit Latzug und Bankdips, das neueste zuletzt; zeigt danach den Bereich
const trainings = (page, tab, anzahl = 5) => page.evaluate(([tab, anzahl]) => {
  for (let i = 0; i < anzahl; i++) daten.trainings.push({ id: "t" + i, datum: datumPlusTage(heuteDatum(), i - anzahl + 1), start: null, ende: null, uebungen: [{ uebungId: "latzug", saetze: [{ wdh: 8, kg: 50 + i }] }, { uebungId: "bank-dips", saetze: [{ wdh: 8, kg: 0 }] }] });
  speichereDaten();
  zeigeTab(tab);
}, [tab, anzahl]);
const editor = page => page.evaluate(() => {
  daten.splits = [{ id: "s1", name: "Test", tage: [{ id: "d1", name: "A", uebungen: ["latzug", "bank-dips", "trizepsdruecken"] }] }];
  speichereDaten();
  oeffneSplitEditor("s1");
});

test("split-editor-bilder", async (page) => {
  await editor(page);
  assert.strictEqual(await page.locator("#splitedit-liste .split-uebung .vorschau").count(), 3);
  assert.strictEqual(await page.locator("#splitedit-liste .vorschau img").count(), 2);
  assert.strictEqual(await page.locator("#splitedit-liste .vorschau svg.figur").count(), 1);
  // Verschieben: das Bild wandert mit
  await page.click('#splitedit-liste [data-aktion="ue-runter"][data-ue="0"]');
  assert.deepStrictEqual(await page.$$eval("#splitedit-liste .vorschau", l => l.map(e => e.dataset.id)), ["bank-dips", "latzug", "trizepsdruecken"]);
});

test("split-editor-bild-tippen", async (page) => {
  // Details ansehen, ohne dass Ungespeichertes verloren geht
  await editor(page);
  await page.fill("#splitedit-name", "Neuer Name");
  await page.click('#splitedit-liste .vorschau[data-id="latzug"]');
  assert.ok(await page.isVisible("#uebung-info video"));
  await page.click("#info-zurueck");
  assert.strictEqual(await page.inputValue("#splitedit-name"), "Neuer Name");
  assert.strictEqual(await page.locator("#splitedit-liste .split-uebung").count(), 3);
});

test("split-editor-schmal", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: ":root { --pt: 1.36px !important; }" });
  await editor(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  const raus = await page.$$eval(".split-uebung", l => l.filter(z => z.scrollWidth > z.clientWidth || z.querySelector(".split-uebung-name").clientWidth < 60).map(z => z.textContent));
  assert.deepStrictEqual(raus, []);
});

test("deine-uebungen-bilder", async (page) => {
  await trainings(page, "fortschritt");
  assert.strictEqual(await page.locator(".fortschritt-karte .vorschau").count(), 2);
  assert.strictEqual(await page.locator(".fortschritt-karte .vorschau img").count(), 1);
  assert.strictEqual(await page.locator("button button").count(), 0);
  // die ganze Zeile führt zur Übersicht, auch das Bild
  await page.click('.fortschritt-karte .vorschau[data-id="latzug"]');
  assert.strictEqual(await page.textContent("#tab-fortschritt .detail-titel"), "Latzug");
  assert.strictEqual(await page.isVisible("#uebung-info"), false);
});

test("deine-uebungen-geloeschte-uebung", async (page) => {
  await page.evaluate(() => { daten.trainings.push({ id: "x", datum: heuteDatum(), start: null, ende: null, uebungen: [{ uebungId: "gibt-es-nicht", saetze: [{ wdh: 8, kg: 50 }] }] }); zeigeTab("fortschritt"); });
  assert.strictEqual(await page.locator(".fortschritt-karte .vorschau").count(), 1);
  await page.click(".fortschritt-karte");
  assert.strictEqual(await page.textContent("#tab-fortschritt .detail-titel"), "gibt-es-nicht");
});

test("uebersicht-reihenfolge", async (page) => {
  await trainings(page, "fortschritt");
  await page.click('.fortschritt-karte[data-id="latzug"]');
  const y = await page.evaluate(() => ["video", ".info-karte", ".verlauf-karte", ".best-gross", "#chart-verlauf-karte"].map(s => document.querySelector("#tab-fortschritt " + s).getBoundingClientRect().top));
  assert.deepStrictEqual(y, y.slice().sort((a, b) => a - b));
  await page.waitForFunction(() => document.querySelector("#tab-fortschritt video").currentTime > 0.1);
});

test("uebersicht-letzte-trainings", async (page) => {
  await trainings(page, "fortschritt");
  await page.click('.fortschritt-karte[data-id="latzug"]');
  const sichtbar = () => page.locator("#tab-fortschritt .verlauf-eintrag:visible").count();
  assert.ok((await page.textContent(".verlauf-karte")).includes("Letzte Trainings"));
  assert.strictEqual(await sichtbar(), 3);
  assert.ok((await page.locator(".verlauf-eintrag").first().textContent()).includes("54"), "neuestes zuerst");
  await page.click('#tab-fortschritt [data-aktion="verlauf-alle"]');
  assert.strictEqual(await sichtbar(), 5);
  assert.strictEqual(await page.isVisible('#tab-fortschritt [data-aktion="verlauf-alle"]'), false);
});

test("uebersicht-wenige-trainings", async (page) => {
  await trainings(page, "fortschritt", 3);
  await page.click('.fortschritt-karte[data-id="latzug"]');
  assert.strictEqual(await page.locator('[data-aktion="verlauf-alle"]').count(), 0);
});

test("detailseite-letzte-trainings", async (page) => {
  await trainings(page, "start");
  await page.evaluate(() => oeffneUebungsInfo("latzug"));
  assert.strictEqual(await page.locator("#uebung-info .verlauf-eintrag:visible").count(), 3);
  await page.click('#uebung-info [data-aktion="verlauf-alle"]');
  assert.strictEqual(await page.locator("#uebung-info .verlauf-eintrag:visible").count(), 5);
});

test("uebersicht-video-haelt-an", async (page) => {
  await trainings(page, "fortschritt");
  await page.click('.fortschritt-karte[data-id="latzug"]');
  await page.waitForFunction(() => !document.querySelector("#tab-fortschritt video").paused);
  await page.click('nav.leiste button[data-tab="log"]');
  assert.ok(await page.evaluate(() => document.querySelector("#tab-fortschritt video")?.paused ?? true));
});

test("muskel-bilder", async (page) => {
  await trainings(page, "muskeln");
  const zeilen = await page.$$eval("#muskeln-liste .muskel-zeile", l => l.map(z => [z.dataset.muskel, z.querySelector(".muskel-bild img")?.getAttribute("src")]));
  assert.ok(zeilen.length >= 5);
  const bilder = await page.evaluate(() => MUSKEL_BILDER);
  for (const [muskel, src] of zeilen) assert.strictEqual(src, bilder[muskel][0], muskel);
  await page.waitForFunction(() => [...document.querySelectorAll(".muskel-bild img")].every(i => i.naturalWidth > 0));
});

test("muskel-bilder-vollstaendig", async (page) => {
  const { muskeln, bilder } = await page.evaluate(() => ({ muskeln: MUSKELN, bilder: MUSKEL_BILDER }));
  assert.deepStrictEqual(Object.keys(bilder).sort(), muskeln.slice().sort());
  assert.strictEqual(new Set(Object.values(bilder).map(b => b[0])).size, 15);
  for (const [d] of Object.values(bilder)) assert.ok(fs.existsSync(path.join(__dirname, "..", d)), d);
});

test("muskel-liste-kompakt", async (page) => {
  await trainings(page, "muskeln");
  await page.click('[data-zeitraum="7tage"]');   // unabhängig vom Wochentag
  const hoehen = await page.$$eval("#muskeln-liste .muskel-zeile", l => l.map(z => z.offsetHeight));
  assert.ok(hoehen.every(h => h <= 62), hoehen.join());
  assert.strictEqual(await page.locator('.muskel-zeile[data-muskel="Rücken (Lat)"] .muskel-wert').innerText(), "5 Sätze");
});

test("start-ohne-uebungstext", async (page) => {
  await page.evaluate(() => { daten.splits = [{ id: "s1", name: "Test", tage: [{ id: "d1", name: "Anterior", uebungen: ["latzug", "bank-dips"] }, { id: "d2", name: "Leer", uebungen: ["gibt-es-nicht"] }] }]; daten.aktiverSplitId = "s1"; speichereDaten(); zeigeTab("start"); });
  const text = await page.innerText("#tab-start .held");
  assert.ok(text.includes("Anterior") && text.includes("Anterior starten"), text);
  assert.ok(!text.includes("Latzug") && !text.includes("Bankdips"), text);
  await page.click("#btn-tag-starten");
  assert.strictEqual(await page.locator(".kachel[data-ueb]").count(), 2, "die Übungen sind trotzdem im Training");
  // ein Tag ohne Übungen sagt das weiterhin
  await page.evaluate(() => { daten.laufend = null; daten.splits[0].tage.shift(); speichereDaten(); zeigeTab("start"); });
  assert.ok((await page.innerText("#tab-start .held")).includes("Dieser Tag hat keine Übungen mehr."));
});

test("muskel-bild-kaputt", async (page) => {
  await page.evaluate(() => { MUSKEL_BILDER["Rücken (Lat)"][0] = "medien/fehlt.webp"; });
  await trainings(page, "muskeln");
  await page.waitForSelector('.muskel-zeile[data-muskel="Rücken (Lat)"] .muskel-bild svg.figur');
});

test("muskeln-schmal-und-englisch", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: ":root { --pt: 1.36px !important; }" });
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; speichereDaten(); wendeSpracheAn(); });
  await trainings(page, "muskeln");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.evaluate(() => zeigeTab("fortschritt"));
  await page.click('.fortschritt-karte[data-id="latzug"]');
  const text = await page.textContent("#tab-fortschritt");
  assert.ok(text.includes("Recent Workouts") && text.includes("Show all 5"), text.slice(0, 300));
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

harness.laufeTests();

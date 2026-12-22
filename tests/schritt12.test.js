// Tests für Schritt 12: Gewicht auf der Startseite eintragen, Anzeige in Log und Kalender, Muskeln-Karte weiter oben.
// Aufruf: node tests/schritt12.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

const tab = (page, name) => page.click('nav.leiste button[data-tab="' + name + '"]');
const heute = (page) => page.evaluate(() => datumText(new Date()));
async function trageEin(page, kg) {
  await page.click('[data-aktion="gewicht-oeffnen"]');
  await page.fill("#start-kg", kg);
  await page.click("#start-gewicht-form button");
}
const training = (page, datum) => page.evaluate((d) => { daten.trainings.push({ id: "t" + d, datum: d, start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); }, datum);
const klassen = (page, datum) => page.getAttribute('#log-kalender [data-datum="' + datum + '"]', "class");

test("start-reihenfolge", async (page) => {
  const y = await page.evaluate(() => ["#btn-nachtragen", '[data-aktion="gewicht-oeffnen"]', "#start-figur-karte", "#start-streak-karte", "#start-rekorde"].map((s) => document.querySelector(s).getBoundingClientRect().top));
  assert.deepStrictEqual(y, y.slice().sort((a, b) => a - b));
});

test("gewicht-start-bis-einstellungen", async (page) => {
  await trageEin(page, "82,5");
  const d = await heute(page);
  assert.deepStrictEqual(await page.evaluate(() => daten.gewichte), [{ datum: d, kg: 82.5 }]);
  assert.strictEqual(await page.locator("#start-kg").count(), 0, "Feld schließt sich");
  assert.ok((await page.textContent('[data-aktion="gewicht-oeffnen"]')).includes("82,5"));
  await page.reload();
  await page.click("#btn-einstellungen");
  assert.strictEqual(await page.inputValue("#set-gewicht"), "82,5");
  // ohne Training: Log und Kalender zeigen das Gewicht trotzdem
  await tab(page, "log");
  assert.ok((await page.textContent(".log-gewicht")).includes("82,5"));
  assert.ok(/gewogen/.test(await klassen(page, d)) && !/trainiert/.test(await klassen(page, d)));
  // am selben Tag noch einmal: ersetzt; Eingabetaste geht auch
  await tab(page, "start");
  await page.click('[data-aktion="gewicht-oeffnen"]');
  await page.fill("#start-kg", "82");
  await page.press("#start-kg", "Enter");
  assert.deepStrictEqual(await page.evaluate(() => [daten.gewichte.length, daten.einstellungen.koerpergewicht]), [1, 82]);
});

test("gewicht-start-fehler", async (page) => {
  for (const kg of ["", "20", "abc"]) {
    await page.evaluate(() => zeigeTab("start"));
    await trageEin(page, kg);
    assert.ok((await page.textContent("#meldung-start-gewicht")).includes("zwischen 30 und 250"), kg);
  }
  assert.deepStrictEqual(await page.evaluate(() => [daten.gewichte, daten.einstellungen.koerpergewicht]), [[], null]);
});

test("gewicht-aus-einstellungen-im-log", async (page) => {
  await page.click("#btn-einstellungen");
  await page.fill("#set-gewicht", "79");
  await page.click('[data-aktion="einstellungen-speichern"]');
  await tab(page, "log");
  assert.ok((await page.textContent(".log-gewicht")).includes("79"));
});

test("log-reihenfolge-farben-loeschen", async (page) => {
  const d = await heute(page);
  const tage = await page.evaluate((x) => [datumPlusTage(x, -40), datumPlusTage(x, -39)], d);
  await training(page, tage[0]);
  await training(page, d);
  await page.evaluate((t) => trageGewichtEin(t, 81), tage[1]);
  await trageEin(page, "80");
  await tab(page, "log");
  const karten = await page.evaluate(() => Array.from(document.querySelectorAll("#tab-log .karte[data-datum]")).map((k) => [k.classList.contains("log-gewicht"), k.dataset.datum]));
  assert.deepStrictEqual(karten, [[false, d], [true, d], [true, tage[1]], [false, tage[0]]]);
  // beides am selben Tag; Farben von Training und Gewicht unterscheiden sich in jedem Thema
  assert.ok(/trainiert gewogen/.test(await klassen(page, d)));
  const farben = await page.evaluate(() => Object.keys(FARBTHEMEN).map((t) => { wendeThemaAn(t); return [cssFarbe("--gewicht"), cssFarbe("--orange")]; }));
  farben.forEach(([g, o]) => assert.ok(g && g !== o));
  // löschen: das Gewicht davor gilt wieder, auch in den Einstellungen
  await page.locator('.log-gewicht [data-aktion="gewicht-loeschen"]').first().click();
  assert.strictEqual(await page.locator(".log-gewicht").count(), 1);
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.koerpergewicht), 81);
  assert.ok(!/gewogen/.test(await klassen(page, d)));
});

test("stiller-startwert-nicht-im-log", async (page) => {
  // das alte Gewicht wird beim ersten Eintrag für frühere Trainings festgehalten, ist aber kein eigener Eintrag
  const alt = await page.evaluate(() => datumPlusTage(datumText(new Date()), -3));
  await training(page, alt);
  await page.evaluate(() => { daten.einstellungen.koerpergewicht = 85; speichereDaten(); zeigeStart(); });
  await trageEin(page, "80");
  await page.reload();
  assert.deepStrictEqual(await page.evaluate((a) => [daten.gewichte.length, gewichtAm(a)], alt), [2, 85]);
  await tab(page, "log");
  assert.strictEqual(await page.locator(".log-gewicht").count(), 1);
});

test("gewicht-schmal-und-englisch", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; speichereDaten(); wendeSpracheAn(); zeigeTab("start"); });
  await page.click('[data-aktion="gewicht-oeffnen"]');
  const breit = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  assert.strictEqual(await breit(), false);
  await page.fill("#start-kg", "82.5");
  await page.click("#start-gewicht-form button");
  await tab(page, "log");
  assert.ok((await page.textContent(".log-gewicht")).includes("Bodyweight 82.5"));
  assert.strictEqual(await breit(), false);
});

test("log-datum-ohne-komma-vom-browser", async (page) => {
  // manche Browser (iPhone) schreiben "Di. 22.12.2026" ohne Komma: im Log stand dann "undefined" vor der Dauer
  await page.evaluate(() => {
    const alt = Date.prototype.toLocaleDateString;
    Date.prototype.toLocaleDateString = function (...a) { return alt.apply(this, a).replace("., ", ". "); };
    daten.trainings.push({ id: "a", datum: "2026-12-22", start: 1, ende: 2700001, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] });
    trageGewichtEin("2026-12-20", 80);
  });
  const lies = () => page.evaluate(() => { zeigeTab("log"); return Array.from(document.querySelectorAll(".log-datum")).map((e) => e.textContent.replace(/\u00a0/g, " ")); });
  assert.deepStrictEqual(await lies(), ["Di., 22.12.2026 · 45 min", "So., 20.12.2026"]);
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; });
  assert.deepStrictEqual(await lies(), ["Tue, 22 Dec 2026 · 45 min", "Sun, 20 Dec 2026"]);
});

test("fortschritt-untertext-ohne-zuletzt", async (page) => {
  await training(page, "2026-12-21");
  await tab(page, "fortschritt");
  assert.strictEqual((await page.locator(".fortschritt-info").first().textContent()).replace(/\u00a0/g, " "), "1× trainiert · Mo., 21.12.2026");
});

laufeTests();

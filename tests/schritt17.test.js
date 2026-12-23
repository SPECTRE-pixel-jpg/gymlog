// Tests für Schritt 17: Körpergewicht und eine feste Übung als Diagramm direkt im Bereich Fortschritt.
// Aufruf: node tests/schritt17.test.js [Namensfilter]
const assert = require("node:assert");
const harness = require("./harness");
const test = (name, fn, opts) => harness.test(name, async page => { page.setDefaultTimeout(6000); await fn(page); }, opts);

// Drei Trainings mit Bankdrücken und Latzug, dazu Gewichte im Abstand von 10 und 20 Tagen
const fuelle = (page, { gewichte = [[-30, 78], [-20, 77.5], [0, 76]] } = {}) => page.evaluate(g => {
  for (let i = 0; i < 3; i++) daten.trainings.push({ id: "t" + i, datum: datumPlusTage(heuteDatum(), i - 2), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 + i * 5 }] }, { uebungId: "latzug", saetze: [{ wdh: 8, kg: 50 }] }] });
  daten.gewichte = g.map(([tage, kg]) => ({ datum: datumPlusTage(heuteDatum(), tage), kg }));
  if (g.length > 0) daten.einstellungen.koerpergewicht = g[g.length - 1][1];
  speichereDaten();
  zeigeTab("fortschritt");
}, gewichte);
const punkte = (page, id) => page.evaluate(i => Chart.getChart(i).data.datasets[0].data, id);
async function waehle(page, id) {
  await page.click('#tab-fortschritt [data-aktion="graph-waehlen"]');
  await page.click(`#auswahl-liste .auswahl-eintrag[data-id="${id}"]`);
}

test("gewicht-graph", async (page) => {
  await fuelle(page);
  // Abstände nach Tagen, nicht nach Einträgen
  assert.deepStrictEqual(await punkte(page, "chart-koerper"), [{ x: 0, y: 78 }, { x: 10, y: 77.5 }, { x: 30, y: 76 }]);
  const text = (await page.innerText("#koerper-karte")).replace(/\u00a0/g, " ");
  assert.ok(text.includes("Körpergewicht") && text.includes("76") && text.includes("−2 kg seit"), text);
});

test("gewicht-graph-wenige-eintraege", async (page) => {
  await fuelle(page, { gewichte: [[0, 76]] });
  assert.ok((await page.innerText("#koerper-karte")).includes("Ab 2 Einträgen siehst du hier eine Kurve."));
  assert.strictEqual(await page.locator("#chart-koerper").count(), 0);
});

test("gewicht-graph-ohne-training", async (page) => {
  await page.evaluate(() => { daten.gewichte = [{ datum: datumPlusTage(heuteDatum(), -3), kg: 70 }, { datum: heuteDatum(), kg: 71 }]; speichereDaten(); zeigeTab("fortschritt"); });
  assert.ok(await page.isVisible("#chart-koerper"));
  assert.strictEqual(await page.locator('[data-aktion="graph-waehlen"]').count(), 0);
});

test("uebung-fest-anzeigen", async (page) => {
  await fuelle(page);
  assert.strictEqual(await page.locator("#graph-karte").count(), 0);
  await waehle(page, "bankdruecken");
  assert.deepStrictEqual(await punkte(page, "chart-graph"), [60, 65, 70]);
  assert.ok((await page.innerText("#graph-karte")).includes("Bankdrücken"));
  // unter Statistik und Gewicht, über "Deine Übungen"
  const y = await page.evaluate(() => ["#statistik-karte", "#koerper-karte", "#graph-karte", ".fortschritt-karte"].map(s => document.querySelector(s).getBoundingClientRect().top));
  assert.deepStrictEqual(y, y.slice().sort((a, b) => a - b));
  // bleibt nach Neuladen
  await page.reload();
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  assert.deepStrictEqual(await punkte(page, "chart-graph"), [60, 65, 70]);
});

test("fokus-uebung-vor-der-auswahl", async (page) => {
  await fuelle(page);
  assert.strictEqual((await page.innerText('[data-aktion="graph-waehlen"]')).trim(), "Fokus-Übung");
  await page.click('[data-aktion="graph-waehlen"]');
  assert.ok(await page.isVisible("#auswahl"));
});

test("uebung-graph-umschalten", async (page) => {
  await fuelle(page);
  await waehle(page, "bankdruecken");
  await page.click('#graph-karte [data-art="volumen"]');
  assert.deepStrictEqual(await punkte(page, "chart-graph"), [480, 520, 560]);
  assert.strictEqual(await page.textContent("#graph-karte .segment .aktiv"), "Volumen");
});

test("uebung-graph-aendern-und-entfernen", async (page) => {
  await fuelle(page);
  await waehle(page, "bankdruecken");
  await page.click('#graph-karte [data-aktion="graph-waehlen"]');
  await page.click('#auswahl-liste .auswahl-eintrag[data-id="latzug"]');
  assert.deepStrictEqual(await punkte(page, "chart-graph"), [50, 50, 50]);
  await page.click('[data-aktion="graph-weg"]');
  assert.strictEqual(await page.locator("#graph-karte").count(), 0);
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.getItem("gymlog_daten")).einstellungen.graphUebung), null);
  assert.ok(await page.isVisible('[data-aktion="graph-waehlen"]'));
});

test("uebung-graph-zur-uebersicht", async (page) => {
  await fuelle(page);
  await waehle(page, "bankdruecken");
  await page.click('#graph-karte [data-aktion="detail"]');
  assert.strictEqual(await page.textContent("#tab-fortschritt .detail-titel"), "Bankdrücken");
  await page.click('#tab-fortschritt [data-aktion="alle"]');
  assert.ok(await page.isVisible("#chart-graph"));
});

test("uebung-graph-ohne-daten", async (page) => {
  await fuelle(page);
  await waehle(page, "kreuzheben");
  assert.ok((await page.innerText("#graph-karte")).includes("Ab 2 Trainings siehst du hier eine Kurve."));
});

test("uebung-graph-geloescht-oder-kaputt", async (page) => {
  await fuelle(page);
  for (const wert of ["gibt-es-nicht", 42, { a: 1 }]) {
    await page.evaluate(w => { const d = JSON.parse(localStorage.getItem("gymlog_daten")); d.einstellungen.graphUebung = w; localStorage.setItem("gymlog_daten", JSON.stringify(d)); }, wert);
    await page.reload();
    await page.click('nav.leiste button[data-tab="fortschritt"]');
    assert.strictEqual(await page.evaluate(() => daten.trainings.length), 3, "Trainings bleiben");
    assert.strictEqual(await page.locator("#graph-karte").count(), 0);
  }
});

test("alte-daten-ohne-graph", async (page) => {
  // Stand vor v0.21 ohne das neue Feld
  await fuelle(page);
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("gymlog_daten")); delete d.einstellungen.graphUebung; localStorage.setItem("gymlog_daten", JSON.stringify(d)); });
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => [daten.trainings.length, daten.gewichte.length, daten.einstellungen.graphUebung]), [3, 3, null]);
});

test("graphen-ohne-internet", async (page) => {
  await fuelle(page);
  await waehle(page, "bankdruecken");
  assert.strictEqual(await page.locator("#tab-fortschritt .chart-hinweis").count(), 3);
}, { offline: true });

test("graphen-schmal-und-englisch", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: ":root { --pt: 1.36px !important; }" });
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; speichereDaten(); wendeSpracheAn(); });
  await fuelle(page);
  await waehle(page, "schraegbank-multipresse");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.ok(/since/.test(await page.innerText("#koerper-karte")));
});

test("mesozyklus-untertitel-grau", async (page) => {
  // in v0.19 fehlte diese Formatierung
  await page.evaluate(() => { oeffneZyklusFormular(); starteZyklus(); });
  const r = await page.$eval("#tab-zyklus .fortschritt-muskeln", e => [getComputedStyle(e).color, getComputedStyle(document.querySelector("#tab-zyklus .detail-titel")).color]);
  assert.notStrictEqual(r[0], r[1]);
});

harness.laufeTests();

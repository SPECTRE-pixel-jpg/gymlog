// Tests für Schritt 5: Diagramme und Statistiken (Reihen, Serie, Fortschritt-Diagramm, Statistik-Karte, Muskel-Balken).
// Aufruf: node tests/schritt5.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const { test, laufeTests, CDN_DATEIEN, APP_DATEI } = require("./harness");

// Legt ein Training mit einer Übung an (saetze: [[wdh, kg], ...]); extra wird ins Training gemischt
async function legeTraining(page, id, datum, uebungId, saetze, extra) {
  await page.evaluate(([i, d, u, s, x]) => {
    daten.trainings.push(Object.assign({ id: i, datum: d, start: null, ende: null, uebungen: [{ uebungId: u, saetze: s.map(([wdh, kg]) => ({ wdh, kg })) }] }, x || {}));
    speichereDaten();
  }, [id, datum, uebungId, saetze, extra || null]);
}
// Datum relativ zu heute: n Tage ab dem Montag der aktuellen Woche (negativ = früher)
const ab = (page, n) => page.evaluate((x) => datumPlusTage(wochenStart(datumText(new Date())), x), n);
// Drei Bankdrück-Trainings mit steigendem Gewicht
async function dreiTrainings(page) {
  await legeTraining(page, "t1", "2026-12-07", "bankdruecken", [[8, 60], [8, 60]]);
  await legeTraining(page, "t2", "2026-12-10", "bankdruecken", [[8, 62.5], [6, 65]]);
  await legeTraining(page, "t3", "2026-12-14", "bankdruecken", [[5, 70]]);
}
const openDetail = async (page, id) => {
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  await page.click('[data-aktion="detail"][data-id="' + id + '"]');
};
const datenpunkte = (page, canvas) => page.evaluate((c) => { const ch = Chart.getChart(document.querySelector(c)); return ch ? Array.from(ch.data.datasets[0].data) : null; }, canvas);
const ueberlaeuft = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

// ===== Logik =====

test("reihe-gewicht", async (page) => {
  await dreiTrainings(page);
  const r = await page.evaluate(() => fortschrittsReihe("bankdruecken", "gewicht"));
  assert.deepStrictEqual(r.labels, ["07.12.", "10.12.", "14.12."]);
  assert.deepStrictEqual(r.werte, [60, 65, 70]);
});

test("reihe-1rm-und-volumen", async (page) => {
  await dreiTrainings(page);
  const r = await page.evaluate(() => ({ rm: fortschrittsReihe("bankdruecken", "1rm").werte, vol: fortschrittsReihe("bankdruecken", "volumen").werte }));
  // 60 × (1+8/30) = 76,0 · max(62,5 × 1,267 = 79,17; 65 × 1,2 = 78) → 79,0 · 70 × (1+5/30) = 81,67 → 81,5
  assert.deepStrictEqual(r.rm, [76, 79, 81.5]);
  // 2×8×60 · 8×62,5 + 6×65 · 5×70
  assert.deepStrictEqual(r.vol, [960, 890, 350]);
});

test("reihe-koerpergewicht", async (page) => {
  await legeTraining(page, "t1", "2026-12-07", "klimmzuege", [[8, 0]]);
  await legeTraining(page, "t2", "2026-12-14", "klimmzuege", [[6, 10]]);
  const r = await page.evaluate(() => ({ g: fortschrittsReihe("klimmzuege", "gewicht").werte, v: fortschrittsReihe("klimmzuege", "volumen").werte, kg: einstellung("koerpergewicht") }));
  assert.deepStrictEqual(r.g, [r.kg, r.kg + 10]);
  assert.deepStrictEqual(r.v, [8 * r.kg, 6 * (r.kg + 10)]);
});

test("wochen-reihe", async (page) => {
  await legeTraining(page, "a", await ab(page, 0), "bankdruecken", [[10, 50]]);
  await legeTraining(page, "b", await ab(page, -7), "bankdruecken", [[10, 40]]);
  await legeTraining(page, "c", await ab(page, -6), "bankdruecken", [[5, 40]]);
  await legeTraining(page, "d", await ab(page, -70), "bankdruecken", [[5, 40]]);   // außerhalb der 8 Wochen
  const r = await page.evaluate(() => ({ w: wochenReihe(), kw: kalenderwoche(datumText(new Date())), drei: wochenReihe(3).length }));
  assert.strictEqual(r.w.length, 8);
  assert.deepStrictEqual(r.w.map((x) => x.trainings), [0, 0, 0, 0, 0, 0, 2, 1]);
  assert.strictEqual(r.w[7].volumen, 500);
  assert.strictEqual(r.w[6].volumen, 600);
  assert.strictEqual(r.w[7].titel, "KW " + r.kw);
  assert.ok(r.w[0].von < r.w[7].von);
  assert.strictEqual(r.w[6].von, await ab(page, -7));
  assert.strictEqual(r.drei, 3);
});

test("serie", async (page) => {
  const trainings = async (wochen, anzahl, tag) => {
    for (let i = 0; i < anzahl; i++) await legeTraining(page, "w" + tag + (-wochen) + "-" + i, await ab(page, wochen * 7 + i), "bankdruecken", [[8, 50]]);
  };
  const serie = () => page.evaluate(() => serie());
  assert.strictEqual(await serie(), 0);
  // aktuelle Woche 1 Training, zwei Vorwochen je 3: die aktuelle Woche zählt noch nicht
  await trainings(0, 1, "x"); await trainings(-1, 3, "x"); await trainings(-2, 3, "x");
  assert.strictEqual(await serie(), 2);
  // aktuelle Woche erreicht das Ziel: zählt mit
  await page.evaluate(() => { daten.trainings.length = 0; });
  await trainings(0, 3, "y"); await trainings(-1, 3, "y"); await trainings(-2, 3, "y");
  assert.strictEqual(await serie(), 3);
  // Lücke (vorletzte Woche nur 2 Trainings) beendet die Serie
  await page.evaluate(() => { daten.trainings.length = 0; });
  await trainings(0, 3, "z"); await trainings(-1, 3, "z"); await trainings(-2, 2, "z"); await trainings(-3, 3, "z");
  assert.strictEqual(await serie(), 2);
  // anderes Ziel
  await page.evaluate(() => { daten.einstellungen.wochenZiel = 2; });
  assert.strictEqual(await serie(), 4);
});

test("muskel-haeufigkeit", async (page) => {
  await legeTraining(page, "a", "2026-12-14", "bankdruecken", [[8, 60]]);
  await legeTraining(page, "b", "2026-12-15", "bankdruecken", [[8, 60]]);
  const r = await page.evaluate(() => muskelUebersicht("2026-12-14", "2026-12-20"));
  assert.strictEqual(r.length, 15);
  assert.strictEqual(r.find((x) => x.muskel === "Brust").tage, 2);
  assert.strictEqual(r.find((x) => x.muskel === "Waden").tage, 0);
});

// ===== Oberfläche =====

test("diagramm-gerendert", async (page) => {
  await dreiTrainings(page);
  await openDetail(page, "bankdruecken");
  await page.waitForSelector("#chart-verlauf");
  assert.deepStrictEqual(await datenpunkte(page, "#chart-verlauf"), [60, 65, 70]);
  assert.strictEqual(await page.locator('[data-aktion="chart-art"].aktiv').innerText(), "Gewicht");
  await page.click('[data-aktion="chart-art"][data-art="1rm"]');
  assert.deepStrictEqual(await datenpunkte(page, "#chart-verlauf"), [76, 79, 81.5]);
  await page.click('[data-aktion="chart-art"][data-art="volumen"]');
  assert.deepStrictEqual(await datenpunkte(page, "#chart-verlauf"), [960, 890, 350]);
  assert.strictEqual(await page.locator('[data-aktion="chart-art"].aktiv').innerText(), "Volumen");
  assert.strictEqual(await ueberlaeuft(page), false);
});

test("diagramm-unter-2", async (page) => {
  await legeTraining(page, "t1", "2026-12-14", "bankdruecken", [[8, 60]]);
  await openDetail(page, "bankdruecken");
  assert.ok((await page.locator("#tab-fortschritt").innerText()).includes("Ab 2 Trainings siehst du hier eine Kurve."));
  assert.strictEqual(await page.locator("#chart-verlauf").count(), 0);
});

test("diagramm-offline", async (page) => {
  await dreiTrainings(page);
  // eins in dieser Woche, damit es im Tab Muskeln ein Diagramm gibt (seit v0.4 nur mit trainierten Muskeln)
  await legeTraining(page, "t4", await ab(page, 0), "bankdruecken", [[8, 60]]);
  assert.strictEqual(await page.evaluate(() => typeof Chart), "undefined");
  await openDetail(page, "bankdruecken");
  const text = await page.locator("#tab-fortschritt").innerText();
  assert.ok(text.includes("Diagramm braucht Internet beim Öffnen der App."));
  assert.ok(text.includes("Bestleistungen"));
  assert.strictEqual(await page.locator("#chart-verlauf").count(), 0);
  await page.click('[data-aktion="alle"]');
  assert.ok((await page.locator("#tab-fortschritt").innerText()).includes("Diagramm braucht Internet"));
  assert.strictEqual(await page.locator("#stat-serie").count(), 1);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.ok(!(await page.locator("#tab-muskeln").innerText()).includes("Diagramm braucht Internet"), "das Raster braucht keine Bibliothek");
  assert.strictEqual(await page.locator("#muskeln-liste").count(), 1);
}, { offline: true });

test("statistik-karte", async (page) => {
  await legeTraining(page, "a", await ab(page, 0), "bankdruecken", [[10, 50]]);          // 500 kg diese Woche
  await legeTraining(page, "b", await ab(page, -7), "bankdruecken", [[10, 40]]);         // 400 kg Vorwoche
  await legeTraining(page, "c", await ab(page, -14), "bankdruecken", [[10, 40]]);
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  await page.waitForSelector("#chart-wochen");
  const serieText = await page.locator("#stat-serie").innerText();
  assert.ok(/^0\s+Wochen/.test(serieText), serieText);
  assert.ok((await page.locator("#stat-volumen").innerText()).includes("500"));
  assert.strictEqual((await page.locator("#stat-veraenderung").innerText()).trim(), "+25 %");
  assert.deepStrictEqual(await datenpunkte(page, "#chart-wochen"), [0, 0, 0, 0, 0, 1, 1, 1]);
  assert.strictEqual(await ueberlaeuft(page), false);
  // Vorwoche ohne Volumen: keine Prozentangabe
  await page.evaluate(() => { daten.trainings = daten.trainings.filter((t) => t.id === "a"); zeigeFortschritt(); });
  assert.strictEqual(await page.locator("#stat-veraenderung").count(), 0);
  // Abnahme: echtes Minuszeichen
  await page.evaluate(() => { daten.trainings.push({ id: "b2", datum: datumPlusTage(wochenStart(datumText(new Date())), -7), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 10, kg: 100 }] }] }); zeigeFortschritt(); });
  assert.strictEqual((await page.locator("#stat-veraenderung").innerText()).trim(), "−50 %");
});

test("statistik-serie-anzeige", async (page) => {
  for (let w = 0; w < 4; w++) for (let i = 0; i < 3; i++) await legeTraining(page, "w" + w + i, await ab(page, -7 * w + i), "bankdruecken", [[8, 50]]);
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  const t = await page.locator("#stat-serie").innerText();
  assert.ok(/^4\s+Wochen/.test(t), t);
});

test("statistik-leer-ohne-trainings", async (page) => {
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  assert.strictEqual(await page.locator("#stat-serie").count(), 0);
  assert.strictEqual(await page.locator("canvas").count(), 0);
});

// Raster "Trainingstage": { Muskel: "1000000 1×" } (ein Zeichen je Tag, dann die Anzahl)
const raster = (page) => page.evaluate(() => Object.fromEntries(Array.from(document.querySelectorAll("#muskeln-tage-karte [data-muskel]")).map((z) => [z.dataset.muskel, Array.from(z.querySelectorAll(".tage-punkt")).map((p) => p.classList.contains("an") ? 1 : 0).join("") + " " + z.querySelector(".tage-anzahl").textContent])));

test("trainingstage-raster", async (page) => {
  await legeTraining(page, "a", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await legeTraining(page, "a2", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  const r = await raster(page);
  // Montag = erster Punkt, zwei Trainings am selben Tag zählen einmal; nur trainierte Muskeln
  assert.strictEqual(r["Brust"], "1000000 1×");
  assert.strictEqual(r["Waden"], undefined);
  assert.ok((await page.locator("#tab-muskeln").innerText()).includes("Trainingstage"));
  assert.strictEqual(await ueberlaeuft(page), false);
  // folgt dem Zeitraum: in der Vorwoche gab es kein Training, also keine Karte
  await page.click('[data-aktion="woche-zurueck"]');
  assert.strictEqual(await page.locator("#muskeln-tage-karte").count(), 0);
});

test("trainingstage-split-filter", async (page) => {
  // der Split-Durchlauf zählt nur Trainings des Splits (freies Training am Di zählt nicht)
  await page.evaluate(() => {
    daten.splits.push({ id: "s1", name: "PPL", tage: [{ id: "d0", name: "Push", uebungen: ["bankdruecken"] }, { id: "d1", name: "Beine", uebungen: ["kniebeugen"] }] });
    daten.aktiverSplitId = "s1";
    speichereDaten();
  });
  await legeTraining(page, "t1", "2026-12-14", "bankdruecken", [[8, 60]], { splitId: "s1", tagId: "d0" });
  await legeTraining(page, "frei", "2026-12-15", "kniebeugen", [[8, 80]]);
  await legeTraining(page, "t2", "2026-12-16", "bankdruecken", [[8, 60]], { splitId: "s1", tagId: "d0" });
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.click('[data-zeitraum="split"]');
  const r = await raster(page);
  assert.strictEqual(r["Brust"], "11 2×");   // eine Spalte je Trainingstag des Splits
  assert.strictEqual(r["Beine vorne"], undefined);
  assert.strictEqual((await page.locator("#muskeln-tage-karte .tage-kopf").innerText()).replace(/\s+/g, ""), "M14M16");
});

test("kein-leck", async (page) => {
  await dreiTrainings(page);
  await legeTraining(page, "a", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await openDetail(page, "bankdruecken");
  for (let i = 0; i < 5; i++) {
    await page.click('[data-aktion="chart-art"][data-art="1rm"]');
    await page.click('[data-aktion="chart-art"][data-art="volumen"]');
  }
  assert.deepStrictEqual(await page.evaluate(() => ({ instanzen: Object.keys(Chart.instances).length, canvas: document.querySelectorAll("canvas").length })), { instanzen: 1, canvas: 1 });
  await page.click('[data-aktion="alle"]');
  await openDetail(page, "bankdruecken");
  await page.click('[data-aktion="alle"]');
  await page.click('nav.leiste button[data-tab="muskeln"]');
  for (let i = 0; i < 3; i++) await page.click('[data-zeitraum="7tage"]');
  // nur noch das Wochen-Diagramm der Übersicht (die Trainingstage sind ein Raster ohne Canvas)
  const alle = await page.evaluate(() => ({ instanzen: Object.keys(Chart.instances).length, canvas: document.querySelectorAll("canvas").length, jeder: [...document.querySelectorAll("canvas")].every((c) => Chart.getChart(c)) }));
  assert.deepStrictEqual(alle, { instanzen: 1, canvas: 1, jeder: true });
});

// ===== Abschluss-Korrekturen =====

test("chart-nachladen-offener-tab", async (page) => {
  // Chart.js und die Figur kommen erst nach 2,5 s; wer inzwischen Fortschritt oder Muskeln öffnet, bekommt sie trotzdem
  await dreiTrainings(page);
  // andere Anfragen an den CDN (z. B. die Schrift) werden abgebrochen; die App fällt dann auf die Systemschrift zurück
  const verzoegert = async (route) => { const datei = CDN_DATEIEN[route.request().url()]; if (!datei) { await route.abort(); return; } await new Promise((r) => setTimeout(r, 2500)); await route.fulfill({ path: datei, contentType: "application/javascript" }); };
  await page.context().route("https://cdn.jsdelivr.net/**", verzoegert);
  await page.context().route("https://unpkg.com/**", verzoegert);
  await page.reload({ waitUntil: "commit" });
  await page.waitForSelector('nav.leiste button[data-tab="fortschritt"]');
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  assert.ok((await page.textContent("#tab-fortschritt")).includes("Diagramm braucht Internet"));
  await page.waitForSelector("#chart-wochen", { timeout: 8000 });
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.waitForSelector("#muskeln-figur-karte svg", { timeout: 8000 });
});

test("lange-namen-umbrechen", async (page) => {
  const lang = "Superlangerübungsnamenohneleerzeichenxx";
  await page.evaluate((n) => {
    daten.eigeneUebungen.push({ id: "eigen-lang", name: n, haupt: ["Brust"], hilfs: [] });
    daten.splits.push({ id: "s1", name: n, tage: [{ id: "d1", name: n, uebungen: ["eigen-lang"] }] });
    daten.aktiverSplitId = "s1";
    daten.trainings.push({ id: "l1", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "eigen-lang", saetze: [{ wdh: 5, kg: 50 }] }] });
    speichereDaten();
  }, lang);
  await page.click('nav.leiste button[data-tab="start"]');
  assert.ok(!(await ueberlaeuft(page)), "Start");
  await openDetail(page, "eigen-lang");
  assert.ok(!(await ueberlaeuft(page)), "Detail");
  await page.click('nav.leiste button[data-tab="splits"]');
  assert.ok(!(await ueberlaeuft(page)), "Splits");
});

test("kg-effektiv-gleich-in-karte-und-diagramm", async (page) => {
  // Bankdips (Körpergewicht 75): Diagramm und Bestleistungen nennen beide das effektive Gewicht 82,5 kg
  await legeTraining(page, "k1", "2026-12-07", "bank-dips", [[10, 5]]);
  await legeTraining(page, "k2", "2026-12-10", "bank-dips", [[10, 7.5]]);
  await openDetail(page, "bank-dips");
  assert.deepStrictEqual(await datenpunkte(page, "#chart-verlauf"), [80, 82.5]);
  const text = await page.textContent("#tab-fortschritt");
  assert.ok(text.includes("Höchstes Gewicht: 82,5\u00a0kg (+7,5\u00a0kg) × 10"), text);
  assert.ok(text.includes("Bestes 1RM: ≈ 110\u00a0kg (+7,5\u00a0kg × 10)"), text);
});

test("quelltext-sauber", async (page) => {
  const q = fs.readFileSync(APP_DATEI, "utf8");
  assert.strictEqual((q.match(/zerstoereChart\("verlauf"\)/g) || []).length, 1, "verlauf wird nur beim Verlassen der Detailansicht zerstört");
  assert.strictEqual(await page.evaluate(() => typeof datumTag), "undefined");
  assert.ok(!/ +$/m.test(q), "Leerzeichen am Zeilenende");
  assert.ok(!/\n\n\n/.test(q), "doppelte Leerzeile");
  assert.ok(q.includes("overflow-wrap: break-word; hyphens: auto"), "lange Namen brechen an Silben um, nicht mitten im Wort");
  const buchstaben = [...q.matchAll(/\/\* ===== ([A-Z])\. /g)].map((m) => m[1]).join("");
  assert.strictEqual(buchstaben, "ABCDEFGHIJKLMNO");
  assert.ok(!q.includes("Akzent kommt aus --akzent"));
});

laufeTests();

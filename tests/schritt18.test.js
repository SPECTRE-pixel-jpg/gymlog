// Tests für Schritt 18: Halteübungen in Sekunden, feste Notiz je Übung, Erinnerung an die Sicherung.
// Aufruf: node tests/schritt18.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const harness = require("./harness");
const test = (name, fn, opts) => harness.test(name, async page => { page.setDefaultTimeout(6000); await fn(page); }, opts);
const text = async (page, wo) => (await page.innerText(wo)).replace(/\u00a0/g, " ");

// Trainings an den letzten Tagen: liste = [[Tage zurück, [[uebungId, [[wdh, kg], …]], …]], …]
const fuelle = (page, liste) => page.evaluate(l => {
  l.forEach(([tage, uebungen], i) => daten.trainings.push({ id: "t" + (1000 + i), datum: datumPlusTage(heuteDatum(), -tage), start: null, ende: null,
    uebungen: uebungen.map(([uebungId, saetze]) => ({ uebungId, saetze: saetze.map(([wdh, kg]) => ({ wdh, kg })) })) }));
  speichereDaten();
}, liste);

// ----- Halteübungen -----
test("halten-liste", async page => {
  assert.deepStrictEqual(await page.evaluate(() => UEBUNGEN.filter(x => x.halten).map(x => x.id).sort()),
    ["copenhagen-plank", "dead-hang", "hollow-hold", "l-sit", "plank", "seitstuetz", "wandsitzen"]);
});

test("halten-eingabe", async page => {
  await page.evaluate(() => { starteTraining(["plank", "crunches"]); oeffneUebung(0); });
  assert.ok((await text(page, ".satz.aktiv")).includes("Sekunden"));
  const feld = page.locator('.satz.aktiv input[data-feld="wdh"]');
  assert.strictEqual(await feld.inputValue(), "30");
  await page.click('.satz.aktiv [data-feld="wdh"][data-delta="5"]');
  assert.strictEqual(await feld.inputValue(), "35");
  await feld.fill("600");
  assert.ok(!(await feld.getAttribute("class") || "").includes("ungueltig"));
  await feld.fill("601");
  assert.ok((await feld.getAttribute("class")).includes("ungueltig"));
  await page.click(".satz-gross");
  assert.ok((await text(page, "#meldung-training")).includes("1 bis 600 Sekunden"));
  // normale Übungen bleiben, wie sie waren
  await page.evaluate(() => oeffneUebung(1));
  assert.ok((await text(page, ".satz.aktiv")).includes("Wdh"));
  assert.strictEqual(await page.locator('.satz.aktiv input[data-feld="wdh"]').inputValue(), "10");
  assert.strictEqual(await page.evaluate(() => wertGueltig("wdh", 201, findeUebung("crunches"))), false);
});

test("halten-wertung", async page => {
  await fuelle(page, [[0, [["plank", [[60, 0], [19, 0]]]]]]);
  assert.strictEqual(await page.evaluate(() => muskelReizFuerTraining(daten.trainings[0])["Bauch"]), 1.5);
  assert.strictEqual(await page.evaluate(() => berechneVolumen(daten.trainings[0])), 0);
});

test("halten-mit-zusatzgewicht-zaehlt-auch-ohne-voll", async page => {
  await fuelle(page, [[0, [["plank", [[30, 20], [30, 0]]]]]]);
  assert.strictEqual(await page.evaluate(() => muskelReizFuerTraining(daten.trainings[0])["Bauch"]), 2);
});

test("halten-rekord-und-anzeige", async page => {
  await fuelle(page, [[7, [["plank", [[45, 0]]]]], [0, [["plank", [[60, 0], [30, 10]]]]]]);
  const r = await page.evaluate(() => neueRekorde("t1001").map(r => r.art));
  assert.ok(!r.includes("1rm") && r.includes("wdh"), r.join());
  await page.evaluate(() => zeigeTab("log"));
  const log = await text(page, "#tab-log");
  assert.ok(log.includes("60 s") && log.includes("30 s (+10 kg)") && !log.includes("60 ×"), log);
  await page.evaluate(() => zeigeTab("fortschritt"));
  assert.ok((await text(page, ".fortschritt-gewicht")).includes("60 s"));
  await page.evaluate(() => zeigeUebungsFortschritt("plank"));
  const detail = await text(page, "#tab-fortschritt");
  assert.ok(detail.includes("Längste Zeit") && !detail.includes("1RM") && !detail.includes("Wdh"), detail);
  assert.deepStrictEqual(await page.evaluate(() => Chart.getChart("chart-verlauf").data.datasets[0].data), [45, 60]);
});

test("halten-rekord-ohne-gewicht-kurz", async page => {
  await fuelle(page, [[7, [["plank", [[45, 0]]]]], [0, [["plank", [[60, 0]]]]]]);
  await page.evaluate(() => zeigeTab("start"));
  assert.ok((await text(page, "#start-rekorde")).includes("Plank (Unterarmstütz) 60 s"));
});

test("halten-im-zyklus", async page => {
  await fuelle(page, [[7, [["plank", [[45, 0], [40, 10]]]]]]);
  await page.evaluate(() => {
    daten.zyklen = [{ id: "z1", ziel: "muskel", wochen: 5, start: wochenStart(heuteDatum()), fokus: [], erholung: true, pausen: [], verpasst: [], beendet: null }];
    starteTraining(["plank", "wandsitzen"]);
  });
  assert.deepStrictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze.map(s => [s.wdh, s.kg])), [[50, 0], [45, 10]]);
  assert.deepStrictEqual(await page.evaluate(() => daten.laufend.uebungen[1].saetze.map(s => s.wdh)), [30, 30, 30]);
  await page.evaluate(() => oeffneUebung(1));
  assert.ok((await text(page, "#training-vorschlag")).includes("Heute: 3 × 30 s"));
});

test("halten-eigene-uebung", async page => {
  await page.evaluate(() => { starteTraining(); oeffneUebungsauswahl(uebungHinzufuegen); });
  await page.fill("#auswahl-suche", "Planche");
  await page.click('[data-aktion="eigene-neu"]');
  await page.click('#eigen-haupt [data-muskel="Bauch"]');
  await page.check("#eigen-kg");
  await page.check("#eigen-halten");
  await page.click('[data-aktion="eigene-speichern"]');
  assert.ok((await text(page, ".satz.aktiv")).includes("Sekunden"));
  // die Angabe reist mit einem geteilten Split mit
  const halten = await page.evaluate(() => leseSplitCode(splitCode({ name: "A", tage: [{ name: "1", uebungen: [daten.eigeneUebungen[0].id] }] })).eigene[0].halten);
  assert.strictEqual(halten, true);
});

test("halten-lange-zeit-uebersteht-neuladen", async page => {
  await fuelle(page, [[0, [["plank", [[600, 0]]], ["crunches", [[20, 0]]]]]]);
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1);
});

// ----- Notiz je Übung -----
test("notiz-im-training", async page => {
  await page.evaluate(() => { starteTraining(["beinpresse", "plank"].filter(id => findeUebung(id))); oeffneUebung(0); });
  const id = await page.evaluate(() => daten.laufend.uebungen[0].uebungId);
  await page.fill("#tab-training [data-notiz]", "Sitz Stufe 4 <b>");
  await page.click('.satz.aktiv [data-feld="wdh"][data-delta="1"], .satz.aktiv [data-feld="wdh"][data-delta="5"]');
  assert.strictEqual(await page.inputValue("#tab-training [data-notiz]"), "Sitz Stufe 4 <b>");
  await page.reload();
  assert.strictEqual(await page.evaluate(i => daten.notizen[i], id), "Sitz Stufe 4 <b>");
  // steht auch auf der Detailseite und lässt sich dort leeren
  await page.evaluate(i => oeffneUebungsInfo(i), id);
  await page.fill("#uebung-info [data-notiz]", "  ");
  assert.deepStrictEqual(await page.evaluate(() => daten.notizen), {});
});

test("notiz-pruefung-und-zusammenfuehren", async page => {
  const r = await page.evaluate(() => {
    const d = pruefeDaten({ ...standardDaten(), notizen: { a: "gut", b: 5, c: " ", d: "x".repeat(300) } });
    const alt = pruefeDaten({ trainings: [] });
    const basis = { ...standardDaten(), notizen: { a: "1", b: "1", c: "1" } };
    const dort = { ...standardDaten(), notizen: { a: "2", b: "1", c: "1" } };
    const hier = { ...standardDaten(), notizen: { a: "1", b: "3" } };
    return [Object.keys(d.notizen), d.notizen.d.length, alt.notizen, fuehreZusammen(basis, dort, hier).notizen];
  });
  assert.deepStrictEqual(r, [["a", "d"], 200, {}, { a: "2", b: "3" }]);
});

// ----- Erinnerung an die Sicherung -----
const trainiere = (page, n) => page.evaluate(n => {
  for (let i = 0; i < n; i++) daten.trainings.push({ id: "t" + (Date.now() + i + 1), datum: heuteDatum(), start: null, ende: null, uebungen: [{ uebungId: "plank", saetze: [{ wdh: 30, kg: 0 }] }] });
  speichereDaten();
  zeigeTab("start");
}, n);

test("sicherung-erinnert-nach-fuenf", async page => {
  await trainiere(page, 4);
  assert.strictEqual(await page.locator("#start-sicherung").count(), 0);
  await trainiere(page, 1);
  assert.ok((await text(page, "#start-sicherung")).includes("5 Trainings"));
  const [download] = await Promise.all([page.waitForEvent("download"), page.click('#start-sicherung [data-aktion="sichern"]')]);
  assert.strictEqual(JSON.parse(fs.readFileSync(await download.path(), "utf8")).trainings.length, 5);
  assert.strictEqual(await page.locator("#start-sicherung").count(), 0);
  assert.ok((await text(page, "#meldung-start")).includes("Sicherung exportiert."));
  await page.reload();
  assert.strictEqual(await page.locator("#start-sicherung").count(), 0);
  await page.waitForTimeout(20);
  await trainiere(page, 4);
  assert.strictEqual(await page.locator("#start-sicherung").count(), 0);
  await page.waitForTimeout(20);
  await trainiere(page, 1);
  assert.strictEqual(await page.locator("#start-sicherung").count(), 1);
});

test("sicherung-nicht-im-training", async page => {
  await trainiere(page, 5);
  await page.evaluate(() => { starteTraining(["plank"]); zeigeTab("start"); });
  assert.strictEqual(await page.locator("#start-sicherung").count(), 0);
});

test("sicherung-in-einstellungen", async page => {
  await trainiere(page, 5);
  await page.evaluate(() => zeigeTab("einstellungen"));
  assert.ok((await text(page, "#letzte-sicherung")).includes("Noch nie gesichert"));
  await page.fill("#set-satzziel", "12");
  await Promise.all([page.waitForEvent("download"), page.click('#tab-einstellungen [data-aktion="export"]')]);
  assert.ok((await text(page, "#letzte-sicherung")).includes("Letzte Sicherung: "));
  assert.ok((await text(page, "#meldung-sicherung")).includes("Sicherung exportiert."));
  assert.strictEqual(await page.inputValue("#set-satzziel"), "12");
});

harness.laufeTests();

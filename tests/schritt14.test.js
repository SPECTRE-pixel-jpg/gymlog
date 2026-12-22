// Tests für Schritt 14 (22.12.2026): Mehrere offene Fenster überschreiben sich nicht gegenseitig.
// Aufruf: node tests/schritt14.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

const training = (id, kg) => ({ id, datum: "2026-12-14", start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: kg || 60 }] }] });

// Beginnt mit diesen Trainings
async function mitTrainings(page, ...ids) {
  await page.evaluate((l) => { daten.trainings = l; speichereDaten(); }, ids.map((id) => training(id)));
}
// Ändert den Speicher, wie es ein anderes Fenster täte (dieses Fenster erfährt davon nichts); f bekommt die gespeicherten Daten
const anderesFenster = (page, f, wert) => page.evaluate(([f, wert]) => {
  const d = JSON.parse(localStorage.gymlog_daten);
  (0, eval)("(" + f + ")")(d, wert);
  localStorage.setItem("gymlog_daten", JSON.stringify(d));
}, [f.toString(), wert]);
const zurueckholen = (page) => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); });
const ids = (page) => page.evaluate(() => [JSON.parse(localStorage.gymlog_daten).trainings, daten.trainings].map((l) => l.map((t) => t.id).sort().join()));

test("beide-fenster-tragen-ein", async (page) => {
  await mitTrainings(page, "a");
  await anderesFenster(page, (d, t) => d.trainings.push(t), training("b"));
  await page.evaluate((t) => { daten.trainings.push(t); speichereDaten(); }, training("c"));
  assert.deepStrictEqual(await ids(page), ["a,b,c", "a,b,c"]);
});

test("loeschen-und-aendern-bleiben", async (page) => {
  await mitTrainings(page, "a", "b", "c", "d");
  await anderesFenster(page, (d) => { d.trainings = d.trainings.filter((t) => t.id !== "a"); localStorage.setItem("gymlog_geloescht", '["a"]'); d.trainings.find((t) => t.id === "c").uebungen[0].saetze[0].kg = 70; });
  await page.evaluate(() => { daten.trainings.find((t) => t.id === "d").uebungen[0].saetze[0].kg = 80; loescheTraining("b"); });
  assert.deepStrictEqual(await ids(page), ["c,d", "c,d"]);
  assert.deepStrictEqual(await page.evaluate(() => ["c", "d"].map((id) => daten.trainings.find((t) => t.id === id).uebungen[0].saetze[0].kg)), [70, 80]);
});

test("einstellungen-splits-gewichte-aus-beiden", async (page) => {
  await page.evaluate(() => { vorlageUebernehmen(0); trageGewichtEin("2026-12-10", 80); });
  await anderesFenster(page, (d) => { d.einstellungen.satzZiel = 12; d.gewichte.push({ datum: "2026-12-20", kg: 82 }); d.splits[0].name = "Anders"; });
  await page.evaluate(() => { daten.einstellungen.thema = "nacht"; vorlageUebernehmen(1); trageGewichtEin("2026-12-15", 81); });
  const d = await page.evaluate(() => JSON.parse(localStorage.gymlog_daten));
  assert.deepStrictEqual([d.einstellungen.satzZiel, d.einstellungen.thema, d.einstellungen.koerpergewicht], [12, "nacht", 82]);
  assert.deepStrictEqual(d.gewichte.map((g) => g.kg), [80, 81, 82]);
  assert.deepStrictEqual([d.splits.length, d.splits[0].name], [2, "Anders"]);
});

test("eigene-uebung-bleibt-wenn-benutzt", async (page) => {
  // hier gelöscht, während das andere Fenster damit trainiert hat: ohne die Übung wäre das Training unlesbar
  await page.evaluate(() => { daten.eigeneUebungen.push({ id: "eigen-1", name: "Mein Curl", geraet: GERAETE[0], haupt: ["Bizeps"], hilfs: [], koerpergewicht: false, eigen: true }); speichereDaten(); });
  await anderesFenster(page, (d, t) => { t.uebungen[0].uebungId = "eigen-1"; d.trainings.push(t); }, training("a"));
  await page.evaluate(() => { daten.eigeneUebungen = []; speichereDaten(); });
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => [daten.eigeneUebungen.length, daten.trainings.length]), [1, 1]);
});

test("abbrechen-loescht-keine-trainings", async (page) => {
  const id = await page.evaluate(() => { starteTraining(["bankdruecken"]); return daten.laufend.id; });
  await anderesFenster(page, (d, l) => { d.laufend = null; d.trainings.push(...l); }, [training(id), training("x")]);
  await page.evaluate(() => brecheTrainingAb());
  assert.strictEqual((await ids(page))[0], [id, "x"].sort().join());
});

test("woanders-beendetes-training-wird-losgelassen", async (page) => {
  for (const tab of ["training", "einstellungen"]) {
    const id = await page.evaluate((tab) => { starteTraining(["bankdruecken"]); zeigeTraining(); if (tab !== "training") zeigeTab(tab); return daten.laufend.id; }, tab);
    await anderesFenster(page, (d, t) => { d.laufend = null; d.trainings.push(t); }, training(id));
    await zurueckholen(page);
    assert.deepStrictEqual(await page.evaluate(() => [daten.laufend, aktiverTab(), document.getElementById("live-leiste").hidden, trainingIntervall]), [null, tab === "training" ? "start" : tab, true, null]);
  }
});

test("laufendes-training-ueberlebt-anderes-fenster", async (page) => {
  // im anderen Fenster wurde „Fortsetzen?“ verneint
  await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTraining(); });
  await anderesFenster(page, (d) => { d.laufend = null; d.einstellungen.satzZiel = 12; });
  await zurueckholen(page);
  assert.ok(await page.evaluate(() => daten.laufend !== null && aktiverTab() === "training"));
  await page.evaluate(() => speichereDaten());
  assert.ok(await page.evaluate(() => { const d = JSON.parse(localStorage.gymlog_daten); return d.laufend !== null && d.einstellungen.satzZiel === 12; }));
});

test("speicher-voll-verliert-nichts", async (page) => {
  await mitTrainings(page, "a");
  await page.evaluate((t) => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("voll", "QuotaExceededError"); };
    daten.trainings.push(t);
    try { speichereDaten(); } catch (e) { /* wie im Browser: der Klick endet mit einem Fehler */ }
    Storage.prototype.setItem = setItem;
  }, training("b"));
  await zurueckholen(page);
  assert.strictEqual((await ids(page))[1], "a,b");
});

test("zurueckholen-behaelt-ansicht-und-eingaben", async (page) => {
  await mitTrainings(page, "a");
  await page.evaluate(() => { zeigeTab("fortschritt"); zeigeUebungsFortschritt("bankdruecken"); });
  await anderesFenster(page, (d, t) => d.trainings.push(t), training("b", 90));
  await zurueckholen(page);
  assert.ok((await page.innerText("#tab-fortschritt .detail-titel")).includes("Bankdrücken"));
  assert.ok((await page.innerText("#tab-fortschritt")).includes("90"));
  // Einstellungen: Unberührtes zeigt den neuen Wert, Getipptes bleibt stehen
  await page.evaluate(() => zeigeTab("einstellungen"));
  await anderesFenster(page, (d) => { d.einstellungen.satzZiel = 14; });
  await zurueckholen(page);
  assert.strictEqual(await page.inputValue("#set-satzziel"), "14");
  await page.fill("#set-wochenziel", "5");
  await anderesFenster(page, (d) => { d.einstellungen.satzZiel = 15; });
  await zurueckholen(page);
  assert.deepStrictEqual([await page.inputValue("#set-wochenziel"), await page.inputValue("#set-satzziel")], ["5", "15"]);
  // im Editor wird nichts neu gezeichnet
  await page.evaluate(() => { oeffneEditor("a"); editorTraining.uebungen[0].saetze[0].kg = 77; });
  await anderesFenster(page, (d, t) => d.trainings.push(t), training("c"));
  await zurueckholen(page);
  await page.evaluate(() => speichereEditor());
  assert.strictEqual((await ids(page))[0], "a,b,c");
});

test("import-ersetzt-alles", async (page) => {
  await mitTrainings(page, "a");
  const sicherung = JSON.stringify({ version: 2, trainings: [training("s")] });
  await anderesFenster(page, (d, t) => d.trainings.push(t), training("b"));
  await page.evaluate(() => zeigeTab("einstellungen"));
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.deepStrictEqual(await ids(page), ["s", "s"]);
});

test("oeffnen-schreibt-nichts-neues", async (page) => {
  // unnötiges Schreiben beim Öffnen könnte in denselben Millisekunden ein anderes Fenster überschreiben
  await mitTrainings(page, "a");
  await page.addInitScript(() => { window.geschrieben = 0; const s = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { window.geschrieben++; return s.call(this, k, v); }; });
  await page.reload();
  assert.strictEqual(await page.evaluate(() => window.geschrieben), 0);
});

test("dasselbe-training-in-zwei-fenstern-beendet", async (page) => {
  // hier ist die Übungsauswahl offen, während das andere Fenster dasselbe Training beendet
  const id = await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTraining(); oeffneUebungsauswahl(uebungHinzufuegen); return daten.laufend.id; });
  await anderesFenster(page, (d, t) => { d.laufend = null; d.trainings.push(t); }, training(id));
  await zurueckholen(page);
  await page.evaluate(() => { schliesseUebungsauswahl(); uebungHinzufuegen("kniebeugen"); });
  await page.waitForFunction(() => aktiverTab() === "start");
  assert.deepStrictEqual(await page.evaluate(() => [daten.laufend, JSON.parse(localStorage.gymlog_daten).laufend, document.getElementById("live-leiste").hidden]), [null, null, true]);
  assert.deepStrictEqual(await ids(page), [id, id]);
});

test("doppelt-beendet-bleibt-ein-training", async (page) => {
  await mitTrainings(page, "x");
  const id = await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTraining(); return daten.laufend.id; });
  await anderesFenster(page, (d, t) => { d.laufend = null; d.trainings.push(t); }, training(id));
  const fehler = await page.evaluate(() => { Object.assign(daten.laufend.uebungen[0].saetze[0], { wdh: 8, kg: 60, fertig: true }); return beendeTraining(); });
  assert.strictEqual(fehler, null);
  // und selbst wenn es hier schon in der Liste steht
  await page.evaluate((id) => { daten.laufend = { id, datum: datumText(new Date()), start: 1, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 9, kg: 60, fertig: true }] }], aktiveUebung: null }; beendeTraining(); }, id);
  await page.reload();
  assert.strictEqual((await ids(page))[1], [id, "x"].sort().join());
});

test("doppelte-ids-loeschen-nicht-alles", async (page) => {
  // schon beschädigter Speicher: das letzte Training je id gilt, der Rest bleibt
  await page.evaluate((l) => { const d = standardDaten(); d.trainings = l; d.laufend = { id: "a", datum: "2026-12-14", start: 1, uebungen: [], aktiveUebung: null }; localStorage.setItem("gymlog_daten", JSON.stringify(d)); }, [training("a", 60), training("b"), training("a", 70)]);
  await page.reload();
  assert.strictEqual((await ids(page))[1], "a,b");
  assert.deepStrictEqual(await page.evaluate(() => [daten.trainings.find((t) => t.id === "a").uebungen[0].saetze[0].kg, daten.laufend]), [70, null]);
});

test("anderes-laufendes-training-bleibt", async (page) => {
  // hier wird Training 1 beendet, das andere Fenster hat inzwischen Training 2 begonnen
  await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTraining(); });
  await anderesFenster(page, (d) => { d.laufend = Object.assign({}, d.laufend, { id: "zwei" }); });
  await page.evaluate(() => { Object.assign(daten.laufend.uebungen[0].saetze[0], { wdh: 8, kg: 60, fertig: true }); beendeTraining(); });
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.gymlog_daten).laufend.id), "zwei");
});

test("abgebrochenes-training-kommt-nicht-zurueck", async (page) => {
  const id = await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTraining(); return daten.laufend.id; });
  const kopie = await page.evaluate(() => JSON.stringify(daten.laufend));
  await page.evaluate(() => brecheTrainingAb());
  // dieses Fenster zeigt es noch (wie ein zweites), das Abbrechen war im anderen
  await page.evaluate((k) => { daten.laufend = JSON.parse(k); gespeicherterText = JSON.stringify(daten); zeigeTraining(); satzHinzufuegen(0); }, kopie);
  await page.waitForFunction(() => aktiverTab() === "start");
  assert.deepStrictEqual(await page.evaluate(() => [daten.laufend, JSON.parse(localStorage.gymlog_daten).laufend]), [null, null]);
  assert.ok(id);
});

test("nach-dem-editor-wird-uebernommen", async (page) => {
  await mitTrainings(page, "a");
  await page.evaluate(() => oeffneEditor("a"));
  await anderesFenster(page, (d, t) => d.trainings.push(t), training("b"));
  await zurueckholen(page);
  await page.evaluate(() => { editorTraining = null; zeigeTab("log"); });
  assert.strictEqual((await ids(page))[1], "a,b");
  assert.strictEqual(await page.locator('#tab-log .karte[data-datum]').count(), 2);
});

test("themen-seite-zeigt-danach-neue-werte", async (page) => {
  await page.evaluate(() => zeigeTab("einstellungen"));
  await page.fill("#set-wochenziel", "5");
  await page.click('[data-aktion="themen"]');
  await anderesFenster(page, (d) => { d.einstellungen.satzZiel = 17; });
  await zurueckholen(page);
  await page.click('[data-aktion="themen-zurueck"]');
  assert.deepStrictEqual([await page.inputValue("#set-satzziel"), await page.inputValue("#set-wochenziel")], ["17", "5"]);
});

test("eigene-uebung-bleibt-im-laufenden-training", async (page) => {
  await page.evaluate(() => { daten.eigeneUebungen.push({ id: "eigen-1", name: "Mein Curl", geraet: GERAETE[0], haupt: ["Bizeps"], hilfs: [], koerpergewicht: false, eigen: true }); speichereDaten(); starteTraining(["eigen-1"]); });
  await anderesFenster(page, (d) => { d.eigeneUebungen = []; });
  await page.evaluate(() => speichereDaten());
  assert.strictEqual(await page.evaluate(() => JSON.parse(localStorage.gymlog_daten).eigeneUebungen.length), 1);
});

test("fehlt-ohne-loeschen-bleibt-erhalten", async (page) => {
  // Speichern zwei Fenster in derselben Millisekunde, gewinnt eines, und das Training des anderen fehlt im Speicher
  for (const wie of ["zurueckholen", "speichern"]) {
    await mitTrainings(page, "a", "b");
    await anderesFenster(page, (d) => { d.trainings = d.trainings.filter((t) => t.id !== "b"); });
    if (wie === "zurueckholen") await zurueckholen(page);
    await page.evaluate(() => speichereDaten());
    assert.deepStrictEqual(await ids(page), ["a,b", "a,b"], wie);
  }
});

test("import-gilt-auch-fuer-andere-fenster", async (page) => {
  await mitTrainings(page, "a", "b");
  const b = await page.context().newPage();
  b.on("dialog", (d) => d.accept());
  await b.goto(page.url());
  await b.evaluate(() => zeigeTab("einstellungen"));
  await b.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ version: 2, trainings: [training("b"), training("s")] })) });
  await b.waitForSelector("#meldung-sicherung .erfolg");
  await page.waitForTimeout(200);
  await zurueckholen(page);
  await page.evaluate(() => { daten.einstellungen.satzZiel = 9; speichereDaten(); });
  assert.deepStrictEqual(await ids(page), ["b,s", "b,s"]);
});

test("geloescht-und-im-editor-gespeichert-ist-wieder-da", async (page) => {
  await mitTrainings(page, "a");
  await page.evaluate(() => { oeffneEditor("a"); editorTraining.uebungen[0].saetze[0].kg = 77; });
  await anderesFenster(page, (d) => { d.trainings = []; localStorage.setItem("gymlog_geloescht", '["a"]'); });
  await page.evaluate(() => { speichereEditor(); zeigeTab("log"); });
  await page.reload();
  await page.evaluate(() => speichereDaten());
  assert.deepStrictEqual(await ids(page), ["a", "a"]);
});

laufeTests();

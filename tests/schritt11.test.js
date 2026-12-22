// Tests für Schritt 11 (v0.6, 21.12.2026): Mesozyklus und Körpergewicht mit Verlauf.
// Aufruf: node tests/schritt11.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Stellt die Uhr der App auf einen festen Tag (12 Uhr) und lädt sie neu; Mittwoch, 16.12.2026 liegt in der Woche ab Montag, 14.12.
async function tag(page, datum) {
  await page.clock.setFixedTime(new Date(datum + "T12:00:00"));
  await page.reload();
}

// Speichert einen Zyklus direkt in den Daten
const zyklus = (page, extra) => page.evaluate((x) => {
  daten.zyklen.push(Object.assign({ id: "z1", ziel: "muskel", wochen: 5, start: "2026-12-14", fokus: ["bankdruecken"], erholung: true, proWoche: 3, pausen: [], verpasst: [], beendet: null }, x));
  speichereDaten();
}, extra || {});

// Legt ein Training mit einer Übung an; saetze = [[wdh, kg], …]
let nr = 0;
const training = (page, datum, uebungId, saetze) => page.evaluate(([id, d, u, s]) => {
  daten.trainings.push({ id, datum: d, start: null, ende: null, uebungen: [{ uebungId: u, saetze: s.map(([wdh, kg]) => ({ wdh, kg })) }] });
  speichereDaten();
}, ["t" + String(++nr).padStart(4, "0"), datum, uebungId, saetze]);

// Der Vorschlag in Kurzform: [Grund, "wdh×kg", …]
const vorschlagKurz = (page, id, datum) => page.evaluate(([i, d]) => {
  const v = vorschlag(i, d);
  return v === null ? null : [v.grund].concat(v.saetze.map((s) => s.wdh + "×" + s.kg));
}, [id, datum]);

// ===== Anlegen =====

test("zyklus-anlegen", async (page) => {
  await tag(page, "2026-12-16");
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('[data-aktion="zyklus-neu"]');
  assert.strictEqual(await page.locator("#zyklus-fokus").count(), 0, "Muskelaufbau misst alle Übungen, also keine Auswahl");
  await page.click('[data-aktion="wahl"][data-wert="kraft"]');
  // beim Ziel Kraft geht es ohne Fokus-Übung nicht
  await page.click('[data-aktion="zyklus-starten"]');
  assert.ok((await page.textContent("#meldung-zyklus")).includes("mindestens eine Fokus-Übung"));
  await page.click('[data-aktion="wahl"][data-wert="6"]');
  for (const id of ["bankdruecken", "kniebeugen", "kreuzheben"]) {
    await page.click('[data-aktion="fokus-neu"]');
    await page.click('#auswahl .auswahl-eintrag[data-id="' + id + '"]');
  }
  assert.strictEqual(await page.locator('[data-aktion="fokus-neu"]').count(), 0, "höchstens drei");
  await page.click('[data-aktion="fokus-weg"][data-n="2"]');
  await page.uncheck("#zyklus-erholung");
  await page.click('[data-aktion="zyklus-starten"]');
  const z = await page.evaluate(() => daten.zyklen[0]);
  delete z.id;
  assert.deepStrictEqual(z, { ziel: "kraft", wochen: 6, start: "2026-12-14", fokus: ["bankdruecken", "kniebeugen"], erholung: false, proWoche: 3, pausen: [], verpasst: [], beendet: null });
  assert.ok((await page.textContent("#tab-zyklus")).includes("Woche 1 von 6 · bis 24.01.2027"));
  // bleibt nach dem Neuladen und steht als Karte bei Splits
  await page.reload();
  await page.click('nav.leiste button[data-tab="splits"]');
  const karte = await page.textContent("#zyklus-karte");
  assert.ok(karte.includes("Kraft") && karte.includes("Woche 1 von 6") && karte.includes("0 von 3 Trainings"), karte);
  assert.strictEqual(await page.locator('[data-aktion="zyklus-neu"]').count(), 0, "nur einer gleichzeitig");
});

test("muskelaufbau-ohne-auswahl-anlegen", async (page) => {
  await page.evaluate(() => oeffneZyklusFormular());
  // erst Kraft mit Übung gewählt, dann doch Muskelaufbau: die Auswahl wird nicht mitgespeichert
  await page.click('[data-aktion="wahl"][data-wert="kraft"]');
  await page.evaluate(() => { zyklusEntwurf.fokus = ["bankdruecken"]; });
  await page.click('[data-aktion="wahl"][data-wert="muskel"]');
  await page.click('[data-aktion="zyklus-starten"]');
  assert.deepStrictEqual(await page.evaluate(() => [daten.zyklen[0].ziel, daten.zyklen[0].fokus]), ["muskel", []]);
  assert.ok((await page.textContent("#tab-zyklus")).includes("Muskelaufbau"));
});

test("zyklus-start-am-wochenende", async (page) => {
  await tag(page, "2026-12-18");   // Freitag: nächster Montag ist vorausgewählt
  await page.evaluate(() => { oeffneZyklusFormular(); zyklusEntwurf.fokus = ["bankdruecken"]; starteZyklus(); });
  assert.strictEqual(await page.evaluate(() => daten.zyklen[0].start), "2026-12-21");
  assert.ok((await page.textContent("#tab-zyklus")).includes("Startet am 21.12.2026"));
  assert.strictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-18"), null, "vor dem Start keine Vorschläge");
  assert.notStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-21"), null);
});

test("zyklus-start-springt-nach-oben", async (page) => {
  await page.evaluate(() => { oeffneZyklusFormular(); zyklusEntwurf.fokus = ["bankdruecken"]; zeigeZyklus(); window.scrollTo(0, 400); });
  await page.click('[data-aktion="zyklus-starten"]');
  assert.strictEqual(await page.evaluate(() => window.scrollY), 0);
});

test("umschalter-in-nacht-erkennbar", async (page) => {
  const farben = await page.evaluate(() => { daten.einstellungen.thema = "nacht"; wendeThemaAn("nacht"); oeffneZyklusFormular(); return [cssFarbe("--leiste-an"), getComputedStyle(document.querySelector(".zyklus-wahl .aktiv")).backgroundColor]; });
  assert.deepStrictEqual(farben, ["#3A3A40", "rgb(58, 58, 64)"]);
});

// ===== Vorschläge =====

test("vorschlag-ohne-zyklus", async (page) => {
  await tag(page, "2026-12-16");
  await training(page, "2026-12-14", "bankdruecken", [[10, 60], [10, 60]]);
  assert.strictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), null);
  await page.evaluate(() => { starteTraining(["bankdruecken"]); oeffneUebung(0); });
  assert.deepStrictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze.map((s) => [s.wdh, s.kg])), [[10, 60], [10, 60]]);
  assert.strictEqual(await page.locator("#training-vorschlag").count(), 0);
});

test("vorschlag-steigern-und-halten", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), ["neu", "10×0", "10×0", "10×0"]);
  await training(page, "2026-12-14", "bankdruecken", [[10, 60], [9, 60], [7, 60]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), ["gleich", "10×60", "10×60", "8×60"]);
  await training(page, "2026-12-15", "bankdruecken", [[10, 60], [10, 60], [11, 60]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), ["mehr", "8×62.5", "8×62.5", "8×62.5"]);
});

test("steigern-erster-satz-10-rest-8", async (page) => {
  // seit v0.8: bei 6–10 reicht der erste Satz mit 10 und alle anderen mit mindestens 8; beim Kraft-Fokus braucht jeder Satz 5
  await tag(page, "2026-12-16");
  await zyklus(page, { ziel: "kraft", fokus: ["kniebeugen"] });
  const grund = async (id, wdh) => {
    await page.evaluate(() => { daten.trainings = []; });
    await training(page, "2026-12-14", id, wdh.map((w) => [w, 60]));
    return (await vorschlagKurz(page, id, "2026-12-16"))[0];
  };
  assert.strictEqual(await grund("bankdruecken", [10, 8, 8]), "mehr");
  assert.strictEqual(await grund("bankdruecken", [10, 9, 7]), "gleich");
  assert.strictEqual(await grund("bankdruecken", [9, 10, 10]), "gleich", "der erste Satz muss 10 schaffen");
  assert.strictEqual(await grund("bankdruecken", [10]), "mehr");
  assert.strictEqual(await grund("kniebeugen", [5, 5, 4]), "gleich");
  assert.strictEqual(await grund("kniebeugen", [5, 5, 5]), "mehr");
});

test("vorschlag-zweimal-zu-schwer", async (page) => {
  await tag(page, "2026-12-18");
  await zyklus(page);
  await training(page, "2026-12-14", "bankdruecken", [[6, 80], [5, 80], [4, 80]]);
  assert.strictEqual((await vorschlagKurz(page, "bankdruecken", "2026-12-18"))[0], "gleich", "einmal reicht nicht");
  await training(page, "2026-12-16", "bankdruecken", [[5, 80], [5, 80], [4, 80]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-18"), ["weniger", "8×77.5", "8×77.5", "8×77.5"]);
  // nie unter 2,5 kg
  await training(page, "2026-12-14", "seitheben", [[5, 2.5]]);
  await training(page, "2026-12-16", "seitheben", [[4, 2.5]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "seitheben", "2026-12-18"), ["weniger", "8×2.5"]);
});

test("vorschlag-kraft-nur-fokus", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page, { ziel: "kraft" });
  // 8 × 60 kg entspricht rund 76 kg 1RM, das sind für 5 Wiederholungen rund 65 kg
  await training(page, "2026-12-10", "bankdruecken", [[8, 60], [8, 60]]);
  await training(page, "2026-12-10", "seitheben", [[8, 10], [8, 10]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), ["umgerechnet", "3×65", "3×65"]);
  assert.deepStrictEqual(await vorschlagKurz(page, "seitheben", "2026-12-16"), ["gleich", "9×10", "9×10"]);
  await training(page, "2026-12-16", "bankdruecken", [[5, 65], [5, 65]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-17"), ["mehr", "3×67.5", "3×67.5"]);
  assert.strictEqual((await vorschlagKurz(page, "kniebeugen", "2026-12-16"))[0], "neu");
});

test("vorschlag-koerpergewicht", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page);
  await training(page, "2026-12-14", "liegestuetze", [[20, 0], [15, 0]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "liegestuetze", "2026-12-16"), ["wiederholung", "21×0", "16×0"]);
  await training(page, "2026-12-14", "klimmzuege", [[10, 5], [10, 5]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "klimmzuege", "2026-12-16"), ["mehr", "8×7.5", "8×7.5"]);
});

test("vorschlag-abnahme-haelt", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page, { ziel: "abnahme" });
  await training(page, "2026-12-14", "bankdruecken", [[10, 60], [10, 60]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-16"), ["halten", "10×60", "10×60"]);
});

test("erholungswoche", async (page) => {
  await tag(page, "2027-01-13");   // fünfte und letzte Woche (ab 11.01.)
  await zyklus(page);
  await training(page, "2027-01-06", "bankdruecken", [[10, 80], [10, 80], [10, 80]]);
  await training(page, "2027-01-06", "liegestuetze", [[20, 0], [20, 0]]);
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2027-01-13"), ["erholung", "6×70", "6×70"]);
  assert.deepStrictEqual(await vorschlagKurz(page, "liegestuetze", "2027-01-13"), ["erholung", "16×0"]);
  // das leichte Training ist danach nicht die Grundlage für den nächsten Zyklus
  await training(page, "2027-01-13", "bankdruecken", [[6, 70], [6, 70]]);
  await page.evaluate(() => { daten.zyklen[0].beendet = "2027-01-17"; });
  await zyklus(page, { id: "z2", start: "2027-01-18" });
  assert.deepStrictEqual(await vorschlagKurz(page, "bankdruecken", "2027-01-18"), ["mehr", "8×82.5", "8×82.5", "8×82.5"]);
  // ohne Erholungswoche läuft die letzte Woche normal
  await page.evaluate(() => { daten.zyklen = daten.zyklen.slice(0, 1); daten.zyklen[0].beendet = null; daten.zyklen[0].erholung = false; daten.trainings.pop(); });
  assert.strictEqual((await vorschlagKurz(page, "bankdruecken", "2027-01-13"))[0], "mehr");
});

test("vorschlag-im-training", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page);
  await training(page, "2026-12-14", "bankdruecken", [[10, 60], [10, 60], [10, 60]]);
  await page.evaluate(() => { starteTraining(["bankdruecken"]); oeffneUebung(0); });
  const text = (await page.innerText("#training-vorschlag")).replace(/\u00a0/g, " ");
  assert.strictEqual(text.split("\n")[0], "Heute: 3 × 6–10 mit 62,5 kg");
  assert.ok(text.includes("2,5 kg mehr"), text);
  assert.strictEqual(await page.inputValue('#tab-training input[data-feld="kg"][data-satz="0"]'), "62,5");
  // jeder Wert bleibt änderbar
  await page.fill('#tab-training input[data-feld="kg"][data-satz="0"]', "70");
  await page.click(".satz-gross");
  assert.deepStrictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0]), { wdh: 8, kg: 70, fertig: true });
});

test("nachtragen-ohne-vorschlag", async (page) => {
  // beim Nachtragen zählt, was man wirklich gemacht hat: Sätze wie letztes Mal
  await tag(page, "2026-12-16");
  await zyklus(page);
  await training(page, "2026-12-14", "bankdruecken", [[10, 60]]);
  await page.evaluate(() => { oeffneEditor(null); editorUebungHinzufuegen("bankdruecken"); });
  assert.deepStrictEqual(await page.evaluate(() => editorTraining.uebungen[0].saetze), [{ wdh: 10, kg: 60 }]);
});

// ===== Verpasste Wochen =====

test("woche-verpasst-nachholen", async (page) => {
  await tag(page, "2026-12-30");   // Woche 3, in Woche 2 (ab 21.12.) kein Training
  await zyklus(page);
  await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
  await page.evaluate(() => zeigeTab("start"));
  assert.ok((await page.textContent(".zyklus-frage")).includes("Eine Woche ohne Training"));
  await page.click('[data-aktion="zyklus-nachholen"]');
  assert.strictEqual(await page.locator(".zyklus-frage").count(), 0);
  const r = await page.evaluate(() => ({ p: daten.zyklen[0].pausen, ende: zyklusEnde(daten.zyklen[0]), stand: zyklusStandText(daten.zyklen[0]) }));
  assert.deepStrictEqual(r, { p: ["2026-12-21"], ende: "2027-01-24", stand: "Woche 2 von 5" });
});

test("woche-verpasst-weitermachen", async (page) => {
  await tag(page, "2026-12-30");
  await zyklus(page);
  await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
  await page.evaluate(() => oeffneZyklus("z1"));
  await page.click('[data-aktion="zyklus-weiter"]');
  const r = await page.evaluate(() => ({ v: daten.zyklen[0].verpasst, ende: zyklusEnde(daten.zyklen[0]), stand: zyklusStandText(daten.zyklen[0]), offen: offeneWochen(daten.zyklen[0]) }));
  assert.deepStrictEqual(r, { v: ["2026-12-21"], ende: "2027-01-17", stand: "Woche 3 von 5", offen: [] });
});

test("lange-pause-nachholen", async (page) => {
  // zehn Wochen weg: nachholen verlängert so lange, bis der Zyklus wieder in der aktuellen Woche weitergeht
  await tag(page, "2027-03-03");
  await zyklus(page);
  await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
  await page.evaluate(() => entscheideOffeneWochen(daten.zyklen[0], true));
  assert.deepStrictEqual(await page.evaluate(() => [zyklusPhase(daten.zyklen[0]), zyklusStandText(daten.zyklen[0]), offeneWochen(daten.zyklen[0]).length]), ["laeuft", "Woche 2 von 5", 0]);
});

// ===== Ergebnis und Ende =====

test("ergebnis-und-abschliessen", async (page) => {
  await tag(page, "2027-01-18");
  await zyklus(page);
  for (const [d, kg] of [["2026-12-15", 60], ["2026-12-22", 62.5], ["2026-12-29", 65], ["2027-01-05", 67.5]]) await training(page, d, "bankdruecken", [[8, kg]]);
  await training(page, "2027-01-12", "bankdruecken", [[6, 60]]);   // Erholungswoche zählt nicht für die Kraft
  await page.evaluate(() => zeigeTab("start"));
  assert.ok((await page.textContent(".zyklus-fertig")).includes("Mesozyklus geschafft"));
  await page.click('.zyklus-fertig [data-aktion="zyklus-oeffnen"]');
  const kraft = (await page.textContent("#zyklus-kraft")).replace(/\u00a0/g, " ");
  assert.ok(kraft.includes("76 → 86 kg") && kraft.includes("+13 %"), kraft);   // 8 × 60 = 76, 8 × 67,5 = 85,5
  assert.ok((await page.textContent("#zyklus-trainings")).replace(/\s+/g, " ").includes("5 von 15"));
  await page.click('[data-aktion="zyklus-abschliessen"]');
  assert.strictEqual(await page.evaluate(() => daten.zyklen[0].beendet), "2027-01-17");
  await page.click('[data-aktion="zyklus-zurueck"]');
  assert.ok((await page.textContent("#zyklus-alte")).includes("14.12.2026 – 17.01.2027"));
  assert.strictEqual(await page.locator('[data-aktion="zyklus-neu"]').count(), 1, "ein neuer geht wieder");
});

test("alle-uebungen-gemessen", async (page) => {
  await tag(page, "2026-12-30");
  for (const ziel of ["muskel", "abnahme"]) {
    await page.evaluate(() => { daten.zyklen = []; daten.trainings = []; });
    await zyklus(page, { ziel, fokus: [] });
    await training(page, "2026-12-01", "latzug", [[8, 50]]);   // vor dem Zyklus: zählt nicht
    await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
    await training(page, "2026-12-22", "bankdruecken", [[8, 66]]);
    await training(page, "2026-12-15", "kniebeugen", [[8, 100]]);
    await training(page, "2026-12-22", "kniebeugen", [[8, 100]]);
    await training(page, "2026-12-15", "liegestuetze", [[20, 0]]);
    await training(page, "2026-12-22", "liegestuetze", [[25, 0]]);
    await training(page, "2026-12-22", "seitheben", [[8, 10]]);
    await page.evaluate(() => oeffneZyklus("z1"));
    const text = (await page.textContent("#zyklus-kraft")).replace(/\u00a0/g, " ");
    assert.ok(text.includes("76 → 84 kg+10 %") && text.includes("127 → 127 kg±0 %"), text);
    assert.ok(text.includes("20 → 25 Wdh+25 %"), "ohne Zusatzgewicht zählen Wiederholungen: " + text);
    assert.ok(text.includes("Seitheben13 kg") && !text.includes("Latzug"), text);
    assert.strictEqual(await page.textContent("#zyklus-schnitt"), "+5 %", "Schnitt nur aus Übungen mit Gewicht");
  }
});

test("lange-liste-aufklappen", async (page) => {
  await tag(page, "2026-12-30");
  await zyklus(page, { fokus: [] });
  for (const id of ["bankdruecken", "kniebeugen", "latzug", "rudern", "seitheben", "beinpresse", "face-pulls"]) await training(page, "2026-12-15", id, [[8, 40]]);
  await page.evaluate(() => oeffneZyklus("z1"));
  assert.strictEqual(await page.locator("#zyklus-kraft .zyklus-kraft").count(), 5);
  await page.click('[data-aktion="zyklus-alle"]');
  assert.strictEqual(await page.locator("#zyklus-kraft .zyklus-kraft").count(), 7);
  assert.strictEqual(await page.locator('[data-aktion="zyklus-alle"]').count(), 0);
});

test("kraft-misst-nur-fokus", async (page) => {
  await tag(page, "2026-12-30");
  await zyklus(page, { ziel: "kraft" });
  await training(page, "2026-12-15", "bankdruecken", [[5, 60]]);
  await training(page, "2026-12-15", "seitheben", [[8, 10]]);
  assert.deepStrictEqual(await page.evaluate(() => zyklusUebungen(daten.zyklen[0])), ["bankdruecken"]);
  await page.evaluate(() => oeffneZyklus("z1"));
  assert.strictEqual(await page.locator("#zyklus-schnitt").count(), 0);
});

test("vorzeitig-beenden-und-loeschen", async (page) => {
  await tag(page, "2026-12-23");
  await zyklus(page);
  await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
  await page.evaluate(() => oeffneZyklus("z1"));
  await page.click('[data-aktion="zyklus-beenden"]');
  assert.strictEqual(await page.evaluate(() => daten.zyklen[0].beendet), "2026-12-23");
  assert.strictEqual(await vorschlagKurz(page, "bankdruecken", "2026-12-23"), null);
  await page.click('[data-aktion="zyklus-loeschen"]');
  assert.deepStrictEqual(await page.evaluate(() => [daten.zyklen.length, daten.trainings.length]), [0, 1]);
});

// ===== Körpergewicht =====

test("gewicht-alte-trainings-bleiben", async (page) => {
  await tag(page, "2026-12-16");
  await page.evaluate(() => { daten.einstellungen.koerpergewicht = 80; });
  await training(page, "2026-12-01", "klimmzuege", [[10, 0]]);
  const vorher = await page.evaluate(() => [bestleistungen("klimmzuege").einsRM.wert, berechneVolumen(daten.trainings[0])]);
  // in den Einstellungen geändert: gilt ab heute
  await page.click("#btn-einstellungen");
  await page.fill("#set-gewicht", "76");
  await page.click('[data-aktion="einstellungen-speichern"]');
  assert.deepStrictEqual(await page.evaluate(() => daten.gewichte), [{ datum: "2026-12-01", kg: 80, auto: true }, { datum: "2026-12-16", kg: 76 }]);
  assert.deepStrictEqual(await page.evaluate(() => [bestleistungen("klimmzuege").einsRM.wert, berechneVolumen(daten.trainings[0])]), vorher);
  assert.strictEqual(await page.evaluate(() => kgEffektiv("klimmzuege", 0)), 76);
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.koerpergewicht), 76);
});

test("gewicht-tippfehler-am-selben-tag", async (page) => {
  // erster Eintrag vertippt und gleich korrigiert: der falsche Wert bleibt nirgends hängen
  await tag(page, "2026-12-16");
  await training(page, "2026-12-01", "klimmzuege", [[10, 0]]);
  await page.evaluate(() => { trageGewichtEin("2026-12-16", 57); trageGewichtEin("2026-12-16", 75); });
  assert.deepStrictEqual(await page.evaluate(() => [daten.gewichte, gewichtAm("2026-12-01")]), [[{ datum: "2026-12-16", kg: 75 }], 75]);
});

test("zunehmen-ist-kein-gewichtsrekord", async (page) => {
  await tag(page, "2026-12-16");
  await training(page, "2026-12-01", "klimmzuege", [[8, 10]]);
  await training(page, "2026-12-15", "klimmzuege", [[8, 10]]);
  await page.evaluate(() => { daten.gewichte = [{ datum: "2026-12-01", kg: 75 }, { datum: "2026-12-10", kg: 80 }]; });
  const arten = await page.evaluate(() => neueRekorde(daten.trainings[1].id).map((r) => r.art));
  assert.ok(!arten.includes("gewicht"), String(arten));
});

test("gewicht-eintragen-und-loeschen", async (page) => {
  await tag(page, "2026-12-16");
  await zyklus(page, { ziel: "abnahme" });
  await page.evaluate(() => { trageGewichtEin("2026-12-14", 81); oeffneZyklus("z1"); });
  await page.fill("#zyklus-kg", "8");
  await page.click('[data-aktion="zyklus-gewicht"]');
  assert.ok((await page.textContent("#meldung-gewicht")).includes("zwischen 30 und 250"));
  await page.fill("#zyklus-kg", "80,2");
  await page.click('[data-aktion="zyklus-gewicht"]');
  const text = (await page.textContent("#zyklus-gewicht")).replace(/\u00a0/g, " ");
  assert.ok(text.includes("80,6 kg") && text.includes("−0,4 kg seit Beginn"), text);
  assert.strictEqual(await page.evaluate(() => Chart.getChart("chart-gewicht").data.datasets.length), 2);
  await page.click('[data-aktion="zyklus-gewicht-weg"][data-datum="2026-12-16"]');
  assert.deepStrictEqual(await page.evaluate(() => [daten.gewichte.length, daten.einstellungen.koerpergewicht]), [1, 81]);
});

// ===== Sicherheit der Daten =====

test("kaputter-zyklus-loescht-keine-trainings", async (page) => {
  await training(page, "2026-12-01", "bankdruecken", [[8, 60]]);
  await zyklus(page);
  await page.evaluate(() => {
    const d = JSON.parse(localStorage.gymlog_daten);
    d.zyklen.push({ id: "kaputt" }, { id: "z9", ziel: "muskel", wochen: 99 });
    d.gewichte = [{ datum: "2026-12-02", kg: 80 }, { datum: "x", kg: 80 }, { datum: "2026-12-03", kg: 5 }];
    localStorage.gymlog_daten = JSON.stringify(d);
  });
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => [daten.trainings.length, daten.zyklen.map((z) => z.id), daten.gewichte, localStorage.getItem("gymlog_daten_ungueltig")]),
    [1, ["z1"], [{ datum: "2026-12-02", kg: 80 }], null]);
});

test("sicherung-mit-zyklus", async (page) => {
  await zyklus(page);
  await page.evaluate(() => trageGewichtEin("2026-12-14", 81));
  await page.click("#btn-einstellungen");
  const [ladung] = await Promise.all([page.waitForEvent("download"), page.click('[data-aktion="export"]')]);
  const pfad = await ladung.path();
  await page.evaluate(() => { daten.zyklen = []; daten.gewichte = []; speichereDaten(); });
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: require("node:fs").readFileSync(pfad) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.deepStrictEqual(await page.evaluate(() => [daten.zyklen.length, daten.gewichte.length]), [1, 1]);
});

test("fokus-uebung-nicht-loeschbar", async (page) => {
  await page.evaluate(() => { daten.eigeneUebungen.push({ id: "eigen-1", name: "Ringrudern", geraet: "Körpergewicht", haupt: ["Bizeps"], hilfs: [], koerpergewicht: true, eigen: true }); });
  await zyklus(page, { fokus: ["eigen-1"] });
  assert.ok((await page.evaluate(() => loescheEigeneUebung("eigen-1"))).includes("kann nicht gelöscht werden"));
});

// ===== Englisch und große Schrift =====

test("zyklus-englisch", async (page) => {
  await tag(page, "2026-12-30");
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; wendeSpracheAn(); });
  const reste = (ort) => page.evaluate(() => {
    const funde = [];
    const gang = document.createTreeWalker(document.querySelector(".tab.sichtbar"), NodeFilter.SHOW_TEXT);
    while (gang.nextNode()) { const t = gang.currentNode.textContent.trim(); if (/[äöüß]|\b(Woche|Wochen|von|bis|Heute|Kraft|Ziel|Satz|mit)\b/.test(t) || (EN[t] !== undefined && EN[t] !== t && !Object.values(EN).includes(t))) funde.push(t); }
    return funde;
  }).then((f) => assert.deepStrictEqual(f, [], ort));
  await page.evaluate(() => { zeigeTab("splits"); }); await reste("Splits leer");
  await page.evaluate(() => { oeffneZyklusFormular(); zyklusEntwurf.ziel = "kraft"; zyklusEntwurf.fokus = ["bankdruecken"]; zeigeZyklus(); }); await reste("Formular");
  assert.deepStrictEqual(await page.locator("#tab-zyklus p.feld-label").allTextContents(), ["Goal", "Duration", "Start", "Focus exercises (1 to 3)"]);
  await zyklus(page, { ziel: "kraft" });
  await training(page, "2026-12-15", "bankdruecken", [[8, 60]]);
  await page.evaluate(() => { trageGewichtEin("2026-12-15", 80); trageGewichtEin("2026-12-29", 79); zeigeTab("start"); }); await reste("Start");
  await page.evaluate(() => oeffneZyklus("z1")); await reste("Seite");
  await page.evaluate(() => { daten.zyklen[0].ziel = "muskel"; ["kniebeugen", "latzug", "rudern", "seitheben", "beinpresse", "liegestuetze"].forEach((u, i) => ["2026-12-15", "2026-12-22"].forEach((d) => daten.trainings.push({ id: u + d, datum: d, start: null, ende: null, uebungen: [{ uebungId: u, saetze: [{ wdh: 8, kg: i === 5 ? 0 : 20 }] }] }))); oeffneZyklus("z1"); }); await reste("Seite mit allen Übungen");
  await page.evaluate(() => { daten.zyklen[0].ziel = "kraft"; });
  await page.evaluate(() => { starteTraining(["bankdruecken", "kniebeugen"]); oeffneUebung(0); }); await reste("Training");
  assert.ok((await page.innerText("#training-vorschlag")).startsWith("Today: 1 × 3–5 at"));
});

test("zyklus-grosse-schrift", async (page) => {
  await tag(page, "2026-12-30");
  await zyklus(page, { fokus: ["bankdruecken", "wadenpresse", "french-press"] });
  await training(page, "2026-12-15", "wadenpresse", [[8, 160]]);
  await training(page, "2026-12-29", "wadenpresse", [[8, 180]]);
  await page.evaluate(() => { trageGewichtEin("2026-12-15", 80); document.documentElement.style.setProperty("--pt", (23 / 17) + "px"); });
  const passt = async (ort) => assert.deepStrictEqual(await page.evaluate(() => [...document.querySelectorAll(".tab.sichtbar .karte *, .tab.sichtbar .segment *, .tab.sichtbar .schalter *")]
    .filter((e) => e.getBoundingClientRect().right > document.documentElement.clientWidth || (e.tagName === "BUTTON" && e.scrollWidth > e.clientWidth + 1)).map((e) => e.className + ": " + e.textContent.slice(0, 40))), [], ort);
  for (const [ort, f] of [["start", () => zeigeTab("start")], ["splits", () => zeigeTab("splits")], ["seite", () => oeffneZyklus("z1")], ["formular", () => oeffneZyklusFormular()]]) {
    await page.evaluate(f);
    await passt(ort);
  }
});

laufeTests();

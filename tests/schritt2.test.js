// Tests für Schritt 2: Logik für Verlauf und Rekorde.
// Aufruf: node tests/schritt2.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Legt Trainings an: Liste von [id, datum, [[uebungId, [[wdh, kg], ...]], ...]]
async function lege(page, trainings) {
  await page.evaluate((liste) => {
    liste.forEach(([id, datum, uebungen]) => {
      daten.trainings.push({
        id, datum, start: null, ende: null,
        uebungen: uebungen.map(([uebungId, saetze]) => ({ uebungId, saetze: saetze.map(([wdh, kg]) => ({ wdh, kg })) }))
      });
    });
    speichereDaten();
  }, trainings);
}
const bank = (saetze) => [["bankdruecken", saetze]];

test("epley", async (page) => {
  const r = await page.evaluate(() => {
    daten.einstellungen.koerpergewicht = 75;
    return [schaetze1RM("bankdruecken", { wdh: 8, kg: 60 }), schaetze1RM("bankdruecken", { wdh: 1, kg: 100 }),
      schaetze1RM("klimmzuege", { wdh: 5, kg: 10 }), kgEffektiv("klimmzuege", 10), kgEffektiv("bankdruecken", 10)];
  });
  assert.strictEqual(r[0], 76);
  assert.strictEqual(r[1], 100);
  assert.ok(Math.abs(r[2] - 99.1667) < 0.001, String(r[2]));
  assert.strictEqual(r[3], 85);
  assert.strictEqual(r[4], 10);
});

test("chronologisch", async (page) => {
  await lege(page, [["a", "2026-12-12", bank([[8, 60]])], ["b", "2026-12-01", bank([[8, 60]])], ["c", "2026-12-05", bank([[8, 60]])]]);
  const r = await page.evaluate(() => trainingsChronologisch().map(t => t.datum));
  assert.deepStrictEqual(r, ["2026-12-01", "2026-12-05", "2026-12-12"]);
  assert.strictEqual(await page.evaluate(() => daten.trainings[0].id), "a");
});

test("verlauf", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60], [6, 65]])], ["b", "2026-12-05", [["dips", [[5, 0]]]]], ["c", "2026-12-08", bank([[8, 62.5]])]]);
  const r = await page.evaluate(() => verlaufFuerUebung("bankdruecken"));
  assert.strictEqual(r.length, 2);
  assert.strictEqual(r[0].trainingId, "c");
  assert.strictEqual(r[0].datum, "2026-12-08");
  assert.strictEqual(r[1].schwerstesKg, 65);
  assert.strictEqual(r[1].saetze.length, 2);
  assert.strictEqual(r[0].schwerstesKg, 62.5);
  assert.strictEqual(r[0].bestes1RM, 62.5 * (1 + 8 / 30));
});

test("bestleistung-gewicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-05", bank([[5, 62.5]])], ["c", "2026-12-08", bank([[8, 60]])]]);
  const b = await page.evaluate(() => bestleistungen("bankdruecken"));
  assert.strictEqual(b.gewicht.kg, 62.5);
  assert.strictEqual(b.gewicht.wdh, 5);
  assert.strictEqual(b.gewicht.datum, "2026-12-05");
});

test("bestleistung-nachgetragen", async (page) => {
  await lege(page, [["a", "2026-12-10", bank([[8, 60]])], ["b", "2026-12-01", bank([[8, 70]])]]);
  const b = await page.evaluate(() => bestleistungen("bankdruecken"));
  assert.strictEqual(b.gewicht.kg, 70);
  assert.strictEqual(b.gewicht.datum, "2026-12-01");
});

test("bestleistung-gleichstand-frueheste", async (page) => {
  await lege(page, [["a", "2026-12-10", bank([[8, 60]])], ["b", "2026-12-01", bank([[5, 60]])]]);
  const b = await page.evaluate(() => bestleistungen("bankdruecken"));
  assert.strictEqual(b.gewicht.datum, "2026-12-01");
  assert.strictEqual(b.gewicht.wdh, 5);
});

test("einsrm", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60], [1, 70]])]]);
  const b = await page.evaluate(() => bestleistungen("bankdruecken"));
  assert.strictEqual(b.einsRM.wert, 76);
  assert.strictEqual(b.einsRM.kg, 60);
  assert.strictEqual(b.einsRM.wdh, 8);
});

test("wdh-je-gewicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60], [10, 60], [12, 50]])]]);
  const b = await page.evaluate(() => bestleistungen("bankdruecken"));
  assert.deepStrictEqual(b.wdhJeGewicht.map(x => [x.kg, x.wdh]), [[60, 10], [50, 12]]);
});

test("nie-gemacht", async (page) => {
  assert.strictEqual(await page.evaluate(() => bestleistungen("wadenheben")), null);
});

test("rekord-pflicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[5, 65]])]]);
  const r = await page.evaluate(() => neueRekorde("b"));
  const g = r.find(x => x.art === "gewicht");
  assert.deepStrictEqual(g, { uebungId: "bankdruecken", art: "gewicht", neu: "65\u00a0kg", vorher: "60\u00a0kg" });
});

test("rekord-text-komma", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[8, 62.5]])]]);
  const r = await page.evaluate(() => neueRekorde("b"));
  assert.strictEqual(r.find(x => x.art === "gewicht").neu, "62,5\u00a0kg");
  const e = r.find(x => x.art === "1rm");
  assert.strictEqual(e.neu, "≈ 79\u00a0kg");
  assert.strictEqual(e.vorher, "≈ 76\u00a0kg");
});

test("rekord-erstes-mal", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])]]);
  assert.deepStrictEqual(await page.evaluate(() => neueRekorde("a")), []);
});

test("rekord-gleiches-gewicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[10, 60]])]]);
  const r = await page.evaluate(() => neueRekorde("b"));
  assert.ok(!r.some(x => x.art === "gewicht"));
  const w = r.find(x => x.art === "wdh");
  assert.deepStrictEqual([w.neu, w.vorher], ["10 Wdh bei 60\u00a0kg", "8 Wdh"]);
  assert.ok(r.some(x => x.art === "1rm"));
});

test("rekord-wdh-neues-gewicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[3, 50]])]]);
  assert.ok(!(await page.evaluate(() => neueRekorde("b"))).some(x => x.art === "wdh"));
});

test("rekord-nachgetragen-alt", async (page) => {
  await lege(page, [["a", "2026-12-10", bank([[8, 60]])], ["b", "2026-12-01", bank([[8, 80]])]]);
  assert.deepStrictEqual(await page.evaluate(() => neueRekorde("b")), []);
  // das spätere Training vergleicht sich jetzt mit dem schweren, älteren: kein Rekord
  assert.deepStrictEqual(await page.evaluate(() => neueRekorde("a")), []);
});

test("rekord-bester-wert-je-art", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[8, 62.5], [8, 65]])]]);
  const r = await page.evaluate(() => neueRekorde("b"));
  assert.strictEqual(r.filter(x => x.art === "gewicht").length, 1);
  assert.strictEqual(r.find(x => x.art === "gewicht").neu, "65\u00a0kg");
});

test("rekord-koerpergewicht", async (page) => {
  await lege(page, [["a", "2026-12-01", [["klimmzuege", [[8, 0]]]]], ["b", "2026-12-08", [["klimmzuege", [[8, 5]]]]]]);
  const g = (await page.evaluate(() => neueRekorde("b"))).find(x => x.art === "gewicht");
  assert.strictEqual(g.neu, "+5\u00a0kg");
  assert.strictEqual(g.vorher, "Körpergewicht");
});

test("rekord-geloescht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[8, 70]])]]);
  assert.strictEqual(await page.evaluate(() => bestleistungen("bankdruecken").gewicht.kg), 70);
  const kg = await page.evaluate(() => {
    daten.trainings = daten.trainings.filter(t => t.id !== "b");
    return bestleistungen("bankdruecken").gewicht.kg;
  });
  assert.strictEqual(kg, 60);
});

test("trainierte-uebungen", async (page) => {
  await lege(page, [["a", "2026-12-01", [["bankdruecken", [[8, 60]]], ["dips", [[5, 0]]]]], ["b", "2026-12-08", bank([[8, 62]])], ["c", "2026-12-05", [["dips", [[5, 0]]]]]]);
  const r = await page.evaluate(() => trainierteUebungen());
  assert.deepStrictEqual(r, [
    { uebungId: "bankdruecken", anzahl: 2, zuletzt: "2026-12-08" },
    { uebungId: "dips", anzahl: 2, zuletzt: "2026-12-05" }
  ]);
});

// ---- Anzeige: Tab Fortschritt und Zusammenfassung ----
const sichtbarText = (page, sel) => page.evaluate((s) => document.querySelector(s).innerText, sel);

test("fortschritt-leer", async (page) => {
  await page.click('nav.leiste [data-tab="fortschritt"]');
  const t = await sichtbarText(page, "#tab-fortschritt");
  assert.ok(t.includes("Noch keine Trainings. Trage dein erstes Training ein!"), t);
  assert.ok(t.includes("Übung suchen"), t);
});

test("fortschritt-liste", async (page) => {
  await lege(page, [["a", "2026-12-01", [["bankdruecken", [[8, 60]]], ["dips", [[5, 0]]]]], ["b", "2026-12-14", bank([[8, 62.5]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  const karten = await page.$$eval("#tab-fortschritt .fortschritt-karte", (k) => k.map((x) => x.innerText));
  assert.strictEqual(karten.length, 2);
  assert.ok(karten[0].includes("Bankdrücken") && karten[0].includes("2× trainiert") && karten[0].includes("Mo.,\u00a014.12.2026") && karten[0].includes("62,5\u00a0kg"), karten[0]);
  assert.ok(karten[1].includes("Dips") && karten[1].includes("5 Wdh"), karten[1]);
});

test("fortschritt-detail", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60], [8, 60]])], ["b", "2026-12-16", bank([[8, 62.5]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.click("#tab-fortschritt .fortschritt-karte");
  const t = await sichtbarText(page, "#tab-fortschritt");
  assert.ok(t.includes("Höchstes Gewicht: 62,5\u00a0kg × 8 · Mi.,\u00a016.12.2026"), t);
  assert.ok(t.includes("Bestes 1RM: ≈ 79\u00a0kg (62,5\u00a0kg × 8) · Mi.,\u00a016.12.2026"), t);
  assert.ok(t.includes("62,5\u00a0kg: 8 Wdh") && t.includes("60\u00a0kg: 8 Wdh"), t);
  const eintraege = await page.$$eval("#tab-fortschritt .verlauf-eintrag", (k) => k.map((x) => x.innerText));
  assert.strictEqual(eintraege.length, 2);
  assert.ok(eintraege[0].includes("Mi.,\u00a016.12.2026") && eintraege[0].includes("8 × 62,5\u00a0kg"), eintraege[0]);
  assert.ok(eintraege[1].includes("Di.,\u00a001.12.2026") && eintraege[1].includes("8 × 60\u00a0kg"), eintraege[1]);
});

test("fortschritt-pflicht", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])]]);
  await page.click('nav.leiste [data-tab="log"]');
  await page.click('#tab-log [data-aktion="nachtragen"]');
  await page.fill("#editor-datum", "2026-12-10");
  await page.click('[data-aktion="uebung-neu"]');
  await page.fill("#auswahl-suche", "Bankdr");
  await page.click("#auswahl-liste .auswahl-eintrag");
  await page.fill('#tab-editor input[data-feld="kg"]', "65");
  await page.click('[data-aktion="editor-speichern"]');
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.click("#tab-fortschritt .fortschritt-karte");
  const t = await sichtbarText(page, "#tab-fortschritt");
  assert.ok(t.includes("Höchstes Gewicht: 65\u00a0kg"), t);
  const eintraege = await page.$$eval("#tab-fortschritt .verlauf-eintrag", (k) => k.map((x) => x.innerText));
  assert.ok(eintraege[0].includes("65\u00a0kg") && eintraege[0].includes("Rekord"), eintraege[0]);
  assert.ok(!eintraege[1].includes("Rekord"), eintraege[1]);
});

test("fortschritt-suche", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.click('#tab-fortschritt [data-aktion="suchen"]');
  await page.fill("#auswahl-suche", "Kniebeuge");
  await page.click("#auswahl-liste .auswahl-eintrag");
  const t = await sichtbarText(page, "#tab-fortschritt");
  assert.ok(t.includes("Noch keine Einträge für diese Übung."), t);
});

test("fortschritt-zurueck", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.click("#tab-fortschritt .fortschritt-karte");
  await page.click('#tab-fortschritt [data-aktion="alle"]');
  assert.ok((await sichtbarText(page, "#tab-fortschritt")).includes("Übung suchen"));
  await page.click("#tab-fortschritt .fortschritt-karte");
  await page.click('nav.leiste [data-tab="log"]');
  await page.click('nav.leiste [data-tab="fortschritt"]');
  assert.ok((await sichtbarText(page, "#tab-fortschritt")).includes("Übung suchen"));
});

async function liveBeenden(page, frueherKg, jetztKg) {
  await lege(page, [["a", "2026-12-01", bank([[8, frueherKg]])]]);
  await page.evaluate((kg) => {
    starteTraining(["bankdruecken"]);
    setzeWert(0, 0, "kg", String(kg)); setzeWert(0, 0, "wdh", "8");
    satzFertig(0, 0);
  }, jetztKg);
  await page.click('#tab-training [data-aktion="beenden"]');
  return sichtbarText(page, "#training-inhalt");
}

test("zusammenfassung-rekord", async (page) => {
  const t = await liveBeenden(page, 60, 65);
  assert.ok(t.includes("Neue Rekorde") && t.includes("Bankdrücken: Gewicht 65\u00a0kg (vorher 60\u00a0kg)"), t);
  assert.ok(t.includes("Bankdrücken: 1RM ≈ 82\u00a0kg (vorher ≈ 76\u00a0kg)"), t);
});

test("zusammenfassung-kein-rekord", async (page) => {
  const t = await liveBeenden(page, 60, 60);
  assert.ok(t.includes("Keine neuen Rekorde"), t);
});

test("fortschritt-escaped", async (page) => {
  await page.evaluate(() => {
    daten.eigeneUebungen.push({ id: "eigen1", name: "<b>Fett</b>", haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false });
    daten.trainings.push({ id: "a", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "eigen1", saetze: [{ wdh: 5, kg: 10 }] }] });
    speichereDaten();
  });
  await page.click('nav.leiste [data-tab="fortschritt"]');
  assert.strictEqual(await page.$$eval("#tab-fortschritt b", (b) => b.length), 0);
  await page.click("#tab-fortschritt .fortschritt-karte");
  assert.strictEqual(await page.$$eval("#tab-fortschritt b", (b) => b.length), 0);
  assert.ok((await sichtbarText(page, "#tab-fortschritt")).includes("<b>Fett</b>"));
});

test("fortschritt-breite", async (page) => {
  await lege(page, [["a", "2026-12-01", [["bankdruecken", [[8, 60], [8, 60], [8, 60], [8, 60], [8, 60], [8, 60]]], ["klimmzuege", [[5, 0]]]]], ["b", "2026-12-08", bank([[8, 62.5], [8, 62.5], [8, 62.5], [8, 62.5], [8, 62.5], [8, 62.5]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
  await page.click("#tab-fortschritt .fortschritt-karte");
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
});

test("doppelte-uebung-im-training", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", [["bankdruecken", [[5, 65]]], ["bankdruecken", [[10, 62]]]]]]);
  const r = await page.evaluate(() => ({ rek: neueRekorde("b").filter(x => x.art === "gewicht"), v: verlaufFuerUebung("bankdruecken"), n: trainierteUebungen()[0].anzahl }));
  assert.strictEqual(r.rek.length, 1);
  assert.strictEqual(r.rek[0].neu, "65\u00a0kg");
  assert.strictEqual(r.v[0].saetze.length, 2);
  assert.strictEqual(r.v[0].schwerstesKg, 65);
  assert.strictEqual(r.n, 2);
});

test("wdh-je-gewicht-als-chips", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60], [5, 65]])]]);
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.click("#tab-fortschritt .fortschritt-karte");
  const chips = await page.$$eval("#tab-fortschritt .karte:first-of-type .log-chip", (c) => c.map((x) => x.textContent));
  assert.deepStrictEqual(chips, ["65\u00a0kg: 5 Wdh", "60\u00a0kg: 8 Wdh"]);
});

test("kein-1rm-rekord-bei-gleichem-gerundetem-wert", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[10, 60]])], ["b", "2026-12-08", bank([[7, 65]])]]);
  const r = await page.evaluate(() => neueRekorde("b").map(x => x.art));
  assert.ok(!r.includes("1rm"), r.join());
});

test("detail-scrollt-nach-oben", async (page) => {
  const viele = [];
  for (let i = 0; i < 30; i++) viele.push(["t" + i, "2026-11-" + String(i + 1).padStart(2, "0"), bank([[8, 60]]).concat([["dips", [[5, 0]]]])]);
  await lege(page, viele);
  await page.evaluate(() => { daten.eigeneUebungen.push({ id: "e1", name: "Extra", haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false }); for (let i = 0; i < 20; i++) daten.trainings.push({ id: "z" + i, datum: "2026-10-" + String(i + 1).padStart(2, "0"), start: null, ende: null, uebungen: [{ uebungId: "e1", saetze: [{ wdh: 5, kg: 10 + i }] }] }); speichereDaten(); });
  await page.click('nav.leiste [data-tab="fortschritt"]');
  await page.evaluate(() => { document.body.style.minHeight = "3000px"; window.scrollTo(0, 400); });
  assert.ok(await page.evaluate(() => window.scrollY) > 0);
  await page.evaluate(() => { window.scrollTo(0, 400); zeigeUebungsFortschritt("e1"); });
  assert.strictEqual(await page.evaluate(() => window.scrollY), 0);
  await page.evaluate(() => window.scrollTo(0, 400));
  await page.click('#tab-fortschritt [data-aktion="alle"]');
  assert.strictEqual(await page.evaluate(() => window.scrollY), 0);
});

laufeTests();

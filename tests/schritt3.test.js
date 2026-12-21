// Tests für Schritt 3: Muskeln (Logik, Anzeige) und eigene Übungen.
// Aufruf: node tests/schritt3.test.js [Namensfilter]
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
// Reiz der Muskeln eines Trainings (Objekt)
const reizVon = (page, id) => page.evaluate((i) => muskelReizFuerTraining(daten.trainings.find(t => t.id === i)), id);

// ===== Task 1: Logik =====

test("wdh-faktor", async (page) => {
  const r = await page.evaluate(() => [4, 5, 10, 11, 15, 16].map(wdhFaktor));
  assert.deepStrictEqual(r, [0.25, 1, 1, 0.5, 0.5, 0.25]);
});

test("reiz-haupt-hilfs", async (page) => {
  await lege(page, [["a", "2026-12-14", bank([[8, 60]])]]);
  const r = await reizVon(page, "a");
  assert.deepStrictEqual(r, { "Brust": 1, "Trizeps": 0.5, "Schulter vorne": 0.5 });
});

test("reiz-gewichtsfaktor", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 60]])], ["b", "2026-12-08", bank([[8, 45]])], ["c", "2026-12-10", bank([[8, 70]])]]);
  assert.strictEqual((await reizVon(page, "b")).Brust, 0.75);
  assert.strictEqual((await reizVon(page, "c")).Brust, 1);
});

test("reiz-ausserhalb-bereich", async (page) => {
  await lege(page, [["a", "2026-12-01", bank([[8, 80]])], ["b", "2026-12-08", bank([[12, 60]])]]);
  assert.strictEqual((await reizVon(page, "b")).Brust, 0.5);
});

test("reiz-koerpergewicht", async (page) => {
  await lege(page, [["a", "2026-12-08", [["klimmzuege", [[8, 0]]]]]]);
  const r = await reizVon(page, "a");
  assert.strictEqual(r["Rücken (Lat)"], 1);
  assert.ok(Object.values(r).every(Number.isFinite));
});

test("kw-grenzen", async (page) => {
  const r = await page.evaluate(() => [
    kalenderwoche("2026-12-14"), wochenStart("2026-12-14"), wochenStart("2026-12-20"), kalenderwoche("2026-12-21"),
    kalenderwoche("2027-01-01"), wochenStart("2027-01-01"), zeitraumKalenderwoche("2027-01-01"), zeitraumKalenderwoche("2026-12-16")
  ]);
  assert.strictEqual(r[0], 51);
  assert.strictEqual(r[1], "2026-12-14");
  assert.strictEqual(r[2], "2026-12-14");
  assert.strictEqual(r[3], 52);
  assert.strictEqual(r[4], 53);
  assert.strictEqual(r[5], "2026-12-28");
  assert.deepStrictEqual(r[6], { von: "2026-12-28", bis: "2027-01-03", titel: "KW 53 · 28.12.2026–03.01.2027" });
  assert.deepStrictEqual(r[7], { von: "2026-12-14", bis: "2026-12-20", titel: "KW 51 · 14.–20.12.2026" });
});

test("uebersicht-pflicht", async (page) => {
  await lege(page, [["a", "2026-12-15", bank([[8, 60], [8, 60], [8, 60]])]]);
  const r = await page.evaluate(() => ({ u: muskelUebersicht("2026-12-14", "2026-12-20"), m: MUSKELN }));
  assert.deepStrictEqual(r.u.map(x => x.muskel), r.m);
  const reiz = (n) => r.u.find(x => x.muskel === n).reiz;
  ["Brust", "Trizeps", "Schulter vorne"].forEach(n => assert.ok(reiz(n) > 0, n));
  assert.strictEqual(reiz("Beine vorne"), 0);
});

test("uebersicht-leer", async (page) => {
  const r = await page.evaluate(() => muskelUebersicht("2026-12-14", "2026-12-20"));
  assert.strictEqual(r.length, 15);
  assert.ok(r.every(x => x.reiz === 0 && x.tage === 0 && x.staerke === 0));
});

test("staerke-frequenz", async (page) => {
  const staerke = (von, bis) => page.evaluate(([v, b]) => muskelUebersicht(v, b).find(x => x.muskel === "Brust").staerke, [von, bis]);
  const zehn = Array(10).fill([8, 60]);
  await lege(page, [["a", "2026-12-14", bank(zehn)]]);
  assert.strictEqual(await staerke("2026-12-14", "2026-12-20"), 0.6);
  await lege(page, [["b", "2026-12-15", bank(zehn.slice(0, 1))]]);
  // 11 effektive Sätze an 2 Tagen: voll
  assert.strictEqual(await staerke("2026-12-14", "2026-12-20"), 1);
  await page.evaluate(() => { daten.trainings = []; });
  await lege(page, [["c", "2026-12-14", bank(Array(3).fill([8, 60]))], ["d", "2026-12-16", bank(Array(2).fill([8, 60]))]]);
  assert.strictEqual(await staerke("2026-12-14", "2026-12-20"), 0.5);
  await page.evaluate(() => { daten.einstellungen.satzZiel = 20; });
  assert.strictEqual(await staerke("2026-12-14", "2026-12-20"), 0.25);
});

test("letzte-7-tage", async (page) => {
  const r = await page.evaluate(() => zeitraumLetzte7Tage("2026-12-16"));
  assert.deepStrictEqual(r, { von: "2026-12-10", bis: "2026-12-16", titel: "Letzte 7 Tage" });
});

test("reiz-text", async (page) => {
  assert.deepStrictEqual(await page.evaluate(() => [9.4, 3, 0.25, 1.5].map(reizText)), ["9,5", "3", "0,5", "1,5"]);
});

test("unbekannte-uebung", async (page) => {
  await lege(page, [["a", "2026-12-14", [["gibtsnicht", [[8, 60]]]]]]);
  assert.deepStrictEqual(await reizVon(page, "a"), {});
  assert.ok(await page.evaluate(() => muskelUebersicht("2026-12-14", "2026-12-20").every(x => x.reiz === 0)));
});

// ===== Task 2: Tab Muskeln und Muskel-Chips =====

// Datum von heute plus n Tagen (aus der Seite, lokale Zeit)
const heutePlus = (page, n) => page.evaluate((n) => datumPlusTage(datumText(new Date()), n), n);
const oeffneMuskeln = (page) => page.click('nav.leiste button[data-tab="muskeln"]');

test("muskeln-pflicht-ui", async (page) => {
  await lege(page, [["a", await heutePlus(page, 0), bank([[8, 60], [8, 60], [8, 60]])]]);
  await oeffneMuskeln(page);
  const nicht = await page.textContent("#muskeln-nicht");
  assert.ok(nicht.includes("Nicht trainiert") && nicht.includes("Beine vorne"));
  assert.ok(!nicht.includes("Brust") && !nicht.includes("Trizeps"));
  const liste = await page.textContent("#muskeln-liste");
  ["Brust", "Trizeps", "Schulter vorne"].forEach(n => assert.ok(liste.includes(n), n));
  assert.ok(liste.includes("3 eff. Sätze · 1× trainiert"));
  assert.ok(!liste.includes("Beine vorne"));
});

test("muskeln-leer", async (page) => {
  await oeffneMuskeln(page);
  assert.strictEqual(await page.locator("#muskeln-nicht .muskel-tag").count(), 15);
  assert.strictEqual(await page.locator(".muskel-zeile").count(), 0);
  assert.ok((await page.textContent("#tab-muskeln")).includes("Noch kein Muskel"));
});

test("muskeln-blaettern", async (page) => {
  await lege(page, [["a", await heutePlus(page, -7), bank([[8, 60]])]]);
  await oeffneMuskeln(page);
  assert.ok(await page.isDisabled('#tab-muskeln [data-aktion="woche-vor"]'));
  assert.strictEqual(await page.locator(".muskel-zeile").count(), 0);
  await page.click('#tab-muskeln [data-aktion="woche-zurueck"]');
  const titel = await page.evaluate(() => zeitraumKalenderwoche(datumPlusTage(datumText(new Date()), -7)).titel);
  assert.strictEqual(await page.textContent("#muskeln-titel"), titel);
  assert.ok((await page.textContent("#muskeln-liste")).includes("Brust"));
  assert.ok(!(await page.isDisabled('#tab-muskeln [data-aktion="woche-vor"]')));
  await page.click('#tab-muskeln [data-aktion="woche-vor"]');
  assert.ok(await page.isDisabled('#tab-muskeln [data-aktion="woche-vor"]'));
  // ein Tab-Wechsel zeigt wieder die aktuelle Woche
  await page.click('#tab-muskeln [data-aktion="woche-zurueck"]');
  await page.click('nav.leiste button[data-tab="log"]');
  await oeffneMuskeln(page);
  assert.ok(await page.isDisabled('#tab-muskeln [data-aktion="woche-vor"]'));
});

test("muskeln-7-tage", async (page) => {
  await lege(page, [["a", await heutePlus(page, -6), bank([[8, 60]])]]);
  await oeffneMuskeln(page);
  await page.click('#tab-muskeln [data-zeitraum="7tage"]');
  assert.ok((await page.textContent("#muskeln-titel")).includes("Letzte 7 Tage"));
  assert.ok((await page.textContent("#muskeln-liste")).includes("Brust"));
  assert.strictEqual(await page.locator('#tab-muskeln [data-aktion="woche-vor"]').count(), 0);
  await page.click('#tab-muskeln [data-zeitraum="woche"]');
  assert.ok((await page.textContent("#muskeln-titel")).startsWith("KW "));
});

test("muskeln-balken", async (page) => {
  await lege(page, [["a", await heutePlus(page, 0), bank(Array(10).fill([8, 60]))]]);
  await oeffneMuskeln(page);
  const breite = await page.evaluate(() => document.querySelector('.muskel-zeile[data-muskel="Brust"] .muskel-fuell').style.width);
  assert.strictEqual(breite, "60%");
  // sortiert nach Reiz absteigend: Brust zuerst
  assert.strictEqual(await page.getAttribute(".muskel-zeile", "data-muskel"), "Brust");
});

test("log-muskel-chips", async (page) => {
  await lege(page, [["a", "2026-12-14", bank([[8, 60], [8, 60], [8, 60]])]]);
  await page.click('nav.leiste button[data-tab="log"]');
  const t = await page.textContent(".log-karte .muskel-chips");
  assert.ok(t.includes("Brust 3") && t.includes("Trizeps 1,5") && t.includes("Schulter vorne 1,5"), t);
  assert.ok(t.indexOf("Brust") < t.indexOf("Trizeps"));
});

test("zusammenfassung-muskeln", async (page) => {
  await page.evaluate(() => { starteTraining(["bankdruecken"]); for (let i = 0; i < 3; i++) { aendereWert(0, i, "kg", 60); satzFertig(0, i); } });
  await page.click('#tab-training [data-aktion="beenden"]');
  const t = await page.textContent("#training-zusammenfassung-muskeln");
  assert.ok(t.includes("Trainierte Muskeln") && t.includes("Brust 3"), t);
});

test("muskeln-breite", async (page) => {
  await lege(page, [["a", await heutePlus(page, 0), [["bankdruecken", [[8, 60]]], ["kniebeugen", [[8, 80]]], ["klimmzuege", [[8, 0]]]]]]);
  for (const ziel of ["muskeln", "log"]) {
    await page.click('nav.leiste button[data-tab="' + ziel + '"]');
    const w = await page.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
    assert.ok(w[0] <= w[1], ziel + " " + w.join(" > "));
  }
});

// ===== Review: Geschwindigkeit und Reiz 0 =====

test("log-schnell", async (page) => {
  // 300 Trainings mit je 6 Übungen und 4 Sätzen, ein Teil davon in der aktuellen Woche
  await page.evaluate(() => {
    const ids = ["bankdruecken", "kniebeugen", "klimmzuege", "rudern", "seitheben", "bizepscurls"];
    const heute = datumText(new Date());
    for (let i = 0; i < 300; i++) {
      const datum = i < 60 ? datumPlusTage(wochenStart(heute), i % 7) : datumPlusTage(heute, -7 - i);
      daten.trainings.push({
        id: "t" + String(i).padStart(4, "0"), datum: datum, start: null, ende: null,
        uebungen: ids.map((id, n) => ({ uebungId: id, saetze: [0, 1, 2, 3].map((k) => ({ wdh: 6 + k, kg: 20 + ((i * 7 + n * 3 + k) % 40) })) }))
      });
    }
    speichereDaten();
  });
  const ms = await page.evaluate(() => {
    const a = performance.now();
    zeigeLog();
    const b = performance.now();
    zeigeTab("muskeln");
    const c = performance.now();
    return [b - a, c - b];
  });
  assert.ok(ms[0] < 500, "zeigeLog " + Math.round(ms[0]) + " ms");
  assert.ok(ms[1] < 500, "Muskeln " + Math.round(ms[1]) + " ms");
});

test("reiz-null-kein-chip", async (page) => {
  // Bankdrücken mit 0 kg nach früheren 60 kg: Gewichtsfaktor 0, also kein Reiz
  await lege(page, [["a", "2026-12-07", bank([[8, 60]])], ["b", "2026-12-15", bank([[8, 0]])]]);
  assert.deepStrictEqual(await reizVon(page, "b"), {});
  const tage = await page.evaluate(() => muskelUebersicht("2026-12-14", "2026-12-20").find(x => x.muskel === "Brust").tage);
  assert.strictEqual(tage, 0);
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.locator(".log-karte").nth(0).locator(".muskel-chips").count(), 0);
});

// ===== Task 3: Eigene Übungen =====

const eigene = (extra) => Object.assign({ id: "eigen-1", name: "Meine Übung", geraet: "Kabel", haupt: ["Waden"], hilfs: [], koerpergewicht: false, eigen: true }, extra || {});
const pruefe = (page, u) => page.evaluate((u) => pruefeEigeneUebung(u), u);

test("eigene-pruefung", async (page) => {
  assert.strictEqual(await pruefe(page, eigene({ name: "   " })), "Bitte gib einen Namen ein.");
  assert.strictEqual(await pruefe(page, eigene({ name: " bankDRÜCKEN " })), "Diese Übung gibt es schon.");
  assert.strictEqual(await pruefe(page, eigene({ haupt: [] })), "Bitte wähle mindestens einen Hauptmuskel.");
  assert.strictEqual(await pruefe(page, eigene({ hilfs: ["Waden"] })), "Ein Muskel kann nicht Haupt- und Hilfsmuskel zugleich sein.");
  assert.strictEqual(await pruefe(page, eigene({ name: "x".repeat(41) })), "Der Name darf höchstens 40 Zeichen lang sein.");
  assert.strictEqual(await pruefe(page, eigene({ name: "x".repeat(40) })), null);
  assert.strictEqual(await pruefe(page, eigene()), null);
  // auch eine schon gespeicherte eigene Übung zählt als doppelt
  await page.evaluate((u) => speichereEigeneUebung(u), eigene());
  assert.strictEqual(await pruefe(page, eigene({ id: "eigen-2", name: "meine übung" })), "Diese Übung gibt es schon.");
});

test("eigene-anlegen-ui", async (page) => {
  await page.evaluate(() => { window.gewaehlt = null; oeffneUebungsauswahl((id) => { window.gewaehlt = id; }); });
  await page.fill("#auswahl-suche", "Hip Abduktion");
  await page.click('#auswahl-liste [data-aktion="eigene-neu"]');
  assert.strictEqual(await page.inputValue("#eigen-name"), "Hip Abduktion");
  await page.selectOption("#eigen-geraet", "Kabel");
  await page.click('#eigen-haupt [data-muskel="Po"]');
  await page.click('#eigen-hilfs [data-muskel="Beine hinten"]');
  await page.check("#eigen-kg");
  await page.click('[data-aktion="eigene-speichern"]');
  const r = await page.evaluate(() => ({ id: window.gewaehlt, liste: daten.eigeneUebungen, offen: document.getElementById("auswahl").classList.contains("offen") }));
  assert.ok(/^eigen-/.test(r.id));
  assert.strictEqual(r.liste.length, 1);
  assert.deepStrictEqual(r.liste[0], { id: r.id, name: "Hip Abduktion", geraet: "Kabel", haupt: ["Po"], hilfs: ["Beine hinten"], koerpergewicht: true, eigen: true });
  assert.strictEqual(r.offen, false);
  await page.reload();
  assert.strictEqual(await page.evaluate((id) => alleUebungen().some(x => x.id === id), r.id), true);
});

test("eigene-fehler-ui", async (page) => {
  await page.evaluate(() => oeffneUebungsauswahl(() => {}));
  await page.click('#auswahl-liste [data-aktion="eigene-neu"]');
  await page.fill("#eigen-name", "bankdrücken");
  await page.click('#eigen-haupt [data-muskel="Brust"]');
  await page.click('[data-aktion="eigene-speichern"]');
  assert.ok((await page.textContent("#eigen-meldung")).includes("Diese Übung gibt es schon."));
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 0);
  assert.ok(await page.isVisible("#eigen-name"));
  await page.click('[data-aktion="eigene-abbrechen"]');
  assert.ok(await page.isVisible("#auswahl-liste"));
});

test("eigene-muskeln-zaehlen", async (page) => {
  await page.evaluate((u) => speichereEigeneUebung(u), eigene());
  await lege(page, [["a", "2026-12-15", [["eigen-1", [[8, 20]]]]]]);
  const r = await page.evaluate(() => muskelUebersicht("2026-12-14", "2026-12-20").find(x => x.muskel === "Waden").reiz);
  assert.strictEqual(r, 1);
});

test("eigene-loeschen-verwendet", async (page) => {
  await page.evaluate((u) => speichereEigeneUebung(u), eigene());
  await lege(page, [["a", "2026-12-15", [["eigen-1", [[8, 20]]]]]]);
  const text = "Diese Übung wird in Trainings oder Splits verwendet und kann nicht gelöscht werden.";
  assert.strictEqual(await page.evaluate(() => loescheEigeneUebung("eigen-1")), text);
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 1);
  // auch im laufenden Training
  await page.evaluate(() => { daten.trainings = []; starteTraining(["eigen-1"]); });
  assert.strictEqual(await page.evaluate(() => loescheEigeneUebung("eigen-1")), text);
});

test("eigene-loeschen-frei", async (page) => {
  await page.evaluate((u) => speichereEigeneUebung(u), eigene());
  assert.strictEqual(await page.evaluate(() => loescheEigeneUebung("eigen-1")), null);
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 0);
});

test("eigene-loeschen-ui", async (page) => {
  await page.evaluate((u) => { speichereEigeneUebung(u); oeffneUebungsauswahl(() => {}); }, eigene());
  await page.fill("#auswahl-suche", "Meine");
  assert.ok((await page.textContent("#auswahl-liste .auswahl-zeile")).includes("eigene"));
  await page.click('#auswahl-liste [data-aktion="eigene-loeschen"]');
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 0);
  assert.strictEqual(await page.locator("#auswahl-liste .auswahl-eintrag").count(), 0);
});

test("eigene-escaped", async (page) => {
  await page.evaluate((u) => speichereEigeneUebung(u), eigene({ name: "<i>x</i>" }));
  await lege(page, [["a", "2026-12-15", [["eigen-1", [[8, 20]]]]]]);
  await page.evaluate(() => oeffneUebungsauswahl(() => {}));
  await page.fill("#auswahl-suche", "<i>");
  assert.strictEqual(await page.locator("#auswahl-liste i").count(), 0);
  assert.ok((await page.textContent("#auswahl-liste")).includes("<i>x</i>"));
  await page.click("#auswahl-zu");
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.locator("#tab-log i").count(), 0);
  assert.ok((await page.textContent("#tab-log")).includes("<i>x</i>"));
});

laufeTests();

// Tests für Schritt 9 (v0.4, 21.12.2026): kleine Verbesserungen aus dem Design-Review (Punkte 15, 17, 18),
// 0 kg nur bei Körpergewichtsübungen, Teilen eigener Übungen mit allen Eigenschaften.
// Aufruf: node tests/schritt9.test.js [Namensfilter]
const assert = require("node:assert");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { test, laufeTests } = require("./harness");
const require_url = () => pathToFileURL(path.join(__dirname, "..", "gym-app.html")).href;

const ueberlaeuft = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const schrift = (page, sel) => page.evaluate((s) => parseFloat(getComputedStyle(document.querySelector(s)).fontSize), sel);

// Legt ein Training mit Bankdrücken und Klimmzügen (Körpergewicht ohne Zusatz) für heute an
async function trainingHeute(page) {
  await page.evaluate(() => {
    daten.trainings.push({ id: "k1", datum: datumText(new Date()), start: null, ende: null, uebungen: [
      { uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] },
      { uebungId: "klimmzuege", saetze: [{ wdh: 10, kg: 0 }, { wdh: 8, kg: 10 }] }] });
    speichereDaten();
  });
  await page.reload();
}

// ===== Punkt 15: "Körpergewicht" statt "KG" =====

test("koerpergewicht-ausgeschrieben", async (page) => {
  await trainingHeute(page);
  await page.click('nav.leiste button[data-tab="log"]');
  const log = await page.locator("#tab-log").innerText();
  assert.ok(log.includes("10 × Körpergewicht"), log);
  assert.ok(!/\bKG\b/.test(log), log);
});

// ===== Punkt 17: Schrift folgt der iOS-Textgröße =====

test("schrift-standard-17px", async (page) => {
  // ohne iOS-Einstellung (Chrome, Windows) bleibt alles wie bisher
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--pt").trim()), "1px");
  assert.strictEqual(await schrift(page, "body"), 17);
  assert.strictEqual(await schrift(page, "h2"), 34);
});

test("schrift-waechst-mit", async (page) => {
  // so, als hätte man auf dem iPhone die größte normale Textgröße (23 px) gewählt
  await page.evaluate(() => document.documentElement.style.setProperty("--pt", (23 / 17) + "px"));
  assert.ok(Math.abs((await schrift(page, "body")) - 23) < 0.1);
  // Leiste unten und Profil-Kreis bleiben fest
  assert.strictEqual(await schrift(page, ".nav-text"), 10.5);
  assert.strictEqual(await schrift(page, "#btn-einstellungen"), 17);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.strictEqual(await schrift(page, ".segment button"), 13);
});

test("grosse-schrift-ohne-ueberlauf", async (page) => {
  await trainingHeute(page);
  await page.evaluate(() => document.documentElement.style.setProperty("--pt", (23 / 17) + "px"));
  for (const tab of ["start", "log", "fortschritt", "muskeln", "splits"]) {
    await page.click('nav.leiste button[data-tab="' + tab + '"]');
    assert.strictEqual(await ueberlaeuft(page), false, tab);
    if (tab === "log") {
      // Volumen und Knöpfe bleiben in der Karte (ragte vor v0.4 links heraus), die Knöpfe in einer Zeile
      const r = await page.evaluate(() => { const f = document.querySelector(".log-fuss"), k = f.closest(".karte").getBoundingClientRect(), b = [...f.querySelectorAll("button")].map((x) => x.getBoundingClientRect());
        return { links: f.querySelector(".log-volumen").getBoundingClientRect().left >= k.left, rechts: b[1].right <= k.right + 0.5, eineZeile: Math.abs(b[0].top - b[1].top) < 1 }; });
      assert.deepStrictEqual(r, { links: true, rechts: true, eineZeile: true });
    }
  }
  await page.click("#btn-einstellungen");
  assert.strictEqual(await ueberlaeuft(page), false, "einstellungen");
});

// ===== Punkt 18: Diagramm "Trainingstage" nur mit trainierten Muskeln =====

test("trainingstage-nur-trainierte", async (page) => {
  await trainingHeute(page);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  const namen = await page.locator("#muskeln-tage-karte .tage-name").allTextContents();
  assert.ok(namen.includes("Brust") && namen.includes("Rücken (Lat)"), String(namen));
  // jeder Muskel steht genau einmal da: entweder im Raster oder unter "Nicht trainiert"
  const nicht = await page.locator("#muskeln-nicht .muskel-tag").allTextContents();
  assert.strictEqual(new Set(namen.concat(nicht)).size, 15);
  assert.strictEqual(namen.length + nicht.length, 15);
  assert.ok((await page.textContent("#muskeln-nicht .karte-meta")).includes(nicht.length + " von 15"));
});

// ===== 0 kg nur bei Körpergewichtsübungen, 0 Wdh nie =====

test("null-kg-bei-gewichten-ungueltig", async (page) => {
  const r = await page.evaluate(() => {
    const bank = findeUebung("bankdruecken"), klimm = findeUebung("klimmzuege");
    return { bank0: wertGueltig("kg", 0, bank), bank25: wertGueltig("kg", 2.5, bank), klimm0: wertGueltig("kg", 0, klimm), wdh0: wertGueltig("wdh", 0, klimm),
      fehlerBank: satzFehler({ wdh: 8, kg: 0 }, bank), fehlerKlimm: satzFehler({ wdh: 8, kg: 0 }, klimm) };
  });
  assert.deepStrictEqual([r.bank0, r.bank25, r.klimm0, r.wdh0], [false, true, true, false]);
  assert.ok(r.fehlerBank.includes("0 kg"), r.fehlerBank);
  assert.strictEqual(r.fehlerKlimm, null);
});

test("null-kg-satz-nicht-abhaken", async (page) => {
  // neue Gewichtsübung beginnt mit 0 kg: rot markiert, "Satz fertig" hakt nicht ab und zeigt eine Meldung
  await page.evaluate(() => { starteTraining(["bankdruecken"]); oeffneUebung(0); });
  assert.strictEqual(await page.locator('#tab-training input[data-feld="kg"].ungueltig').count(), 3);
  await page.click(".satz-gross");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig), false);
  assert.ok((await page.textContent("#meldung-training")).includes("0 kg"));
  // mit Gewicht klappt es
  await page.fill('#tab-training input[data-feld="kg"][data-satz="0"]', "40");
  await page.click(".satz-gross");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig), true);
});

test("null-kg-koerpergewicht-erlaubt", async (page) => {
  await page.evaluate(() => { starteTraining(["klimmzuege"]); oeffneUebung(0); });
  assert.strictEqual(await page.locator('#tab-training input[data-feld="kg"].ungueltig').count(), 0);
  await page.click(".satz-gross");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig), true);
  await page.click('[data-aktion="beenden"]');
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1);
});

test("null-kg-im-editor", async (page) => {
  const fehler = await page.evaluate(() => {
    editorTraining = { id: null, datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "kniebeugen", saetze: [{ wdh: 5, kg: 0 }] }] };
    return speichereEditor();
  });
  assert.ok(fehler && fehler.includes("Satz 1") && fehler.includes("0 kg"), fehler);
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("null-kg-alte-daten-bleiben", async (page) => {
  // gespeicherte Trainings von früher mit 0 kg bei einer Gewichtsübung bleiben gültig und gehen nicht verloren
  await page.evaluate(() => {
    daten.trainings.push({ id: "alt", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 0 }] }] });
    speichereDaten();
  });
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => ({ n: daten.trainings.length, kaputt: localStorage.getItem("gymlog_daten_ungueltig") })), { n: 1, kaputt: null });
});

// ===== Teilen: eigene Übungen kommen mit allen Eigenschaften an =====

test("split-teilen-eigene-uebung-vollstaendig", async (page) => {
  const link = await page.evaluate(() => {
    daten.eigeneUebungen.push({ id: "eigen-1", name: "Dips am Ring", geraet: "Körpergewicht", haupt: ["Trizeps", "Brust"], hilfs: ["Schulter vorne"], koerpergewicht: true, eigen: true });
    daten.splits.push({ id: "s1", name: "Ringe", tage: [{ id: "d1", name: "A", uebungen: ["eigen-1", "bankdruecken"] }] });
    daten.trainings.push({ id: "t1", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "eigen-1", saetze: [{ wdh: 12, kg: 5 }] }] });
    speichereDaten();
    return splitLink(daten.splits[0]);
  });
  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await page.goto(require_url() + link.slice(link.indexOf("#")));
  const r = await page.evaluate(() => ({ e: daten.eigeneUebungen, t: daten.trainings.length, tag: daten.splits[0].tage[0].uebungen }));
  assert.strictEqual(r.e.length, 1);
  const { id, ...rest } = r.e[0];
  assert.deepStrictEqual(rest, { name: "Dips am Ring", geraet: "Körpergewicht", haupt: ["Trizeps", "Brust"], hilfs: ["Schulter vorne"], koerpergewicht: true, eigen: true });
  assert.deepStrictEqual(r.tag, [id, "bankdruecken"]);
  assert.strictEqual(r.t, 0, "Trainings und Gewichte des Teilenden kommen nicht mit");
});

laufeTests();

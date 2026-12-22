// Tests für Schritt 13 (22.12.2026): Gym-Buddys. Firebase wird nachgebaut (tests/firebase-nachbau.js), nichts geht ins Netz.
// Aufruf: node tests/schritt13.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Trägt ein Training ein: tag = Tagesabstand zum Montag dieser Woche
async function trainiere(page, id, tag, uebungen) {
  await page.evaluate(([id, tag, uebungen]) => {
    daten.trainings.push({ id, datum: datumPlusTage(wochenStart(datumText(new Date())), tag), start: null, ende: null, uebungen });
    speichereDaten();
  }, [id, tag, uebungen]);
}

// Eine gültige Zusammenfassung zum Verändern (woche = diese Woche)
const zusammenfassung = (page, anders) => page.evaluate((anders) => Object.assign({
  v: 1, name: "Max", zeit: Date.now(), woche: wochenStart(datumText(new Date())), trainings: 2, ziel: 3, streak: 14,
  muskeln: { "Brust": 50 }, uebungen: [{ id: "bankdruecken", kg: 85, wdh: 5 }]
}, anders), anders || {});

// ===== Zusammenfassung =====

test("zusammenfassung-felder", async (page) => {
  await page.evaluate(() => { daten.einstellungen.koerpergewicht = 83.7; });
  await trainiere(page, "a", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 80 }, { wdh: 9, kg: 70 }] }, { uebungId: "klimmzuege", saetze: [{ wdh: 8, kg: 10 }] }]);
  const z = await page.evaluate(() => buddyZusammenfassung());
  assert.deepStrictEqual(Object.keys(z).sort(), ["muskeln", "name", "streak", "trainings", "uebungen", "v", "woche", "ziel"]);
  assert.deepStrictEqual(z.uebungen, [{ id: "bankdruecken", kg: 80, wdh: 5 }, { id: "klimmzuege", kg: 10, wdh: 8 }]);
  assert.deepStrictEqual([z.v, z.trainings, z.ziel, z.streak], [1, 1, 3, 1]);
  assert.strictEqual(z.woche, await page.evaluate(() => wochenStart(datumText(new Date()))));
  assert.ok(!/83[.,]7|volumen|1rm|datum/i.test(JSON.stringify(z)), JSON.stringify(z));
});

test("zusammenfassung-muskelstufen", async (page) => {
  assert.deepStrictEqual(await page.evaluate(() => [0, 0.05, 0.3, 0.6, 0.7, 0.99, 1].map(muskelStufe)), [0, 25, 25, 50, 75, 100, 100]);
  await trainiere(page, "a", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 80 }] }]);
  const m = await page.evaluate(() => buddyZusammenfassung().muskeln);
  assert.ok(m["Brust"] > 0);
  assert.ok(Object.values(m).every((w) => [25, 50, 75, 100].includes(w)));
  assert.strictEqual(m["Waden"], undefined);
});

test("zusammenfassung-eigene-uebung", async (page) => {
  await page.evaluate(() => daten.eigeneUebungen.push({ id: "eigen-1", name: "Mein Curl", geraet: GERAETE[0], haupt: ["Bizeps"], hilfs: [], koerpergewicht: false, eigen: true },
    { id: "eigen-2", name: "Mein Dip", geraet: GERAETE[0], haupt: ["Trizeps"], hilfs: [], koerpergewicht: true, eigen: true }));
  await trainiere(page, "a", 0, [{ uebungId: "eigen-1", saetze: [{ wdh: 8, kg: 10 }] }, { uebungId: "eigen-2", saetze: [{ wdh: 6, kg: 0 }] }, { uebungId: "geloescht", saetze: [{ wdh: 6, kg: 5 }] }]);
  assert.deepStrictEqual(await page.evaluate(() => buddyZusammenfassung().uebungen), [{ name: "Mein Curl", kg: 10, wdh: 8 }, { name: "Mein Dip", kg: 0, wdh: 6, koerpergewicht: true }]);
});

test("zusammenfassung-fremd-geprueft", async (page) => {
  const pruefe = async (anders) => page.evaluate((z) => pruefeZusammenfassung(z), await zusammenfassung(page, anders));
  const gut = await zusammenfassung(page, { zeit: 5 });
  assert.deepStrictEqual(await page.evaluate((z) => pruefeZusammenfassung(z), gut), gut);
  const ueb = (u) => ({ uebungen: [Object.assign({ id: "bankdruecken", kg: 80, wdh: 5 }, u)] });
  for (const schlecht of [{ v: 2 }, { name: "" }, { name: 5 }, { ziel: 9 }, { woche: "x" }, { trainings: -1 }, { streak: 1.5 }, { zeit: "heute" }, { uebungen: null }, { muskeln: [] }, ueb({ kg: "80" }), ueb({ kg: 1001 }), ueb({ wdh: 0 })]) {
    assert.strictEqual(await pruefe(schlecht), null, JSON.stringify(schlecht));
  }
  assert.strictEqual(await page.evaluate(() => pruefeZusammenfassung(null)), null);
  // ein Buddy mit neuerer App: Unbekanntes fällt einzeln weg, der Rest bleibt
  const neuer = await pruefe({ extra: 1, muskeln: { "Brust": 50, "Ohren": 100, "Bizeps": 33 }, uebungen: [{ id: "gibt-es-noch-nicht", kg: 1, wdh: 1 }, { id: "bankdruecken", kg: 85, wdh: 5, x: 1 }] });
  assert.deepStrictEqual(neuer.muskeln, { "Brust": 50 });
  assert.deepStrictEqual(neuer.uebungen, [{ id: "bankdruecken", kg: 85, wdh: 5 }]);
  assert.strictEqual(neuer.extra, undefined);
  const lang = await pruefe({ name: "x".repeat(30), uebungen: Array(600).fill({ name: "y".repeat(50), kg: 1, wdh: 1 }) });
  assert.deepStrictEqual([lang.name.length, lang.uebungen.length, lang.uebungen[0].name.length], [20, 500, 40]);
});

// ===== Code und Verschlüsselung =====

test("buddy-code", async (page) => {
  const r = await page.evaluate(() => {
    const b = { id: zufallsText(16), schluessel: zufallsText(32) };
    const code = buddyCode(b);
    return { b, code, link: buddyLink(b), rein: leseBuddyCode(" " + code + "\n"), ausLink: leseBuddyCode(buddyLink(b)),
      nachricht: leseBuddyCode("Hey, mein Code: https://x.y/#buddy=" + code + " bis morgen!"),
      schlecht: [code.slice(1), "", "https://x.y/#split=" + code + "abc", code + "a"].map(leseBuddyCode) };
  });
  assert.strictEqual(r.code.length, 65);
  assert.ok(r.link.endsWith("#buddy=" + r.code));
  assert.deepStrictEqual([r.rein, r.ausLink, r.nachricht], [r.b, r.b, r.b]);
  assert.deepStrictEqual(r.schlecht, [null, null, null, null]);
});

test("verschluesselung", async (page) => {
  const r = await page.evaluate(async () => {
    const k = zufallsText(32), o = { text: "Übung 💪" };
    const a = await verschluessele(k, o), b = await verschluessele(k, o);
    const anders = (a.daten[0] === "A" ? "B" : "A") + a.daten.slice(1);
    return { zurueck: await entschluessele(k, a.iv, a.daten), falsch: await entschluessele(zufallsText(32), a.iv, a.daten),
      veraendert: await entschluessele(k, a.iv, anders), muell: await entschluessele(k, "", "%"), ivGleich: a.iv === b.iv, klar: a.daten.includes("text") };
  });
  assert.deepStrictEqual(r, { zurueck: { text: "Übung 💪" }, falsch: null, veraendert: null, muell: null, ivGleich: false, klar: false });
});

// ===== Speichern =====

// Ein vollständiger Eintrag daten.buddys
const buddysFeld = (page) => page.evaluate(() => ({ an: true, name: "Jakob", id: zufallsText(16), schluessel: zufallsText(32), konto: { uid: "u1", refreshToken: "r1" }, gesendet: null, gesendetAm: 0, codeNeu: false, loeschen: [],
  liste: [{ id: zufallsText(16), schluessel: zufallsText(32), stand: null, weg: false }] }));

test("buddys-feld-bleibt", async (page) => {
  const b = await buddysFeld(page);
  b.liste[0].stand = await zusammenfassung(page);
  await page.evaluate((b) => { daten.buddys = b; speichereDaten(); }, b);
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => daten.buddys), b);
});

test("buddys-feld-kaputt", async (page) => {
  await trainiere(page, "a", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }]);
  const lade = async (b) => { await page.evaluate((b) => { daten.buddys = b; speichereDaten(); }, b); await page.reload(); return page.evaluate(() => [daten.buddys, daten.trainings.length]); };
  assert.deepStrictEqual(await lade({ an: "ja" }), [null, 1]);
  const b = await buddysFeld(page);
  const gut = Object.assign({}, b.liste[0]);
  b.liste = [{ id: "kurz" }, Object.assign({}, gut, { stand: { v: 9 } })];
  b.konto = { uid: 5 };
  const [neu, n] = await lade(b);
  assert.deepStrictEqual(neu.liste, [gut]);
  assert.strictEqual(neu.konto, null);
  assert.strictEqual(n, 1);
});

test("ohne-firebase-unsichtbar", async (page) => {
  assert.strictEqual(await page.evaluate(() => buddysVerfuegbar()), false);
  assert.strictEqual(await page.evaluate(() => daten.buddys), null);
});

laufeTests();

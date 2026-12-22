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

// ===== Verbindung zu Firebase =====

// Setzt daten.buddys ohne Konto (als wäre gerade eingeschaltet worden), ohne einen Abgleich zu starten
async function buddysAn(page) {
  const b = Object.assign(await buddysFeld(page), { konto: null, liste: [] });
  await page.evaluate((b) => { daten.buddys = b; speichereDaten(); }, b);
  return b;
}
// Ruft im Browser eine Funktion auf und gibt ihr Ergebnis oder die Fehlerart zurück
const versuche = (page, name, ...werte) => page.evaluate(([name, werte]) => ({ fbToken, fbHole, fbSchreibe, fbLoesche })[name](...werte).then((r) => r === undefined ? "ok" : r, (e) => "Fehler: " + e.art), [name, werte]);
const PAKET = { iv: "aXY", daten: "ZGF0ZW4" };
const anzahl = (fb, was) => fb.anfragen.filter((a) => a.startsWith(was)).length;

test("fb-anmelden-einmal", async (page, fb) => {
  const b = await buddysAn(page);
  assert.strictEqual(await versuche(page, "fbSchreibe", b.id, PAKET), "ok");
  assert.strictEqual(await versuche(page, "fbSchreibe", b.id, PAKET), "ok");
  assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.gymlog_daten).buddys.konto), { uid: "uid1", refreshToken: "ref-uid1" });
  assert.deepStrictEqual([anzahl(fb, "POST identitytoolkit"), anzahl(fb, "POST securetoken")], [1, 0]);
  await page.reload();
  assert.strictEqual(await versuche(page, "fbSchreibe", b.id, PAKET), "ok");
  assert.deepStrictEqual([anzahl(fb, "POST identitytoolkit"), anzahl(fb, "POST securetoken")], [1, 1]);
}, { buddys: true });

test("fb-schreiben-holen-loeschen", async (page, fb) => {
  const b = await buddysAn(page);
  await versuche(page, "fbSchreibe", b.id, PAKET);
  assert.deepStrictEqual(fb.staende.get(b.id), { besitzer: { stringValue: "uid1" }, iv: { stringValue: "aXY" }, daten: { stringValue: "ZGF0ZW4" } });
  assert.deepStrictEqual(await versuche(page, "fbHole", b.id), { besitzer: "uid1", iv: "aXY", daten: "ZGF0ZW4" });
  assert.strictEqual(await versuche(page, "fbLoesche", b.id), "ok");
  assert.strictEqual(await versuche(page, "fbHole", b.id), null);
}, { buddys: true });

test("fb-fehler-netz", async (page, fb) => {
  const b = await buddysAn(page);
  await versuche(page, "fbToken");
  for (const [aus, status] of [[true, null], [false, 403], [false, 429], [false, 500]]) {
    Object.assign(fb, { aus, status });
    for (const [name, ...w] of [["fbHole", b.id], ["fbSchreibe", b.id, PAKET]]) assert.strictEqual(await versuche(page, name, ...w), "Fehler: netz", name + " " + status);
    // auch bei 403: sonst gälte ein Stand als gelöscht, der bei Google noch liegt
    assert.strictEqual(await versuche(page, "fbLoesche", b.id), "Fehler: netz", "fbLoesche " + status);
  }
}, { buddys: true });

test("fb-fehler-zugang", async (page, fb) => {
  const b = await buddysAn(page);
  // der Stand gehört einem anderen Konto
  fb.staende.set(b.id, { besitzer: { stringValue: "fremd" }, iv: { stringValue: "a" }, daten: { stringValue: "b" } });
  assert.strictEqual(await versuche(page, "fbSchreibe", b.id, PAKET), "Fehler: zugang");
  // das Konto gibt es nicht mehr; ein anderer Fehler (z. B. gesperrter Schlüssel) ist kein verlorener Zugang
  for (const [text, art] of [["USER_NOT_FOUND", "zugang"], ["INVALID_REFRESH_TOKEN", "zugang"], ["TOKEN_EXPIRED", "zugang"], ["USER_DISABLED", "zugang"], ["API_KEY_INVALID", "netz"]]) {
    fb.tokenFehler = text;
    await page.evaluate(() => { fbAusweis = null; });
    assert.strictEqual(await versuche(page, "fbToken"), "Fehler: " + art, text);
  }
}, { buddys: true });

test("fb-loeschen-fehlend", async (page, fb) => {
  const b = await buddysAn(page);
  assert.strictEqual(await versuche(page, "fbLoesche", b.id), "ok");   // 403
  fb.status = 404;
  assert.strictEqual(await versuche(page, "fbLoesche", b.id), "ok");
}, { buddys: true });

// ===== Abgleich =====

const abgleich = (page, sofort) => page.evaluate((s) => buddysAbgleich(s), sofort === true);
const einschalten = (page) => page.evaluate(() => buddysEinschalten("Jakob"));
const buddys = (page) => page.evaluate(() => daten.buddys);
const BANK = [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }];

// Beendet ein Training mit einem Satz Bankdrücken
const beende = (page, kg) => page.evaluate((kg) => {
  starteTraining(["bankdruecken"]);
  Object.assign(daten.laufend.uebungen[0].saetze[0], { wdh: 8, kg, fertig: true });
  return beendeTraining();
}, kg);

// Legt den verschlüsselten Stand eines Buddys ab und gibt seinen Code zurück
async function fremderStand(page, fb, anders, b) {
  const r = await page.evaluate(async ([z, b]) => {
    b = b || { id: zufallsText(16), schluessel: zufallsText(32) };
    return { b, code: buddyCode(b), paket: await verschluessele(b.schluessel, z) };
  }, [await zusammenfassung(page, anders), b || null]);
  fb.staende.set(r.b.id, { besitzer: { stringValue: "fremd" }, iv: { stringValue: r.paket.iv }, daten: { stringValue: r.paket.daten } });
  return Object.assign(r.b, { code: r.code });
}

// Hält alle Firestore-Antworten an, bis die zurückgegebene Funktion aufgerufen wird
function halteAn(fb) {
  let weiter;
  fb.warte = new Promise((ok) => { weiter = ok; });
  return () => { fb.warte = null; weiter(); };
}
// Wartet, bis so viele Anfragen dieser Art angekommen sind
async function bis(page, fb, was, n) {
  for (let i = 0; i < 50 && anzahl(fb, was) < n; i++) await page.waitForTimeout(50);
  assert.strictEqual(anzahl(fb, was), n, was);
}

test("aus-keine-anfrage", async (page, fb) => {
  await beende(page, 60);
  for (const tab of ["start", "log", "fortschritt", "muskeln", "splits", "einstellungen"]) await page.evaluate((t) => zeigeTab(t), tab);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await page.reload();
  await page.waitForTimeout(300);
  assert.deepStrictEqual(fb.anfragen, []);
}, { buddys: true });

test("hochladen-nur-bei-aenderung", async (page, fb) => {
  await einschalten(page);
  assert.strictEqual(anzahl(fb, "PATCH"), 1);
  await abgleich(page, true);
  assert.strictEqual(anzahl(fb, "PATCH"), 1);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  await page.evaluate(() => { oeffneEditor(daten.trainings[0].id); editorTraining.uebungen[0].saetze[0].kg = 65; speichereEditor(); });
  await bis(page, fb, "PATCH", 3);
  await page.evaluate(() => loescheTraining(daten.trainings[0].id));
  await bis(page, fb, "PATCH", 4);
}, { buddys: true });

test("stand-nur-verschluesselt", async (page, fb) => {
  await einschalten(page);
  const b = await buddys(page);
  const f = fb.staende.get(b.id);
  assert.ok(!Buffer.from(f.daten.stringValue, "base64url").toString("latin1").includes("Jakob"));
  const z = await page.evaluate(([k, iv, d]) => entschluessele(k, iv, d), [b.schluessel, f.iv.stringValue, f.daten.stringValue]);
  assert.strictEqual(z.name, "Jakob");
  assert.ok(Math.abs(z.zeit - Date.now()) < 60000);
}, { buddys: true });

test("training-wartet-nicht", async (page, fb) => {
  await einschalten(page);
  const weiter = halteAn(fb);
  assert.strictEqual(await beende(page, 60), null);
  assert.ok(await page.evaluate(() => zusammenfassung !== null && daten.laufend === null));
  await bis(page, fb, "PATCH", 2);
  weiter();
}, { buddys: true });

test("ohne-netz-spaeter", async (page, fb) => {
  fb.aus = true;
  await einschalten(page);
  await beende(page, 60);
  await abgleich(page);
  assert.strictEqual(await page.evaluate(() => document.querySelectorAll(".tab.sichtbar .meldung").length), 0);
  assert.strictEqual(fb.staende.size, 0);
  fb.aus = false;
  await page.reload();
  await abgleich(page);
  assert.strictEqual(fb.staende.size, 1);
  assert.strictEqual(anzahl(fb, "PATCH"), 1);
}, { buddys: true });

test("abruf-5-minuten", async (page, fb) => {
  const max = await fremderStand(page, fb);
  await einschalten(page);
  assert.strictEqual(await page.evaluate((c) => buddyHinzufuegen(c), max.code), null);
  await bis(page, fb, "GET", 1);
  for (let i = 0; i < 2; i++) await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await abgleich(page);
  assert.strictEqual(anzahl(fb, "GET"), 1);
  await abgleich(page, true);
  assert.strictEqual(anzahl(fb, "GET"), 2);
  await page.evaluate(() => { buddysGeholtAm -= 5 * 60000; document.dispatchEvent(new Event("visibilitychange")); });
  await bis(page, fb, "GET", 3);
}, { buddys: true });

test("buddy-stand-kommt-an", async (page, fb) => {
  const max = await fremderStand(page, fb, { zeit: 7 });
  await einschalten(page);
  await page.evaluate((c) => { buddyHinzufuegen(c); return buddysAbgleich(true); }, max.code);
  assert.deepStrictEqual((await buddys(page)).liste[0].stand, await zusammenfassung(page, { zeit: 7 }));
  // unlesbar oder ungültig: der letzte gute Stand bleibt
  await fremderStand(page, fb, { v: 9 }, max);
  await abgleich(page, true);
  fb.staende.get(max.id).iv = { stringValue: "%%" };
  await abgleich(page, true);
  assert.strictEqual((await buddys(page)).liste[0].stand.zeit, 7);
}, { buddys: true });

test("buddy-code-gilt-nicht-mehr", async (page, fb) => {
  const max = await fremderStand(page, fb);
  const noch = await fremderStand(page, fb);
  fb.staende.delete(noch.id);
  await einschalten(page);
  await page.evaluate(([a, b]) => { buddyHinzufuegen(a); buddyHinzufuegen(b); return buddysAbgleich(true); }, [max.code, noch.code]);
  fb.staende.delete(max.id);
  await abgleich(page, true);
  assert.deepStrictEqual((await buddys(page)).liste.map((x) => [x.stand, x.weg]), [[null, true], [null, false]]);
  await fremderStand(page, fb, {}, max);
  await abgleich(page, true);
  assert.strictEqual((await buddys(page)).liste[0].weg, false);
}, { buddys: true });

test("neuer-code", async (page, fb) => {
  const max = await fremderStand(page, fb);
  await einschalten(page);
  await page.evaluate((c) => { buddyHinzufuegen(c); }, max.code);
  const alt = await buddys(page);
  await page.evaluate(() => buddysNeuerCode());
  const neu = await buddys(page);
  assert.ok(neu.id !== alt.id && neu.schluessel !== alt.schluessel);
  assert.deepStrictEqual([...fb.staende.keys()].sort(), [max.id, neu.id].sort());
  assert.deepStrictEqual([neu.loeschen, neu.liste.length], [[], 1]);
}, { buddys: true });

test("neuer-code-waehrend-hochladen", async (page, fb) => {
  await einschalten(page);
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  const fertig = page.evaluate(() => buddysNeuerCode());
  weiter();
  await fertig;
  assert.deepStrictEqual([...fb.staende.keys()], [(await buddys(page)).id]);
}, { buddys: true });

test("ausschalten-waehrend-hochladen", async (page, fb) => {
  await einschalten(page);
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  const fertig = page.evaluate(() => buddysAusschalten());
  weiter();
  await fertig;
  assert.strictEqual(fb.staende.size, 0);
  assert.strictEqual(await buddys(page), null);
}, { buddys: true });

test("ausschalten-ohne-netz", async (page, fb) => {
  await einschalten(page);
  fb.aus = true;
  await page.evaluate(() => buddysAusschalten());
  assert.strictEqual((await buddys(page)).an, false);
  assert.strictEqual(fb.staende.size, 1);
  fb.aus = false;
  await page.reload();
  await abgleich(page);
  assert.strictEqual(fb.staende.size, 0);
  assert.strictEqual(await buddys(page), null);
}, { buddys: true });

test("import-waehrend-anfrage", async (page, fb) => {
  await einschalten(page);
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  const neu = await buddysFeld(page);
  await page.evaluate((b) => { window.kette = buddysKette; daten = Object.assign(standardDaten(), { buddys: b }); }, neu);
  weiter();
  await page.evaluate(() => window.kette);
  assert.deepStrictEqual(await buddys(page), neu);
}, { buddys: true });

test("import-buddys", async (page, fb) => {
  const sicherung = await page.evaluate((b) => JSON.stringify(Object.assign(standardDaten(), { buddys: b })), await buddysFeld(page));
  const importiere = async () => {
    await page.evaluate(() => zeigeTab("einstellungen"));
    await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
    await page.waitForSelector("#meldung-sicherung .erfolg");
  };
  await einschalten(page);
  const jetzt = (await buddys(page)).id;
  await importiere();
  assert.strictEqual((await buddys(page)).id, jetzt, "eingeschaltet: die jetzigen bleiben");
  await page.evaluate(() => buddysAusschalten());
  fb.aus = true;   // das Konto aus der Sicherung gibt es im Nachbau nicht
  await importiere();
  assert.strictEqual((await buddys(page)).id, JSON.parse(sicherung).buddys.id, "sonst die aus der Sicherung");
}, { buddys: true });

test("zugang-verloren", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  for (const status of [403, 429, 500]) {
    fb.status = status;
    await beende(page, 60 + status);
    await abgleich(page, true);
    assert.strictEqual((await buddys(page)).id, alt.id, "Störung " + status);
  }
  fb.status = null;
  fb.tokenFehler = "USER_NOT_FOUND";
  await page.reload();
  await abgleich(page, true);
  const neu = await buddys(page);
  assert.ok(neu.id !== alt.id && neu.schluessel !== alt.schluessel && neu.codeNeu);
  assert.ok(fb.staende.has(neu.id), "neuer Stand ist gleich oben");
}, { buddys: true });

test("buddy-hinzufuegen-grenzen", async (page, fb) => {
  fb.aus = true;
  await einschalten(page);
  const r = await page.evaluate(() => {
    const code = () => zufallsText(16) + zufallsText(32);
    const a = code();
    const r = [buddyHinzufuegen("hallo"), buddyHinzufuegen(buddyLink(daten.buddys)), buddyHinzufuegen(a), buddyHinzufuegen(a)];
    for (let i = 0; i < 19; i++) buddyHinzufuegen(code());
    r.push(daten.buddys.liste.length, buddyHinzufuegen(code()));
    buddyEntfernen(a.slice(0, 22));
    return r.concat(daten.buddys.liste.length);
  });
  assert.deepStrictEqual(r, ["Das ist kein Buddy-Code.", "Das ist dein eigener Code.", null, "Diesen Buddy hast du schon.", 20, "Mehr als 20 Buddys gehen nicht.", 19]);
}, { buddys: true });

laufeTests();

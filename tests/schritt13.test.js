// Tests für Schritt 13 (22.12.2026): Gym-Buddys. Firebase wird nachgebaut (tests/firebase-nachbau.js), nichts geht ins Netz.
// Aufruf: node tests/schritt13.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests, deutscheReste } = require("./harness");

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
  muskeln: { "Brust": 50 }, uebungen: [{ id: "bankdruecken", kg: 85 }]
}, anders), anders || {});

// ===== Zusammenfassung =====

test("zusammenfassung-felder", async (page) => {
  await page.evaluate(() => { daten.einstellungen.koerpergewicht = 83.7; });
  await trainiere(page, "a", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 80 }, { wdh: 9, kg: 70 }] }, { uebungId: "klimmzuege", saetze: [{ wdh: 8, kg: 10 }] }]);
  const z = await page.evaluate(() => buddyZusammenfassung());
  assert.deepStrictEqual(Object.keys(z).sort(), ["muskeln", "name", "streak", "trainings", "uebungen", "v", "woche", "ziel"]);
  assert.deepStrictEqual(z.uebungen, [{ id: "bankdruecken", kg: 80 }, { id: "klimmzuege", kg: 10 }]);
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
  assert.deepStrictEqual(await page.evaluate(() => buddyZusammenfassung().uebungen), [{ name: "Mein Curl", kg: 10 }, { name: "Mein Dip", kg: 0, koerpergewicht: true }]);
});

test("zusammenfassung-fremd-geprueft", async (page) => {
  const pruefe = async (anders) => page.evaluate((z) => pruefeZusammenfassung(z), await zusammenfassung(page, anders));
  const gut = await zusammenfassung(page, { zeit: 5 });
  assert.deepStrictEqual(await page.evaluate((z) => pruefeZusammenfassung(z), gut), gut);
  const ueb = (u) => ({ uebungen: [Object.assign({ id: "bankdruecken", kg: 80 }, u)] });
  for (const schlecht of [{ v: 2 }, { name: "" }, { name: 5 }, { ziel: 9 }, { woche: "x" }, { trainings: -1 }, { streak: 1.5 }, { zeit: "heute" }, { uebungen: null }, { muskeln: [] }, ueb({ kg: "80" }), ueb({ kg: 1001 })]) {
    assert.strictEqual(await pruefe(schlecht), null, JSON.stringify(schlecht));
  }
  assert.strictEqual(await page.evaluate(() => pruefeZusammenfassung(null)), null);
  // ein Buddy mit neuerer App: Unbekanntes fällt einzeln weg, der Rest bleibt
  const neuer = await pruefe({ extra: 1, muskeln: { "Brust": 50, "Ohren": 100, "Bizeps": 33 }, uebungen: [{ id: "gibt-es-noch-nicht", kg: 1 }, { id: "bankdruecken", kg: 85, x: 1 }] });
  assert.deepStrictEqual(neuer.muskeln, { "Brust": 50 });
  assert.deepStrictEqual(neuer.uebungen, [{ id: "bankdruecken", kg: 85 }]);
  assert.strictEqual(neuer.extra, undefined);
  const lang = await pruefe({ name: "x".repeat(30), uebungen: Array(600).fill({ name: "y".repeat(50), kg: 1 }) });
  assert.deepStrictEqual([lang.name.length, lang.uebungen.length, lang.uebungen[0].name.length], [20, 500, 40]);
});

// ===== Code und Verschlüsselung =====

test("buddy-code", async (page) => {
  const r = await page.evaluate(() => {
    const b = { id: zufallsText(16), schluessel: zufallsText(32) };
    const code = buddyCode(b);
    return { b, code, link: buddyLink(b), rein: leseBuddyCode(" " + code + "\n"), ausLink: leseBuddyCode(buddyLink(b)),
      nachricht: leseBuddyCode("Hey, mein Code: https://x.y/#buddy=" + code + " bis morgen!"), ohneLink: ["Mein Code: " + code + " danke", "„" + code + "“."].map(leseBuddyCode),
      schlecht: [code.slice(1), "", "https://x.y/#split=" + code + "abc", "https://x.y/#split=" + code, code + "a"].map(leseBuddyCode) };
  });
  assert.strictEqual(r.code.length, 65);
  assert.ok(r.link.endsWith("#buddy=" + r.code));
  assert.deepStrictEqual([r.rein, r.ausLink, r.nachricht, ...r.ohneLink], [r.b, r.b, r.b, r.b, r.b]);
  assert.deepStrictEqual(r.schlecht, [null, null, null, null, null]);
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

// Ein vollständiger Eintrag buddys
const buddysFeld = (page) => page.evaluate(() => ({ an: true, name: "Jakob", id: zufallsText(16), schluessel: zufallsText(32), konto: { uid: "u1", refreshToken: "r1" }, geraet: zufallsText(16), gesendet: null, unklarBis: 0, codeNeu: false, uebernommen: false, loeschen: [],
  liste: [{ id: zufallsText(16), schluessel: zufallsText(32), name: "", stand: null, weg: false }] }));

test("buddys-feld-bleibt", async (page) => {
  const b = await buddysFeld(page);
  b.liste[0].stand = await zusammenfassung(page);
  await page.evaluate((b) => { aendereBuddys(() => { buddys = b; }); }, b);
  await page.reload();
  assert.deepStrictEqual(await page.evaluate(() => buddys), b);
}, { ohneFirebase: true });   // ohne Abgleich, der etwas daran ändern würde

test("buddys-feld-kaputt", async (page) => {
  await trainiere(page, "a", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }]);
  const lade = async (b) => { await page.evaluate((b) => { aendereBuddys(() => { buddys = b; }); }, b); await page.reload(); return page.evaluate(() => [buddys, daten.trainings.length]); };
  assert.deepStrictEqual(await lade({ an: "ja" }), [null, 1]);
  const b = await buddysFeld(page);
  const gut = Object.assign({}, b.liste[0]);
  b.liste = [{ id: "kurz" }, Object.assign({}, gut, { stand: { v: 9 } })];
  b.konto = { uid: 5 };
  const [neu, n] = await lade(b);
  assert.deepStrictEqual(neu.liste, [gut]);
  assert.strictEqual(neu.konto, null);
  assert.strictEqual(n, 1);
}, { ohneFirebase: true });   // ohne Abgleich, der etwas daran ändern würde

test("ohne-firebase-unsichtbar", async (page) => {
  assert.strictEqual(await page.evaluate(() => buddysVerfuegbar()), false);
  assert.strictEqual(await page.evaluate(() => buddys), null);
}, { ohneFirebase: true });

// ===== Verbindung zu Firebase =====

// Setzt buddys ohne Konto (als wäre gerade eingeschaltet worden), ohne einen Abgleich zu starten
async function buddysAn(page) {
  const b = Object.assign(await buddysFeld(page), { konto: null, liste: [] });
  await page.evaluate((b) => { aendereBuddys(() => { buddys = b; }); }, b);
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
  assert.deepStrictEqual(await page.evaluate(() => JSON.parse(localStorage.gymlog_buddys).konto), { uid: "uid1", refreshToken: "ref-uid1" });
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
const buddys = (page) => page.evaluate(() => ladeBuddys());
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

// Hält Firestore-Antworten (sonst: auf das Hochladen) an, bis die zurückgegebene Funktion aufgerufen wird
function halteAn(fb, art) {
  fb.warteAuf = art || "PATCH";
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
  await page.evaluate((b) => { window.kette = buddysKette; aendereBuddys(() => { buddys = b; }); }, neu);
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
    const r = [buddyHinzufuegen("hallo"), buddyHinzufuegen(buddyLink(buddys)), buddyHinzufuegen(a), buddyHinzufuegen(a)];
    for (let i = 0; i < 19; i++) buddyHinzufuegen(code());
    r.push(buddys.liste.length, buddyHinzufuegen(code()));
    buddyEntfernen(a.slice(0, 22));
    return r.concat(buddys.liste.length);
  });
  assert.deepStrictEqual(r, ["Das ist kein Buddy-Code.", "Das ist dein eigener Code.", null, "Diesen Buddy hast du schon.", 20, "Mehr als 20 Buddys gehen nicht.", 19]);
}, { buddys: true });

// ===== Oberfläche =====

const text = async (page, wo) => (await page.innerText(wo || "#tab-buddys")).replace(/\u00a0/g, " ").replace(/\s+/g, " ");
const vorwoche = (page) => page.evaluate(() => datumPlusTage(wochenStart(datumText(new Date())), -7));
// Schaltet ein, nimmt einen Buddy mit diesem Stand auf und öffnet die Seite Buddys
async function mitBuddy(page, fb, anders) {
  const max = await fremderStand(page, fb, anders);
  await einschalten(page);
  await page.evaluate((c) => { buddyHinzufuegen(c); return buddysAbgleich(true); }, max.code);
  await page.evaluate(() => { oeffneBuddys(); return buddysKette; });
  return max;
}

test("buddys-einstieg", async (page) => {
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  await page.click('#tab-fortschritt [data-aktion="buddys"]');   // auch ganz ohne Trainings
  assert.ok(await page.isVisible("#buddy-name"));
  await page.click('#tab-buddys [data-aktion="zurueck"]');
  assert.ok(await page.isVisible("#tab-fortschritt"));
}, { buddys: true });

test("buddys-einstieg-ohne-firebase", async (page) => {
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  assert.strictEqual(await page.locator('[data-aktion="buddys"]').count(), 0);
}, { ohneFirebase: true });

test("buddys-einschalten-seite", async (page, fb) => {
  await page.evaluate(() => oeffneBuddys());
  const t = await text(page);
  assert.ok(t.includes("Deine Buddys sehen deinen Namen, Trainings und Ziel der Woche, Streak, trainierte Muskeln und zu jeder Übung dein höchstes Gewicht. Körpergewicht und einzelne Trainings bleiben bei dir."), t);
  assert.ok(t.includes("Verschlüsselt über Google Firebase. Google sieht deine IP-Adresse."), t);
  await page.fill("#buddy-name", "   ");
  await page.click('[data-aktion="einschalten"]');
  assert.ok((await text(page)).includes("Bitte gib einen Namen ein."));
  assert.deepStrictEqual(fb.anfragen, []);
  await page.fill("#buddy-name", " Jakob ");
  await page.click('[data-aktion="einschalten"]');
  await bis(page, fb, "PATCH", 1);
  assert.strictEqual((await buddys(page)).name, "Jakob");
  assert.ok((await text(page)).includes("Meinen Code teilen"));
}, { buddys: true });

test("buddys-liste-karte", async (page, fb) => {
  const zeit = new Date(); zeit.setHours(0, 5, 0, 0);
  const max = await mitBuddy(page, fb, { zeit: zeit.getTime() });
  let t = await text(page);
  assert.ok(t.includes("Max 2 von 3 Trainings · Streak 14 Stand: heute, 00:05"), t);
  // Stand aus einer früheren Woche: keine alten Zahlen und keine falsche 0
  await fremderStand(page, fb, { woche: await vorwoche(page), zeit: new Date(2026, 11, 17, 12).getTime() - 40 * 86400000 }, max);
  await abgleich(page, true);
  t = await text(page);
  assert.ok(t.includes("Diese Woche noch kein Stand") && !t.includes("Streak") && !t.includes("von 3"), t);
  assert.ok(t.includes("07.11.2026"), t);
  fb.staende.delete(max.id);
  await abgleich(page, true);
  assert.ok((await text(page)).includes("Code gilt nicht mehr"));
  await page.evaluate(() => { aendereBuddys((b) => { b.liste[0].weg = false; }); zeigeBuddys(); });
  assert.ok((await text(page)).includes("Noch kein Stand"));
}, { buddys: true });

test("buddys-vergleich", async (page, fb) => {
  await page.evaluate(() => daten.eigeneUebungen.push({ id: "eigen-1", name: "Mein Curl", geraet: GERAETE[0], haupt: ["Bizeps"], hilfs: [], koerpergewicht: false, eigen: true }));
  await trainiere(page, "a", -14, [{ uebungId: "eigen-1", saetze: [{ wdh: 8, kg: 12.5 }] }, { uebungId: "kniebeugen", saetze: [{ wdh: 5, kg: 100 }] }]);
  await trainiere(page, "b", -7, [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 80 }] }]);
  await trainiere(page, "c", 0, [{ uebungId: "klimmzuege", saetze: [{ wdh: 8, kg: 10 }] }]);
  const uebungen = [{ name: "mein curl", kg: 15 }, { id: "plank", kg: 0 }, { id: "bankdruecken", kg: 85 }, { id: "klimmzuege", kg: 0 }];
  const max = await mitBuddy(page, fb, { uebungen });
  await page.click('[data-aktion="buddy"]');
  const zeilen = await page.$$eval(".buddy-vergleich .buddy-zeile", (l) => l.map((z) => [z.children[0], ...z.children[1].children].map((c) => c.textContent.replace(/\u00a0/g, " ").replace(/\u00ad/g, ""))));
  assert.deepStrictEqual(zeilen, [["Gemeinsame Übungen", "Du", "Max"], ["Klimmzüge", "+10 kg", "Körpergewicht"], ["Bankdrücken", "80 kg", "85 kg"], ["Mein Curl", "12,5 kg", "15 kg"]]);
  // "Körpergewicht" passt nicht in die Spalte und wird nur an der richtigen Stelle getrennt
  assert.ok((await page.innerHTML(".buddy-vergleich")).includes("Körper\u00adgewicht") || (await page.innerHTML(".buddy-vergleich")).includes("Körper&shy;gewicht"));
  const farbe = (wo) => page.$eval(wo, (e) => getComputedStyle(e).color);
  assert.strictEqual(await farbe(".buddy-weitere .buddy-zeile"), await farbe(".buddy-vergleich .buddy-zeile:nth-child(2)"), "keine graue erste Zeile");
  assert.ok((await text(page, ".buddy-weitere")).includes("Plank"));
  assert.ok(!(await text(page)).includes("Kniebeuge"), "nur meine Übung, der Buddy hat sie nicht");
  assert.strictEqual(await page.locator("#tab-buddys svg.figur").count(), 2);
  await fremderStand(page, fb, { uebungen, woche: await vorwoche(page) }, max);
  await abgleich(page, true);
  assert.strictEqual(await page.locator("#tab-buddys svg.figur").count(), 0, "alte Woche: keine Figur");
  assert.strictEqual(await page.locator(".buddy-vergleich").count(), 1);
  await page.click('[data-aktion="buddy-entfernen"]');
  assert.deepStrictEqual((await buddys(page)).liste, []);
}, { buddys: true });

test("buddys-fremder-name-sicher", async (page, fb) => {
  await mitBuddy(page, fb, { name: "<img src=x>", uebungen: [{ name: "<img src=y>", kg: 5 }] });
  assert.ok((await text(page)).includes("<img src=x>"));
  await page.click('[data-aktion="buddy"]');
  assert.ok((await text(page)).includes("<img src=y>"));
  assert.strictEqual(await page.locator("#tab-buddys img").count(), 0);
}, { buddys: true });

test("buddys-code-teilen", async (page, fb) => {
  await einschalten(page);
  await page.evaluate(() => { aendereBuddys((b) => { b.codeNeu = true; }); navigator.share = (x) => { window.geteilt = x; return Promise.resolve(); }; oeffneBuddys(); });
  const t = await text(page);
  assert.ok(t.includes("Wer den Code hat, kann deinen Stand sehen.") && t.includes("Deine Buddys brauchen deinen neuen Code."), t);
  await page.click('[data-aktion="code-teilen"]');
  assert.deepStrictEqual(await page.evaluate(() => leseBuddyCode(window.geteilt.url)), await page.evaluate(() => ({ id: buddys.id, schluessel: buddys.schluessel })));
  assert.strictEqual((await buddys(page)).codeNeu, false);
}, { buddys: true });

// Gibt sich als iPhone aus (dort haben Safari und die App vom Home-Bildschirm getrennte Speicher)
const alsIphone = (page, inApp) => page.addInitScript((inApp) => {
  Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
  Object.defineProperty(navigator, "standalone", { value: inApp });
}, inApp);

test("buddys-link-auf-anderen-geraeten", async (page, fb) => {
  // Android und PC: Browser und App teilen sich den Speicher, also gleich fragen
  const max = await fremderStand(page, fb);
  await einschalten(page);
  const adresse = page.url();
  await page.goto("about:blank");
  await page.goto(adresse + "#buddy=" + max.code);
  assert.strictEqual((await buddys(page)).liste[0].id, max.id);
}, { buddys: true });

test("buddys-link-im-browser", async (page, fb) => {
  await alsIphone(page, false);
  const max = await fremderStand(page, fb);
  const adresse = page.url();
  await page.goto("about:blank");   // die App ist noch nicht offen
  await page.goto(adresse + "#buddy=" + max.code);
  assert.ok(!page.url().includes("buddy="), "Code steht nicht mehr in der Adresse");
  const t = await text(page);
  assert.ok(t.includes("Link kopieren") && t.includes("Hier hinzufügen"), t);
  await page.click('[data-aktion="hier-hinzufuegen"]');
  await page.fill("#buddy-name", "Jakob");   // Buddys waren aus: zuerst einschalten
  await page.click('[data-aktion="einschalten"]');
  await bis(page, fb, "PATCH", 1);
  await page.evaluate(() => buddysKette);
  assert.ok((await text(page)).includes("Max"));
}, { buddys: true });

test("buddys-link-in-der-app", async (page, fb) => {
  const max = await fremderStand(page, fb);
  await einschalten(page);
  await alsIphone(page, true);
  const adresse = page.url();
  await page.goto("about:blank");
  await page.goto(adresse + "#buddy=" + max.code);   // die Rückfrage bestätigt das Harness
  assert.strictEqual((await buddys(page)).liste[0].id, max.id);
}, { buddys: true });

test("buddys-nicht-erreichbar", async (page, fb) => {
  await mitBuddy(page, fb);
  assert.ok(!(await text(page)).includes("Gerade nicht erreichbar"));
  fb.aus = true;
  await abgleich(page, true);
  const t = await text(page);
  assert.ok(t.includes("Gerade nicht erreichbar") && t.includes("Max"), t);
}, { buddys: true });

test("buddys-meine-seite", async (page, fb) => {
  await trainiere(page, "a", 0, BANK);
  await einschalten(page);
  await page.evaluate(() => oeffneBuddys());
  await page.click('[data-aktion="meine"]');
  let t = await text(page);
  assert.ok(t.includes("1 von 3 Trainings · Streak 1") && t.includes("Bankdrücken") && t.includes("60 kg"), t);
  await page.fill("#buddy-name", "Jay");
  await page.evaluate(() => buddysAbgleich(true));
  assert.strictEqual(await page.inputValue("#buddy-name"), "Jay", "ein Abgleich löscht nichts Getipptes");
  await page.click('[data-aktion="name-speichern"]');
  await bis(page, fb, "PATCH", 2);
  const alt = await buddys(page);
  assert.strictEqual(alt.name, "Jay");
  await page.click('[data-aktion="neuer-code"]');
  await page.evaluate(() => buddysKette);
  assert.notStrictEqual((await buddys(page)).id, alt.id);
  assert.ok((await text(page)).includes("Deine Buddys brauchen deinen neuen Code."));
  await page.click('[data-aktion="meine"]');
  await page.click('[data-aktion="ausschalten"]');
  await page.evaluate(() => buddysKette);
  assert.strictEqual(await buddys(page), null);
  assert.strictEqual(fb.staende.size, 0);
  assert.ok(await page.isVisible("#buddy-name"));
}, { buddys: true });

test("buddys-einstellungen-texte", async (page) => {
  await page.click("#btn-einstellungen");
  assert.ok((await text(page, "#tab-einstellungen")).includes("Daten bleiben nur in diesem Browser."));
  await einschalten(page);
  await page.evaluate(() => zeigeEinstellungen());
  const t = await text(page, "#tab-einstellungen");
  assert.ok(t.includes("Trainings bleiben auf diesem Gerät. Deine Buddys sehen nur deine Zusammenfassung.") && t.includes("Die Sicherung enthält deinen Buddy-Zugang."), t);
  assert.ok(!t.includes("Daten bleiben nur"), t);
}, { buddys: true });

test("buddys-englisch", async (page, fb) => {
  await trainiere(page, "a", 0, BANK);
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; speichereDaten(); });
  await page.reload();
  const pruefe = async (wo) => assert.deepStrictEqual(await deutscheReste(page), [], wo);
  await page.evaluate(() => oeffneBuddys());
  await pruefe("einschalten");
  await mitBuddy(page, fb, { uebungen: [{ id: "bankdruecken", kg: 85 }, { id: "plank", kg: 0 }] });
  await page.evaluate(() => { aendereBuddys((b) => { b.codeNeu = true; }); buddys.liste.push({ id: "x", schluessel: "y", stand: null, weg: true }, { id: "x", schluessel: "y", stand: null, weg: false }, { id: "x", schluessel: "y", stand: Object.assign({}, buddys.liste[0].stand, { woche: "2026-01-05" }), weg: false }); buddysNetzFehler = true; zeigeBuddys(); });
  await pruefe("liste");
  await page.click('[data-aktion="buddy"]');
  await pruefe("vergleich");
  for (const a of ["meine", "einladung"]) { await page.evaluate((a) => { buddysAnsicht = a; zeigeBuddys(); }, a); await pruefe(a); }
}, { buddys: true });

// ===== Mehrere Fenster (Browser und App teilen sich auf Android den Speicher) =====

// Öffnet die App in einem zweiten Fenster mit demselben Speicher
async function zweitesFenster(page) {
  await page.waitForTimeout(300);   // Chrome gibt Gespeichertes erst einen Moment später an andere Fenster weiter
  const b = await page.context().newPage();
  b.on("dialog", (d) => d.accept());
  await b.goto(page.url());
  await b.evaluate(() => buddysKette);
  return b;
}
const zurueckholen = (page) => page.waitForTimeout(300).then(() => page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); return buddysKette; }));
const gespeichert = (page) => page.evaluate(() => Object.assign(JSON.parse(localStorage.gymlog_daten), { buddys: JSON.parse(localStorage.gymlog_buddys || "null") }));

test("fenster-ueberschreibt-kein-training", async (page, fb) => {
  await einschalten(page);
  const b = await zweitesFenster(page);
  await beende(page, 60);
  await page.evaluate(() => buddysKette);
  await zurueckholen(b);
  assert.strictEqual((await gespeichert(b)).trainings.length, 1);
  assert.strictEqual(await b.evaluate(() => daten.trainings.length), 1, "das alte Fenster kennt das Training jetzt");
  const ich = await buddys(page);
  const f = fb.staende.get(ich.id);
  const z = await page.evaluate(([k, iv, d]) => entschluessele(k, iv, d), [ich.schluessel, f.iv.stringValue, f.daten.stringValue]);
  assert.strictEqual(z.trainings, 1, "kein veralteter Stand hochgeladen");
}, { buddys: true });

test("abgleich-ohne-aenderung-speichert-nicht", async (page, fb) => {
  // jedes unnötige Speichern könnte in denselben Millisekunden eine Änderung aus einem anderen Fenster überschreiben
  const max = await fremderStand(page, fb);
  await einschalten(page);
  await page.evaluate((c) => { buddyHinzufuegen(c); return buddysKette; }, max.code);
  const n = await page.evaluate(async () => {
    let n = 0;
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { n++; return setItem.call(this, k, v); };
    fbAusweis = null;   // auch das Erneuern der Anmeldung ändert nichts
    await buddysAbgleich(true);
    return n;
  });
  assert.strictEqual(n, 0);
}, { buddys: true });

test("fenster-training-waehrend-anfrage", async (page, fb) => {
  // das andere Fenster speichert ein Training, während hier noch eine Antwort fehlt
  await einschalten(page);
  const b = await zweitesFenster(page);
  const weiter = halteAn(fb);
  const n = anzahl(fb, "PATCH");
  await b.evaluate(() => { aendereBuddys((x) => { x.name = "Jay"; }); buddysAbgleich(); });
  await bis(b, fb, "PATCH", n + 1);
  await page.evaluate(() => uebernimmGespeichertes());
  await beende(page, 60);
  weiter();
  await b.evaluate(() => buddysKette);
  assert.strictEqual((await gespeichert(b)).trainings.length, 1);
}, { buddys: true });

test("fenster-ausgeschaltet-bleibt-aus", async (page, fb) => {
  await einschalten(page);
  const b = await zweitesFenster(page);
  await page.evaluate(() => buddysAusschalten());
  await zurueckholen(b);
  assert.strictEqual((await gespeichert(b)).buddys, null);
  await beende(b, 60);
  await b.evaluate(() => buddysKette);
  assert.strictEqual(fb.staende.size, 0);
}, { buddys: true });

test("fenster-neuer-buddy-bleibt", async (page, fb) => {
  await einschalten(page);
  const b = await zweitesFenster(page);
  const max = await fremderStand(page, fb);
  await b.evaluate((c) => { buddyHinzufuegen(c); return buddysKette; }, max.code);
  await zurueckholen(page);
  assert.strictEqual((await gespeichert(page)).buddys.liste.length, 1);
}, { buddys: true });

test("fenster-laufendes-training-bleibt", async (page, fb) => {
  await einschalten(page);
  const b = await zweitesFenster(page);
  await b.evaluate(() => starteTraining(["bankdruecken"]));
  await page.evaluate(() => { daten.einstellungen.satzZiel = 12; daten.laufend = null; speichereDaten(); });
  await zurueckholen(b);
  assert.ok(await b.evaluate(() => daten.laufend !== null && aktiverTab() === "training"));
}, { buddys: true });

// ===== Weitere Funde aus der Prüfung =====

test("import-laedt-stand-wieder-hoch", async (page, fb) => {
  await einschalten(page);
  const sicherung = await page.evaluate(() => JSON.stringify(Object.assign({}, daten, { buddys })));
  await page.evaluate(() => buddysAusschalten());
  assert.strictEqual(fb.staende.size, 0);
  await page.evaluate(() => zeigeTab("einstellungen"));
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  await page.evaluate(() => buddysKette);
  assert.strictEqual(fb.staende.size, 1);
}, { buddys: true });

test("einladung-im-training-kommt-danach", async (page, fb) => {
  await alsIphone(page, false);
  await page.reload();
  await einschalten(page);
  const max = await fremderStand(page, fb);
  await page.evaluate(() => starteTraining(["bankdruecken"]));
  await page.evaluate((c) => { location.hash = "#buddy=" + c; }, max.code);   // App ist schon offen: nur der Teil hinter # ändert sich
  await page.waitForFunction(() => location.hash === "");
  assert.strictEqual(await page.evaluate(() => aktiverTab()), "training", "stört das Training nicht");
  await page.reload();   // auch wenn die App zwischendurch neu lädt
  await page.evaluate(() => { brecheTrainingAb(); if (aktiverTab() !== "buddys") zeigeTab("start"); });
  assert.ok((await text(page)).includes("Hier hinzufügen"));
}, { buddys: true });

test("einladung-bei-offener-app", async (page, fb) => {
  await alsIphone(page, false);
  await page.reload();
  const max = await fremderStand(page, fb);
  await page.evaluate((c) => { location.hash = "#buddy=" + c; }, max.code);
  await page.waitForFunction(() => location.hash === "");
  assert.ok((await text(page)).includes("Hier hinzufügen"));
}, { buddys: true });

test("einladung-abgelehnt-bleibt-abgelehnt", async (page, fb) => {
  await alsIphone(page, false);
  await page.reload();
  const max = await fremderStand(page, fb);
  await page.evaluate((c) => oeffneEinladung("#buddy=" + c), max.code);
  await page.click('[data-aktion="zurueck"]');
  await page.click('#tab-fortschritt [data-aktion="buddys"]');
  await page.fill("#buddy-name", "Jakob");
  await page.click('[data-aktion="einschalten"]');
  assert.deepStrictEqual((await buddys(page)).liste, []);
}, { buddys: true });

test("fehlertext-bleibt-nach-abgleich", async (page) => {
  await einschalten(page);
  await page.evaluate(() => { oeffneBuddys(); fuegeBuddyEin("hallo"); return buddysAbgleich(true); });
  assert.ok((await text(page)).includes("Das ist kein Buddy-Code."));
}, { buddys: true });

test("ohne-firebase-behauptet-keine-buddys", async (page) => {
  const b = await buddysFeld(page);
  await page.evaluate((b) => { aendereBuddys(() => { buddys = b; }); zeigeTab("einstellungen"); }, b);
  assert.ok((await text(page, "#tab-einstellungen")).includes("Daten bleiben nur in diesem Browser."));
}, { ohneFirebase: true });

// ===== Restpunkte =====

test("hochladen-abgelehnt-ruft-trotzdem-ab", async (page, fb) => {
  const max = await fremderStand(page, fb);
  await einschalten(page);
  fb.schreibStatus = 429;   // nur das Schreiblimit ist erreicht
  await beende(page, 60);
  await page.evaluate((c) => { buddyHinzufuegen(c); return buddysKette; }, max.code);
  assert.strictEqual((await buddys(page)).liste[0].stand.name, "Max");
  fb.schreibStatus = null;
  await abgleich(page);
  assert.strictEqual(JSON.parse((await buddys(page)).gesendet).trainings, 1, "das Hochladen wird nachgeholt");
}, { buddys: true });

test("teilen-abgebrochen-erinnert-weiter", async (page) => {
  await einschalten(page);
  await page.evaluate(() => { aendereBuddys((b) => { b.codeNeu = true; }); navigator.share = () => Promise.reject(new DOMException("", "AbortError")); oeffneBuddys(); });
  await page.click('[data-aktion="code-teilen"]');
  await page.evaluate(() => buddysKette);
  assert.ok((await text(page)).includes("Deine Buddys brauchen deinen neuen Code."));
  await page.evaluate(() => { navigator.share = () => Promise.resolve(); });
  await page.click('[data-aktion="code-teilen"]');
  await page.waitForFunction(() => buddys.codeNeu === false);
  assert.ok(!(await text(page)).includes("Deine Buddys brauchen deinen neuen Code."));
}, { buddys: true });

test("zeitlimit-auch-in-alten-browsern", async (page, fb) => {
  await page.evaluate(() => { AbortSignal.timeout = undefined; });
  await einschalten(page);
  assert.strictEqual(fb.staende.size, 1);
  await page.clock.install();
  halteAn(fb, "GET");
  const antwort = versuche(page, "fbHole", (await buddys(page)).id);
  await bis(page, fb, "GET", 1);
  await page.clock.fastForward(16000);
  assert.strictEqual(await antwort, "Fehler: netz");
}, { buddys: true });

test("verspaetetes-hochladen-nach-ausschalten", async (page, fb) => {
  // Das Hochladen kommt bei Google erst an, nachdem die App aufgegeben und den Stand gelöscht hat
  await einschalten(page);
  await page.clock.install();
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  fb.warte = null;
  await page.clock.fastForward(16000);
  await page.evaluate(() => buddysAusschalten());
  assert.strictEqual(fb.staende.size, 0);
  weiter();
  for (let i = 0; i < 40 && fb.staende.size === 0; i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.strictEqual(fb.staende.size, 1, "der verspätete Stand ist da");
  await page.clock.fastForward(3 * 60000);
  await page.evaluate(() => buddysKette);
  assert.strictEqual(fb.staende.size, 0);
  assert.strictEqual(await buddys(page), null);
}, { buddys: true });

test("import-echt-waehrend-anfrage", async (page, fb) => {
  const sicherung = await page.evaluate(() => JSON.stringify(Object.assign(standardDaten(), { trainings: [1, 2].map((n) => ({ id: "i" + n, datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "kniebeugen", saetze: [{ wdh: 5, kg: 100 }] }] })) })));
  await einschalten(page);
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  await page.evaluate(() => { beendeAnzeige(); zeigeTab("einstellungen"); });
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  weiter();
  await page.evaluate(() => buddysKette);
  const d = await gespeichert(page);
  assert.deepStrictEqual(d.trainings.map((t) => t.id), ["i1", "i2"]);
  assert.strictEqual(JSON.parse(d.buddys.gesendet).trainings, 2);
}, { buddys: true });

test("hinweis-vor-dem-loeschen", async (page) => {
  await einschalten(page);
  await page.evaluate(() => { oeffneBuddys("meine"); });
  assert.ok((await text(page)).includes("Schalte Buddys aus, bevor du GymLog löschst. Sonst bleibt dein Stand verschlüsselt bei Google liegen."));
}, { buddys: true });

// ===== Funde der zweiten Prüfung =====

// Öffnet den Stand, wie er bei Firebase liegt
const oeffneStand = (page, fb, b) => page.evaluate(([k, f]) => entschluessele(k, f.iv.stringValue, f.daten.stringValue), [b.schluessel, fb.staende.get(b.id)]);

test("zwei-fenster-einschalten-seite", async (page, fb) => {
  const b = await zweitesFenster(page);
  await b.evaluate(() => oeffneBuddys());
  await b.fill("#buddy-name", "Zwei");
  await einschalten(page);
  const max = await fremderStand(page, fb);
  await page.evaluate((c) => { buddyHinzufuegen(c); return buddysKette; }, max.code);
  await b.evaluate(() => buddysEinschalten("Zwei"));   // selbst wenn die alte Seite noch da wäre
  await zurueckholen(b);
  assert.ok((await text(b)).includes("Meinen Code teilen"), "die alte Seite ist weg");
  const ich = await buddys(page);
  assert.deepStrictEqual([ich.name, ich.liste.length, fb.staende.size], ["Jakob", 1, 2]);
}, { buddys: true });

test("zwei-fenster-ausgeschaltet-speichern", async (page) => {
  await einschalten(page);
  await page.evaluate(() => { oeffneBuddys("meine"); return buddysKette; });
  await page.evaluate(() => localStorage.removeItem("gymlog_buddys"));   // so sieht es aus, wenn das andere Fenster ausgeschaltet hat
  await page.click('[data-aktion="name-speichern"]');
  assert.ok((await text(page)).includes("Einschalten"));
}, { buddys: true });

test("abgeschnittene-antwort-behaelt-konto", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  for (const body of ['{"id_token":"tok', "{}"]) {
    await page.route("https://securetoken.googleapis.com/**", (route) => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body }));
    await page.evaluate(() => { fbAusweis = null; });
    await abgleich(page, true);
    await page.unroute("https://securetoken.googleapis.com/**");
    assert.deepStrictEqual(await buddys(page), alt, body);
  }
}, { buddys: true });

test("abgeschnittene-antwort-beim-einschalten", async (page, fb) => {
  await page.route("https://identitytoolkit.googleapis.com/**", (route) => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: "{}" }));
  await einschalten(page);
  assert.strictEqual((await buddys(page)).konto, null);
  await page.unroute("https://identitytoolkit.googleapis.com/**");
  await abgleich(page);
  assert.strictEqual(fb.staende.size, 1);
}, { buddys: true });

test("abgelaufener-ausweis-wird-erneuert", async (page, fb) => {
  await einschalten(page);
  await page.evaluate(() => { fbAusweis.token = "abgelaufen"; });
  await beende(page, 60);
  await page.evaluate(() => buddysKette);
  assert.strictEqual((await oeffneStand(page, fb, await buddys(page))).trainings, 1);
}, { buddys: true });

// Ein zweites Handy mit der Sicherung des ersten
async function neuesHandy(page, fb) {
  const sicherung = await page.evaluate(() => JSON.stringify(Object.assign({}, daten, { buddys })));
  const context = await page.context().browser().newContext({ viewport: { width: 390, height: 844 }, locale: "de-DE" });
  await require("./firebase-nachbau").richteFirebaseEin(context, fb);
  const neu = await context.newPage();
  neu.on("dialog", (d) => d.accept());
  await neu.goto(page.url());
  await neu.evaluate(() => zeigeTab("einstellungen"));
  await neu.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await neu.waitForSelector("#meldung-sicherung .erfolg");
  await neu.evaluate(() => buddysKette);
  return neu;
}

test("handywechsel-altes-ausschalten", async (page, fb) => {
  await einschalten(page);
  const neu = await neuesHandy(page, fb);
  const ich = await buddys(neu);
  await page.evaluate(() => buddysAusschalten());
  assert.ok(fb.staende.has(ich.id), "das neue Handy teilt weiter");
  assert.ok(fb.konten.size === 1, "das gemeinsame Konto bleibt");
  await beende(neu, 60);
  await neu.evaluate(() => buddysKette);
  assert.strictEqual((await oeffneStand(neu, fb, ich)).trainings, 1);
  await neu.context().close();
}, { buddys: true });

test("handywechsel-altes-trainiert-weiter", async (page, fb) => {
  await einschalten(page);
  const neu = await neuesHandy(page, fb);
  await beende(page, 60);
  await page.evaluate(() => { oeffneBuddys(); return buddysKette; });
  assert.ok((await text(page)).includes("Deine Buddys laufen jetzt auf einem anderen Gerät."));
  assert.strictEqual((await oeffneStand(neu, fb, await buddys(neu))).trainings, 0, "der Stand des neuen Handys bleibt");
  // wieder einschalten geht, mit eigenem Code
  await page.evaluate(() => buddysEinschalten("Alt"));
  assert.strictEqual(fb.staende.size, 2);
  await neu.context().close();
}, { buddys: true });

test("handywechsel-neuer-code-sperrt-wirklich-aus", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  const neu = await neuesHandy(page, fb);
  await neu.evaluate(() => buddysNeuerCode());
  await beende(page, 60);   // das alte Handy kennt nur den alten Code
  await page.evaluate(() => buddysKette);
  assert.ok(!fb.staende.has(alt.id), "der alte Code zeigt nichts mehr");
  await neu.context().close();
}, { buddys: true });

test("handywechsel-altes-mit-neuem-code-ausgeschaltet", async (page, fb) => {
  // beide Handys benutzen dasselbe anonyme Konto; nichts am alten darf dem neuen den Zugang nehmen
  await einschalten(page);
  const neu = await neuesHandy(page, fb);
  const ich = await buddys(neu);
  await page.evaluate(() => buddysNeuerCode());
  await page.evaluate(() => buddysAusschalten());
  await neu.evaluate(() => { fbAusweis = null; });
  await beende(neu, 60);
  await neu.evaluate(() => buddysKette);
  assert.strictEqual((await buddys(neu)).id, ich.id, "gleicher Code");
  assert.deepStrictEqual([...fb.staende.keys()], [ich.id]);
  await neu.context().close();
}, { buddys: true });

test("sichern-ausschalten-einspielen-behaelt-code", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  const sicherung = await page.evaluate(() => JSON.stringify(Object.assign({}, daten, { buddys })));
  await page.evaluate(() => buddysAusschalten());
  await page.evaluate(() => { fbAusweis = null; zeigeTab("einstellungen"); });
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  await page.evaluate(() => buddysKette);
  const jetzt = await buddys(page);
  assert.deepStrictEqual([jetzt.id, jetzt.codeNeu], [alt.id, false]);
  assert.ok(fb.staende.has(alt.id));
}, { buddys: true });

test("ausschalten-ohne-netz-sagt-bescheid", async (page, fb) => {
  await einschalten(page);
  fb.aus = true;
  await page.evaluate(() => { oeffneBuddys(); return buddysAusschalten(); });
  const satz = "Dein Buddy-Stand wird gelöscht, sobald du online bist. Lösche GymLog erst danach.";
  assert.ok((await text(page)).includes(satz));
  await page.evaluate(() => zeigeTab("einstellungen"));
  assert.ok((await text(page, "#tab-einstellungen")).includes(satz));
  fb.aus = false;
  await abgleich(page);
  assert.ok((await text(page, "#tab-einstellungen")).includes("Daten bleiben nur in diesem Browser."));
}, { buddys: true });

test("falsche-uhr-keine-dauerschleife", async (page, fb) => {
  await einschalten(page);
  fb.aus = true;
  await page.evaluate(() => buddysAusschalten());
  await page.evaluate(() => aendereBuddys((b) => { b.loeschen[0].bis = Date.now() + 60 * 86400000; }));
  fb.aus = false;
  fb.anfragen.length = 0;
  await abgleich(page);
  await page.waitForTimeout(500);
  assert.ok(fb.anfragen.length < 8, fb.anfragen.length + " Anfragen");
  assert.strictEqual(await buddys(page), null);
}, { buddys: true });

test("verspaetetes-hochladen-nach-neuem-code", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  await page.clock.install();
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  fb.warte = null;
  await page.clock.fastForward(16000);
  await page.evaluate(() => buddysNeuerCode());
  weiter();
  for (let i = 0; i < 40 && !fb.staende.has(alt.id); i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.ok(fb.staende.has(alt.id), "der verspätete Stand ist da");
  await page.clock.fastForward(3 * 60000);
  await page.evaluate(() => buddysKette);
  assert.deepStrictEqual([...fb.staende.keys()], [(await buddys(page)).id]);
}, { buddys: true });

test("fehler-stoppt-abgleich-nicht-dauerhaft", async (page, fb) => {
  await einschalten(page);
  await page.evaluate(() => {
    const setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException("voll", "QuotaExceededError"); };
    daten.trainings.push({ id: "q", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] });
    return buddysAbgleich(true).then(() => { Storage.prototype.setItem = setItem; });
  });
  await page.evaluate(() => { speichereDaten(); return buddysAbgleich(true); });
  assert.strictEqual((await oeffneStand(page, fb, await buddys(page))).trainings, 1);
}, { buddys: true });

test("fehler-beim-zeichnen-stoppt-abgleich-nicht", async (page, fb) => {
  await einschalten(page);
  await page.evaluate(() => {
    oeffneBuddys();
    const echt = zeichneBuddysNeu;
    zeichneBuddysNeu = () => { throw new Error("Test"); };
    return buddysAbgleich(true).then(() => { zeichneBuddysNeu = echt; });
  });
  await beende(page, 60);
  await page.evaluate(() => buddysKette);
  assert.strictEqual((await oeffneStand(page, fb, await buddys(page))).trainings, 1);
}, { buddys: true });

test("neuer-code-waehrend-haengendem-hochladen", async (page, fb) => {
  await einschalten(page);
  const alt = await buddys(page);
  await page.clock.install();
  const weiter = halteAn(fb);
  await beende(page, 60);
  await bis(page, fb, "PATCH", 2);
  const fertig = page.evaluate(() => buddysNeuerCode());
  await page.waitForFunction(() => buddys.loeschen.length === 1);
  fb.warte = null;
  await page.clock.fastForward(16000);   // jetzt gibt die App das Hochladen auf und löscht
  await fertig;
  weiter();
  for (let i = 0; i < 40 && !fb.staende.has(alt.id); i++) await new Promise((ok) => setTimeout(ok, 50));
  assert.ok(fb.staende.has(alt.id), "der verspätete Stand ist da");
  await page.clock.fastForward(3 * 60000);
  await page.evaluate(() => buddysKette);
  assert.deepStrictEqual([...fb.staende.keys()], [(await buddys(page)).id]);
}, { buddys: true });

test("name-bleibt-wenn-code-ungueltig", async (page, fb) => {
  const max = await mitBuddy(page, fb);
  fb.staende.delete(max.id);
  await abgleich(page, true);
  assert.ok((await text(page)).includes("Max Code gilt nicht mehr"));
}, { buddys: true });

test("kaputter-buddy-link-sagt-bescheid", async (page) => {
  await page.evaluate(() => { location.hash = "#buddy=abc"; });
  await page.waitForFunction(() => location.hash === "");
  assert.ok((await text(page)).includes("Dieser Buddy-Link ist unvollständig."));
}, { buddys: true });

test("einladung-wartet-auf-eingaben", async (page, fb) => {
  await einschalten(page);
  const max = await fremderStand(page, fb);
  await page.evaluate(() => zeigeTab("einstellungen"));
  await page.fill("#set-wochenziel", "5");
  await page.evaluate((c) => { location.hash = "#buddy=" + c; }, max.code);
  await page.waitForFunction(() => location.hash === "");
  assert.strictEqual(await page.inputValue("#set-wochenziel"), "5");
  await page.evaluate(() => { speichereEinstellungen(); zeigeTab("start"); });
  assert.strictEqual((await buddys(page)).liste.length, 1);
}, { buddys: true });

test("teilen-ist-gegenseitig-erklaert", async (page, fb) => {
  await einschalten(page);
  await page.evaluate(() => { oeffneBuddys(); return buddysKette; });
  assert.ok((await text(page)).includes("Jeder sieht nur, wessen Code er hat."));
  const max = await fremderStand(page, fb);
  await page.evaluate((c) => { fuegeBuddyEin(c); return buddysKette; }, max.code);
  assert.ok((await text(page)).includes("Schick ihm auch deinen Code, dann sieht er dich."));
}, { buddys: true });

test("plus-vor-dem-einschalten", async (page, fb) => {
  const max = await fremderStand(page, fb);
  await page.evaluate((c) => { window.prompt = () => c; oeffneBuddys(); }, max.code);
  await page.click('[data-aktion="buddy-neu"]');
  assert.ok((await text(page)).includes("Gib noch deinen Namen ein"));
  assert.deepStrictEqual(fb.anfragen, []);
  await page.fill("#buddy-name", "Jakob");
  await page.click('[data-aktion="einschalten"]');
  assert.strictEqual((await buddys(page)).liste.length, 1);
}, { buddys: true });

test("neuzeichnen-behaelt-fokus", async (page, fb) => {
  const max = await mitBuddy(page, fb);
  await page.focus('[data-aktion="meine"]');
  await fremderStand(page, fb, { trainings: 3 }, max);
  await abgleich(page, true);
  assert.ok((await text(page)).includes("3 von 3"));
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.aktion), "meine");
}, { buddys: true });

test("schmales-handy-lange-namen", async (page, fb) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await mitBuddy(page, fb, { name: "W".repeat(20), uebungen: [{ name: "W".repeat(40), kg: 1000 }, { id: "bankdruecken", kg: 1000 }] });
  await trainiere(page, "a", 0, BANK);
  for (const [gross, ansicht] of [[false, "liste"], [true, "liste"], [false, "buddy"], [true, "buddy"], [true, "meine"]]) {
    await page.evaluate(([gross, ansicht]) => {
      document.documentElement.style.fontSize = gross ? "23px" : "";
      document.documentElement.style.setProperty("--pt", gross ? "1.35px" : "");
      if (!gross) document.documentElement.style.removeProperty("--pt");
      wechsleBuddysAnsicht(ansicht === "buddy" ? buddys.liste[0].id : ansicht);
    }, [gross, ansicht]);
    // der Text selbst, nicht nur sein Kasten; abgeschnittene Namen (…) zählen nicht
    const funde = await page.evaluate(() => {
      const funde = [];
      const gang = document.createTreeWalker(document.getElementById("tab-buddys"), NodeFilter.SHOW_TEXT);
      while (gang.nextNode()) {
        const e = gang.currentNode.parentElement;
        const r = document.createRange();
        r.selectNodeContents(gang.currentNode);
        if (getComputedStyle(e).textOverflow !== "ellipsis" && r.getBoundingClientRect().right > 320.5) funde.push("zu breit: " + gang.currentNode.data);
        // kein Wort der App mitten durchgebrochen (Namen aus lauter W ausgenommen)
        for (const m of gang.currentNode.data.matchAll(/[A-Za-zÄÖÜäöüß]{2,}/g)) {
          if (/^W+$/.test(m[0])) continue;
          r.setStart(gang.currentNode, m.index); r.setEnd(gang.currentNode, m.index + m[0].length);
          if (new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size > 1) funde.push("zerteilt: " + m[0]);
        }
      }
      return funde;
    });
    assert.deepStrictEqual(funde.map((f) => ansicht + (gross ? " groß " : " ") + f), []);
  }
}, { buddys: true });

test("nach-dem-editor-wird-hochgeladen", async (page, fb) => {
  await einschalten(page);
  const b = await zweitesFenster(page);
  await trainiere(page, "a", 0, BANK);
  await page.evaluate(() => oeffneEditor("a"));
  await b.evaluate(() => { daten.trainings.push(Object.assign({}, daten.trainings[0] || {}, { id: "b", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] })); speichereDaten(); });   // ohne eigenen Abgleich
  await zurueckholen(page);
  await page.evaluate(() => { editorTraining = null; zeigeTab("log"); return buddysKette; });
  assert.strictEqual((await oeffneStand(page, fb, await buddys(page))).trainings, 2);
}, { buddys: true });

laufeTests();

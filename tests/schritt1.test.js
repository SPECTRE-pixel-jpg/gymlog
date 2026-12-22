// Mini-Testlauf für Schritt 1 (Node + Playwright + node:assert).
// Aufruf: node tests/schritt1.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Ein gültiges Beispiel-Training für die Tests
const trainingBeispiel = (extra) => Object.assign({
  id: "t1", datum: "2026-12-10",
  uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }]
}, extra);

test("daten-defaults", async (page) => {
  const r = await page.evaluate(() => ({ n: daten.trainings.length, p: daten.einstellungen.pauseSek, rechnen: einstellung("pauseSek") }));
  assert.strictEqual(r.n, 0);
  assert.strictEqual(r.p, null);   // neue Nutzer: Einstellungen leer
  assert.strictEqual(r.rechnen, 90);   // gerechnet wird mit dem Standardwert
});

test("daten-kaputt", async (page) => {
  await page.evaluate(() => { localStorage.gymlog_daten = "{kaputt"; });
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("migration-schritt1", async (page) => {
  await page.evaluate(() => {
    localStorage.gymlog_trainings = JSON.stringify([
      { id: "alt1", datum: "2026-11-01", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 50 }] }] }
    ]);
  });
  await page.reload();
  const r = await page.evaluate(() => ({
    n: daten.trainings.length, alt: localStorage.getItem("gymlog_trainings"),
    ende: daten.trainings[0].ende, id: daten.trainings[0].uebungen[0].uebungId
  }));
  assert.strictEqual(r.n, 1);
  assert.strictEqual(r.alt, null);
  assert.strictEqual(r.ende, null);
  assert.strictEqual(r.id, "bankdruecken");
});

test("migration-plank-bleibt", async (page) => {
  await page.evaluate(() => {
    localStorage.gymlog_trainings = JSON.stringify([
      { id: "alt2", datum: "2026-11-02", uebungen: [{ uebungId: "plank", saetze: [{ wdh: 1, kg: 0 }] }] }
    ]);
  });
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.trainings[0].uebungen[0].uebungId), "plank");
});

test("uebungen-60", async (page) => {
  const r = await page.evaluate(() => ({
    n: UEBUNGEN.length,
    doppelt: UEBUNGEN.length - new Set(UEBUNGEN.map(u => u.id)).size,
    fehlt: MUSKELN.filter(m => !UEBUNGEN.some(u => u.haupt.includes(m))),
    anzahlMuskeln: MUSKELN.length,
    kg: ["klimmzuege", "dips", "beinheben"].map(id => findeUebung(id).koerpergewicht)
  }));
  assert.ok(r.n >= 60, "nur " + r.n);
  assert.strictEqual(r.doppelt, 0);
  assert.deepStrictEqual(r.fehlt, []);
  assert.strictEqual(r.anzahlMuskeln, 15);
  assert.deepStrictEqual(r.kg, [true, true, true]);
});

test("parseZahl", async (page) => {
  const r = await page.evaluate(() => [parseZahl("62,5"), parseZahl("60"), parseZahl(""), parseZahl("abc"), parseZahl("5,5,5")]);
  assert.ok(Number.isNaN(r[4]));
  assert.strictEqual(r[0], 62.5);
  assert.strictEqual(r[1], 60);
  assert.ok(Number.isNaN(r[2]));
  assert.ok(Number.isNaN(r[3]));
});

test("pruefeTraining-fehler", async (page) => {
  const fall = async (aenderung, fragment) => {
    const text = await page.evaluate(([t, a]) => {
      const x = JSON.parse(JSON.stringify(t));
      new Function("t", a)(x);
      return pruefeTraining(x);
    }, [trainingBeispiel(), aenderung]);
    if (fragment === null) assert.strictEqual(text, null);
    else assert.ok(text && text.includes(fragment), aenderung + " -> " + text);
  };
  await fall("t.datum = ''", "Datum");
  await fall("t.uebungen = []", "mindestens eine Übung");
  await fall("t.uebungen[0].saetze = []", "mindestens einen Satz");
  await fall("t.uebungen[0].saetze[0].wdh = 0", "Wiederholungen");
  await fall("t.uebungen[0].saetze[0].wdh = 8.5", "Wiederholungen");
  await fall("t.uebungen[0].saetze[0].kg = -5", "negativ");
  await fall("t.uebungen[0].saetze[0].kg = 1001", "1000");
  await fall("", null);
  // Fehlertext nennt Übungsname und Satznummer
  const text = await page.evaluate((t) => { t.uebungen[0].saetze.push({ wdh: 0, kg: 5 }); return pruefeTraining(t); }, trainingBeispiel());
  assert.ok(text.includes("Bankdrücken, Satz 2"), text);
});

test("letzteSaetze-datum", async (page) => {
  const kg = await page.evaluate(() => {
    daten.trainings.push({ id: "t1", datum: "2026-12-10", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] });
    daten.trainings.push({ id: "t2", datum: "2026-12-01", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 40 }] }] });
    return [letzteSaetze("bankdruecken")[0].kg, letzteSaetze("bankdruecken", "t1")[0].kg, letzteSaetze("dips").length];
  });
  assert.deepStrictEqual(kg, [60, 40, 0]);
});

test("filter", async (page) => {
  const r = await page.evaluate(() => ({
    bank: filtereUebungen("bank", null).map(u => u.id),
    gross: filtereUebungen("BANK", null).length,
    waden: filtereUebungen("", "Waden").every(u => u.haupt.includes("Waden") || u.hilfs.includes("Waden")),
    wadenAnzahl: filtereUebungen("", "Waden").length,
    namen: filtereUebungen("", null).map(u => u.name)
  }));
  assert.ok(r.bank.includes("bankdruecken"));
  assert.strictEqual(r.gross, r.bank.length);
  assert.ok(r.waden && r.wadenAnzahl > 0);
  const sortiert = r.namen.slice().sort((a, b) => a.localeCompare(b, "de"));
  assert.deepStrictEqual(r.namen, sortiert);
});

test("zuletztBenutzt", async (page) => {
  const r = await page.evaluate(() => {
    daten.trainings.push({ id: "a", datum: "2026-12-01", uebungen: [{ uebungId: "dips", saetze: [{ wdh: 5, kg: 0 }] }, { uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 0 }] }] });
    daten.trainings.push({ id: "b", datum: "2026-12-05", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 0 }] }] });
    return [zuletztBenutzt(5), zuletztBenutzt(1)];
  });
  assert.deepStrictEqual(r[0], ["bankdruecken", "dips"]);
  assert.deepStrictEqual(r[1], ["bankdruecken"]);
});

test("volumen-koerpergewicht", async (page) => {
  const v = await page.evaluate(() => {
    daten.einstellungen.koerpergewicht = 75;
    return [
      berechneVolumen({ uebungen: [{ uebungId: "klimmzuege", saetze: [{ wdh: 10, kg: 10 }] }] }),
      berechneVolumen({ uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 10, kg: 60 }] }] })
    ];
  });
  assert.deepStrictEqual(v, [850, 600]);
});

const TABS = ["start", "log", "fortschritt", "muskeln", "splits"];

test("nav-wechsel", async (page) => {
  for (const name of TABS) {
    await page.click('nav.leiste button[data-tab="' + name + '"]');
    for (const andere of TABS) {
      const sichtbar = await page.isVisible("#tab-" + andere);
      assert.strictEqual(sichtbar, andere === name, "#tab-" + andere + " bei " + name);
    }
    const klasse = await page.getAttribute('nav.leiste button[data-tab="' + name + '"]', "class");
    assert.ok(klasse.includes("aktiv"), "aktiv fehlt bei " + name);
  }
});

test("einstellungen-tab", async (page) => {
  await page.click("#btn-einstellungen");
  assert.ok(await page.isVisible("#tab-einstellungen"));
  assert.ok((await page.textContent("#tab-einstellungen")).includes("Datensicherung"));
});

test("start-buttons", async (page) => {
  assert.ok(await page.isVisible("#tab-start"));
  assert.ok((await page.textContent("#btn-start-training")).includes("Training starten"));
  assert.ok((await page.textContent("#btn-nachtragen")).includes("Training nachtragen"));
});

test("start-woche", async (page) => {
  const r = await page.evaluate(() => {
    const mo = new Date(); mo.setDate(mo.getDate() - ((mo.getDay() + 6) % 7));
    const vorMo = new Date(mo); vorMo.setDate(mo.getDate() - 1);
    const so = new Date(mo); so.setDate(mo.getDate() + 6);
    const nachSo = new Date(mo); nachSo.setDate(mo.getDate() + 7);
    const t = (id, d) => ({ id: id, datum: datumText(d), uebungen: [] });
    daten.trainings = [t("a", mo), t("b", so), t("c", vorMo), t("d", nachSo)];
    return trainingsDieseWoche();
  });
  assert.strictEqual(r, 2);
  await page.evaluate(() => zeigeStart());
  // Kennzahl-Kachel: große Zahl, darunter die Beschriftung
  assert.strictEqual(await page.textContent("#start-trainings"), "2");
  assert.ok((await page.textContent("#tab-start")).includes("Diese Woche"));
  assert.ok((await page.textContent("#tab-start")).includes("2 Trainings"));
});

test("mobil-kein-scrollen-quer", async (page) => {
  for (const name of TABS) {
    await page.click('nav.leiste button[data-tab="' + name + '"]');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390), name);
  }
});

test("meldung", async (page) => {
  await page.evaluate(() => zeigeMeldung("meldung-start", "Hallo", "fehler"));
  assert.ok((await page.textContent("#meldung-start")).includes("Hallo"));
});

// Öffnet die Übungsauswahl; die gewählte ID landet in window.__gewaehlt
async function oeffneAuswahl(page) {
  await page.evaluate(() => { window.__gewaehlt = null; oeffneUebungsauswahl((id) => { window.__gewaehlt = id; }); });
}

test("auswahl-suche", async (page) => {
  await oeffneAuswahl(page);
  assert.ok(await page.isVisible("#auswahl"));
  assert.ok(await page.evaluate(() => document.activeElement.id === "auswahl-suche"));
  await page.fill("#auswahl-suche", "kreuz");
  const namen = await page.$$eval("#auswahl .auswahl-eintrag .auswahl-name", (l) => l.map((e) => e.textContent));
  assert.ok(namen.length > 0);
  assert.ok(namen.every((n) => n.toLowerCase().includes("kreuz")), namen.join(","));
});

test("auswahl-chip", async (page) => {
  await oeffneAuswahl(page);
  assert.strictEqual(await page.$eval("#auswahl .muskel-chip", (e) => e.textContent), "Alle");
  await page.click('#auswahl .muskel-chip[data-muskel="Waden"]');
  const ids = await page.$$eval("#auswahl .auswahl-eintrag", (l) => l.map((e) => e.dataset.id));
  assert.ok(ids.length > 0);
  const ok = await page.evaluate((ids) => ids.every((id) => {
    const x = findeUebung(id);
    return x.haupt.includes("Waden") || x.hilfs.includes("Waden");
  }), ids);
  assert.ok(ok);
});

test("auswahl-zuletzt", async (page) => {
  await page.evaluate(() => { daten.trainings.push({ id: "t1", datum: "2026-12-10", start: null, ende: null,
    uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
  await oeffneAuswahl(page);
  assert.ok((await page.textContent("#auswahl-zuletzt")).includes("Zuletzt benutzt"));
  assert.strictEqual(await page.locator('#auswahl-zuletzt .auswahl-eintrag[data-id="bankdruecken"]').count(), 1);
  await page.fill("#auswahl-suche", "bank");
  assert.strictEqual(await page.locator("#auswahl-zuletzt .auswahl-eintrag").count(), 0);
  await page.fill("#auswahl-suche", "");
  await page.click('#auswahl .muskel-chip[data-muskel="Brust"]');
  assert.strictEqual(await page.locator("#auswahl-zuletzt .auswahl-eintrag").count(), 0);
});

test("auswahl-callback", async (page) => {
  await oeffneAuswahl(page);
  await page.click('#auswahl .auswahl-eintrag[data-id="kniebeugen"]');
  assert.strictEqual(await page.evaluate(() => window.__gewaehlt), "kniebeugen");
  assert.ok(!(await page.isVisible("#auswahl")));
});

test("auswahl-schliessen", async (page) => {
  await oeffneAuswahl(page);
  await page.click("#auswahl-zu");
  assert.ok(!(await page.isVisible("#auswahl")));
  assert.strictEqual(await page.evaluate(() => window.__gewaehlt), null);
});

// ---------- Task 4: Live-Training ----------

// Legt ein Training mit Bankdrücken 2 × (8 × 60) an
const mitBankdruecken = (page) => page.evaluate(() => {
  daten.trainings.push({ id: "t1", datum: "2026-12-10", start: null, ende: null,
    uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }, { wdh: 8, kg: 60 }] }] });
  speichereDaten();
});
// Startet ein Training mit diesen Übungen und öffnet die erste
const startLive = (page, ids) => page.evaluate((ids) => { starteTraining(ids); oeffneUebung(0); }, ids);
const satzZeilen = (page) => page.locator("#tab-training .satz");

test("live-start-knopf", async (page) => {
  await page.click("#btn-start-training");
  assert.ok(await page.isVisible("#tab-training"));
  assert.ok(!(await page.isVisible("nav.leiste")), "Leiste muss versteckt sein");
  assert.ok(await page.evaluate(() => daten.laufend !== null));
  await page.click('#tab-training [data-aktion="abbrechen"]');
  assert.ok(await page.isVisible("nav.leiste"));
  assert.ok(await page.isVisible("#tab-start"));
  assert.strictEqual(await page.evaluate(() => daten.laufend), null);
});

test("live-vorausgefuellt", async (page) => {
  await mitBankdruecken(page);
  await page.evaluate(() => { starteTraining([]); uebungHinzufuegen("bankdruecken"); });
  assert.strictEqual(await satzZeilen(page).count(), 2);
  assert.strictEqual(await page.inputValue('#tab-training .satz >> nth=0 >> input[data-feld="wdh"]'), "8");
  assert.strictEqual(await page.inputValue('#tab-training .satz >> nth=0 >> input[data-feld="kg"]'), "60");
  assert.ok((await page.textContent("#training-letzte")).includes("Letztes Mal: 8 × 60\u00a0kg · 8 × 60\u00a0kg"));
});

test("live-neu-ohne-verlauf", async (page) => {
  await startLive(page, ["kniebeugen"]);
  assert.strictEqual(await satzZeilen(page).count(), 3);
  assert.strictEqual(await page.inputValue('#tab-training .satz >> nth=0 >> input[data-feld="wdh"]'), "10");
  assert.ok((await page.textContent("#training-letzte")).includes("Noch nie gemacht"));
});

test("live-koerpergewicht-label", async (page) => {
  await startLive(page, ["dips"]);
  assert.ok((await page.textContent("#tab-training .satz")).includes("+ kg"));
});

test("live-plusminus", async (page) => {
  await mitBankdruecken(page);
  await startLive(page, ["bankdruecken"]);
  const zeile = '#tab-training .satz >> nth=0 >> ';
  await page.click(zeile + 'button[data-feld="kg"][data-delta="2.5"]');
  assert.strictEqual(await page.inputValue(zeile + 'input[data-feld="kg"]'), "62,5");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].kg), 62.5);
  await page.click(zeile + 'button[data-feld="wdh"][data-delta="-1"]');
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].wdh), 7);
  await page.fill(zeile + 'input[data-feld="kg"]', "65,5");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].kg), 65.5);
  await page.fill(zeile + 'input[data-feld="kg"]', "abc");
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].kg), 65.5);
  assert.strictEqual(await page.inputValue(zeile + 'input[data-feld="kg"]'), "abc");
  assert.ok(await page.$eval(zeile + 'input[data-feld="kg"]', (e) => e.classList.contains("ungueltig")));
});

test("live-grenzen", async (page) => {
  await startLive(page, ["kniebeugen"]);
  const r = await page.evaluate(() => {
    aendereWert(0, 0, "kg", -2.5);
    const a = daten.laufend.uebungen[0].saetze[0].kg;
    daten.laufend.uebungen[0].saetze[0].wdh = 1;
    aendereWert(0, 0, "wdh", -1);
    return { kg: a, wdh: daten.laufend.uebungen[0].saetze[0].wdh };
  });
  assert.strictEqual(r.kg, 0);
  assert.strictEqual(r.wdh, 1);
});

test("live-satz-fertig-und-zurueck", async (page) => {
  await startLive(page, ["klimmzuege"]);
  assert.strictEqual(await page.locator(".satz-gross").count(), 1);
  await page.click(".satz-gross");
  assert.ok(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig === true));
  assert.ok(await page.locator("#tab-training .satz.fertig").count() === 1);
  await page.click('#tab-training .satz.fertig [data-aktion="fertig"]');
  assert.ok(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig === false));
});

test("live-satz-plus-minus", async (page) => {
  await mitBankdruecken(page);
  await startLive(page, ["bankdruecken"]);
  await page.evaluate(() => { aendereWert(0, 1, "kg", 5); });
  await page.click('[data-aktion="satz-plus"]');
  assert.strictEqual(await satzZeilen(page).count(), 3);
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[2].kg), 65);
  await page.click('[data-aktion="satz-minus"]');
  assert.strictEqual(await satzZeilen(page).count(), 2);
});

test("live-beenden-leer", async (page) => {
  await startLive(page, ["kniebeugen"]);
  await page.click('#tab-training [data-aktion="beenden"]');
  assert.ok((await page.textContent("#meldung-training")).includes("mindestens"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
  assert.ok(await page.evaluate(() => daten.laufend !== null));
});

test("live-beenden-ok", async (page) => {
  await startLive(page, ["bankdruecken", "kniebeugen"]);
  await page.evaluate(() => {
    aendereWert(0, 0, "kg", 60); aendereWert(0, 1, "kg", 60);
    satzFertig(0, 0); satzFertig(0, 1);
  });
  await page.click('#tab-training [data-aktion="beenden"]');
  const r = await page.evaluate(() => ({ n: daten.trainings.length, t: daten.trainings[0], l: daten.laufend }));
  assert.strictEqual(r.n, 1);
  assert.strictEqual(r.l, null);
  assert.strictEqual(r.t.uebungen.length, 1);
  assert.strictEqual(r.t.uebungen[0].saetze.length, 2);
  assert.strictEqual("fertig" in r.t.uebungen[0].saetze[0], false);
  assert.ok(r.t.ende >= r.t.start);
  assert.ok(/^\d{4}-\d\d-\d\d$/.test(r.t.datum));
  const text = await page.textContent("#training-zusammenfassung");
  assert.ok(text.includes("2 Sätze") && text.includes("1 Übung"), text);
  assert.ok(text.includes("1.200 kg"), text);
  await page.click('[data-aktion="zusammenfassung-ok"]');
  assert.ok(await page.isVisible("#tab-start"));
  assert.ok(await page.isVisible("nav.leiste"));
});

test("live-beenden-ungueltig", async (page) => {
  await startLive(page, ["klimmzuege"]);
  await page.evaluate(() => { satzFertig(0, 0); daten.laufend.uebungen[0].saetze[0].wdh = 500; });
  const r = await page.evaluate(() => beendeTraining());
  assert.ok(r && r.includes("1 bis 200"), String(r));
  assert.ok((await page.textContent("#meldung-training")).includes("1 bis 200"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("live-reload", async (page) => {
  await startLive(page, ["klimmzuege"]);
  await page.click(".satz-gross");
  await page.reload();
  assert.ok(await page.isVisible("#tab-training"));
  assert.strictEqual(await page.locator("#tab-training .satz.fertig").count(), 1);
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), 0);
});

test("live-reload-abbruch", async (page) => {
  await startLive(page, ["kniebeugen"]);
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => d.dismiss());
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.laufend), null);
  assert.ok(await page.isVisible("#tab-start"));
  assert.ok((await page.textContent("#btn-start-training")).includes("Training starten"));
});

test("live-tauschen", async (page) => {
  await startLive(page, ["bankdruecken"]);
  await page.click('[data-aktion="tauschen"]');
  await page.click('#auswahl .auswahl-eintrag[data-id="kniebeugen"]');
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].uebungId), "kniebeugen");
  assert.ok((await page.textContent("#tab-training h2")).includes("Kniebeugen"));
});

test("live-uebung-entfernen", async (page) => {
  await startLive(page, ["bankdruecken", "kniebeugen"]);
  await page.click('[data-aktion="uebung-entfernen"]');
  const r = await page.evaluate(() => ({ n: daten.laufend.uebungen.length, a: daten.laufend.aktiveUebung }));
  assert.strictEqual(r.n, 1);
  assert.strictEqual(r.a, null);
  assert.strictEqual(await page.locator("#tab-training .kachel:not(.kachel-plus)").count(), 1);
});

test("live-kacheln", async (page) => {
  await page.evaluate(() => { starteTraining(["klimmzuege", "dips"]); satzFertig(0, 0); satzFertig(0, 1); satzFertig(0, 2); satzFertig(1, 0); });
  assert.strictEqual(await page.locator("#tab-training .kachel:not(.kachel-plus)").count(), 2);
  assert.ok((await page.textContent("#tab-training .kachel:nth-child(1)")).includes("3/3"));
  assert.ok((await page.textContent("#tab-training .kachel:nth-child(2)")).includes("1/3"));
  assert.ok(await page.$eval("#tab-training .kachel:nth-child(1)", (e) => e.classList.contains("fertig")));
  await page.click("#tab-training .kachel:nth-child(2)");
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), 1);
  await page.click('[data-aktion="uebersicht"]');
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), null);
  await page.click('[data-aktion="uebung-neu"]');
  await page.click('#auswahl .auswahl-eintrag[data-id="latzug"]');
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), 2);
});

test("live-dauer", async (page) => {
  await page.clock.install();
  await page.reload();
  await page.evaluate(() => starteTraining(["kniebeugen"]));
  assert.ok(/^00:0\d$/.test(await page.textContent("#training-dauer")));
  await page.clock.runFor(65000);
  assert.ok(/^01:0\d$/.test(await page.textContent("#training-dauer")), await page.textContent("#training-dauer"));
});

test("timer", async (page) => {
  await page.clock.install();
  await page.reload();
  await startLive(page, ["kniebeugen"]);
  assert.ok((await page.textContent("#timer-leiste")).includes("Pause starten"));
  assert.ok((await page.textContent("#timer-leiste")).includes("1:30"));
  await page.click('#timer-leiste [data-aktion="timer-start"]');
  assert.ok(/^1:(30|29)$/.test((await page.textContent("#timer-zeit")).trim()), await page.textContent("#timer-zeit"));
  await page.clock.runFor(10000);
  const t1 = (await page.textContent("#timer-zeit")).trim();
  assert.ok(/^1:(2[01]|19|18)$/.test(t1), t1);
  await page.click('#timer-leiste [data-aktion="timer-plus"]');
  const t2 = (await page.textContent("#timer-zeit")).trim();
  assert.ok(/^1:(3[3-6])$/.test(t2), t2);
  await page.click('#timer-leiste [data-aktion="timer-minus"]');
  await page.click('#timer-leiste [data-aktion="timer-minus"]');
  await page.clock.runFor(60000);
  assert.ok(await page.$eval("#timer-leiste", (e) => e.classList.contains("laeuft")));
  await page.clock.runFor(30000);
  assert.ok(await page.$eval("#timer-leiste", (e) => e.classList.contains("vorbei")));
  assert.ok((await page.textContent("#timer-leiste")).includes("Pause vorbei"));
  await page.click('#timer-leiste [data-aktion="timer-stopp"]');
  assert.ok((await page.textContent("#timer-leiste")).includes("Pause starten"));
});

test("timer-minus-nicht-unter-null", async (page) => {
  await startLive(page, ["kniebeugen"]);
  await page.evaluate(() => { starteTimer(); aendereTimer(-500); });
  assert.ok(await page.$eval("#timer-leiste", (e) => e.classList.contains("vorbei")));
  await page.evaluate(() => { stoppeTimer(); aendereTimer(-15); });
  assert.ok((await page.textContent("#timer-leiste")).includes("Pause starten"));
});

test("live-namen-escaped", async (page) => {
  await page.evaluate(() => {
    daten.eigeneUebungen.push({ id: "x1", name: "<b>Böse</b>", haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false });
    starteTraining(["x1"]);
  });
  assert.strictEqual(await page.locator("#tab-training .kachel b").count(), 0);
  assert.ok((await page.textContent("#tab-training .kachel")).includes("<b>Böse</b>"));
});

test("live-zahnrad-versteckt", async (page) => {
  await page.evaluate(() => starteTraining(["kniebeugen"]));
  assert.ok(!(await page.isVisible("#btn-einstellungen")));
  await page.click('#tab-training [data-aktion="abbrechen"]');
  assert.ok(await page.isVisible("#btn-einstellungen"));
});

test("live-start-ueberschreibt-nicht", async (page) => {
  await page.evaluate(() => { starteTraining(["klimmzuege"]); satzFertig(0, 0); zeigeTab("start"); });
  assert.ok((await page.textContent("#btn-start-training")).includes("fortsetzen"));
  const vorher = await page.evaluate(() => JSON.stringify(daten.laufend));
  await page.click("#btn-start-training");
  assert.ok(await page.isVisible("#tab-training"));
  assert.strictEqual(await page.evaluate(() => JSON.stringify(daten.laufend)), vorher);
  await page.evaluate(() => { zeigeTab("start"); starteTraining([]); });
  assert.strictEqual(await page.evaluate(() => JSON.stringify(JSON.parse(localStorage.gymlog_daten).laufend)), vorher);
  assert.strictEqual(await page.evaluate(() => daten.laufend.uebungen[0].saetze[0].fertig), true);
});

test("start-knopf-text", async (page) => {
  assert.ok((await page.textContent("#btn-start-training")).includes("starten"));
});

// ---------- Task 5: Log und Editor ----------
// Legt Trainings direkt in daten ab und zeigt den Log
async function logMit(page, trainings) {
  await page.evaluate((ts) => { daten.trainings = ts; speichereDaten(); zeigeTab("log"); }, trainings);
}
// Öffnet den Editor über den Start-Knopf und fügt eine Übung per Auswahl hinzu
async function editorMitUebung(page, id) {
  await page.click("#btn-nachtragen");
  await page.click('#tab-editor [data-aktion="uebung-neu"]');
  await page.click('#auswahl .auswahl-eintrag[data-id="' + id + '"]');
}

test("pflicht-reload", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  const zeile = "#tab-editor .editor-satz >> nth=0 >> ";
  await page.fill(zeile + 'input[data-feld="wdh"]', "10");
  await page.fill(zeile + 'input[data-feld="kg"]', "60");
  for (const n of [1, 2]) await page.fill("#tab-editor .editor-satz >> nth=" + n + ' >> input[data-feld="kg"]', "60");
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.ok((await page.textContent("#tab-log")).includes("Training gespeichert"));
  await page.reload();
  await page.click('nav.leiste button[data-tab="log"]');
  const text = await page.textContent("#tab-log");
  assert.ok(text.includes("Bankdrücken"), text);
  assert.ok(text.includes("10 × 60\u00a0kg"), text);
});

test("editor-fehler", async (page) => {
  await page.click("#btn-nachtragen");
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.ok((await page.textContent("#meldung-editor")).includes("mindestens eine Übung"));
  await page.click('#tab-editor [data-aktion="uebung-neu"]');
  await page.click('#auswahl .auswahl-eintrag[data-id="bankdruecken"]');
  await page.fill('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]', "-5");
  assert.ok(await page.$eval('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]', (e) => e.classList.contains("ungueltig")));
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.ok((await page.textContent("#meldung-editor")).includes("rot markierten"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("editor-zukunft", async (page) => {
  await editorMitUebung(page, "dips");
  await page.fill("#editor-datum", "2999-01-01");
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.ok((await page.textContent("#meldung-editor")).includes("nicht in der Zukunft"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("editor-datum-standard-heute", async (page) => {
  await page.click("#btn-nachtragen");
  const r = await page.evaluate(() => [document.getElementById("editor-datum").value, datumText(new Date())]);
  assert.strictEqual(r[0], r[1]);
});

test("editor-satz-plus-minus-fokus", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  assert.strictEqual(await page.locator("#tab-editor .editor-satz").count(), 3);
  await page.click('#tab-editor [data-aktion="satz-plus"]');
  assert.strictEqual(await page.locator("#tab-editor .editor-satz").count(), 4);
  await page.click('#tab-editor .editor-satz >> nth=3 >> [data-aktion="satz-entfernen"]');
  assert.strictEqual(await page.locator("#tab-editor .editor-satz").count(), 3);
  // Tippen zeichnet nicht neu: das Feld behält den Fokus
  await page.click('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]');
  await page.keyboard.type("12");
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.feld), "kg");
  await page.click('#tab-editor .editor-satz >> nth=0 >> button[data-feld="kg"][data-delta="2.5"]');
  assert.strictEqual(await page.evaluate(() => editorTraining.uebungen[0].saetze[0].kg), 14.5);
});

test("bearbeiten", async (page) => {
  await logMit(page, [trainingBeispiel({ start: 1000, ende: 61000 })]);
  await page.click('#tab-log [data-aktion="bearbeiten"]');
  await page.fill('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]', "65");
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  const text = await page.textContent("#tab-log");
  assert.ok(text.includes("8 × 65\u00a0kg"), text);
  const r = await page.evaluate(() => ({ n: daten.trainings.length, id: daten.trainings[0].id, start: daten.trainings[0].start, ende: daten.trainings[0].ende }));
  assert.deepStrictEqual(r, { n: 1, id: "t1", start: 1000, ende: 61000 });
});

test("loeschen", async (page) => {
  await logMit(page, [trainingBeispiel()]);
  await page.click('#tab-log [data-aktion="loeschen"]');
  assert.ok((await page.textContent("#tab-log")).includes("Noch keine Trainings"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

test("loeschen-laufendes-unberuehrt", async (page) => {
  await logMit(page, [trainingBeispiel()]);
  await page.evaluate(() => { starteTraining([]); zeigeTab("log"); });
  await page.click('#tab-log [data-aktion="loeschen"]');
  assert.notStrictEqual(await page.evaluate(() => daten.laufend), null);
});

test("log-leer", async (page) => {
  await page.click('nav.leiste button[data-tab="log"]');
  assert.ok((await page.textContent("#tab-log")).includes("Noch keine Trainings gespeichert."));
  await page.click('#tab-log [data-aktion="nachtragen"] >> nth=0');
  assert.ok(await page.$eval("#tab-editor", (e) => e.classList.contains("sichtbar")));
});

test("log-sortierung", async (page) => {
  await logMit(page, [trainingBeispiel({ id: "t1", datum: "2026-12-01" }), trainingBeispiel({ id: "t2", datum: "2026-12-10" })]);
  const koepfe = await page.$$eval("#tab-log .log-datum", (l) => l.map((e) => e.textContent));
  assert.ok(koepfe[0].includes("10.12.2026"), koepfe[0]);
  assert.ok(koepfe[1].includes("01.12.2026"), koepfe[1]);
});

test("log-kopf-dauer-volumen", async (page) => {
  await logMit(page, [{ id: "t1", datum: "2026-12-16", start: 0, ende: 52 * 60000,
    uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 62.5 }, { wdh: 8, kg: 60 }] }] }]);
  const text = await page.textContent("#tab-log");
  assert.ok(text.includes("Mi.,\u00a016.12.2026 · 52 min"), text);
  assert.ok(text.includes("8 × 62,5\u00a0kg"), text);
  assert.ok(text.includes("Volumen 980\u00a0kg"), text);
});

test("editor-koerpergewicht-chip", async (page) => {
  await logMit(page, [{ id: "t1", datum: "2026-12-16", uebungen: [{ uebungId: "dips", saetze: [{ wdh: 10, kg: 10 }, { wdh: 10, kg: 0 }] }] }]);
  const text = await page.textContent("#tab-log");
  assert.ok(text.includes("10 × +10\u00a0kg"), text);
  assert.ok(text.includes("10 × Körpergewicht"), text);
  assert.ok(!text.includes(" ·  "), text);
});

test("editor-abbrechen", async (page) => {
  await logMit(page, [trainingBeispiel()]);
  await page.click('#tab-log [data-aktion="bearbeiten"]');
  await page.fill('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]', "99");
  await page.click('#tab-editor [data-aktion="editor-abbrechen"]');
  assert.strictEqual(await page.evaluate(() => daten.trainings[0].uebungen[0].saetze[0].kg), 60);
  assert.ok(await page.$eval("#tab-log", (e) => e.classList.contains("sichtbar")));
});

test("editor-leiste-versteckt-und-breite", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  assert.strictEqual(await page.isVisible("nav.leiste"), false);
  const r = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  assert.ok(r, "horizontaler Überlauf");
});

test("editor-namen-escaped", async (page) => {
  await page.evaluate(() => { UEBUNGEN.push({ id: "x1", name: "<b>X</b>", haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false }); });
  await editorMitUebung(page, "x1");
  assert.strictEqual(await page.locator("#tab-editor b").count(), 0);
});

// ---------- Abschlussprüfung: Korrekturen ----------
// Lädt die Seite mit diesem gespeicherten laufend-Wert neu
async function mitLaufend(page, laufend) {
  await page.evaluate((l) => { const d = standardDaten(); d.laufend = l; localStorage.gymlog_daten = JSON.stringify(d); }, laufend);
  await page.reload();
}

test("start-kaputtes-laufend", async (page) => {
  await mitLaufend(page, {});
  assert.ok(await page.isVisible("nav.leiste"));
  assert.ok(await page.isVisible("#tab-start"));
  assert.strictEqual(await page.evaluate(() => daten.laufend), null);
  await page.click('nav.leiste button[data-tab="log"]');
  assert.ok(await page.isVisible("#tab-log"));
});

test("start-aktive-uebung-ausserhalb", async (page) => {
  await mitLaufend(page, { id: "t9", datum: "2026-12-16", start: Date.now(), aktiveUebung: 99, uebungen: [{ uebungId: "kniebeugen", saetze: [{ wdh: 10, kg: 0, fertig: false }] }] });
  assert.ok(await page.isVisible("#tab-training .kacheln"));
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), null);
});

test("editor-leere-und-falsche-felder", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  const zeile = "#tab-editor .editor-satz >> nth=0 >> ";
  await page.fill(zeile + 'input[data-feld="kg"]', "");
  await page.fill(zeile + 'input[data-feld="wdh"]', "abc");
  assert.ok(await page.$eval(zeile + 'input[data-feld="kg"]', (e) => e.classList.contains("ungueltig")));
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.ok((await page.textContent("#meldung-editor")).includes("rot markierten Felder"));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
  assert.ok(await page.isVisible("#tab-editor"));
});

test("live-beenden-warnung", async (page) => {
  await startLive(page, ["klimmzuege"]);
  await page.click(".satz-gross");
  const texte = [];
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => { texte.push(d.message()); d.dismiss(); });
  await page.click('[data-aktion="beenden"]');
  assert.deepStrictEqual(texte, ["2 Sätze sind nicht abgehakt und werden nicht gespeichert. Trotzdem beenden?"]);
  assert.ok(await page.evaluate(() => daten.laufend !== null && daten.trainings.length === 0));
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => d.accept());
  await page.click('[data-aktion="beenden"]');
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1);
});

test("live-beenden-warnung-ein-satz", async (page) => {
  await startLive(page, ["klimmzuege"]);
  await page.evaluate(() => { satzEntfernen(0); satzEntfernen(0); satzFertig(0, 0); satzHinzufuegen(0); });
  const texte = [];
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => { texte.push(d.message()); d.dismiss(); });
  await page.click('[data-aktion="beenden"]');
  assert.deepStrictEqual(texte, ["1 Satz ist nicht abgehakt und wird nicht gespeichert. Trotzdem beenden?"]);
});

test("live-beenden-ohne-warnung", async (page) => {
  await startLive(page, ["klimmzuege"]);
  await page.evaluate(() => { for (let i = 0; i < 3; i++) satzFertig(0, i); });
  let dialoge = 0;
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => { dialoge++; d.accept(); });
  await page.click('[data-aktion="beenden"]');
  assert.strictEqual(dialoge, 0);
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1);
});

test("stepper-rot-bleibt", async (page) => {
  await startLive(page, ["kniebeugen"]);
  await page.evaluate(() => { daten.laufend.uebungen[0].saetze[0].kg = 5000; zeigeTraining(); });
  assert.ok(await page.$eval('#tab-training .satz >> nth=0 >> input[data-feld="kg"]', (e) => e.classList.contains("ungueltig")));
});

test("editor-komma-anzeige", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  const zeile = "#tab-editor .editor-satz >> nth=0 >> ";
  await page.fill(zeile + 'input[data-feld="kg"]', "8,5");
  await page.click(zeile + 'button[data-feld="kg"][data-delta="2.5"]');
  assert.strictEqual(await page.inputValue(zeile + 'input[data-feld="kg"]'), "11");
  await page.click(zeile + 'button[data-feld="kg"][data-delta="2.5"]');
  assert.strictEqual(await page.inputValue(zeile + 'input[data-feld="kg"]'), "13,5");
});

test("kachel-haken", async (page) => {
  await page.evaluate(() => { starteTraining(["klimmzuege"]); satzFertig(0, 0); });
  // ein gefüllter und zwei leere Punkte
  assert.strictEqual(await page.locator("#tab-training .kachel-kreise .punkt").count(), 3);
  assert.strictEqual(await page.locator("#tab-training .kachel-kreise .punkt.fertig").count(), 1);
});

test("satztext-koerpergewicht-gleich", async (page) => {
  await logMit(page, [{ id: "t1", datum: "2026-12-10", uebungen: [{ uebungId: "dips", saetze: [{ wdh: 10, kg: 0 }, { wdh: 8, kg: 10 }] }] }]);
  const log = await page.textContent("#tab-log");
  await startLive(page, ["dips"]);
  const letzte = await page.textContent("#training-letzte");
  assert.ok(log.includes("10 × Körpergewicht") && log.includes("8 × +10\u00a0kg"), log);
  assert.ok(letzte.includes("10 × Körpergewicht · 8 × +10\u00a0kg"), letzte);
});

test("editor-datum-ohne-input-ereignis", async (page) => {
  await editorMitUebung(page, "dips");
  await page.evaluate(() => { document.getElementById("editor-datum").value = "2026-12-01"; });
  await page.fill('#tab-editor .editor-satz >> nth=0 >> input[data-feld="kg"]', "50");
  await page.click('#tab-editor [data-aktion="editor-speichern"]');
  assert.strictEqual(await page.evaluate(() => daten.trainings[0].datum), "2026-12-01");
});

test("editor-satz-plus-kopiert-letzten", async (page) => {
  await editorMitUebung(page, "bankdruecken");
  await page.fill('#tab-editor .editor-satz >> nth=2 >> input[data-feld="kg"]', "42");
  await page.click('#tab-editor [data-aktion="satz-plus"]');
  assert.strictEqual(await page.inputValue('#tab-editor .editor-satz >> nth=3 >> input[data-feld="kg"]'), "42");
});

test("muskeln-alle-bekannt", async (page) => {
  const unbekannt = await page.evaluate(() => UEBUNGEN.filter(u => u.haupt.concat(u.hilfs).some(m => !MUSKELN.includes(m))).map(u => u.id));
  assert.deepStrictEqual(unbekannt, []);
});

test("buttons-touch-action", async (page) => {
  assert.strictEqual(await page.$eval("#btn-start-training", (e) => getComputedStyle(e).touchAction), "manipulation");
});

test("katalog-gross-und-sauber", async (page) => {
  const r = await page.evaluate(() => {
    const vergeben = {};   // Name (deutsch oder englisch, klein) und die Übungen, die ihn tragen
    UEBUNGEN.forEach((u) => new Set(suchNamen(u)).forEach((n) => { (vergeben[n] = vergeben[n] || []).push(u.id); }));
    return {
      n: UEBUNGEN.length,
      doppelteNamen: Object.entries(vergeben).filter((e) => e[1].length > 1),
      zuLang: UEBUNGEN.filter((u) => u.name.length > 40 || EN[u.name].length > 40).map((u) => u.id),
      geraetFalsch: UEBUNGEN.filter((u) => !GERAETE.includes(u.geraet)).map((u) => u.id),
      ohneHaupt: UEBUNGEN.filter((u) => u.haupt.length === 0).map((u) => u.id),
      muskelDoppelt: UEBUNGEN.filter((u) => new Set(u.haupt.concat(u.hilfs)).size !== u.haupt.length + u.hilfs.length).map((u) => u.id),
      kgFalsch: UEBUNGEN.filter((u) => u.koerpergewicht !== (u.geraet === "Körpergewicht")).map((u) => u.id),
      wenigJeMuskel: MUSKELN.filter((m) => UEBUNGEN.filter((u) => u.haupt.includes(m)).length < 5)
    };
  });
  assert.ok(r.n >= 200, "nur " + r.n);
  delete r.n;
  Object.entries(r).forEach(([was, liste]) => assert.deepStrictEqual(liste, [], was));
});

laufeTests();

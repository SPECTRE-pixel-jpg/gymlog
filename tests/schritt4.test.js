// Tests für Schritt 4: Splits (Logik, Vorlagen, Tab, Editor, Startseite, Muskeln-Zeitraum).
// Aufruf: node tests/schritt4.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Legt einen Split mit Tagen [[name, [uebungIds]], ...] an und gibt ihn zurück
async function legeSplit(page, name, tage, aktiv) {
  return page.evaluate(([n, t, a]) => {
    const split = { id: "s" + (daten.splits.length + 1), name: n, tage: t.map(([tn, ue], i) => ({ id: "d" + (daten.splits.length + 1) + "-" + i, name: tn, uebungen: ue })) };
    daten.splits.push(split);
    if (a) daten.aktiverSplitId = split.id;
    speichereDaten();
    return split;
  }, [name, tage, aktiv !== false]);
}
// Legt ein Training an (splitId/tagId optional)
async function legeTraining(page, id, datum, splitId, tagId) {
  await page.evaluate(([i, d, s, t]) => {
    const tr = { id: i, datum: d, start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] };
    if (s) { tr.splitId = s; tr.tagId = t; }
    daten.trainings.push(tr);
    speichereDaten();
  }, [id, datum, splitId || null, tagId || null]);
}
const PPL = [["Push", ["bankdruecken", "seitheben"]], ["Pull", ["klimmzuege", "rudern"]], ["Beine", ["kniebeugen", "beinpresse"]]];
const naechster = (page) => page.evaluate(() => { const t = naechsterTag(); return t ? t.name : null; });
const ueberlaeuft = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);

// ===== Logik =====

test("vorlagen-ids-gueltig", async (page) => {
  const r = await page.evaluate(() => {
    const fehlt = [];
    SPLIT_VORLAGEN.forEach((v) => v.tage.forEach((t) => t.uebungen.forEach((id) => { if (!findeUebung(id)) fehlt.push(v.name + "/" + t.name + "/" + id); })));
    return { fehlt, namen: SPLIT_VORLAGEN.map((v) => v.name), tage: SPLIT_VORLAGEN.map((v) => v.tage.length) };
  });
  assert.deepStrictEqual(r.fehlt, []);
  assert.deepStrictEqual(r.namen, ["PPL", "Anterior/Posterior", "Torso/Limbs", "Arnold-Split", "Bro-Split", "Upper/Lower"]);
  assert.deepStrictEqual(r.tage, [3, 2, 2, 3, 5, 2]);
});

test("vorlage-kopie-unabhaengig", async (page) => {
  const r = await page.evaluate(() => {
    const a = vorlageUebernehmen(0);
    const b = vorlageUebernehmen(0);
    a.tage[0].uebungen.push("dips");
    a.tage[0].name = "X";
    return {
      anzahl: daten.splits.length,
      gleicheIds: a.id === b.id || a.tage[0].id === b.tage[0].id,
      bTag: b.tage[0].name, bAnz: b.tage[0].uebungen.length,
      konstante: SPLIT_VORLAGEN[0].tage[0].name, konstanteAnz: SPLIT_VORLAGEN[0].tage[0].uebungen.length,
      gespeichert: JSON.parse(localStorage.getItem("gymlog_daten")).splits.length
    };
  });
  assert.strictEqual(r.anzahl, 2);
  assert.strictEqual(r.gespeichert, 2);
  assert.strictEqual(r.gleicheIds, false);
  assert.strictEqual(r.bTag, "Push");
  assert.strictEqual(r.bAnz, 6);
  assert.strictEqual(r.konstante, "Push");
  assert.strictEqual(r.konstanteAnz, 6);
});

test("split-pruefung", async (page) => {
  const r = await page.evaluate(() => {
    const tag = (n, u) => ({ id: "d" + n, name: n, uebungen: u });
    return [
      pruefeSplit({ name: "  ", tage: [tag("A", ["bankdruecken"])] }),
      pruefeSplit({ name: "X", tage: [] }),
      pruefeSplit({ name: "X", tage: [tag(" ", ["bankdruecken"])] }),
      pruefeSplit({ name: "X", tage: [tag("A", ["bankdruecken"]), tag("Beine", [])] }),
      pruefeSplit({ name: "X", tage: [tag("A", ["bankdruecken"])] })
    ];
  });
  assert.deepStrictEqual(r, [
    "Bitte gib dem Split einen Namen.",
    "Ein Split braucht mindestens einen Tag.",
    "Bitte gib jedem Tag einen Namen.",
    "Der Tag „Beine“ hat noch keine Übungen.",
    null
  ]);
});

test("naechster-tag", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  assert.strictEqual(await naechster(page), "Push");
  await legeTraining(page, "t1", "2026-12-10", s.id, s.tage[0].id);
  assert.strictEqual(await naechster(page), "Pull");
  await legeTraining(page, "t2", "2026-12-11", s.id, s.tage[1].id);
  await legeTraining(page, "t3", "2026-12-12", s.id, s.tage[2].id);
  assert.strictEqual(await naechster(page), "Push");
  // Gleichstand beim Datum: größere id gewinnt
  await legeTraining(page, "t4", "2026-12-12", s.id, s.tage[0].id);
  assert.strictEqual(await naechster(page), "Pull");
  // nachgetragenes Training ohne splitId ändert nichts (auch nicht, wenn es das neueste ist)
  await legeTraining(page, "t9", "2026-12-15");
  assert.strictEqual(await naechster(page), "Pull");
});

test("naechster-tag-geloeschter-tag", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  await legeTraining(page, "t1", "2026-12-10", s.id, s.tage[0].id);
  await legeTraining(page, "t2", "2026-12-11", s.id, s.tage[1].id);
  // der zuletzt trainierte Tag (Pull) wird aus dem Split entfernt: es zählt das neueste Training mit vorhandenem Tag
  await page.evaluate(() => { daten.splits[0].tage.splice(1, 1); speichereDaten(); });
  assert.strictEqual(await naechster(page), "Beine");
  // alle trainierten Tage weg: erster Tag
  await page.evaluate(() => { daten.splits[0].tage.splice(0, 1); speichereDaten(); });
  assert.strictEqual(await naechster(page), "Beine");
  await page.evaluate(() => { daten.splits[0].tage = []; speichereDaten(); });
  assert.strictEqual(await naechster(page), null);
  await page.evaluate(() => zeigeStart());
  assert.ok((await page.textContent("#tab-start")).includes("Noch kein Split aktiv") || (await page.textContent("#tab-start")).includes("keine Tage"));
});

test("aktiver-split-geloescht", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  await legeTraining(page, "t1", "2026-12-10", s.id, s.tage[0].id);
  await page.evaluate(() => { daten.splits = []; speichereDaten(); });   // aktiverSplitId zeigt ins Leere
  assert.strictEqual(await page.evaluate(() => aktiverSplit()), null);
  assert.strictEqual(await naechster(page), null);
  assert.strictEqual(await page.evaluate(() => zeitraumSplitDurchlauf()), null);
  await page.evaluate(() => zeigeStart());
  assert.ok((await page.textContent("#tab-start")).includes("Noch kein Split aktiv"));
  await page.evaluate(() => zeigeSplits());
  await page.evaluate(() => { muskelZeitraum = "split"; zeigeMuskeln(); });
  assert.strictEqual(await page.locator('#tab-muskeln [data-zeitraum="split"]').count(), 0);
});

test("fehlende-uebung-im-split", async (page) => {
  await legeSplit(page, "Test", [["Tag", ["bankdruecken", "gibt-es-nicht", "kniebeugen"]]]);
  await page.evaluate(() => { const s = daten.splits[0]; starteSplitTag(s.id, s.tage[0].id); });
  const r = await page.evaluate(() => daten.laufend.uebungen.map((u) => u.uebungId));
  assert.deepStrictEqual(r, ["bankdruecken", "kniebeugen"]);
  assert.strictEqual(await page.locator("#tab-training .kachel:not(.kachel-plus)").count(), 2);
  // auch im Editor und in der Startseite kein Fehler (pageerror wird vom Harness geprüft)
  await page.evaluate(() => { daten.laufend = null; zeigeStart(); oeffneSplitEditor(daten.splits[0].id); });
  assert.ok(await page.isVisible("#tab-splitedit"));
});

test("eigene-uebung-in-split-nicht-loeschbar", async (page) => {
  await page.evaluate(() => speichereEigeneUebung({ id: "eigen-1", name: "Meine", geraet: "Kabel", haupt: ["Waden"], hilfs: [], koerpergewicht: false, eigen: true }));
  await legeSplit(page, "S", [["Tag", ["eigen-1"]]]);
  const text = "Diese Übung wird in Trainings oder Splits verwendet und kann nicht gelöscht werden.";
  assert.strictEqual(await page.evaluate(() => loescheEigeneUebung("eigen-1")), text);
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 1);
  await page.evaluate(() => { daten.splits = []; });
  assert.strictEqual(await page.evaluate(() => loescheEigeneUebung("eigen-1")), null);
});

test("split-unveraendert-nach-training", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  await page.evaluate(([sid, tid]) => starteSplitTag(sid, tid), [s.id, s.tage[0].id]);
  await page.evaluate(() => {
    uebungEntfernen(1);                    // seitheben raus
    daten.laufend.uebungen[0].saetze[0].kg = 60;   // 0 kg gilt bei Bankdrücken nicht (seit v0.4)
    daten.laufend.uebungen[0].saetze[0].fertig = true;
    beendeTraining();
  });
  const r = await page.evaluate(() => ({
    split: daten.splits[0].tage[0].uebungen, t: daten.trainings[0], laufend: daten.laufend,
    tage: daten.trainings[0].uebungen.map((u) => u.uebungId)
  }));
  assert.deepStrictEqual(r.split, ["bankdruecken", "seitheben"]);
  assert.strictEqual(r.t.splitId, s.id);
  assert.strictEqual(r.t.tagId, s.tage[0].id);
  assert.deepStrictEqual(r.tage, ["bankdruecken"]);
  assert.strictEqual(r.laufend, null);
  assert.strictEqual(await naechster(page), "Pull");
});

test("split-loeschen", async (page) => {
  await legeSplit(page, "A", PPL, true);
  await legeSplit(page, "B", PPL, false);
  await page.evaluate(() => zeigeTab("splits"));
  let dialog = null;
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => { dialog = d.message(); d.accept(); });
  // B (nicht aktiv) löschen: A bleibt aktiv
  await page.click('#tab-splits [data-aktion="loeschen"][data-id="s2"]');
  assert.strictEqual(dialog, "Split „B“ löschen?");
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId), "s1");
  assert.strictEqual(await page.evaluate(() => daten.splits.length), 1);
  // A (aktiv) löschen
  await page.click('#tab-splits [data-aktion="loeschen"][data-id="s1"]');
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId), null);
  assert.strictEqual(await page.evaluate(() => daten.splits.length), 0);
});

test("split-loeschen-abbrechen", async (page) => {
  await legeSplit(page, "A", PPL, true);
  await page.evaluate(() => zeigeTab("splits"));
  page.removeAllListeners("dialog");
  page.on("dialog", (d) => d.dismiss());
  await page.click('#tab-splits [data-aktion="loeschen"]');
  assert.strictEqual(await page.evaluate(() => daten.splits.length), 1);
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId), "s1");
});

test("zeitraum-split-durchlauf", async (page) => {
  assert.strictEqual(await page.evaluate(() => zeitraumSplitDurchlauf()), null);
  const s = await legeSplit(page, "PPL", PPL);
  assert.strictEqual(await page.evaluate(() => zeitraumSplitDurchlauf()), null);   // noch keine Trainings
  await legeTraining(page, "t0", "2026-12-01", s.id, s.tage[0].id);
  await legeTraining(page, "t1", "2026-12-08", s.id, s.tage[0].id);
  await legeTraining(page, "t2", "2026-12-10", s.id, s.tage[1].id);
  await legeTraining(page, "t3", "2026-12-12", s.id, s.tage[2].id);
  await legeTraining(page, "tx", "2026-12-13");   // ohne Split: zählt nicht mit
  const z = await page.evaluate(() => zeitraumSplitDurchlauf());
  assert.deepStrictEqual(z, { von: "2026-12-08", bis: "2026-12-12", titel: "Letzter Durchlauf · PPL", splitId: s.id });
});

// ===== Oberfläche =====

test("platzhalter-weg", async (page) => {
  await page.click('nav.leiste button[data-tab="splits"]');
  assert.ok(!(await page.textContent("#tab-splits")).includes("kommt in"));
  assert.ok((await page.textContent("#tab-splits")).includes("Vorlagen"));
});

test("splits-tab-ui", async (page) => {
  await legeSplit(page, "Mein Split", PPL);
  await page.click('nav.leiste button[data-tab="splits"]');
  const text = await page.textContent("#tab-splits");
  assert.ok(text.includes("Mein Split") && text.includes("3 Tage") && text.includes("aktiv"));
  assert.strictEqual(await page.locator("#tab-splits .vorlage-karte").count(), 6);
  assert.strictEqual(await page.locator('#tab-splits [data-aktion="split-neu"]').count(), 1);
  // Vorlage übernehmen: Kopie, bleibt inaktiv weil schon ein Split aktiv ist, Editor öffnet
  await page.click('#tab-splits [data-aktion="vorlage"][data-index="1"]');
  assert.ok(await page.isVisible("#tab-splitedit"));
  assert.strictEqual(await page.inputValue("#splitedit-name"), "Anterior/Posterior");
  assert.strictEqual(await page.evaluate(() => daten.splits.length), 2);
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId), "s1");
  await page.click('[data-aktion="splitedit-abbrechen"]');
  // "Aktiv setzen"
  await page.click('#tab-splits [data-aktion="aktiv"]');
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId === daten.splits[1].id), true);
});

test("vorlage-setzt-ersten-split-aktiv", async (page) => {
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('#tab-splits [data-aktion="vorlage"][data-index="0"]');
  assert.strictEqual(await page.evaluate(() => daten.aktiverSplitId === daten.splits[0].id), true);
  assert.ok(await page.isVisible("#tab-splitedit"));
});

test("start-heute-dran-ui", async (page) => {
  await legeSplit(page, "PPL", PPL);
  await page.evaluate(() => zeigeStart());
  const text = await page.textContent("#tab-start");
  assert.ok(text.includes("Heute dran") && text.includes("Push") && text.includes("PPL"));
  assert.ok(!text.includes("Bankdrücken") && !text.includes("Seitheben"), "ohne Übungstext (Wunsch vom 23.12.2026)");
  assert.ok((await page.textContent("#btn-tag-starten")).includes("Push starten"));
  await page.click("#btn-tag-starten");
  assert.ok(await page.isVisible("#tab-training"));
  assert.strictEqual(await page.locator("#tab-training .kachel:not(.kachel-plus)").count(), 2);
  assert.ok((await page.textContent("#tab-training .t-kopf")).toLowerCase().includes("push"));
  const l = await page.evaluate(() => ({ s: daten.laufend.splitId, t: daten.laufend.tagId }));
  assert.deepStrictEqual(l, { s: "s1", t: "d1-0" });
});

test("start-anderer-tag-und-frei", async (page) => {
  await legeSplit(page, "PPL", PPL);
  await page.evaluate(() => zeigeStart());
  await page.click('#tab-start [data-aktion="anderer-tag"]');
  assert.strictEqual(await page.locator('#tab-start .tag-wahl [data-aktion="tag-starten"]').count(), 3);
  await page.click('#tab-start .tag-wahl [data-tag="d1-2"]');
  assert.deepStrictEqual(await page.evaluate(() => daten.laufend.uebungen.map((u) => u.uebungId)), ["kniebeugen", "beinpresse"]);
  // freies Training: kein Split, Kopfzeile "Freies Training"
  await page.evaluate(() => { brecheTrainingAb(); });
  await page.click("#btn-start-training");
  assert.strictEqual(await page.evaluate(() => daten.laufend.splitId === undefined), true);
  assert.ok((await page.textContent("#tab-training .t-kopf")).includes("Freies Training"));
});

test("start-ohne-split", async (page) => {
  const text = await page.textContent("#tab-start");
  assert.ok(text.includes("Noch kein Split aktiv"));
  await page.click('#tab-start [data-aktion="split-waehlen"]');
  assert.ok(await page.isVisible("#tab-splits"));
  await page.click('nav.leiste button[data-tab="start"]');
  await page.click("#btn-start-training");
  assert.ok(await page.isVisible("#tab-training"));
});

test("start-laufend-vorrang", async (page) => {
  await legeSplit(page, "PPL", PPL);
  await page.evaluate(() => { starteTraining(["bankdruecken"]); zeigeTab("start"); });
  assert.ok((await page.textContent("#btn-start-training")).includes("fortsetzen"));
  assert.strictEqual(await page.locator("#btn-tag-starten").count(), 0);
});

test("split-editor-ui", async (page) => {
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('#tab-splits [data-aktion="split-neu"]');
  assert.ok(await page.isVisible("#tab-splitedit"));
  assert.ok(!(await page.isVisible("nav.leiste")));
  // Fehler: leerer Name
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.strictEqual(await page.textContent("#meldung-splitedit"), "Bitte gib dem Split einen Namen.");
  await page.fill("#splitedit-name", "Mein Plan");
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.strictEqual(await page.textContent("#meldung-splitedit"), "Ein Split braucht mindestens einen Tag.");
  // zwei Tage anlegen
  await page.click('[data-aktion="tag-neu"]');
  await page.click('[data-aktion="tag-neu"]');
  await page.fill('#splitedit-liste input[data-tag="0"]', "Oben");
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.strictEqual(await page.textContent("#meldung-splitedit"), "Bitte gib jedem Tag einen Namen.");
  await page.fill('#splitedit-liste input[data-tag="1"]', "Unten");
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.strictEqual(await page.textContent("#meldung-splitedit"), "Der Tag „Oben“ hat noch keine Übungen.");
  // Übungen hinzufügen über die Übungsauswahl
  await page.click('#splitedit-liste [data-aktion="ue-neu"][data-tag="0"]');
  await page.click('#auswahl-liste .auswahl-eintrag[data-id="bankdruecken"]');
  await page.click('#splitedit-liste [data-aktion="ue-neu"][data-tag="0"]');
  await page.click('#auswahl-liste .auswahl-eintrag[data-id="seitheben"]');
  await page.click('#splitedit-liste [data-aktion="ue-neu"][data-tag="1"]');
  await page.click('#auswahl-liste .auswahl-eintrag[data-id="kniebeugen"]');
  // Reihenfolge ändern: seitheben nach oben
  await page.click('#splitedit-liste [data-aktion="ue-hoch"][data-tag="0"][data-ue="1"]');
  // Übung löschen und wieder hinzufügen geht auch
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.ok(await page.isVisible("#tab-splits"));
  const s = await page.evaluate(() => daten.splits[0]);
  assert.strictEqual(s.name, "Mein Plan");
  assert.deepStrictEqual(s.tage.map((t) => [t.name, t.uebungen]), [["Oben", ["seitheben", "bankdruecken"]], ["Unten", ["kniebeugen"]]]);
  assert.ok((await page.textContent("#tab-splits")).includes("Mein Plan"));
  assert.ok((await page.textContent("#tab-splits")).includes("2 Tage"));
  // Bearbeiten: Tag löschen, Abbrechen verwirft
  await page.click('#tab-splits [data-aktion="bearbeiten"]');
  assert.strictEqual(await page.inputValue("#splitedit-name"), "Mein Plan");
  await page.click('#splitedit-liste [data-aktion="tag-loeschen"][data-tag="1"]');
  await page.click('[data-aktion="splitedit-abbrechen"]');
  assert.strictEqual(await page.evaluate(() => daten.splits[0].tage.length), 2);
  assert.ok(await page.isVisible("#tab-splits"));
});

test("split-editor-ue-entfernen-runter", async (page) => {
  await legeSplit(page, "S", [["T", ["bankdruecken", "seitheben", "dips"]]]);
  await page.evaluate(() => oeffneSplitEditor("s1"));
  await page.click('#splitedit-liste [data-aktion="ue-runter"][data-tag="0"][data-ue="0"]');
  await page.click('#splitedit-liste [data-aktion="ue-weg"][data-tag="0"][data-ue="2"]');
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.deepStrictEqual(await page.evaluate(() => daten.splits[0].tage[0].uebungen), ["seitheben", "bankdruecken"]);
});

test("split-editor-escaped", async (page) => {
  await page.evaluate(() => oeffneSplitEditor(null));
  await page.fill("#splitedit-name", '"><b>x</b>');
  await page.click('[data-aktion="tag-neu"]');
  await page.fill('#splitedit-liste input[data-tag="0"]', '<i>Tag</i>');
  await page.click('[data-aktion="ue-neu"]');
  await page.click('#auswahl-liste .auswahl-eintrag[data-id="bankdruecken"]');
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.strictEqual(await page.locator("#tab-splits b, #tab-splits i").count(), 0);
  assert.ok((await page.textContent("#tab-splits")).includes('"><b>x</b>'));
  await page.evaluate(() => zeigeStart());
  assert.strictEqual(await page.locator("#tab-start b, #tab-start i").count(), 0);
});

test("muskeln-split-durchlauf", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.strictEqual(await page.locator('#tab-muskeln [data-zeitraum="split"]').count(), 0);
  await legeTraining(page, "t1", "2026-12-14", s.id, s.tage[0].id);
  await page.click('nav.leiste button[data-tab="start"]');
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.click('#tab-muskeln [data-zeitraum="split"]');
  assert.ok((await page.textContent("#muskeln-titel")).includes("Letzter Durchlauf · PPL"));
  assert.ok((await page.textContent("#muskeln-liste")).includes("Brust"));
  assert.ok((await page.getAttribute('#tab-muskeln [data-zeitraum="split"]', "class")).includes("aktiv"));
});

test("muskeln-ein-eff-satz", async (page) => {
  await page.evaluate(() => {
    daten.trainings.push({ id: "t1", datum: datumText(new Date()), start: null, ende: null, uebungen: [{ uebungId: "seitheben", saetze: [{ wdh: 8, kg: 10 }] }] });
    muskelZeitraum = "7tage"; zeigeMuskeln();
  });
  const zeile = await page.textContent('#muskeln-liste [data-muskel="Schulter seitlich"]');
  assert.ok(zeile.includes("1 Satz"), zeile);
  assert.ok(!zeile.includes("1 Sätze"));
  // 2 bleibt Mehrzahl
  await page.evaluate(() => { daten.trainings[0].uebungen[0].saetze.push({ wdh: 8, kg: 10 }); zeigeMuskeln(); });
  assert.ok((await page.textContent('#muskeln-liste [data-muskel="Schulter seitlich"]')).includes("2 Sätze"));
});

test("splits-breite", async (page) => {
  const s = await legeSplit(page, "Ein sehr langer Splitname mit vielen Wörtern drin", [["Brust und Rücken und Schultern", ["bankdruecken", "schraegbank", "rueckenlang".repeat(1)]], ["Beine", ["kniebeugen"]], ["Arme", ["hammer-curls"]], ["Core", ["crunches"]], ["Ganzkörper", ["kreuzheben"]]]);
  await page.evaluate(() => zeigeStart());
  assert.strictEqual(await ueberlaeuft(page), false, "Start");
  await page.click('#tab-start [data-aktion="anderer-tag"]');
  assert.strictEqual(await ueberlaeuft(page), false, "Start andere Tage");
  await page.click('nav.leiste button[data-tab="splits"]');
  assert.strictEqual(await ueberlaeuft(page), false, "Splits");
  await page.click('#tab-splits [data-aktion="bearbeiten"]');
  assert.strictEqual(await ueberlaeuft(page), false, "Editor");
  await page.evaluate(() => zeigeTab("splits"));
  await page.evaluate(() => { daten.trainings.push({ id: "t1", datum: "2026-12-14", start: null, ende: null, splitId: "s1", tagId: "d1-0", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); zeigeTab("muskeln"); });
  await page.click('#tab-muskeln [data-zeitraum="split"]');
  assert.strictEqual(await ueberlaeuft(page), false, "Muskeln");
  // Knopfhöhen im Editor mindestens 44 px
  await page.evaluate(() => oeffneSplitEditor("s1"));
  const klein = await page.evaluate(() => Array.from(document.querySelectorAll("#tab-splitedit button")).filter((b) => b.offsetParent && b.getBoundingClientRect().height < 44).map((b) => b.textContent));
  assert.deepStrictEqual(klein, []);
});

// ===== Review-Korrekturen =====

test("durchlauf-ohne-freie-trainings", async (page) => {
  const s = await legeSplit(page, "PPL", PPL);
  await legeTraining(page, "t1", "2026-12-14", s.id, s.tage[0].id);   // Push: Brust
  await page.evaluate(() => { daten.trainings.push({ id: "frei", datum: "2026-12-15", start: null, ende: null, uebungen: [{ uebungId: "kniebeugen", saetze: [{ wdh: 8, kg: 80 }] }] }); speichereDaten(); });
  await legeTraining(page, "t2", "2026-12-16", s.id, s.tage[1].id);
  const r = await page.evaluate(() => {
    const z = zeitraumSplitDurchlauf();
    const mit = muskelUebersicht(z.von, z.bis, z.splitId).find((m) => m.muskel === "Beine vorne");
    const ohneFilter = muskelUebersicht(z.von, z.bis).find((m) => m.muskel === "Beine vorne");
    return { mit: mit.reiz, ohne: ohneFilter.reiz };
  });
  assert.strictEqual(r.mit, 0);
  assert.ok(r.ohne > 0);
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.click('#tab-muskeln [data-zeitraum="split"]');
  assert.ok(!(await page.textContent("#muskeln-liste")).includes("Beine vorne"));
  assert.ok((await page.textContent("#muskeln-nicht")).includes("Beine vorne"));
});

test("tag-loeschen-rueckfrage-nur-mit-uebungen", async (page) => {
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('[data-aktion="split-neu"]');
  const fragen = [];
  page.on("dialog", (d) => fragen.push(d.type()));
  await page.click('[data-aktion="tag-neu"]');
  await page.click('[data-aktion="tag-neu"]');
  await page.evaluate(() => { splitEditor.tage[1].uebungen.push("bankdruecken"); zeigeSplitEditor(); });
  await page.click('#splitedit-liste [data-aktion="tag-loeschen"][data-tag="0"]');   // leer: ohne Frage
  assert.deepStrictEqual(fragen, []);
  assert.strictEqual(await page.evaluate(() => splitEditor.tage.length), 1);
  await page.click('#splitedit-liste [data-aktion="tag-loeschen"][data-tag="0"]');   // mit Übung: Frage
  assert.deepStrictEqual(fragen, ["confirm"]);
  assert.strictEqual(await page.evaluate(() => splitEditor.tage.length), 0);
});

test("speichern-entfernt-unbekannte-uebungen", async (page) => {
  const r = await page.evaluate(() => {
    oeffneSplitEditor(null);
    splitEditor.name = "X";
    splitEditor.tage = [{ id: "d1", name: "Tag", uebungen: ["bankdruecken", "gibt-es-nicht"] }];
    const fehler = speichereSplitEditor();
    return { fehler, uebungen: daten.splits[0].tage[0].uebungen };
  });
  assert.strictEqual(r.fehler, null);
  assert.deepStrictEqual(r.uebungen, ["bankdruecken"]);
});

test("laden-kaputte-splits", async (page) => {
  await page.evaluate(() => { const d = JSON.parse(localStorage.getItem("gymlog_daten")); d.splits = "kaputt"; d.aktiverSplitId = 42; localStorage.setItem("gymlog_daten", JSON.stringify(d)); });
  await page.reload();
  const r = await page.evaluate(() => ({ splits: daten.splits, aktiv: daten.aktiverSplitId }));
  assert.deepStrictEqual(r, { splits: [], aktiv: null });
});

laufeTests();

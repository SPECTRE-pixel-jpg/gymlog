// Tests für Schritt 7: Einstellungen, Export und Import der Daten.
// Aufruf: node tests/schritt7.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const { test, laufeTests } = require("./harness");

// Öffnet den Tab Einstellungen
async function oeffne(page) { await page.click("#btn-einstellungen"); }

// Trägt die vier Felder ein und tippt auf Speichern
async function speichere(page, [g, s, w, p]) {
  await page.fill("#set-gewicht", g); await page.fill("#set-satzziel", s);
  await page.fill("#set-wochenziel", w); await page.fill("#set-pause", p);
  await page.click('[data-aktion="einstellungen-speichern"]');
}

// Legt zwei Trainings an
async function legeZwei(page) {
  await page.evaluate(() => {
    ["2026-12-01", "2026-12-03"].forEach((d, i) => daten.trainings.push({ id: "t" + i, datum: d, start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 + i }] }] }));
    speichereDaten();
  });
}

// Baut eine Sicherungsdatei für setInputFiles
function datei(inhalt) { return { name: "sicherung.json", mimeType: "application/json", buffer: Buffer.from(typeof inhalt === "string" ? inhalt : JSON.stringify(inhalt)) }; }

const gueltig = { version: 1, trainings: [
  { id: "a", datum: "2026-11-01", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 80 }] }] },
  { id: "b", datum: "2026-11-02", uebungen: [{ uebungId: "kniebeuge", saetze: [{ wdh: 5, kg: 100 }] }] }
], einstellungen: { koerpergewicht: 70 }, laufend: { x: 1 } };

test("einstellungen-speichern", async (page) => {
  await oeffne(page);
  await speichere(page, ["62,5", "12", "4", "120"]);
  assert.ok((await page.textContent("#meldung-einstellungen")).includes("Einstellungen gespeichert."));
  await page.reload();
  const e = await page.evaluate(() => daten.einstellungen);
  assert.deepStrictEqual(e, { koerpergewicht: 62.5, satzZiel: 12, wochenZiel: 4, pauseSek: 120, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  await oeffne(page);
  assert.strictEqual(await page.inputValue("#set-gewicht"), "62,5");
});

test("einstellungen-fehler", async (page) => {
  await oeffne(page);
  await speichere(page, ["20", "0", "8", "5"]);
  const text = await page.textContent("#tab-einstellungen");
  for (const t of ["Körpergewicht: bitte eine Zahl zwischen 30 und 250.", "Satz-Ziel: bitte eine ganze Zahl zwischen 1 und 40.", "Wochenziel: bitte eine ganze Zahl zwischen 1 und 7.", "Pausenzeit: bitte eine ganze Zahl zwischen 30 und 600 Sekunden."]) assert.ok(text.includes(t), t);
  assert.strictEqual(await page.locator("#tab-einstellungen .feld.ungueltig").count(), 4);
  assert.deepStrictEqual(await page.evaluate(() => daten.einstellungen), { koerpergewicht: null, satzZiel: null, wochenZiel: null, pauseSek: null, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  // gültige Felder bleiben gültig, auch ein Komma bei ganzen Zahlen ist falsch
  await speichere(page, ["80", "2,5", "3", "90"]);
  assert.strictEqual(await page.locator("#tab-einstellungen .feld.ungueltig").count(), 1);
  assert.strictEqual((await page.evaluate(() => daten.einstellungen)).koerpergewicht, null);
});

test("themen-seite-und-getipptes", async (page) => {
  await oeffne(page);
  const knopf = page.locator('[data-aktion="einstellungen-speichern"]');
  assert.strictEqual(await knopf.isVisible(), true, "Speichern ist immer da");
  await page.fill("#set-gewicht", "80");
  // Figur, Sprache und Thema wechseln: das Getippte bleibt stehen und ist noch nicht gespeichert
  await page.click('[data-figur="frau"]');
  await page.click('[data-sprache="en"]');
  await page.click('[data-sprache="de"]');
  await page.click('[data-aktion="themen"]');
  assert.strictEqual((await page.textContent("#tab-einstellungen h2")).trim(), "Themen");
  await page.click('[data-thema-wahl="ozean"]');
  assert.strictEqual((await page.textContent("#tab-einstellungen h2")).trim(), "Themen", "bleibt auf der Seite");
  await page.click('[data-aktion="themen-zurueck"]');
  assert.ok((await page.textContent('[data-aktion="themen"]')).includes("Ozean"));
  assert.strictEqual(await page.inputValue("#set-gewicht"), "80");
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.koerpergewicht), null);
  await knopf.click();
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.koerpergewicht), 80);
  // die Einstellungen öffnen sich danach wieder normal, nicht auf der Seite Themen
  await page.click('[data-aktion="themen"]');
  await page.click('nav.leiste button[data-tab="log"]');
  await oeffne(page);
  assert.strictEqual((await page.textContent("#tab-einstellungen h2")).trim(), "Einstellungen");
});

test("lizenzen-aufklappen", async (page) => {
  await oeffne(page);
  assert.strictEqual(await page.isVisible(".ueber-liste"), false);
  await page.click(".lizenzen summary");
  assert.strictEqual(await page.isVisible(".ueber-liste"), true);
});

test("pause-wirkt", async (page) => {
  await oeffne(page);
  await speichere(page, ["75", "10", "3", "120"]);
  await page.click('nav.leiste button[data-tab="start"]');
  await page.click("#btn-start-training");
  assert.ok((await page.textContent("#timer-zeit")).includes("2:00"));
});

test("export", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click('[data-aktion="export"]')]);
  const heute = await page.evaluate(() => datumText(new Date()));
  assert.strictEqual(dl.suggestedFilename(), "gymlog-backup-" + heute + ".json");
  const obj = JSON.parse(fs.readFileSync(await dl.path(), "utf8"));
  assert.strictEqual(obj.trainings.length, 2);
  assert.ok(!("laufend" in obj));
});

test("import-gueltig", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  await page.setInputFiles("#import-datei", datei(gueltig));
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.ok((await page.textContent("#meldung-sicherung")).includes("Daten importiert."));
  const d = await page.evaluate(() => ({ t: daten.trainings.map((t) => t.id), l: daten.laufend, e: daten.einstellungen }));
  assert.deepStrictEqual(d.t, ["a", "b"]);
  assert.strictEqual(d.l, null);
  const { gesichert, ...e } = d.e;
  assert.ok(Date.now() - gesichert < 60000, "ein Import gilt als gesichert");
  assert.deepStrictEqual(e, { koerpergewicht: 70, satzZiel: null, wochenZiel: null, pauseSek: null, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  await page.click('nav.leiste button[data-tab="log"]');
  assert.ok((await page.textContent("#tab-log")).includes("01.11.2026") || (await page.textContent("#tab-log")).includes("Bankdrücken"));
});

test("import-ungueltig", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  for (const inhalt of ["{kaputt", { trainings: [{ id: "x", datum: "01.11.2026", uebungen: [] }] }, { trainings: [{ id: "x", datum: "2026-11-01", uebungen: [{ uebungId: "a", saetze: [{ wdh: "5", kg: 1 }] }] }] }, { trainings: [], splits: 3 }, [1]]) {
    await page.setInputFiles("#import-datei", datei(inhalt));
    await page.waitForSelector("#meldung-sicherung .fehler");
    assert.ok((await page.textContent("#meldung-sicherung")).includes("Diese Datei ist keine gültige GymLog-Sicherung."));
    await page.evaluate(() => { document.getElementById("meldung-sicherung").innerHTML = ""; });
  }
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 2);
});

test("import-abbrechen", async (page) => {
  page.removeAllListeners("dialog");
  let text = "";
  page.on("dialog", (d) => { text = d.message(); d.dismiss(); });
  await legeZwei(page);
  await oeffne(page);
  await page.setInputFiles("#import-datei", datei(gueltig));
  await page.waitForTimeout(300);
  assert.ok(text.includes("(2 Trainings)"), text);
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 2);
  assert.strictEqual(await page.locator("#meldung-sicherung .erfolg").count(), 0);
});

test("import-laufendes-training", async (page) => {
  page.removeAllListeners("dialog");
  let text = "";
  page.on("dialog", (d) => { text = d.message(); d.accept(); });
  await page.evaluate(() => { daten.laufend = { start: Date.now(), uebungen: [], aktiveUebung: null }; speichereDaten(); });
  await oeffne(page);
  await page.setInputFiles("#import-datei", datei(gueltig));
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.ok(text.includes("Ein Training läuft gerade. Es wird beim Import verworfen."), text);
  assert.strictEqual(await page.evaluate(() => daten.laufend), null);
});

test("version-in-einstellungen", async (page) => {
  await oeffne(page);
  const version = await page.evaluate(() => APP_VERSION);
  assert.ok(/^0\.\d+$/.test(version), version);
  // steht ohne Aufklappen neben "Über GymLog"
  assert.strictEqual(await page.locator(".lizenzen summary .zeile-wert").innerText(), "Version " + version);
});

test("ueber-animationen", async (page) => {
  await oeffne(page);
  assert.ok((await page.textContent(".ueber-liste")).includes("Übungsvideos (CC BY-SA 4.0): bearbeitet nach Écorché von Charleeh (CC BY-SA 4.0), BodyParts3D, © The Database Center for Life Science (CC BY 4.0), und Z-Anatomy von Gauthier Kervyn (CC BY-SA 4.0)"));
  assert.deepStrictEqual(await page.$$eval(".ueber-liste a", l => l.map(a => a.href)), ["https://github.com/Charleeh/ecorche", "https://creativecommons.org/licenses/by-sa/4.0/"]);
  await page.click('[data-sprache="en"]');
  assert.ok((await page.textContent(".ueber-liste")).includes("Exercise videos (CC BY-SA 4.0): adapted from Écorché by Charleeh (CC BY-SA 4.0)"));
});

test("ueber-lizenzen", async (page) => {
  await oeffne(page);
  const text = await page.textContent("#tab-einstellungen");
  for (const t of ["GymLog", "Daten bleiben nur in diesem Browser.", "Diagramme: Chart.js (MIT-Lizenz)", "Körperfigur: body-muscles von Ivan Vulović (Apache-2.0-Lizenz)"]) assert.ok(text.includes(t), t);
});

test("kein-querscrollen", async (page) => {
  await oeffne(page);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.ok(await page.evaluate(() => [...document.querySelectorAll(".segment button")].every((b) => b.scrollWidth <= b.clientWidth)));
});

// ===== Import-Härtung (gemeinsame Prüfung für Import und Laden) =====

// Versucht den Import einer Datei; gibt zurück, ob der Fehlertext erschien und wie viele Trainings danach da sind
async function versucheImport(page, inhalt) {
  await page.setInputFiles("#import-datei", datei(inhalt));
  await page.waitForSelector("#meldung-sicherung .meldung");
  const text = await page.textContent("#meldung-sicherung");
  await page.evaluate(() => { document.getElementById("meldung-sicherung").innerHTML = ""; });
  return text;
}
const FEHLERTEXT = "Diese Datei ist keine gültige GymLog-Sicherung.";
const tr = (extra) => Object.assign({ id: "a", datum: "2026-11-01", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 80 }] }] }, extra || {});

test("import-regeln-training", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  const schlecht = [
    tr({ uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: -50 }] }] }),
    tr({ uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 0.5, kg: 50 }] }] }),
    tr({ uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 0, kg: 50 }] }] }),
    tr({ uebungen: [] }),
    tr({ uebungen: [{ uebungId: "bankdruecken", saetze: [] }] }),
    tr({ id: 7 })
  ];
  for (const t of schlecht) assert.ok((await versucheImport(page, { trainings: [t] })).includes(FEHLERTEXT), JSON.stringify(t));
  assert.ok((await versucheImport(page, { trainings: [tr(), tr()] })).includes(FEHLERTEXT), "doppelte id");
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 2);
});

test("import-regeln-einstellungen", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  const schlecht = [{ wochenZiel: '<img src=x onerror="window.__xss=1">' }, { koerpergewicht: "80" }, { pauseSek: -30 }, { satzZiel: 0 }, { satzZiel: 2.5 }, { koerpergewicht: 251 }, { wochenZiel: 8 }];
  for (const e of schlecht) assert.ok((await versucheImport(page, { trainings: [], einstellungen: e })).includes(FEHLERTEXT), JSON.stringify(e));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 2);
  // fehlende Einstellungen bleiben leer (gerechnet wird dann mit den Standardwerten)
  await page.setInputFiles("#import-datei", datei({ trainings: [tr()], einstellungen: { satzZiel: 12 } }));
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.deepStrictEqual(await page.evaluate(() => { const { gesichert, ...e } = daten.einstellungen; return e; }), { koerpergewicht: null, satzZiel: 12, wochenZiel: null, pauseSek: null, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  assert.strictEqual(await page.evaluate(() => einstellung("wochenZiel")), 3);
});

test("import-regeln-uebungen-splits", async (page) => {
  await legeZwei(page);
  await oeffne(page);
  const tag = { id: "d1", name: "Push", uebungen: ["bankdruecken"] };
  const schlecht = [
    { eigeneUebungen: [null] },
    { eigeneUebungen: [{ id: "eigen-1", name: "Meine" }] },
    { eigeneUebungen: [{ id: "eigen-1", name: "Meine", haupt: ["Gibtsnicht"], hilfs: [] }] },
    { eigeneUebungen: [{ id: 5, name: "Meine", haupt: ["Brust"], hilfs: [] }] },
    { splits: [{ id: "s1", name: "X" }], aktiverSplitId: "s1" },
    { splits: [null] },
    { splits: [{ id: "s1", name: "X", tage: [{ id: "d1", name: "Push" }] }] },
    { splits: [{ id: "s1", name: "X", tage: [{ id: "d1", name: "Push", uebungen: [3] }] }] },
    { splits: [{ id: "s1", name: 4, tage: [tag] }] }
  ];
  for (const e of schlecht) assert.ok((await versucheImport(page, Object.assign({ trainings: [] }, e))).includes(FEHLERTEXT), JSON.stringify(e));
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 2);
  // gültig: unbekannte Übungs-IDs im Split werden verworfen (wie im Split-Editor)
  await page.setInputFiles("#import-datei", datei({ trainings: [], eigeneUebungen: [{ id: "eigen-1", name: "Meine", haupt: ["Brust"], hilfs: ["Trizeps"] }],
    splits: [{ id: "s1", name: "X", tage: [{ id: "d1", name: "Push", uebungen: ["bankdruecken", "eigen-1", "gibtsnicht"] }] }], aktiverSplitId: "s1" }));
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.deepStrictEqual(await page.evaluate(() => daten.splits[0].tage[0].uebungen), ["bankdruecken", "eigen-1"]);
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('nav.leiste button[data-tab="start"]');
});

test("laden-nutzt-gleiche-pruefung", async (page) => {
  // kaputter Speicher (Split ohne Tage) darf die App nicht mehr abstürzen lassen
  await page.evaluate(() => localStorage.setItem("gymlog_daten", JSON.stringify({ version: 1, trainings: [], splits: [{ id: "s1", name: "X" }], aktiverSplitId: "s1", einstellungen: { pauseSek: "x" } })));
  await page.reload();
  assert.strictEqual(await page.evaluate(() => typeof pruefeDaten), "function");
  assert.deepStrictEqual(await page.evaluate(() => daten.splits), []);
  assert.ok(await page.locator("#tab-start.sichtbar").count() === 1);
});

test("import-ein-training-singular", async (page) => {
  page.removeAllListeners("dialog");
  let text = "";
  page.on("dialog", (d) => { text = d.message(); d.dismiss(); });
  await oeffne(page);
  await page.setInputFiles("#import-datei", datei({ trainings: [tr()] }));
  await page.waitForTimeout(300);
  assert.ok(text.includes("(1 Training)"), text);
});

test("fortschritt-stat-escaped", async (page) => {
  // selbst wenn ein Wochenziel mit HTML in die Daten käme, wird es nur als Text gezeigt
  await page.evaluate(() => { daten.einstellungen.wochenZiel = '<img src=x onerror="window.__xss=1">'; daten.trainings.push({ id: "q", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: 50 }] }] }); });
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  assert.strictEqual(await page.locator("#statistik-karte img").count(), 0);
  assert.strictEqual(await page.evaluate(() => window.__xss), undefined);
});

test("import-laufendes-training-aufraeumen", async (page) => {
  // der (nur zur Sicherheit vorhandene) Zweig stoppt Anzeige und Zeitgeber sauber
  await page.evaluate(() => { daten.laufend = { start: Date.now(), uebungen: [], aktiveUebung: null }; timerEnde = Date.now() + 60000; });
  await oeffne(page);
  await page.setInputFiles("#import-datei", datei(gueltig));
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.strictEqual(await page.evaluate(() => timerEnde), null);
  assert.strictEqual(await page.evaluate(() => document.getElementById("timer-leiste").innerHTML), "");
});

test("ungueltiger-speicher-wird-aufgehoben", async (page) => {
  // ungültige gespeicherte Daten gehen nicht still verloren, sondern landen unter einem zweiten Schlüssel
  const roh = JSON.stringify({ trainings: [{ id: "a", datum: "2026-12-01", uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 5, kg: -1 }] }] }] });
  await page.evaluate((r) => { localStorage.gymlog_daten = r; }, roh);
  await page.reload();
  assert.strictEqual(await page.evaluate(() => localStorage.gymlog_daten_ungueltig), roh);
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 0);
});

// Redesign (Apple-Stil): ein neuer Bereich beginnt oben, Neuzeichnen desselben Bereichs behält die Position
test("bereichswechsel-scrollt-nach-oben", async (page) => {
  await page.evaluate(() => { document.body.style.minHeight = "3000px"; window.scrollTo(0, 600); });
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.evaluate(() => window.scrollY), 0);
  await page.evaluate(() => { window.scrollTo(0, 300); zeigeTab("log"); });
  assert.strictEqual(await page.evaluate(() => window.scrollY), 300);
});

// Redesign (Apple-Stil): die Einstellungen haben einen Zurück-Knopf zum Bereich, aus dem sie geöffnet wurden
test("einstellungen-zurueck", async (page) => {
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.click("#btn-einstellungen");
  assert.ok((await page.textContent('#tab-einstellungen [data-aktion="einstellungen-zurueck"]')).includes("Muskeln"));
  await page.click('#tab-einstellungen [data-aktion="einstellungen-zurueck"]');
  assert.ok(await page.isVisible("#tab-muskeln"));
  assert.ok(!(await page.isVisible("#tab-einstellungen")));
});

// Redesign (Glas-Leiste): Finger auf "Start" legen, bis "Muskeln" ziehen und loslassen öffnet Muskeln; die Linse sitzt danach unter dem aktiven Knopf
test("leiste-ziehen-wechselt-bereich", async (page) => {
  const mitte = async (tab) => { const b = await page.locator('nav.leiste button[data-tab="' + tab + '"]').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const start = await mitte("start");
  const ziel = await mitte("muskeln");
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(ziel.x, ziel.y, { steps: 8 });
  assert.ok(await page.evaluate(() => document.querySelector("nav.leiste").classList.contains("zieht")), "Linse folgt beim Ziehen");
  await page.mouse.up();
  assert.ok(await page.isVisible("#tab-muskeln"));
  await page.waitForTimeout(500);   // die Linse gleitet animiert an ihren Platz
  const abstand = await page.evaluate(() => {
    const linse = document.querySelector(".leiste-linse").getBoundingClientRect();
    const knopf = document.querySelector('nav.leiste button[data-tab="muskeln"]').getBoundingClientRect();
    return Math.abs((linse.left + linse.width / 2) - (knopf.left + knopf.width / 2));
  });
  assert.ok(abstand < 2, "Linse unter Muskeln: Abstand " + abstand);
});

// Redesign (Glas-Leiste): kurzes Tippen ohne Ziehen bleibt ein normaler Klick und löst den Wechsel genau einmal aus
test("leiste-tippen-bleibt-klick", async (page) => {
  await page.evaluate(() => { window.wechsel = 0; const alt = zeigeTab; window.zeigeTab = function (n) { window.wechsel++; return alt(n); }; });
  await page.click('nav.leiste button[data-tab="log"]');
  assert.ok(await page.isVisible("#tab-log"));
  assert.strictEqual(await page.evaluate(() => window.wechsel), 1);
});

// Redesign: solange ein Training läuft, zeigt jeder andere Bereich die Live-Leiste mit Tagesname und Dauer; Antippen öffnet das Training
test("live-leiste-bei-laufendem-training", async (page) => {
  assert.ok(await page.isHidden("#live-leiste"), "ohne Training keine Live-Leiste");
  await page.evaluate(() => starteTraining(["bankdruecken"]));
  assert.ok(await page.isHidden("#live-leiste"), "im Training selbst keine Live-Leiste");
  await page.evaluate(() => zeigeTab("log"));
  assert.ok(await page.isVisible("#live-leiste"));
  assert.strictEqual((await page.textContent("#live-titel")).trim(), "Freies Training");
  assert.ok(/^Läuft · \d\d:\d\d$/.test((await page.textContent("#live-dauer")).trim()));
  await page.click("#live-leiste");
  assert.ok(await page.isVisible("#tab-training"));
  assert.ok(await page.isHidden("#live-leiste"));
});

laufeTests();

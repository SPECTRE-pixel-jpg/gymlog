// Tests für Schritt 8 (21.12.2026): leere Einstellungen, „GL“, Streak, Kalender im Log, Splits teilen, sechs Farbthemen.
// Aufruf: node tests/schritt8.test.js [Namensfilter]
const assert = require("node:assert");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { test, laufeTests } = require("./harness");

const URL = pathToFileURL(path.join(__dirname, "..", "gym-app.html")).href;

// Legt Trainings an: tage = Liste von Tagesabständen zum Montag dieser Woche (z. B. -7 = Montag letzte Woche)
async function legeTrainingsAn(page, tage) {
  await page.evaluate((tage) => {
    const montag = wochenStart(datumText(new Date()));
    tage.forEach((n, i) => daten.trainings.push({ id: "t" + i, datum: datumPlusTage(montag, n), start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }));
    speichereDaten();
  }, tage);
}

// Speichert Daten direkt im Speicher und lädt die App neu
async function ladeMit(page, d) {
  await page.evaluate((d) => { localStorage.gymlog_daten = JSON.stringify(d); }, d);
  await page.reload();
}

// Farbwert einer CSS-Variable am Wurzelelement
const variable = (page, name) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim(), name);

// ===== Leere Einstellungen und „GL“ =====

test("profil-gl", async (page) => {
  assert.strictEqual((await page.textContent("#btn-einstellungen")).trim(), "GL");
});

test("einstellungen-leer-neu", async (page) => {
  await page.click("#btn-einstellungen");
  for (const id of ["#set-gewicht", "#set-satzziel", "#set-wochenziel", "#set-pause"]) assert.strictEqual(await page.inputValue(id), "", id);
});

test("einstellungen-migration-alt", async (page) => {
  // alte Daten mit den fest eingetragenen Standardwerten: werden leer
  await ladeMit(page, { version: 1, trainings: [], einstellungen: { koerpergewicht: 75, satzZiel: 10, wochenZiel: 3, pauseSek: 90 } });
  assert.deepStrictEqual(await page.evaluate(() => daten.einstellungen), { koerpergewicht: null, satzZiel: null, wochenZiel: null, pauseSek: null, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  // wer etwas geändert hat, behält alles
  await ladeMit(page, { version: 1, trainings: [], einstellungen: { koerpergewicht: 80, satzZiel: 10, wochenZiel: 3, pauseSek: 90 } });
  assert.deepStrictEqual(await page.evaluate(() => daten.einstellungen), { koerpergewicht: 80, satzZiel: 10, wochenZiel: 3, pauseSek: 90, thema: "original", figur: "mann", sprache: "de", graphUebung: null });
  // ab Version 2 sind eingetragene Standardwerte bewusst gesetzt und bleiben
  await ladeMit(page, { version: 2, trainings: [], einstellungen: { koerpergewicht: 75, satzZiel: 10, wochenZiel: 3, pauseSek: 90, thema: "salbei" } });
  assert.deepStrictEqual(await page.evaluate(() => daten.einstellungen), { koerpergewicht: 75, satzZiel: 10, wochenZiel: 3, pauseSek: 90, thema: "salbei", figur: "mann", sprache: "de", graphUebung: null });
});

test("einstellungen-teilweise-leer", async (page) => {
  await page.click("#btn-einstellungen");
  await page.fill("#set-gewicht", "80");
  await page.click('[data-aktion="einstellungen-speichern"]');
  assert.ok((await page.textContent("#meldung-einstellungen")).includes("Einstellungen gespeichert."));
  await page.reload();
  await page.click("#btn-einstellungen");
  assert.strictEqual(await page.inputValue("#set-gewicht"), "80");
  assert.strictEqual(await page.inputValue("#set-pause"), "");
  assert.deepStrictEqual(await page.evaluate(() => [einstellung("koerpergewicht"), einstellung("pauseSek")]), [80, 90]);
});

// ===== Streak =====

test("streak-zaehlt-trainings", async (page) => {
  // diese Woche 1, letzte Woche 3, vorletzte 3, davor nur 2 (Ziel 3 verfehlt)
  await legeTrainingsAn(page, [0, -7, -6, -5, -14, -13, -12, -21, -20]);
  await page.evaluate(() => zeigeStart());
  assert.strictEqual(await page.textContent("#start-streak"), "7");
  assert.ok((await page.textContent("#start-streak-karte")).includes("1 von 3"));
  assert.strictEqual(await page.locator("#start-streak-karte .punkt").count(), 3);
  assert.strictEqual(await page.locator("#start-streak-karte .punkt.fertig").count(), 1);
});

test("streak-reisst-ab", async (page) => {
  // letzte Woche nur 2: es zählen nur die Trainings dieser Woche
  await legeTrainingsAn(page, [0, 1, -7, -6, -14, -13, -12]);
  await page.evaluate(() => zeigeStart());
  assert.strictEqual(await page.textContent("#start-streak"), "2");
  // mit Wochenziel 2 läuft die Serie weiter
  await page.evaluate(() => { daten.einstellungen.wochenZiel = 2; zeigeStart(); });
  assert.strictEqual(await page.textContent("#start-streak"), "7");
});

test("streak-ohne-trainings", async (page) => {
  assert.strictEqual(await page.textContent("#start-streak"), "0");
});

// ===== Kalender im Log =====

test("kalender-nur-mit-trainings", async (page) => {
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.locator("#log-kalender").count(), 0);
});

test("kalender-monate", async (page) => {
  await page.evaluate(() => {
    const heute = datumText(new Date());
    const vor2 = monatPlus(heute.slice(0, 7), -2) + "-15";
    [heute, vor2].forEach((d, i) => daten.trainings.push({ id: "k" + i, datum: d, start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }));
    speichereDaten();
  });
  await page.click('nav.leiste button[data-tab="log"]');
  const jetzt = await page.evaluate(() => datumText(new Date()).slice(0, 7));
  assert.strictEqual(await page.getAttribute("#log-kalender", "data-monat"), jetzt);
  assert.strictEqual(await page.locator("#log-kalender .kal-tag.trainiert").count(), 1);
  assert.ok(await page.isDisabled('[data-aktion="kal-vor"]'));
  await page.click('[data-aktion="kal-zurueck"]');
  await page.click('[data-aktion="kal-zurueck"]');
  const frueher = await page.evaluate(() => monatPlus(datumText(new Date()).slice(0, 7), -2));
  assert.strictEqual(await page.getAttribute("#log-kalender", "data-monat"), frueher);
  assert.ok(await page.isDisabled('[data-aktion="kal-zurueck"]'), "nicht vor den Monat des ersten Eintrags");
  assert.ok((await page.textContent("#log-kalender .kal-titel")).includes("1 Training"));
  // beim nächsten Öffnen des Logs wieder der aktuelle Monat
  await page.click('nav.leiste button[data-tab="start"]');
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.getAttribute("#log-kalender", "data-monat"), jetzt);
});

test("kalender-wochentage", async (page) => {
  await page.evaluate(() => { daten.trainings.push({ id: "k", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
  await page.click('nav.leiste button[data-tab="log"]');
  await page.evaluate(() => { kalenderMonat = "2026-12"; zeigeLog(); });
  // der 1.12.2026 ist ein Dienstag: eine leere Zelle vor dem ersten Tag
  const r = await page.evaluate(() => { const zellen = Array.from(document.querySelectorAll("#log-kalender .kal-raster > *")).slice(7); return { leer: zellen.findIndex((z) => z.textContent === "1"), tage: zellen.filter((z) => z.classList.contains("kal-tag")).length }; });
  assert.deepStrictEqual(r, { leer: 1, tage: 31 });
  await page.click('#log-kalender .kal-tag.trainiert');
});

// ===== Splits teilen =====

test("split-teilen-und-uebernehmen", async (page) => {
  const link = await page.evaluate(() => {
    daten.eigeneUebungen.push({ id: "eigen-1", name: "Meine Presse", geraet: "Maschine", haupt: ["Brust"], hilfs: ["Trizeps"], koerpergewicht: false, eigen: true });
    daten.splits.push({ id: "s1", name: "Mein <Split>", tage: [{ id: "d1", name: "Push", uebungen: ["bankdruecken", "eigen-1"] }, { id: "d2", name: "Beine", uebungen: ["kniebeuge"] }] });
    speichereDaten();
    return splitLink(daten.splits[0]);
  });
  assert.ok(link.includes("#split="));
  // ein anderes Handy: leerer Speicher, App über den Link öffnen
  await page.evaluate(() => localStorage.clear());
  await page.goto("about:blank");
  await page.goto(URL + link.slice(link.indexOf("#")));
  const r = await page.evaluate(() => ({ splits: daten.splits, eigene: daten.eigeneUebungen, aktiv: daten.aktiverSplitId, hash: location.hash, tab: aktiverTab() }));
  assert.strictEqual(r.splits.length, 1);
  assert.strictEqual(r.splits[0].name, "Mein <Split>");
  assert.deepStrictEqual(r.splits[0].tage.map((t) => t.name), ["Push", "Beine"]);
  assert.strictEqual(r.eigene.length, 1);
  assert.strictEqual(r.eigene[0].name, "Meine Presse");
  assert.deepStrictEqual(r.splits[0].tage[0].uebungen, ["bankdruecken", r.eigene[0].id]);
  assert.strictEqual(r.aktiv, r.splits[0].id, "der erste Split wird gleich aktiv");
  assert.strictEqual(r.hash, "");
  assert.strictEqual(r.tab, "splits");
  assert.ok((await page.textContent("#meldung-splits")).includes("übernommen"));
  assert.strictEqual(await page.locator("#tab-splits b, #tab-splits i").count(), 0);
});

test("split-teilen-gleiche-eigene-uebung", async (page) => {
  const code = await page.evaluate(() => splitCode({ id: "x", name: "Teil", tage: [{ id: "d", name: "A", uebungen: ["eigen-9"] }] }));
  await page.evaluate((code) => {
    daten.eigeneUebungen.push({ id: "eigen-5", name: "Zug", geraet: "Kabel", haupt: ["Rücken (Lat)"], hilfs: [], koerpergewicht: false, eigen: true });
    const paket = leseSplitCode(code);
    paket.eigene = [{ id: "eigen-9", name: "zug ", geraet: "Kabel", haupt: ["Rücken (Lat)"], hilfs: [], koerpergewicht: false }];
    uebernimmGeteiltenSplit(paket);
  }, code);
  const r = await page.evaluate(() => ({ n: daten.eigeneUebungen.length, ids: daten.splits[0].tage[0].uebungen }));
  assert.deepStrictEqual(r, { n: 1, ids: ["eigen-5"] });
});

test("split-teilen-knopf", async (page) => {
  await page.evaluate(() => {
    window.__geteilt = null;
    navigator.share = (d) => { window.__geteilt = d; return Promise.resolve(); };
    daten.splits.push({ id: "s1", name: "PPL", tage: [{ id: "d1", name: "Push", uebungen: ["bankdruecken"] }] });
    speichereDaten();
  });
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('#tab-splits [data-aktion="teilen"][data-id="s1"]');
  const d = await page.evaluate(() => window.__geteilt);
  assert.strictEqual(d.title, "PPL");
  assert.ok(d.url.includes("#split="));
  assert.strictEqual((await page.evaluate((u) => leseSplitCode(u), d.url)).name, "PPL");
});

test("split-einfuegen-ungueltig", async (page) => {
  for (const text of ["quatsch!", "#split=AAAA", "#split=" + Buffer.from(JSON.stringify({ name: "X", tage: [] })).toString("base64")]) {
    assert.strictEqual(await page.evaluate((t) => fuegeGeteiltenSplitEin(t), text), false, text);
    assert.ok((await page.textContent("#meldung-splits")).includes("keinen gültigen Split"));
  }
  assert.strictEqual(await page.evaluate(() => daten.splits.length), 0);
});

// ===== Farbthemen =====

// base, grad und hot je Thema, Zeichen für Zeichen aus der Farbthemen-Anweisung vom 21.12.2026
const THEMEN = {
  original: ["#EFEDF0", "#F2B597", "#D2491C"], koralle: ["#F1EEEE", "#F4A799", "#B83A27"], salbei: ["#EEF0EC", "#B7D3B6", "#B9541E"],
  ozean: ["#ECEFF3", "#A8C6EE", "#C2541A"], lavendel: ["#EFEDF3", "#CDBDF0", "#B8306F"], nacht: ["#0E0E10", "#6A3420", "#FF8A4C"]
};

test("themen-auswahl", async (page) => {
  await page.click("#btn-einstellungen");
  await page.click('[data-aktion="themen"]');
  assert.strictEqual(await page.locator("#tab-einstellungen .thema").count(), 6);
  assert.strictEqual(await page.getAttribute('.thema[data-thema-wahl="original"]', "aria-checked"), "true");
  for (const [id, [base, grad, hot]] of Object.entries(THEMEN)) {
    await page.click('.thema[data-thema-wahl="' + id + '"]');
    assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.thema), id);
    assert.deepStrictEqual([await variable(page, "--bg"), await variable(page, "--grad"), await variable(page, "--orange")], [base, grad, hot], id);
    assert.strictEqual(await page.evaluate(() => document.querySelector('meta[name="theme-color"]').content), base, id);
    assert.strictEqual(await page.getAttribute('.thema[data-thema-wahl="' + id + '"]', "aria-checked"), "true");
  }
  await page.reload();
  assert.strictEqual(await page.evaluate(() => [document.documentElement.dataset.thema, daten.einstellungen.thema].join()), "nacht,nacht");
});

test("themen-unbekannt-wird-original", async (page) => {
  await ladeMit(page, { version: 2, trainings: [], einstellungen: { thema: "gibtsnicht" } });
  assert.strictEqual(await page.evaluate(() => document.documentElement.dataset.thema + "," + daten.einstellungen.thema), "original,original");
});

test("themen-start-farben", async (page) => {
  // Original: Kachel, Profilkreis und Verlauf kommen aus den Themenwerten
  const r = await page.evaluate(() => {
    const st = (sel) => getComputedStyle(document.querySelector(sel));
    return { kachel: st(".held-symbol").backgroundImage, profil: st("#btn-einstellungen").backgroundImage, profilText: st("#btn-einstellungen").color, verlauf: getComputedStyle(document.body).backgroundImage, oben: document.querySelector('meta[name="theme-color"]').content };
  });
  assert.ok(r.kachel.includes("rgb(243, 146, 86)") && r.kachel.includes("rgb(229, 87, 43)"), r.kachel);
  assert.ok(r.profil.includes("rgb(154, 174, 224)") && r.profil.includes("rgb(91, 113, 181)"), r.profil);
  assert.strictEqual(r.profilText, "rgb(255, 255, 255)");
  assert.ok(r.verlauf.includes("rgb(242, 181, 151) 0px") && r.verlauf.includes("320px"), r.verlauf);
  assert.strictEqual(r.oben, "#F2B597");
});

test("themen-nacht-lesbar", async (page) => {
  await page.evaluate(() => { daten.einstellungen.thema = "nacht"; speichereDaten(); });
  await legeTrainingsAn(page, [0]);
  await page.reload();
  const r = await page.evaluate(() => {
    const st = (sel) => getComputedStyle(document.querySelector(sel));
    return { titel: st("#tab-start h2").color, karte: st("#tab-start .karte").backgroundColor, grund: getComputedStyle(document.documentElement).backgroundColor, schema: getComputedStyle(document.documentElement).colorScheme, oben: document.querySelector('meta[name="theme-color"]').content,
      figur: (document.querySelector("#start-figur-karte svg.figur") || { getAttribute: () => null }).getAttribute("stroke") };
  });
  assert.deepStrictEqual([r.titel, r.karte, r.grund, r.schema, r.oben], ["rgb(245, 245, 247)", "rgb(28, 28, 31)", "rgb(14, 14, 16)", "dark", "#6A3420"]);
  assert.strictEqual(r.figur, "#1C1C1F", "Linien der Figur in der Kartenfarbe");
  await page.click('nav.leiste button[data-tab="log"]');
  assert.strictEqual(await page.evaluate(() => getComputedStyle(document.querySelector("#log-kalender .kal-tag.trainiert")).color), "rgb(14, 14, 16)");
});

laufeTests();

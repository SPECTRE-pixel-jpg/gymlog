// Tests für Schritt 10 (v0.5, 21.12.2026): Sprache Deutsch/Englisch.
// Aufruf: node tests/schritt10.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { test, laufeTests, APP_DATEI } = require("./harness");

const QUELLE = fs.readFileSync(APP_DATEI, "utf8");
const URL_APP = pathToFileURL(APP_DATEI).href;
const TABS = ["start", "log", "fortschritt", "muskeln", "splits"];

// Stellt die App über den Knopf in den Einstellungen um
async function stelleUm(page, sprache) {
  await page.click("#btn-einstellungen");
  await page.click('[data-aktion="sprache"][data-sprache="' + sprache + '"]');
}

// Beispieldaten, die möglichst viele Texte zeigen: Rekorde, Vorwoche, Körpergewicht, eigener Split
async function beispiel(page) {
  await page.evaluate(() => {
    const m = wochenStart(datumText(new Date()));
    const t = (id, tag, ue) => daten.trainings.push({ id, datum: datumPlusTage(m, tag), start: 1000, ende: 3601000, uebungen: ue });
    t("a", -14, [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 60 }] }, { uebungId: "klimmzuege", saetze: [{ wdh: 8, kg: 0 }] }]);
    t("b", -7, [{ uebungId: "bankdruecken", saetze: [{ wdh: 8, kg: 62.5 }] }, { uebungId: "klimmzuege", saetze: [{ wdh: 10, kg: 0 }] }]);
    t("c", 0, [{ uebungId: "bankdruecken", saetze: [{ wdh: 10, kg: 62.5 }] }, { uebungId: "kniebeugen", saetze: [{ wdh: 8, kg: 100 }] }]);
    daten.aktiverSplitId = vorlageUebernehmen(0).id;
    speichereDaten();
  });
}

// Sucht auf der Seite nach deutschen Resten: sichtbare Texte, Beschriftungen für Vorleseprogramme und Platzhalter
const deutscheReste = (page) => page.evaluate(() => {
  const woerter = /[äöüßÄÖÜ„“]|\b(und|oder|nicht|kein|keine|noch|Satz|Sätze|Wdh|Woche|Wochen|Tag|Tage|Training läuft|von|zuletzt|heute|gestern|vor|Mo|Di|Mi|Do|Fr|Sa|So|Dez|Dezember|Jan|KW|eigene|Muskel|Muskeln|Gewicht|Datum|Heute|Diese|Neue|Pause|starten|Abbrechen|Speichern)\b/;
  const funde = [];
  const pruefe = (text, wo) => {
    const t = text.replace(/\s+/g, " ").trim();
    if (t === "" || t === "Deutsch" || t.includes("Vulović")) return;
    if (woerter.test(t) || (EN[t] !== undefined && EN[t] !== t)) funde.push(wo + ": " + t);
  };
  const gang = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (gang.nextNode()) {
    const e = gang.currentNode.parentElement;
    if (e.closest("script, style")) continue;
    if (e.closest(".tab") && !e.closest(".tab.sichtbar")) continue;   // andere Bereiche werden erst beim Öffnen neu gezeichnet
    pruefe(gang.currentNode.textContent, e.tagName);
  }
  document.querySelectorAll("[aria-label], [placeholder], [title]").forEach((e) => {
    if (e.closest(".tab") && !e.closest(".tab.sichtbar")) return;
    for (const a of ["aria-label", "placeholder", "title"]) if (e.hasAttribute(a)) pruefe(e.getAttribute(a), a);
  });
  document.querySelectorAll(".tab.sichtbar input[type=text]").forEach((e) => pruefe(e.value, "Feld"));
  return funde;
});

// ===== Vollständigkeit der Liste =====

test("jeder-text-hat-eine-uebersetzung", async (page) => {
  // alle Texte aus T("…"), T(x ? "…" : "…"), mehrzahl(n, "…", "…") und den Attributen data-t…
  const code = QUELLE.split("\n").filter((z) => !/^\s*\/\//.test(z)).join("\n");
  const texte = new Set();
  const lies = (s) => texte.add(JSON.parse('"' + s + '"'));
  const S = '"((?:[^"\\\\]|\\\\.)*)"';
  for (const m of code.matchAll(new RegExp("\\bT\\((?:[^\"()]*\\? *|[^\"()]*=== \"1\" \\? )?" + S + "(?: : " + S + ")?", "g"))) { lies(m[1]); if (m[2] !== undefined) lies(m[2]); }
  for (const m of code.matchAll(new RegExp("\\bmehrzahl\\([^\"]*?" + S + ", " + S, "g"))) { lies(m[1]); lies(m[2]); }
  for (const m of code.matchAll(/data-t(?:-label|-platzhalter)?="([^"]+)"/g)) texte.add(m[1]);
  assert.ok(texte.size > 200, "nur " + texte.size + " Texte gefunden");
  const daten = await page.evaluate(() => [].concat(MUSKELN, GERAETE, UEBUNGEN.map((u) => u.name), vorlagenNamen(), Object.values(FARBTHEMEN), Object.values(FIGUREN), Object.values(TAB_TITEL), EINSTELLUNGS_FELDER.map((f) => f.fehler),
    Object.values(ZYKLUS_ZIELE).flatMap((z) => [z.name, z.text]), Object.values(VORSCHLAG_GRUND)));
  daten.forEach((t) => texte.add(t));
  const en = await page.evaluate(() => EN);
  assert.deepStrictEqual([...texte].filter((t) => en[t] === undefined), [], "fehlt in EN");
  // Zusammengesetzte Schlüssel, die nicht direkt in T("…") stehen
  const indirekt = ["vorne", "hinten"];
  assert.deepStrictEqual(Object.keys(en).filter((t) => !texte.has(t) && !indirekt.includes(t)), [], "steht unbenutzt in EN");
});

test("platzhalter-stimmen-ueberein", async (page) => {
  const falsch = await page.evaluate(() => Object.keys(EN).filter((k) => String(k.match(/\{\w+\}/g) && k.match(/\{\w+\}/g).sort()) !== String(EN[k].match(/\{\w+\}/g) && EN[k].match(/\{\w+\}/g).sort())));
  assert.deepStrictEqual(falsch, []);
});

test("englische-uebungen-eindeutig", async (page) => {
  const namen = await page.evaluate(() => UEBUNGEN.map((u) => EN[u.name]));
  assert.strictEqual(new Set(namen).size, namen.length);
});

test("kein-schluessel-doppelt", async () => {
  const block = QUELLE.slice(QUELLE.indexOf("const EN = {"), QUELLE.indexOf("// Die Sprachen zur Auswahl"));
  const schluessel = [...block.matchAll(/"((?:[^"\\]|\\.)*)": "/g)].map((m) => m[1]);
  assert.deepStrictEqual(schluessel.filter((k, i) => schluessel.indexOf(k) !== i), []);
});

// ===== Alles auf Englisch =====

test("alle-bereiche-englisch", async (page) => {
  await beispiel(page);
  await stelleUm(page, "en");
  assert.deepStrictEqual(await deutscheReste(page), [], "einstellungen");
  for (const tab of TABS) {
    await page.click('nav.leiste button[data-tab="' + tab + '"]');
    assert.deepStrictEqual(await deutscheReste(page), [], tab);
  }
  await page.click('nav.leiste button[data-tab="muskeln"]');
  await page.click('[data-zeitraum="7tage"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "7 Tage");
  await page.evaluate(() => waehleFigurMuskel("Brust"));
  assert.ok((await page.textContent("#figur-info")).startsWith("Chest: "));
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  await page.click('[data-aktion="detail"][data-id="bankdruecken"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Detail");
});

test("leere-app-englisch", async (page) => {
  await stelleUm(page, "en");
  for (const tab of TABS) {
    await page.click('nav.leiste button[data-tab="' + tab + '"]');
    assert.deepStrictEqual(await deutscheReste(page), [], tab);
  }
});

test("training-englisch", async (page) => {
  await beispiel(page);
  await stelleUm(page, "en");
  const fragen = [];
  page.on("dialog", (d) => fragen.push(d.message()));
  await page.evaluate(() => starteSplitTag(daten.aktiverSplitId, daten.splits[0].tage[2].id));
  assert.ok((await page.textContent(".t-label")).includes("Legs"));
  assert.deepStrictEqual(await deutscheReste(page), [], "Übersicht");
  await page.click('.kachel[data-ueb="1"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Übung");
  await page.click(".satz-gross");   // 0 kg: Fehlermeldung
  assert.ok((await page.textContent("#meldung-training")).includes("Please enter a weight"));
  await page.click('[data-aktion="uebersicht"]');
  await page.click('.kachel[data-ueb="0"]');
  await page.click(".satz-gross");
  await page.click('[data-aktion="timer-start"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Pause");
  await page.click('[data-aktion="beenden"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Zusammenfassung");
  assert.ok(fragen.length === 1 && fragen[0].includes("Finish anyway?"), String(fragen));
});

test("auswahl-und-editoren-englisch", async (page) => {
  await beispiel(page);
  await stelleUm(page, "en");
  await page.click('nav.leiste button[data-tab="log"]');
  await page.click('#tab-log [data-aktion="nachtragen"]');
  await page.click('#tab-editor [data-aktion="uebung-neu"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Auswahl");
  await page.click('[data-aktion="eigene-neu"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "eigene Übung");
  await page.click('[data-aktion="eigene-speichern"]');
  assert.strictEqual(await page.textContent("#eigen-meldung"), "Please enter a name.");
  await page.click('[data-aktion="eigene-abbrechen"]');
  await page.click("#auswahl-zu");
  await page.click('[data-aktion="editor-speichern"]');
  assert.strictEqual(await page.textContent("#meldung-editor"), "Please add at least one exercise.");
  await page.click('[data-aktion="editor-abbrechen"]');
  await page.click('nav.leiste button[data-tab="splits"]');
  await page.click('.split-karte[data-id] [data-aktion="bearbeiten"]');
  assert.deepStrictEqual(await deutscheReste(page), [], "Split-Editor");
});

test("offener-timer-wechselt-mit", async (page) => {
  // ein laufendes Training: Leiste und Timer dürfen nach dem Umschalten nicht deutsch bleiben
  await page.evaluate(() => { starteTraining(["klimmzuege"]); zeigeTab("start"); });
  await stelleUm(page, "en");
  assert.strictEqual(await page.textContent("#live-titel"), "Free workout");
  assert.ok((await page.textContent("#live-dauer")).startsWith("Active"));
  await page.click("#live-leiste");
  assert.ok((await page.textContent("#timer-leiste")).includes("Start rest"));
});

// ===== Umschalten, Merken, Voreinstellung =====

test("umschalten-und-zurueck", async (page) => {
  assert.strictEqual(await page.evaluate(() => document.documentElement.lang), "de");
  await stelleUm(page, "en");
  assert.strictEqual(await page.textContent("#tab-einstellungen h2"), "Settings");
  assert.strictEqual(await page.evaluate(() => document.documentElement.lang), "en");
  await page.reload();
  assert.strictEqual(await page.textContent('nav.leiste button[data-tab="fortschritt"] .nav-text'), "Progress");
  await stelleUm(page, "de");
  assert.strictEqual(await page.textContent("#tab-einstellungen h2"), "Einstellungen");
  assert.strictEqual(await page.textContent('nav.leiste button[data-tab="fortschritt"] .nav-text'), "Fortschritt");
});

test("neue-nutzer-handysprache-englisch", async (page) => {
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.sprache), "en");
  assert.strictEqual(await page.textContent("#tab-start h2"), "Home");
}, { locale: "en-US" });

test("neue-nutzer-andere-sprache-englisch", async (page) => {
  assert.strictEqual(await page.evaluate(() => sprache()), "en");
}, { locale: "fr-FR" });

test("alte-daten-bleiben-deutsch", async (page) => {
  // Daten aus v0.4 haben keine Sprache: auch auf einem englischen Handy bleibt die App deutsch
  await page.evaluate(() => { const d = JSON.parse(localStorage.gymlog_daten); delete d.einstellungen.sprache; localStorage.gymlog_daten = JSON.stringify(d); });
  await page.reload();
  assert.strictEqual(await page.evaluate(() => sprache()), "de");
}, { locale: "en-US" });

test("import-behaelt-sprache", async (page) => {
  await stelleUm(page, "en");
  const sicherung = await page.evaluate(() => { const k = JSON.parse(JSON.stringify(daten)); k.einstellungen.sprache = "de"; k.trainings = [{ id: "x", datum: "2026-12-01", start: null, ende: null, uebungen: [{ uebungId: "dips", saetze: [{ wdh: 5, kg: 0 }] }] }]; return JSON.stringify(k); });
  await page.setInputFiles("#import-datei", { name: "s.json", mimeType: "application/json", buffer: Buffer.from(sicherung) });
  await page.waitForSelector("#meldung-sicherung .erfolg");
  assert.strictEqual(await page.textContent("#meldung-sicherung"), "Data imported.");
  assert.strictEqual(await page.evaluate(() => daten.trainings.length), 1);
});

// ===== Zahlen und Datum =====

test("zahlen-und-datum", async (page) => {
  const lies = () => page.evaluate(() => [kgText(62.5), zahlText(1200), datumKurz("2026-12-04"), logDatumText("2026-12-16").replace(/\u00a0/g, " "), zeitraumKalenderwoche("2026-12-16").titel, datumOhneJahr("2026-12-04")]);
  assert.deepStrictEqual(await lies(), ["62,5", "1.200", "04.12.2026", "Mi., 16.12.2026", "KW 51 · 14.–20.12.2026", "04.12."]);
  await stelleUm(page, "en");
  assert.deepStrictEqual(await lies(), ["62.5", "1,200", "4 Dec 2026", "Wed, 16 Dec 2026", "Week 51 · 14–20 Dec 2026", "4 Dec"]);
});

// ===== Eigene Namen und Vorlagen =====

test("eigene-namen-bleiben", async (page) => {
  await page.evaluate(() => {
    daten.eigeneUebungen.push({ id: "eigen-1", name: "Brust", geraet: "Kabel", haupt: ["Brust"], hilfs: [], koerpergewicht: false, eigen: true });
    daten.splits.push({ id: "s1", name: "Mein Plan", tage: [{ id: "d1", name: "Schwerer Tag", uebungen: ["eigen-1"] }] });
    speichereDaten();
  });
  await stelleUm(page, "en");
  assert.strictEqual(await page.evaluate(() => uebungsName("eigen-1")), "Brust");
  await page.click('nav.leiste button[data-tab="splits"]');
  const text = await page.textContent('.split-karte[data-id="s1"]');
  assert.ok(text.includes("Mein Plan") && text.includes("Schwerer Tag"), text);
});

test("vorlagen-namen-wechseln-mit", async (page) => {
  await stelleUm(page, "en");
  await page.evaluate(() => { oeffneSplitEditor(vorlageUebernehmen(0).id); });
  assert.strictEqual(await page.inputValue('#splitedit-liste input[data-tag="2"]'), "Legs");
  // neu getippt und gespeichert: gemerkt wird der deutsche Name der Vorlage, damit beide Sprachen passen
  await page.fill('#splitedit-liste input[data-tag="2"]', "Legs");
  await page.fill('#splitedit-liste input[data-tag="0"]', "My Push");
  await page.click('[data-aktion="splitedit-speichern"]');
  assert.deepStrictEqual(await page.evaluate(() => daten.splits[0].tage.map((t) => t.name)), ["My Push", "Pull", "Beine"]);
  await stelleUm(page, "de");
  await page.click('nav.leiste button[data-tab="splits"]');
  const text = await page.textContent(".split-karte[data-id]");
  assert.ok(text.includes("Beine") && text.includes("My Push"), text);
});

test("suche-findet-beide-sprachen", async (page) => {
  const suche = (t) => page.evaluate((x) => filtereUebungen(x, null).map((u) => u.id), t);
  assert.ok((await suche("bench press")).includes("bankdruecken"));
  assert.ok((await suche("bankdrück")).includes("bankdruecken"));
  await stelleUm(page, "en");
  assert.ok((await suche("bankdrück")).includes("bankdruecken"));
  // die Liste ist nach den englischen Namen sortiert
  const namen = await page.evaluate(() => filtereUebungen("", null).map(nameVon));
  assert.deepStrictEqual(namen, namen.slice().sort((a, b) => a.localeCompare(b, "en")));
});

test("eigene-uebung-doppelt-in-beiden-sprachen", async (page) => {
  const pruefe = (name) => page.evaluate((n) => pruefeEigeneUebung({ name: n, haupt: ["Brust"], hilfs: [] }), name);
  assert.strictEqual(await pruefe("Bench Press"), "Diese Übung gibt es schon.");
  assert.strictEqual(await pruefe("Meine Presse"), null);
});

test("eigene-uebung-auf-englisch-anlegen", async (page) => {
  // gespeichert werden immer die deutschen Namen von Muskel und Gerät, sonst wären die Daten nach dem Umschalten ungültig
  await stelleUm(page, "en");
  await page.evaluate(() => { oeffneUebungsauswahl(() => {}); zeigeEigenesFormular(); });
  await page.fill("#eigen-name", "Ring Row");
  await page.selectOption("#eigen-geraet", { label: "Bodyweight" });
  await page.click('#eigen-haupt .muskel-chip:has-text("Chest")');
  await page.click('[data-aktion="eigene-speichern"]');
  const x = await page.evaluate(() => daten.eigeneUebungen[0]);
  assert.deepStrictEqual([x.geraet, x.haupt], ["Körpergewicht", ["Brust"]]);
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.eigeneUebungen.length), 1);
});

test("split-teilen-ueber-sprachen", async (page) => {
  const link = await page.evaluate(() => splitLink(vorlageUebernehmen(0)));
  await page.evaluate(() => { localStorage.clear(); });
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; daten.splits = []; daten.aktiverSplitId = null; speichereDaten(); });
  await page.goto("about:blank");
  await page.goto(URL_APP + link.slice(link.indexOf("#")));
  const text = await page.textContent(".split-karte[data-id]");
  assert.ok(text.includes("Legs"), text);
  assert.ok((await page.textContent("#meldung-splits")).includes("Split “PPL” added."));
});

test("grosse-schrift-englisch-ohne-ueberlauf", async (page) => {
  await beispiel(page);
  await stelleUm(page, "en");
  await page.evaluate(() => document.documentElement.style.setProperty("--pt", (23 / 17) + "px"));
  for (const tab of TABS) {
    await page.click('nav.leiste button[data-tab="' + tab + '"]');
    assert.strictEqual(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false, tab);
    if (tab === "log") {
      const r = await page.evaluate(() => { const f = document.querySelector(".log-fuss"), k = f.closest(".karte").getBoundingClientRect(); return f.querySelector("button:last-child").getBoundingClientRect().right <= k.right + 0.5 && f.firstChild.getBoundingClientRect().left >= k.left; });
      assert.ok(r, "Fußzeile bleibt in der Karte");
    }
  }
});

laufeTests();

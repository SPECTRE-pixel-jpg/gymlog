// Tests für Schritt 15: Übungsvideos (Zuordnung, Vorschaubilder in Liste und Training, Detailseite).
// Aufruf: node tests/schritt15.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const harness = require("./harness");
const { laufeTests } = harness;

// Wie test(), aber mit kürzerem Zeitlimit: Ein Fehlschlag wartet 6 statt 30 Sekunden
const test = (name, fn) => harness.test(name, async page => { page.setDefaultTimeout(6000); await fn(page); });

// Legt eigene Übungen an
const eigene = (page, namen) => page.evaluate(l => { daten.eigeneUebungen = l.map((name, i) => ({ id: "eigen-" + i, name, haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false, eigen: true })); speichereDaten(); }, namen);

test("medien-zuordnung", async (page) => {
  await eigene(page, ["Breites Rudern", " katana extensions ", "Rudern breit"]);
  const v = await page.evaluate(() => ["bank-dips", "kniebeugen", "kniebeugen-pause", "bankdruecken-pause", "eigen-0", "eigen-1", "eigen-2"].map(id => medienVon(findeUebung(id))?.video ?? null));
  assert.deepStrictEqual(v, [null, "medien/kniebeugen.mp4", "medien/kniebeugen.mp4", "medien/bankdruecken.mp4", "medien/breites-rudern.mp4", "medien/katana-extensions.mp4", null]);
});

test("medien-kennungen-gueltig", async (page) => {
  const { medien, ids } = await page.evaluate(() => ({ medien: MEDIEN, ids: UEBUNGEN.map(x => x.id) }));
  assert.ok(Object.keys(medien).length >= 18);
  for (const [id, dateien] of Object.entries(medien)) {
    assert.ok(ids.includes(id) || ["breites-rudern", "katana-extensions"].includes(id), id);
    assert.deepStrictEqual(dateien, [`medien/${id}.webp`, `medien/${id}.mp4`]);
    for (const d of dateien) assert.ok(fs.statSync(path.join(__dirname, "..", d)).size > 1000, d);
  }
});

// Öffnet die Übungsauswahl; gewaehlt() sagt danach, welche Übung gewählt wurde
const liste = page => page.evaluate(() => { window.gewaehlt = null; oeffneUebungsauswahl(id => { window.gewaehlt = id; }); });
const zeile = id => `#auswahl-liste > .gruppe .auswahl-zeile:has([data-id="${id}"])`;
const training = (page, ids) => page.evaluate(l => starteTraining(l), ids);
const infoOffen = page => page.isVisible("#uebung-info");

test("liste-tipp-auf-name", async (page) => {
  await liste(page);
  await page.click(zeile("latzug") + " .auswahl-eintrag");
  assert.strictEqual(await page.evaluate(() => window.gewaehlt), "latzug");
  assert.strictEqual(await infoOffen(page), false);
});

test("liste-tipp-auf-bild", async (page) => {
  await liste(page);
  await page.click(zeile("latzug") + " .vorschau");
  assert.strictEqual(await page.evaluate(() => window.gewaehlt), null);
  assert.ok(await page.evaluate(() => $("auswahl").classList.contains("offen")));
  assert.ok(await infoOffen(page));
});

test("kachel-zwei-knoepfe", async (page) => {
  await training(page, ["latzug", "bank-dips"]);
  assert.strictEqual(await page.locator("button button").count(), 0);
  for (const teil of [".kachel-name", ".kachel-kreise", ".balken"]) {
    await page.click(`.kachel[data-ueb="1"] ${teil}`);
    assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), 1, teil);
    await page.click('[data-aktion="uebersicht"]');
  }
  await page.click('.kachel[data-ueb="0"] .vorschau');
  assert.ok(await infoOffen(page));
  assert.strictEqual(await page.evaluate(() => daten.laufend.aktiveUebung), null);
});

test("vorschau-ohne-video", async (page) => {
  await training(page, ["bank-dips", "bankdruecken-multipresse"]);
  const sicht = n => page.getAttribute(`.kachel[data-ueb="${n}"] .vorschau svg.figur`, "viewBox");
  assert.deepStrictEqual([await sicht(0), await sicht(1)], ["37 0 35 93", "0 0 35 93"]);
  const mann = await page.innerHTML('.kachel[data-ueb="1"] .vorschau');
  await page.evaluate(() => { daten.einstellungen.figur = "frau"; zeigeTraining(); });
  assert.notStrictEqual(await page.innerHTML('.kachel[data-ueb="1"] .vorschau'), mann);
  // Hauptmuskel kräftig, Hilfsmuskel blass
  const farbe = m => page.getAttribute(`.kachel[data-ueb="0"] [data-muskel="${m}"]`, "fill-opacity");
  assert.strictEqual(await farbe("Trizeps"), "1.000");
});

test("vorschau-bild-kaputt", async (page) => {
  await page.evaluate(() => { MEDIEN.latzug[0] = "medien/gibt-es-nicht.webp"; });
  await training(page, ["latzug"]);
  await page.waitForSelector('.kachel[data-ueb="0"] .vorschau svg.figur');
  assert.strictEqual(await page.locator('.kachel[data-ueb="0"] .vorschau img').count(), 0);
});

test("figuren-erst-beim-scrollen", async (page) => {
  await liste(page);
  await page.waitForSelector("#auswahl-liste .vorschau svg.figur");
  const zahl = await page.locator("#auswahl-liste .vorschau svg.figur").count();
  assert.ok(zahl > 3 && zahl < 40, String(zahl));
  await page.evaluate(() => { const l = $("auswahl-liste"); l.scrollTop = l.scrollHeight; });
  await page.waitForFunction(() => [...document.querySelectorAll("#auswahl-liste .vorschau:not(:has(img))")].pop().querySelector("svg.figur"));
});

test("vorschau-beschriftung", async (page) => {
  await training(page, ["latzug", "bank-dips"]);
  const texte = () => page.$$eval(".kachel .vorschau", l => l.map(e => e.getAttribute("aria-label")));
  assert.deepStrictEqual(await texte(), ["Latzug: Video und Details", "Bankdips: Details"]);
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; zeigeTraining(); });
  assert.deepStrictEqual(await texte(), ["Lat Pulldown: Video and details", "Bench Dips: Details"]);
  const klein = await page.$$eval(".kachel .vorschau", l => l.some(e => e.offsetWidth < 44 || e.offsetHeight < 44));
  assert.strictEqual(klein, false);
});

test("kachel-lange-namen", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: ":root { --pt: 1.36px !important; }" });
  const ids = await page.evaluate(() => UEBUNGEN.slice().sort((a, b) => b.name.length - a.name.length).slice(0, 4).map(x => x.id).concat("schraegbank", "trizepsdruecken"));
  await training(page, ids);
  const raus = await page.$$eval(".kachel[data-ueb]", l => l.filter(k => k.scrollWidth > k.clientWidth || k.querySelector(".kachel-name").scrollWidth > k.querySelector(".kachel-name").clientWidth).map(k => k.textContent));
  assert.deepStrictEqual(raus, []);
});

const info = (page, id) => page.evaluate(i => oeffneUebungsInfo(i), id);

test("info-mit-video", async (page) => {
  await info(page, "schraegbank");
  assert.strictEqual(await page.textContent("#uebung-info h2"), await page.evaluate(() => nameVon(findeUebung("schraegbank"))));
  const v = await page.$eval("#uebung-info video", e => ({ muted: e.muted, loop: e.loop, inline: e.playsInline, poster: e.getAttribute("poster"), src: e.getAttribute("src") }));
  assert.deepStrictEqual(v, { muted: true, loop: true, inline: true, poster: "medien/schraegbank.webp", src: "medien/schraegbank.mp4" });
  await page.waitForFunction(() => document.querySelector("#uebung-info video").currentTime > 0.1);
  const text = await page.textContent("#uebung-info .info-karte");
  assert.ok(text.includes("Hauptmuskel") && text.includes("Hilft mit") && text.includes("Brust"), text);
});

test("info-ohne-video", async (page) => {
  await info(page, "nackenbeugen");
  assert.strictEqual(await page.locator("#uebung-info video").count(), 0);
  assert.strictEqual(await page.locator("#uebung-info .info-karte.gross svg.figur").count(), 2);
  assert.ok(!(await page.textContent("#uebung-info .info-karte")).includes("Hilft mit"));
});

test("info-bestleistungen", async (page) => {
  await info(page, "latzug");
  assert.ok(!(await page.textContent("#uebung-info")).includes("Bestleistungen"));
  await page.evaluate(() => { schliesseUebungsInfo(); daten.trainings.push({ id: "t", datum: "2026-12-20", start: null, ende: null, uebungen: [{ uebungId: "latzug", saetze: [{ wdh: 8, kg: 60 }] }] }); speichereDaten(); });
  await info(page, "latzug");
  const text = await page.textContent("#uebung-info");
  assert.ok(text.includes("Bestleistungen") && text.includes("60"), text);
});

test("info-zurueck-liste", async (page) => {
  await liste(page);
  await page.fill("#auswahl-suche", "druecken");
  await page.fill("#auswahl-suche", "drücken");
  await page.click('.muskel-chip[data-muskel="Brust"]');
  await page.evaluate(() => { $("auswahl-liste").scrollTop = 150; });
  const bild = page.locator("#auswahl-liste .vorschau").nth(5);
  const id = await bild.getAttribute("data-id");
  const vorher = await page.evaluate(() => $("auswahl-liste").scrollTop);
  await bild.click();
  await page.click("#info-zurueck");
  assert.strictEqual(await infoOffen(page), false);
  assert.strictEqual(await page.inputValue("#auswahl-suche"), "drücken");
  assert.strictEqual(await page.textContent(".muskel-chip.aktiv"), "Brust");
  assert.strictEqual(await page.evaluate(() => $("auswahl-liste").scrollTop), vorher);
  assert.strictEqual(await page.evaluate(() => document.activeElement.dataset.id), id, "Fokus zurück auf dem Bild");
});

test("info-zurueck-training", async (page) => {
  await training(page, ["latzug"]);
  await page.evaluate(() => { daten.laufend.uebungen[0].saetze[0].kg = 50; satzFertig(0, 0); });
  const vorher = await page.evaluate(() => localStorage.getItem("gymlog_daten"));
  const dauer = await page.textContent("#training-dauer");
  await page.click('.kachel[data-ueb="0"] .vorschau');
  await page.waitForTimeout(1200);
  await page.click("#info-zurueck");
  assert.strictEqual(await page.evaluate(() => localStorage.getItem("gymlog_daten")), vorher);
  assert.notStrictEqual(await page.textContent("#training-dauer"), dauer, "Zeit läuft weiter");
  assert.ok((await page.textContent(".kachel")).includes("1/3"));
});

test("info-schliessen-stoppt-video", async (page) => {
  await info(page, "latzug");
  await page.click("#info-zurueck");
  assert.strictEqual(await page.locator("video").count(), 0);
});

test("info-schliessen-beim-start", async (page) => {
  // Zurück genau in dem Moment, in dem das Video startet oder scheitert: kein Fehler
  await page.evaluate(() => { oeffneUebungsInfo("latzug"); const v = document.querySelector("#uebung-info video"); schliesseUebungsInfo(); v.dispatchEvent(new Event("playing")); v.dispatchEvent(new Event("error")); });
  assert.strictEqual(await infoOffen(page), false);
});

test("info-schliessen-ohne-tastatur", async (page) => {
  // Safari gibt angetippten Knöpfen keinen Fokus: er liegt noch im Suchfeld und darf nicht dorthin zurück (sonst klappt die Tastatur auf)
  await liste(page);
  await page.focus("#auswahl-suche");
  await info(page, "latzug");
  await page.click("#info-zurueck");
  assert.notStrictEqual(await page.evaluate(() => document.activeElement.id), "auswahl-suche");
});

test("figuren-nach-neustart-im-training", async (page) => {
  await training(page, ["bank-dips", "latzug", "nackenbeugen"]);
  await page.reload();   // die Frage "Fortsetzen?" wird bestätigt
  assert.strictEqual(await page.locator(".kachel .vorschau svg.figur").count(), 2);
  assert.strictEqual(await page.locator(".kachel .vorschau img").count(), 1);
});

test("liste-lange-namen", async (page) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.addStyleTag({ content: ":root { --pt: 1.36px !important; }" });
  await liste(page);
  const raus = await page.$$eval("#auswahl-liste .auswahl-name", l => l.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent));
  assert.deepStrictEqual(raus, []);
});

test("info-kein-update", async (page) => {
  assert.strictEqual(await page.evaluate(() => appIstRuhig()), true);
  await info(page, "latzug");
  assert.strictEqual(await page.evaluate(() => appIstRuhig()), false);
  await page.click("#info-zurueck");
  assert.strictEqual(await page.evaluate(() => appIstRuhig()), true);
});

test("info-bewegung-reduzieren", async (page) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await info(page, "latzug");
  await page.waitForTimeout(300);
  assert.strictEqual(await page.$eval("#uebung-info video", v => v.paused && !v.autoplay), true);
  await page.click('button[aria-label="Video abspielen"]');
  await page.waitForFunction(() => document.querySelector("#uebung-info video").currentTime > 0.1);
  assert.strictEqual(await page.isVisible('button[aria-label="Video abspielen"]'), false);
});

test("info-abspielen-abgelehnt", async (page) => {
  await page.evaluate(() => { HTMLMediaElement.prototype.play = () => Promise.reject(new DOMException("nein", "NotAllowedError")); });
  await info(page, "latzug");
  await page.waitForSelector('button[aria-label="Video abspielen"]', { state: "visible" });
});

test("info-englisch", async (page) => {
  await page.evaluate(() => { daten.einstellungen.sprache = "en"; speichereDaten(); wendeSpracheAn(); });
  await info(page, "latzug");
  const text = await page.innerText("#uebung-info");
  assert.ok(/Back/.test(text) && /Primary muscle/.test(text) && /Also works/.test(text), text);
});

laufeTests();

// Tests für Schritt 15: Übungsvideos (Zuordnung, Vorschaubilder in Liste und Training, Detailseite).
// Aufruf: node tests/schritt15.test.js [Namensfilter]
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const { test, laufeTests } = require("./harness");

// Legt eigene Übungen an
const eigene = (page, namen) => page.evaluate(l => { daten.eigeneUebungen = l.map((name, i) => ({ id: "eigen-" + i, name, haupt: ["Brust"], hilfs: [], geraet: "Kabel", koerpergewicht: false, eigen: true })); speichereDaten(); }, namen);

test("medien-zuordnung", async (page) => {
  await eigene(page, ["Breites Rudern", " katana extensions ", "Rudern breit"]);
  const v = await page.evaluate(() => ["bank-dips", "kniebeugen", "kniebeugen-pause", "eigen-0", "eigen-1", "eigen-2"].map(id => medienVon(findeUebung(id))?.video ?? null));
  assert.deepStrictEqual(v, [null, "medien/kniebeugen.mp4", "medien/kniebeugen.mp4", "medien/breites-rudern.mp4", "medien/katana-extensions.mp4", null]);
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

laufeTests();

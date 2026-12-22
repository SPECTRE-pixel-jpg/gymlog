// Tests für Schritt 6: Körperfigur (body-muscles), Dashboard mit Rekorden und kleiner Figur, zwei kleine Korrekturen.
// Aufruf: node tests/schritt6.test.js [Namensfilter]
const assert = require("node:assert");
const { test, laufeTests } = require("./harness");

// Legt ein Training mit einer Übung an (saetze: [[wdh, kg], ...])
async function legeTraining(page, id, datum, uebungId, saetze) {
  await page.evaluate(([i, d, u, s]) => {
    daten.trainings.push({ id: i, datum: d, start: null, ende: null, uebungen: [{ uebungId: u, saetze: s.map(([wdh, kg]) => ({ wdh, kg })) }] });
    speichereDaten();
  }, [id, datum, uebungId, saetze]);
}
// Datum relativ zum Montag der aktuellen Woche (negativ = früher)
const ab = (page, n) => page.evaluate((x) => datumPlusTage(wochenStart(datumText(new Date())), x), n);
// Datum relativ zu heute
const heuteAb = (page, n) => page.evaluate((x) => datumPlusTage(datumText(new Date()), x), n);
const ueberlaeuft = (page) => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
const zeigeMuskelTab = (page) => page.click('nav.leiste button[data-tab="muskeln"]');
// Füllung und Deckkraft aller Pfade eines Muskels
const pfade = (page, muskel, wurzel) => page.evaluate(([m, w]) => Array.from(document.querySelectorAll((w || "") + ' path[data-muskel="' + m + '"]')).map((p) => ({ fill: p.getAttribute("fill"), op: Number(p.getAttribute("fill-opacity")) })), [muskel, wurzel]);

// ===== Zuordnung und Figur (Logik) =====

test("zuordnung-vollstaendig", async (page) => {
  const r = await page.evaluate(() => {
    const ergebnis = { vorne: {}, hinten: {}, unbekannt: [] };
    BodyMuscles.FRONT_MUSCLES.forEach((m) => { const x = muskelFuerFigurId(m.id); if (x) ergebnis.vorne[x] = (ergebnis.vorne[x] || 0) + 1; else ergebnis.unbekannt.push(m.id); });
    BodyMuscles.BACK_MUSCLES.forEach((m) => { const x = muskelFuerFigurId(m.id); if (x) ergebnis.hinten[x] = (ergebnis.hinten[x] || 0) + 1; else ergebnis.unbekannt.push(m.id); });
    ergebnis.muskeln = MUSKELN;
    return ergebnis;
  });
  r.muskeln.forEach((m) => assert.ok((r.vorne[m] || 0) + (r.hinten[m] || 0) > 0, "kein Pfad für " + m));
  ["Po", "Beine hinten"].forEach((m) => assert.ok(r.hinten[m] > 0 && !r.vorne[m], m + " nur hinten"));
  assert.ok(r.hinten["Waden"] > 0, "Waden hinten");
  ["Brust", "Bauch", "Beine vorne"].forEach((m) => assert.ok(r.vorne[m] > 0 && !r.hinten[m], m + " nur vorne"));
  // alles, was keinem Muskel gehört, sind neutrale Körperteile
  r.unbekannt.forEach((id) => assert.ok(/^(head|face|hand|foot|knee|elbow|spine)/.test(id), "unzugeordnete ID " + id));
  assert.strictEqual(await page.evaluate(() => muskelFuerFigurId("head")), null);
});

test("figur-staerke", async (page) => {
  const r = await page.evaluate(() => {
    const ops = (s) => Array.from(new DOMParser().parseFromString(figurSvg("vorne", { Brust: s }, "gross"), "text/html").querySelectorAll('path[data-muskel="Brust"]')).map((p) => ({ fill: p.getAttribute("fill"), op: Number(p.getAttribute("fill-opacity")) }));
    const neutral = new DOMParser().parseFromString(figurSvg("vorne", {}, "klein"), "text/html").querySelectorAll("path:not([data-muskel])");
    return { null: ops(0), schwach: ops(0.2), stark: ops(0.9), anzahlNeutral: neutral.length, neutralFill: neutral[0].getAttribute("fill") };
  });
  assert.ok(r.null.length >= 2);
  assert.ok(r.null.every((p) => p.fill === "#B5B5BC"));
  assert.ok(r.schwach.every((p) => p.fill === "#D2491C" && Math.abs(p.op - 0.4) < 0.001));
  assert.ok(r.stark.every((p) => Math.abs(p.op - 0.925) < 0.001));
  assert.ok(r.anzahlNeutral > 0 && r.neutralFill === "#E3E2E6");
});

test("figur-faerbung", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60], [8, 60]]);
  await zeigeMuskelTab(page);
  const brust = await pfade(page, "Brust", "#tab-muskeln");
  assert.ok(brust.length >= 4);
  assert.ok(brust.every((p) => p.fill === "#D2491C" && p.op > 0.25));
  const beine = await pfade(page, "Beine vorne", "#tab-muskeln");
  assert.ok(beine.length >= 2 && beine.every((p) => p.fill === "#B5B5BC"));
});

// ===== Weibliche Figur =====

test("figur-weiblich-umschalten", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60], [8, 60]]);
  const formen = (wurzel) => page.evaluate((w) => Array.from(document.querySelectorAll(w + " svg.figur path")).map((p) => p.getAttribute("d")).join("|"), wurzel);
  const waehle = async (figur) => {
    await page.evaluate(() => zeigeTab("einstellungen"));
    await page.click('[data-aktion="figur"][data-figur="' + figur + '"]');
    assert.strictEqual(await page.locator('[data-figur="' + figur + '"]').getAttribute("aria-checked"), "true");
  };
  const lies = async () => {
    await page.evaluate(() => zeigeTab("start"));
    const start = await formen("#start-figur-karte");
    await zeigeMuskelTab(page);
    return { start, muskeln: await formen("#tab-muskeln") };
  };
  const mann = await lies();
  await waehle("frau");
  const frau = await lies();
  assert.ok(frau.start && frau.start !== mann.start, "Start wechselt");
  assert.ok(frau.muskeln && frau.muskeln !== mann.muskeln, "Muskeln wechselt");
  assert.ok((await pfade(page, "Brust", "#tab-muskeln")).every((p) => p.fill === "#D2491C" && p.op > 0.25));
  await page.locator('#tab-muskeln path[data-muskel="Brust"]').first().click();
  assert.ok((await page.locator("#figur-info").innerText()).startsWith("Brust:"));
  await page.reload();
  assert.strictEqual(await page.evaluate(() => daten.einstellungen.figur), "frau", "bleibt gespeichert");
  await waehle("mann");
  assert.deepStrictEqual(await lies(), mann);
});

test("figur-weiblich-gleiche-muskeln", async (page) => {
  const r = await page.evaluate(() => [true, false].map((vorne) => {
    const alt = vorne ? BodyMuscles.FRONT_MUSCLES : BodyMuscles.BACK_MUSCLES, neu = frauFlaechen(vorne);
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    document.body.appendChild(svg);
    const rahmen = neu.map((m) => { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", m.path); svg.appendChild(p); const b = p.getBBox(); return [b.x, b.y, b.x + b.width, b.y + b.height, b.width * b.height]; });
    svg.remove();
    return { ids: alt.every((m, i) => neu[i].id === m.id), extra: neu.slice(alt.length).map((m) => muskelFuerFigurId(m.id)), kaputt: neu.some((m) => /NaN|undefined/.test(m.path)), rahmen, links: vorne ? 0 : 37 };
  }));
  r.forEach((s) => {
    assert.ok(s.ids && !s.kaputt);
    assert.ok(s.extra.length > 0 && s.extra.every((x) => x === null), "Haare sind kein Muskel");
    s.rahmen.forEach((b) => assert.ok(b[0] >= s.links && b[2] <= s.links + 35 && b[1] >= 0 && b[3] <= 93 && b[4] > 0, "im Bild: " + b));
  });
});

test("figur-alte-daten-und-import", async (page) => {
  const r = await page.evaluate(() => ["frau", "mann", undefined, "quatsch"].map((figur) => pruefeEinstellungen({ figur }, 2).figur));
  assert.deepStrictEqual(r, ["frau", "mann", "mann", "mann"]);
});

// ===== Muskeln-Tab =====

test("figur-gross-layout", async (page) => {
  await zeigeMuskelTab(page);
  const r = await page.evaluate(() => {
    const s = Array.from(document.querySelectorAll("#tab-muskeln .figur-gross svg")).map((e) => { const b = e.getBoundingClientRect(); return { w: b.width, h: b.height, l: b.left, r: b.right }; });
    const liste = document.getElementById("muskeln-liste").getBoundingClientRect().top;
    const seg = document.querySelector("#tab-muskeln .segment").getBoundingClientRect().bottom;
    return { s, liste, seg, fig: document.querySelector("#tab-muskeln .figur-gross").getBoundingClientRect().top, legende: !!document.querySelector("#tab-muskeln .figur-legende") };
  });
  assert.strictEqual(r.s.length, 2);
  r.s.forEach((x) => { assert.ok(x.w > 140 && x.w < 180, "Breite " + x.w); assert.ok(x.l >= 0 && x.r <= 390); });
  assert.ok(r.fig > r.seg - 1 && r.fig < r.liste, "Figur zwischen Umschalter und Liste");
  assert.ok(r.legende);
  assert.strictEqual(await ueberlaeuft(page), false);
});

test("figur-tippen", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60], [8, 60]]);
  await zeigeMuskelTab(page);
  const klick = (m) => page.evaluate((x) => document.querySelector('#tab-muskeln path[data-muskel="' + x + '"]').dispatchEvent(new MouseEvent("click", { bubbles: true })), m);
  await klick("Brust");
  const info = (await page.locator("#figur-info").innerText()).trim();
  assert.ok(/^Brust: .+ eff\. Sätze · 1× trainiert$/.test(info), info);
  assert.ok(await page.locator('.muskel-zeile[data-muskel="Brust"]').evaluate((e) => e.classList.contains("hervor")));
  assert.ok(await page.locator('#tab-muskeln path[data-muskel="Brust"].gewaehlt').count() >= 2);
  await klick("Waden");
  assert.strictEqual((await page.locator("#figur-info").innerText()).trim(), "Waden: nicht trainiert");
  assert.strictEqual(await page.locator(".muskel-zeile.hervor").count(), 0);
});

test("figur-folgt-zeitraum", async (page) => {
  await legeTraining(page, "t1", await ab(page, -7), "bankdruecken", [[8, 60]]);   // Vorwoche
  await zeigeMuskelTab(page);
  assert.ok((await pfade(page, "Brust", "#tab-muskeln")).every((p) => p.fill === "#B5B5BC"));
  await page.click('[data-aktion="woche-zurueck"]');
  assert.ok((await pfade(page, "Brust", "#tab-muskeln")).every((p) => p.fill === "#D2491C"));
});

test("figur-offline-muskeln", async (page) => {
  await zeigeMuskelTab(page);
  assert.ok((await page.locator("#tab-muskeln").innerText()).includes("Körperfigur braucht Internet beim Öffnen der App."));
  assert.strictEqual(await page.locator("#tab-muskeln svg.figur").count(), 0);
  assert.strictEqual(await page.locator("#muskeln-liste").count(), 1);
}, { offline: true });

// ===== Dashboard =====

// Drei Rekord-Trainings: Bankdrücken (heute-2), Kniebeugen (gestern), Bankdrücken (heute)
async function rekordTrainings(page) {
  await legeTraining(page, "a1", await heuteAb(page, -20), "bankdruecken", [[8, 60]]);
  await legeTraining(page, "a2", await heuteAb(page, -10), "kniebeugen", [[5, 90]]);
  await legeTraining(page, "b1", await heuteAb(page, -3), "bankdruecken", [[8, 62.5]]);
  await legeTraining(page, "b2", await heuteAb(page, -1), "kniebeugen", [[5, 100]]);
  await legeTraining(page, "b3", await heuteAb(page, 0), "bankdruecken", [[8, 65]]);
}

test("rekorde-logik", async (page) => {
  await rekordTrainings(page);
  const r = await page.evaluate(() => ({ drei: letzteRekorde(3), alle: letzteRekorde(10) }));
  assert.strictEqual(r.drei.length, 3);
  assert.deepStrictEqual(r.drei.map((x) => x.text), ["Bankdrücken 65 kg", "Kniebeugen 100 kg", "Bankdrücken 62,5 kg"].map((t) => t.replace(" kg", " kg")));
  assert.deepStrictEqual(r.drei.map((x) => x.uebungId), ["bankdruecken", "kniebeugen", "bankdruecken"]);
  assert.strictEqual(r.alle.length, 3);   // das erste Training je Übung hat keinen Vorgänger, also keinen Rekord
  assert.strictEqual(r.drei[0].datum, await heuteAb(page, 0));
});

test("rekorde-1rm-und-wdh-text", async (page) => {
  // gleiches Gewicht, mehr Wdh: Wdh-Rekord; höheres 1RM ohne höheres Gewicht: 1RM-Rekord
  await legeTraining(page, "a", await heuteAb(page, -9), "bankdruecken", [[5, 100]]);
  await legeTraining(page, "b", await heuteAb(page, -5), "bankdruecken", [[8, 100]]);
  await legeTraining(page, "c", await heuteAb(page, -9), "klimmzuege", [[6, 0]]);
  await legeTraining(page, "d", await heuteAb(page, -2), "klimmzuege", [[9, 0]]);
  const t = await page.evaluate(() => letzteRekorde(5).map((x) => x.text));
  assert.ok(t.some((x) => x === "Klimmzüge 9 Wdh"), t.join("|"));
  assert.ok(t.some((x) => x === "Bankdrücken 1RM ≈ 127 kg"), t.join("|"));
});

test("dashboard-rekorde", async (page) => {
  await rekordTrainings(page);
  await page.evaluate(() => zeigeStart());
  const zeilen = await page.locator("#start-rekorde .dash-rekord").allInnerTexts();
  assert.strictEqual(zeilen.length, 3);
  assert.ok(zeilen[0].includes("Bankdrücken 65") && zeilen[0].includes("heute"), zeilen[0]);
  assert.ok(zeilen[1].includes("Kniebeugen 100") && zeilen[1].includes("gestern"), zeilen[1]);
  assert.ok(zeilen[2].includes("vor 3 Tagen"), zeilen[2]);
  assert.ok((await page.locator("#start-rekorde").innerText()).includes("Rekorde"));
});

test("dashboard-rekorde-leer", async (page) => {
  await page.evaluate(() => zeigeStart());
  assert.ok((await page.locator("#start-rekorde").innerText()).includes("Noch keine Rekorde – leg los!"));
});

test("dashboard-layout", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await page.evaluate(() => zeigeStart());
  const r = await page.evaluate(() => {
    const b = (s) => document.querySelector(s).getBoundingClientRect();
    return { held: b("#tab-start .held"), rek: b("#start-rekorde"), fig: b("#start-figur-karte"), kachel: b("#start-trainings").top, svg: b("#start-figur-karte svg.figur"), meta: document.querySelector("#start-figur-karte .karte-meta").textContent, kw: kalenderwoche(datumText(new Date())) };
  });
  // wie die Health-Übersicht (Design vom 16.12.2026): Heute-Karte, darunter die Muskeln (seit 22.12.2026), "Diese Woche" und die Rekorde
  assert.ok(r.kachel > r.held.bottom, "Wochen-Karten unter der Heute-Karte");
  assert.ok(r.fig.top > r.held.bottom && r.fig.bottom < r.kachel && r.rek.top > r.kachel, "Muskeln vor den Wochen-Karten, Rekorde darunter");
  assert.ok(Math.abs(r.rek.width - r.fig.width) < 1 && r.fig.right <= 390, "volle Breite");
  assert.ok(r.svg.height >= 150 && r.svg.height <= 180, "Höhe " + r.svg.height);
  assert.strictEqual(r.meta, "KW " + r.kw);
  assert.strictEqual(await ueberlaeuft(page), false);
});

test("dashboard-figur-drehen", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await page.evaluate(() => zeigeStart());
  const seite = () => page.locator("#start-figur-karte .figur-seite").textContent();
  assert.strictEqual((await seite()).trim(), "vorne");
  assert.ok((await pfade(page, "Brust", "#start-figur-karte")).length > 0);
  await page.click('#start-figur-karte [data-aktion="figur-drehen"]');
  assert.strictEqual((await seite()).trim(), "hinten");
  assert.strictEqual((await pfade(page, "Brust", "#start-figur-karte")).length, 0);
  assert.ok((await pfade(page, "Po", "#start-figur-karte")).length > 0);
  await page.click('#start-figur-karte [data-aktion="figur-drehen"]');
  assert.strictEqual((await seite()).trim(), "vorne");
});

test("figur-offline", async (page) => {
  await legeTraining(page, "t1", await ab(page, 0), "bankdruecken", [[8, 60]]);
  await page.evaluate(() => zeigeStart());
  const text = await page.locator("#tab-start").innerText();
  assert.ok(text.includes("Körperfigur braucht Internet beim Öffnen der App."));
  assert.ok(text.includes("Rekorde") && /diese woche/i.test(text));
  assert.strictEqual(await page.locator("#start-trainings").count(), 1);
  assert.strictEqual(await page.locator("#btn-start-training").count(), 1);
}, { offline: true });

test("dashboard-breite", async (page) => {
  await rekordTrainings(page);
  await page.evaluate(() => { daten.aktiverSplitId = null; zeigeStart(); });
  assert.strictEqual(await ueberlaeuft(page), false);
  await page.click('#start-figur-karte [data-aktion="figur-drehen"]');
  assert.strictEqual(await ueberlaeuft(page), false);
  await zeigeMuskelTab(page);
  assert.strictEqual(await ueberlaeuft(page), false);
});

test("start-nach-laden-mit-figur", async (page) => {
  // die Bibliothek läuft erst nach dem App-Script: die Startseite muss sich danach mit Figur neu zeichnen
  await page.reload();
  await page.waitForFunction(() => document.querySelector("#start-figur-karte svg") !== null);
});

// ===== Kleine Korrekturen =====

test("fortschritt-koerpergewicht-wdh", async (page) => {
  await legeTraining(page, "t1", "2026-12-07", "klimmzuege", [[8, 0], [12, 0]]);
  await legeTraining(page, "t2", "2026-12-08", "dips", [[8, 0]]);
  await legeTraining(page, "t3", "2026-12-09", "dips", [[6, 10]]);
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  const wert = (id) => page.locator('[data-aktion="detail"][data-id="' + id + '"] .fortschritt-gewicht').innerText();
  assert.strictEqual((await wert("klimmzuege")).trim(), "12 Wdh");
  assert.strictEqual((await wert("dips")).replace(/\s/g, " ").trim(), "+10 kg");   // mit Zusatzgewicht bleibt es beim Gewicht
});

test("volumen-vorwoche-bis-heute", async (page) => {
  // Vorwoche: 1000 kg am Montag, 5000 kg am Sonntag; diese Woche am Montag 1100 kg (nur wenn Montag nicht in der Zukunft liegt: tut er nie)
  await legeTraining(page, "v1", await ab(page, -7), "bankdruecken", [[10, 100]]);
  await legeTraining(page, "v2", await ab(page, -1), "bankdruecken", [[10, 500]]);
  await legeTraining(page, "d1", await ab(page, 0), "bankdruecken", [[10, 110]]);
  await page.click('nav.leiste button[data-tab="fortschritt"]');
  const r = await page.evaluate(() => ({ idx: (new Date().getDay() + 6) % 7 }));
  // am Sonntag zählt die ganze Vorwoche mit (6000), sonst nur der Montag (1000)
  const davor = r.idx === 6 ? 6000 : 1000;
  const erwartet = Math.round((1100 - davor) / davor * 100);
  const text = (await page.locator("#stat-volumen").locator("xpath=..").innerText()).replace(/\s+/g, " ");
  const prozent = (erwartet > 0 ? "+" + erwartet : erwartet < 0 ? "−" + (-erwartet) : "±0") + " %";
  assert.ok(text.includes(prozent + " zur Vorwoche"), text + " erwartet " + prozent);
});

test("rekorde-linear-gleiche-ausgabe", async (page) => {
  // die alte (quadratische) Fassung als Vergleich: gleiche Ausgabe auf gemischten Daten, auch mit Körpergewicht und gleichem Datum
  const r = await page.evaluate(() => {
    const alt = function (anzahl) {
      const liste = [];
      const training = trainingsChronologisch().reverse();
      for (let i = 0; i < training.length && liste.length < anzahl; i++) {
        const rekorde = neueRekorde(training[i].id);
        const ids = [];
        rekorde.forEach(function (x) { if (ids.indexOf(x.uebungId) < 0) ids.push(x.uebungId); });
        ids.forEach(function (id) {
          if (liste.length >= anzahl) return;
          const x = findeUebung(id);
          const eigene = rekorde.filter(function (y) { return y.uebungId === id; });
          const finde = function (art) { return eigene.find(function (y) { return y.art === art; }); };
          const y = finde("gewicht") || (x && x.koerpergewicht ? null : finde("1rm")) || finde("wdh");
          if (!y) return;
          const name = uebungsName(id);
          let text = name + " " + y.neu;
          if (y.art === "1rm") text = name + " 1RM " + y.neu;
          if (y.art === "wdh") text = name + " " + y.neu.replace(" bei Körpergewicht", "");
          liste.push({ uebungId: id, text: text, datum: training[i].datum });
        });
      }
      return liste;
    };
    let seed = 7;
    const zufall = (n) => { seed = (seed * 16807) % 2147483647; return seed % n; };
    const ids = ["bankdruecken", "kniebeugen", "bank-dips", "crunches"];
    for (let i = 0; i < 60; i++) {
      daten.trainings.push({ id: "z" + i, datum: "2026-0" + (1 + zufall(9)) + "-1" + zufall(9), start: null, ende: null,
        uebungen: [1 + zufall(2), 1].map((_, k) => ({ uebungId: ids[zufall(4)], saetze: [{ wdh: 1 + zufall(12), kg: zufall(5) * 2.5 + 40 }, { wdh: 1 + zufall(12), kg: zufall(5) * 2.5 + 40 }] })) });
    }
    return [3, 1, 10, 100].map((n) => JSON.stringify(letzteRekorde(n)) === JSON.stringify(alt(n)) && letzteRekorde(n).length > 0 || n === 100);
  });
  assert.deepStrictEqual(r, [true, true, true, true]);
});

test("rekorde-300-trainings-schnell", async (page) => {
  const ms = await page.evaluate(() => {
    for (let i = 0; i < 300; i++) {
      const d = new Date(2026, 0, 1 + i);
      daten.trainings.push({ id: "p" + String(i).padStart(3, "0"), datum: datumText(d), start: null, ende: null,
        uebungen: ["bankdruecken", "kniebeugen", "rudern-kabel", "bank-dips"].map((u) => ({ uebungId: u, saetze: [{ wdh: 8, kg: 60 }, { wdh: 8, kg: 60 }, { wdh: 8, kg: 60 }] })) });
    }
    const t0 = performance.now();
    zeigeStart();
    return performance.now() - t0;
  });
  assert.ok(ms < 150, "Start dauerte " + Math.round(ms) + " ms");
});

// ===== Orange wie in Health (Video vom 17.12.2026) =====

// Farbe eines Bildschirmpunkts (aus einem Screenshot gelesen)
async function farbeBei(page, x, y) {
  const png = (await page.screenshot({ clip: { x, y, width: 1, height: 1 } })).toString("base64");
  return page.evaluate(async (b) => { const i = new Image(); i.src = "data:image/png;base64," + b; await i.decode(); const c = document.createElement("canvas"); c.width = c.height = 1; const g = c.getContext("2d"); g.drawImage(i, 0, 0); return Array.from(g.getImageData(0, 0, 1, 1).data.slice(0, 3)); }, png);
}

test("start-herunterziehen-orange", async (page) => {
  // Gummiband-Effekt nachstellen: die ganze Seite rutscht 150 px nach unten, oben wird der Bereich über dem Seitenanfang sichtbar
  await page.evaluate(() => { document.body.style.transform = "translateY(150px)"; });
  assert.deepStrictEqual(await farbeBei(page, 200, 40), [242, 181, 151], "über dem Seitenanfang Orange statt Grau");
  await page.click('nav.leiste button[data-tab="log"]');
  const grau = await farbeBei(page, 200, 40);
  assert.ok(grau.every((w, i) => Math.abs(w - [239, 237, 240][i]) <= 2), "in anderen Bereichen bleibt es grau: " + grau);
});

test("oberkante-farbe-folgt-scrollen", async (page) => {
  const meta = () => page.evaluate(() => document.querySelector('meta[name="theme-color"]').content);
  assert.strictEqual(await meta(), "#F2B597");
  await page.evaluate(() => { document.body.style.minHeight = "3000px"; window.scrollTo(0, 600); });
  await page.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === "#EFEDF0");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForFunction(() => document.querySelector('meta[name="theme-color"]').content === "#F2B597");
  await page.click('nav.leiste button[data-tab="muskeln"]');
  assert.strictEqual(await meta(), "#EFEDF0");
});

laufeTests();

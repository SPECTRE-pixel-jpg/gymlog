// Tests für Schritt 19: Nutzung zählen (App) und die Liste dazu (nutzung.html).
// Aufruf: node tests/schritt19.test.js [Namensfilter]
const assert = require("node:assert");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const harness = require("./harness");
const test = (name, fn, opts) => harness.test(name, async (page, fb) => { page.setDefaultTimeout(6000); await fn(page, fb); }, opts);
const MIT = { buddys: true, nutzung: true };

const fertig = page => page.evaluate(() => nutzungKette.then(() => {}));
const stand = page => page.evaluate(() => JSON.parse(localStorage.getItem("gymlog_nutzung")));
const werte = f => Object.fromEntries(Object.entries(f).map(([k, w]) => [k, w.stringValue]));

test("nutzung-zaehlt-ab-dem-ersten-oeffnen-ohne-frage", async (page, fb) => {
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 1);
  assert.ok(!(await page.innerText("#tab-start")).includes("mitzählen"));
  assert.strictEqual((await stand(page)).erlaubt, true);
}, MIT);

test("nutzung-schickt-genau-einen-eintrag", async (page, fb) => {
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 1);
  const [id, felder] = [...fb.nutzung][0];
  const heute = await page.evaluate(() => heuteDatum());
  const version = await page.evaluate(() => APP_VERSION);
  assert.match(id, /^[A-Za-z0-9_-]{22}$/);
  const { system, ...rest } = werte(felder);
  assert.ok(["Windows", "Linux", "Mac"].includes(system), system);
  assert.deepStrictEqual(rest, { zuerst: heute, zuletzt: heute, browser: "Chrome", modus: "Browser", version });
  // am selben Tag nicht noch einmal
  const vorher = fb.anfragen.length;
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.anfragen.length, vorher);
  assert.strictEqual(fb.konten.size, 0);
}, MIT);

test("nutzung-neuer-tag-gleicher-eintrag", async (page, fb) => {
  await fertig(page);
  await page.evaluate(() => {
    const n = JSON.parse(localStorage.getItem("gymlog_nutzung"));
    localStorage.setItem("gymlog_nutzung", JSON.stringify({ ...n, zuerst: "2026-01-02", gesendet: "alt" }));
  });
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 1);
  const e = werte([...fb.nutzung.values()][0]);
  assert.strictEqual(e.zuerst, "2026-01-02");
  assert.strictEqual(e.zuletzt, await page.evaluate(() => heuteDatum()));
}, MIT);

test("nutzung-aus-bleibt-aus", async (page, fb) => {
  await fertig(page);
  await page.evaluate(() => setzeNutzung(false));
  await fertig(page);
  const vorher = fb.anfragen.length;
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.anfragen.length, vorher);
  assert.strictEqual(fb.nutzung.size, 0);
  assert.deepStrictEqual(await stand(page), { erlaubt: false, loeschen: [] });
}, MIT);

test("nutzung-ausschalten-loescht", async (page, fb) => {
  await fertig(page);
  await page.evaluate(() => zeigeTab("einstellungen"));
  await page.fill("#set-satzziel", "12");
  assert.ok((await page.innerText("#buddys-fuss")).includes("Trainings bleiben auf diesem Gerät."));
  await page.click('[data-nutzung="aus"]');
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 0);
  assert.strictEqual(await page.inputValue("#set-satzziel"), "12");
  assert.strictEqual(await page.getAttribute('[data-nutzung="aus"]', "aria-checked"), "true");
  assert.deepStrictEqual(await stand(page), { erlaubt: false, loeschen: [] });
}, MIT);

test("nutzung-ohne-netz-spaeter", async (page, fb) => {
  await fertig(page);
  // ohne Netz zum ersten Mal geöffnet: der Eintrag kommt beim nächsten Öffnen
  fb.nutzung.clear();
  fb.aus = true;
  await page.evaluate(() => localStorage.removeItem("gymlog_nutzung"));
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 0);
  fb.aus = false;
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 1);
  // ausschalten ohne Netz: gelöscht wird beim nächsten Öffnen
  fb.aus = true;
  await page.evaluate(() => setzeNutzung(false));
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 1);
  fb.aus = false;
  await page.reload();
  await fertig(page);
  assert.strictEqual(fb.nutzung.size, 0);
}, MIT);

test("nutzung-geraete-erkennen", async page => {
  const r = await page.evaluate(() => {
    const pruefe = ua => {
      Object.defineProperty(navigator, "userAgent", { value: ua, configurable: true });
      Object.defineProperty(navigator, "platform", { value: "", configurable: true });
      const g = geraeteAngaben();
      return g.system + " " + g.browser;
    };
    return [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/140.0 Mobile/15E148 Safari/604.1",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0",
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0"
    ].map(pruefe);
  });
  assert.deepStrictEqual(r, ["iPhone Safari", "iPhone Safari", "iPhone Chrome", "Android Samsung", "Android Chrome", "Windows Edge", "Windows Firefox"]);
}, MIT);

test("nutzung-nicht-in-der-sicherung", async page => {
  const id = (await stand(page)).id;
  assert.ok(id && !(await page.evaluate(() => JSON.stringify(daten))).includes(id));
}, MIT);

test("nutzung-englisch", async page => {
  assert.deepStrictEqual(await harness.deutscheReste(page), []);
  await page.evaluate(() => zeigeTab("einstellungen"));
  assert.deepStrictEqual(await harness.deutscheReste(page), []);
}, { ...MIT, locale: "en-US" });

test("nutzung-aus-bei-datei-und-vorschau", async page => {
  assert.strictEqual(await stand(page), null);
  await page.evaluate(() => zeigeTab("einstellungen"));
  assert.strictEqual(await page.locator("[data-nutzung]").count(), 0);
});

// ----- Liste (nutzung.html) -----
const LISTE = pathToFileURL(path.join(__dirname, "..", "nutzung.html")).href;
const eintrag = (id, zuerst, zuletzt, system, browser, modus, version) => ({ name: "projects/p/databases/(default)/documents/nutzung/" + id,
  fields: Object.fromEntries(Object.entries({ zuerst, zuletzt, system, browser, modus, version }).map(([k, w]) => [k, { stringValue: w }])) });

async function oeffneListe(page, status, seiten) {
  const json = (route, s, j) => route.fulfill({ status: s, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, contentType: "application/json", body: JSON.stringify(j) });
  await page.context().route("https://identitytoolkit.googleapis.com/**", route => json(route, 200, { idToken: "t", refreshToken: "r", localId: "leser-1" }));
  await page.context().route("https://securetoken.googleapis.com/**", route => json(route, 200, { id_token: "t", refresh_token: "r", user_id: "leser-1" }));
  await page.context().route("https://firestore.googleapis.com/**", route => {
    const marke = new URL(route.request().url()).searchParams.get("pageToken");
    return json(route, status, status === 200 ? seiten[Number(marke || 0)] : { error: { code: status } });
  });
  await page.goto(LISTE);
}

test("liste-zeigt-geraete-und-zahlen", async page => {
  const tag = await page.evaluate(() => [0, -3, -20, -90].map(n => datumPlusTage(heuteDatum(), n)));
  await oeffneListe(page, 200, [
    { documents: [eintrag("AAAAAAxxxxxxxxxxxxxxxx", tag[3], tag[2], "Android", "Chrome", "Browser", "0.24"), eintrag("BBBBBBxxxxxxxxxxxxxxxx", tag[1], tag[0], "iPhone", "Safari", "App", "0.25")], nextPageToken: "1" },
    { documents: [eintrag("CCCCCCxxxxxxxxxxxxxxxx", tag[3], tag[1], "<img src=x onerror=alert(1)>", "Edge", "App", "0.24")] }
  ]);
  await page.waitForSelector("tbody tr");
  assert.deepStrictEqual(await page.locator("#zahlen strong").allInnerTexts(), ["3", "1", "2", "3", "1"]);
  const kennungen = () => page.locator("tbody tr td:first-child").allInnerTexts();
  assert.deepStrictEqual(await kennungen(), ["BBBBBB", "CCCCCC", "AAAAAA"]);   // zuletzt gesehen zuerst
  assert.strictEqual(await page.locator("tbody img").count(), 0);
  await page.click('th button[data-spalte="system"]');
  assert.deepStrictEqual(await kennungen(), ["CCCCCC", "AAAAAA", "BBBBBB"]);
});

test("liste-ohne-freischaltung-zeigt-kennung", async page => {
  await oeffneListe(page, 403);
  await page.waitForSelector("#freischalten:not([hidden])");
  assert.strictEqual(await page.innerText("#leser-id"), "leser-1");
  assert.strictEqual(await page.locator("tbody tr").count(), 0);
});

harness.laufeTests();

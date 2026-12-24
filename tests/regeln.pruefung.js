// Prüft die Zugriffsregeln (firestore.rules) am echten Firebase-Projekt aus gym-app.html (Zeile BUDDYS_FIREBASE), mit zwei anonymen Konten.
// Aufruf: npm run pruefe:regeln (läuft nicht in npm test, weil es Internet und das Projekt braucht)
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

async function pruefe() {
  const zeile = fs.readFileSync(path.join(__dirname, "..", "gym-app.html"), "utf8").match(/const BUDDYS_FIREBASE = \{ projekt: "([^"]*)", apiKey: "([^"]*)" \};/);
  if (!zeile || !zeile[1] || !zeile[2]) throw new Error("In gym-app.html fehlen die Firebase-Angaben (Zeile BUDDYS_FIREBASE). So geht es: entwuerfe/firebase-einrichten.md");
  const [, projekt, apiKey] = zeile;
  const wurzel = "https://firestore.googleapis.com/v1/projects/" + projekt + "/databases/(default)/documents/";
  const zufall = () => crypto.randomBytes(16).toString("base64url");

  // Legt ein anonymes Konto an
  async function konto() {
    const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=" + apiKey, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"returnSecureToken":true}' });
    const j = await r.json();
    if (r.status !== 200) throw new Error("Anonyme Anmeldung klappt nicht: " + (j.error ? j.error.message : r.status));
    return { uid: j.localId, token: j.idToken, erneuern: j.refreshToken };
  }
  // Erneuert die Anmeldung wie die App nach einer Stunde (braucht die Token Service API in der Beschränkung des Schlüssels)
  async function erneuere(k) {
    const r = await fetch("https://securetoken.googleapis.com/v1/token?key=" + apiKey, { method: "POST", body: new URLSearchParams({ grant_type: "refresh_token", refresh_token: k.erneuern }) });
    const j = await r.json();
    if (r.status !== 200 || j.user_id !== k.uid) throw new Error("Anmeldung lässt sich nicht erneuern: " + (j.error ? j.error.message : r.status));
    k.token = j.id_token;
    console.log("✓ Anmeldung erneuern");
  }
  // Löscht ein anonymes Konto wieder
  const loescheKonto = (k) => fetch("https://identitytoolkit.googleapis.com/v1/accounts:delete?key=" + apiKey, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: k.token }) });
  // Schickt eine Anfrage an Firestore und gibt den Status zurück; felder = Objekt mit Texten
  async function status(methode, pfad, k, felder) {
    const headers = { "Content-Type": "application/json" };
    if (k) headers.Authorization = "Bearer " + k.token;
    const body = felder ? JSON.stringify({ fields: Object.fromEntries(Object.entries(felder).map(([n, w]) => [n, { stringValue: w }])) }) : undefined;
    return (await fetch(wurzel + pfad, { method: methode, headers, body })).status;
  }

  const a = await konto();
  const b = await konto();
  await erneuere(a);
  const id = zufall();
  const meiner = "staende/" + id;
  const gut = { besitzer: a.uid, iv: "aXY", daten: "ZGF0ZW4" };
  const geraet = "nutzung/" + zufall();
  const tag = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const besuch = { zuerst: "2026-12-23", zuletzt: tag(-1), system: "iPhone", browser: "Safari", modus: "App", version: "0.27" };
  let fehler = 0;
  async function erwarte(name, soll, ...anfrage) {
    const ist = await status(...anfrage);
    if (ist !== soll) fehler++;
    console.log((ist === soll ? "✓ " : "✗ ") + name + (ist === soll ? "" : ": " + ist + " statt " + soll));
  }
  try {
    await erwarte("eigenen Stand anlegen", 200, "PATCH", meiner, a, gut);
    await erwarte("eigenen Stand ändern", 200, "PATCH", meiner, a, Object.assign({}, gut, { iv: "aXYy" }));
    await erwarte("fremden Stand mit Kennung holen", 200, "GET", meiner, b);
    await erwarte("fremden Stand ändern", 403, "PATCH", meiner, b, Object.assign({}, gut, { besitzer: b.uid }));
    await erwarte("fremden Stand löschen", 403, "DELETE", meiner, b);
    await erwarte("alle Stände auflisten", 403, "GET", "staende", a);
    await erwarte("ohne Anmeldung holen", 403, "GET", meiner, null);
    await erwarte("ohne Anmeldung anlegen", 403, "PATCH", "staende/" + zufall(), null, gut);
    await erwarte("für jemand anderen anlegen", 403, "PATCH", "staende/" + zufall(), b, gut);
    await erwarte("zusätzliches Feld", 403, "PATCH", meiner, a, Object.assign({}, gut, { extra: "x" }));
    await erwarte("fehlendes Feld", 403, "PATCH", "staende/" + zufall(), a, { besitzer: a.uid, iv: "aXY" });
    await erwarte("40.000 Zeichen", 200, "PATCH", meiner, a, Object.assign({}, gut, { daten: "x".repeat(40000) }));
    await erwarte("40.001 Zeichen", 403, "PATCH", meiner, a, Object.assign({}, gut, { daten: "x".repeat(40001) }));
    await erwarte("zu kurze Kennung", 403, "PATCH", "staende/kurz", a, gut);
    await erwarte("andere Sammlung", 403, "PATCH", "anderes/" + id, a, gut);
    await erwarte("fehlenden Stand holen", 404, "GET", "staende/" + zufall(), a);
    await erwarte("eigenen Stand löschen", 200, "DELETE", meiner, a);
    await erwarte("Nutzung: Gerät anlegen", 200, "PATCH", geraet, null, besuch);
    await erwarte("Nutzung: neuer Tag", 200, "PATCH", geraet, null, Object.assign({}, besuch, { zuletzt: tag(0) }));
    const log = Object.assign({}, besuch, { zuletzt: tag(0), geraet: '{"modell":"x"}', summe: "12/3400/5", besuche: "1766600000 1766600300 125 1 start20,log105 0.28" });
    await erwarte("Nutzung: Besuche dazu", 200, "PATCH", geraet, null, log);
    await erwarte("Nutzung: 40.000 Zeichen Besuche", 200, "PATCH", geraet, null, Object.assign({}, log, { besuche: "1".repeat(40000) }));
    await erwarte("Nutzung: 40.001 Zeichen Besuche", 403, "PATCH", geraet, null, Object.assign({}, log, { besuche: "1".repeat(40001) }));
    await erwarte("Nutzung: zu viele Geräte-Angaben", 403, "PATCH", geraet, null, Object.assign({}, log, { geraet: "x".repeat(1001) }));
    await erwarte("Nutzung: falsche Summe", 403, "PATCH", geraet, null, Object.assign({}, log, { summe: "<b>" }));
    await erwarte("Nutzung: zuerst ändern", 403, "PATCH", geraet, null, Object.assign({}, besuch, { zuerst: "2026-12-24" }));
    await erwarte("Nutzung: Tag in der Zukunft", 403, "PATCH", geraet, null, Object.assign({}, besuch, { zuletzt: tag(3) }));
    await erwarte("Nutzung: alter Tag", 403, "PATCH", "nutzung/" + zufall(), null, Object.assign({}, besuch, { zuletzt: "2026-12-23", zuerst: "2026-12-20" }));
    await erwarte("Nutzung: zuerst nach zuletzt", 403, "PATCH", "nutzung/" + zufall(), null, Object.assign({}, besuch, { zuerst: tag(2) }));
    await erwarte("Nutzung: kein Datum", 403, "PATCH", "nutzung/" + zufall(), null, Object.assign({}, besuch, { zuletzt: "2026-99-99" }));
    await erwarte("Nutzung: zusätzliches Feld", 403, "PATCH", geraet, null, Object.assign({}, besuch, { name: "x" }));
    await erwarte("Nutzung: unbekanntes System", 403, "PATCH", geraet, null, Object.assign({}, besuch, { system: "<b>" }));
    await erwarte("Nutzung: Eintrag lesen", 403, "GET", geraet, a);
    await erwarte("Nutzung: Liste ohne Freischaltung", 403, "GET", "nutzung", a);
    await erwarte("Nutzung: sich selbst freischalten", 403, "PATCH", "leser/" + a.uid, a, { name: "x" });
    await erwarte("Nutzung: Gerät löschen", 200, "DELETE", geraet, null);
  } finally {
    await status("DELETE", meiner, a);   // falls vorher etwas schiefging
    await status("DELETE", geraet, null);
    await loescheKonto(a);
    await loescheKonto(b);
  }
  if (fehler) throw new Error(fehler + " Regeln verhalten sich anders als erwartet");
  console.log("Alle Regeln in Ordnung.");
}

pruefe().catch((e) => { console.error(e.message); process.exitCode = 1; });

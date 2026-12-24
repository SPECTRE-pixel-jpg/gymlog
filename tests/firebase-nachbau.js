// Nachgebautes Firebase für die Tests: anonyme Anmeldung und die Sammlung "staende" mit denselben Regeln wie firestore.rules.
// fb.schreibStatus = 429: nur das Hochladen wird abgelehnt
// fb.aus = true: kein Netz; fb.status = 500: jede Firestore-Antwort ist dieser Fehler; fb.warte = Promise: Firestore antwortet auf Anfragen der Art fb.warteAuf erst danach
const KOPF = { "access-control-allow-origin": "*" };
const DOKUMENTE = "/v1/projects/test-projekt/databases/(default)/documents/staende/";
const NUTZUNG = DOKUMENTE.replace("staende", "nutzung");

function neuesFirebase() {
  return { nummer: 0, staende: new Map(), nutzung: new Map(), anfragen: [], konten: new Map(), aus: false, status: null, schreibStatus: null, tokenFehler: null, warte: null, warteAuf: "PATCH" };
}

async function richteFirebaseEin(context, fb) {
  const antwort = (route, status, json) => route.fulfill({ status, headers: KOPF, contentType: "application/json", body: JSON.stringify(json) });
  const fehler = (route, status, text) => antwort(route, status, { error: { code: status, message: text } });
  const beantworte = (behandle) => async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    fb.anfragen.push(req.method() + " " + url.hostname.split(".")[0] + (url.pathname.startsWith(DOKUMENTE) ? " " + url.pathname.slice(DOKUMENTE.length) : ""));
    if (fb.aus) return route.abort();
    // die Seite kann inzwischen neu geladen sein, dann gibt es niemanden mehr, der die Antwort will
    return behandle(route, req, url).catch(() => {});
  };

  await context.route("https://identitytoolkit.googleapis.com/**", beantworte(async (route, req, url) => {
    if (url.pathname !== "/v1/accounts:signUp" || url.searchParams.get("key") !== "test-schluessel") return fehler(route, 400, "API_KEY_INVALID");
    const uid = "uid" + (++fb.nummer);
    fb.konten.set(uid, "ref-" + uid);
    return antwort(route, 200, { idToken: "tok-" + uid, refreshToken: "ref-" + uid, expiresIn: "3600", localId: uid });
  }));

  await context.route("https://securetoken.googleapis.com/**", beantworte(async (route, req, url) => {
    if (url.searchParams.get("key") !== "test-schluessel") return fehler(route, 400, "API_KEY_INVALID");
    const uid = [...fb.konten].filter((k) => k[1] === new URLSearchParams(req.postData()).get("refresh_token")).map((k) => k[0])[0];
    if (fb.tokenFehler || !uid) return fehler(route, 400, fb.tokenFehler || "INVALID_REFRESH_TOKEN");
    return antwort(route, 200, { id_token: "tok-" + uid, refresh_token: "ref-" + uid, expires_in: "3600", user_id: uid });
  }));

  await context.route("https://firestore.googleapis.com/**", beantworte(async (route, req, url) => {
    if (fb.warte && fb.warteAuf === req.method()) await fb.warte;
    if (fb.status) return fehler(route, fb.status, "TEST");
    if (fb.schreibStatus && req.method() === "PATCH") return fehler(route, fb.schreibStatus, "TEST");
    if (url.pathname.startsWith(NUTZUNG)) {   // ohne Anmeldung schreiben und löschen, nie lesen
      const nr = url.pathname.slice(NUTZUNG.length);
      if (req.method() === "DELETE") { fb.nutzung.delete(nr); return antwort(route, 200, {}); }
      if (req.method() !== "PATCH" || nr.length !== 22) return fehler(route, 403, "PERMISSION_DENIED");
      const neu = req.postDataJSON().fields;
      if (Object.keys(neu).sort().join() !== "besuche,browser,geraet,modus,summe,system,version,zuerst,zuletzt") return fehler(route, 403, "PERMISSION_DENIED");
      fb.nutzung.set(nr, neu);
      return antwort(route, 200, { fields: neu });
    }
    const ausweis = req.headers()["authorization"] || "";
    if (ausweis && !ausweis.startsWith("Bearer tok-")) return fehler(route, 401, "UNAUTHENTICATED");
    const uid = ausweis.replace("Bearer tok-", "");
    const id = url.pathname.slice(DOKUMENTE.length);
    if (!url.pathname.startsWith(DOKUMENTE) || !fb.konten.has(uid) || id.length !== 22) return fehler(route, 403, "PERMISSION_DENIED");
    const da = fb.staende.get(id);
    if (req.method() === "GET") return da ? antwort(route, 200, { fields: da }) : fehler(route, 404, "NOT_FOUND");
    if (da && da.besitzer.stringValue !== uid) return fehler(route, 403, "PERMISSION_DENIED");
    if (req.method() === "DELETE") {
      if (!da) return fehler(route, 403, "PERMISSION_DENIED");   // die Regel fragt nach dem Besitzer eines fehlenden Dokuments
      fb.staende.delete(id);
      return antwort(route, 200, {});
    }
    const f = req.postDataJSON().fields;
    if (Object.keys(f).sort().join() !== "besitzer,daten,iv" || f.besitzer.stringValue !== uid || f.daten.stringValue.length > 100000) return fehler(route, 403, "PERMISSION_DENIED");
    fb.staende.set(id, f);
    return antwort(route, 200, { fields: f });
  }));
}

module.exports = { neuesFirebase, richteFirebaseEin };

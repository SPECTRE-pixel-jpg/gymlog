# Gym-Buddys: Bauplan

> **Für ausführende Agenten:** PFLICHT-SKILL: superpowers:subagent-driven-development oder superpowers:executing-plans, Aufgabe für Aufgabe. Schritte sind Kästchen (`- [ ]`).

**Ziel:** Gym-Buddys sehen gegenseitig ihren Fortschritt, automatisch aktuell, freiwillig und verschlüsselt.

**Aufbau:** Die App berechnet aus `daten` eine kleine Zusammenfassung, verschlüsselt sie auf dem Handy und legt sie per `fetch` als ein Dokument in Firestore ab. Buddys holen sie mit Kennung und Schlüssel aus dem Buddy-Code. Alle Netzaufgaben laufen nacheinander durch eine Warteschlange.

**Technik:** reines JavaScript in `gym-app.html`, Web Crypto (AES-GCM), Firebase Auth und Firestore über REST, Playwright-Tests. Keine neue Bibliothek.

**Entwurf:** `entwuerfe/2026-12-22-buddys.md` (freigegeben 22.12.2026), immer mitlesen.

> **Stand 22.12.2026:** Aufgaben 1–6 sind gebaut. Die Lehrkraft hat Firebase erlaubt, deshalb sind die Bau-Variante (Aufgabe 1, Schritte 6–8) und Aufgabe 7, Schritte 3 und 4 überholt: Buddys kommen direkt in GymLog.

## Gilt für alles
- Zweig `buddys`. Nichts nach GitHub schieben und nichts veröffentlichen ohne Jakobs ausdrückliche Freigabe; das Repository ist öffentlich.
- Ohne eingeschaltete Buddys keine einzige Netzanfrage. Ohne Firebase-Angaben ist die Funktion unsichtbar.
- Das Training wartet nie auf das Netz; Netzfehler erscheinen nur auf der Seite Buddys.
- Nie teilen: Körpergewicht, Volumen, 1RM, einzelne Trainings.
- Code, Kommentare und Oberfläche auf Deutsch, im Stil der Datei (`function`, kurze Kommentare über jeder Funktion). Jeder Text in `T("…")` **und** in `EN`, sonst schlägt `schritt10` fehl.
- Fremde Werte immer durch `escapeHtml`. Design wie die vorhandenen Karten, keine Erklärsätze außer den hier genannten.
- Name 1–20 Zeichen, höchstens 20 Buddys, Abruf höchstens alle 5 Minuten, Netz-Zeitlimit 15 s.
- Vor jedem Commit ist die genannte Testdatei grün, am Ende jeder Aufgabe `npm test`. Commit nur die genannten Dateien (in `entwuerfe/` liegen fremde, ungesicherte Dateien).

## Zwei bewusste Vereinfachungen gegenüber dem Entwurf
- Kein Feld `offen`: Vorgemerkt ist, was sich von `gesendet` unterscheidet. Das kann nicht falsch stehen bleiben.
- Import: Sind auf diesem Gerät Buddys eingeschaltet, bleiben sie; sonst gelten die aus der Sicherung. So bleibt bei Google kein Stand liegen, den niemand mehr löschen kann.

## Worauf besonders zu achten ist
1. **Ausschalten, während gerade hochgeladen wird:** Der Stand muss danach weg sein und darf nicht neu entstehen (Test in Aufgabe 4).
2. **Import, während eine Anfrage läuft:** Die Antwort darf nicht in die neuen Daten geschrieben werden (Aufgabe 4).
3. **Buddy hat eine neuere App-Version:** Unbekannte Übungen werden übersprungen, der Rest bleibt lesbar (Aufgabe 2).
4. **Ganze WhatsApp-Nachricht statt nur Link eingefügt:** Der Code wird trotzdem gefunden (Aufgabe 2).
5. **Firebase gestört oder Limit erreicht (403, 429, 5xx):** Der eigene Code bleibt erhalten, der letzte Stand sichtbar (Aufgaben 3 und 4).

## Dateien
| Datei | Aufgabe |
|---|---|
| `gym-app.html` | neue Abschnitte 19b (Logik), 19c (Netz), 19d (Oberfläche) vor „20. START“; Tab `buddys`; kleine Aufrufe |
| `tests/schritt13.test.js` | alle Buddy-Tests |
| `tests/firebase-nachbau.js` | nachgebautes Firebase für Playwright |
| `tests/harness.js` | Option `buddys: true` |
| `build.js`, `tests/pwa.test.js` | Variante mit eigenem Speicher, sauberes Aufräumen der Offline-Speicher |
| `firestore.rules`, `tests/regeln.pruefung.js` | Zugriffsregeln und ihre Prüfung am echten Projekt |
| `entwuerfe/firebase-einrichten.md` | Anleitung für Jakob |

---

### Aufgabe 1: Offline-Speicher trennen und Variante bauen

**Dateien:** `build.js`, `gym-app.html` (eine Zeile), `package.json`, `.gitignore`, `tests/pwa.test.js`

**Liefert:** `npm run build` (Kursversion, `docs/`, wie bisher) und `npm run build:buddys` (Ordner `docs-buddys/`). Aufruf intern: `node build.js buddys`. In `gym-app.html` neben `SCHLUESSEL` die Zeile `const BUDDYS_FIREBASE = { projekt: "", apiKey: "" };`, genau diese ersetzt der Bau.

- [ ] **Schritt 1: Zweig anlegen:** `git switch -c buddys`
- [ ] **Schritt 2: Tests in `tests/pwa.test.js`**

```js
test("pwa-fremder-offline-speicher-bleibt", async (page, url) => {
  await page.goto(url + "icons/icon-192.png");
  await page.evaluate(() => Promise.all(["gymlog-buddys-0123456789ab", "gymlog-0123456789ab", "andere-app"].map((n) => caches.open(n))));
  await page.goto(url);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.waitForFunction(async () => !(await caches.keys()).includes("gymlog-0123456789ab"));
  const namen = await page.evaluate(() => caches.keys());
  assert.ok(namen.includes("gymlog-buddys-0123456789ab") && namen.includes("andere-app"), namen.join());
});
```
Dazu `variante-buddys-getrennt`: baut mit den Umgebungsvariablen `GYMLOG_FB_PROJEKT=test-projekt` und `GYMLOG_FB_SCHLUESSEL=test-schluessel` nach `docs-buddys/` und prüft in den Dateien: `const SCHLUESSEL = "gymlog_buddys_daten"`, `projekt: "test-projekt"`, Manifest-Name `GymLog Buddys`, `VERSION` passt zu `/^gymlog-buddys-[0-9a-f]{12}$/`; `docs/index.html` enthält weiter `"gymlog_daten"` und leere Firebase-Angaben.

- [ ] **Schritt 3: Laufen lassen:** `node build.js && node tests/pwa.test.js` → beide neuen Tests ✗
- [ ] **Schritt 4: Service Worker:** Beim Aktivieren nur eigene alte Speicher löschen. Kursversion: Namen nach `/^gymlog-[0-9a-f]{12}/`, Variante: `/^gymlog-buddys-[0-9a-f]{12}/` (kein Zeilenende im Muster, der Update-Test hängt `-neu` an). Ein einfaches „beginnt mit `gymlog-`“ wäre falsch, es träfe auch die Variante.
- [ ] **Schritt 5: Eigener Commit nur dafür** (`build.js`, der erste neue Test, neu gebautes `docs/`), damit er später allein auf `main` übernommen werden kann: „Offline-Speicher: nur eigene alte Versionen löschen“
- [ ] **Schritt 6: Variante in `build.js`:** Argument `buddys` ändert Zielordner, Präfix, Manifest-Name (`short_name` „GymLog B“) und per `ersetze()` die Zeilen `const SCHLUESSEL = …` und `const BUDDYS_FIREBASE = …`. Angaben aus den zwei Umgebungsvariablen, sonst aus `firebase-config.json` (`{ "projekt": "…", "apiKey": "…" }`); fehlt beides, bricht der Bau mit klarer Meldung ab. `docs-buddys/` und `firebase-config.json` in `.gitignore`.
- [ ] **Schritt 7:** `npm test` → alles ✓
- [ ] **Schritt 8: Commit:** „Bau-Variante für Buddys mit eigenem Speicher“

### Aufgabe 2: Zusammenfassung, Code, Verschlüsselung, Speichern

**Dateien:** `gym-app.html` (Abschnitt 19b, `standardDaten`, `pruefeDaten`), `tests/schritt13.test.js`, `package.json` (in `npm test` nach `schritt12`)

**Liefert:**
```js
function buddysVerfuegbar()            // -> boolean: Angaben da und crypto.subtle vorhanden
function buddyZusammenfassung()        // -> Zusammenfassung ohne zeit
function pruefeZusammenfassung(roh)    // -> bereinigte Zusammenfassung | null
function pruefeBuddys(roh)             // -> daten.buddys | null
function zufallsText(bytes)            // -> Base64 für Links, ohne "="
function buddyCode(b)                  // -> 65 Zeichen: id (22) + schluessel (43)
function buddyLink(b)                  // -> App-Adresse + "#buddy=" + Code
function leseBuddyCode(text)           // -> { id, schluessel } | null
async function verschluessele(schluessel, objekt)          // -> { iv, daten }
async function entschluessele(schluessel, iv, text)        // -> objekt | null
```
```js
// Zusammenfassung (zeit kommt erst beim Senden dazu)
{ v: 1, name: "Jakob", zeit: 1798000000000, woche: "2026-12-21", trainings: 2, ziel: 3, streak: 14,
  muskeln: { "Brust": 50 }, uebungen: [{ id: "bankdruecken", kg: 80, wdh: 5 }, { name: "Eigene", kg: 10, wdh: 8, koerpergewicht: true }] }
// daten.buddys (null = nie eingeschaltet)
{ an: true, name: "Jakob", id: "…", schluessel: "…", konto: { uid: "…", refreshToken: "…" } /* oder null */,
  gesendet: "JSON ohne zeit" /* oder null */, gesendetAm: 0 /* oder ms */, codeNeu: false, loeschen: ["alte id"],
  liste: [{ id: "…", schluessel: "…", stand: null /* oder Zusammenfassung */, weg: false }] }
```

- [ ] **Schritt 1: Tests** (App normal geladen, `daten` direkt gefüllt):
  - `zusammenfassung-felder`: Bankdrücken 5 × 80 kg und Klimmzüge 8 × +10 kg diese Woche, Körpergewicht 83,7 kg. `Object.keys(z).sort()` ist genau `["muskeln","name","streak","trainings","uebungen","v","woche","ziel"]`; `uebungen` enthält `{ id: "bankdruecken", kg: 80, wdh: 5 }` und `{ id: "klimmzuege", kg: 10, wdh: 8 }`; im JSON kommen `83.7`, `volumen` und `1rm` nicht vor.
  - `zusammenfassung-muskelstufen`: alle Werte sind 25, 50, 75 oder 100; nicht trainierte Muskeln fehlen; Stärke 0,05 ergibt 25, 0,6 ergibt 50.
  - `zusammenfassung-eigene-uebung`: Name statt `id`, dazu `koerpergewicht`.
  - `zusammenfassung-fremd-geprueft`: `null` bei `v: 2`, `name: ""`, `kg: "80"`, `kg: 1001`, `wdh: 0`, `ziel: 9`, `woche: "x"`, `null`. Unbekannte Übungs-`id` und unbekannter Muskel fallen einzeln weg, der Rest bleibt. Name wird auf 20, Übungsname auf 40 Zeichen gekürzt, höchstens 500 Übungen.
  - `buddy-code`: Code hat 65 Zeichen; `leseBuddyCode` findet ihn als reinen Code, als Link und in `"Hey, mein Code: https://x.y/#buddy=<code> bis morgen!"`; `null` bei 64 Zeichen, leerem Text und Split-Link.
  - `verschluesselung`: hin und zurück mit „Übung 💪“ gleich; falscher Schlüssel und veränderter Text ergeben `null`; zweimal dasselbe ergibt verschiedene `iv`.
  - `buddys-feld-kaputt`: `daten.buddys = { an: "ja" }` im Speicher, neu laden: `buddys` ist `null`, die Trainings sind noch da. Ein kaputter Eintrag in `liste` fällt einzeln weg, ein kaputter `stand` wird `null`.
  - `ohne-firebase-unsichtbar`: `buddysVerfuegbar()` ist `false`.
- [ ] **Schritt 2:** `node tests/schritt13.test.js` → alle ✗
- [ ] **Schritt 3: Umsetzen.** `woche` = `wochenStart(heute)`, `ziel` = `einstellung("wochenZiel")`, Muskeln aus `muskelUebersicht` der Kalenderwoche, auf 25er-Stufen gerundet und mindestens 25. Übungen aus `trainierteUebungen()` mit `bestleistungen(id).gewicht`; gelöschte Übungen auslassen. `standardDaten()` bekommt `buddys: null`. Codes mit `crypto.getRandomValues` (16 und 32 Byte), `iv` 12 Byte.
- [ ] **Schritt 4:** `node tests/schritt13.test.js` → ✓, dann `npm test` → alles ✓
- [ ] **Schritt 5: Commit:** „Buddys: Zusammenfassung, Code und Verschlüsselung“

### Aufgabe 3: Verbindung zu Firebase

**Dateien:** `gym-app.html` (Abschnitt 19c), `tests/firebase-nachbau.js`, `tests/harness.js`, `tests/schritt13.test.js`

**Liefert:**
```js
async function fbToken()                    // -> Token; legt bei konto === null ein anonymes Konto an
async function fbHole(id)                   // -> { iv, daten, besitzer } | null bei 404
async function fbSchreibe(id, paket)        // paket = { iv, daten }; besitzer ergänzt die Funktion
async function fbLoesche(id)
// Fehler: Error mit .art = "netz" (später nochmal) oder "zugang" (Konto verloren)
```
Test-Seite: `test(name, fn, { buddys: true })` ruft `fn(page, fb)` auf. `fb = { staende: Map, anfragen: [], aus: false, status: null, konten: Map, warte: null }`. `aus` bricht Anfragen ab, `status` erzwingt einen Fehlercode, `warte` ist ein Promise, auf das jede Antwort wartet.

- [ ] **Schritt 1: Harness und Nachbau.** Bei `buddys: true` lädt das Harness eine Kopie von `gym-app.html` aus einem Temp-Ordner, in der die Zeile `BUDDYS_FIREBASE` auf `test-projekt` / `test-schluessel` gesetzt ist; danach löschen. Der Nachbau fängt per `context.route` ab: `identitytoolkit.googleapis.com/v1/accounts:signUp`, `securetoken.googleapis.com/v1/token` und `firestore.googleapis.com/v1/projects/test-projekt/databases/(default)/documents/staende/*` (GET, PATCH, DELETE). Er ahmt die Regeln nach: ohne Token 403, fremder Besitzer 403, Löschen eines fehlenden Stands 403, Abruf eines fehlenden 404. Antworten brauchen `access-control-allow-origin: *` (geprüft 22.12.2026: Web Crypto und abgefangenes PATCH funktionieren unter `file://`).
- [ ] **Schritt 2: Tests:**
  - `fb-anmelden-einmal`: zwei Schreibvorgänge, genau ein `signUp`; `konto` ist gespeichert. Nach Neuladen wird über `refreshToken` erneuert, kein zweites `signUp`.
  - `fb-schreiben-holen-loeschen`: Rundlauf; das gespeicherte Dokument hat genau `besitzer`, `iv`, `daten`, jeweils als `stringValue`; danach liefert `fbHole` `null`.
  - `fb-fehlerarten`: `aus`, 429 und 500 → `art === "netz"`. Token-Antwort 400 mit `USER_NOT_FOUND`, `INVALID_REFRESH_TOKEN` oder `TOKEN_EXPIRED` → `"zugang"`. PATCH 403 → `"zugang"` nur, wenn das Dokument da ist und einem anderen Konto gehört, sonst `"netz"`.
  - `fb-loeschen-fehlend`: 403 und 404 beim Löschen gelten als erledigt.
- [ ] **Schritt 3:** `node tests/schritt13.test.js fb-` → ✗
- [ ] **Schritt 4: Umsetzen.** Token nur im Speicher der Seite halten, 60 s vor Ablauf erneuern. `Authorization: Bearer`, API-Schlüssel als `?key=` nur bei den zwei Anmelde-Adressen. `AbortSignal.timeout(15000)`.
- [ ] **Schritt 5:** `node tests/schritt13.test.js` → ✓; `npm test` → ✓
- [ ] **Schritt 6: Commit:** „Buddys: Verbindung zu Firebase über fetch“

### Aufgabe 4: Abgleich

**Dateien:** `gym-app.html` (19c; Aufrufe in `beendeTraining`, `speichereEditor`, `loescheTraining`, `importiereDatei`, Start, `visibilitychange`), `tests/schritt13.test.js`

**Liefert:**
```js
function buddysAbgleich(sofort)     // -> Promise, die nie ablehnt; sofort = true umgeht die 5 Minuten
function buddysEinschalten(name)    // erzeugt id und schluessel, dann Abgleich
function buddysNeuerCode()          // alte id nach loeschen, neuer Code, dann Abgleich
function buddysAusschalten()        // an = false, liste leer, id nach loeschen, dann Abgleich
function buddyHinzufuegen(code)     // -> Fehlertext | null, dann Abgleich mit sofort
function buddyEntfernen(id)
let buddysNetzFehler                // boolean, für die Seite Buddys
```
Ablauf eines Abgleichs: 1. `loeschen` abarbeiten, 2. hochladen, wenn `an` und die Zusammenfassung von `gesendet` abweicht, 3. Buddys abrufen. Sind Buddys aus und `loeschen` leer, wird `daten.buddys` zu `null`. Beim Start und Zurückholen läuft er immer, wenn `daten.buddys` nicht `null` ist.

- [ ] **Schritt 1: Tests:**
  - `aus-keine-anfrage`: App öffnen, Training beenden, alle Bereiche öffnen: `fb.anfragen.length === 0`.
  - `hochladen-nur-bei-aenderung`: Einschalten schreibt einmal; zweiter Abgleich schreibt nicht; nach `beendeTraining`, Bearbeiten und Löschen je einmal mehr.
  - `training-wartet-nicht`: mit offenem `fb.warte` zeigt `beendeTraining()` sofort die Zusammenfassung.
  - `ohne-netz-spaeter`: `aus = true`, Training beenden, neu laden mit `aus = false`: Stand ist oben; außerhalb der Seite Buddys keine Meldung.
  - `abruf-5-minuten`: zwei Zurückholen direkt nacheinander holen einmal; mit `sofort` noch einmal.
  - `buddy-stand-kommt-an`: fremder verschlüsselter Stand landet geprüft in `liste[0].stand`; unlesbarer Stand überschreibt den letzten guten nicht.
  - `buddy-code-ungueltig-geworden`: 404 nach vorhandenem Stand → `stand: null, weg: true`; 404 ohne früheren Stand → `weg: false`.
  - `neuer-code`: altes Dokument weg, neues da, Buddy-Liste bleibt.
  - `ausschalten-waehrend-hochladen`: `fb.warte` offen, `buddysAusschalten()`, dann freigeben: `fb.staende.size === 0`, `daten.buddys === null`.
  - `ausschalten-ohne-netz`: Löschen bleibt vorgemerkt und gelingt nach dem Neuladen.
  - `import-waehrend-anfrage`: Antwort nach dem Ersetzen von `daten` ändert die neuen Daten nicht.
  - `import-buddys`: an → jetzige bleiben; nie eingeschaltet → die aus der Sicherung.
  - `zugang-verloren`: neue `id`, neuer Schlüssel, `codeNeu === true`, Stand hochgeladen; bei `status = 403`, `429` und `500` bleibt der Code gleich.
  - `buddy-hinzufuegen-grenzen`: eigener, doppelter, ungültiger Code und der 21. Buddy geben die Texte unten zurück.
- [ ] **Schritt 2:** laufen lassen → ✗
- [ ] **Schritt 3: Umsetzen.** Warteschlange: ein Promise, an das jeder Abgleich angehängt wird. Jede Netzfunktion merkt sich vor dem Warten `const b = daten.buddys` und schreibt danach nur, wenn `daten.buddys === b` gilt. Texte: „Das ist kein Buddy-Code.“, „Das ist dein eigener Code.“, „Diesen Buddy hast du schon.“, „Mehr als 20 Buddys gehen nicht.“
- [ ] **Schritt 4:** `node tests/schritt13.test.js` → ✓; `npm test` → ✓
- [ ] **Schritt 5: Commit:** „Buddys: Abgleich nach dem Training und beim Öffnen“

### Aufgabe 5: Oberfläche

**Dateien:** `gym-app.html` (19d, `TAB_NAMEN`, `<section id="tab-buddys">`, `zeigeTab`, `zeigeFortschrittUebersicht`, `zeigeEinstellungen`, Start-Code, CSS-Abschnitt N3, `EN`), `tests/schritt13.test.js`

**Liefert:** `zeigeBuddys()` mit `let buddysAnsicht` = `"liste"`, `"meine"`, `"einladung"` oder der `id` eines Buddys; `teileBuddyCode()`.

- [ ] **Schritt 1: Tests:**
  - `einstieg`: Zeile „Buddys“ in Fortschritt, auch ohne Trainings; ohne Firebase-Angaben fehlt sie.
  - `einschalten-seite`: Name leer oder nur Leerzeichen → „Bitte gib einen Namen ein.“; sonst Liste und ein Dokument im Nachbau.
  - `liste-karte`: Texte wie im Entwurf, `2 von 3 Trainings · Streak 14`, `Stand: heute, 18:40`. Stand aus früherer Woche: `Diese Woche noch kein Stand`, kein „Streak“. Dazu `Noch kein Stand` und `Code gilt nicht mehr`.
  - `vergleich`: gemeinsame Übungen in meiner Reihenfolge, `80 kg` / `85 kg`, `+10 kg`, bei 0 kg Zusatz `Körpergewicht`; eigene Übungen `"Mein Curl"` und `"mein curl"` gelten als gleich; übrige darunter; Figur fehlt bei altem Stand.
  - `fremder-name-sicher`: Name `<img src=x onerror=alert(1)>` erscheint als Text, kein `img` im Bereich.
  - `teilen-warnung`: „Wer den Code hat, kann deinen Stand sehen.“ steht direkt beim Teilen-Knopf; `navigator.share` bekommt den Buddy-Link.
  - `link-im-browser`: Öffnen mit `#buddy=` zeigt „Link kopieren“ und „Hier hinzufügen“, die Adresse enthält danach keinen Code mehr. Bei `display-mode: standalone` wird direkt gefragt. Sind Buddys aus, kommt zuerst das Einschalten, danach ist der Buddy da.
  - `nicht-erreichbar`: `aus = true` → „Gerade nicht erreichbar“ auf der Seite Buddys, letzter Stand bleibt.
  - `einstellungen-texte`: Buddys an → „Trainings bleiben auf diesem Gerät. Deine Buddys sehen nur deine Zusammenfassung.“ und beim Export „Die Sicherung enthält deinen Buddy-Zugang.“; aus → bisheriger Text.
  - `buddys-englisch`: Liste, Vergleich, „Was meine Buddys sehen“ und Einladung ohne deutsche Reste. Die Funktion `deutscheReste` dafür aus `schritt10` ins Harness verschieben.
- [ ] **Schritt 2:** laufen lassen → ✗
- [ ] **Schritt 3: Umsetzen.** Karten, Zeilen und Zurück-Knopf aus den vorhandenen Bausteinen (`titelZeileHtml`, `kapselKnopfHtml`, `zeileHtml`, `figurSvg` mit Stufe / 100). **+** fragt wie bei Splits per `prompt`. Ansicht „meine“: eigene Karte und eigene Übungen aus `buddyZusammenfassung()`, Name ändern, „Neuer Code“, „Buddys ausschalten“, beide mit `confirm`. Nach einem Abgleich nur neu zeichnen, wenn der Bereich offen ist und gerade kein Eingabefeld benutzt wird. Einschalten-Seite, genauer Text: „Deine Buddys sehen Name, Trainings der Woche, Streak, Muskeln und Bestleistungen. Körpergewicht und einzelne Trainings bleiben bei dir.“ und klein darunter „Verschlüsselt über Google Firebase. Google sieht deine IP-Adresse.“
- [ ] **Schritt 4: Ansehen:** Vorschau bei 375 × 812 in „Original“ und „Nacht“, Deutsch und Englisch, langer Name und lange Übungsnamen brechen sauber um. Bildschirmfotos an Jakob.
- [ ] **Schritt 5:** `npm test` → ✓
- [ ] **Schritt 6: Commit:** „Buddys: Seite, Vergleich und Einladung“

### Aufgabe 6: Regeln und Einrichtung

**Dateien:** `firestore.rules`, `tests/regeln.pruefung.js`, `package.json` (`pruefe:regeln`), `entwuerfe/firebase-einrichten.md`

- [ ] **Schritt 1:** `firestore.rules` wörtlich aus dem Entwurf.
- [ ] **Schritt 2: Prüfung** mit zwei anonymen Konten gegen das Projekt aus `firebase-config.json`; räumt ihren Stand am Ende auf. Erwartet: eigenen Stand anlegen, ändern, löschen 200; fremden holen 200; fremden ändern und löschen 403; Liste von `staende` 403; ohne Token 403; zusätzliches Feld 403; `daten` mit 100.001 Zeichen 403; andere Sammlung 403. Ohne Konfigurationsdatei: verständliche Meldung und Ende mit Code 1. Läuft nicht in `npm test`.
- [ ] **Schritt 3: Anleitung für Jakob**, jeder Klick einzeln, Bezeichnungen vorher in der aktuellen Firebase-Doku nachschlagen: Projekt anlegen (Spark, kein Zahlungsmittel, Analytics aus), Firestore Standard in `europe-west3`, Regeln einfügen, anonyme Anmeldung einschalten, Web-App anlegen, API-Schlüssel auf Identity Toolkit, Token Service und Firestore beschränken, `firebase-config.json` ausfüllen.
- [ ] **Schritt 4:** `npm run pruefe:regeln` ohne Konfiguration → Meldung, Code 1; `npm test` → ✓
- [ ] **Schritt 5: Commit:** „Buddys: Firestore-Regeln und Anleitung“

### Aufgabe 7: In Betrieb nehmen (nur mit Jakob)

- [ ] **Schritt 1:** Jakob richtet Firebase ein. `npm run pruefe:regeln` → alles ✓.
- [ ] **Schritt 2:** Antwort der Lehrkraft. **Ja:** Zweig zusammenführen, Buddys als nächste Version, Variante entfällt. **Nein oder offen:** weiter mit Schritt 3.
- [ ] **Schritt 3:** Nach Freigabe **zuerst** die Kursversion mit der Änderung am Service Worker aus Aufgabe 1 veröffentlichen, ohne Buddy-Code (nur den Commit aus Aufgabe 1, Schritt 5, auf `main` übernehmen). Sonst löscht ihr Update den Offline-Speicher der Buddy-Version.
- [ ] **Schritt 4:** Nach Freigabe `npm run build:buddys` und `docs-buddys/` in ein eigenes Repository mit GitHub Pages.
- [ ] **Schritt 5:** Zwei echte Handys, davon ein iPhone vom Home-Bildschirm: Daten per Export und Import umziehen, Codes tauschen, Training beenden, Stand kommt an, Flugmodus, Ausschalten.
- [ ] **Schritt 6:** Wiki nachführen: `gymlog-technik`, `gymlog-funktionen`, `gymlog-tests`, `gymlog-versionen`, `gymlog-entscheidung-buddys`.

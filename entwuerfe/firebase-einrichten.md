# Firebase für die Gym-Buddys einrichten

**Erledigt am 22.12.2026** (Projekt `gymlog-buddys`). Die Schritte bleiben hier, falls es einmal neu angelegt werden muss.

Klickwege laut Firebase-Doku, abgerufen 22.12.2026; die Konsole kann einzelne Knöpfe anders oder auf Deutsch nennen. Quellen: [Einrichten](https://firebase.google.com/docs/web/setup), [Firestore](https://firebase.google.com/docs/firestore/quickstart), [Regeln](https://firebase.google.com/docs/firestore/security/get-started), [Anonyme Anmeldung](https://firebase.google.com/docs/auth/web/anonymous-auth), [API-Schlüssel](https://firebase.google.com/docs/projects/api-keys).

**Nie** ein Zahlungsmittel hinterlegen und nie auf „Blaze“ wechseln.

1. **Projekt anlegen**
   1. https://console.firebase.google.com öffnen und mit deinem Google-Konto anmelden.
   2. Neues Projekt erstellen, Name z. B. `gymlog-buddys`. Die Projekt-ID darunter lässt sich später nicht mehr ändern, und Buddys können sie im Code der App sehen: nichts Persönliches hineinschreiben.
   3. Google Analytics ausschalten, „Create project“.
2. **Datenbank anlegen**
   1. Links „Databases & Storage“ > „Firestore“ > „Create database“.
   2. Falls gefragt: Edition „Standard“.
   3. Ort: `europe-west3` (Frankfurt). Nicht mehr änderbar.
   4. **„Production mode“** wählen, auch wenn Google für den Anfang „Test mode“ empfiehlt: Dort dürfte jeder alles lesen und überschreiben. „Create“.
3. **Regeln einfügen**
   1. In Firestore den Reiter „Rules“ öffnen.
   2. Alles löschen, den ganzen Inhalt von `firestore.rules` (Projektordner) einfügen, „Publish“.
4. **Anonyme Anmeldung einschalten**
   1. Links „Security“ > „Authentication“, Reiter „Sign-in method“.
   2. „Anonymous“ einschalten und speichern. Alle anderen bleiben aus. Kein Upgrade auf „Identity Platform“. „Automatische Bereinigung“ muss aus bleiben, sonst werden Konten nach 30 Tagen gelöscht und alle Buddys brauchen neue Codes.
5. **App anmelden**
   1. Projektübersicht, Web-Symbol (`</>`), Name „GymLog“, „Register app“. „Firebase Hosting“ nicht ankreuzen.
   2. Angezeigt wird ein Block `firebaseConfig`. Gebraucht werden nur `projectId` und `apiKey`. Später wieder zu finden unter Settings > „General“ > „Your apps“ > „Config“.
6. **API-Schlüssel beschränken**
   1. https://console.cloud.google.com/apis/credentials öffnen, oben das Projekt wählen, „Browser key (auto created by Firebase)“ öffnen.
   2. Bei „API restrictions“ muss „Restrict key“ gewählt sein. Nur diese vier stehen lassen: Identity Toolkit API, Token Service API, Google Cloud Firestore API, Cloud Datastore API. Speichern.
7. **Werte eintragen:** Schick mir `projectId` und `apiKey` in den Chat, ich trage sie ein. Oder selbst: in `gym-app.html` (Projektordner) die Zeile `const BUDDYS_FIREBASE` suchen und beide Werte zwischen die Anführungszeichen setzen. Beide dürfen öffentlich sein, das ist bei Firebase so vorgesehen; geschützt wird durch die Regeln.
8. **Prüfen:** `npm run pruefe:regeln` im Projektordner. Alle Zeilen müssen ein ✓ haben. Erst danach wird etwas veröffentlicht.

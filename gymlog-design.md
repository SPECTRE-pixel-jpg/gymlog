# GymLog – Design (Stand 16.12.2026)

## Wozu
Trainings-App für Krafttraining als Schulprojekt. Sie wird **live im Gym auf dem Handy** benutzt, also zwischen zwei Sätzen mit dem Daumen, und soll dabei extrem nützlich und anschaulich sein. Der Schüler muss jeden Teil des Codes erklären können.

## Ziele
- Pflichtfunktionen 1–3 aus der Aufgabe sicher erfüllen (Training mit Datum, Sätze, Log mit Löschen, Fortschritt + Bestleistung, Muskelgruppen pro Training und pro Kalenderwoche, nicht trainierte hervorheben, verständliche Fehlermeldungen).
- Schnelles Eintragen im Gym: Werte vom letzten Mal vorausgefüllt, große –/+ Knöpfe.
- Anschaulich: Muskelfigur, Diagramme, Rekorde.

## Nicht-Ziele
- Kein Server, keine Konten, keine Datenbank, kein Build-Schritt.
- Keine Zielvorgaben (Sätze/Wdh) in Splits, keine Aufwärmsätze, kein Ton und keine Vibration beim Timer, kein Hell-Modus.

## Anti-Ziele
- Code, den der Schüler nicht erklären kann.
- Pflichtfunktionen, die wegen Extras wackeln.

## Rahmen
- **Eine HTML-Datei**, Speicherung nur im `localStorage`, Bibliotheken nur kostenlos über CDN.
- Oberfläche und Code-Kommentare auf Deutsch.
- Nur ausgedachte Beispieldaten.

## Ansätze (Code-Aufbau)
1. Reines JavaScript mit einem Datenobjekt: alles selbst erklärbar, aber viel Code zum Neuzeichnen.
2. Alpine.js: wenig Code, automatische Aktualisierung, aber weniger Struktur bei großen Apps.
3. Vue 3 über CDN: automatische Aktualisierung und klare Gliederung, aber ohne Internet beim Öffnen startet die ganze App nicht.

**Gewählt: 1. Reines JavaScript.** Zuerst wollte der Schüler Vue, hat dann aber umentschieden, weil das Eintragen im Gym auch ohne Netz funktionieren muss. Ohne Internet fehlen nur die Diagramme (Chart.js) und die Muskelfigur (Pfaddaten vom CDN).

Muskelfigur: **fertige Vorlage gewählt** (statt selbst zu zeichnen). Verwendet wird `body-muscles` (Apache-2.0, © Ivan Vulović). Die App nutzt nur die Pfaddaten der Muskeln (`FRONT_MUSCLES`, `BACK_MUSCLES`) und zeichnet daraus eine eigene SVG in Grün. Die Quelle und die Lizenz stehen in der App unter Einstellungen → „Über“ und in der Abgabe.

## Vom Schüler entschieden
**Design:** dunkel, Akzent Neon-Grün (#B6F23A). Unten eine Leiste mit 🏠 Start · 📋 Log · 📈 Fortschritt · 💪 Muskeln · 🗂 Splits. Oben rechts ein Zahnrad für die Einstellungen.

**Dashboard (Startseite):** Oben „Heute dran: <Tag> (<Split>)“ mit großem Start-Button, dazu „Anderer Tag“ und „Freies Training“. Darunter zwei Spalten, auch auf dem Handy: links die letzten Rekorde, rechts die Muskelfigur der Woche (klein, Antippen dreht auf die Rückseite).

**Live-Training:**
- Eine Kachelübersicht aller Übungen mit Fortschritt (z. B. ✓✓○ 2/3). Tippen öffnet die Detailansicht der Übung.
- In der Detailansicht steht „Letztes Mal: …“. Die Sätze sind mit den Werten vom letzten Mal vorausgefüllt, Wdh (±1) und kg (±2,5) lassen sich mit –/+ ändern oder direkt eintippen. Darunter „Satz fertig ✓“, „+ Satz“ und „– Satz“.
- Die Satzanzahl am Anfang entspricht dem letzten Mal, bei einer neuen Übung sind es 3.
- Übungen lassen sich im Training hinzufügen, entfernen und tauschen. Das gilt **nur für heute**, der Split selbst ändert sich nicht.
- Den Pausentimer startest du **manuell** (Standard 1:30). Am Ende wird er nur farbig angezeigt.
- Rekorde erscheinen **erst in der Zusammenfassung** nach „Beenden“.

**Log:** Liste aller Trainings. Man kann Trainings mit Datum nachtragen (ohne Timer), bearbeiten und löschen.

**Bestleistungen:** höchstes Gewicht (Pflicht), bestes geschätztes 1RM und die meisten Wdh je Gewicht.

**Splits:** eigene Splits aus Tagen mit Übungen (nur Übungen). Vorlagen: PPL, Anterior/Posterior, Torso/Limbs, Arnold, Bro-Split, Upper/Lower. Ein Split ist aktiv, und die App schlägt den nächsten Tag vor.

**Übungen:** 60+ Übungen. Eine Suche, Chips zum Filtern nach Muskelgruppe und die zuletzt benutzten Übungen oben. Eigene Übungen lassen sich mit Haupt- und Hilfsmuskeln anlegen.

**Muskelgruppen (15):** Brust, Rücken (Lat), Nacken/Trapez, unterer Rücken, Schulter vorne, Schulter seitlich, Schulter hinten, Bizeps, Trizeps, Unterarme, Bauch, Beine vorne, Beine hinten, Po, Waden. Jede Übung hat Haupt- und Hilfsmuskeln.

**Muskelreiz pro Satz** = Muskelfaktor × Wdh-Faktor × Gewichtsfaktor
- Muskelfaktor: Hauptmuskel 1, Hilfsmuskel 0,5
- Wdh-Faktor: 5–10 Wdh = 1 · 11–15 = 0,5 · unter 5 oder über 15 = 0,25
- Gewichtsfaktor (nur bei 5–10 Wdh): Gewicht ÷ bisheriges Bestgewicht dieser Übung (höchstens 1). Außerhalb des Bereichs ist der Faktor 1.

**Muskelfigur:** nur Grün. Nicht trainiert = Grundgrau. Die Farbstärke ist min(1, Reiz ÷ Ziel) und wird durch die Frequenz begrenzt: Bei 1 Trainingstag höchstens 60 %, ab 2 Tagen 100 %. Das Ziel ist einstellbar (Standard 10 effektive Sätze). Der Zeitraum ist umschaltbar: Kalenderwoche (Standard, mit ‹ KW 51 › zum Blättern), letzte 7 Tage oder letzter Split-Durchlauf. Tippt man einen Muskel an, erscheint „Brust: 9,5 eff. Sätze · 2× trainiert“.

**Körpergewicht:** wird einmal in den Einstellungen eingetragen. Bei Körpergewichtsübungen trägt man nur das Zusatzgewicht ein, gerechnet wird mit Körpergewicht + Zusatz.

**Fortschritt:** Übung wählen → Liste aller Einträge, Bestleistungen und ein Liniendiagramm (Chart.js), umschaltbar zwischen schwerstem Gewicht, geschätztem 1RM und Volumen.

**Statistiken:** Trainings pro Woche und Serie, Volumen (Wdh × kg) pro Training und Woche, geschätztes 1RM.

**Einstellungen:** Körpergewicht, Satz-Ziel für die Figur, Export/Import aller Daten als Datei, „Über“ mit Lizenzhinweis.

**Bauplan** (Pflicht zuerst, jeder Schritt mit vollständiger HTML-Datei und 3–5 Sätzen Erklärung):
1. Grundgerüst, dunkles Design, Leiste unten, 60+ Übungen, Live-Training (Kacheln, letztes Mal, Timer), Log mit Nachtragen, Bearbeiten und Löschen, Fehlerhinweise
2. Fortschritt pro Übung und Bestleistungen
3. Muskelgruppen (Haupt/Hilfs), Reiz-Berechnung, Ansicht pro Training und pro Woche mit „nicht trainiert“, eigene Übungen
4. Splits mit Vorlagen und „Heute dran“
5. Diagramme und Statistiken
6. Muskelfigur und Dashboard
7. Einstellungen und Export/Import

## Meine Entscheidungen (bitte prüfen)
- **Code-Aufbau:** ein Datenobjekt `daten` und pro Bereich eine Funktion `zeigeXY()`, die den Bereich neu zeichnet. Die Abschnitte sind nummeriert und deutsch kommentiert. Chart.js 4 und body-muscles werden mit fester Version per CDN geladen. Fehlt eine Bibliothek, erscheint ein Hinweis statt eines Fehlers.
- **1RM-Formel nach Epley:** kg × (1 + Wdh ÷ 30), weil sie verbreitet und einfach ist.
- **Serie** = Wochen hintereinander, in denen das Wochenziel erreicht wurde (einstellbar, Standard 3 Trainings).
- **Letzter Split-Durchlauf** = die letzten N Trainings, wobei N die Anzahl der Tage im aktiven Split ist.
- **Laufendes Training** wird nach jeder Eingabe gespeichert. Lädt die Seite neu, kommt die Frage „Training fortsetzen?“.
- **Ein localStorage-Schlüssel** `gymlog_daten` mit einer Versionsnummer. Testdaten aus dem bisherigen Schritt 1 werden einmalig übernommen.
- **Eingabegrenzen:** Wdh 1–200 (ganze Zahl), kg 0–1000. Ein Training braucht Datum, mindestens eine Übung und mindestens einen Satz.
- **Nicht trainierte Muskeln:** grau in der Figur, zusätzlich stehen sie in der Wochenliste mit „⚠ Nicht trainiert“ (für das Prüfkriterium).

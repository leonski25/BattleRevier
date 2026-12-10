# Revier einrichten – Schritt für Schritt

Alles ist gratis. Du brauchst einen Computer (Windows reicht) und etwa 20 Minuten.
Du richtest das **einmal** ein, danach schickst du deinen Freunden nur noch den Link.

---

## Schritt 1 – Firebase-Projekt erstellen (die gemeinsame Datenbank)

1. Geh auf **console.firebase.google.com** und melde dich mit deinem Google-Konto an.
2. Klick auf **„Projekt erstellen“**, nenne es `revier`. Google Analytics kannst du **ausschalten**.
3. Links im Menü: **Build → Authentication → Jetzt starten**.
   - Unter „Anbieter“ **E-Mail/Passwort** wählen → den ersten Schalter **aktivieren** → Speichern.
4. Links: **Build → Firestore Database → Datenbank erstellen**.
   - Standort: **eur3 (europe-west)** oder `europe-west6 (Zürich)`.
   - **Im Produktionsmodus starten** wählen → Erstellen.
5. In Firestore oben auf den Reiter **„Regeln“** klicken.
   - Alles löschen, den Inhalt der Datei **`firestore.rules`** hineinkopieren → **Veröffentlichen**.

> Du bleibst im Gratis-Plan „Spark“. Es wird nie eine Kreditkarte verlangt, solange du nicht selbst auf „Blaze“ wechselst. Für dich und deine Freunde reichen die Gratis-Limits bei Weitem.

## Schritt 2 – Firebase-Daten in die App eintragen

1. Oben links auf das **Zahnrad → Projekteinstellungen**.
2. Ganz unten bei „Meine Apps“ auf das Symbol **`</>`** (Web) klicken.
3. App-Name `Revier` eingeben, **Firebase Hosting NICHT anhaken** → App registrieren.
4. Du siehst einen Code-Block mit `const firebaseConfig = { apiKey: ..., ... }`.
5. Öffne die Datei **`config.js`** (mit dem Editor/Notepad) und ersetze
   `window.REVIER_FIREBASE = null;`
   durch
   `window.REVIER_FIREBASE = { apiKey: "...", authDomain: "...", ... };`
   – also die geschweiften Klammern mit deinen Werten. Speichern.

> Diese Werte dürfen öffentlich sein. Geschützt werden die Daten durch die Regeln aus Schritt 1.

## Schritt 3 – App auf GitHub Pages veröffentlichen

1. Erstelle ein Konto auf **github.com** (gratis).
2. Oben rechts **„+“ → New repository**. Name: `revier`, **Public** wählen → Create repository.
3. Auf der neuen Seite: **„uploading an existing file“** anklicken.
4. **Alle Dateien** aus dem Revier-Ordner ins Fenster ziehen (die Dateien selbst, nicht den Ordner) → unten **Commit changes**.
5. Im Repository: **Settings → Pages**.
   - Bei „Source“: **Deploy from a branch**, Branch **main**, Ordner **/ (root)** → **Save**.
6. Nach 1–2 Minuten ist die App online unter:
   **`https://DEIN-GITHUB-NAME.github.io/revier/`**

## Schritt 4 – GitHub-Adresse bei Firebase freigeben

1. Firebase → **Authentication → Einstellungen → Autorisierte Domains → Domain hinzufügen**.
2. Eintragen: `DEIN-GITHUB-NAME.github.io` → Hinzufügen.

## Schritt 5 – Auf dem Handy installieren

- **iPhone:** Link in **Safari** öffnen → Teilen-Symbol → **„Zum Home-Bildschirm“**.
- **Android:** Link in **Chrome** öffnen → ⋮ → **„Zum Startbildschirm hinzufügen“**.

Dann „Neu hier“ wählen, Name, Farbe, E-Mail und Passwort eingeben – fertig.

## Schritt 6 – Freunde einladen

Schick ihnen einfach den Link. Wenn alle angemeldet sind, kannst du Fremde aussperren:
Firebase → **Authentication → Einstellungen → Nutzeraktionen → „Kontoerstellung aktivieren“ ausschalten.**
(Für neue Freunde schaltest du es kurz wieder ein.)

---

## Läufe aufzeichnen (funktioniert mit gesperrtem Bildschirm)

| Gerät | Gratis-App | Nach dem Lauf |
|---|---|---|
| iPhone | **Open GPX Tracker** | Track öffnen → Teilen → „In Dateien sichern“ → in Revier „Lauf hochladen“ |
| Android | **OpenTracks** | Track → Teilen/Exportieren als **GPX** → in Revier hochladen |
| Garmin | – | connect.garmin.com → Aktivität → Zahnrad → „Nach GPX/TCX exportieren“ |
| Strava | – | strava.com → Aktivität → „…“ → „GPX exportieren“ |

## Spielregeln

- **Erobern:** Jede geschlossene Schlaufe (ab ca. 1500 m²) wird dein Gebiet. Die Runde muss sich kreuzen oder am Start enden (max. 60 m Abstand).
- **Klauen:** Umrundest du ein ungeschütztes Gebiet eines Freundes, gehört die Fläche dir.
- **Festungen:** Krafttraining eintragen → je 15 Min = 1 Festungspunkt. Auf der Karte ein eigenes Gebiet antippen → befestigen (bis Stufe 3).
  Ein Angriff auf eine Festung kostet sie 1 Stufe, aber keine Fläche.
- **Verfall:** Alle 7 Tage ohne neue Befestigung sinkt eine Festung um 1 Stufe.
- **Laufen & Velo:** Beides zählt. Die Sportart wird am Tempo erkannt (oder beim Aufzeichnen gewählt). Laufen: Abschnitte über 25 km/h zählen nicht, Velo: über 60 km/h. Pausen über 5 Min trennen die Spur. Jede Aufzeichnung zählt nur einmal.
- **Live aufzeichnen:** Auf der Karte „Aufzeichnen“ → Laufen/Velo → Start. Der Bildschirm muss an bleiben. Für Läufe mit gesperrtem Handy weiterhin Open GPX Tracker / OpenTracks nutzen.
- **Push bei Angriffen:** Gratis-App „ntfy“ installieren → in Revier unter „Ich“ → „Push einschalten“ → Kanal in ntfy abonnieren.

## Kampf & Dorf

- **Einwohner:** Die App zählt alle Häuser in deinem Gebiet (Daten von OpenStreetMap) und rechnet **4 Personen pro Haus**. Garagen, Scheunen, Kirchen usw. zählen nicht.
- **Truppen:** 20 Einwohner = 1 Truppenplatz (Kaserne: +10 % pro Stufe).
- **Coins:** 10 pro gelaufenem Kilometer, Goldminen (pro Stunde, max. 8 Std.), Kämpfe.
- **Kampf:** Gegner wählen → Truppen auf den Rasen tippen (gedrückt halten = mehrere). 50 % zerstört = 1 Stern, Burg zerstört = 1 Stern, 100 % = 1 Stern. Sieg ab 1 Stern: **Level-Up** + Coins. Jeden Gegner alle 6 Std.
- **Dorf:** Mit Coins Kanonen, Bogentürme, Mörser, Goldminen und Kasernen bauen und verbessern. Höheres Level = mehr und stärkere Gebäude.

## Wenn etwas nicht geht

- **„Demo-Modus“ steht oben:** `config.js` ist noch nicht ausgefüllt oder nicht hochgeladen.
- **Anmelden klappt nicht:** Schritt 4 vergessen (Domain freigeben) oder E-Mail/Passwort in Schritt 1 nicht aktiviert.
- **Änderung hochgeladen, aber App zeigt alte Version:** App schliessen und neu öffnen, ggf. 2 Minuten warten.

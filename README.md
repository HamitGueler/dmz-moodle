# DMZ Moodle

Lernplattform des Deutschen Muslimischen Zentrums (DMZ) für Unterrichtskreise. Lehrkräfte verwalten
Kurse, Material, Aufgaben, Quizze und Prüfungen; Schülerinnen und Schüler lernen, geben ab und sehen
ihren Fortschritt. Eine App für Android, iOS, Mac, Windows und den Browser.

Diese README ist die **einzige fachliche und technische Quelle**. Jede Änderung am Verhalten, an der
Oberfläche, an der API oder an der Pipeline wird hier im selben Pull Request nachgezogen.

## Inhaltsverzeichnis

1. [Produktvision](#1-produktvision)
2. [Funktionsumfang](#2-funktionsumfang)
3. [UX und Designsystem](#3-ux-und-designsystem)
4. [Rollen und Konten](#4-rollen-und-konten)
5. [Datenmodell und Geschäftsregeln](#5-datenmodell-und-geschäftsregeln)
6. [Architektur](#6-architektur)
7. [API](#7-api)
8. [Sicherheit und Datenschutz](#8-sicherheit-und-datenschutz)
9. [Azure und Kosten](#9-azure-und-kosten)
10. [Entwicklungsstand und Roadmap](#10-entwicklungsstand-und-roadmap)
11. [Lokale Entwicklung, Vorschau und CI/CD](#11-lokale-entwicklung-vorschau-und-cicd)
12. [Engineering Guidelines und Tests](#12-engineering-guidelines-und-tests)

---

## 1. Produktvision

- **Für wen:** Lehrkräfte und Schüler·innen der Unterrichtskreise des DMZ, dazu wenige Admins.
  Viele Nutzende sind minderjährig; viele nutzen nur das Handy.
- **Was es leisten soll:** ein Ort für Kurse statt WhatsApp-Gruppen, PDF-Anhänge und Papierlisten.
  Material, Abgaben, Quizze und Noten an einer Stelle, übersichtlich und auf Deutsch.
- **Leitlinien:** einfach vor vollständig; jede Ansicht erklärt sich selbst; Datenschutz für
  Minderjährige von Anfang an; Betriebskosten so niedrig wie möglich.

## 2. Funktionsumfang

Bestätigt von HG am 14.12.2026. Häkchen = im Code vorhanden und durch Tests abgedeckt.

### Kern

| Funktion | Stand |
| --- | --- |
| Konten und Rollen Admin, Lehrkraft, Schüler·in; Registrierung mit Gemeinschaftscode | ✅ |
| Kurse anlegen, bearbeiten, veröffentlichen, archivieren, löschen; Abschnitte (Themen/Wochen) | ✅ |
| Einschreibung per Kursschlüssel oder durch die Lehrkraft (mit Namensvorschlägen); Kurs verlassen; „Kurs beitreten“ für alle Rollen | ✅ (Link folgt) |
| Kreise (z. B. Brüderkreis, Schwesternkreis); ein Kurs gehört zu keinem, einem oder mehreren Kreisen; Zugang nur über den Kreis oder den Kursschlüssel | ✅ |
| Kursübersicht als Startseite mit Reitern „Ich leite“, „Mein Kreis“, „Weitere Kurse“ (alle Rollen), Kacheln oder Liste | ✅ |
| Kurs kopieren (z. B. gleicher Kurs für mehrere Kreise), mit Material und Quizzen ohne Abgaben | ✅ |
| Kursbanner: Farbe aus der Palette oder eigenes Bild | ✅ |
| Material: Markdown-Texte mit Editor und Vorschau, Links, Datei-Upload; Bilder und PDFs in der Vorschau (PDF zum Blättern), Herunterladen | ✅ (lokaler Speicher; Blob Storage mit Deployment) |
| Quizze je Abschnitt: Single Choice, Multiple Choice, Wahr/Falsch, Textaufgabe; Pflicht oder freiwillig; mit oder ohne Frist; automatische und manuelle Bewertung | ✅ |
| Quizfragen Lückentext, Zuordnung, Reihenfolge, Kurzantwort mit Musterlösung | ✅ |
| Datei-Abgabe (Hausaufgabe), Audio-Antwort (Aufnahme im Browser oder Audiodatei), Bild-Frage (Bild an jeder Frage) | ✅ (Aufnahme nur im Browser; auf dem Handy Datei wählen) |
| Aufgaben mit Frist, Datei- oder Textabgabe, Note und Feedback | ○ |
| Fehlerprotokoll für Admins (wie DMZ Finanzen) | ✅ |
| Abschlusstest-Optionen je Quiz: Zeitlimit (Server misst), Fragen mischen, 1–5 Versuche (bester zählt), Bestehensgrenze, Ergebnis erst nach der Frist | ✅ |
| Fragenpool (zufällige Auswahl aus mehr Fragen) | ○ |
| Bewertung automatisch und manuell, Notenbuch, Fortschritt | ○ |
| Hinweise und Fristen: Lehrkraft schreibt Hinweise im Kurs oder Kreis, optional mit Termin/Frist und Ablaufdatum („verschwindet nach …“); Übersicht zeigt aktive Hinweise und anstehende Quizfristen | ✅ |
| Push-Benachrichtigungen | ○ |

### Danach

Anwesenheit · Kalender mit Fristen · Zertifikat nach Abschluss · Forum/Kurs-Chat · Fragenbank ·
Notenexport CSV/PDF · Statistiken · Offline-Material.

### Später

- **KI-Quizgenerator:** erzeugt Fragen aus Kursmaterial **nur als Entwurf**; nichts erreicht
  Schüler·innen ohne Freigabe durch die Lehrkraft.
- **Gemeinsamer Login über DMZ-Apps** (z. B. mit DMZ Finanzen).

### Querschnitt

Alle Plattformen (Android, iOS, Mac, Windows, Browser) · Deutsch · Barrierefreiheit · Dunkelmodus ·
Datenschutz für Minderjährige mit Löschrecht · geringe Kosten.

## 3. UX und Designsystem

- **Farben:** DMZ-Marineblau `#2F404C` (Primär) und Beige `#EFDDB3` (Sekundär), abgeleitete Stufen
  in `mobile/src/theme` und `tailwind.config.js`. Farben, Abstände und Typografie kommen nur von dort.
- **Logo:** das DMZ-Berlin-Zeichen, je Plattform angepasst (README-Vorbild DMZ Finanzen):
  App-Icon auf Marineblau, Adaptive Icon für Android mit Sicherheitsabstand, Splash, Favicon,
  großes Zeichen auf der Anmeldung. Erzeugt aus `src/brand/logo.ts` mit `npm run icons`.
- **Navigation (HG, 15.12.2026):** am Handy Tab-Leiste unten (Kurse, Verwaltung für Lehrkräfte und
  Admins, Profil), ab 900 px Seitenleiste links. Startseite und Kursübersicht sind eine Seite (`/kurse`,
  `/` leitet dorthin): Begrüßung, „Weiter lernen“ bzw. „Zuletzt bearbeitet“, Reiter, Suche, Statusfilter.
  Reiter für alle Rollen „Mein Kreis“ und „Weitere Kurse“, Lehrkräfte und Admins zusätzlich „Ich leite“,
  Admins „Alle Kurse“ (ihr Standard). Am Handy sind drei und mehr Reiter waagerecht wischbar.
  Umschalter **Kacheln/Liste** neben dem Statusfilter; die Wahl bleibt auf dem Gerät gespeichert.
  In der Seitenleiste klappt „Kurse“ auf: Gruppen „Ich leite“, „Kreis: Name“ und „Weitere Kurse“, jede
  einzeln auf- und zuklappbar und anfangs zu. Die Gruppe des geöffneten Kurses klappt von selbst auf, der
  Kurs ist markiert (`aria-current`). Je Gruppe bis 8 Kurse und „Alle anzeigen“.
- **Adressen (HG, 15.12.2026):** jede Ansicht hat eine eigene URL, Zurück und Neuladen funktionieren,
  Links lassen sich teilen. Kurse stehen mit Name und ID in der Adresse: `/kurse/{name}-{id}`, z. B.
  `/kurse/tajwid-fuer-anfaenger-3f2a9c1e-…` (Name klein, Umlaute ausgeschrieben, `src/domain/paths.ts`).
  Maßgeblich ist die ID: `/kurse/{id}` allein oder ein alter Name nach dem Umbenennen öffnen denselben Kurs,
  die Adresse wird auf den aktuellen Namen umgeschrieben. Weitere Adressen: `/kurse?ansicht=leite|kreis|weitere|alle`,
  `/kurse/{name}-{id}/teilnehmende`, `/kurse/{name}-{id}/quiz/{quizId}[/abgaben]`, `/verwaltung/kreise[/{kreisId}]`,
  `/verwaltung/konten`, `/verwaltung/fehlerprotokoll`. Tabs sind Routen, keine versteckten Zustände.
  Ab 900 px zeigt ein Pfad über dem Titel, wo man ist (z. B. „Kurse › Tajwid › Teilnehmende“); Kurskarten,
  Kurse in der Seitenleiste und Pfadteile sind echte Links (Mittelklick, neuer Tab).
- **Zurück-Pfeil:** führt immer zur übergeordneten Seite (Kurs → Kursübersicht, Quiz → Kurs, Abgaben → Quiz),
  nicht durch den Verlauf zuletzt besuchter Kurse. Der Zurück-Knopf des Browsers bleibt der Verlauf.
- **Web-Vorschau als Artifact:** dort zeigt die Adresszeile die Artifact-Adresse. Die Seitenleiste nennt darum
  in der Vorschau die App-Adresse („Adresse: /kurse/…“), und Neuladen bleibt im selben Tab auf der Seite.
- **Baustand:** Seitenleiste und Profil zeigen „Stand …“ (`EXPO_PUBLIC_BUILD`, z. B. Commit und Zeit), damit
  klar ist, welche Version läuft.
- **Layout:** Inhalte höchstens 1200 px breit, Seitenleiste 264 px; Kurskarten im Raster (1 bis 3
  Spalten). Listen mit Detail (Verwaltung → Kreise) ab 900 px nebeneinander, am Handy nacheinander.
- **Dichte:** am Handy und bei Touch-Bedienung bleiben alle Bedienelemente mindestens 48 dp hoch.
  Ab 900 px Breite (Maus) sind Schaltflächen, Felder und Tabs kompakter (36–44 px), Tabs als
  Unterstrich-Leiste, Zeilenaktionen als kleine Symbole; am Handy liegen mehrere Zeilenaktionen
  hinter „⋯“, damit Titel nicht abgeschnitten werden.
- **Sortieren:** Abschnitte, Material und Quizfragen per Griff (⋮⋮) ziehen. Ohne Maus: Griff
  fokussieren und Pfeil hoch/runter; Screenreader bieten „nach oben/nach unten“ als Aktion an.
  Keine Pfeil-Schaltflächen mehr.
- **Material:** kompakte Zeilen; Dateien mit Typ-Kennung (z. B. „PDF“), Vorschau und Download statt großer
  Einbettung; lange Texte gekürzt mit „Weiterlesen“.
- **Datei-Vorschau (HG, 15.12.2026):** Klick auf ein Bild oder PDF öffnet eine dunkle Vollbild-Vorschau mit
  Titel, Dateiname und „Herunterladen“. Bilder passen sich ins Fenster ein. PDFs werden seitenweise gezeigt
  (pdf.js im Web, als Modul aus `public/pdfjs`, kopiert von `scripts/copy-pdfjs.mjs` nach `npm install`):
  Pfeile, Tastatur ← → und „Seite 2 von 5“. In der App öffnen PDFs im Systembetrachter. Andere Dateien:
  Herunterladen bzw. Öffnen. Je Zeile Symbolknöpfe „ansehen“ und „herunterladen“.
- **Zustände:** jede Ansicht hat Lade- (Skelett), Leer- (mit nächster Aktion) und Fehlerzustand
  (mit „Erneut versuchen“). Ist der Server beim Start nicht erreichbar (z. B. Kaltstart in Azure), bleibt
  die Anmeldung erhalten und die App zeigt „Server nicht erreichbar“ mit „Erneut versuchen“. Keine stillen Fehler; Erfolg und Fehler als kurze Meldung.
- **Gefährliche Aktionen** (Löschen, Archivieren, Abmelden, Austragen) immer mit Bestätigung, die
  sagt, was passiert.
- **Formulare:** Prüfung sofort beim Absenden mit deutscher Meldung am Feld; Auswahlfelder immer
  als `Select` (ComboBox), keine Radiobutton-Listen. Ausnahme: Antworten in Quizzen (eine oder
  mehrere Optionen wählen) sind Auswahlzeilen mit Radio- bzw. Checkbox-Verhalten, weil sie die Antwort
  selbst sind und kein Formularfeld; die Farbwahl des Banners zeigt Farbfelder.
- **Barrierefreiheit:** Touch-Ziele mindestens 48 dp (siehe „Dichte“), Accessibility-Labels an allen Bedienelementen,
  Rollen (`tab`, `button`, `header`), ausreichender Kontrast in Hell und Dunkel.
- **Dunkelmodus:** System, Hell oder Dunkel, wählbar im Profil.
- **Sprache:** Deutsch, du-Form, kurze Sätze, geschlechtergerecht mit Mittelpunkt (Schüler·in).

## 4. Rollen und Konten

### Rollen

| Plattformrolle | Darf |
| --- | --- |
| **Admin** | alles; Konten anlegen, Rollen ändern, sperren, Passwort zurücksetzen; Gemeinschaftscode ändern |
| **Lehrkraft** | Kurse anlegen; eigene Kurse verwalten (Kursrolle Lehrkraft); Kreismitglieder zuordnen und bestätigen; selbst anderen Kursen beitreten (Lehrende lernen auch) |
| **Schüler·in** | eingeschriebenen, nicht im Entwurf befindlichen Kursen folgen; Kurse des eigenen Kreises sehen; andere Kurse nur per Kursschlüssel; den eigenen Kreis nicht selbst ändern |

Zusätzlich hat jedes Mitglied eines Kurses eine **Kursrolle** (Lehrkraft oder Teilnehmende·r).
Wer einen Kurs anlegt, ist dort Lehrkraft. Schüler·innen können keine Kursrolle Lehrkraft haben.

### Konten

- Eigene Konten mit Benutzername und Passwort, **ohne E-Mail** (Minderjährige, Datensparsamkeit).
- Registrierung nur mit dem vierstelligen **Gemeinschaftscode**, den der Admin festlegt; neue Konten
  sind Schüler·innen. Lehrkräfte werden vom Admin hochgestuft oder angelegt.
- Vom Admin vergebene Startpasswörter müssen beim ersten Anmelden geändert werden. Der Server lässt bis
  dahin nur „eigenes Konto lesen“ und „Passwort ändern“ zu (403 für alles andere).
- Passwort vergessen: Admin setzt ein neues Startpasswort; alte Sitzungen werden ungültig.

## 5. Datenmodell und Geschäftsregeln

| Entität | Felder (Auszug) |
| --- | --- |
| `User` | Id, Username (klein, eindeutig), DisplayName, Role, PasswordHash, Disabled, MustChangePassword, SecurityStamp |
| `Course` | Id, Title, Description, Status (Draft/Published/Archived), EnrollmentKey, Version (ETag) |
| `CourseMember` | CourseId, UserId, Role (Teacher/Student), JoinedAt |
| `Section` | Id, CourseId, Title, Summary, Position, Visible, Version |
| `Circle` | Id, Name (eindeutig), Description, Position; `User.CircleId` + `CircleStatus` (None/Pending/Confirmed) |
| `CourseCircle` | CourseId, CircleId (Zielgruppe „bestimmte Kreise“); `Course.Audience` = Enrolled/Community/Circles |
| `Course` (Banner) | BannerColor (Palette oder null = automatisch), BannerImageKey + BannerImageType (beide gesetzt oder beide leer) |
| `Material` | Id, SectionId, Kind (Text/Link/File), Title, Body (Markdown), Url, StorageKey, FileName, ContentType, Size, Position, Version |
| `Quiz` | Id, SectionId, Title, Description, Required, DueAt, Visible, Position, Version |
| `QuizQuestion` / `QuizOption` | Kind (SingleChoice/MultipleChoice/TrueFalse/Text), Prompt, Points (0–100), SampleAnswer; Optionen mit IsCorrect |
| `QuizSubmission` / `QuizAnswer` | eine Abgabe je Person und Quiz (eindeutig), Status AwaitingReview/Graded, Score, MaxScore; Antworten mit gewählten Optionen, Text, Punkten |
| `ClientError` | Fehlerprotokoll: Zeit, Konto, Rolle, Quelle, Name, Meldung, Stack, Aktion, HTTP-Status, Plattform, Version |
| `Setting` | Key, Value (z. B. Gemeinschaftscode) |
| `AuditEntry` | wer hat wann was geändert (Konten, Kurse, Mitglieder) |

Regeln (Backend: `DmzMoodle.Domain/CourseAccess.cs`; App spiegelt sie in `src/domain/rules.ts`,
im verbundenen Modus entscheidet nur das Backend):

- **Sehen:** Admin immer; Lehrkraft des Kurses immer; Teilnehmende nur, wenn der Kurs nicht im
  Entwurf ist. Archivierte Kurse bleiben lesbar.
- **Verwalten** (bearbeiten, Abschnitte, Mitglieder, Schlüssel): Admin oder Lehrkraft des Kurses;
  Inhalte ändern nur, solange nicht archiviert.
- **Status:** Entwurf ↔ Veröffentlicht, Entwurf/Veröffentlicht → Archiviert, Archiviert → Entwurf.
- **Löschen** ist endgültig und nur für Entwürfe und archivierte Kurse erlaubt.
- **Kursschlüssel:** 8 Zeichen aus `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (keine verwechselbaren Zeichen);
  Eingabe ohne Rücksicht auf Groß-/Kleinschreibung, Leer- und Bindestriche. Beitritt nur in
  veröffentlichte Kurse.
- **Teilnehmendenliste:** Verwaltende sehen alle; Teilnehmende sehen nur die Kursleitung
  (Datenschutz unter Minderjährigen).
- **Mindestens eine Lehrkraft:** die letzte Lehrkraft eines Kurses kann weder entfernt noch zur
  Teilnehmenden herabgestuft werden, auch nicht über einen Rollenwechsel in der Verwaltung.
- **Austreten** geht immer, auch wenn der Kurs inzwischen wieder ein Entwurf ist.
- **Abschnitte:** unsichtbare Abschnitte sehen nur Verwaltende.
- **Kreise:** Admins legen Kreise an. Ein Konto ist in höchstens einem Kreis. Den Kreis wählt man nur
  bei der Registrierung („wartet auf Bestätigung“, bis eine Lehrkraft oder ein Admin bestätigt);
  danach ordnen ihn nur Lehrkräfte und Admins zu oder ändern ihn (kein Wechsel im Profil).
- **Zugang zu Kursen (HG, 14.12.2026):** in einen Kurs kommt man nur über seinen Kreis oder mit dem
  Kursschlüssel (oder wenn die Lehrkraft einen einträgt). Eine Zielgruppe „ganze Gemeinschaft“ gibt es
  nicht. Ein Kurs kann mehreren Kreisen gehören (z. B. Tajwid für Brüder und Schwestern); bestätigte
  Mitglieder dieser Kreise sehen ihn nach dem Veröffentlichen ohne Schlüssel. Ohne Kreis ist er ein
  reiner Schlüsselkurs.
- **Kopien sind unabhängig:** eine Kopie (z. B. derselbe Kurs für den Schwesternkreis 2) hat eigene
  Abschnitte, Materialien, Dateien und Quizze. Änderungen an der Kopie ändern das Original nicht und
  umgekehrt (Test `Kurs_kopieren_ergibt_Entwurf_mit_Inhalten_fuer_anderen_Kreis`).
- **Kurs kopieren:** nur, wer den Kurs verwaltet und Kurse anlegen darf; die Kopie ist ein Entwurf ohne
  Teilnehmende und Schlüssel, mit Abschnitten, Material, Dateien, Banner und Quizzen (ohne Abgaben).
- **Kursbanner:** ändern darf, wer Inhalte bearbeiten darf; Farben nur aus der Palette (alle mit weißer
  Schrift lesbar), Bilder PNG/JPEG/WebP bis 5 MB, ausgeliefert nur über signierte Adressen.
- **Quizze:** anlegen, ändern, löschen nur mit Bearbeitungsrecht; unsichtbare Quizze sehen nur
  Verwaltende. Teilnehmende geben **einmal** ab, nur im veröffentlichten Kurs und vor der Frist; die
  Kursleitung gibt nicht ab. Lösungen und Musterlösungen sehen Teilnehmende erst nach ihrer Abgabe.
  Auswahlfragen werden automatisch bewertet (volle Punkte nur bei genau den richtigen Optionen,
  sonst 0), Textaufgaben bewertet die Kursleitung (0 bis Punkte der Frage; leere Antwort = 0).
  **Weitere Fragetypen (HG, 15.12.2026)**, Regeln in `QuestionScoring.cs` bzw. `scoring.ts`:
  *Lückentext* (Lücken „___“ im Text, je Lücke eine Lösung mit erlaubten Schreibweisen durch „|“;
  anteilig nach richtigen Lücken, abgerundet), *Zuordnung* (Paare links/rechts, Teilnehmende ordnen
  die rechten Seiten zu; anteilig nach richtigen Paaren), *Reihenfolge* (Einträge werden gemischt
  gezeigt; volle Punkte nur bei ganz richtiger Reihenfolge, die Antwort muss vollständig sein),
  *Kurzantwort* (akzeptierte Schreibweisen; Treffer = volle Punkte, sonst bewertet die Kursleitung;
  Musterlösung nach der Abgabe). Vergleich ohne Groß-/Kleinschreibung, Leerraum zusammengezogen.
  *Datei-Abgabe* und *Audio-Antwort*: Abgabe als `multipart/form-data` (Feld `answers` mit der JSON-Liste,
  Dateien `file_<Fragen-ID>`), Dateien im Dateispeicher, Zugriff nur über signierte Adressen für die Person
  selbst und Verwaltende; ohne Datei 0 Punkte, sonst Handbewertung. *Bild-Frage*: Bilder (PNG/JPEG/WebP bis
  5 MB) werden vorab am Kurs hochgeladen (`POST /courses/{id}/quiz-images`) und an Fragen gehängt; nicht mehr
  verwendete Bilder werden beim Speichern, Quiz-/Abschnitts-/Kurslöschen entfernt, Kopien bekommen eigene Bilder.
  Lösungen (Lücken, Kurzantwort, rechte Seite der Zuordnung, richtige Reihenfolge) liefert die API
  erst nach der eigenen Abgabe (bei mehreren Versuchen erst nach dem letzten) oder an Verwaltende; die rechten Seiten kommen vorab getrennt und
  alphabetisch (`choices`). Von Hand bewertbar sind nur Textaufgabe und Kurzantwort. Nach
  der ersten Abgabe sind die Fragen fest; Titel, Hinweis, Pflicht, Frist und Sichtbarkeit bleiben änderbar.
  Die Abgabenliste ist nach dem aktuell bestätigten Kreis der Person gruppiert (aufklappbar,
  „Ohne Kreis“ zuletzt; Kreise mit offenen Bewertungen sind aufgeklappt); bei nur einer Gruppe flach.
- **Verwaltung (HG, 14.12.2026):** Lehrkräfte haben dieselbe Kreis-Verwaltung wie Admins (Mitglieder
  bestätigen, ablehnen, hinzufügen, verschieben, entfernen), aber ohne Konten, Fehlerprotokoll und
  ohne Kreise anlegen, umbenennen oder löschen. Hinzufügen geht über die Personensuche im Kreis;
  die Vorschläge zeigen, in welchem Kreis jemand gerade ist.
- **Teilnehmer-Vorschläge:** nur Lehrkräfte und Admins, nur aktive Konten, höchstens 10 Treffer mit
  Name und Benutzername (Treffer am Wortanfang zuerst).
- **Fehlerprotokoll:** jedes angemeldete Konto meldet technische Fehler (1–20 je Anfrage, Rate-Limit
  je Konto); der Server bereinigt Tokens und Dateipfade, Konto und Rolle kommen aus dem Token. Lesen
  und Leeren nur Admins. Aufbewahrung 30 Tage bzw. höchstens 2000 Einträge.
- **Hinweise und Fristen (HG, 15.12.2026):** ein Konzept für Ankündigungen und Termine. Ein Hinweis
  gehört genau einem Kurs **oder** einem Kreis (Datenbank-Check `CK_Notices_Target`), hat Titel
  (3–120), Text (≤ 2000), optional einen Termin (`dueAt`) und ein Ablaufdatum (`expiresAt`, in der
  Zukunft und nicht vor dem Termin). Schreiben im Kurs darf, wer Inhalte bearbeiten darf; im Kreis,
  wer Kreismitglieder verwalten darf (Lehrkraft, Admin). Lesen: Teilnehmende des Kurses bzw.
  bestätigte Mitglieder des Kreises. Abgelaufene Hinweise sehen nur Schreibberechtigte (markiert
  „Abgelaufen“). Die Übersicht (`GET /agenda`) zeigt aktive Hinweise aus eigenen Kursen und dem
  eigenen Kreis, nach Termin sortiert, und anstehende Fristen sichtbarer Quizze, die man noch nicht
  abgegeben hat (Kursleitung sieht die Fristen ihrer Kurse). Regeln: `NoticeRules` in
  `CourseAccess.cs`, gespiegelt in `rules.ts`.
- **Grenzen:** Benutzername 3–32, Passwort 10–128, Anzeigename ≤ 80, Kurstitel 3–120,
  Beschreibung ≤ 4000, Abschnittstitel ≤ 120, Zusammenfassung ≤ 2000 Zeichen.
- **Gleichzeitige Änderungen:** jede änderbare Entität hat eine Version; Änderungen senden sie als
  `If-Match`, bei Abweichung antwortet die API mit **409** und die App lädt neu.

  **Abschlusstest-Optionen** (je Quiz, alle optional): *Zeitlimit* 1–300 Minuten: Teilnehmende starten den Versuch
  (`POST …/start`), der Server merkt sich den Beginn und nimmt Abgaben bis Limit plus 30 s Zusatzzeit an; die App
  zeigt den Countdown und gibt bei Ablauf automatisch ab. Läuft die Zeit ohne Abgabe ab, verfällt der Versuch mit
  0 Punkten. *Fragen mischen*: je Person und Versuch feste, andere Reihenfolge (auch der Auswahlantworten).
  *Versuche* 1–5: der beste Versuch zählt (höchste Punktzahl, bei Gleichstand der spätere), Lösungen erst nach dem
  letzten Versuch. *Bestehensgrenze* 1–100 %: „Bestanden“/„Nicht bestanden“ sobald bewertet. *Ergebnis erst nach der
  Frist*: bis dahin weder Punkte noch Lösungen (braucht eine Frist). Regeln in `QuizRules` und `src/domain/rules.ts`.

## 6. Architektur

```
mobile/   Expo 54, React Native 0.81, TypeScript strict, Expo Router, gluestack-ui v3 + NativeWind,
          TanStack Query, lucide-Icons. Eine Codebasis für Android, iOS, Web (und Mac/Windows über den Browser).
backend/  .NET 10 Minimal API, EF Core 10 (Azure SQL; SQLite lokal und in Tests), JWT-Anmeldung.
infra/    (folgt) Bicep für Azure.
```

### App (`mobile/`)

| Ordner | Inhalt |
| --- | --- |
| `src/app` | Routen (Expo Router): `(auth)` Anmeldung/Registrierung, `(app)` Kurse (zugleich Startseite), Verwaltung, Profil |
| `src/theme` | Designsystem: Farben, Abstände, Breakpoints, Hooks |
| `src/domain` | Regeln, Validierung, Formatierung; ohne UI, voll getestet |
| `src/data` | API-Client (Zeitlimit, Wiederholung, deutsche Fehlertexte), Query-Hooks, Vorschau-Server |
| `src/auth` | Sitzung, Token im sicheren Speicher (Keystore/Schlüsselbund, im Web `localStorage`) |
| `src/components` | wiederverwendbare Bausteine (Layout, Felder, Karten, Zustände, Dialoge) |
| `src/navigation` | Tab-Leiste und Seitenleiste |

### Backend-Anbindung

`EXPO_PUBLIC_API_URL` wird beim Bauen fest eingesetzt. Mit Adresse spricht die App mit dem Backend.
**Ohne Adresse startet die Vorschau** (Abschnitt 11): ein kleiner Server läuft in der App selbst und
beantwortet dieselben API-Aufrufe nach denselben Regeln. Die Oberfläche kennt keinen Sonderweg.

### Backend (`backend/`)

| Projekt | Inhalt |
| --- | --- |
| `DmzMoodle.Domain` | Rollen, Berechtigungsregeln, Validierung; reine Funktionen |
| `DmzMoodle.Api` | Endpunkte, EF-Core-Kontext und Migrationen, Anmeldung, ProblemDetails, Health-Checks |
| `DmzMoodle.Tests` | Unit-Tests der Domain und Integrationstests der API (WebApplicationFactory, SQLite) |

## 7. API

Basis `/api/v1`, JSON, Fehler als `application/problem+json` mit deutschem `detail`.
Health: `/health/live`, `/health/ready` (mit Datenbank).

| Bereich | Endpunkte |
| --- | --- |
| Anmeldung | `POST /auth/login`, `POST /auth/register`, `GET /auth/username-available` |
| Eigenes Konto | `GET/PUT /me`, `PUT /me/password` |
| Verwaltung (Admin) | `GET/POST /admin/users`, `PATCH /admin/users/{id}`, `POST /admin/users/{id}/reset-password`, `GET/PUT /admin/community-code` |
| Kurse | `GET/POST /courses`, `GET/PUT/DELETE /courses/{id}`, `POST /courses/{id}/status` |
| Einschreibung | `POST/DELETE /courses/{id}/enrollment-key`, `GET/POST /courses/{id}/members`, `DELETE /courses/{id}/members/{userId}`, `POST /enrollments` |
| Abschnitte | `POST /courses/{id}/sections`, `PUT /courses/{id}/sections/order`, `PUT/DELETE /courses/{id}/sections/{sectionId}` |
| Kreise | `GET /circles`, `GET /circles/overview`, `POST/PUT/DELETE /circles[/{id}]`, `GET/POST /circles/{id}/members`, `POST /circles/{id}/members/{userId}/confirm`, `DELETE /circles/{id}/members/{userId}` |
| Kurs kopieren | `POST /courses/{id}/copy` |
| Material | `POST /courses/{id}/sections/{sectionId}/materials`, `POST …/materials/files` (multipart), `PUT …/materials/order`, `PUT/DELETE …/materials/{materialId}`, `GET …/materials/{materialId}/link`, `GET /files/{materialId}?exp&sig` |
| Kursbanner | `PUT /courses/{id}/banner`, `POST/DELETE /courses/{id}/banner/image`, `GET /banners/{courseId}?exp&sig` |
| Quizze | `POST /courses/{id}/sections/{sectionId}/quizzes`, `GET/PUT/DELETE /courses/{id}/quizzes/{quizId}`, `POST /courses/{id}/quizzes/{quizId}/start`, `POST/GET /courses/{id}/quizzes/{quizId}/submissions`, `PUT …/submissions/{submissionId}/grades` |
| Quiz-Dateien | `POST /courses/{id}/quiz-images`, `GET /quiz-images/{id}?exp&sig`, `GET /quiz-files/{answerId}?exp&sig` |
| Hinweise und Fristen | `GET /agenda`, `GET/POST /courses/{id}/notices`, `GET/POST /circles/{id}/notices`, `PUT/DELETE /notices/{id}` (`PUT` mit `If-Match`) |
| Teilnehmer-Vorschläge | `GET /users/search?q=` (Lehrkraft, Admin; mit `circleId`, `circleName`, `circleStatus`) |
| Fehlerprotokoll | `POST /client-errors` (angemeldet), `GET/DELETE /client-errors` (Admin) |

Abgaben (`SubmissionDto`) enthalten `circleId` und `circleName` des bestätigten Kreises (sonst `null`).

Listen sind seitenweise (`page`, `pageSize`). Änderungen an Kursen, Bannern, Abschnitten, Material
und Quizzen verlangen `If-Match` mit dem ETag.

## 8. Sicherheit und Datenschutz

- **Autorisierung nur serverseitig.** Akteur und Rolle kommen ausschließlich aus dem Token;
  Berechtigungen ausschließlich über `CourseAccess`.
- **Passwörter:** PBKDF2 (ASP.NET Identity PasswordHasher). **Tokens:** JWT, 12 h gültig, mit
  SecurityStamp, der bei Passwortwechsel, Sperre und Rollenwechsel neu gesetzt wird. Jede Anfrage
  prüft den Stamp, damit gesperrte Konten sofort draußen sind.
- **Rate-Limit** auf Anmeldung und Registrierung (Standard 10 je IP und Minute) und auf das
  Fehlerprotokoll (30 Meldungen je Konto und Minute).
- **Dateien** (Material, Bannerbilder) nur mit erlaubten Endungen; der Typ kommt aus der Endung, nie
  aus dem Upload. Ausgeliefert nur über kurzlebige, HMAC-signierte Adressen mit `nosniff` und
  `Content-Security-Policy: sandbox`.
- **Audit-Log** für Konten-, Kurs- und Mitgliederänderungen.
- **Minderjährige:** keine E-Mail, keine Telefonnummer; Teilnehmende sehen keine Mitschüler·innen.
  **Löschrecht:** Konten werden auf Wunsch gelöscht (Admin-Funktion folgt mit Abschnitt 10).
- **Geheimnisse** (Signierschlüssel, Datenbankverbindung) nur als Umgebungsvariablen bzw. Azure
  Key Vault/Container-Apps-Secrets, nie im Repository.
- Demo-Konten werden nur in `Development` angelegt und nie in Produktion.

## 9. Azure und Kosten

Ziel: so wenig Kosten wie möglich, gleiche Subscription wie DMZ Finanzen, aber getrennt.

| Baustein | Wahl | Warum |
| --- | --- | --- |
| Ressourcengruppe | `rg-dmz-moodle` | getrennt von Finanzen, gemeinsam abrechenbar |
| API | Azure Container Apps (Consumption, skaliert auf 0) | monatliches Freikontingent je Subscription |
| Datenbank | Azure SQL Database, kostenloses Angebot (Serverless, pausiert automatisch) | relationale Daten (Kurse, Noten), Freikontingent |
| Dateien | Azure Blob Storage (Hot/Cool) | Material und Abgaben; Cent-Beträge bei kleinen Mengen |
| Web-App | Azure Static Web Apps (Free) für den Betrieb; bis dahin privates Claude-Artifact | statischer Export der App, nicht öffentlich |

Die genauen Freigrenzen stehen bei Microsoft ([SQL-Freiangebot](https://learn.microsoft.com/azure/azure-sql/database/free-offer),
[Container-Apps-Preise](https://azure.microsoft.com/pricing/details/container-apps/)) und werden vor dem
Anlegen geprüft. **Es werden keine kostenpflichtigen Ressourcen ohne Freigabe angelegt.**
Bicep unter `infra/` folgt mit dem ersten Deployment.

## 10. Entwicklungsstand und Roadmap

**Stand (14.12.2026):** Konten, Rollen, Verwaltung, Kurse, Abschnitte, Einschreibung, Kreise und
Zielgruppen, Kurs kopieren, Material mit Markdown-Editor und Upload, Kursbanner, Quizze mit
Bewertung (Abgaben nach Kreis), Teilnehmer-Vorschläge und Fehlerprotokoll, echte URLs, neue
Verwaltung (auch für Lehrkräfte), Sortieren per Ziehen, kompakte Desktop-Dichte, in App und Backend, mit Tests und CI
(Abschnitt 2, Häkchen). Dateien liegen bis zum Deployment im lokalen Speicher des Servers
(`Storage:LocalPath`); Blob Storage folgt mit Azure.

**Offen** (je ein Pull Request):
1. Einschreibe-Link; Dateien in Azure Blob Storage.
2. Quizfragen Lückentext und Zuordnung; Aufgaben mit Datei- oder Textabgabe, Bewertung und Feedback.
3. Prüfungen mit Fragenpool und Zeitlimit.
4. Notenbuch und Fortschritt; Mitteilungen und Push.
5. Azure-Infrastruktur (Bicep) und Deployment-Workflow, nach Freigabe der Kosten.
6. Konto löschen (Löschrecht) und Datenexport.

## 11. Lokale Entwicklung, Vorschau und CI/CD

### Voraussetzungen

Node 22, .NET SDK 10, für die APK Java 17 und Android SDK.

### Backend

```bash
cd backend
dotnet run --project DmzMoodle.Api --urls http://127.0.0.1:5080   # Development: SQLite, Testkonten
dotnet test DmzMoodle.slnx
dotnet format DmzMoodle.slnx --verify-no-changes
dotnet tool restore && dotnet ef migrations add <Name> --project DmzMoodle.Api   # neue Migration (SQL Server)
```

Testkonten in Development: `admin`, `lehrer`, `schueler`, Passwort `dmz-moodle-demo`,
Gemeinschaftscode `1234`. Nur lokal, keine echten Daten. Lokal legt SQLite die Tabellen nur beim
ersten Start an (`EnsureCreated`, Migrationen gelten für SQL Server): nach einer Modelländerung
`backend/DmzMoodle.Api/dmz-moodle-dev.db*` löschen und neu starten.

### App

```bash
cd mobile
npm ci
npm start                                   # Expo (Handy mit Expo Go, Web mit „w“)
EXPO_PUBLIC_API_URL=http://127.0.0.1:5080 npm run web    # gegen das lokale Backend
npm run lint && npm run typecheck && npm test && npm run test:flows
```

### Vorschau

Ohne `EXPO_PUBLIC_API_URL` läuft die App mit dem eingebauten Vorschau-Server: Beispielkurse und
Testkonten `admin`, `lehrer`, `schueler` mit Passwort `vorschau123`, Gemeinschaftscode `1234`,
Kursschlüssel `S1RA7MKA` (Sira). Kreise Brüderkreis, Aktiver Brüderkreis 2 und Schwesternkreis
(Amina ist bestätigt im Schwesternkreis); im Tajwid-Kurs ein Quiz mit allen Fragetypen und einer
Abgabe von Bilal, die auf Bewertung wartet. Daten bleiben nur auf dem Gerät bzw. im Browser. Die Anmeldeseite
zeigt einen Hinweis. Die Vorschau ersetzt keinen Demo-Modus in der Produktion: sobald eine
Server-Adresse gesetzt ist, gibt es sie nicht.

### CI/CD (GitHub Actions)

Das Repository nutzt **SHA-256-Git-Objekte**; alle Workflows checken darum mit einem eigenen Schritt
aus (`git init --object-format=sha256`), nicht mit `actions/checkout`.

| Workflow | Wann | Was |
| --- | --- | --- |
| **Validate** (`ci.yml`) | jeder PR, `main` | App: Lint, Typprüfung, Unit-Tests mit Coverage, Ablauftests. Backend: Format, Tests mit Coverage, Migrationen vollständig, Schwachstellen. E2E: Web-Build gegen echtes Backend in Chromium (Desktop und Handy). Pflicht-Check `validate`. |
| **Android APK** (`android.yml`) | `main`, manuell, PRs mit Build-Dateien | Vorschau-APK als Artefakt `dmz-moodle-vorschau-apk`; manuell mit `api_url` eine Server-APK |
| **Web-Ansicht** (`web.yml`) | `main`, PRs mit App-Änderungen, manuell | Web-Export (Vorschau) als Artefakt `dmz-moodle-web`, vorbereitet für ein privates Claude-Artifact |
| Dependabot | wöchentlich | npm, NuGet, Actions; Expo/React Native nur per SDK-Upgrade |

**APK holen:** Actions → „Android APK“ → letzter Lauf → Artefakt `dmz-moodle-vorschau-apk` laden,
entpacken, `app-release.apk` auf dem Android-Handy öffnen (Installation aus unbekannten Quellen erlauben).

**Web-Ansicht:** als privates Claude-Artifact (nur für den Eigentümer sichtbar, teilbar über claude.ai),
nicht auf GitHub Pages, weil Pages bei einem privaten Repository einen bezahlten Plan braucht und die Seite
trotzdem öffentlich wäre. Erzeugen:

```bash
cd mobile
EXPO_PUBLIC_BUILD="$(git rev-parse --short HEAD) · $(TZ=Europe/Berlin date +'%d.%m.%Y %H:%M')" \
  npx expo export --platform web --output-dir dist-artifact --clear
node scripts/web-artifact.mjs dist-artifact   # relative Pfade, Ordner expo/ statt _expo/, Start unter „/“
```

Danach `index.html`, `favicon.ico` und die Dateien unter `expo/` als Artifact veröffentlichen. Dasselbe
Ergebnis liegt nach jedem Lauf von „Web-Ansicht“ im Actions-Artefakt `dmz-moodle-web`.

## 12. Engineering Guidelines und Tests

### Grundsätze

- Kleine, fokussierte Pull Requests gegen `main`; Validate muss grün sein.
- README zuerst lesen und im selben PR aktualisieren.
- TypeScript strict mit `noUncheckedIndexedAccess`; C# mit `TreatWarningsAsErrors` und Analyzern.
- Regeln gehören in die Domain (Backend `DmzMoodle.Domain`, App `src/domain`), nicht in Bildschirme
  oder Endpunkte.
- Fehler sind Teil des Vertrags: deutsche, verständliche Meldungen; nie stille Fehler.
- Keine Geheimnisse, echten Belege oder personenbezogenen Daten im Repository.

### Tests

| Ebene | Werkzeug | Ort |
| --- | --- | --- |
| Domain (App) | Jest + ts-jest | `mobile/src/domain/__tests__` |
| API-Client und Vorschau-Server | Jest | `mobile/src/data/__tests__` |
| Ablauftests: ganze App mit Expo Router, bedient über Texte und Screenreader-Namen | jest-expo + Testing Library | `mobile/src/__flows__` |
| Web-E2E: echte App im Browser gegen echtes Backend, Desktop und Handy | Playwright | `mobile/e2e` |
| Layout-Wächter: alle Hauptansichten je Rolle bei 1280 px, 1000 px und Handy; nichts ragt aus dem Fenster, kein Text abgeschnitten | Playwright | `mobile/e2e/layout.spec.ts` |
| Material: PDF hochladen, in der Vorschau blättern, herunterladen | Playwright | `mobile/e2e/material.spec.ts` |
| Navigation: Kursadresse mit Name und ID (Direktaufruf, Neuladen, reine ID), Zurück-Pfeil, Seitenleiste auf/zu, Reiter, Kacheln/Liste | Playwright | `mobile/e2e/navigation.spec.ts` |
| Quiz: Datei-Abgabe und Bild-Frage gegen echtes Backend | Playwright | `mobile/e2e/quiz-files.spec.ts` |
| Abschlusstest-Optionen: Versuche, Zeitlimit mit Start, Bestehensgrenze, Ergebnis nach Frist | xUnit, Jest | `QuizApiTests`, `QuizOptionRulesTests`, `previewServer.test.ts`, `quiz.test.tsx` |
| Hinweise: Lehrkraft schreibt Hinweis mit Termin, Schüler·in sieht ihn in der Übersicht | Playwright | `mobile/e2e/notices.spec.ts` |
| Domain (Backend) | xUnit | `backend/DmzMoodle.Tests/Unit` |
| API-Integration (Rechte, Validierung, 409) | xUnit + WebApplicationFactory + SQLite | `backend/DmzMoodle.Tests/Integration` |

Web-E2E lokal:

```bash
cd backend && dotnet run --project DmzMoodle.Api --urls http://127.0.0.1:5080 &
cd mobile && EXPO_PUBLIC_API_URL=http://localhost:4173 npx expo export --platform web --output-dir dist-e2e --clear
npx playwright test
```

Jede neue Funktion bringt Tests auf der passenden Ebene mit: Regeln als Unit-Test, Berechtigungen als
API-Integrationstest, neue Abläufe als Ablauftest.

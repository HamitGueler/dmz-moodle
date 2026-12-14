# Hinweise für Claude

Die README ist die einzige fachliche und technische Quelle. Vor jeder Änderung lesen, insbesondere
Abschnitt 3 (UX/Designsystem), 5 (Regeln) und 12 (Engineering Guidelines), und bei jeder Änderung mit
aktualisieren.

## Arbeitsweise
- Änderungen auf eigenem Branch, Pull Request gegen `main`. CI (Validate) muss grün sein.
- Repository nutzt SHA-256-Git-Objekte. Checkout-Schritte in den Workflows nicht auf `actions/checkout`
  zurückstellen; .NET-Builds brauchen `EnableSourceLink=false` (steht in `Directory.Build.props`).
- Nichts als gebaut, getestet oder verifiziert bezeichnen ohne Nachweis (CI-Run, Testausgabe).
- Keine Secrets, echten Daten oder personenbezogenen Daten committen. Keine Azure-Ressourcen mit
  Kosten ohne Freigabe anlegen.

## App (`mobile/`)
- Expo 54, React Native 0.81, Expo Router, TypeScript strict. Prüfen mit `npm run lint`,
  `npm run typecheck`, `npm test`, `npm run test:flows`.
- Struktur: `src/app` (Routen), `src/theme`, `src/domain` (Regeln ohne UI), `src/data`, `src/auth`,
  `src/components`, `src/navigation`.
- Farben, Abstände und Typografie nur aus `src/theme`. Auswahlfelder immer mit `Select`.
- Regeln in `src/domain/rules.ts` spiegeln `DmzMoodle.Domain/CourseAccess.cs`; der Vorschau-Server
  (`src/data/preview`) nutzt dieselben Regeln. Im verbundenen Modus entscheidet nur das Backend.
- Jede Ansicht braucht Lade-, Leer- und Fehlerzustand; keine stillen Fehler. Texte auf Deutsch,
  Touch-Ziele am Handy mindestens 48 dp (ab 900 px kompakter, README §3 „Dichte“),
  Accessibility-Labels setzen.

## Backend (`backend/`)
- .NET 10 Minimal API, EF Core (Azure SQL, lokal/Tests SQLite). Autorisierung serverseitig, Akteur nur
  aus dem Token, Berechtigungen nur über `CourseAccess`. ETag-Konflikte als 409.
- Modelländerung → Migration anlegen (`dotnet ef migrations add`); CI prüft, dass keine fehlt.
- Prüfen mit `dotnet format --verify-no-changes` und `dotnet test`.

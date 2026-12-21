# Raum „Ausgabe“

**Wofür:** Ordner, Videoeinstellungen, Verlauf und Zitieren.

**Nach außen** (`index.ts`): die Raum-Komponente `OutputRoom` und `EXPORT_STEP_TEXT`, die Namen der Arbeitsschritte
einer Ausgabe. Der Hauptprozess meldet den laufenden Schritt als Schlüssel (`ExportProgress.step`, Liste `EXPORT_STEPS`
in `packages/media/src/export-steps.ts`); den Namen schreibt die Oberfläche. Befehle und offene Aufgaben kommen dazu,
sobald der Raum gebaut wird.

**Zustände:** keine; der Raum ist nicht gebaut und zeigt einen Platzhalter (`Placeholder`).

**Vor dem Bau:** den eigenen Abschnitt in `docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

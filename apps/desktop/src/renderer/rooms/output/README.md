# Raum „Ausgabe“

**Wofür:** Ordner, Videoeinstellungen, Verlauf und Zitieren.

**Nach außen** (`index.ts`): die Raum-Komponente `OutputRoom` und `EXPORT_STEP_TEXT`, die Namen der Arbeitsschritte
einer Ausgabe. Der Hauptprozess meldet den laufenden Schritt als Schlüssel (`ExportProgress.step`, Liste `EXPORT_STEPS`
in `packages/media/src/export-steps.ts`); den Namen schreibt die Oberfläche. Befehle und offene Punkte kommen dazu,
sobald der Raum gebaut wird.

**Zustände:** noch keine. Der Raum entsteht in Stufe 8 des Umsetzungsplans (#251).

**Vor dem Bau:** den eigenen Abschnitt in `docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

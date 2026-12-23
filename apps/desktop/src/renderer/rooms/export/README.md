# Raum „Ausgabe“

**Wofür:** Was in den Ausgabeordner eines Einsatzes kommt, die Videoeinstellungen, das Ausgeben selbst mit Fortschritt
und allem, was danach zu sagen ist: fertig, veraltet, angehalten, abgebrochen, gescheitert.

**Nach außen** (`index.ts`): die Raum-Komponente `ExportRoom`, die Befehle `EXPORT_COMMANDS`, die Karte der laufenden
Ausgabe für die Leiste (`ExportRunCard`), die offenen Punkte des Raums (`getExportOpenWorkGroups`) und
`EXPORT_STEP_TEXT`, die Namen der Arbeitsschritte einer Ausgabe; dazu die Ordnerprüfung, die überall gilt:
`useStartExportFolderCheckFunction` und `ExportFolderCheckOutcomeDialog` (einmal im Rahmen). Der Hauptprozess meldet den laufenden Schritt als
Schlüssel (`ExportProgress.step`, Liste `EXPORT_STEPS` in `packages/media/src/export-steps.ts`); den Namen schreibt die
Oberfläche.

**Aufbau:** `Room.tsx` lädt die Übersicht (`SessionExportOverview`) und zeigt Gerippe oder Fehler; `ExportRoomContent`
setzt Leiste (`ExportDirBar`), Liste der Dateien (`ExportFileList`) und Statusspalte (`ExportStatusColumn`) zusammen.
In welchem Zustand der Raum ist, rechnet `exportRoomState.ts` aus Übersicht, laufender Ausgabe und letztem Ausgang; was
jede Zeile der Liste zeigt, rechnet `exportFileListRows.ts`. Beides ist rein und einzeln getestet
(`apps/desktop/test/room-export.test.tsx`). Die Karten der Statusspalte liegen in `status/`, eine je Zustand.

**Zustände** (`ExportRoomState`), in dieser Rangfolge: Ausgabe läuft, nichts auszugeben, Ausgabe hat angehalten
(Originalprüfung, Fehler, abgebrochen), noch nie ausgegeben, veraltet, aktuell. Dazu: Ordner nicht gewählt, Ordner
fehlt oder ist nicht beschreibbar, Prüfung des Ordners läuft, Übersicht lädt oder lässt sich nicht laden. Alle stehen
in der Galerie (`gallery/exportStates.tsx`, Kennungen `export-…`).

**Was wo liegt:** Die laufende Ausgabe, ihr Ausgang und die Prüfung eines Ordners gehören dem Hauptprozess; der Raum
liest sie über `platform` und übersteht so den Wechsel von Raum und Einsatz. Die Wahl der Dateien und die
Videoeinstellungen sind die Vorgaben des Projekts (`ProjectExportDefaults`) und werden sofort gespeichert.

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
in der Galerie (`gallery/exportStates.tsx`, `endedExportStates.tsx`, Kennungen `export-…`).

**Was wo liegt:** Die laufende Ausgabe, ihr Ausgang und die Prüfung eines Ordners gehören dem Hauptprozess; der Raum
liest sie über `platform` und übersteht so den Wechsel von Raum und Einsatz. Die Wahl der Dateien und die
Videoeinstellungen sind die Vorgaben des Projekts (`ProjectExportDefaults`) und werden sofort gespeichert.

## Dateien

| Datei                                                                                                                 | Aufgabe                                                                                 |
| --------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `Room.tsx`, `ExportRoomContent.tsx`                                                                                   | lädt, setzt zusammen und gibt der Karte den Fokus, wenn eine Ausgabe beginnt oder endet |
| `exportRoomState.ts`                                                                                                  | der eine Zustand des Raums                                                              |
| `exportFileListRows.ts`, `exportFileRows.ts`                                                                          | was jede Zeile zeigt; die elf Zeilen mit Gruppe, Zeichen, Name und Zweck                |
| `ExportDirBar.tsx`                                                                                                    | Leiste mit dem Ordner des Einsatzes und „Ausgabeordner ändern…“                         |
| `ExportFileList.tsx`, `ExportFileRow.tsx`, `ExportFilePurpose.tsx`, `ExportFileProgressMarkSign.tsx`                  | Liste, Zeile, Zweck mit Zahlen, Zeichen für den Stand einer Datei                       |
| `MontageVideoSettings.tsx`, `MontageAudioMenu.tsx`                                                                    | Auflösung, Bilder je Sekunde, Qualität, Schnitt und Ton an der Zeile „Montagevideo“     |
| `OriginalsCheckedRow.tsx`                                                                                             | die Zeile „Originale geprüft“ während und direkt nach einer Ausgabe                     |
| `MontageIdText.tsx`                                                                                                   | die Montage-ID, geänderte Blöcke hervorgehoben                                          |
| `staleReasonText.ts`                                                                                                  | die Sätze unter „Seitdem geändert“, auch zu fehlenden Dateien                           |
| `citationText.ts`, `useCitation.ts`                                                                                   | das Zitat einer Stelle                                                                  |
| `exportTexts.ts`, `exportStepText.ts`                                                                                 | geschätzte Dauer, Videoeinstellungen in einer Zeile, Namen der Arbeitsschritte          |
| `useSessionExport.ts`                                                                                                 | eine Ausgabe starten, verfolgen, abbrechen, ihr Ende schließen                          |
| `useExportRoomActions.ts`, `exportRoomActions.ts`, `useExportCommands.ts`, `commands.ts`                              | was Knöpfe, Verweise und Tasten tun, je nach Zustand                                    |
| `useProjectExportDefaults.ts`                                                                                         | die Vorgaben des Projekts zeigen und ändern                                             |
| `useExportFolderCheck.ts`, `ExportFolderCheckLink.tsx`, `FolderCheckDialog.tsx`, `ExportFolderCheckOutcomeDialog.tsx` | „Prüfsummen prüfen…“ und „Ordner prüfen…“                                               |
| `ExportRunCard.tsx`                                                                                                   | Karte der laufenden Ausgabe in der Leiste                                               |
| `openWork.ts`                                                                                                         | meldet eine veraltete Ausgabe an die Liste „Offen“                                      |

In `status/` steht je Zustand eine Karte: `NothingToExportCard`, `NeverExportedCard`, `RunningCard`, `HeldCard`,
`FailedCard`, `CancelledCard`, `LastExportCard` (veraltet) und `FinishedCard` (aktuell). `StatusCard.tsx` ist ihr
gemeinsamer Rahmen, `OpenPointsNote.tsx` der Satz zu offenen Punkten der Zeitachse.

**Nach einem Fehler:** Welche Auswege die Karte anbietet, steht in einer Tabelle je Fehlerkennung
(`exportFailureDiagnosis.ts`); die Knöpfe dazu zeichnet `RemedyButton.tsx`. Ein neuer Fehler ohne Eintrag bekommt
„Erneut versuchen“. Jeder neue Versuch geht in denselben Ordner und behält, was der gescheiterte anders machte
(`getRepeatedRequest`): Nach „Dieses Mal in 540p ausgeben“ folgt 360p.

**Die zitierte Stelle** ist die zuletzt in der Vorschau angesehene (`getLastViewedInPreviewPlainDateTimeMsQuery` in
`platform`), sonst die erste Zeile des Einsatztranskripts mit Uhrzeit. Die Karte sagt, welche es ist.

**Warum eigene Bausteine für die Vorgaben?** Die Seite „Vorgaben für die Ausgabe“ (`project`) ändert dieselben Werte.
Räume und `project` binden einander nicht ein, und der Raum zeigt sie an den Dateien statt als Formular. Gemeinsam ist
beiden der Zwischenspeicher in `platform`; dass der Viewer das Montagevideo braucht, setzt der Hauptprozess durch.

**Löschen:** Was nicht mehr ausgewählt ist, nimmt die nächste Ausgabe aus dem Ordner. Zeile und Karte sagen dafür
„gelöscht“, mit Namen und Größe. Den Ordner eines früheren Namens löscht Feldspur nie; die Karte nennt ihn nur.

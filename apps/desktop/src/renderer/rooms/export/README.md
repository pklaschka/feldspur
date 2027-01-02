# Raum „Ausgabe“

**Wofür:** Was in den Ausgabeordner eines Einsatzes kommt, die Videoeinstellungen, das Ausgeben selbst mit Fortschritt
und allem, was danach zu sagen ist: fertig, veraltet, angehalten, abgebrochen, gescheitert.

**Nach außen** (`index.ts`): die Raum-Komponente `ExportRoom`, die Befehle `EXPORT_COMMANDS`, die Karte der laufenden
Ausgabe für die Leiste (`ExportRunCard`), die offenen Punkte des Raums (`getExportOpenWorkGroups`) und
`EXPORT_STEP_TEXT`, die Namen der Arbeitsschritte einer Ausgabe; dazu die Ordnerprüfung, die überall gilt:
`useStartExportFolderCheckFunction` und `ExportFolderCheckOutcomeDialog` (einmal im Rahmen). Der Hauptprozess meldet
den laufenden Schritt als Schlüssel (`ExportProgress.exportStep`, Liste `EXPORT_STEPS` in
`packages/media/src/export/export-steps.ts`); den Namen schreibt die Oberfläche.

**Aufbau:** `Room.tsx` lädt die Übersicht (`SessionExportOverview`) und zeigt Gerippe oder Fehler; `ExportRoomContent`
setzt Leiste (`ExportFolderBar`), Liste der Dateien (`ExportFileList`) und Statusspalte (`ExportStatusColumn`) zusammen.
In welchem Zustand der Raum ist, rechnet `model/exportRoomState.ts` aus Übersicht, laufender Ausgabe und letztem Ausgang; was
jede Zeile der Liste zeigt, rechnet `model/exportFileListRows.ts`. Beides ist rein und einzeln getestet
(`apps/desktop/test/renderer/rooms/export/room-export.test.tsx`). Die Karten der Statusspalte liegen in `status/`, eine je Zustand.

**Zustände** (`ExportRoomState`), in dieser Rangfolge: Ausgabe läuft, nichts auszugeben, Ausgabe hat angehalten
(Originalprüfung, Fehler, abgebrochen), ein Ordner nur für die nächste Ausgabe gewählt, gerade in einen anderen Ordner
ausgegeben, in diesen Ordner noch nicht ausgegeben, veraltet, aktuell. Dazu: Ordner nicht gewählt, Ordner fehlt oder
ist nicht beschreibbar, Prüfung des Ordners läuft, Übersicht lädt oder lässt sich nicht laden. Alle stehen in der
Galerie (`gallery/export/export-room.tsx`, `gallery/export/export-ended.tsx`, Kennungen `export-…`).

**Was sich ändern lässt:** Dateien, Videoeinstellungen und Ausgabeordner bleiben in jedem Zustand änderbar, auch nach
„Der Ordner steht.“; gesperrt ist nur während einer laufenden Ausgabe. Weicht die Wahl vom Ordner ab, meldet der
Hauptprozess die Ausgabe als veraltet, und die Karte bietet „Erneut ausgeben“ an; nimmt man die Änderung zurück, ist sie
wieder aktuell.

**Der Ordner zählt:** Alles hier spricht vom Ausgabeordner, der gerade gewählt ist. Die Projektdatei merkt sich die
letzte Ausgabe je Ordner (`ExportRecord`, Schlüssel aus Einsatz und Ordner). Ein neuer Ausgabeordner ist ein neuer
Anfang (`SessionExportOverview.lastExport` ist leer); wo die letzte Ausgabe liegt, sagt `lastExportElsewhere`. Zurück
im früheren Ordner gilt wieder, was dort liegt. Auch das Ende einer angehaltenen Ausgabe gilt nur für den Ordner, mit
dem sie begann: Welche Ausgabe der Übersicht das Ende meint, sagt der Hauptprozess mit ihr zusammen (`outcomeMatch`),
weil nur er Ordner unabhängig von der Schreibweise vergleicht (`isSamePath`). Nennt die Oberfläche beim Ausgeben einen Ordner (`targetExportFolder`), nimmt der Hauptprozess nur einen,
den er für diesen Einsatz kennt: den Ausgabeordner, den einmalig gewählten oder den, in dem die letzte Ausgabe anhielt
(`isKnownTargetExportFolder` in `main/ipc/export.ts`).

**Einmalig in einen anderen Ordner:** „Einmalig in anderen Ordner ausgeben…“ wählt nur den Ordner und startet nichts.
Der Hauptprozess merkt ihn sich je Einsatz (`main/export/one-time-export-folder.ts`), und die Übersicht spricht ab dann von diesem
Ordner: Pfad, Dateiliste, Größen, was dort schon liegt und was gelöscht würde (`oneTimeExportFolder`). Der Raum zeigt
`OneTimeExportCard` mit „Ausgeben“ und „Doch in den Ausgabeordner“; Letzteres steht auch oben in der Leiste, damit es
nach einem Fehler oder Abbruch erreichbar ist. Verbraucht ist der Ordner, sobald eine Ausgabe dorthin fertig ist. Nach
Fehler, Abbruch, Raum- oder Einsatzwechsel und Neuladen gilt er weiter; mit dem Projekt wird er vergessen. „Alle Einsätze
ausgeben“ kennt ihn nicht: Währenddessen, und solange der Raum danach einen Fehler oder Abbruch zeigt, spricht er vom
Ausgabeordner; danach gilt der einmalige Ordner wieder. Wer nach einem Fehler denselben Ordner noch einmal wählt,
sieht wieder die vorbereitete Ausgabe. Dateien und Videoeinstellungen sind auch hier die Vorgaben des Projekts und bleiben geändert.

**Was wo liegt:** Die laufende Ausgabe, ihr Ausgang und die Prüfung eines Ordners gehören dem Hauptprozess; der Raum
liest sie über `platform` und übersteht so den Wechsel von Raum und Einsatz. Die Wahl der Dateien und die
Videoeinstellungen sind die Vorgaben des Projekts (`ProjectExportDefaults`) und werden sofort gespeichert.

## Dateien

| Datei                                                                                                                                  | Aufgabe                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `Room.tsx`, `ExportRoomContent.tsx`                                                                                                    | lädt, setzt zusammen und gibt der Karte den Fokus, wenn eine Ausgabe beginnt oder endet      |
| `model/exportRoomState.ts`                                                                                                             | der eine Zustand des Raums                                                                   |
| `model/exportFileListRows.ts`; `exportFileList/`: `exportFileRows.ts`                                                                  | was jede Zeile zeigt; die elf Zeilen mit Gruppe, Zeichen, Name und Zweck                     |
| `model/sessionExportFolderPath.ts`; `exportFolder/`: `ExportFolderBar.tsx`                                                             | Leiste mit dem Ordner des Einsatzes, sein ganzer Pfad, „Ausgabeordner ändern…“               |
| `exportFileList/`: `ExportFileList.tsx`, `ExportFileRow.tsx`, `ExportFilePurpose.tsx`, `ExportFileProgressMarkSign.tsx`                | Liste, Zeile, Zweck mit Zahlen, Zeichen für den Stand einer Datei                            |
| `montageVideo/`: `MontageVideoSettings.tsx`, `MontageAudioMenu.tsx`                                                                    | Auflösung, Bilder je Sekunde, Qualität, Schnitt und Ton an der Zeile „Montagevideo“          |
| `exportFileList/OriginalsCheckedRow.tsx`                                                                                               | die Zeile „Originale geprüft“ während und direkt nach einer Ausgabe                          |
| `montageVideo/MontageIdText.tsx`                                                                                                       | die Montage-ID, geänderte Blöcke hervorgehoben                                               |
| `status/staleReasons/`: `staleReasonText.ts`, `sessionChangeText.ts`                                                                   | die Sätze unter „Seitdem geändert“: was aus den Änderungen wurde, nie Schrittnamen           |
| `citationText.ts`, `useCitation.ts`                                                                                                    | das Zitat einer Stelle                                                                       |
| `exportTexts/`: `exportTexts.ts`, `exportStepText.ts`                                                                                  | geschätzte und gebrauchte Dauer, Videoeinstellungen, Namen der Arbeitsschritte               |
| `useSessionExport.ts`                                                                                                                  | eine Ausgabe starten, verfolgen, abbrechen, ihr Ende schließen                               |
| `model/sessionExportRequest.ts`; `useExportRoomActions.ts`, `useExportCommands.ts`, `commands.ts`                                      | was Knöpfe, Verweise und Tasten tun, je nach Zustand                                         |
| `exportFolder/useOneTimeExportFolderActions.ts`                                                                                        | den Ordner für die nächste Ausgabe wählen und wieder aufgeben                                |
| `useProjectExportDefaults.ts`                                                                                                          | die Vorgaben des Projekts zeigen und ändern                                                  |
| `exportFolder/`: `useExportFolderCheck.ts`, `ExportFolderCheckLink.tsx`, `FolderCheckDialog.tsx`, `ExportFolderCheckOutcomeDialog.tsx` | „Prüfsummen einer Ausgabe prüfen…“, im Raum immer da, dazu im Hilfe-Menü und im Menü „Datei“ |
| `ExportRunCard.tsx`                                                                                                                    | Karte der laufenden Ausgabe in der Leiste                                                    |
| `openWork.ts`                                                                                                                          | meldet eine veraltete Ausgabe an die Liste „Offen“                                           |

In `status/` steht je Zustand eine Karte: `NothingToExportCard`, `NeverExportedCard`, `OneTimeExportCard`, `RunningCard`, `HeldCard`,
`FailedCard`, `CancelledCard`, `LastExportCard` (veraltet) und `FinishedCard` (aktuell). `StatusCard.tsx` ist ihr
gemeinsamer Rahmen, `OriginalsFinding.tsx` eine Gruppe von Originalen in `HeldCard`, `ExportAgainButton.tsx` der Knopf
„Erneut ausgeben“, `TimelineOpenWorkNote.tsx` der Satz zu offenen Punkten der Zeitachse, `DeletedFilesNote.tsx` der zu
Dateien, die die nächste Ausgabe löscht.

Die Karte bleibt beim Rollen neben der Auswahl stehen, solange sie in den Raum passt. Ist sie höher, rollt sie so weit
mit, bis ihr unteres Ende zu sehen ist (`ExportStatusColumn.tsx`). Der letzte Knopf der Karte „Ausgabe abgebrochen.“
heißt „Verstanden“: Sie ist eine Nachricht, kein Fenster, das sich schließt.

**Die Restzeit** steht in `RunningCard` in der Zeile mit der Zahl der fertigen Dateien. Sie kommt fertig aus dem
Hauptprozess: `export-workload.ts` schätzt nach der Rechenarbeit der Abschnitte (eine Minute ohne laufendes Video kostet
nur einen Bruchteil), `remaining-duration.ts` lässt die gezeigte Zeit herunterzählen, statt mit jeder Schätzung zu
springen. Ist noch nichts gelernt und kaum gerechnet, steht dort „Restzeit noch unbekannt“.

**Nach einem Fehler:** Welche Auswege die Karte anbietet, steht in einer Tabelle je Fehlerkennung
(`model/exportFailureDiagnosis.ts`); die Knöpfe dazu zeichnet `RemedyButton.tsx`. Ein neuer Fehler ohne Eintrag bekommt
„Erneut versuchen“. Liegt etwas
im Ordner im Weg (fremde Datei, offene Datei, fehlende Schreibrechte), steht „Im Finder zeigen“ dabei (Name je nach System, `getShowInFolderLabel`). Welche Datei das
ist, weiß nur der Hauptprozess (`main/export/export-path-to-fix.ts`, `pathToFix` im Ausgang); die Oberfläche nennt ihm nur den
Einsatz. Jeder neue Versuch geht in denselben Ordner und behält, was der gescheiterte anders machte
(`getRepeatedRequest`): Nach „Dieses Mal in 540p ausgeben“ folgt 360p. Eine seither gewählte Auflösung geht vor.

**Die zitierte Stelle** ist die zuletzt in der Vorschau angesehene (`getLastViewedInPreviewPlainDateTimeMsQuery` in
`platform`), sonst die erste Zeile des Einsatztranskripts mit Uhrzeit. Die Karte sagt, welche es ist.

**Warum eigene Bausteine für die Vorgaben?** Die Seite „Vorgaben für die Ausgabe“ (`project`) ändert dieselben Werte.
Räume und `project` binden einander nicht ein, und der Raum zeigt sie an den Dateien statt als Formular. Gemeinsam ist
beiden der Zwischenspeicher in `platform`; dass der Viewer das Montagevideo braucht, setzt der Hauptprozess durch.

**Löschen:** Dateien der letzten Ausgabe in diesen Ordner, die kein Häkchen mehr haben, nimmt die nächste Ausgabe
heraus. Zeile und Karte sagen dafür „gelöscht“, mit Namen und Größe. In anderen Ordnern ändert Feldspur nichts, auch
den Ordner eines früheren Namens löscht es nie; die Karte nennt ihn nur.

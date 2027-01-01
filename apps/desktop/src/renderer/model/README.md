# Modell

Was mehr als ein Modul über die Daten eines Einsatzes wissen will: Typen und reine Funktionen, ohne React, Stores,
Hauptprozess und Bausteine. Alle dürfen es einbinden; es selbst kennt nur den gemeinsamen Ordner `apps/desktop/src/shared`,
`i18n` und den Kern (`feldspur/model-files`). So hängt nie ab, was gilt, von dem, was es zeigt oder ändert. Auch die
Seite im Rahmen der Vorschau lädt dieses Modell, ohne React und Kataloge: Was `i18n` zur Laufzeit braucht, gehört
deshalb nicht hierher, sondern in das Modell einer Einheit.

Was nur eine Einheit wissen will, steht in deren eigenem `model/` (`rooms/timeline/model`, `rooms/transcription/model`,
`rooms/material/model`, `rooms/preview/model`, `rooms/export/model`, `project/model`, `session/model`), nach derselben
Regel. Was rein ist und dort liegen kann, liegt dort und nicht neben der Komponente, die es zuerst brauchte: Wer
dieselbe Frage stellt, sucht im Modell und findet die Antwort, statt sie ein zweites Mal zu schreiben. Beim Bauteil
bleiben Sätze für die Oberfläche, Kennungen von Elementen und Abfragen und der Umgang eines Stores mit seinem Zustand.

| Datei                         | Was sie beantwortet                                                                                                                                                                                                                      |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `axisRange.ts`                | welchen Zeitraum eine Achse umspannt, wo ein Zeitpunkt darauf liegt (`axisFraction`), die Uhrzeiten daran                                                                                                                                |
| `placement.ts`                | Stelle in der Datei ↔ Uhrzeit (`findMediaMsAtPlayhead`, `getPlainDateTimeMsAtMediaMs`)                                                                                                                                                   |
| `placementCertainty.ts`       | ob Feldspur die Lage einer Datei nur annimmt, welche nicht abgeglichene Uhr daran hängt, und ob ihre Zeitbelege sich widersprechen (`hasOpenConflict`)                                                                                   |
| `placementEvidence.ts`        | welcher Beleg die Datei legt, Reihenfolge und Uhrzeiten der Belege                                                                                                                                                                       |
| `deviceClock.ts`              | wie es um die Uhr eines Geräts steht, was für sie vorgeschlagen ist                                                                                                                                                                      |
| `fileTasks.ts`                | Kontext ja oder nein, Uhrzeit von Hand ja oder nein, Nachbarn einer Datei                                                                                                                                                                |
| `fileName.ts`                 | Fragen an Dateinamen und Pfade: das Format, der letzte Teil eines Pfads (`getNameInPath`)                                                                                                                                                |
| `lightboxPictures.ts`         | welche Bilder in der Großansicht zusammengehören (`getLightboxPictures`) und welche davon in der Leiste stehen; `getLightboxPictureKey` unterscheidet sie                                                                                |
| `diaryEntryFrames/`           | Rahmen der Einträge auf einer Scanseite: welche dort liegen und der Text am Fähnchen (`diaryEntryFramesOnScanPage.ts`), Datei ↔ gedreht gezeigte Seite (`diaryEntryFrameBox.ts`), Griffe und Pfeiltasten (`diaryEntryFrameEditModes.ts`) |
| `playback/`                   | welche Aufnahmen an einem Zeitpunkt klingen und wie laut (`playableRecordings.ts`), wessen Ton zum Bild zur Wahl steht (`audioSources.ts`), Hüllkurve einer Tonspur (`envelope.ts`), Abschnitte der Montage (`montageShots.ts`)          |
| `minimapMarks.ts`             | Balken und Punkte der Minimap (`getMinimapMarks`), Richtung einer Taste darauf                                                                                                                                                           |
| `searchQuery.ts`              | Uhrzeiten in der Anfrage der Suche                                                                                                                                                                                                       |
| `tableKeys.ts`                | die Schlüssel einer festen Tabelle mit ihrem Typ (`getTableKeys`)                                                                                                                                                                        |
| `searchedPlace.ts`, `text.ts` | welche Stelle eines Texts zur Suche passt; Texte vergleichen, hervorheben und kürzen (`shortenText`)                                                                                                                                     |
| `transcriptLines.ts`          | welche Zeilen einer Transkription zu einer Aufnahme gehören                                                                                                                                                                              |

# Modell

Was mehr als ein Modul über die Daten eines Einsatzes wissen will: Typen und reine Funktionen, ohne React, Stores,
Hauptprozess und Bausteine. Alle dürfen es einbinden; es selbst kennt nur den gemeinsamen Ordner `apps/desktop/src/shared`,
`i18n` und den Kern (`feldspur/model-files`). So hängt nie ab, was gilt, von dem, was es zeigt oder ändert.

Was nur ein Raum wissen will, steht in dessen eigenem `model/` (`rooms/timeline/model`, `rooms/transcription/model`,
`rooms/material/model`), nach derselben Regel.

| Datei                           | Was sie beantwortet                                                                                                                                       |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `axisRange.ts`                  | welchen Zeitraum eine Achse umspannt, wo ein Zeitpunkt darauf liegt (`axisFraction`), die Uhrzeiten daran                                                 |
| `placement.ts`                  | Stelle in der Datei ↔ Uhrzeit (`findMediaMsAtPlayhead`, `getPlainDateTimeMsAtMediaMs`)                                                                    |
| `placementCertainty.ts`         | ob Feldspur die Lage einer Datei nur annimmt, welche nicht abgeglichene Uhr daran hängt, und ob ihre Zeitbelege sich widersprechen (`hasOpenConflict`)    |
| `placementEvidence.ts`          | welcher Beleg die Datei legt, Reihenfolge und Uhrzeiten der Belege                                                                                        |
| `deviceClock.ts`                | wie es um die Uhr eines Geräts steht, was für sie vorgeschlagen ist                                                                                       |
| `fileTasks.ts`                  | Kontext ja oder nein, Uhrzeit von Hand ja oder nein, Nachbarn einer Datei                                                                                 |
| `fileName.ts`                   | Fragen an den Dateinamen, darunter das Format                                                                                                             |
| `lightboxPictures.ts`           | welche Bilder in der Großansicht zusammengehören (`getLightboxPictures`) und welche davon in der Leiste stehen; `getLightboxPictureKey` unterscheidet sie |
| `diaryEntryFramesOnScanPage.ts` | welche Rahmen auf einer Scanseite liegen, Text am Fähnchen                                                                                                |
| `searchedPlace.ts`, `text.ts`   | welche Stelle eines Texts zur Suche passt; Texte vergleichen und hervorheben                                                                              |
| `transcriptLines.ts`            | welche Zeilen einer Transkription zu einer Aufnahme gehören                                                                                               |

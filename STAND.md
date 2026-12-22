# Stand Paket C (Zeilen, Eingabezeile, Teilen, andere Spuren, Leerzustand)

Branch `stufe6-c`, Basis f55e7813. Nicht gepusht.

## Fertig

- Leiste über den Zeilen, Liste (unten ausgerichtet, läuft der Wiedergabe nach, „Zur Stelle“), eigene Zeilen,
  Zeilen anderer Spuren (Zeilen, Fotos, Tagebuch), Eingabezeile, Zeile in Arbeit („Zeit hierher“, „Hier teilen“,
  „Zeile löschen“), Tastenleiste, Leerzustand, Streifen und „gelesen“ einer Importzeile.
- Galerie `transcription-transcript-*` (8 Zustände), axe ohne Befund in 32 Ansichten (hell/dunkel, de/en).
- Bildabgleich der drei Entwurfsbildschirme liegt in `stufe-6/abgleich/`.
- Tests: `room-transcription-lines.test.ts`, `room-transcription-other-track-items.test.ts`,
  `room-transcription-transcript.test.tsx` (22 Fälle mit Tastatur und Zeiger).
- `vp run check` grün, ganze Testreihe grün (173 Dateien, 3799 Tests).

## Messwert

3000 Zeilen, Wiedergabe läuft (Electron, Galerie, Xvfb): ein Zeichen in der neuen Zeile 3,7 ms (p95 4,9), in einer
Zeile in Arbeit 5,1 ms (p95 6,2), kein Bild über 25 ms; Enter 41 ms. Kein virtuelles Rollen nötig.
Die Wiedergabe war dabei ein Platzhalter, der jedes Bild meldet (nicht eingecheckt); mit dem Spieler von B neu messen.

## Offen, nicht geprüft

- Mit dem echten Spieler von B nichts ausprobiert: Mitlaufen der Liste, Marke der gehörten Zeile, „Ton von A-01“,
  „Gerade läuft … mit“ sind nur gegen den Vertrag gebaut und gegen einen tickenden Platzhalter gesehen.
- `togglePlayback` (Esc) muss B mit `enabled` aus hängen, solange eine Zeile in Arbeit ist (`editedLineId`);
  sonst hält Esc an, statt die Zeile zu beenden.
- `import/UnreadImportBar*` und `import/unreadImport.ts` sind aus D kopiert (Commit 8da25dd8): beim Zusammenführen die
  Fassung von D nehmen, ebenso deren englische Texte.
- Zeile „Leerzustand … Bilanz nach Fertig“ der Bestandsliste nicht abgehakt (die Bilanz gehört F).
- Glossar des Handbuchs nicht angefasst.

## Neue Namen

`RecordingTranscript` (Vertrag), `TranscriptBar`, `TranscriptLineList`, `TranscriptLineRow`, `TranscriptLineEditor`,
`OtherTrackItemRow`, `NewLineRow`, `TranscriptKeyBar`, `EmptyTranscriptMessage`;
`TranscriptListItem`, `OtherTrackItem`, `getTranscriptListItems`, `getOtherTrackItems`, `getConcurrentRecordingLabels`;
`editLine`, `showLineEditor`, `finishLineEdit`, `reopenFailedLineEdit`, `findFailedLineEdit`, `FailedLineEdit`,
`setEditedLineSave`, `getNextCaretIndex`; `ChangeLines`, `splitEditedLine`, `deleteEditedLine`;
`useLineChangeFunction`, `useLineDraft`, `useEditedLineCommands`, `useNewLineCreation` (`linesBeingCreated`,
`creationError`), `useNewLineTyping`, `useHeardLineFollowing`, `useListScrollToLines`, `usePlayerValue`;
`NewLine`, `MovedSpeaker`, `EMPTY_NEW_LINE_DRAFT`, `getNewLineDraftWithText`, `getNewLineDraftWithSpeakerReturned`,
`getNewLine`, `getNewLineDraftAfterLine`, `getNewLineDraftWithFailedLine`; `createSerialQueue`;
`takeLeadingSpeaker`, `toOneParagraph`, `splitLineText`, `findLineAtPosition`, `formatLineTime`,
`getLinesOfRecording`, `getLinePatch`; Attribute `data-line-row` (`LINE_ROW_ATTRIBUTE`), `data-line-text`
(`LINE_TEXT_ATTRIBUTE`), `data-heard`, `data-edited`, `data-being-created`, `data-without-rows`; Symbol `trash`.

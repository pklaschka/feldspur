# Raum „Transkription“

**Wofür:** Aufnahmen mitschreiben, Tagebucheinträge abtippen, fertige Transkripte importieren, Notizen zur Datei
führen und Kontext schreiben und ordnen. Vorlage ist der Entwurf (`docs/redesign/entwurf`, Bildschirme `text-…`).

**Nach außen** (`index.ts`): die Raum-Komponente `TranscriptionRoom` und die Befehle `TRANSCRIPTION_COMMANDS`.

## Adresse

`/session/<id>/transcription` mit den Werten `?source=<id>` (eine Aufnahme oder eine Datei, die Kontext ist),
`&at=<ms>` (Stelle in der Aufnahme, ab Dateianfang) oder `?diaryEntry=<id>` (ein Tagebucheintrag oder Kontext aus
dem Tagebuch). `subject.ts` macht daraus den Gegenstand (`TranscriptionSubject`). Nennt die Adresse nichts, ersetzt
der Raum sie durch den zuletzt offenen Gegenstand, sonst die erste Aufnahme ohne Zeilen, die erste Aufnahme, den
ersten Eintrag, den ersten Kontext. Was es nicht mehr gibt, zeigt „Das gibt es nicht mehr.“ neben der Liste.

Was eine Navigation außer der Adresse mitgeben kann, steht im `state` des Routers (`useArrival.ts`):
`opensNewNote` (neue Notiz an der genannten Stelle) und `highlightedSourceNoteId` (diese Notiz hervorheben).

## Aufbau

| Datei                                                                  | Was sie tut                                                                                                                         |
| ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`, `EmptyRoomMessage.tsx`, `MissingSubjectMessage.tsx`        | Tagesleiste oben, Liste links, rechts der Gegenstand; Einsatz ohne alles; Gegenstand, den es nicht mehr gibt                        |
| `subject.ts`, `useTranscriptionSubject.ts`                             | reine Rechnung: Gegenstand aus der Adresse, Vorgabe ohne Suchwert; der Hook ersetzt die Adresse und merkt sich den Gegenstand       |
| `useArrival.ts`                                                        | Ankunft: Wiedergabe an die Stelle der Adresse, Wünsche aus dem `state` des Routers, Ende der Hervorhebung nach 2 s                  |
| `store.ts`                                                             | `transcription` (je Einsatz: Stellen, Filter, Suchtext, Entwürfe, Hervorhebung) und `transcriptionSettings` (bleibt über Neustarts) |
| `commands.ts`                                                          | Befehle in drei Geltungsbereichen: Raum, Zeile in Arbeit, Liste (dieselbe Taste darf je Bereich nur einmal vorkommen)               |
| `TranscriptionDayStrip.tsx`, `dayStripSeek.ts`                         | Tagesleiste aus `session`; ein Klick führt in die offene Aufnahme, sonst in eine, die zu der Uhrzeit läuft, sonst steht ein Hinweis |
| `focusTargets.ts`, `newLineTyping.ts`                                  | Marken der Felder, in die Befehle den Fokus setzen; ein Buchstabe ohne Fokus in einem Feld springt in die neue Zeile                |
| `list/`                                                                | Liste links, siehe unten                                                                                                            |
| `recording/`, `transcript/`, `notes/`, `import/`, `diary/`, `context/` | Wiedergabe, Zeilen, Notizen, Import, Abtippen, Kontext: je ein Paket der Stufe 6                                                    |

### Liste links (`list/`)

| Datei                                                           | Was sie tut                                                                                                              |
| --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `TranscriptionList.tsx`                                         | Suchfeld und die vier Abschnitte; ↑ und ↓ wandern durch alle Zeilen; ab zwei Zeichen im Suchfeld stehen dort die Treffer |
| `items.ts`                                                      | reine Rechnung: Zeilen je Aufnahme und Scan, Filter „noch ohne Zeilen“, Zählung der Fotos, Ziel beim Umordnen            |
| `RecordingSection.tsx`, `DiarySection.tsx`, `PhotoSection.tsx`  | Abschnitte „Aufnahmen“ (mit Umschalter „2 noch ohne Zeilen“), „Tagebuch“, „Fotos“                                        |
| `ContextSection.tsx`, `useContextOrder.ts`, `useContextDrag.ts` | „Kontext“: ordnen durch Ziehen am Griff, Alt + ↑/↓ auf der Zeile und „Nach Seite ordnen“; „Kontext schreiben, ohne Scan“ |
| `ListRowLink.tsx`, `ListSectionHeader.tsx`, `KindMark.tsx`      | eine Zeile als Link (`aria-current` für die offene), Überschrift eines Abschnitts, Symbol der Art                        |
| `ListSearchField.tsx`, `search.ts`, `SearchHitList.tsx`         | „Im Transkript suchen“: Zeilen, Einträge, Kontext und Notizen; ein Treffer öffnet seine Stelle und hebt sie hervor       |

### Wiedergabe (`recording/`)

| Datei                                                                 | Was sie tut                                                                                                                      |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `recordingPlayer.ts`                                                  | der Vertrag: was Zeilen, Notizen und Abtippen vom Spieler wissen dürfen                                                          |
| `recordingMediaPlayer.ts`                                             | der Spieler außerhalb von React: Stelle, Tempo, fremder Ton, Ende der Datei; eine Sekunde zurück beim Weiterspielen              |
| `useRecordingPlayer.ts`, `useRecordingPlayerValue.ts`                 | ein Spieler je offener Aufnahme, merkt Stelle, Tempo und Tonquelle im Store; ein Wert daraus, ohne bei jeder Meldung zu zeichnen |
| `RecordingPane.tsx`                                                   | die Spalte: Kopf, Bild, „Ausschnitt“, „Leises anheben“, Wellenform, Tasten, „Ton hören von“, Notizen, Import                     |
| `RecordingPicture.tsx`                                                | Bild oder Mikrofon, Marke „10:41:34 · Stelle 8:22“; ein Klick spielt und hält an                                                 |
| `RecordingWaveform.tsx`, `useWaveformSeeking.ts`, `waveformWindow.ts` | Wellenform als Regler: Marke bei einem Viertel, der Ausschnitt wandert; Zeiger, ← → (1 s, mit Umschalt 5 s), Pos1, Ende          |
| `WaveformTilePicture.tsx`, `WaveformOverview.tsx`, `waveformMarks.ts` | Kacheln von je einem Ausschnitt, Leiste über die ganze Aufnahme, Striche der Zeilen und Bänder der Notizen                       |
| `PlaybackControls.tsx`, `usePlaybackCommands.ts`, `playbackRate.ts`   | „Abspielen“, „− 5 s“, „+ 5 s“, „Tempo“ und ihre Tasten (Esc, F8, F9, F7, Umschalt F7)                                            |
| `HeardSourceChoice.tsx`, `heardSources.ts`                            | „Ton hören von“: Aufnahmen, die sich mit der offenen überschneiden; läuft die gewählte gerade nicht, sagt es eine Zeile          |
| `QuietPartsSwitch.tsx`                                                | „Leises anheben“: der gespeicherte Kompressor der gehörten Aufnahme, die einzige Stelle, an der das entschieden ist              |
| `MissingOriginalNote.tsx`                                             | Original fehlt: Hinweis und „Im Material zeigen“ statt Bild und Wellenform                                                       |

Die Stelle meldet der Spieler dem gemeinsamen Abspielstand (`playback`), daher folgt die Marke der Tagesleiste. Auf
einer Lücke springen ← und → der Tagesleiste zur nächsten Aufnahme in der Richtung (`findNextRecordingPoint`).

### Notizen zur Datei (`notes/`)

| Datei                                             | Was sie tut                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `SourceNotes.tsx`                                 | Abschnitt in der Wiedergabespalte: Notizen der offenen Aufnahme, höchstens eine davon als Felder, Link für eine neue, Hinweis              |
| `SourceNoteRow.tsx`                               | eine Notiz zum Lesen: abhaken, Klick auf die Zeitspanne spult an ihren Anfang, Klick auf den Text öffnet die Felder                        |
| `SourceNoteEditor.tsx`, `useSourceNoteEditing.ts` | eine Notiz als Felder: Enter speichert, Esc verwirft, Verlassen speichert; offen bleibt sie, solange der Fokus in der Wiedergabespalte ist |
| `NewSourceNote.tsx`, `newNoteDrafts.ts`           | neue Notiz, auch über den Befehl `addNote` und von der Zeitachse; der Entwurf bleibt je Aufnahme, bis er angelegt oder abgebrochen ist     |
| `SourceNoteFields.tsx`, `NoteSpanFields.tsx`      | die gemeinsamen Felder: Text, „Von: hier“, „Bis: hier“. Esc im Text bricht ab, auf den Knöpfen spielt es ab wie überall                    |
| `noteSpan.ts`                                     | reine Rechnung: Zeitspanne setzen und tauschen, Uhrzeit oder Stelle, Reihenfolge                                                           |

### Import (`import/`)

`openTranscriptImport` im Store (Befehl `importTranscript`, Knopf „Transkript importieren…“) zeichnet den Dialog. Er
fragt sofort mit dem Systemdialog nach der Datei und bleibt unsichtbar, bis eine gewählt ist; wird der Systemdialog
abgebrochen, ist er wieder weg. Gelesen wird die Datei zweimal: für die Vorschau und beim Import.

| Datei                                                  | Was sie tut                                                                                                         |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| `TranscriptImportDialog.tsx`, `useImportDialog.ts`     | der Dialog; sein Zustand: Datei, Wahl, Rückfrage, Import. Er schließt erst sein Element, damit der Fokus zurückgeht |
| `useTranscriptFile.ts`                                 | Datei erfragen und ihre Vorschau lesen, auch „Andere Datei…“                                                        |
| `TranscriptImportForm.tsx`, `UnusableFileMessage.tsx`  | Inhalt mit einer brauchbaren Datei; warum eine Datei nichts zu importieren hat                                      |
| `ImportDialogActions.tsx`, `TranscriptFormatsHelp.tsx` | Fuß mit Hauptknopf und „Welche Formate gehen?“                                                                      |
| `ReplaceLinesDialog.tsx`                               | Rückfrage vor dem Ersetzen, über dem Dialog                                                                         |
| `useTranscriptImportMutation.ts`, `importTexts.ts`     | der Import als ein Schritt; Texte aus Zahlen, auch die Meldung mit „Rückgängig“; hebt die erste neue Zeile hervor   |
| `UnreadImportBar.tsx`, `unreadImport.ts`               | Leiste über den Zeilen, solange importierte ungelesen sind: „Zur nächsten“, „Alle als gelesen markieren“            |

## Zustände

In der Galerie unter `rooms/transcription`: `transcription-room-loading`, `-error`, `-empty`, `-missing`;
`transcription-list-default` (Entwurf `text-mitschreiben`), `-filtered`, `-search`, `-search-empty`, `-no-context`;
`transcription-notes-default`, `-new`, `-editing`, `-empty`, `-many`, `-off-axis`, `-missing-original`, `-error`.

`transcription-import-default` (Entwurf `text-import`), `-first-lines`, `-with-speakers`, `-dropped`, `-formats`,
`-error`, `-no-line-inside`, `-running`, `-confirm-replace`.
Laden und Fehler des Einsatzes zeigt die Route in `shell`, wie in jedem Raum.
Wiedergabespalte: `transcription-recording-video` (Entwurf `text-mitschreiben`), `-audio`, `-playing`, `-other-sound`,
`-missing-original`, `-unplayable`, `-loading`, `-waveform-error`, `-long-names`.

## Tests

`apps/desktop/test/room-transcription*.test.ts(x)`: Gegenstand und Vorgabe, Store, Zeilen der Liste, Suche,
Tagesleiste, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).
Wiedergabe: `room-transcription-recording-player.test.ts` (Spieler an einem Ersatzmedium),
`-waveform-window`, `-heard-sources` (reine Rechnung), `room-transcription-recording.test.tsx` (Spalte im Raum: Tasten,
Zeiger, Tonquelle, Zustände, Tagesleiste). In happy-dom braucht ein Medium `readyState` 1, sonst bleibt der Spieler
bei „lädt“.

Tagesleiste, Notizen, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).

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
`transcription-import-default` (Entwurf `text-import`), `-first-lines`, `-with-speakers`, `-dropped`, `-formats`,
`-error`, `-no-line-inside`, `-running`, `-confirm-replace`.
Laden und Fehler des Einsatzes zeigt die Route in `shell`, wie in jedem Raum.

## Tests

`apps/desktop/test/room-transcription*.test.ts(x)`: Gegenstand und Vorgabe, Store, Zeilen der Liste, Suche,
Tagesleiste, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).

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

### Notizen zur Datei (`notes/`)

| Datei                                             | Was sie tut                                                                                                                                |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `SourceNotes.tsx`                                 | Abschnitt in der Wiedergabespalte: Notizen der offenen Aufnahme, höchstens eine davon als Felder, Link für eine neue, Hinweis              |
| `SourceNoteRow.tsx`                               | eine Notiz zum Lesen: abhaken, Klick auf die Zeitspanne spult an ihren Anfang, Klick auf den Text öffnet die Felder                        |
| `SourceNoteEditor.tsx`, `useSourceNoteEditing.ts` | eine Notiz als Felder: Enter speichert, Esc verwirft, Verlassen speichert; offen bleibt sie, solange der Fokus in der Wiedergabespalte ist |
| `NewSourceNote.tsx`, `newNoteDrafts.ts`           | neue Notiz, auch über den Befehl `addNote` und von der Zeitachse; der Entwurf bleibt je Aufnahme, bis er angelegt oder abgebrochen ist     |
| `SourceNoteFields.tsx`, `NoteSpanFields.tsx`      | die gemeinsamen Felder: Text, „Von: hier“, „Bis: hier“. Esc im Text bricht ab, auf den Knöpfen spielt es ab wie überall                    |
| `noteSpan.ts`                                     | reine Rechnung: Zeitspanne setzen und tauschen, Uhrzeit oder Stelle, Reihenfolge                                                           |

## Zustände

In der Galerie unter `rooms/transcription`: `transcription-room-loading`, `-error`, `-empty`, `-missing`;
`transcription-list-default` (Entwurf `text-mitschreiben`), `-filtered`, `-search`, `-search-empty`, `-no-context`;
`transcription-notes-default`, `-new`, `-editing`, `-empty`, `-many`, `-off-axis`, `-missing-original`, `-error`.
Laden und Fehler des Einsatzes zeigt die Route in `shell`, wie in jedem Raum.

## Tests

`apps/desktop/test/room-transcription*.test.ts(x)`: Gegenstand und Vorgabe, Store, Zeilen der Liste, Suche,
Tagesleiste, Notizen, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).

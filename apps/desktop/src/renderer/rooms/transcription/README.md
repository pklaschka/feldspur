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

### Zeilen einer Aufnahme (`transcript/`)

`RecordingTranscript` bekommt vom Raum `sessionView`, `source` und `player` und sonst nichts. Je Aufnahme entsteht es
neu (`key`), damit Entwürfe, Zeilen auf dem Weg ins Projekt und die Rollposition zur Aufnahme gehören.

| Datei                                                                     | Was sie tut                                                                                                                                    |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `RecordingTranscript.tsx`                                                 | Leiste, Leiste der ungelesenen Importzeilen (`import/`), Liste, Eingabezeile, Tastenleiste; Alt + ↑/↓ durch die eigenen Zeilen                 |
| `TranscriptBar.tsx`                                                       | Kürzel, „38 Zeilen“, Marke „Ton von A-01“, Schalter „Andere Spuren zeigen“ (aus ohne Platz auf der Zeitachse)                                  |
| `TranscriptLineList.tsx`, `useHeardLineFollowing.ts`                      | Liste, unten ausgerichtet; läuft der Wiedergabe nach, bis man selbst rollt („Zur Stelle“ schaltet es wieder ein)                               |
| `TranscriptLineRow.tsx`                                                   | eine eigene Zeile: Zeit (Knopf, spult), Sprecher, Text (Klick nimmt sie in Arbeit), Streifen einer ungelesenen Importzeile                     |
| `TranscriptLineEditor.tsx`, `useLineDraft.ts`, `useEditedLineCommands.ts` | Zeile in Arbeit: Felder, „Zeit hierher“, „Hier teilen“, „Zeile löschen“; gespeichert wird beim Verlassen, nur was sich geändert hat            |
| `lineEdit.ts`, `editedLineActions.ts`                                     | welche Zeile in Arbeit ist und wie man zur nächsten kommt (außerhalb von React, jeder Weg speichert zuerst); Teilen und Löschen                |
| `NewLineRow.tsx`, `useNewLineTyping.ts`, `newLineDraft.ts`                | Eingabezeile: Zeit friert beim ersten Zeichen ein, „B1: “ wandert ins Sprecherfeld (Rücktaste holt es zurück), Entwurf liegt im Store          |
| `useNewLineCreation.ts`, `lineQueue.ts`                                   | Enter zeigt die Zeile sofort und legt sie der Reihe nach an; schlägt es fehl, steht der Text wieder im Feld und der Grund über der Zeile       |
| `OtherTrackItemRow.tsx`, `otherTrackItems.ts`                             | was zur selben Zeit woanders steht (Zeilen anderer Aufnahmen, Fotos, Tagebuch), als Link dorthin; ein Foto öffnet die Großansicht              |
| `TranscriptKeyBar.tsx`, `EmptyTranscriptMessage.tsx`                      | Tastenleiste (Tasten aus dem Befehlsregister, wechselt bei einer Zeile in Arbeit); Aufnahme ohne Zeilen                                        |
| `lines.ts`, `usePlayerValue.ts`, `useLineChangeFunction.ts`               | reine Rechnung (Sprecher vorweg, Teilen mit geschätzter Zeitmarke, Zeile an einer Stelle); Wert des Spielers; Änderung mit Antwort als Promise |

**Viele Zeilen.** Die Liste zeichnet alle Zeilen (kein virtuelles Rollen); Zeilen außer Sicht überspringt der Browser
(`content-visibility: auto`). Was sie schnell hält, darf nicht verloren gehen:

- Eine Zeile zeichnet nur neu, wenn sich ihre Zeile ändert (`memo`). Die gerade gehörte Zeile setzt
  `useHeardLineFollowing` als Attribut `data-heard` am Element, ohne React.
- Die Liste ist ein Block und keine Flex-Spalte, und ob sie leer ist, sagt `data-without-rows` statt `:empty`.
  Mit `:empty` gestaltet der Browser bei jeder neuen Zeile alle Zeilen neu.
- Kein `querySelector` über die ganze Seite je Tastendruck (`commands/binding.ts` fragt die Dialogliste des Browsers).

Gemessen am 22.12.2026 in Electron (Galerie `transcription-transcript-many-lines`, 3000 Zeilen, Wiedergabe läuft
und meldet jedes Bild, Xvfb ohne Grafikkarte): ein Zeichen in der neuen Zeile 3,7 ms (p95 4,9, höchstens 5,6), in
einer Zeile in Arbeit 5,1 ms (p95 6,2, höchstens 8,3), kein Bild länger als 25 ms; Enter 41 ms; Alt + ↑ unter 1 ms.
Vorher 13 ms, 51 ms und 263 ms. Das Skript der Messung liegt in den Projektdateien (`stufe-6/aufgaben/messung-c.ts`).

## Zustände

In der Galerie unter `rooms/transcription`: `transcription-room-loading`, `-error`, `-empty`, `-missing`;
`transcription-list-default` (Entwurf `text-mitschreiben`), `-filtered`, `-search`, `-search-empty`, `-no-context`.
`transcription-transcript-default` (Entwurf `text-mitschreiben`), `-line-editing` (`text-zeile`), `-empty` (`text-leer`),
`-other-tracks-off`, `-unread-import`, `-many-lines` (3000 Zeilen), `-missing-original`, `-error`.
Laden und Fehler des Einsatzes zeigt die Route in `shell`, wie in jedem Raum.

## Tests

`apps/desktop/test/room-transcription*.test.ts(x)`: Gegenstand und Vorgabe, Store, Zeilen der Liste, Suche,
Tagesleiste, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).
`room-transcription-lines.test.ts` und `room-transcription-other-track-items.test.ts`: die reine Rechnung der Zeilen.
`room-transcription-transcript.test.tsx`: die Zeilen im Raum mit Tastatur und Zeiger (anlegen, Reihenfolge, Fehler,
in Arbeit nehmen, Enter, Esc, Alt + Pfeil, „Zeit hierher“, teilen, löschen, gelesen markieren, Original fehlt).

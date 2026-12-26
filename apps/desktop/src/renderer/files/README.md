# Modul `files`

**Wofür:** was mehr als ein Raum mit einer Datei des Einsatzes tut. Räume kennen einander nicht; brauchen zwei Räume
denselben Dialog über eine Datei, liegt er hier.

**Warum ein eigenes Modul (Stufe 5):** „Uhrzeit eintragen“ gibt es im Material (Zeile einer Datei ohne Uhrzeit, Menü)
und in der Zeitachse (Aufgabe „Zu entscheiden“). Der Dialog kennt die Ansicht des Einsatzes, ruft den Hauptprozess
und zeigt Fehler. Damit passt er in keines der bisherigen gemeinsamen Module: `ui` weiß nichts von Einsätzen und
bindet weder `platform` noch `errors` ein, `platform` zeichnet nichts und hält keine Mutationen, `errors` ist für
Fehler da. `files` steht deshalb zwischen den Räumen und diesen Modulen: Es darf `errors`, `ui`, `commands`, `i18n`
und `platform` einbinden; Räume, `shell` und die Galerie binden es über `index.ts` ein
(`feldspur/module-boundaries`, Tabelle in `../README.md`).

**Nach außen** (`index.ts`):

- `TimeEntry`: der Dialog „Uhrzeit eintragen“ (Entwurf `uhrzeit-eintragen`): Uhrzeit, Herkunft, Genauigkeit, die Folge
  als Satz, „Lieber als Kontext führen“. Offen, solange `source` gesetzt ist.
- `getContextChoice`, `acceptsTimeEvidence`, `getTimedNeighbours`, `isRecording`: reine Fragen an eine Datei.
- `useSessionChangeMutation`: eine Mutation für Aufrufe, deren Antwort die neue Ansicht des Einsatzes ist.
- `useDiaryEntryCreateMutation`: dasselbe für das Anlegen eines Tagebucheintrags; die Antwort nennt auch den neuen
  Eintrag. In der Zeitachse beim Ziehen eines Rahmens, im leeren Material für „Eintrag ohne Scan anlegen“.

| Datei                                   | Aufgabe                                                            |
| --------------------------------------- | ------------------------------------------------------------------ |
| `TimeEntry.tsx`, `TimeEntrySubject.tsx` | der Dialog und sein Kopf mit Bild, Name und den Nachbarn der Datei |
| `fileTasks.ts`                          | Kontext ja oder nein, Uhrzeit von Hand ja oder nein, Nachbarn      |
| `useDiaryEntryCreateMutation.ts`        | legt einen Tagebucheintrag an (mit Rahmen oder ohne Scan)          |
| `useSessionChangeMutation.ts`           | die Mutation; die Antwort geht direkt in den Zwischenspeicher      |

**Regel:** Hierher kommt nur, was wirklich zwei Räume benutzen. Was ein Raum allein braucht, bleibt im Raum.

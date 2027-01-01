# Modul `files`

**Wofür:** was mehr als ein Raum mit einer Datei des Einsatzes tut. Räume kennen einander nicht; brauchen zwei Räume
denselben Dialog über eine Datei, liegt er hier.

**Warum ein eigenes Modul (Stufe 5):** „Uhrzeit eintragen“ gibt es im Material (Zeile einer Datei ohne Uhrzeit, Menü)
und in der Zeitachse (Aufgabe „Zu entscheiden“). Der Dialog kennt die Ansicht des Einsatzes, ruft den Hauptprozess
und zeigt Fehler. Damit passt er in keines der bisherigen gemeinsamen Module: `ui` weiß nichts von Einsätzen und
bindet weder `platform` noch `errors` ein, `platform` zeichnet nichts und hält keine Mutationen, `errors` ist für
Fehler da. `files` steht deshalb zwischen den Räumen und diesen Modulen: Es darf `errors`, `ui`, `commands`, `i18n`,
`platform` und `model` einbinden; Räume, `shell` und die Galerie binden es über `index.ts` ein
(`feldspur/module-boundaries`, Tabelle in `../README.md`).

**Nach außen** (`index.ts`):

- `TimeEntry`: der Dialog „Uhrzeit eintragen“ (Entwurf `uhrzeit-eintragen`): Uhrzeit, Herkunft, Genauigkeit, die Folge
  als Satz, „Lieber als Kontext führen“; schon eingetragene Uhrzeiten mit „Löschen“. Offen, solange `source` gesetzt ist.
- `FilePlacement`: der Abschnitt „Lage“ einer Datei: von wann bis wann, wie sicher, und in einem Satz, warum.
- `EvidenceList`: die Zeitbelege einer Datei mit Marken; eine eingetragene Uhrzeit lässt sich dort löschen. `getEvidenceKindName`: der Name einer Art von Zeitbeleg.
- `ShowSourceInFolderMenuItem`, `ShowSourceInFolderButton`: „Im Finder zeigen“ (Windows „Im Explorer zeigen“, Linux „Im
  Dateimanager zeigen“) für die Originaldatei, als Eintrag in einem Menü oder als Knopf mit Ordner. Der Hauptprozess
  bekommt nur die Kennung der Datei und sucht den Pfad selbst. Fehlt das Original, sagt das eine Meldung. In einem Dialog
  warten Meldungen; dort zeigt der Aufrufer den Fehler selbst und nimmt `useShowSourceInFolderMutation`.
- `useSessionChangeMutation`: eine Mutation für Aufrufe, deren Antwort die neue Ansicht des Einsatzes ist.
- `useDiaryEntryCreateMutation`: dasselbe für das Anlegen eines Tagebucheintrags; die Antwort nennt auch den neuen
  Eintrag. In der Zeitachse beim Ziehen eines Rahmens, im leeren Material für „Eintrag ohne Scan anlegen“.
- `useDiaryEntryCreateError`: was beim letzten Anlegen schiefging, für eine andere Stelle als die, die es ausgelöst hat (der
  Knopf steht im Kopf des Arbeitsbereichs, der Fehler in der Aufgabe).

| Datei                                                                                           | Aufgabe                                                                  |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `TimeEntry.tsx`, `TimeEntrySubject.tsx`                                                         | der Dialog und sein Kopf mit Bild, Name und den Nachbarn der Datei       |
| `evidenceList/EnteredTimeEvidenceList.tsx`                                                      | „Schon eingetragen“ im Dialog: jede eingetragene Uhrzeit mit „Löschen“   |
| `FilePlacement.tsx`                                                                             | „Lage“, in der Seitenleiste der Zeitachse und in den Details im Material |
| `evidenceList/`: `EvidenceList.tsx`, `EvidenceListItem.tsx`; `useDeleteTimeEvidenceFunction.ts` | die Zeitbelege als Liste, an denselben Stellen                           |
| `evidenceList/evidenceKindText.ts`                                                              | Wörter der Belegarten                                                    |
| `useDiaryEntryCreateMutation.ts`                                                                | legt einen Tagebucheintrag an (mit Rahmen oder ohne Scan)                |
| `ShowSourceInFolder.tsx`, `useShowSourceInFolderMutation.ts`                                    | das Original im Dateimanager zeigen                                      |
| `useSessionChangeMutation.ts`                                                                   | die Mutation; die Antwort geht direkt in den Zwischenspeicher            |

**Eingetragene Uhrzeiten** (`isEnteredTimeEvidence`: von Hand oder angesagt) lassen sich löschen, Gelesenes nur abschalten.
Sind mehrere von Hand eingetragen, gilt die genaueste, bei gleicher Genauigkeit die letzte (`pickBest` in
`packages/core/src/resolve.ts`). Was beim Löschen mitgeht (Bestätigung der Lage, die von ihr gestellte Geräteuhr, solange keine andere Uhrzeit dasselbe von ihr sagt, das
Datum aus dem Material), steht an `removeEvidence` in `src/main/session/edits.ts`. Danach meldet sich der Schritt mit
„Rückgängig“; solange ein Dialog offen ist, wartet die Meldung.

**Regel:** Hierher kommt nur, was wirklich zwei Räume benutzen. Was ein Raum allein braucht, bleibt im Raum.

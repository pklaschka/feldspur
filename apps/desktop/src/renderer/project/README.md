# Modul `project`

**Wofür:** Alles über dem einzelnen Einsatz: Start, Übersicht, Projekt und Angaben zum Datensatz.

**Nach außen** (`index.ts`): `Start` (hinter `/`, solange kein Projekt offen ist), `Overview` (`/overview`),
`ProjectSettings` (`/project`), `SessionSpan` (die Zeile „3 Einsätze · 14.09. bis 21.09.“ für den Kopf) und `useProject()`: das offene Projekt und die Wege, es zu wechseln (öffnen, neu,
ein zuletzt geöffnetes), mit dem Fehler des letzten Versuchs.

**Zustände:** kein Projekt offen, Projekt offen mit seinen Einsätzen, Fehler beim Öffnen.

`Overview` und `ProjectSettings` sind noch Platzhalter. Der Inhalt entsteht in Stufe 2 des Umsetzungsplans (#251). Vor dem Bau den Abschnitt „Start, Übersicht, Projekt und
Datensatz“ in `docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

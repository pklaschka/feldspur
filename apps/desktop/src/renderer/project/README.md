# Modul `project`

**Wofür:** Alles über dem einzelnen Einsatz: Start, Übersicht, Projekt und Angaben zum Datensatz.

**Nach außen** (`index.ts`): `Start` (hinter `/`, solange kein Projekt offen ist), `Overview` (`/overview`),
`ProjectSettings` (`/project`), `SessionSpan` (die Zeile „3 Einsätze · 14.09. bis 21.09.“ für den Kopf),
`PROJECT_COMMANDS` (neues Projekt, Projekt öffnen mit Strg+O, Sicherung als Kopie öffnen) und `useProject()`: das
offene Projekt und die Wege, es zu wechseln, mit dem Fehler des letzten Versuchs.

**Start** (`Start.tsx`, `Recent.tsx`): wofür Feldspur da ist, die zwei Wege hinein und „Zuletzt geöffnet“. Ein Eintrag
lässt sich aus der Liste nehmen (die Datei bleibt, der Fokus geht zum Nachbarn, die Ansage sagt es); ein Projekt,
dessen Datei fehlt, bleibt stehen und sagt das. Scheitert das Öffnen, steht der Grund auf der Seite, darunter der
Ausweg „Sicherung als Kopie öffnen…“. Die Befehle hängt an, wer Ergebnis und Fehler zeigt: ohne Projekt die
Startseite, mit Projekt das Projektmenü der Leiste (`shell/ProjectMenu.tsx`).

**Zustände:** kein Projekt offen (mit Liste, zum ersten Mal, Öffnen gescheitert), Projekt offen mit seinen Einsätzen.

`Overview` und `ProjectSettings` sind noch Platzhalter. Der Inhalt entsteht in Stufe 2 des Umsetzungsplans (#251). Vor dem Bau den Abschnitt „Start, Übersicht, Projekt und
Datensatz“ in `docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

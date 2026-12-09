# Modul `project`

**Wofür:** Alles über dem einzelnen Einsatz: Start, Übersicht, Projekt und Angaben zum Datensatz.

**Nach außen** (`index.ts`): `Start` (hinter `/`, solange kein Projekt offen ist), `Overview` (`/overview`),
`ProjectSettings` (`/project`), `SessionSpan` (die Zeile „3 Einsätze · 14.09. bis 21.09.“ für den Kopf),
`SessionDeskProvider`, `SessionMenu`, `SessionName`, `SESSION_COMMANDS`, `PROJECT_COMMANDS` (neues Projekt, Projekt
öffnen mit Strg+O, Sicherung als Kopie öffnen) und `useProject()`: das offene Projekt und die Wege, es zu wechseln, mit
dem Fehler des letzten Versuchs.

**Start** (`Start.tsx`, `Recent.tsx`): wofür Feldspur da ist, die zwei Wege hinein und „Zuletzt geöffnet“. Ein Eintrag
lässt sich aus der Liste nehmen (die Datei bleibt, der Fokus geht zum Nachbarn, die Ansage sagt es); ein Projekt,
dessen Datei fehlt, bleibt stehen und sagt das. Scheitert das Öffnen, steht der Grund auf der Seite, darunter der
Ausweg „Sicherung als Kopie öffnen…“. Die Befehle hängt an, wer Ergebnis und Fehler zeigt: ohne Projekt die
Startseite, mit Projekt das Projektmenü der Leiste (`shell/ProjectMenu.tsx`).

**Einsätze** (`SessionDesk.tsx`): Anlegen, Einsatzdaten, Umbenennen und Löschen laufen über eine Stelle. Der Rahmen
setzt `SessionDeskProvider` um das offene Projekt; Leiste, Kopf und Übersicht sagen über `useSessionDesk()` nur, was
sie wollen. Die Dialoge werden dort einmal gezeichnet, und die Befehle (`SESSION_COMMANDS`: neuer Einsatz mit
Strg+Umschalt+N, Einsatzdaten, Umbenennen mit F2, Löschen) hängen dort.

- **Neuer Einsatz** (`NewSession.tsx`): Name, Datum, Ort. Im leeren Projekt steht das Formular direkt in der Übersicht,
  daneben die Vorschau der Kopfzeile und die fünf Räume als Ausblick (#196). Danach öffnet sich der Einsatz im Material.
- **Einsatzdaten** (`SessionDetails.tsx`, `ExtraFields.tsx`, `timeZones.ts`): Ein Feld wird gespeichert, wenn man es
  verlässt; der Fuß sagt „Gespeichert“. „Änderungen verwerfen“ stellt den Stand vom Öffnen wieder her. Was sich nicht
  speichern lässt (kein Name), sagt das Feld. Jedes Speichern ist ein Schritt im Verlauf.
- **Umbenennen** (`SessionName.tsx`): Der Name im Kopf wird zum Feld. Enter oder Verlassen speichert, Esc und ein leeres
  Feld behalten den alten Namen.
- **Löschen** (`DeleteSession.tsx`): fragt nach und sagt, was bleibt. Danach meldet der Verlauf den Schritt mit
  „Rückgängig“ (`shell/history.ts`).

**Zustände:** kein Projekt offen (mit Liste, zum ersten Mal, Öffnen gescheitert), Projekt offen mit seinen Einsätzen,
Projekt ohne Einsatz.

**Übersicht** (`Overview.tsx`): Die Zahlen zählt der Hauptprozess bei jedem Öffnen neu (`projectOverviewQuery`).

- **Feldkalender** (`FieldCalendar.tsx`, `CalendarRow.tsx`, `calendar.ts`): alle Einsätze untereinander auf einer
  Uhrzeit-Achse, auf Wunsch nach Ort gruppiert (gemerkt). Ein Klick in eine Spur öffnet die Zeitachse an dieser Uhrzeit
  (`?clock=` in der Adresse), mit der Tastatur an der ersten Marke. Das Häkchen entscheidet, was in Kennwerte und
  gespeicherte Grafik eingeht. Die Arten unterscheiden sich in der Form (Balken, Raute, Strich), nicht nur in der Farbe.
- **Kennwerte** (`Metrics.tsx`): zwei Tabellen zum Kopieren in den Methodenteil, als Tabelle für Word oder als
  Markdown. Die Tabellen baut `shared/methods-table.ts`; ihr Wortlaut ist deutsch, bis die Stufe „Englisch“ kommt.

`ProjectSettings` ist noch ein Platzhalter. Vor dem Bau den Abschnitt „Start, Übersicht, Projekt und Datensatz“ in
`docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

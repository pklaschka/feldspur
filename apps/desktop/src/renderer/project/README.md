# Modul `project`

**Wofür:** Alles über dem einzelnen Einsatz: Start, Übersicht, Projekt und Angaben zum Datensatz.

**Nach außen** (`index.ts`): `Start` (hinter `/`, solange kein Projekt offen ist), `Overview` (`/overview`),
`ProjectSettings` (`/project`), `SessionDateRange` (die Zeile „3 Einsätze · 14.09. bis 21.09.“ für den Kopf),
`SessionActionsProvider`, `SessionMenu`, `SessionName`, `SESSION_COMMANDS`, `PROJECT_COMMANDS` (neues Projekt, Projekt
öffnen mit Strg+O, Sicherung als Kopie öffnen, alle Einsätze ausgeben, Prüfsummen einer Ausgabe prüfen) und `useProject()`: das offene Projekt und die Wege, es zu wechseln, mit
dem Fehler des letzten Versuchs.

**Start** (`start/Start.tsx`, `start/Recent.tsx`): wofür Feldspur da ist, die zwei Wege hinein und „Zuletzt geöffnet“. Ein Eintrag
lässt sich aus der Liste nehmen (die Datei bleibt, der Fokus geht zum Nachbarn, die Ansage sagt es); ein Projekt,
dessen Datei fehlt, bleibt stehen und sagt das; jedes andere lässt sich im Dateimanager zeigen. Unter dem Namen steht, wo die Arbeit stehen blieb („zuletzt: 14.09.
Wochenmarkt · Transkription von V-02“, `start/LastPlaceSentence.tsx`), aus Werten des Hauptprozesses: Raum, Name und Tag
des Einsatzes und, wo ein Raum an einer Datei arbeitet, ihr Kürzel. Scheitert das Öffnen, steht der Grund auf der Seite, darunter der
Ausweg „Sicherung als Kopie öffnen…“. Die Befehle hängt an, wer Ergebnis und Fehler zeigt: ohne Projekt die
Startseite, mit Projekt das Projektmenü der Leiste (`shell/frame/ProjectMenu.tsx`).

**Einsätze** (`sessionDetails/SessionActions.tsx`): Anlegen, Einsatzdaten, Umbenennen und Löschen laufen über eine Stelle. Der Rahmen
setzt `SessionActionsProvider` um das offene Projekt; Leiste, Kopf und Übersicht sagen über `useSessionActions()` nur, was
sie wollen. Die Dialoge werden dort einmal gezeichnet, und die Befehle (`SESSION_COMMANDS`: neuer Einsatz mit
Strg+Umschalt+N, Einsatzdaten, Umbenennen mit F2, Löschen) hängen dort.

- **Neuer Einsatz** (`sessionDetails/SessionActions.tsx`, `sessionDetails/NewSessionFields.tsx`; Entwurf `neu`): Der Befehl legt den Einsatz sofort
  an, als „Neuer Einsatz“ ohne Datum, und öffnet ihn im Material. Sein Datum folgt dann dem Material: Bis eine Datei
  sagt, welcher Tag es war, trägt er den Tag des Anlegens, danach den Tag der frühesten Aufnahme
  (`FieldSession.isDateFollowingMaterial`, gesetzt im Hauptprozess, `main/time-evidence/material-date.ts`). Eine eingetippte Uhrzeit
  nennt keinen Tag, auch nicht an einer Aufnahme: Solange das Datum unbekannt ist, wird sie so vermerkt
  (`TimeEvidence.isDateUnknown`), und sobald es feststeht, zieht sie mit, wie die Notierzeit eines Eintrags ohne Scan.
  Den Tag des Anlegens zeigt die App nirgends: Am Einsatz ist gespeichert, dass noch kein Datum da ist
  (`FieldSession.isDateUnknown`, im selben Schritt nachgezogen wie das Datum), `SessionDate` aus `ui` schreibt dann
  „Datum aus dem Material“, und ausgeben lässt sich der Einsatz erst mit Datum (`dateMissing`). Im Kopf stehen dann
  Name (markiert zum Überschreiben), Datum und Ort als Felder; das Datum bleibt leer und zeigt „aus dem Material“. Enter oder Verlassen speichert, was sich geändert
  hat; ein eingetipptes Datum (hier oder in „Einsatzdaten“) gilt als von Hand gesetzt und folgt dem Material nicht
  mehr. Esc lässt den Einsatz, wie er angelegt wurde. Rückgängig nimmt den ganzen Einsatz zurück.
  In der Übersicht steht „Neuer Einsatz“ als letzter Eintrag des Feldkalenders (`overview/fieldCalendar/FieldCalendar.tsx`). Im leeren Projekt
  steht stattdessen das Formular `overview/NewSessionForm.tsx` direkt in der Übersicht (`overview/FirstSession.tsx`), daneben die Vorschau
  der Kopfzeile und die fünf Räume als Ausblick (#196). Auch dort darf das Datum leer bleiben. Ein nur halb getipptes
  Datum hält beide Formulare auf und sagt es (`sessionDetails/OptionalSessionDateInput.tsx`), weil der Browser es wie ein leeres Feld
  meldet.
- **Einsatzdaten** (`sessionDetails/SessionDetails.tsx`, das Formular `sessionDetails/SessionDetailsForm.tsx`, Entwurf und Speichern in
  `model/sessionDetailsDraft.ts`, `sessionDetails/ExtraFields.tsx`; Zeitzonen aus `i18n`): Ein Feld wird gespeichert, wenn man es
  verlässt; der Fuß sagt „Gespeichert“. „Forschende im Feld“ (`people/PresentResearchers.tsx`) wählt aus den Forschenden des Projekts
  und speichert jede Wahl sofort; wer dabei war, steht bei den Forschenden (`presentSessionIds`). „Änderungen verwerfen“ stellt den Stand vom Öffnen wieder her. Was sich nicht
  speichern lässt (kein Name), sagt das Feld. Jedes Speichern ist ein Schritt im Verlauf.
- **Umbenennen** (`sessionDetails/SessionName.tsx`): Der Name im Kopf wird zum Feld. Enter oder Verlassen speichert, Esc und ein leeres
  Feld behalten den alten Namen.
- **Löschen** (`sessionDetails/DeleteSession.tsx`): fragt nach und sagt, was bleibt. Danach meldet der Verlauf den Schritt mit
  „Rückgängig“ (`shell/history.ts`).

**Zustände:** kein Projekt offen (mit Liste, zum ersten Mal, Öffnen gescheitert), Projekt offen mit seinen Einsätzen,
Projekt ohne Einsatz.

**Übersicht** (`overview/Overview.tsx`): Die Zahlen zählt der Hauptprozess bei jedem Öffnen neu (`getProjectOverviewQuery`).

- **Feldkalender** (`overview/fieldCalendar/FieldCalendar.tsx`, `overview/fieldCalendar/CalendarRow.tsx`, `overview/fieldCalendar/CalendarSessionFacts.tsx`, `overview/fieldCalendar/CalendarMarkSign.tsx`, `overview/fieldCalendar/FieldCalendarLegend.tsx`, `model/calendar.ts`): alle Einsätze untereinander auf einer
  Uhrzeit-Achse, auf Wunsch nach Ort gruppiert (gemerkt). Ein Klick in eine Spur öffnet die Zeitachse an dieser Uhrzeit
  (`?plainDateTimeMs=` in der Adresse), mit der Tastatur an der ersten Marke. Das Häkchen entscheidet, was in Kennwerte und
  gespeicherte Grafik eingeht. Die Arten unterscheiden sich in der Form (Balken, Raute, Strich), nicht nur in der Farbe.
- **Kennwerte** (`overview/Metrics.tsx`): zwei Tabellen zum Kopieren in den Methodenteil, als Tabelle für Word oder als
  Markdown. Die Tabellen baut `shared/methods-table.ts`; ihr Wortlaut ist deutsch, bis die Stufe „Englisch“ kommt.
  Unter der ersten steht, wer im Feld dabei war („Forschende im Feld“ der Einsätze), sobald jemand eingetragen ist.
- **Alle Einsätze ausgeben** (`projectExport/ProjectExportDialog.tsx`, Entwurf `alle-ausgeben`): Der Hauptknopf im Kopf öffnet eine
  Liste aller Einsätze, eine Zeile je Einsatz (`projectExport/ProjectExportSessionRow.tsx`). Angehakt ist, was neu geschrieben werden muss; ein Einsatz ohne Material trägt ein Schloss.
  Darunter der Ausgabeordner (`projectExport/defaults/ExportFolderControl.tsx`, derselbe Baustein wie auf der Seite „Vorgaben für die Ausgabe“)
  und die Summe (`projectExport/ProjectExportSummary.tsx`). Zustand und geschätzte Größe je Einsatz rechnet der Hauptprozess
  (`getProjectExportOverview`), die offenen Punkte zählt der Rahmen wie im Kopf eines Einsatzes und reicht sie herein.
  Der Lauf liegt in `platform` und übersteht den Wechsel der Seite; seinen Fortschritt zeigt die Leiste. Danach sagt
  `projectExport/ProjectExportOutcomeDialog.tsx`, was aus jedem Einsatz wurde; wer inzwischen woanders ist, bekommt es als Meldung
  mit dem Weg dorthin (`projectExport/useProjectExportMessage.ts`). Die Überschriften teilen sich beide (`projectExport/projectExportTexts.ts`).
  Aus dem Ergebnis geht es weiter: „Trotzdem ausgeben“ an einem Einsatz, dessen Originale auffällig sind
  (`projectExport/ProjectExportOutcomeRow.tsx`), „Erneut ausgeben“ für alles, was fehlt; was aktuell im Ordner liegt, bleibt liegen.
  War der Ausgabeordner nicht zu gebrauchen, steht dort der Grund mit „Ausgabeordner ändern…“. Löscht die Ausgabe
  etwas, das nicht mehr ausgewählt ist, sagt es der Dialog vor dem Start mit der Größe.

**Projekt und Datensatz** (`ProjectSettings.tsx`, Entwurf `projekt`): sechs Teile mit eigener Adresse unter
`/project` (`/project/dataset`, `/project/researchers`, `/project/export`, `/project/backups`, `/project/log`,
`/project/originals`); `/project` allein führt zu den Angaben zum Datensatz. Die Teile stehen wie im Entwurf links in
einer Spalte, jeder mit seinem Zeichen (`PROJECT_PART_ICON`).

- **Forschende** (`people/Researchers.tsx`, `people/ResearcherDialog.tsx`, `people/useResearchers.ts`): wer im Feld war, mit Kürzel, ORCID iD
  und den geführten Geräten. Ein Gerät gibt es je Einsatz neu; gleiche Geräte (Name und Art) fasst der Hauptprozess zu
  einem Eintrag zusammen. Hinzufügen und Ändern laufen über einen Dialog, den Namen und die ORCID iD prüft der
  Hauptprozess (`main/project/researchers.ts`). Entfernen fragt nicht nach, sondern meldet sich mit „Rückgängig“; die Geräte
  der Person bleiben und gehören dann niemandem.

- **Tabellen** dieser Seite (Forschende, Sicherungen, Änderungsprotokoll, Originaldateien) passen in das kleinste
  Fenster (1280 × 720) ohne seitliches Rollen; ist weniger Platz, steht jede Zeile als Block (`Table` mit
  `stacksWhereNarrow`). Pfade brechen nur zwischen den Ordnern um (`PathText`).

- **Originaldateien** (`originals/Originals.tsx`, `originals/OriginalsAtRisk.tsx`, `originals/OriginalFolders.tsx`, `originals/useProjectOriginals.ts`): wo
  die Originale aller Einsätze liegen, nach Ordnern, und wie sie stehen. „Alle Prüfsummen prüfen“ liest jede Datei
  ganz, „Originale suchen…“ (oben für alle, in der Tabelle „Ordner suchen…“ für einen Ordner) erkennt Dateien an der
  Prüfsumme. Einen Ordner, in dem noch Dateien liegen, zeigt der Knopf am Ende seiner Zeile im Dateimanager, eine veränderte Datei der Knopf „Im Finder zeigen“ bei ihr. Alle Ordnerknöpfe der Listen sind `ShowPathInFolderButton.tsx`. Eine veränderte Datei lässt sich als neue Fassung übernehmen oder durch die ursprüngliche ersetzen; beides
  ist ein Schritt für Rückgängig. Die Werte rechnet `main/originals/project-originals.ts`; der laufende Vorgang liegt im
  Zwischenspeicher (`platform/file-check.ts`) und überdauert das Verlassen der Seite.

- **Sicherungen** (`backups/Backups.tsx`, Entwurf `projekt-sicherungen`): neueste oben, die ersten sechs, darunter „4 ältere
  Sicherungen zeigen“. Im Kopf „Ordner zeigen“ und „Jetzt sichern“; das schreibt ohne Rückfrage eine Sicherung von
  Hand in den Sicherungsordner und meldet den Pfad. Jede Sicherung öffnet sich als eigenständige Kopie: „Als Kopie öffnen“ zeigt
  unter der Zeile ein Blatt (`backups/BackupCopy.tsx`, Entwurf `projekt-sicherung-kopie`) mit dem vorgeschlagenen Ort der
  Kopie (`copyPath` aus dem Hauptprozess), „Speicherort ändern…“ fragt den Dialog des Systems. Daneben zeigt ein Knopf ihre Datei im Dateimanager. Die Liste wird bei jedem
  Öffnen neu gefragt, weil Feldspur von selbst sichert. Die Spalte „Letzte Änderungen in diesem Stand“
  (`backups/BackupChangeSummarySentence.tsx`) liest der Hauptprozess nach der Zeit aus dem Änderungsprotokoll des offenen Projekts,
  ohne die Sicherungen zu öffnen (`getBackupChangeSummaries` in `main/project/changelog.ts`, Kosten dort).
- **Änderungsprotokoll** (`changeLog/ChangeLog.tsx`, Entwurf `projekt-protokoll`): eine Tabelle mit Wann, Einsatz, Was und
  Änderung; die letzte Zelle klappt die Werte vorher und nachher auf. Seitenweise geladen, als CSV speicherbar. Jeder Schritt nennt seine Einsätze, die der Hauptprozess aus `session_id` oder `source_id` der
  geänderten Zeilen bestimmt (`getChangeLogSteps` in `main/project/changelog.ts`); Einsatz und Suche stehen als
  `?session=…&query=…` in der Adresse und werden im Hauptprozess angewandt (`changeLog/ChangeLogFilter.tsx`, Einsätze als
  `FilterChips` aus `ui`). Sein Schlüssel im
  Zwischenspeicher liegt unter dem des Verlaufs, also ist es nach jeder Änderung aktuell. Bereiche, Felder, Arten der Änderung und Werte schreibt
  `i18n/changeLogTexts.ts` in der Sprache der Oberfläche, nach denselben Wertelisten wie die deutschen Namen der CSV in
  `shared/changelog.ts`; die Beschriftung eines Schritts steht deutsch in der Projektdatei und erscheint, wie sie ist.
- **Angaben zum Datensatz** (`dataset/DatasetPage.tsx`, #206): fürs ganze Projekt, daneben die Vorschau, wie sie im Kopf jeder
  Ausgabe stehen. Ein Feld wird gespeichert, wenn man es verlässt, eine Auswahl sofort; jede Speicherung ist ein
  Schritt für Rückgängig, und das Formular folgt, wenn Rückgängig das Projekt ändert.

- **Vorgaben für die Ausgabe** (`projectExport/defaults/ProjectExportDefaultsPage.tsx`, Entwurf `projekt-vorgaben`): Ausgabeordner, Montagevideo
  (`projectExport/defaults/ProjectExportDefaultsVideo.tsx`) und welche Dateien in den Ordner kommen (`projectExport/defaults/ProjectExportDefaultsFiles.tsx`), jeder
  Abschnitt in einer `ProjectExportDefaultsGroup`. Jede Wahl speichert
  sofort und ist ein Schritt für Rückgängig (`projectExport/defaults/useProjectExportDefaults.ts`). Der Raum „Ausgabe“ zeigt und ändert dieselben
  Werte mit eigenen Bausteinen, weil Räume und Projekt einander nicht einbinden; dass der Viewer nicht ohne
  Montagevideo geht, setzt der Hauptprozess durch. Anders als im Entwurf ist das Montagevideo wählbar.

- `dataset/DatasetFields.tsx`: die acht Felder in drei Gruppen, gemeinsam für Projekt und Einsatz. Welche Felder es gibt,
  steht in `packages/media/src/dataset/dataset.shared.ts`.
- `people/PeopleField.tsx`: Personen als Zeilen mit Name und ORCID iD, bei Mitwirkenden dazu die Rolle (eine Zeile in `people/PersonRow.tsx`, die Zeilen und ihre
  Änderungen in `people/usePersonDrafts.ts`, was an einer Zeile falsch sein kann in `people/personProblems.ts`). Gespeichert wird
  ein Text mit einer Person je Zeile, die Rolle nach einem Tabulator (`formatContributors`). Darunter (`people/AddPersonArea.tsx`) „Person aus „Forschende“ hinzufügen“
  (`people/AddPersonMenu.tsx`): ein Menü mit den Forschenden des Projekts, das
  Name und ORCID iD übernimmt, und „Andere Person eintragen“ für jemanden, der dort nicht steht.
- `dataset/DatasetPreview.tsx`: dieselben Zeilen, die die Ausgabe schreibt (`getDatasetLines`), im Wortlaut der Ausgabe.
- `sessionDetails/SessionDataset.tsx`: der Teil der Einsatzdaten für das, was nur für einen Einsatz gilt. Leere Felder zeigen
  kursiv, was aus dem Projekt gilt.

Vor einem Umbau den Abschnitt „Start, Übersicht, Projekt und Datensatz“ in `docs/redesign/bestandsliste.md` an der
laufenden v0.5.0 gegenprüfen.

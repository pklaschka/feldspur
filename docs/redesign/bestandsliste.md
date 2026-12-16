# Bestandsliste: Feinheiten der Oberfläche von v0.5.0

Die neue Oberfläche (#251) ersetzt die alte ganz. Diese Liste hält fest, was die alte im Kleinen gut macht, damit
nichts davon still verloren geht. Jede Zeile hat einen Platz in der neuen Oberfläche oder eine Begründung, warum sie
entfällt.

**So ist sie entstanden:** aus dem Quelltext von `apps/desktop/src/renderer` am Tag `v0.5.0` (Kopfkommentare aller
115 Dateien, Suche nach Tasten, Ansagen, Bewegung, gemerkten Einstellungen), dem Handbuch und den Issues #192 bis
#199. Nicht durch Bedienen der App. Wer einen Raum baut, geht seinen Abschnitt deshalb zu Beginn der Stufe an der
laufenden v0.5.0 durch und trägt nach, was fehlt.

**So wird sie benutzt:** Die Spalte „Neu“ nennt Modul und Stufe des Umsetzungsplans. Ein PR, der eine Zeile einlöst,
hakt sie ab (`[x]`). Stufe 9 (Politur) prüft, dass keine Zeile offen ist. Nachschlagen im alten Code:
`git show v0.5.0:apps/desktop/src/renderer/<Datei>`.

Module: `shell` (Rahmen), `project` (Start, Übersicht, Projekt und Datensatz), `rooms/material`, `rooms/timeline`,
`rooms/transcription`, `rooms/preview`, `rooms/output`, dazu `ui`, `commands`, `i18n`, `platform`.

## Überall

| ✓   | Feinheit                                                                                                              | Heute                               | Neu                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| [x] | Hinweis unten mittig nach 16 heiklen Schritten („Quelle entfernt“ …) mit „Rückgängig“ statt einer Nachfrage vorher    | `app/history.tsx` (`NOTIFY`)        | `shell`, Stufe 2. Welche Schritte melden, sagt der Befehl selbst                                                                                  |
| [x] | „Zeigen“ im Hinweis springt zur betroffenen Stelle                                                                    | `app/history.tsx`, `useJump`        | `shell`, Stufe 2, über die Adresse des Routers                                                                                                    |
| [x] | Knöpfe Rückgängig und Wiederholen nennen im Tooltip den Schritt, den sie zurücknähmen                                 | `app/history.tsx`                   | `shell`, Stufe 2                                                                                                                                  |
| [x] | Rückgängig auf dem Buchstaben Z, Wiederholen auf Umschalt und Z (heute auch Strg Y)                                   | `app/history.tsx`                   | `commands`, Stufe 0. Strg Y bleibt Zweitbelegung unter Windows                                                                                    |
| [x] | Kürzel zeigen ⌘ auf dem Mac und Strg sonst                                                                            | `keys.ts` (`isMac`)                 | `commands`, Beschriftung aus dem Layout des Systems                                                                                               |
| [x] | Enter einer Eingabemethode (IME) schließt keine Eingabe ab                                                            | `keys.ts` (`isEnter`)               | `commands`: Texteingabe geht vor                                                                                                                  |
| [x] | Kürzel gelten nicht in Textfeldern, offenen Menüs und Dialogen; Leertaste auf einem Knopf drückt den Knopf            | `keys.ts`                           | `commands` (`binding.ts`: `ignoreInputs`, wartet bei offenem Dialog oder Menü)                                                                    |
| [ ] | Gehaltenes Strg Enter bestätigt nur einmal                                                                            | `keys.ts` (`reviewKey`)             | `commands`: Befehl kann Wiederholung ablehnen                                                                                                     |
| [x] | Schnellsuche mit Strg K: Mitschrift, Notizen, Tagebuch, Quellen, Episoden; ohne Rücksicht auf Groß und Klein, Akzente | `SearchDialog.tsx`, `search.ts`     | `shell`, Stufe 2. `search.ts` wird übernommen                                                                                                     |
| [x] | Suche mit ↑ ↓ durchlaufen, der gewählte Treffer bleibt im Blick                                                       | `SearchDialog.tsx`                  | `shell`, Stufe 2                                                                                                                                  |
| [x] | Suche ohne Treffer sagt, was durchsucht wurde (#194)                                                                  | `SearchDialog.tsx`                  | `shell`, Stufe 2                                                                                                                                  |
| [x] | Seitenleisten in der Breite ziehen, Pfeiltasten, Pos1 und Ende, Doppelklick setzt zurück; Breite bleibt gemerkt       | `resize.tsx`, `stored.ts`           | `ui` (Stufe 1), genutzt in `shell`                                                                                                                |
| [x] | Zuletzt gewählter Einsatz je Projekt bleibt gemerkt                                                                   | `App.tsx`, `stored.ts`              | `shell`, Stufe 2                                                                                                                                  |
| [x] | Ohne Speicher (gesperrt, voll, beschädigt) gelten Standardwerte, nichts bricht                                        | `stored.ts`                         | `platform`, Stufe 0                                                                                                                               |
| [x] | Datei neben einer Ablagefläche: Zeiger zeigt „hier nicht“, ein Hinweis sagt, wo Dateien hingehören                    | `app/strayDrop.tsx`                 | `shell`, Stufe 2                                                                                                                                  |
| [x] | Ansagen für Screenreader an 32 Stellen (Fortschritt, Ergebnis, Fehler, „Gespeichert“)                                 | `aria-live`, `role="status"`        | `ui`: eine gemeinsame Ansagestelle (Stufe 1)                                                                                                      |
| [x] | Sichtbarer Tastaturfokus überall gleich, eigene Auswahlfarbe, schmale Rollbalken                                      | `styles.css`                        | `ui`, Stufe 1                                                                                                                                     |
| [x] | Hell und Dunkel folgen dem System                                                                                     | `styles.css`                        | `ui`, Stufe 1                                                                                                                                     |
| [x] | Weniger Bewegung, wenn das System es wünscht                                                                          | `styles.css`                        | `ui`, Stufe 1, an einer Stelle für alle Bausteine                                                                                                 |
| [x] | Fehlerzeile in gleicher Form und Sprache in allen Ansichten                                                           | `ui.tsx`                            | `ui`, Stufe 1                                                                                                                                     |
| [x] | Uhrzeitfeld: nur Ziffern tippen, Doppelpunkt kommt von selbst; ↑ ↓ eine Minute, mit Umschalt zehn                     | `ClockField.tsx`                    | `ui`, Stufe 1                                                                                                                                     |
| [x] | Uhrzeiten, Abweichungen und Größen überall gleich geschrieben („+0:04“, „−2:47“, „+3 Tage 2:00:00“)                   | `format.ts`, `core/time.ts`         | `i18n/format.ts` (`formatDurationDigits…`, `formatDurationWithUnit`), Stufe 0; vor/nach in Worten statt Vorzeichen                                |
| [ ] | Laufendes Einsammeln und laufende Ausgabe überstehen den Wechsel von Schritt und Einsatz                              | `importState.ts`, `exportState.tsx` | `platform`: Vorgänge liegen im Zwischenspeicher von Query                                                                                         |
| [ ] | Fortschritt der Ausgabe steht auch am Reiter, wenn man woanders ist                                                   | `app/SessionPane.tsx`               | `shell`, Stufe 2                                                                                                                                  |
| [x] | Lautstärke beim Abhören angeglichen wie im Montagevideo                                                               | `level.ts`                          | bleibt, zieht nach `platform` oder `ui` (Stufe 4)                                                                                                 |
| [ ] | Ein gemeinsamer Abspielstand: Zeitachse zeigt den Abspielkopf, Suche und Belege können spulen                         | `playback.tsx`                      | Store `playback`, Stufe 0. Suche, Feldkalender und „Zeigen“ spulen über die Adresse (`shell/useSeekToSpot.ts`); offen: Belege in `rooms/timeline` |

## Start, Übersicht, Projekt und Datensatz (`project`, Stufe 2)

| ✓   | Feinheit                                                                                                    | Heute                               | Neu                                                       |
| --- | ----------------------------------------------------------------------------------------------------------- | ----------------------------------- | --------------------------------------------------------- |
| [x] | Erster Einsatz: Vorschau der Kopfzeile beim Tippen und die Schritte als Ausblick (#196)                     | `app/start.tsx`                     | `project`, Leerzustand eines Projekts                     |
| [x] | Zuletzt geöffnete Projekte auf dem Start, einzelne lassen sich vergessen                                    | `Recent.tsx`                        | `project`                                                 |
| [x] | Sicherungen: neueste oben, als eigenständige Kopie öffnen, das Projekt wird nie überschrieben               | `Backups.tsx`                       | `project`                                                 |
| [x] | Änderungsprotokoll mit Werten vorher und nachher, als CSV speicherbar                                       | `ChangeLog.tsx`                     | `project`                                                 |
| [x] | „Feldspur zitieren“: DOI dieser Version erst auf Knopfdruck bei Zenodo, danach gemerkt                      | `CitationDialog.tsx`                | `shell` (`Citation.tsx`), über das Hilfe-Menü             |
| [x] | Version in der Fußzeile der linken Spalte                                                                   | `app/footer.tsx`                    | `shell`, am Fuß der Leiste                                |
| [x] | Übersicht: Feldkalender je Tag, gruppierbar nach Ort (Wahl gemerkt), Grafik speicherbar                     | `Overview.tsx`, `overview/`         | `project`                                                 |
| [x] | Kennwerte als Tabellen zum Kopieren in den Methodenteil (HTML, Text, Markdown)                              | `overview/Metrics.tsx`              | `project`                                                 |
| [x] | Suche über alle Einsätze, ein Treffer öffnet den Einsatz an der Stelle (#207)                               | `overview/ProjectSearch.tsx`        | `shell`, dieselbe Suche mit weiterem Umfang               |
| [x] | Angaben zum Datensatz: nach dem Speichern liegt die Vorschau kurz salbeigrün hinterlegt, dazu „Gespeichert“ | `dataset/`, `styles.css`            | `project`; die Bewegung „setzt sich“ als Variable in `ui` |
| [x] | Schlagworte als Marken: Enter oder Komma schließt ab, Rücktaste im leeren Feld nimmt die letzte             | `dataset/KeywordField.tsx`          | `ui` (Feld für Marken), genutzt in `project`              |
| [x] | Personen mit ORCID je Zeile, Zeilen ohne Namen fallen weg                                                   | `dataset/PeopleField.tsx`           | `project`                                                 |
| [x] | Vorschau zeigt, was nur für diesen Einsatz gilt                                                             | `dataset/DatasetPreview.tsx`        | `project`                                                 |
| [x] | Einsatz löschen mit Nachfrage; danach Hinweis mit Rückgängig                                                | `SessionDetails.tsx`, `history.tsx` | `project`                                                 |
| [x] | Zeitzone aus allen Zonen des Systems wählbar                                                                | `timeZones.ts`                      | `project`                                                 |

## Material (`rooms/material`, Stufe 3)

| ✓   | Feinheit                                                                                                | Heute                            | Neu                                                                   |
| --- | ------------------------------------------------------------------------------------------------------- | -------------------------------- | --------------------------------------------------------------------- |
| [x] | Zähler je Quellenart während des Lesens, danach der Tag in einem Satz, ohne Wertung (#197)              | `importText.ts`, `Collect.tsx`   | `rooms/material`; `importText.ts` wird übernommen                     |
| [x] | Einsammeln lässt sich abbrechen, auch nach einem Wechsel                                                | `importState.ts`                 | `rooms/material` über `platform`                                      |
| [x] | Lange Dateilisten: feste Höhe, Unterkante blendet aus, solange noch etwas folgt (#166)                  | `collectLayout.ts`, `styles.css` | `ui` (rollende Liste), ggf. mit TanStack Virtual                      |
| [x] | Fußzeile der Karte nennt, wie viele Dateien noch zu prüfen sind oder keine Zeit haben                   | `collectLayout.ts`               | `rooms/material`: Filter „ohne Uhrzeit“ und „Original fehlt“ mit Zahl |
| [x] | Neue oder gesuchte Quelle rollt in den Blick                                                            | `Collect.tsx`                    | `rooms/material`                                                      |
| [x] | Menü „⋯“ je Quelle und Gerät: verschieben, verbinden, als Tagebuchseite oder Foto, Geräte zusammenlegen | `SourceMenu.tsx`                 | `rooms/material`, Befehle statt Menü-Handler                          |
| [x] | Originale: Hinweis, wenn welche fehlen oder verändert sind; neuer Pfad gilt nur bei passender Prüfsumme | `Originals.tsx`                  | `rooms/material`                                                      |
| [x] | Text für „Originale nicht am Platz“ (#194)                                                              | `Originals.tsx`                  | `rooms/material`                                                      |
| [ ] | Große Vorschau: Bilder zwischen „einpassen“ und „Originalgröße“, alle Bilder einer Seite                | `Preview.tsx`                    | `ui` (Blatt mit Medium), genutzt in mehreren Räumen                   |
| [ ] | Seitenzählung eines Scans lässt sich über die folgenden Scans fortsetzen                                | `PageNumbering.tsx`              | `rooms/timeline` (Tagebuch, Stufe 5)                                  |
| [ ] | Arbeitsnotizen zu einer Datei, mit Strecke oder für die ganze Datei; Enter speichert                    | `Notes.tsx`                      | `rooms/transcription` (Notizen, Stufe 6)                              |

## Zeitachse: Uhren (`rooms/timeline`, Stufe 4)

| ✓   | Feinheit                                                                                                 | Heute                              | Neu                                                                                                                                                                                                                                        |
| --- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| [x] | Die Uhr rückt beim Übernehmen sichtbar an ihren Platz, die Zeile bleibt kurz salbeigrün (#193)           | `Sync.tsx`, `styles.css`           | `rooms/timeline`: Dateien rücken vom Umriss der alten Lage an ihren Platz (`TimelineItemButton`), Zeile mit `useSettle`                                                                                                                    |
| [x] | „Zusammen anhören“ nach dem Übernehmen (#193)                                                            | `Sync.tsx`                         | `rooms/timeline`: „Mit A-01 anhören“ im Menü der Zeile (`DeviceClockMenu`, `AnchorCheckFlow`)                                                                                                                                              |
| [x] | Esc bricht eine angefangene Eingabe der Abweichung ab                                                    | `Sync.tsx`                         | `rooms/timeline`                                                                                                                                                                                                                           |
| [x] | Feinabgleich: zweite Wellenform ziehen, „Einrasten“, „Anhören“ (eine links, eine rechts), Leertaste, ← → | `FineAlign.tsx`                    | `rooms/timeline`, Anker-Ablauf; „Einrasten“ heißt „Automatisch ausrichten“ (`AnchorRefinementControls.tsx`)                                                                                                                                |
| [x] | Wellenform logarithmisch (leise Sprache sichtbar) oder linear                                            | `Waveform.tsx`                     | `rooms/timeline`, Wahl „Skala“ im Feinabgleich (`AnchorRefinementControls.tsx`)                                                                                                                                                            |
| [x] | Zeitachse auf Canvas: Lineal, Episoden, Spur je Gerät, Hüllkurven der Tonspuren                          | `timeline.ts`, `Review.tsx`        | `rooms/timeline`, als HTML (nur Wellenformen und Hüllkurven auf Canvas); Rechnung in `axis.ts`, `tracks.ts`                                                                                                                                |
| [x] | Zoom und Rollen mit Maus; waagrechter Rollbalken (#242)                                                  | `Review.tsx`, `review/viewport.ts` | `rooms/timeline` (`axis.ts`, `timelineViewport.ts`); Rahmen der Tagesleiste als Rollbalken                                                                                                                                                 |
| [x] | Hover-Karte über einem Element, Legende, Zoom-Zeichen                                                    | `review/parts.tsx`                 | `rooms/timeline`                                                                                                                                                                                                                           |
| [x] | Doppelklick öffnet das Element dort, wo man weiterarbeitet (Ton: Mitschreiben an der Stelle) (#276)      | `review/open.ts`                   | `rooms/timeline`, über die Adresse des Routers                                                                                                                                                                                             |
| [x] | Klick auf die Zeitachse spult den Player                                                                 | `playback.tsx`                     | Store `playback`                                                                                                                                                                                                                           |
| [x] | Die Zeitachse bleibt geladen, auch wenn ein anderer Schritt zu sehen ist                                 | `app/SessionPane.tsx`              | `rooms/timeline`: Wofür sie geladen blieb (Zoom und Ausschnitt), merkt sich `store.ts` beim Verlassen (`RememberedViewport`); Ansicht und Hüllkurven bleiben im Zwischenspeicher von Query. Der Raum selbst wird nicht eingehängt gehalten |
| [x] | Uhrzeit von Hand eintragen, mit Herkunft und Genauigkeit                                                 | `inspector/Evidence.tsx`           | `rooms/material` (`TimeEntry`, Stufe 3)                                                                                                                                                                                                    |
| [x] | Zeitbelege je Quelle ab- und einschalten                                                                 | `inspector/Evidence.tsx`           | `rooms/timeline` (Seitenleiste, Stufe 4)                                                                                                                                                                                                   |

## Zeitachse: Tagebuch und Entscheiden (`rooms/timeline`, Stufe 5)

Dazu (Zuri, Review #391): Die Reiter des Arbeitsbereichs werden Unterpfade mit `<Outlet />`
(`/session/$sessionId/timeline/clocks`, `diary`, `decisions`); Plan in `apps/desktop/src/renderer/rooms/timeline/README.md`,
Abschnitt „Arbeitsbereich und Uhren“.

| ✓   | Feinheit                                                                                             | Heute                                   | Neu                                                              |
| --- | ---------------------------------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------- |
| [ ] | Rahmen aufziehen, verschieben, an Kanten und Ecken ändern; bleibt auf der Seite, nie zu klein        | `diary/PageCanvas.tsx`, `regionEdit.ts` | `rooms/timeline`; `regionEdit.ts` wird übernommen                |
| [ ] | Scan zoomen mit + − 0 und Mausrad, Seiten mit Bild ↑ ↓                                               | `DiaryEditor.tsx`                       | `rooms/timeline`. Plus und Minus nur als Zweitbelegung (Layouts) |
| [ ] | Felder eines Eintrags speichern beim Verlassen, Esc verwirft                                         | `diary/EntryCard.tsx`                   | `rooms/timeline`                                                 |
| [ ] | Neuer Eintrag bekommt den Fokus und rollt in den Blick                                               | `diary/EntryCard.tsx`                   | `rooms/timeline`                                                 |
| [ ] | Jede Bestätigung bewegt den Balken; „Alles geprüft“ mit Feldmarker (#195)                            | `Review.tsx`, `review/CheckList.tsx`    | `rooms/timeline`, Liste „Offen“                                  |
| [ ] | Einmaliger Tastenhinweis nach drei Bestätigungen mit der Maus, nach „Verstanden“ nie wieder (#195)   | `review/keyHint.ts`                     | `rooms/timeline`; Muster „einmaliger Hinweis“ in `ui`            |
| [ ] | N nächste, Umschalt N vorige zu prüfende Stelle, Strg Enter „Lage passt“; die Auswahl springt weiter | `keys.ts`, `Review.tsx`                 | `commands` und `rooms/timeline`                                  |
| [ ] | Prüfliste nach Schweregrad, filterbar; gleichartige Widersprüche eines Geräts als eine Gruppenzeile  | `review/CheckList.tsx`                  | `rooms/timeline`, Liste „Offen“                                  |
| [ ] | „Entschieden“ zeigt bewusste Entscheidungen mit Begründung                                           | `review/CheckList.tsx`                  | `rooms/timeline`                                                 |
| [ ] | Widerspruch in drei Zuständen: offen, entschieden, neu prüfen; die Folge jeder Wahl steht dabei      | `inspector/ConflictPanel.tsx`           | `rooms/timeline`, „Zu entscheiden“                               |
| [ ] | Liste, „Nächste →“ und Stand des Einsatzes zählen aus derselben Quelle                               | `inspector/status.ts`                   | `rooms/timeline`; `status.ts` wird übernommen                    |
| [ ] | Kontext-Zeile über der Zeitachse, einklappbar, ← wandert                                             | `context/ContextStrip.tsx`              | `rooms/timeline`                                                 |
| [ ] | Detailleiste ohne Auswahl: Stand des Einsatzes und was als Nächstes zu tun ist                       | `inspector/Summary.tsx`                 | `shell`, Liste „Offen“ für den ganzen Einsatz                    |

## Transkription (`rooms/transcription`, Stufe 6)

| ✓   | Feinheit                                                                                                   | Heute                                       | Neu                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------- | ------------------------------------------- | -------------------------------------------------------------------------- |
| [ ] | Leerzustand mit den drei wichtigsten Tasten, kurze Bilanz nach „Fertig“ (#198)                             | `Transcriber.tsx`, `transcriber/summary.ts` | `rooms/transcription`; `summary.ts` wird übernommen                        |
| [ ] | Enter legt eine Zeile an; ihre Zeitmarke ist die Stelle, an der man zu tippen begann                       | `Transcriber.tsx`, `transcriber/draft.ts`   | `rooms/transcription`; `draft.ts` wird übernommen                          |
| [ ] | Esc hält an und spielt weiter, F8 und F9 fünf Sekunden zurück und vor, F7 langsamer, Umschalt F7 schneller | `transcribe.ts`                             | `commands`, als Lage gebunden (F-Tasten)                                   |
| [ ] | Alt ↑ ↓ wandert zwischen den Zeilen ohne Maus                                                              | `transcribe.ts`                             | `commands`                                                                 |
| [ ] | Ein Buchstabe ohne Fokus in einem Feld springt in die neue Zeile                                           | `transcribe.ts`                             | `rooms/transcription`                                                      |
| [ ] | Strg Enter teilt die Zeile an der Schreibmarke, die Zeitmarke des zweiten Teils wird geschätzt             | `transcribe.ts`                             | `rooms/transcription`. Taste laut Entscheidung 8 neu: Umschalt Enter teilt |
| [ ] | Sprecherkürzel am Zeilenanfang („B1: “) wandert beim Tippen ins Sprecherfeld; „10: “ bleibt Text           | `transcribe.ts`                             | `rooms/transcription`; Funktion wird übernommen                            |
| [ ] | Textfelder wachsen mit; die Liste läuft der Wiedergabe nach; Zeilen zeichnen nur bei Änderung neu          | `Transcriber.tsx`, `transcriber/Line.tsx`   | `rooms/transcription`                                                      |
| [ ] | Übersichtsleiste über die ganze Aufnahme, per Tastatur erreichbar                                          | `transcriber/Scrubber.tsx`                  | `rooms/transcription`                                                      |
| [ ] | Fremde Zeilen gleichzeitig laufender Aufnahmen stehen dazwischen                                           | `transcriber/OtherLineItem.tsx`, `items.ts` | `rooms/transcription`; `items.ts` wird übernommen                          |
| [ ] | Notizen als Band in der Wellenform                                                                         | `Notes.tsx`, `Waveform.tsx`                 | `rooms/transcription`                                                      |
| [ ] | Import fertiger Transkripte, mit Stand in der Detailleiste                                                 | `inspector/Transcript.tsx`                  | `rooms/transcription`                                                      |

## Vorschau (`rooms/preview`, Stufe 7)

| ✓   | Feinheit                                                                                  | Heute                 | Neu                                           |
| --- | ----------------------------------------------------------------------------------------- | --------------------- | --------------------------------------------- |
| [ ] | Der Viewer läuft in eigenem Rahmen mit demselben Skript wie die Ausgabe                   | `Watch.tsx`, `watch/` | `rooms/preview`; `watch/` wird übernommen     |
| [ ] | Die Stelle bleibt als Uhrzeit gemerkt, auch beim Wechsel zwischen Echtzeit und Episoden   | `watch/position.ts`   | `rooms/preview`, als Teil der Adresse         |
| [ ] | Stift an einer Zeile führt dorthin, wo sie entsteht; zurück steht man an derselben Stelle | `Watch.tsx`           | `rooms/preview`, über die Adresse des Routers |
| [ ] | Neu laden, wenn sich der Einsatz geändert hat                                             | `Watch.tsx`           | `rooms/preview`, über Query                   |
| [ ] | Montage-ID in jedem Bild sichtbar                                                         | `overlay.ts`          | bleibt; `overlay.ts` wird übernommen          |

## Ausgabe (`rooms/output`, Stufe 8)

| ✓   | Feinheit                                                                                           | Heute                                    | Neu                                              |
| --- | -------------------------------------------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------ |
| [ ] | Fertig-Moment: Beleg-Karte mit Montage-ID und „Im Viewer ansehen“, Versatzschatten nur hier (#192) | `export/ExportReceipt.tsx`, `styles.css` | `rooms/output`                                   |
| [ ] | Während der Ausgabe steht, welche Dateien schon fertig sind (#199)                                 | `export/ExportProgress.tsx`              | `rooms/output`                                   |
| [ ] | Ist die letzte Ausgabe nicht mehr aktuell, steht da, was sich geändert hat                         | `export/ExportResult.tsx`                | `rooms/output`                                   |
| [ ] | Schalter der Ausgabe bleiben auf diesem Rechner gemerkt                                            | `export/options.ts`                      | `rooms/output`                                   |
| [ ] | Vorschau des Einsatztranskripts, gesetzt wie im .docx                                              | `export/TranscriptPreview.tsx`           | `rooms/output`                                   |
| [ ] | Reihenfolge der Kontextstücke umsortieren                                                          | `export/ContextCard.tsx`                 | `rooms/output`                                   |
| [ ] | Ausgabe hält an, wenn Originale fehlen, und sagt, welche                                           | `export/PreCheckResult.tsx`              | `rooms/output`                                   |
| [ ] | „Ordner prüfen…“ gegen die Prüfsummenliste, mit Ansage des Ergebnisses                             | `export/FolderCheck.tsx`                 | `rooms/output`                                   |
| [ ] | „Alle Einsätze ausgeben…“ mit Fortschritt, der den Wechsel in einen Einsatz übersteht              | `overview/ProjectExport.tsx`             | `rooms/output` und `project`                     |
| [ ] | Standbilder aus PDF-Seiten für die Ausgabe rendert die Oberfläche                                  | `stillRender.ts`, `pdf.tsx`              | `platform`; bleibt, weil ffmpeg keine PDFs liest |

## Entfällt

| Feinheit                                                    | Begründung                                                                                                      |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Drei Spalten mit Einsatzliste links und Detailleiste rechts | Der Entwurf ordnet neu: Leiste, Kopf mit Reitern, fünf Räume. Die Inhalte der Detailleiste wandern in die Räume |
| Prüflisten je Schritt                                       | Ersetzt durch die eine Liste „Offen“ für den ganzen Einsatz                                                     |
| Tagebuch-Editor als Vollbild-Dialog                         | Tagebuch wird Teil der Zeitachse, in zwei Durchgängen (Stufe 5)                                                 |
| Mitschreiben als Dialog über dem Einsatz                    | Transkription ist ein eigener Raum                                                                              |
| Randnotiz für die ganze Seite                               | Randnotiz hängt künftig am Nachbareintrag (Entscheidung 9, mit Migration)                                       |
| Gedrucktes Spickblatt als einzige Übersicht der Tasten      | Kommt aus dem Befehlsregister: Blatt „Alle Tasten“ in der App, Spickblatt daraus erzeugt (Stufe 10)             |

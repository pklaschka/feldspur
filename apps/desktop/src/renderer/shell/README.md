# Modul `shell`

**Wofür:** Der Rahmen der App. Hält den Router (der Ort als Adresse), die Leiste links, den Kopf mit den Reitern der
fünf Räume und setzt Räume und Projekt zusammen. Nur dieses Modul kennt alle anderen.

**Nach außen** (`index.ts`): `App`, die Wurzel der Oberfläche.

**Zustände:** Start (`/`), Übersicht (`/overview`), Projekt und Datensatz (`/project`), Raum eines Einsatzes
(`/session/<Einsatz>/<Raum>`), lädt, Fehler, nicht gefunden, anderes Projekt lässt sich nicht öffnen.

## Aufbau

| Datei                                 | Was                                                                                                                                                                                |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `router.tsx`                          | Nur die Adressen: welche Seite hinter welcher steht und was vorher geladen wird                                                                                                    |
| `pages/`                              | Je Adresse eine Seite: Start, Rahmen, Übersicht, Projekt, Einsatz mit Raum, nicht gefunden                                                                                         |
| `frame/Frame.tsx`                     | `Frame`: Leiste, Griff, daneben die Seite. `AppPage`: Kopf und Hauptbereich einer Seite                                                                                            |
| `frame/Rail.tsx`                      | Die Leiste: Projekt, Übersicht, Einsätze, unten „Projekt und Datensatz“, „Handbuch“, die Version und „Zitieren“                                                                    |
| `frame/ProjectMenu.tsx`               | Das Projektmenü in der Leiste: zuletzt geöffnete Projekte, öffnen, neu; Fehler in einem Dialog                                                                                     |
| `frame/SessionHead.tsx`               | Kopf eines Einsatzes: Datum, Titel, Ort, Reiter der Räume, „Weiter zu …“                                                                                                           |
| `frame/PageHead.tsx`                  | Schlichter Kopf (Übersicht, Projekt) und `HeaderTools`: im Einsatz „N offen“, Rückgängig, Wiederholen, Suche, in der Übersicht der Hauptknopf (`action`), Hilfe                    |
| `ProjectExportButton.tsx`             | Hauptknopf der Übersicht „Alle Einsätze ausgeben…“ mit seinem Dialog aus `project`; hängt den Befehl an                                                                            |
| `openWork/OpenWorkButton.tsx`         | Knopf „N offen“ / „Nichts offen“ im Kopf eines Einsatzes vor Rückgängig, F6; öffnet die Liste „Offen“                                                                              |
| `openWork/OpenWorkSheet.tsx`          | Die Liste „Offen“: offene Aufgaben aller Räume in Gruppen, je mit Link an ihre Stelle, darunter die eigenen Notizen (nicht gezählt)                                                |
| `openWork/useOpenWork.ts`             | Sammelt die offenen Aufgaben der Räume (`RoomEntry.getOpenWorkGroups`) mit Ansicht und Ausgabestand des Einsatzes und zählt sie; `useOpenWorkCounts` zählt für alle Einsätze       |
| `History.tsx`                         | Rückgängig und Wiederholen: hängt die Befehle an und zeigt die Hinweise dazu                                                                                                       |
| `history.ts`                          | Welche Schritte sich mit einem Hinweis melden und wohin „Zeigen“ führt                                                                                                             |
| `search/Search.tsx`                   | Die Suche (Strg+K): Feld, Wahl „Dieser Einsatz / Alle Einsätze“ (auch mit Tab im Feld), Tasten                                                                                     |
| `search/SearchResults.tsx`            | Trefferliste je Einsatz und die Zeile, die das Ergebnis sagt                                                                                                                       |
| `search/search.ts`                    | Was sich finden lässt und was zu einer Anfrage passt (aus v0.5.0 übernommen)                                                                                                       |
| `search/searchQuery.ts`               | Uhrzeiten in der Anfrage; Wörter vergleichen und Treffer markieren steht in `platform` (`text.ts`)                                                                                 |
| `search/jumpTarget.ts`                | Eine Stelle in einem Einsatz als Teil der Adresse: Ort (Raum, bei der Zeitachse mit Aufgabe) und `?source=…&at=…`                                                                  |
| `useOpenRoomId.ts`                    | Welcher Raum offen ist, aus `$room` oder der eigenen Route der Zeitachse                                                                                                           |
| `search/useSeekToJumpTarget.ts`       | Die Stelle in der Adresse setzt den gemeinsamen Abspielstand dorthin, in jedem Raum (Suche, Feldkalender, „Zeigen“)                                                                |
| `frame/leaveFocusedField.ts`          | Verlässt vor einem Tastenkürzel, das die Seite wechselt (Übersicht, Raum), das Feld mit dem Fokus, damit Getipptes gespeichert wird; bleibt die Seite, bekommt es den Fokus zurück |
| `help/HelpMenu.tsx`                   | Das „?“ im Kopf: Handbuch, Alle Tasten, Prüfsummen einer Ausgabe prüfen, Feldspur zitieren (keine Sprachwahl)                                                                      |
| `help/Help.tsx`                       | Hängt die Hilfe-Befehle an und zeichnet den offenen Dialog (einmal im Rahmen)                                                                                                      |
| `help/KeySheet.tsx`                   | Blatt „Alle Tasten“ (F1), gelesen aus dem Befehlsregister                                                                                                                          |
| `help/Citation.tsx`                   | Dialog „Feldspur zitieren“                                                                                                                                                         |
| `help/CitationLookupNote.tsx`         | Hinweis unter dem Zitat: welche DOI es trägt, Nachschlagen der Versions-DOI bei Zenodo und was daraus wurde                                                                        |
| `help/CitationCopyButtons.tsx`        | „Zitat kopieren“, „BibTeX kopieren“ und „CITATION.cff zeigen“ (die Datei aus dem Repository, beim Bau eingesetzt)                                                                  |
| `help/useExportFolderCheckCommand.ts` | „Prüfsummen einer Ausgabe prüfen…“ im Hilfe-Menü und im Menü „Datei“; das Ergebnis zeigt `ExportFolderCheckOutcomeDialog` (`rooms/export`) in `help/Help.tsx`                      |
| `help/help.ts`                        | Adresse des Handbuchs je Raum, Ordnung der Befehle auf dem Tastenblatt                                                                                                             |
| `nativeMenu/menu.ts`                  | Das Anwendungsmenü (Menüleiste) aus den Befehlen, in der Sprache der Oberfläche                                                                                                    |
| `nativeMenu/NativeMenu.tsx`           | Schickt das Menü an den Hauptprozess und führt aus, was dort gewählt wird (einmal an der Wurzel)                                                                                   |
| `nativeMenu/nativeTexts.ts`           | Texte der Fenster des Systems (Dateidialoge, Frage beim Schließen), von `NativeMenu` geschickt                                                                                     |
| `WindowBackgroundColor.tsx`           | Schickt dem Hauptprozess den Grund der Seite als Farbe des Fensters dahinter, bei offener Großansicht den der Bühne, neu bei hell und dunkel (einmal an der Wurzel)                |
| `StrayDrop.tsx`                       | Dateien neben einer Ablagefläche: Zeiger „hier nicht“ und ein Hinweis, wo sie hingehören                                                                                           |
| `Messages.tsx`                        | Setzt die Meldungen (`ToastRegion`) einmal in die App, hängt die Sprungtaste daran und zeigt, wenn ein Projekt von außen (Doppelklick, Dock) nicht aufging                         |
| `frame/UnsavedChangesBand.tsx`        | Das Band „Nicht gespeichert“ zwischen Kopf und Hauptbereich jeder Seite: rot mit „Erneut versuchen“, grün mit „Wieder gespeichert.“                                                |
| `frame/useUnsavedChanges.ts`          | Hält im Rahmen die Änderungen, die die Projektdatei nicht annahm, schreibt die Sätze des Bands und sagt sie an                                                                     |
| `frame/unsavedChanges.ts`             | Dasselbe ohne React: welche Änderungen das Band hält und was „Erneut versuchen“ mit ihnen tut                                                                                      |
| `frame/place.ts`                      | Orte im Projekt, wo ein Projekt öffnet, und die gemerkte Breite der Leiste                                                                                                         |
| `frame/useReportedPlace.ts`           | Meldet jeden neuen Ort dem Hauptprozess, der ihn in „Zuletzt geöffnet“ behält                                                                                                      |
| `rooms.ts`                            | Die fünf Räume in ihrer Reihenfolge, mit Name, „Weiter zu …“ und ob die Arbeit eines Raums getan ist (dann ist „Weiter zu …“ der Hauptknopf)                                       |
| `commands.ts`                         | Die Befehle des Rahmens und `ALL_COMMANDS`, die Liste aller Befehlslisten                                                                                                          |
| `Devtools.tsx`                        | Nur im Entwicklungsbau: TanStack DevTools, Panels in `DevtoolsPanels.tsx`                                                                                                          |

## Regeln

- **`router.tsx` setzt nur zusammen.** Was eine Seite zeigt, steht in `pages/`. Eine Seite verbindet Kopf und
  Hauptbereich mit dem Inhalt aus `project` oder einem Raum; was über das Projekt selbst etwas sagt (etwa die Zeile
  „3 Einsätze · 14.09. bis 21.09.“), gehört nach `project`.
- **Die Reiter sind Links, keine ARIA-Reiterliste.** Jeder Raum hat eine eigene Adresse (die Zeitachse eine eigene
  Route mit ihren Aufgaben als Kindern, `getRoomAddress` in `rooms.ts` führt hin); `aria-current="page"`
  markiert den offenen. Der Strich darunter gleitet über Anker-Positionierung (`frame/SessionHead.module.css`).
- **Der Hauptbereich hält Platz für seinen Rollbalken frei** (`scrollbar-gutter`), auch wenn der Inhalt kurz ist: Ein
  Filter, der eine Liste kürzt, verschiebt nichts seitlich. Der Platz zählt zum Rand am Ende (`--page-end-padding`), so
  steht der Inhalt links und rechts gleich weit vom Rand. Räume, die die Höhe füllen und in eigenen Bereichen rollen
  (`doesContentFillHeight` in `rooms.ts`), halten keinen frei.
- **Ein Kopf je Seite trägt die `h1`.** Was im Hauptbereich steht, beginnt bei `h2`.
- **Die Werkzeuge im Kopf stehen überall in derselben Reihenfolge:** Rückgängig, Wiederholen, Suche, Hilfe
  (`HeaderTools`); ein Hauptknopf der Seite steht zwischen Suche und Hilfe. So wünschte es Zuri für den Kopf eines Einsatzes (Entwurf `zeitachse-uebernommen`); die Übersicht
  im Entwurf (`uebersicht`) zeigt die Suche vorn, aber Werkzeuge, die von Seite zu Seite die Plätze tauschen, findet
  die Hand nicht wieder. Deshalb gilt eine Reihenfolge für alle Seiten.
- **Der Ort je Projekt liegt im Hauptprozess** (`frame/useReportedPlace.ts`, `main/project/recent.ts`): Der Rahmen meldet jeden
  neuen Ort als Werte mit dem Pfad seines Projekts (`rememberPlace`; eine Meldung, die erst nach einem Wechsel des
  Projekts ankommt, verwirft der Hauptprozess), wenn eine Navigation angekommen ist, nicht bei jedem Zeichnen; der
  Hauptprozess behält ihn mit Name und Tag des Einsatzes am Eintrag in „Zuletzt geöffnet“. Zum Ort gehört nur, was in
  der Adresse steht: Ein Raum, der an einer Datei arbeitet (`labelWithFile` in `rooms.ts`, heute die Transkription),
  behält sie (`?source=`), ebenso den Tagebucheintrag, der dort abgetippt wird (`?diaryEntry=`); der Hauptprozess legt
  das Kürzel der Datei dazu, beim Eintrag das seines Scans („Transkription von V-02“, „Transkription von T-02“). Die
  Aufgabe der Zeitachse steht in der Adresse und darum auch im Ort und im Satz („Zeitachse · Tagebuch“,
  `taskPlaceLabels` in `rooms.ts`). `/` führt mit offenem Projekt dorthin zurück (`getStartPlace`), sonst zur
  Übersicht; die Startseite schreibt daraus „zuletzt: …“.
- **Projektwechsel:** `setProject` leert den Zwischenspeicher des alten Projekts, der Rahmen geht über `/` zum Ort des
  neuen. Bis dahin steht die Leiste allein.
- **Nicht gespeichert:** Nimmt die Projektdatei einen Schritt nicht an, weil das Laufwerk fehlt, sie schreibgeschützt,
  das Laufwerk voll oder sie gesperrt ist, meldet der Hauptprozess `core/db/save.changeNotSaved` mit Schritt, Datei und
  Grund (`packages/core/src/db/save-failure.ts`); SQLite hat den Schritt ganz zurückgerollt. Der Rahmen hält die
  gescheiterte Mutation selbst (`frame/unsavedChanges.ts`, über den `MutationCache`) und zeigt auf jeder Seite das Band
  (Entwurf `speichern-fehler`). „Erneut versuchen“ führt die gehaltenen Mutationen in ihrer Reihenfolge noch einmal aus,
  mit denselben Variablen und Rückrufen; lehnt die Datei eine erneut ab, bleiben sie und alle späteren stehen. Danach
  sagt das Band grün, was wieder gespeichert ist (Entwurf `speichern-wieder`), bis sein Kreuz es schließt oder die
  nächste Änderung scheitert. Eine kurze Meldung erscheint für dieselbe Sache nicht (`useErrorToast` lässt sie dem
  Band, `UnsavedChangesBandContext` aus `errors`); angesagt wird über `announce`. Das Band gehört zu einer
  Projektdatei: nach einem Wechsel ist es weg.
- **Fokus nach einem Ortswechsel:** Stand der Fokus in dem, was verschwunden ist, geht er auf den Hauptbereich.
  „Zum Inhalt springen“ ist der erste Halt der Tabulatortaste.
- **Tasten:** `Strg+1` bis `Strg+5` Räume, `Strg+0` Übersicht, `Strg+Umschalt+M` springt in die Meldungen (oder sagt,
  dass es keine gibt).

- **Rückgängig gilt fürs ganze Projekt.** Der Hauptprozess beschriftet die Schritte; die Knöpfe im Kopf nennen den
  Schritt im Tooltip. Nach jeder Änderung (jeder Mutation) wird der Stand des Verlaufs neu gefragt. Schritte, die eine
  frühere Nachfrage ersetzen (`history.ts`, `NOTIFY`), melden sich mit „Rückgängig“; nach Rückgängig sagt ein Hinweis,
  was zurückgenommen wurde, mit „Wiederholen“ und, wenn die Stelle im offenen Einsatz liegt, „Zeigen“. „Zeigen“ führt
  über die Adresse: `/session/<Einsatz>/<Raum>?source=<Quelle>&at=<ms>`, ein Tagebucheintrag
  `/session/<Einsatz>/timeline/diary?diaryEntry=<Eintrag>`, eine Scanseite (Seitenzählung, „kein Eintrag“, Drehen; Art
  `scanPage` des Ziels, kein Treffer der Suche)
  `/session/<Einsatz>/timeline/diary?scan=<Scan>&scanPageIndex=<Scanseite>` (`getRoomPlaceAddress` in `search/jumpTarget.ts`;
  das Ziel bestimmt `main/project/history-target.ts`). In Textfeldern bleibt `Strg+Z` beim Feld.

- **Die Suche** durchsucht, was in den Ansichten der Einsätze schon steht (Transkription, Notizen, Tagebuch, Quellen,
  Episoden), ohne Rücksicht auf Groß und Klein und Akzente; eine Uhrzeit findet alles aus dieser Minute. „Alle
  Einsätze“ lädt die Ansichten der übrigen Einsätze erst dann. Der Fokus bleibt im Feld (`combobox` mit
  `aria-activedescendant`), das Ergebnis wird als Status angesagt. Ein Treffer zeigt zwei Zeilen Text; steht die
  Fundstelle weiter hinten, beginnen sie kurz davor (`getTextFromSearchedPlace`). Enter führt an die Stelle im Raum, in dem man
  daran arbeitet (`search/jumpTarget.ts`), Alt+Enter in die Vorschau, dort an seine Uhrzeit.
  Ein Tagebucheintrag öffnet sich dabei in der Transkription, wo sein Text steht; „Zeigen“ nach Rückgängig führt
  weiter zur Zeitachse, wo Rahmen und Uhrzeit stehen. Im Raum „Transkription“ sind die gesuchten Worte am Ziel
  hervorgehoben (`toSearchMark` in `search/search.ts`).

- **Das Anwendungsmenü** speist sich aus demselben Register wie Knöpfe und Tasten (`nativeMenu/menu.ts`). Die Oberfläche schickt
  es fertig beschriftet an den Hauptprozess (`main/window/menu.ts`), neu bei jedem Wechsel der Sprache und immer, wenn ein
  Befehl zu gelten beginnt oder aufhört. Die Tasten zeigt das Menü nur an; gebunden sind sie im Fenster, das dem
  Tastaturlayout folgt (unter macOS bindet das System sie zusätzlich, dort sieht das Fenster die Taste zuerst). Ein
  neuer Befehl gehört auch in `nativeMenu/menu.ts`; ein Test prüft, dass keiner fehlt (bis auf die Reihe gleichartiger Tasten,
  `isOneOfKeySeries`). „Rückgängig“ und „Wiederholen“ wirken im Textfeld auf das Getippte.
- **Hilfe** ist überall dieselbe: drei Befehle (`HELP_COMMANDS`), die im Hilfe-Menü stehen und die `help/Help.tsx` anhängt, dazu
  „Prüfsummen einer Ausgabe prüfen…“ (`PROJECT_COMMANDS`). Das Hilfe-Menü gibt es nur mit offenem Projekt; der Befehl
  gilt über das Menü „Datei“ auch auf der Startseite, weil der geprüfte Ordner zu keinem Projekt gehören muss.
  „Alle Tasten“ liest das Befehlsregister (`ALL_COMMANDS`): im Raum zwei Spalten, links die Befehle des offenen Raums
  (Bereich `rooms/<id>`) und darunter die seiner Teile mit eigener Überschrift (`RoomEntry.keySheet`, die Aufgaben
  der Zeitachse, das Bearbeiten einer Zeile in der Transkription), rechts die für überall (`SHARED_APP_KEY_SHEET_ROWS` fasst Verwandtes in eine Zeile), der gelbe Hinweis zu
  Buchstabentasten und im Fuß der Satz zu Tab; was nicht angemeldet ist, steht nicht auf dem Blatt, außer der Zeile
  zu Esc und `keySheet.hint`. Ein Test hält fest, dass jede Taste eines Raums genau einmal vorkommt. „Spickblatt
  drucken“ kommt mit Stufe 10. Das Handbuch öffnet
  im Browser am Abschnitt des offenen Raums (`help/help.ts`). Hilfe, die zu einem Raum gehört (Zeichenerklärung, „Wie
  funktioniert das?“), bringt der Raum mit.

## Liste „Offen“

Ein Knopf im Kopf jedes Einsatzes (`OpenWorkButton`, F6, auch im Menü „Ansicht“) sagt, wie viel im Einsatz noch offen
ist, und öffnet die Liste dazu (`OpenWorkSheet`, ein `popover="auto"` am Knopf). Jeder Raum meldet seine offenen
Aufgaben selbst über `RoomEntry.getOpenWorkGroups(sessionView, context)` in `rooms.ts`; die Liste kennt keinen Raum.

- Eine offene Aufgabe (`OpenWorkItem` aus `platform`) hat einen Satz, eine Zahl und eine Handlung mit Adresse
  (`ToOptions`). Was im Satz fett steht, ist mit `<0>…</0>` markiert. Gruppen (`OpenWorkGroup`) tragen die Rubrik
  („Zeitachse · Uhren“).
- Gezählt wird `count` jeder offenen Aufgabe (`countOpenWork`). Ausgeben geht trotzdem: die Liste sperrt nichts.
- Ein Raum erfährt über `useSessionOpenWork()` (`platform`), wie viel je Raum offen ist, und kann die Liste öffnen:
  `RoomPage` setzt dafür `SessionOpenWorkProvider`. Die Ausgabe sagt damit, was auf der Zeitachse noch offen ist.
- Material meldet fehlende Originale, die Zeitachse Uhren ohne Abgleich, nicht eingeordnete Scanseiten und offene
  Entscheidungspunkte von „Zu entscheiden“, die Ausgabe eine letzte Ausgabe, die nicht mehr aktuell
  ist (`getExportStatusQuery`), nach derselben Regel wie Raum, Übersicht und „Alle Einsätze ausgeben“ (`isExportCurrent`).
- Darunter stehen die eigenen Notizen, die noch nicht erledigt sind; abhaken geht in der Liste, ein abgehakter Eintrag
  bleibt bis zum Schließen stehen. Sie zählen nicht mit („Mitschreiben und Abtippen zählt diese Liste nicht.“).
- Ist nichts offen, sagt der Knopf „Nichts offen“ mit Haken, und die Liste führt zur Ausgabe.
- Wer einem Link folgt, schließt die Liste.

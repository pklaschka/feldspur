# Raum „Material“

**Wofür:** Einsammeln, Geräte, Zeitbelege und Originale. Der Raum zeigt, was der Einsatz enthält, Gerät für Gerät.

**Nach außen** (`index.ts`): die Raum-Komponente `MaterialRoom`, die Befehle `MATERIAL_COMMANDS` (für die Liste
aller Befehle in `shell`) und `CollectingCard`, die Karte „Einsammeln läuft“ für die Leiste.

**Aufbau:**

| Datei                                                                                       | Aufgabe                                                                                                                                               |
| ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`                                                                                  | setzt zusammen: Filter, je Gerät eine Karte; folgt `?source=` aus Suche und „Zeigen“                                                                  |
| `model/filter.ts`; `Filters.tsx`                                                            | Filter als Chips über der Liste; `FILTERS` ist die Werteliste für `FilterId`                                                                          |
| `model/devices.ts`; `devices/`: `DeviceCard.tsx`, `DeviceTally.tsx`, `FoldLabel.tsx`        | ein Gerät mit Kopf und Tabelle; Gruppieren, Falten langer Fotoreihen, Stand der Uhr                                                                   |
| `devices/`: `DeviceMenu.tsx`, `DeviceName.tsx`                                              | Menü „⋯“ am Gerät; Umbenennen an Ort und Stelle                                                                                                       |
| `devices/`: `DevicePerson.tsx`, `DeviceClock.tsx`, `DeviceMerge.tsx`                        | die Dialoge des Menüs: Person, Zeitzone/UTC/Lesart, zusammenlegen                                                                                     |
| `devices/DeviceDate.tsx`                                                                    | Dialog „Datum der Geräteuhr war falsch“: alle Dateien des Geräts um ganze Tage                                                                        |
| `fileRows/FileRow.tsx`                                                                      | eine Datei: Kurzzeichen, Länge, Lage, Zeitbeleg, Zustand des Originals                                                                                |
| `fileDialogs/`: `FileDetails.tsx`, `fileLinks.ts`                                           | Dialog „Details“ einer Datei, unter „Ort“ mit „Im Finder zeigen“ (Name je nach System); womit sie verknüpft ist (Fortsetzung, Stapel, weitere Bilder) |
| `fileRows/`: `OriginalState.tsx`, `ConflictBadge.tsx`                                       | Zustand des Originals samt „Datei wählen…“; Marke des Widerspruchs. Beide in Zeile und Details                                                        |
| `fileRows/FileNameWithPicturePreview.tsx`                                                   | Dateiname eines Fotos oder Bildscans mit größerer Vorschau beim Überfahren und Fokus                                                                  |
| `collecting/`: `collect.ts`, `collectText.ts`                                               | Einsammeln starten, verfolgen, abbrechen (`useCollect`); die Sätze dazu                                                                               |
| `collecting/`: `DropZone.tsx`, `MaterialFormatsHelp.tsx`, `materialFormats.ts`; `Empty.tsx` | der ganze Raum nimmt abgelegte Dateien; Einladung im leeren Einsatz; „Welche Formate gehen?“ als kleines Blatt                                        |
| `collecting/`: `Collecting.tsx`, `ImportResultNotes.tsx`                                    | Fortschritt im Raum; was nach dem Einsammeln noch einen Blick braucht                                                                                 |
| `collecting/OtherDates.tsx`                                                                 | Frage nach dem Einsammeln: neue Dateien eines anderen Tages in einen eigenen Einsatz?                                                                 |
| `fileDialogs/`: `SessionMove.tsx`, `useSessionMoveMutation.ts`                              | Dialog „In anderen Einsatz legen“ (auch neuer Einsatz) und sein Aufruf                                                                                |
| `collecting/CollectingCard.tsx`                                                             | das laufende Einsammeln als Karte in der Leiste, in jedem Raum sichtbar                                                                               |
| `selection/`: `SelectionBar.tsx`, `RecordingChainButton.tsx`, `recordingChainText.ts`       | die Leiste über den gewählten Dateien; „Als Folgeaufnahmen markieren“ und „Nicht mehr als Folgeaufnahmen markieren“ samt Meldung                      |
| `file-check.ts`                                                                             | Originale prüfen und suchen (`useFileCheck`)                                                                                                          |
| `fileRows/relink.ts`                                                                        | eine Datei für ein Original wählen (`useRelink`)                                                                                                      |
| `RunningFileCheck.tsx`, `FileCheckNote.tsx`                                                 | Fortschritt beim Prüfen und Suchen; Hinweis zu fehlenden Originalen und Ergebnis                                                                      |
| `commands.ts`                                                                               | Befehle des Raums                                                                                                                                     |
| `store.ts`                                                                                  | was nicht zum Projekt gehört: gewählter Filter, aufgeklappte Geräte                                                                                   |
| `model/`                                                                                    | reine Rechnung und Typen: welche Aufgaben eine Datei hat (`fileTasks.ts`), welches Fenster gerade gefragt ist (`fileDialogRequest.ts`)                |

**Zustände** (Galerie, Gruppe `rooms/material`): Liste, gefiltert, Fotos aufgeklappt, Datei aus der Adresse markiert,
Details einer Datei (Aufnahme, ohne Uhrzeit, Tagebuchseite, Zeitbelege, eingetragene Uhrzeiten, kleinstes Fenster, Datum noch offen), leer, Einsammeln (sucht, liest), eingesammelt mit Hinweisen, eingesammelt mit Dateien eines anderen Tages,
abgebrochen; Vorschau eines Fotos am Dateinamen; Auswahl, zwei Aufnahmen als Folgeaufnahmen markieren und die Markierung aufheben, Ziehen (Beginn, über einem Gerät); Menü eines Geräts,
Umbenennen, Person zuordnen (mit und ohne Forschende), Zeitzone und Lesart der Zeitstempel, falsches Datum,
Zusammenlegen; Menü einer Datei (Foto, Aufnahme), Foto groß, anderes Gerät, Seite wählen, Fortsetzung wählen, in anderen
Einsatz legen; Originale fehlen und verändert, Prüfen läuft, alle da, Ergebnis einer Suche.

**Regeln im Raum:**

- Das laufende Einsammeln gehört dem Hauptprozess; er sagt den Stand an, `platform` legt ihn in den Zwischenspeicher
  von Query (`platform/README.md`, „Laufende Vorgänge“). Deshalb übersteht es den Wechsel von Raum und Einsatz.
  `useCollect` fragt nur an (eine gewöhnliche Mutation), setzt die Antwort ein und zeigt die Meldung. Es läuft
  höchstens ein Einsammeln zur selben Zeit.
- Der Hauptprozess liefert Werte (`placementBasisKind`, `file`, `conflict.state`), die Sätze dazu stehen hier (`PLACEMENT_BASIS_TEXT`,
  `FILE_STATE`).
- Ab fünf Fotos faltet ein Gerät seine Fotos weg, außer denen, die einen Blick brauchen (ohne Uhrzeit, Widerspruch,
  Original nicht am Platz). Ein Filter zeigt immer alle Treffer.
- Alle Tabellen haben dieselben Spaltenbreiten (`devices/DeviceCard.module.css`), damit das Auge über die Geräte hinweg lesen
  kann.

- Die Einträge im Menü eines Geräts sind keine Befehle: Ein Befehl wirkt auf das, was im Raum gewählt ist, und ein
  Gerät wird nie gewählt. Was sofort wirkt (Gerät aus dem Einsatz nehmen, Bestätigungen entfernen, Zeitbelege neu
  lesen), fragt nicht nach, sondern meldet sich mit „Rückgängig“.

- „Im Finder zeigen“ (Name je nach System) steht im Menü jeder Datei (`fileRows/FileMenu.tsx`, Eintrag aus `files`) und in ihren
  Details. Dort steht der Fehler im Dialog selbst, weil Meldungen warten, solange ein Dialog offen ist.
- „Groß ansehen“ im Menü eines Fotos, Scans oder Videos öffnet dieselbe große Ansicht wie auf der Zeitachse
  (`FilePictureLightbox` und `VideoLightbox` aus `session`); das Video spielt hier für sich (`MaterialVideoLightbox`).
  Ist genau eine solche Datei gewählt, tut die Taste F dasselbe (Befehl `openFileLightbox`, `fileDialogs/useOpenFileLightboxCommand.ts`); geht es mit der Auswahl nicht (mehrere Dateien, eine Tonaufnahme), sagt eine Meldung, warum. Fehlt das Original oder ist es nicht lesbar, geht die große Ansicht trotzdem auf, über F wie über das Menü, und sagt es selbst, mit „Erneut laden“ (und bei fehlendem Original „Originale suchen…“), wie in der Zeitachse. Ohne Auswahl tut F nichts. Die kleine Vorschau am Dateinamen bleibt für den schnellen Blick.
- Die Dialoge der Dateien zeichnet der Raum einmal (`FileDialogs`); welche Datei gemeint ist, steht im Store (`shownFileDialog`).
- Mehrere Dateien: Die Auswahl steht im Store (`chosen`, `anchor`); ein Bereich (Umschalt) reicht über die Dateien, wie
  sie gezeigt sind, deshalb gibt die Seite die Reihenfolge mit. Was mit allen geschieht, steht in der Leiste
  (`SelectionBar`) und läuft im Hauptprozess als ein Schritt (`moveSources`, `removeSources`, `setSourcesKind`).
  Ziehen auf ein Gerät ist dasselbe wie „Anderes Gerät“ in der Leiste; ohne Zeiger geht alles über die Leiste.
  Nach einem Schritt aus der Leiste ist sie weg, und der Fokus steht auf dem Kästchen der ersten betroffenen Datei, die
  noch in der Liste ist, sonst auf dem Hauptbereich (`fileRows/focusFirstFileRow.ts`).
  Esc hebt die Auswahl auf (Befehl `chooseNone`), solange kein Dialog und kein Menü darüber liegt.
- Mehrere Aufnahmen verkettet die Leiste auf einmal („Als Folgeaufnahmen markieren“, `model/recordingChain.ts`): ab zwei
  Aufnahmen einer Art von einem Gerät setzt danach jede die davor fort (Folgeaufnahmen). Die Reihenfolge kommt aus den
  Anfangszeiten, wenn die Geräteuhr sie für jede zeigt oder jede eine Lage hat, die nicht von der Aufnahme davor kommt,
  sonst aus den Nummern der Dateinamen; die Meldung nennt sie. Was schon mit anderen verknüpft war, bleibt es: Die erste behält die Aufnahme davor, eine nicht gewählte
  danach setzt jetzt die letzte fort. Sind die gewählten schon eine Kette, steht dort „Nicht mehr als Folgeaufnahmen markieren“. Die Dateien
  ohne Gerät bekommen den Knopf nicht, sie können von verschiedenen stammen. Von selbst verknüpft Feldspur beim
  Einsammeln nur GoPro-Kapitel, nur neue und nur, wo die Namen eindeutig sind: Was jemand gelöst hat, bleibt gelöst. Die Meldung nach dem Einsammeln
  sagt es (#410).
- Während die Auswahl gezogen wird, zeigt jedes Gerät nur seine ersten drei Dateien und darunter „noch 4 Videos“
  (`splitFilesAtFold` in `model/devices.ts`), auch ein Gerät, aus dem gezogen wird, und die Gruppe „Ohne Gerät“ (#446).
  So liegt jedes Gerät in Reichweite des Zeigers, und man sieht trotzdem, was darin steckt; ein Gerät mit höchstens
  drei Dateien bleibt, wie es ist. Beim Einklappen rollt die Liste so, dass das Gerät, aus dem gezogen wird, unter dem
  Zeiger bleibt; am Anfang und Ende der Liste geht das nicht immer. Darum nimmt ein Gerät erst etwas an, wenn der
  Zeiger sich vom Anfang des Ziehens entfernt hat (`canDropYet`), sonst legte sofortiges Loslassen die
  Dateien zum falschen.
  Endet das Ziehen (abgelegt oder abgebrochen), klappen sie wieder auf. Die eingeklappten Zeilen bleiben dabei im
  Dokument (`inert`, `data-folded-away`), die Liste schneidet sie ab: Eine gezogene Zeile, die verschwände, bekäme ihr
  `dragend` nie; kommt es trotzdem nicht, beendet die nächste Zeigerbewegung das Ziehen
  (`useEndLostDrag`). Danach steht die Liste wieder da, wo sie beim Losziehen stand (`drag.ts`). Die Höhe
  läuft bis zu der gemessenen der sichtbaren Zeilen (`--folded-height`, `devices/DeviceCard.module.css`).
- Der Hinweis nach dem Einsammeln nennt nur Dateien, denen jetzt noch etwas fehlt (`getOpenWarnings` in
  `collecting/collectText.ts`): Bekommt die letzte ihre Uhrzeit oder wird Kontext, verschwindet er von selbst.
- Die Filter nach Art tragen das Zeichen der Art und einen sanften Grund in ihrer Farbe, wie die Karten der Geräte
  darunter; bei den Filtern nach einem Zustand ist auch die Schrift farbig. Vom Raumgrund hebt sie ihr Rand ab
  (`ui/fields/FilterChips.module.css`), denn die sanften Gründe sind fast so hell wie er.
- Zu den Details einer Datei führen zwei Wege: ihr Kurzzeichen (ein Knopf, der die Datei nicht auswählt) und „Details…“
  im Menü. Ein Klick in die übrige Zeile wählt weiterhin aus. Was nicht bekannt ist, bekommt keine Zeile; nur Datum
  und Uhrzeit stehen immer da, auch wenn sie fehlen, samt „Uhrzeit eintragen…“.
- Der Dateiname eines Fotos oder Bildscans zeigt das Bild größer, solange der Zeiger darauf ruht oder die Tastatur auf
  dem Auswahlkästchen der Zeile steht (`interestfor` und `popover="hint"` wie `Tooltip`). Esc schließt erst die Vorschau (`OWN_ESCAPE_PROPS`), das
  nächste hebt die Auswahl auf. Geladen wird das Bild erst, wenn die Vorschau aufgeht; fehlt das Original, gibt es
  keine. Der Name ist kein eigener Halt für Tab, denn wählen kann man mit dem Kästchen. Ein Druck auf den Namen wählt die Datei wie ein Klick in die Zeile. PDF-Scans und Videos haben
  keine Vorschau hier, nur „Groß ansehen“.
- Eine Datei, die neu in der Liste steht (nach dem Einsammeln, nach „Rückgängig“), rollt in den Blick
  (`useScrollToNewFile`); beim Öffnen des Raums und beim Wechsel des Einsatzes bewegt sich nichts.
- „Uhrzeit eintragen“ (`TimeEntry` aus dem Modul `files`, weil die Zeitachse denselben Dialog zeigt; von dort
  kommt auch `useSessionChangeMutation`) fragt Uhrzeit, Herkunft und Genauigkeit ab; die Genauigkeit folgt der Herkunft,
  bis jemand sie wählt. Eine Datei ohne Uhrzeit bietet den Dialog und „Als Kontext führen“ gleich in ihrer Zeile an
  (`UntimedLinks`). Schon eingetragene Uhrzeiten stehen im Dialog und in „Details…“ mit „Löschen“. Sekundengenaue Zeiten kommen über Anker und Marken auf der Zeitachse, nicht von Hand.
  Je Zeile drei Dialoge wären bei mehreren hundert Dateien zu viel. Die Dialoge der Geräte hängen am Gerät.
- Ein Menü hat keine Untermenüs (`ui/README.md`): Was eine Auswahl braucht (Zielgerät, Seite, Aufnahme davor), ist ein
  Dialog mit Auswahlknöpfen (`ChoiceDialog`).
- Den Lauf beim Prüfen und Suchen der Originale führt wie beim Einsammeln der Hauptprozess (Form D;
  `platform/file-check.ts` spiegelt ihn), er übersteht also den Wechsel des Raums. Gründe, warum eine Datei nicht das Original ist, kommen als Werte
  (`Mismatch`); den Satz schreibt `getMismatchText` aus `errors`.

Feinheiten der alten Oberfläche: `docs/redesign/bestandsliste.md`.

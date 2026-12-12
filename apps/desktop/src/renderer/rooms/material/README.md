# Raum „Material“

**Wofür:** Einsammeln, Geräte, Zeitbelege und Originale. Der Raum zeigt, was der Einsatz enthält, Gerät für Gerät.

**Nach außen** (`index.ts`): die Raum-Komponente `MaterialRoom`, die Befehle `MATERIAL_COMMANDS` (für die Liste
aller Befehle in `shell`) und `CollectingCard`, die Karte „Einsammeln läuft“ für die Leiste.

**Aufbau:**

| Datei                                                    | Aufgabe                                                                               |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| `Room.tsx`                                               | setzt zusammen: Filter, je Gerät eine Karte; folgt `?source=` aus Suche und „Zeigen“  |
| `Filters.tsx`, `filter.ts`                               | Filter über der Liste; `FILTERS` ist die Werteliste, aus der `FilterId` entsteht      |
| `DeviceCard.tsx`, `devices.ts`                           | ein Gerät mit Kopf und Tabelle; Gruppieren, Falten langer Fotoreihen, Stand der Uhr   |
| `DeviceClockBadge.tsx`                                   | was der Kopf über die Uhr eines Geräts sagt                                           |
| `DeviceMenu.tsx`, `DeviceName.tsx`                       | Menü „⋯“ am Gerät; Umbenennen an Ort und Stelle                                       |
| `DevicePerson.tsx`, `DeviceClock.tsx`, `DeviceMerge.tsx` | die Dialoge des Menüs: Person, Zeitzone/UTC/Lesart, zusammenlegen                     |
| `DeviceDate.tsx`                                         | Dialog „Datum der Geräteuhr war falsch“: alle Dateien des Geräts um ganze Tage        |
| `useSessionChange.ts`                                    | eine Mutation für alle Änderungen an einem Gerät; die Antwort ist die neue Sicht      |
| `FileRow.tsx`                                            | eine Datei: Kurzzeichen, Länge, Lage, Zeitbeleg, Zustand des Originals                |
| `kinds.ts`                                               | Zählwort je Art von Datei (das Symbol steht in `platform`)                            |
| `collect.ts`, `collectText.ts`                           | Einsammeln starten, verfolgen, abbrechen (`useCollect`); die Sätze dazu               |
| `DropZone.tsx`, `Empty.tsx`                              | der ganze Raum nimmt abgelegte Dateien; Einladung im leeren Einsatz                   |
| `Collecting.tsx`, `Collected.tsx`                        | Fortschritt im Raum; was nach dem Einsammeln noch einen Blick braucht                 |
| `OtherDays.tsx`                                          | Frage nach dem Einsammeln: neue Dateien eines anderen Tages in einen eigenen Einsatz? |
| `SessionMove.tsx`, `useSessionMove.ts`                   | Dialog „In anderen Einsatz legen“ (auch neuer Einsatz) und sein Aufruf                |
| `CollectingCard.tsx`                                     | das laufende Einsammeln als Karte in der Leiste, in jedem Raum sichtbar               |
| `file-check.ts`                                          | Originale prüfen und suchen (`useFileCheck`)                                          |
| `relink.ts`                                              | eine Datei für ein Original wählen (`useRelink`)                                      |
| `RunningFileCheck.tsx`, `FileCheckNote.tsx`              | Fortschritt beim Prüfen und Suchen; Hinweis zu fehlenden Originalen und Ergebnis      |
| `commands.ts`                                            | Befehle des Raums                                                                     |
| `store.ts`                                               | was nicht zum Projekt gehört: gewählter Filter, aufgeklappte Geräte                   |

**Zustände** (Galerie, Gruppe `rooms/material`): Liste, gefiltert, Fotos aufgeklappt, Datei aus der Adresse markiert,
leer, Einsammeln (sucht, liest), eingesammelt mit Hinweisen, eingesammelt mit Dateien eines anderen Tages,
abgebrochen; Menü eines Geräts, Umbenennen, Person
zuordnen (mit und ohne Forschende), Zeitzone und Lesart der Zeitstempel, falsches Datum, Zusammenlegen; Menü einer Datei (Foto, Aufnahme), anderes Gerät, Seite
wählen, Fortsetzung wählen, in anderen Einsatz legen; Originale fehlen und verändert, Prüfen läuft, alle da,
Ergebnis einer Suche.

**Regeln im Raum:**

- Das laufende Einsammeln gehört dem Hauptprozess; er sagt den Stand an, `platform` legt ihn in den Zwischenspeicher
  von Query (`platform/README.md`, „Laufende Vorgänge“). Deshalb übersteht es den Wechsel von Raum und Einsatz.
  `useCollect` fragt nur an (eine gewöhnliche Mutation), setzt die Antwort ein und zeigt die Meldung. Es läuft
  höchstens ein Einsammeln zur selben Zeit.
- Der Hauptprozess liefert Werte (`basisKind`, `file`, `conflict.state`), die Sätze dazu stehen hier (`BASIS_TEXT`,
  `FILE_STATE`).
- Ab fünf Fotos faltet ein Gerät seine Fotos weg, außer denen, die einen Blick brauchen (ohne Uhrzeit, Widerspruch,
  Original nicht am Platz). Ein Filter zeigt immer alle Treffer.
- Alle Tabellen haben dieselben Spaltenbreiten (`DeviceCard.module.css`), damit das Auge über die Geräte hinweg lesen
  kann.

- Die Einträge im Menü eines Geräts sind keine Befehle: Ein Befehl wirkt auf das, was im Raum gewählt ist, und ein
  Gerät wird nie gewählt. Was sofort wirkt (Gerät aus dem Einsatz nehmen, Bestätigungen entfernen, Zeitbelege neu
  lesen), fragt nicht nach, sondern meldet sich mit „Rückgängig“.

- Die Dialoge der Dateien zeichnet der Raum einmal (`FileDialogs`); welche Datei gemeint ist, steht im Store (`shownFileDialog`).
- Mehrere Dateien: Die Auswahl steht im Store (`chosen`, `anchor`); ein Bereich (Umschalt) reicht über die Dateien, wie
  sie gezeigt sind, deshalb gibt die Seite die Reihenfolge mit. Was mit allen geschieht, steht in der Leiste
  (`SelectionBar`) und läuft im Hauptprozess als ein Schritt (`moveSources`, `removeSources`, `setSourcesKind`).
  Ziehen auf ein Gerät ist dasselbe wie „Anderes Gerät“ in der Leiste; ohne Zeiger geht alles über die Leiste.
  Esc hebt die Auswahl auf (Befehl `chooseNone`), solange kein Dialog und kein Menü darüber liegt.
- Eine Datei, die neu in der Liste steht (nach dem Einsammeln, nach „Rückgängig“), rollt in den Blick
  (`useScrollToNewFile`); beim Öffnen des Raums und beim Wechsel des Einsatzes bewegt sich nichts.
- „Uhrzeit eintragen“ (`TimeEntry`) fragt Uhrzeit, Herkunft und Genauigkeit ab; die Genauigkeit folgt der Herkunft,
  bis jemand sie wählt. Eine Datei ohne Uhrzeit bietet den Dialog und „Als Kontext führen“ gleich in ihrer Zeile an
  (`UntimedLinks`). Sekundengenaue Zeiten kommen über Anker und Marken auf der Zeitachse, nicht von Hand.
  Je Zeile drei Dialoge wären bei mehreren hundert Dateien zu viel. Die Dialoge der Geräte hängen am Gerät.
- Ein Menü hat keine Untermenüs (`ui/README.md`): Was eine Auswahl braucht (Zielgerät, Seite, Aufnahme davor), ist ein
  Dialog mit Auswahlknöpfen (`ChoiceDialog`).
- Den Lauf beim Prüfen und Suchen der Originale führt wie beim Einsammeln der Hauptprozess (Form D;
  `platform/file-check.ts` spiegelt ihn), er übersteht also den Wechsel des Raums. Gründe, warum eine Datei nicht das Original ist, kommen als Werte
  (`Mismatch`); den Satz schreibt `getMismatchText` aus `errors`.

Feinheiten der alten Oberfläche: `docs/redesign/bestandsliste.md`.

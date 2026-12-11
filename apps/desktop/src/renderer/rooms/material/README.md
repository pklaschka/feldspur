# Raum „Material“

**Wofür:** Einsammeln, Geräte, Zeitbelege und Originale. Der Raum zeigt, was der Einsatz enthält, Gerät für Gerät.

**Nach außen** (`index.ts`): die Raum-Komponente `MaterialRoom`, die Befehle `MATERIAL_COMMANDS` (für die Liste
aller Befehle in `shell`) und `CollectingCard`, die Karte „Einsammeln läuft“ für die Leiste.

**Aufbau:**

| Datei                                                    | Aufgabe                                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `Room.tsx`                                               | setzt zusammen: Filter, je Gerät eine Karte; folgt `?source=` aus Suche und „Zeigen“ |
| `Filters.tsx`, `filter.ts`                               | Filter über der Liste; `FILTERS` ist die Werteliste, aus der `FilterId` entsteht     |
| `DeviceCard.tsx`, `devices.ts`                           | ein Gerät mit Kopf und Tabelle; Gruppieren, Falten langer Fotoreihen, Stand der Uhr  |
| `ClockBadge.tsx`                                         | was der Kopf über die Uhr eines Geräts sagt                                          |
| `DeviceMenu.tsx`, `DeviceName.tsx`                       | Menü „⋯“ am Gerät; Umbenennen an Ort und Stelle                                      |
| `DevicePerson.tsx`, `DeviceClock.tsx`, `DeviceMerge.tsx` | die Dialoge des Menüs: Person, Zeitzone und UTC, zusammenlegen                       |
| `useSessionChange.ts`                                    | eine Mutation für alle Änderungen an einem Gerät; die Antwort ist die neue Sicht     |
| `FileRow.tsx`                                            | eine Datei: Kurzzeichen, Länge, Lage, Zeitbeleg, Zustand des Originals               |
| `kinds.ts`                                               | Zählwort je Art von Datei (das Symbol steht in `platform`)                           |
| `collect.ts`, `collectText.ts`                           | Einsammeln starten, verfolgen, abbrechen (`useCollect`); die Sätze dazu              |
| `DropZone.tsx`, `Empty.tsx`                              | der ganze Raum nimmt abgelegte Dateien; Einladung im leeren Einsatz                  |
| `Collecting.tsx`, `Collected.tsx`                        | Fortschritt im Raum; was nach dem Einsammeln noch einen Blick braucht                |
| `CollectingCard.tsx`                                     | das laufende Einsammeln als Karte in der Leiste, in jedem Raum sichtbar              |
| `originals.ts`                                           | Originale prüfen und suchen (`useOriginals`), eine Datei wählen (`useRelink`)        |
| `OriginalsRunning.tsx`, `OriginalsNote.tsx`              | Fortschritt beim Prüfen und Suchen; Hinweis zu fehlenden Originalen und Ergebnis     |
| `commands.ts`                                            | Befehle des Raums                                                                    |
| `store.ts`                                               | was nicht zum Projekt gehört: gewählter Filter, aufgeklappte Geräte                  |

**Zustände** (Galerie, Gruppe `rooms/material`): Liste, gefiltert, Fotos aufgeklappt, Datei aus der Adresse markiert,
leer, Einsammeln (sucht, liest), eingesammelt mit Hinweisen, abgebrochen; Menü eines Geräts, Umbenennen, Person
zuordnen (mit und ohne Forschende), Zeitzone, Zusammenlegen; Menü einer Datei (Foto, Aufnahme), anderes Gerät, Seite
wählen, Fortsetzung wählen; Originale fehlen und verändert, Prüfen läuft, alle da, Ergebnis einer Suche.

**Regeln im Raum:**

- Das laufende Einsammeln liegt im Zwischenspeicher von Query (`platform/collecting.ts`), nicht im Raum: Es
  übersteht den Wechsel von Raum und Einsatz. Die Mutation und alles, was sie in den Zwischenspeicher schreibt, steht
  dort (`collectMutation`); `useCollect` startet sie, bricht ab und zeigt am Ende die Meldung. Es läuft höchstens ein
  Einsammeln zur selben Zeit.
- Der Hauptprozess liefert Werte (`basisKind`, `file`, `conflict.state`), die Sätze dazu stehen hier (`BASIS_TEXT`,
  `FILE_STATE`).
- Ab fünf Fotos faltet ein Gerät seine Fotos weg, außer denen, die einen Blick brauchen (ohne Uhrzeit, Widerspruch,
  Original nicht am Platz). Ein Filter zeigt immer alle Treffer.
- Alle Tabellen haben dieselben Spaltenbreiten (`DeviceCard.module.css`), damit das Auge über die Geräte hinweg lesen
  kann.

- Die Einträge im Menü eines Geräts sind keine Befehle: Ein Befehl wirkt auf das, was im Raum gewählt ist, und ein
  Gerät wird nie gewählt. Was sofort wirkt (Gerät aus dem Einsatz nehmen, Bestätigungen entfernen, Zeitbelege neu
  lesen), fragt nicht nach, sondern meldet sich mit „Rückgängig“.

- Die Dialoge der Dateien zeichnet der Raum einmal (`FileDesks`); welche Datei gemeint ist, steht im Store (`desk`).
  Je Zeile drei Dialoge wären bei mehreren hundert Dateien zu viel. Die Dialoge der Geräte hängen am Gerät.
- Ein Menü hat keine Untermenüs (`ui/README.md`): Was eine Auswahl braucht (Zielgerät, Seite, Aufnahme davor), ist ein
  Dialog mit Auswahlknöpfen (`ChoiceDialog`).

- Prüfen und Suchen der Originale liegen wie das Einsammeln im Zwischenspeicher von Query (`platform/originals.ts`)
  und überstehen den Wechsel des Raums. Gründe, warum eine Datei nicht das Original ist, kommen als Werte
  (`Mismatch`); den Satz schreibt `mismatchText` aus `errors`.

**Noch offen in Stufe 3 (#251):** Uhrzeit eintragen, Mehrfachauswahl, „Datum der Geräteuhr war falsch“. Feinheiten der alten Oberfläche: `docs/redesign/bestandsliste.md`.

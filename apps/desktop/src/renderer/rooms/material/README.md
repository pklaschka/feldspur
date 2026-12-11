# Raum „Material“

**Wofür:** Einsammeln, Geräte, Zeitbelege und Originale. Der Raum zeigt, was der Einsatz enthält, Gerät für Gerät.

**Nach außen** (`index.ts`): die Raum-Komponente `MaterialRoom`, die Befehle `MATERIAL_COMMANDS` (für die Liste
aller Befehle in `shell`) und `CollectingCard`, die Karte „Einsammeln läuft“ für die Leiste.

**Aufbau:**

| Datei                             | Aufgabe                                                                              |
| --------------------------------- | ------------------------------------------------------------------------------------ |
| `Room.tsx`                        | setzt zusammen: Filter, je Gerät eine Karte; folgt `?source=` aus Suche und „Zeigen“ |
| `Filters.tsx`, `filter.ts`        | Filter über der Liste; `FILTERS` ist die Werteliste, aus der `FilterId` entsteht     |
| `DeviceCard.tsx`, `devices.ts`    | ein Gerät mit Kopf und Tabelle; Gruppieren, Falten langer Fotoreihen, Stand der Uhr  |
| `ClockBadge.tsx`                  | was der Kopf über die Uhr eines Geräts sagt                                          |
| `FileRow.tsx`                     | eine Datei: Kurzzeichen, Länge, Lage, Zeitbeleg, Zustand des Originals               |
| `kinds.ts`                        | Symbol und Zählwort je Art von Datei                                                 |
| `collect.ts`, `collectText.ts`    | Einsammeln starten, verfolgen, abbrechen (`useCollect`); die Sätze dazu              |
| `DropZone.tsx`, `Empty.tsx`       | der ganze Raum nimmt abgelegte Dateien; Einladung im leeren Einsatz                  |
| `Collecting.tsx`, `Collected.tsx` | Fortschritt im Raum; was nach dem Einsammeln noch einen Blick braucht                |
| `CollectingCard.tsx`              | das laufende Einsammeln als Karte in der Leiste, in jedem Raum sichtbar              |
| `commands.ts`                     | Befehle des Raums                                                                    |
| `store.ts`                        | was nicht zum Projekt gehört: gewählter Filter, aufgeklappte Geräte                  |

**Zustände** (Galerie, Gruppe `rooms/material`): Liste, gefiltert, Fotos aufgeklappt, Datei aus der Adresse markiert,
leer, Einsammeln (sucht, liest), eingesammelt mit Hinweisen, abgebrochen.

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

**Noch offen in Stufe 3 (#251):** Menüs an Gerät und Datei, Originale suchen und neu zuordnen,
Mehrfachauswahl. Feinheiten der alten Oberfläche: `docs/redesign/bestandsliste.md`.

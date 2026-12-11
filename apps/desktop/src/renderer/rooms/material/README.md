# Raum „Material“

**Wofür:** Einsammeln, Geräte, Zeitbelege und Originale. Der Raum zeigt, was der Einsatz enthält, Gerät für Gerät.

**Nach außen** (`index.ts`): die Raum-Komponente `MaterialRoom`. Befehle und offene Punkte kommen mit den Menüs dazu.

**Aufbau:**

| Datei                          | Aufgabe                                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------ |
| `Room.tsx`                     | setzt zusammen: Filter, je Gerät eine Karte; folgt `?source=` aus Suche und „Zeigen“ |
| `Filters.tsx`, `filter.ts`     | Filter über der Liste; `FILTERS` ist die Werteliste, aus der `FilterId` entsteht     |
| `DeviceCard.tsx`, `devices.ts` | ein Gerät mit Kopf und Tabelle; Gruppieren, Falten langer Fotoreihen, Stand der Uhr  |
| `ClockBadge.tsx`               | was der Kopf über die Uhr eines Geräts sagt                                          |
| `FileRow.tsx`                  | eine Datei: Kurzzeichen, Länge, Lage, Zeitbeleg, Zustand des Originals               |
| `kinds.ts`                     | Symbol und Zählwort je Art von Datei                                                 |
| `store.ts`                     | was nicht zum Projekt gehört: gewählter Filter, aufgeklappte Geräte                  |

**Zustände** (Galerie, Gruppe `rooms/material`): Liste, gefiltert, Fotos aufgeklappt, Datei aus der Adresse markiert,
leer.

**Regeln im Raum:**

- Der Hauptprozess liefert Werte (`basisKind`, `file`, `conflict.state`), die Sätze dazu stehen hier (`BASIS_TEXT`,
  `FILE_STATE`).
- Ab fünf Fotos faltet ein Gerät seine Fotos weg, außer denen, die einen Blick brauchen (ohne Uhrzeit, Widerspruch,
  Original nicht am Platz). Ein Filter zeigt immer alle Treffer.
- Alle Tabellen haben dieselben Spaltenbreiten (`DeviceCard.module.css`), damit das Auge über die Geräte hinweg lesen
  kann.

**Noch offen in Stufe 3 (#251):** Einsammeln, Menüs an Gerät und Datei, Originale suchen und neu zuordnen,
Mehrfachauswahl. Feinheiten der alten Oberfläche: `docs/redesign/bestandsliste.md`.

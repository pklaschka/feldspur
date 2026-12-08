# Modul `shell`

**Wofür:** Der Rahmen der App. Hält den Router (der Ort als Adresse), die Leiste links, den Kopf mit den Reitern der
fünf Räume und setzt Räume und Projekt zusammen. Nur dieses Modul kennt alle anderen.

**Nach außen** (`index.ts`): `App`, die Wurzel der Oberfläche.

**Zustände:** Start (`/`), Übersicht (`/overview`), Projekt und Datensatz (`/project`), Raum eines Einsatzes
(`/session/<Einsatz>/<Raum>`), lädt, Fehler, nicht gefunden, anderes Projekt lässt sich nicht öffnen.

## Aufbau

| Datei             | Was                                                                                            |
| ----------------- | ---------------------------------------------------------------------------------------------- |
| `router.tsx`      | Die Adressen und was hinter ihnen steht. Lädt das Projekt, bevor gezeichnet wird               |
| `Frame.tsx`       | `Frame`: Leiste, Griff, daneben die Seite. `Page`: Kopf und Hauptbereich einer Seite           |
| `Rail.tsx`        | Die Leiste: Projekt, Übersicht, Einsätze, unten „Projekt und Datensatz“ und die Version        |
| `ProjectMenu.tsx` | Das Projektmenü in der Leiste: zuletzt geöffnete Projekte, öffnen, neu; Fehler in einem Dialog |
| `SessionHead.tsx` | Kopf eines Einsatzes: Datum, Titel, Ort, Reiter der Räume, „Weiter zu …“                       |
| `PageHead.tsx`    | Schlichter Kopf (Übersicht, Projekt) und `HeadTools`: Rückgängig, Wiederholen, Hilfe           |
| `HelpMenu.tsx`    | Das Menü hinter „?“; bisher die Sprache                                                        |
| `Messages.tsx`    | Setzt die Meldungen (`ToastRegion`) einmal in die App und hängt die Sprungtaste daran          |
| `place.ts`        | Was sich der Rahmen auf diesem Rechner merkt: den Ort je Projekt und die Breite der Leiste     |
| `rooms.ts`        | Die fünf Räume in ihrer Reihenfolge, mit Name und „Weiter zu …“                                |
| `commands.ts`     | Die Befehle des Rahmens und `ALL_COMMANDS`, die Liste aller Befehlslisten                      |

## Regeln

- **Die Reiter sind Links, keine ARIA-Reiterliste.** Jeder Raum hat eine eigene Adresse; `aria-current="page"`
  markiert den offenen. Der Strich darunter gleitet über Anker-Positionierung (`shell.css`).
- **Ein Kopf je Seite trägt die `h1`.** Was im Hauptbereich steht, beginnt bei `h2`.
- **Der Rahmen merkt sich den Ort je Projekt** (`place.ts`). `/` führt mit offenem Projekt dorthin zurück, sonst zur
  Übersicht. Gemerkt wird, wenn eine Navigation angekommen ist, nicht bei jedem Zeichnen.
- **Projektwechsel:** `setProject` leert den Zwischenspeicher des alten Projekts, der Rahmen geht über `/` zum Ort des
  neuen. Bis dahin steht die Leiste allein.
- **Fokus nach einem Ortswechsel:** Stand der Fokus in dem, was verschwunden ist, geht er auf den Hauptbereich.
  „Zum Inhalt springen“ ist der erste Halt der Tabulatortaste.
- **Tasten:** `Strg+1` bis `Strg+5` Räume, `Strg+0` Übersicht, `Strg+Umschalt+M` springt in die Meldungen (oder sagt,
  dass es keine gibt).

Rückgängig, Suche, Hilfe-Menü, Alle Tasten und Hinweise folgen in den nächsten PRs der Stufe 2 (#251).

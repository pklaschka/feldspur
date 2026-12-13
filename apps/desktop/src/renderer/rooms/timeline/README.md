# Raum „Zeitachse“

**Wofür:** alles, was ein Einsatz hält, auf einer Achse der Zeit sehen, die Uhren der Geräte abgleichen, später das
Tagebuch einordnen und Widersprüche entscheiden. Vorlage ist der Entwurf (`docs/redesign/entwurf`, Bildschirme
`zeitachse…`).

**Nach außen** (`index.ts`): die Raum-Komponente `TimelineRoom`. Befehle und offene Punkte kommen mit den nächsten
Schritten der Stufe 4 dazu.

## Aufbau

| Datei                                                                        | Was sie tut                                                                                                     |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`                                                                   | liest die Ansicht des Einsatzes, legt die Steuerung der Achse an, setzt Tagesleiste, Leiste und Spuren zusammen |
| `axis.ts`                                                                    | reine Rechnung: Zeitraum der Achse, Anteile, Zoom, Schritte des Lineals                                         |
| `tracks.ts`                                                                  | reine Rechnung: welche Datei auf welcher Spur liegt, wohin die Pfeiltasten führen                               |
| `axisView.ts`                                                                | Steuerung von Zoom und Rollen außerhalb von React                                                               |
| `DayStrip.tsx`                                                               | Tagesleiste: der ganze Einsatz in einer Zeile, der Rahmen ist der Rollbalken der Spuren                         |
| `Toolbar.tsx`                                                                | Leiste über der Achse (bisher: Zoom)                                                                            |
| `TrackList.tsx`, `TrackRow.tsx`, `LaneItemButton.tsx`, `DeviceClockLine.tsx` | Lineal, Spur je Gerät mit Kopf „Gerät und Uhr“, was auf der Spur liegt                                          |
| `EmptyTimelineMessage.tsx`                                                   | was der Raum sagt, solange nichts auf der Achse liegt, mit Weg ins Material                                     |
| `store.ts`                                                                   | was der Raum sich merkt: Zoom und Rollstand beim Verlassen                                                      |

## Die Achse ist HTML

Aufnahmen, Fotos und Tagebucheinträge sind Knöpfe mit Namen und Tastatur, keine Zeichnung auf einem Canvas (nur
Wellenformen und Hüllkurven werden gemalt). Jedes Ding liegt an seinem **Anteil** der Achse (`--start`, `--length` in
Prozent). Der Zoom ist **eine** CSS-Variable (`--axis-width`) am rollenden Element; `axisView.ts` schreibt sie, der
Browser rückt alles nach. React zeichnet beim Zoomen nur das Lineal neu, und nur, wenn sich dessen Schritt ändert.
Tagesleiste und Zoom-Regler hören der Steuerung zu und schreiben in ihr eigenes Element.

`--axis-width` ist als nicht vererbend angemeldet (`@property` in `TrackList.module.css`) und wird nur dort gelesen, wo
sie gesetzt ist. Gemessen mit 708 Dateien (479 Videos, 200 Fotos, 29 Tonaufnahmen): ein Zoomschritt kostet so rund
6 ms Layout statt 38 ms, weil der Browser sonst den Stil jedes Dings neu ausrechnet. Wer eine weitere Variable
braucht, die sich bei jedem Zoomschritt ändert, meldet sie genauso an.

**Zustände:** Die Auswahl steht in der Adresse (`?source=…`, `?entry=…`). Zoom und Rollstand merkt sich `store.ts`
beim Verlassen des Raums, bis der Einsatz wechselt.

**Tastatur:** Tab erreicht ein Ding auf den Spuren; ← → gehen die Spur entlang, ↑ ↓ wechseln zur nächsten Spur (zum
zeitlich nächsten Ding), Pos1 und Ende springen an Anfang und Ende der Spur. Der Rahmen der Tagesleiste nimmt ← →,
Pos1 und Ende und rollt die Spuren.

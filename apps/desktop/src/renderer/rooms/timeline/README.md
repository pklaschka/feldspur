# Raum „Zeitachse“

**Wofür:** Uhren abgleichen, Tagebuch einordnen und Widersprüche entscheiden.

**Nach außen** (`index.ts`): die Raum-Komponente `TimelineRoom`. Befehle und offene Punkte kommen dazu, sobald der Raum
gebaut wird.

**Zustände:** noch keine. Der Raum entsteht in Stufe 4 und 5 des Umsetzungsplans (#251).

**Vor dem Bau:** den eigenen Abschnitt in `docs/redesign/bestandsliste.md` an der laufenden v0.5.0 gegenprüfen.

## Maße auf der Achse und ihre Namen

Die Achse rechnet mit drei Arten von Zahlen: Zeit, Anteil der Achse und Pixel auf dem Bildschirm. Wie bei den
Zeitskalen (`packages/core/README.md`) nennt die **Endung des Namens** die Art (Regel in `AGENTS.md`, „Anteile und
Zeiträume sagen, wovon“):

| Maß          | Endung             | Bedeutung                                                                                                          | Beispiele                                                      |
| ------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Zeitpunkt    | `…PlainDateTimeMs` | Datum und Uhrzeit am Ort des Einsatzes (siehe `packages/core/README.md`)                                           | `startPlainDateTimeMs`, `getPlainDateTimeMsAtAxisFraction()`   |
| Zeitraum     | `…Range`           | von–bis auf der Zeitachse, als `{ startPlainDateTimeMs, endPlainDateTimeMs }`                                      | `AxisRange`, `getAxisRange()`, `getContentRange()`             |
| Dauer        | `…DurationMs`      | Länge in der Zeit, keine Position                                                                                  | `getTickStepDurationMs()`                                      |
| Achsenanteil | `…AxisFraction`    | Position oder Länge als Anteil der ganzen Achse: 0 an ihrem Anfang, 1 an ihrem Ende, außerhalb davor oder dahinter | `getAxisFraction()`, `startAxisFraction`, `lengthAxisFraction` |
| Regleranteil | `sliderFraction`   | Stellung des Zoom-Reglers: 0 „alles passt“, 1 nächster Zoom; jeder Schritt zoomt um denselben Faktor               | `toSliderFraction()`, `getPxPerMinuteAtSliderFraction()`       |
| Bildschirm   | `…Px`              | CSS-Pixel                                                                                                          | `axisWidthPx`, `getScrollLeftPx()`, `visibleWidthPx`           |
| Zoom         | `pxPerMinute`      | wie viele Pixel eine Minute breit ist                                                                              | `getFitPxPerMinute()`, `MAX_PX_PER_MINUTE`                     |

Ins Stylesheet kommt ein Achsenanteil als Prozent (`formatPercent()`, „12.5%“) in `--start` und `--length`; erst dort
wird er über `--axis-width` zu Pixeln. Text fürs Stylesheet oder für Menschen liefert `format…`, `to…` nur eine
zurücklesbare Umwandlung.

# Modul `montage`

**Wofür:** die Leisten des Montagevideos zeichnen, und der Moment als Text, gleich in Vorschau und Montagevideo. Was
die Montage an einer Stelle zeigt, rechnet das Modell der Vorschau (`rooms/preview/model/overlayFrameAt.ts`).

**Warum ein eigenes Modul:** Die Seite im Rahmen der Vorschau (`rooms/preview/embeddedViewer/page`) ist ein eigenes
Dokument ohne React. Über die Tür von `session` lüde sie die Stylesheets aller Bausteine dort mit. `montage` bindet
deshalb nichts aus anderen Modulen ein, nur Typen aus `shared` und die Pakete, und jeder darf es über `index.ts`
einbinden (`feldspur/module-boundaries`, Tabelle in `../README.md`).

| Datei                              | Aufgabe                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `momentText.ts`                    | Tag, Uhrzeit und Zeitzone eines Moments (`createMomentFormatter`), gleich in Vorschau und Montagevideo |
| `montageOverlayPNGs.ts`            | die Leisten als PNG, eins je Moment (`renderMontageOverlayPNGs`)                                       |
| `montageOverlay.ts`                | zeichnet die Leisten auf ein Canvas (`createMontageOverlayPainter`)                                    |
| `canvasText.ts`, `overlayStyle.ts` | Text auf dem Canvas kürzen und umbrechen; Farben und Schrift aus den Tokens                            |
| `index.ts`                         | die Tür                                                                                                |

**Leisten des Montagevideos:** `renderMontageOverlayPNGs(overlayHeader, overlayFrames, montageFormat)` lädt zuerst die
Schrift (ein Canvas wartet nicht auf sie) und zeichnet dann Tag, Uhrzeit und Zeitzone, Episode, Einsatz, Montage-ID, die
Herkunft je Videofeld und die Tonquellen; die Fläche der Videos bleibt durchsichtig. Der Tag kommt aus dem Moment, nicht
aus dem Einsatz, stimmt also auch nach Mitternacht. Wird es eng, entfällt zuerst der Name des Geräts, dann wird der Name der Datei gekürzt; Kurzzeichen und
Stelle im Original bleiben immer (in der Tonleiste teilen sich die Quellen die Zeile, erst ab etwa zehn Tonquellen ohne Bild reicht sie auch dafür nicht), oben ebenso Montage-ID und „Echtzeit“ oder „Episoden“ (gekürzt wird nur der Titel). Die Worte sind deutsch und die Farben (`--montage-overlay-…`) hell wie dunkel dieselben,
denn beides wird Teil des Videos. Wer das Aussehen ändert, erhöht `LOOK_VERSION` (`packages/media/src/montage/montage-video.ts`),
sonst nimmt die nächste Ausgabe alte Abschnitte aus dem Zwischenspeicher. Angefragt werden die Leisten vom Hauptprozess,
`MontageVideoImageRenderer` (`platform`) antwortet; `shell/App.tsx` verbindet beide.

**Regel:** Hierher kommt nur, was ohne React, Stores und Stylesheets auskommt.

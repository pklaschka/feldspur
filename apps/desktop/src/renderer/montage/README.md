# Modul `montage`

**Wofür:** was die Montage an einer Stelle zeigt, gerechnet aus dem Ablauf, den der Hauptprozess plant
(`packages/media/src/montage/montage-preview.ts`, derselbe Plan wie beim Montagevideo). Die Vorschau setzt daraus ihre
Schildchen über das Bild; für die Ausgabe zeichnet das Modul die Leisten des Montagevideos.

**Warum ein eigenes Modul:** Die Seite im Rahmen der Vorschau (`rooms/preview/embeddedViewer/page`) ist ein eigenes
Dokument ohne React. Über die Tür von `session` lüde sie die Stylesheets aller Bausteine dort mit. `montage` bindet
deshalb nichts aus anderen Modulen ein, nur Typen aus `shared` und die Pakete, und jeder darf es über `index.ts`
einbinden (`feldspur/module-boundaries`, Tabelle in `../README.md`).

| Datei                              | Aufgabe                                                                                                                                |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `shots.ts`                         | der laufende Abschnitt an einer Stelle (`findShotIndexAt`), die Aufnahmen, die die Montage spielt (`getMontagePreviewMediaBySourceId`) |
| `overlayFrameAt.ts`                | die Einblendung an einer Stelle (`getOverlayFrameAt`)                                                                                  |
| `momentText.ts`                    | Tag, Uhrzeit und Zeitzone eines Moments (`createMomentFormatter`), gleich in Vorschau und Montagevideo                                 |
| `montageOverlayPNGs.ts`            | die Leisten als PNG, eins je Moment (`renderMontageOverlayPNGs`)                                                                       |
| `montageOverlay.ts`                | zeichnet die Leisten auf ein Canvas (`createMontageOverlayPainter`)                                                                    |
| `canvasText.ts`, `overlayStyle.ts` | Text auf dem Canvas kürzen und umbrechen; Farben und Schrift aus den Tokens                                                            |
| `index.ts`                         | die Tür                                                                                                                                |

`getOverlayFrameAt(montagePreviewShot, montageMs)` liefert Uhrzeit, Art des Abschnitts, die laufenden Videos und die
Tonquellen ohne eigenes Bild, in ganzen Sekunden ab Beginn des Abschnitts wie im Montagevideo.

**Leisten des Montagevideos:** `renderMontageOverlayPNGs(overlayHeader, overlayFrames, montageFormat)` lädt zuerst die
Schrift (ein Canvas wartet nicht auf sie) und zeichnet dann Tag, Uhrzeit und Zeitzone, Episode, Einsatz, Montage-ID, die
Herkunft je Videofeld und die Tonquellen; die Fläche der Videos bleibt durchsichtig. Der Tag kommt aus dem Moment, nicht
aus dem Einsatz, stimmt also auch nach Mitternacht. Wird es eng, entfällt zuerst der Name des Geräts, dann wird der Name der Datei gekürzt; Kurzzeichen und
Stelle im Original bleiben immer (in der Tonleiste teilen sich die Quellen die Zeile, erst ab etwa zehn Tonquellen ohne Bild reicht sie auch dafür nicht), oben ebenso Montage-ID und „Echtzeit“ oder „Episoden“ (gekürzt wird nur der Titel). Die Worte sind deutsch und die Farben (`--montage-overlay-…`) hell wie dunkel dieselben,
denn beides wird Teil des Videos. Wer das Aussehen ändert, erhöht `LOOK_VERSION` (`packages/media/src/montage/montage-video.ts`),
sonst nimmt die nächste Ausgabe alte Abschnitte aus dem Zwischenspeicher. Angefragt werden die Leisten vom Hauptprozess,
`MontageVideoImageRenderer` (`platform`) antwortet; `shell/App.tsx` verbindet beide.

**Regel:** Hierher kommt nur, was ohne React, Stores und Stylesheets auskommt.

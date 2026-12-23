# Modul `montage`

**Wofür:** was die Montage an einer Stelle zeigt, gerechnet aus dem Ablauf, den der Hauptprozess plant
(`packages/media/src/montage-preview.ts`, derselbe Plan wie beim Montagevideo). Die Vorschau setzt daraus ihre
Schildchen über das Bild; die Ausgabe (Stufe 8) zeichnet daraus die Leisten des Montagevideos.

**Warum ein eigenes Modul:** Die Seite im Rahmen der Vorschau (`rooms/preview/embeddedViewer/page`) ist ein eigenes
Dokument ohne React. Über die Tür von `session` lüde sie die Stylesheets aller Bausteine dort mit. `montage` bindet
deshalb nichts aus anderen Modulen ein, nur Typen aus `shared` und die Pakete, und jeder darf es über `index.ts`
einbinden (`feldspur/module-boundaries`, Tabelle in `../README.md`).

| Datei               | Aufgabe                                                                                                                                |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `shots.ts`          | der laufende Abschnitt an einer Stelle (`findShotIndexAt`), die Aufnahmen, die die Montage spielt (`getMontagePreviewMediaBySourceId`) |
| `overlayFrameAt.ts` | die Einblendung an einer Stelle (`getOverlayFrameAt`)                                                                                  |
| `index.ts`          | die Tür                                                                                                                                |

`getOverlayFrameAt(montagePreviewShot, montageMs)` liefert Uhrzeit, Art des Abschnitts, die laufenden Videos und die
Tonquellen ohne eigenes Bild, in ganzen Sekunden ab Beginn des Abschnitts wie im Montagevideo.

**Regel:** Hierher kommt nur, was ohne React, Stores und Stylesheets auskommt.

# Modul `session`

**Wofür:** was mehr als ein Raum vom ganzen Einsatz zeigt. Räume kennen einander nicht; brauchen Zeitachse und
Transkription dieselbe Minimap, dieselbe Scanseite oder dieselbe Rechnung zwischen Aufnahme und Uhrzeit, liegt sie
hier.

**Warum ein eigenes Modul:** `files` hält, was man mit _einer Datei_ tut (Dialog, Fragen an eine Datei, die
Mutation). Hier geht es um den Einsatz als Ganzes, wie er in der Zeit liegt. `session` darf `files`, `errors`, `ui`,
`commands`, `i18n` und `platform` einbinden; Räume, `shell` und die Galerie binden es über `index.ts` ein
(`feldspur/module-boundaries`, Tabelle in `../README.md`).

| Datei                                                                 | Aufgabe                                                                                                                                                        |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Minimap.tsx`, `SeekableMinimapLine.tsx`                              | die Minimap: der ganze Einsatz in einer Zeile                                                                                                                  |
| `minimapMarks.ts`                                                     | Balken und Punkte der Leiste aus Dateien des Einsatzes (`getMinimapMarks`)                                                                                     |
| `axisRange.ts`                                                        | welchen Zeitraum die Achse umspannt, wo ein Zeitpunkt darauf liegt (`axisFraction`), die Uhrzeiten daran                                                       |
| `Playhead.tsx`                                                        | die Abspielmarke; folgt der geteilten Wiedergabe oder steht an einem festen Zeitpunkt                                                                          |
| `moment.ts`                                                           | Uhrzeit in der Minimap, mit Tag davor, wenn der Einsatz über Mitternacht reicht, und mit Jahr, wenn über Silvester (`formatMoment`)                            |
| `placement.ts`                                                        | Stelle in der Datei ↔ Uhrzeit (`findMediaMsAtPlayhead`, `getPlainDateTimeMsAtMediaMs`)                                                                         |
| `placementCertainty.ts`                                               | ob Feldspur die Lage einer Datei nur annimmt, welche nicht abgeglichene Uhr daran hängt, und ob ihre Zeitbelege sich widersprechen (`hasOpenConflict`)         |
| `sounds.ts`                                                           | welche Aufnahmen an einem Zeitpunkt klingen (`findRecordingsAt`) oder bald (`findRecordingsNear`), und an welcher Stelle ihrer Datei                           |
| `mediaSync/`                                                          | mehrere Aufnahmen im Gleichlauf: gemeinsamer Start, rechtzeitiges Einsetzen, Ausgleich über das Tempo (Abschnitt „Gleichlauf“)                                 |
| `silentVideo.ts`                                                      | hält ein stummes Video im Gleichlauf mit der Wiedergabe, die den Ton macht: über das Tempo, ab einer Viertelsekunde mit einem Sprung (`keepSilentVideoInStep`) |
| `LightboxFileTitle.tsx`                                               | die Überschrift jeder großen Ansicht einer Datei: „V-02 · C0002.MP4“                                                                                           |
| `UnplayableRecordingStatus.tsx`                                       | der Satz „V-03 lässt sich nicht abspielen.“ mit der Folge                                                                                                      |
| `useDraft.ts`                                                         | Entwurf eines Felds, das beim Verlassen speichert                                                                                                              |
| `useAfterLeaving.ts`                                                  | was geschieht, wenn ein Teil wirklich verlassen ist; im StrictMode nicht schon beim Öffnen                                                                     |
| `scan/ScanPagePicture.tsx`                                            | das Bild einer Scanseite: Bild oder PDF-Seite; lädt es nicht, ein Satz und „Erneut laden“                                                                      |
| `scan/ShownScanPagePicture.tsx`                                       | die Scanseite, wie sie gezeigt wird (gedreht); darauf liegen Rahmen oder ein Ausschnitt                                                                        |
| `scan/FilePictureLightbox.tsx`, `scan/PicturePager.tsx`               | „Groß ansehen“ einer Bilddatei auf der Zeitachse und im Material: das Bild mit Lupe, ‹ › zu den übrigen Bildern der Seite, des Stapels oder des PDF            |
| `scan/largePictures.ts`                                               | welche Bilder dabei zusammengehören (`getLargePictures`)                                                                                                       |
| `scan/LargeScanPage.tsx`                                              | eine Scanseite in groß, gedreht wie überall                                                                                                                    |
| `scan/DiaryEntryFrameOutline.tsx`, `scan/DiaryEntryFrameOutlines.tsx` | die Rahmen der Einträge auf einer Scanseite, änderbar oder nur gezeigt                                                                                         |
| `scan/diaryEntryFrameBox.ts`                                          | Rahmen in der Datei ↔ auf der gedreht gezeigten Seite                                                                                                          |
| `scan/diaryEntryFrameEditModes.ts`                                    | Griffe und Pfeiltasten eines änderbaren Rahmens                                                                                                                |
| `scan/diaryEntryFramesOnScanPage.ts`                                  | welche Rahmen auf einer Scanseite liegen, Text am Fähnchen                                                                                                     |

**Die Minimap** (`Minimap`) umspannt denselben Zeitraum wie die Zeitachse (`getAxisRange`) und gibt es in zwei
Formen:

- Mit `onSeek` ist sie ein Regler (`role="slider"`): Klick, ← → (eine Minute), Bild auf/ab (zehn), Pos1 und Ende fragen
  nach einer Uhrzeit. Sie fragt nur; wo sie steht, sagt allein die Stelle. Nimmt der Raum die Uhrzeit nicht an (dort
  läuft keine Aufnahme), bleibt die Marke stehen, und die nächste Pfeiltaste zählt wieder von dort.
  ← und → nennen dazu die Richtung (`MinimapSeekDirection`), damit der Raum über eine Lücke springen kann.
- Ohne `onSeek` liegt auf ihr, was als `children` kommt, und `onLinePointerDown` hört jeden Druck auf die Zeile. So legt
  die Zeitachse ihren Fensterrahmen darauf (`rooms/timeline/TimelineMinimap.tsx`).

`episodes` zeichnet je Episode einen Strich am unteren Rand (wie im Entwurf der Transkription), `null` keinen.

Ohne `positionPlainDateTimeMs` folgt die Marke der Wiedergabe selbst, ohne dass React neu zeichnet. Eine feste Stelle
(etwa die Bezugszeit eines Eintrags, `null` für keine) nur übergeben, solange nichts spielt: Eine Stelle, die sich
sechzigmal je Sekunde ändert, als Prop zu reichen, zeichnet den Raum ebenso oft neu.

**Gleichlauf** (`mediaSync/`, eigene Tür, weil auch die Seite des eingebetteten Viewers es benutzt und weder React noch
Stores laden darf). Klingen zwei Aufnahmen desselben Moments mehr als etwa 40 bis 50 ms auseinander, hört man ein Echo.
Darum:

- **Vormerken** (`CuedMedia`): Ein Medienelement steht geladen und angehalten an der Stelle, an der es einsetzen soll,
  und startet, wenn die Marke dort ankommt; `play()` kommt um so viel früher, wie der letzte Start bis zum ersten Ton
  brauchte (`StartLatency`).
- **Gemeinsamer Start** (`JointStart`): Mehrere beginnen erst, wenn alle spielbereit sind, spätestens nach 0,5 s. Bis
  der erste Ton da ist, wartet die Marke. Ein einzelnes Element startet sofort.
- **Eine führt** (`LeadingMedia`): Die Uhr der Seite und die der Tonausgabe laufen nicht ganz gleich, und ein
  ausgelasteter Rechner hält alle Töne zugleich auf. Eine Aufnahme gibt deshalb das Tempo vor, die Marke geht mit ihr,
  und die übrigen richten sich nach ihr statt jede für sich nach der Uhr. Stockt ihre Datei, führt eine andere. In der
  Transkription führt immer das Bild der offenen Aufnahme, ein fremder Ton („Ton hören von“) folgt ihm.
- **Ausgleich** (`getCorrectedPlaybackRate`): Ab 8 ms Abweichung läuft eine Aufnahme um bis zu 5 % schneller oder
  langsamer, mit gleicher Tonhöhe, bis sie auf 3 ms heran ist. Das gewählte Tempo bleibt die Grundlage.
- **Neu ansetzen**: Ab 50 ms (`MAX_SOUND_DRIFT_SECONDS`) hält sie an, wartet ein Stück vor der Marke und setzt dort
  pünktlich wieder ein. Ein Sprung im laufenden Ton käme um seine eigene Dauer zu spät an.

```mermaid
stateDiagram-v2
  [*] --> waiting: cueAt
  waiting --> starting: Marke ist da, Datei geladen
  waiting --> waiting: Marke schon vorbei, weiter vorn vormerken
  starting --> running: erster Ton
  starting --> waiting: Datei doch nicht geladen
  running --> running: Tempo gleicht kleine Abweichung aus
  running --> waiting: mehr als 50 ms daneben
  running --> stopped: Datei zu Ende oder von außen angehalten
  stopped --> waiting: cueAt
```

Gemessen in der gebauten App (Linux, zwei bis vier Aufnahmen): vorher 30 bis 180 ms auseinander, und das blieb so;
nachher meist unter 8 ms, gleich nach dem Start oder Einsetzen vereinzelt bis 32 ms, nach etwa einer Sekunde ausgeglichen.
`test/playback-in-step.e2e.ts` misst das in „Zeitachse“ und „Vorschau“ nach.

**Rahmen nur zeigen:** `DiaryEntryFrameOutlines` ohne `editing` zeichnet Rahmen und Fähnchen, ein Klick aufs Fähnchen
wählt den Eintrag; Griffe, Tasten und der Hinweis zum Ziehen fehlen. Was eine Änderung aus einem Rahmen macht, rechnet
die Zeitachse (`rooms/timeline/diary/diaryEntryFrameEdit.ts`).

**Regel:** Hierher kommt nur, was wirklich zwei Räume benutzen. Was ein Raum allein braucht, bleibt im Raum.

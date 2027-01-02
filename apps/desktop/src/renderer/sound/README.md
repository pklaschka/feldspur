# Ton

Wie laut eine Aufnahme klingt und wie mehrere Aufnahmen im Gleichlauf bleiben, ohne React und Stores: Auch die Seite des
eingebetteten Viewers (`rooms/preview/embeddedViewer/page`) spielt damit, und sie läuft in einem eigenen Rahmen und darf
beides nicht laden.

| Datei                 | Was sie tut                                                                                                                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `volumeRouting.ts`    | die Lautstärke einer Aufnahme als Knoten von Web Audio (`applyVolume`), die Lautstärke beim Abhören (`setListeningGain`)             |
| `cuedMedia.ts`        | ein Medienelement, das an seiner Stelle vorgemerkt steht (`CuedMedia`), und wie lange es bis zum ersten Ton braucht (`StartLatency`) |
| `jointStart.ts`       | gemeinsamer Start mehrerer Elemente (`JointStart`)                                                                                   |
| `leadingMedia.ts`     | die Aufnahme, nach der sich die Marke und die übrigen richten (`LeadingMedia`)                                                       |
| `seekMediaElement.ts` | an eine Stelle springen, auch mehrmals schnell nacheinander (`seekMediaElement`)                                                     |
| `driftCorrection.ts`  | Ausgleich einer Abweichung über das Tempo (`getCorrectedPlaybackRate`)                                                               |

## Gleichlauf

Klingen zwei Aufnahmen desselben Moments mehr als etwa 40 bis 50 ms auseinander, hört man ein Echo. Darum:

- **Vormerken** (`CuedMedia`): Ein Medienelement steht geladen und angehalten an der Stelle, an der es einsetzen soll,
  und startet, wenn die Marke dort ankommt; `play()` kommt um so viel früher, wie der letzte Start bis zum ersten Ton
  brauchte (`StartLatency`). Ein Start, der erst noch auf die Datei warten musste, zählt dafür nicht: Sonst käme die
  nächste Aufnahme um diese Ladezeit zu früh.
- **Alle über Web Audio oder keine**: Ein Element braucht von `play()` bis zum ersten Ton für sich etwa 85 ms, über Web
  Audio fast nichts. Laufen beide Arten gemischt, liegen sie nach jedem Start so weit auseinander. In der „Vorschau“
  gehen deshalb alle Originale über Web Audio, auch solche mit unveränderter Lautstärke (`setListeningGain`).
- **Stumm heißt Verstärkung 0**, nie `muted` oder `volume = 0` am Element: Ist dessen eigener Ton aus, läuft es in
  Chromium nach einer anderen Uhr, und seine Stelle springt bei jedem Aus- und Einschalten um etwa 45 ms, das Bild mit.
- **Gemeinsamer Start** (`JointStart`): Mehrere beginnen erst, wenn alle spielbereit sind, spätestens nach 0,5 s. Bis
  der erste Ton da ist, wartet die Marke. Ein einzelnes Element startet sofort. Was gleich danach einsetzt (in der
  „Vorschau“ innerhalb einer Sekunde), lädt in derselben Zeit.
- **Eine führt** (`LeadingMedia`): Die Uhr der Seite und die der Tonausgabe laufen nicht ganz gleich, und ein
  ausgelasteter Rechner hält alle Töne zugleich auf. Eine Aufnahme gibt deshalb das Tempo vor, die Marke geht mit ihr,
  und die übrigen richten sich nach ihr statt jede für sich nach der Uhr. Stockt ihre Datei, führt eine andere. In der
  Transkription führt immer das Bild der offenen Aufnahme, ein fremder Ton („Ton hören von“) folgt ihm.
- **Ausgleich** (`getCorrectedPlaybackRate`): Ab 8 ms Abweichung läuft eine Aufnahme um bis zu 5 % schneller oder
  langsamer, bis sie auf 3 ms heran ist. Das gewählte Tempo bleibt die Grundlage. In Echtzeit geht die Tonhöhe dabei
  mit: Sie zu halten (`preservesPitch`), wirft Chromium beim Umschalten um etwa 20 ms zurück, mehr als die meisten
  Abweichungen. Bei jedem anderen gewählten Tempo bleibt die Tonhöhe gleich.
- **Neu ansetzen**: Ab 50 ms (`MAX_SOUND_DRIFT_SECONDS`) hält sie an, wartet ein Stück vor der Marke und setzt dort
  pünktlich wieder ein. Ein Sprung im laufenden Ton käme um seine eigene Dauer zu spät an. Gleich nach einem Start, solange sie
  noch nicht im Gleichlauf war, gilt das erst ab 100 ms: Neu ansetzen hält auch das Bild für eine Viertelsekunde an.
- **Noch offen**: Auf einem Mac setzte in der „Vorschau“ rund jedes fünfte Video, das während des Abspielens beginnt,
  gleich nach seinem Beginn neu an (Bildschirmaufnahme vom 02.01.2027, PR #453). Warum es dort mehr als 50 ms
  danebenlag, ist nicht geklärt; unter Linux kam es nicht vor. Die 100 ms vermeiden das stehende Bild, nicht die Abweichung selbst.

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
`test/e2e/playback-in-step.e2e.ts` misst das in „Zeitachse“ und „Vorschau“ nach.

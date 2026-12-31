# Ton

Wie laut eine Aufnahme klingt und wie mehrere Aufnahmen im Gleichlauf bleiben, ohne React und Stores: Auch die Seite des
eingebetteten Viewers (`rooms/preview/embeddedViewer/page`) spielt damit, und sie läuft in einem eigenen Rahmen und darf
beides nicht laden.

| Datei                | Was sie tut                                                                                                                          |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `volumeRouting.ts`   | die Lautstärke einer Aufnahme als Knoten von Web Audio (`applyVolume`), die Lautstärke beim Abhören (`setListeningGain`)             |
| `cuedMedia.ts`       | ein Medienelement, das an seiner Stelle vorgemerkt steht (`CuedMedia`), und wie lange es bis zum ersten Ton braucht (`StartLatency`) |
| `jointStart.ts`      | gemeinsamer Start mehrerer Elemente (`JointStart`)                                                                                   |
| `leadingMedia.ts`    | die Aufnahme, nach der sich die Marke und die übrigen richten (`LeadingMedia`)                                                       |
| `driftCorrection.ts` | Ausgleich einer Abweichung über das Tempo (`getCorrectedPlaybackRate`)                                                               |

## Gleichlauf

Klingen zwei Aufnahmen desselben Moments mehr als etwa 40 bis 50 ms auseinander, hört man ein Echo. Darum:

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
`test/e2e/playback-in-step.e2e.ts` misst das in „Zeitachse“ und „Vorschau“ nach.

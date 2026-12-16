# @feldspur/core

Datenmodell, Zeitauflösung und Projektdatei, ohne Oberfläche und ohne FFmpeg. Einstieg: `src/index.ts`.

## Zeitskalen und ihre Namen

Feldspur rechnet mit Millisekunden auf mehreren Skalen. Eine Zahl wie `600000` sagt allein nicht, ob sie zehn Minuten
nach Dateianfang, zehn Minuten nach Mitternacht oder eine Dauer meint. Darum nennt **jeder Name die Skala** (Regel in
`AGENTS.md`, „Millisekunden sagen, worauf sie sich beziehen“). Die Endung des Namens ist die Skala:

| Skala     | Endung                                     | Bedeutung                                                                                                                                                                        | Beispiele                                                                   |
| --------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Zeitachse | `…PlainDateTimeMs` (Typ `PlainDateTimeMs`) | Datum und Uhrzeit, wie eine Uhr am Ort des Einsatzes sie zeigte, ohne Zeitzone: die Millisekunden, die ein `Temporal.PlainDateTime` hätte, wenn es UTC wäre. Kein Moment in UTC. | `startPlainDateTimeMs`, `notedAtPlainDateTimeMs`, `positionPlainDateTimeMs` |
| Datei     | `…MediaMs`                                 | Position in einer Aufnahme, ab ihrem Anfang.                                                                                                                                     | `atMediaMs`, `fromMediaMs`, `positionInBMediaMs`                            |
| Tag       | `…FromDayStartMs`                          | Abstand von Mitternacht am Datum des Einsatzes (Achse des Feldkalenders, Timecode).                                                                                              | `startFromDayStartMs`, `timecodeFromDayStartMs`                             |
| Montage   | `…MontageMs`, `montageMs`                  | Position im Montagevideo, ab seinem Anfang.                                                                                                                                      | `montageStartMs`, `fromMontageMs`                                           |
| Moment    | `…EpochMs`                                 | Ein Moment, ms seit 1970-01-01 00:00 UTC, wie `Temporal.Instant.epochMilliseconds`.                                                                                              | `TimeEvidence.epochMs`, `getDocxModifiedEpochMs`                            |
| Dauer     | `…DurationMs` oder ein Nomen + `Ms`        | Länge, Abstand, Toleranz; keine Position.                                                                                                                                        | `durationMs`, `uncertaintyMs`, `offsetMs`, `worstDifferenceMs`              |

Was eine **Geräteuhr** zeigte, steht auch auf der Zeitachse, sagt aber Uhr und Bezug:
`deviceClockStartPlainDateTimeMs` (laut Gerät) neben `referenceStartPlainDateTimeMs` (nach dem Abgleich). Differenzen
nennen beide Seiten (`creationTimeMinusNameTimeMs`) oder heißen `…DifferenceMs`.

Ohne `Ms` ist kein Zahlenwert gemeint, sondern ein Temporal-Objekt oder ein Text:

| Name              | Was es ist                                                                                                                    |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `plainDateTime`   | ein `Temporal.PlainDateTime`                                                                                                  |
| `plainDateString` | ein Datum als Text, „2026-09-14“ (`toPlainDateString`, `isPlainDateString`); `plainDate` allein wäre ein `Temporal.PlainDate` |
| `plainTimeString` | eine Uhrzeit als Text ohne Datum, „10:40“ (`toPlainTimeString(plainDateTimeMs)`, `normalizePlainTimeString`)                  |
| `plainTime`       | ein `Temporal.PlainTime` (`parsePlainTimeString` liefert eines)                                                               |

Wörter wie „local“ oder „UTC“ als Skala vermeiden: „local“ klingt nach der Zeitzone des Rechners, und „UTC“ ließe sich
mit `PlainDateTimeMs` verwechseln, das ja „als wäre es UTC“ gerechnet wird. Was der **Rechner** zeigt (Dateinamen von
Sicherungen), holt `getComputerClockPlainDateTime(epochMs)` in `src/db/backup.ts`; Laufzeiten messen mit
`performance.now()` (`performanceStartMs` in `packages/media/src/log.ts`).

## Wie die Skalen zusammenhängen

```mermaid
flowchart LR
  epoch["Moment<br/>…EpochMs"] -- "convertEpochMsToPlainDateTimeMs<br/>(Zeitzone des Einsatzes)" --> plain["Zeitachse<br/>…PlainDateTimeMs"]
  plain -- "convertPlainDateTimeMsToEpochMs" --> epoch
  media["Datei<br/>…MediaMs"] -- "Start der Position<br/>+ atMediaMs" --> plain
  plain -- "getFromDayStartMs<br/>(Datum des Einsatzes)" --> day["Tag<br/>…FromDayStartMs"]
  plain -- "MontagePlan.toMontageMs" --> montage["Montage<br/>…MontageMs"]
```

- Zeitbelege kommen als Moment (Zeitstempel mit Zone) oder als Wanduhrzeit (Dateiname, EXIF, Ansage). `resolve.ts`
  setzt daraus die Position jeder Aufnahme auf der Zeitachse (`Placement.startPlainDateTimeMs`).
  `Placement.clock` sagt, nach welcher Uhr sie liegt (`EvidenceClock`): `device` rückt mit, wenn die Uhr des Geräts
  neu abgeglichen wird (auch eine Bestätigung, die einem Beleg der Geräteuhr folgt, und Folgeaufnahmen und weitere
  Bilder einer Seite, die an so einer Datei hängen), `reference` ist schon Bezugszeit und bleibt (Projektdateien vor
  Migration 22 speicherten dafür `true`).
- Was die Geräteuhr für eine Datei zeigte, liest jeder Abgleich aus demselben Beleg: `findDeviceClockEvidence` (der
  genaueste eingeschaltete Beleg der Geräteuhr, bei gleicher Genauigkeit nach Art) und
  `getDeviceClockStartPlainDateTimeMs` (Anzeige am Dateianfang, mit Zeitzone und Datumskorrektur, ohne Abweichung).
  Anker, angesagte Uhrzeiten, eine abgelesene Uhrzeit von Hand und die Ansicht für die Oberfläche
  (`SourceView.deviceClockStartPlainDateTimeMs`) rechnen damit, damit gezeigte und gespeicherte Abweichung gleich sind.
- Eine Stelle in einer Aufnahme liegt auf der Zeitachse bei `startPlainDateTimeMs + atMediaMs`. Gespeichert wird die
  Stelle in der Datei (Mitschrift, Notizen, Episoden von Hand), damit sie beim späteren Abgleich der Uhren mitwandert.
- Wo Dateien vor einer Änderung lagen, wird ebenso wenig gespeichert: `History.readBeforeLastStep(read)`
  (`src/db/history.ts`) spielt die Umkehrung des letzten Schritts in einer Transaktion ab, die immer zurückgerollt
  wird, und liest dabei. Daten, Verlauf und Änderungsprotokoll bleiben, wie der Schritt sie ließ.
- Eine Uhrzeit ohne Datum (von Hand, angesagt, abgelesen) bekommt ihren Tag von `getPlainDateTimeMsNear`: der Tag des
  Einsatzes oder einer daneben, je nachdem, welcher sie der Stelle (oder den Aufnahmen des Einsatzes) am nächsten
  bringt. Wonach sie sich richtet, sagt `getPlainDateTimeRangeNearPoint`: die Stelle, wo ihre Datei jetzt liegt, für
  eine Datei ohne Lage die Spanne der Aufnahmen (`getRecordingsPlainDateTimeRange`). Hauptprozess und Oberfläche nehmen
  beide diese Regel, damit gezeigte und gespeicherte Abweichung gleich sind.
- Rechnen über Tage und Uhrzeiten geht über Temporal und die Helfer in `src/time.ts` (`addDays`, `countDaysBetween`,
  `toPlainDateTime`, `toPlainDateTimeMs`), nicht über `86_400_000`.
- In der Projektdatei und über IPC bleiben es Zahlen; die Spalten tragen dieselbe Skala im Namen.

## Wenn die Projektdatei nichts annimmt

Jeder Schritt läuft in `History.record` (`src/db/history.ts`) als eine Transaktion. Lehnt der Speicher das Schreiben
ab (Laufwerk weg, schreibgeschützt, voll, gesperrt; erkannt am Ergebniscode von SQLite), rollt SQLite den Schritt ganz
zurück, und `record` wirft `core/db/save.changeNotSaved` mit Schritt, Pfad und Grund (`src/db/save-failure.ts`). Jeder
andere Fehler eines Schritts kommt unverändert durch. Die Oberfläche bindet `@feldspur/core/save-failure` ein (ohne
SQLite) und zeigt den Fehler im Band „Nicht gespeichert“ mit „Erneut versuchen“
(`apps/desktop/src/renderer/shell/README.md`). Rückgängig und Wiederholen sind davon ausgenommen: sie melden einen
solchen Fehler weiter als unerwartet.

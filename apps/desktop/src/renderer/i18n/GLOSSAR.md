# Glossar Deutsch und Englisch

Die Begriffe von Feldspur mit ihrer englischen Entsprechung. Die deutsche Erklärung steht im Handbuch
(`handbuch/_begriffe.qmd`). **Die englischen Begriffe sind ein Vorschlag vom 02.12.2026 und noch nicht von Zuri
abgenommen.** Vor der Stufe „Englisch“ wird die Liste durchgesehen; bis dahin gilt sie, damit früh übersetzte
Texte wenigstens einheitlich sind.

Bezeichner im Code sind schon englisch und stehen in der dritten Spalte, wo es einen gibt. Oberfläche und Code
sollen dasselbe Wort benutzen.

| Deutsch                  | Englisch                   | Im Code                       | Anmerkung                                                                                                           |
| ------------------------ | -------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Einsatz                  | field session              | `FieldSession`                | nicht „deployment“ oder „mission“                                                                                   |
| Einsatztranskript        | session transcript         | `SessionTranscript`           | das kombinierte Transkript eines Einsatzes                                                                          |
| Transkript               | transcript                 | `Transcript`                  | die Datei mit dem fertigen Text einer Aufnahme, die man importiert; ihr Text wird zur Mitschrift                    |
| Mitschrift               | transcript                 | `transcriptLines`             | alle Zeilen einer Aufnahme zusammen: „Mitschrift ersetzt“                                                           |
| Zeile (Mitschrift)       | line                       | `TranscriptLine`              | eine Zeile der Mitschrift; im Code immer das ganze Wort, nie `Line` allein                                          |
| Mitschreiben             | transcribing               | `RecordingTranscription…`     | Tätigkeit, von Hand                                                                                                 |
| Zeile anderer Spuren     | line of another track      | `ExternalTranscriptLine`      | zur selben Zeit in einer anderen Aufnahme; mit Aufnahmebeginn, Fotos und Tagebuch zusammen `ExternalTranscriptItem` |
| Ton hören von            | play sound from            | `audioSourceId`               | die Aufnahme, deren Ton beim Mitschreiben zu hören ist                                                              |
| Tagesleiste              | minimap                    | `Minimap`                     | schmale Leiste mit dem ganzen Tag; Fassungen `TimelineMinimap` und `TranscriptionMinimap`                           |
| Quelle                   | source                     | `Source`                      | eine Originaldatei                                                                                                  |
| Gerät                    | device                     | `Device`                      | alles mit eigener Uhr, auch das Tagebuch                                                                            |
| Referenzuhr              | reference clock            |                               |                                                                                                                     |
| Abweichung               | offset                     | `offsetMs`                    | positiv heißt: geht vor                                                                                             |
| Anker                    | anchor                     | `SyncAnchor`                  |                                                                                                                     |
| Zeitbeleg                | time evidence              | `TimeEvidence`                | Mehrzahl ebenfalls „time evidence“ oder „pieces of time evidence“                                                   |
| Widerspruch              | conflict                   |                               | zwischen Zeitbelegen                                                                                                |
| Lage                     | placement                  | `Placement`                   | wo eine Quelle auf der Zeitachse liegt                                                                              |
| Offene Entscheidung      | decision point             | `DecisionPoint`               | Widerspruch, Datei ohne Uhrzeit, unsichere Lage; die Oberfläche sagt „Punkt“: „Nächster Punkt“ = „Next point“       |
| Liste „Offen“            | “Open” list                | `OpenWorkSheet`               | Knopf „3 offen“ = „3 open“, „Nichts offen“ = „Nothing open“                                                         |
| Offene Aufgabe           | open work item             | `OpenWorkItem`                | eine Zeile der Liste „Offen“, von einem Raum gemeldet; nicht dasselbe wie eine Aufgabe der Zeitachse (Reiter)       |
| Groß ansehen             | view large                 | `Lightbox`                    | Bild oder Video fast fensterfüllend                                                                                 |
| Entscheidung festhalten  | record decision            | `decidePlacement`             | welcher Zeitbeleg gilt; „zurücknehmen“ = „take back“                                                                |
| Wahrscheinliche Ursache  | probable cause             | `LikelyCause`                 | warum sich Zeitbelege widersprechen                                                                                 |
| Abstand                  | distance                   | `distanceMs`                  | zwischen den Uhrzeiten zweier Zeitbelege                                                                            |
| Zeitachse                | timeline                   |                               | auch Name des Raums                                                                                                 |
| Aufgabe (Zeitachse)      | task                       | `TimelineTaskId`              | „Uhren“, „Tagebuch“, „Zu entscheiden“: Reiter im Arbeitsbereich, Teil der Adresse                                   |
| Abspielmarke             | playhead                   | `Playhead`                    | Linie an der Stelle, die gerade abgespielt wird                                                                     |
| Handbuch                 | handbook                   | `handbook`                    | nicht „manual“: das heißt im Code „von Hand“                                                                        |
| Episode                  | episode                    | `Episode`                     |                                                                                                                     |
| Zwischenzeit             | gap                        | `GapView`                     | Zeit zwischen zwei Episoden, in der nichts lief                                                                     |
| Laute Stelle             | loud spot                  | `loudAtPlainDateTimeMs`       | kurzer Lärm in einer Zwischenzeit; ein Klick macht daraus eine Mini-Episode                                         |
| Dabei waren              | present                    | `presentSessionIds`           | Forschende, die bei einem Einsatz waren (Tabelle `session_persons`)                                                 |
| Mini-Episode             | mini episode               | `addEpisodeAround`            | kurze Episode um eine Stelle herum                                                                                  |
| Zeichenerklärung         | legend                     | `Legend`                      | erklärt die Formen auf der Zeitachse                                                                                |
| Folgeaufnahme            | continuation               |                               |                                                                                                                     |
| Tagebuch                 | field diary                |                               | kurz „diary“                                                                                                        |
| Notierzeit               | time noted                 | `notedAtPlainDateTimeMs`      |                                                                                                                     |
| Bezugszeitraum           | lookback                   | `diaryLookbackMs`             |                                                                                                                     |
| Scan                     | diary scan                 | `Source` (`kind: "diary"`)    | eine Datei: Bild oder PDF                                                                                           |
| Scanseite                | scan page                  | `ScanPage`                    | ein Bild bzw. eine PDF-Seite eines Scans                                                                            |
| Seite im Tagebuch        | page                       | `diaryPageLabel`              | wie die Seite im Tagebuch heißt: „4“, „6–7“, „A1“                                                                   |
| Doppelseite              | spread                     | `isScanSpread`                |                                                                                                                     |
| Foto                     | photo                      | `Source` (`kind: "photo"`)    | eine Datei; in einem Stapel jede einzeln                                                                            |
| Motiv                    | subject                    | `photoSubject`                | was einmal zählt: ein einzelnes Foto oder ein ganzer Stapel, mit einer Uhrzeit und einer Bildbeschreibung           |
| Stapel                   | stack                      | `PhotoStack` in Namen         | Fotos, die dasselbe zeigen                                                                                          |
| Rahmen                   | frame                      | `DiaryEntryFrame`             | Ausschnitt eines Tagebucheintrags auf einer Scanseite; im Code bis Stufe 5 `Region`                                 |
| Tagebucheintrag          | diary entry                | `DiaryEntry`                  | ein oder mehrere Rahmen, eine Notierzeit; in der Aufgabe „Tagebuch“ kurz „Eintrag“ (entry)                          |
| Notiert um               | time noted                 | `notedAtPlainTimeString`      | Feld für die Notierzeit auf der Karte eines Eintrags                                                                |
| Eintrag ohne Scan        | entry without scan         | `createDiaryEntryWithoutScan` | Eintrag ohne Rahmen; Gruppe „Ohne Scan“                                                                             |
| Fähnchen                 | flag                       | `DiaryEntryFrameOutline`      | Nummer des Tagebucheintrags am Rahmen; Knopf und Griff des Rahmens                                                  |
| Art des Eintrags         | entry kind                 | `DiaryEntryKind`              | Mit Uhrzeit, Kontext, Randnotiz                                                                                     |
| Randnotiz                | margin note                | `marginNoteOfDiaryEntryId`    | Tagebucheintrag ohne eigene Uhrzeit an einem mit Uhrzeit; bis v0.5 hieß so die Notierzeit                           |
| Fortsetzung              | continued entry            | `continuation`                | weiterer Rahmen eines Eintrags auf der nächsten Scanseite; nicht „Folgeaufnahme“                                    |
| Kontext                  | context                    |                               | Material ohne Uhrzeit                                                                                               |
| Seitenzählung            | page numbering             | `PageNumberingSheet`          | Blatt, in dem die Scanseiten ihre Seite im Tagebuch bekommen                                                        |
| Lupe                     | magnifier                  | `Magnifier`                   | Linse, die die Stelle unter dem Zeiger doppelt so groß zeigt                                                        |
| Aufnahmen, zum Vergleich | recordings, for comparison | `CollapsedTimelineTrack`      | Zeile der Achse im Tagebuch-Modus: dünne Striche je Aufnahme                                                        |
| Abtippen                 | typing up                  | `DiaryTranscription…`         | Text eines Eintrags in der Transkription schreiben; „Zurück zum Abtippen“ (`returnTo=transcription`)                |
| Chronologie              | chronology                 |                               |                                                                                                                     |
| Montagevideo             | montage video              |                               |                                                                                                                     |
| Montage-ID               | montage ID                 |                               |                                                                                                                     |
| Begleitprotokoll         | provenance log             |                               | Tabelle mit Herkunft, Prüfsumme und Zeitnachweis                                                                    |
| Ausgabe                  | output                     |                               | auch Name des Raums; nicht „export“                                                                                 |
| Vorschau                 | preview                    |                               | Name des Raums                                                                                                      |
| Material                 | material                   |                               | Name des Raums                                                                                                      |
| Transkription            | transcription              |                               | Name des Raums                                                                                                      |
| Originale                | originals                  |                               |                                                                                                                     |
| Sicherung                | backup                     |                               |                                                                                                                     |
| Angaben zum Datensatz    | dataset details            | `DatasetInfo`                 |                                                                                                                     |
| Ortszeit des Einsatzes   | plain date and time        | `PlainDateTimeMs`             | Wanduhrzeit am Ort, ohne Zone                                                                                       |
| Pegel                    | level                      | `volumeLevelDb`               | wie laut eine Aufnahme im Mittel ist, gleich was zu hören ist; nicht „Sprachpegel“                                  |

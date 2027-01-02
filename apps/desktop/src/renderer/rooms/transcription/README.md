# Raum „Transkription“

**Wofür:** Aufnahmen mitschreiben, Tagebucheinträge abtippen, fertige Transkripte importieren, Notizen zur Datei
führen und Kontext schreiben und ordnen. Vorlage ist der Entwurf (`docs/redesign/entwurf`, Bildschirme `text-…`).

**Nach außen** (`index.ts`): die Raum-Komponente `TranscriptionRoom` und die Befehle `TRANSCRIPTION_COMMANDS`.

## Adresse

`/session/<id>/transcription` mit den Werten `?source=<id>` (eine Aufnahme oder eine Datei, die Kontext ist),
`&at=<ms>` (Stelle in der Aufnahme, ab Dateianfang) oder `?diaryEntry=<id>` (ein Tagebucheintrag oder Kontext aus
dem Tagebuch). `model/subject.ts` macht daraus den Gegenstand (`TranscriptionSubject`). Nennt die Adresse nichts, ersetzt
der Raum sie durch den zuletzt offenen Gegenstand, sonst die erste Aufnahme ohne Zeilen, die erste Aufnahme, den
ersten Eintrag, den ersten Kontext. Was es nicht mehr gibt, zeigt „Das gibt es nicht mehr.“ neben der Liste.

Was eine Navigation außer der Adresse mitgeben kann, steht im `state` des Routers (`subject/useArrival.ts`):
`opensNewNote` (neue Notiz an der genannten Stelle), `highlightedSourceNoteId` (diese Notiz kurz hervorheben) und `searchMark` (was die Suche gefunden hat: der Ort und die gesuchten Worte).

**Ein Suchtreffer** sieht überall gleich aus, ob er aus der Liste links oder aus der Suche über alles (Strg+K) kommt: Die
gesuchten Worte sind hervorgehoben, wo sie gefunden wurden, und dorthin wird gerollt. In Text, der nur dasteht (Zeile,
Notiz), sind sie ein `<mark>` (`SearchedText`); in einem Textfeld (Bildbeschreibung, Tagebuch, Kontext) sind sie
markiert (`useSearchedPlaceSelection`), und das Feld ist kurz getönt (`useIsPlaceHighlighted`, 2 s). Ein Feld kann nur
eine Stelle markieren: die, an der die meisten gesuchten Wörter beisammenstehen (`findBestSearchedPlace` in `renderer/model`).
Die Hervorhebung der Worte, `<mark>` wie Markierung im Feld, bleibt, bis man die nächste Taste drückt oder irgendwo
hinklickt (`useSearchMarkEnd`), statt nach einer Zeit zu verblassen, die man verpassen kann.
Ein Tagebucheintrag hat zwei Texte, und die Suche findet Worte in beiden. Steht der Treffer nur in der Form, die gerade
nicht gewählt ist (auch bei „Nur Scan“), oder stehen dort mehr der gesuchten Wörter beisammen, sagt das ein Hinweis über
dem Textfeld und zeigt die Stelle; sein Knopf („Volltext wählen“) wählt die Form und markiert die Stelle
(`SearchHitInOtherEntryModeNote`, `useSearchHitInOtherEntryMode`). Von selbst wechselt
das Blatt die Form nicht, denn sie bestimmt, was im Einsatztranskript steht. Der Hinweis bleibt, bis man tippt oder eine
Form wählt.

**Esc in einem Textfeld eines Blatts** (Bildbeschreibung, Titel und Text eines Eintrags, „Titel“ und „Entstanden“ eines
Kontexts) verlässt das Feld und behält, was getippt ist; gespeichert wird wie bei jedem Verlassen (`leaveTextField`,
`TextFieldGroup`). Danach gelten die Buchstabentasten, und Tab führt zurück in die Felder. Wo Esc verwirft, bleibt es
dabei: Notiz zur Datei, Zeitfelder, Dialoge. „Zeile fertig“ hat seinen eigenen Befehl.

**Im Finder zeigen** (Name je nach System): Aufnahme (`RecordingPane`), Foto (`PhotoSubjectBar`) und Kontext
(`ContextFileSheet`) haben dafür am Ende ihres Kopfs einen Knopf mit Ordnerzeichen, ein Tagebucheintrag unter dem Bild, weil
es dort der gezeigte Scan ist (`DiaryEntryScanCaption`). Alle sind `ShowSourceInFolderButton` aus `files`.

## Aufbau

| Datei                                                                                     | Was sie tut                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`, `EmptyRoomMessage.tsx`, `MissingSubjectMessage.tsx`                           | Minimap oben, Liste links, rechts der Gegenstand; Einsatz ohne alles; Gegenstand, den es nicht mehr gibt                                                                                                                                                                                                    |
| `model/subject.ts`, `subject/useTranscriptionSubject.ts`                                  | reine Rechnung: Gegenstand aus der Adresse, Vorgabe ohne Suchwert; der Hook ersetzt die Adresse und merkt sich den Gegenstand                                                                                                                                                                               |
| `subject/useArrival.ts`                                                                   | Ankunft: Wiedergabe an die Stelle der Adresse, Wünsche aus dem `state` des Routers, Ende der Hervorhebung nach 2 s                                                                                                                                                                                          |
| `store.ts`                                                                                | `transcription` (je Einsatz: Stellen, Filter, Suchtext, Entwürfe, Hervorhebung) und `transcriptionSettings` (bleibt über Neustarts)                                                                                                                                                                         |
| `textFields/TextFieldGroup.tsx`                                                           | die Hälfte eines Blatts, in der man schreibt (Foto, Tagebuch, Kontext); Esc führt aus dem Textfeld auf sie                                                                                                                                                                                                  |
| `textFields/`: `SearchedText.tsx`, `scrollToFieldSelection.ts`                            | gesuchte Worte im Text markieren (`<mark>`) oder im Feld auswählen und dorthin rollen; ob ein Ort gerade hervorgehoben ist                                                                                                                                                                                  |
| `commands.ts`                                                                             | Befehle in fünf Geltungsbereichen: Raum, Zeile in Arbeit, Foto, Textfeld eines Blatts, Liste (dieselbe Taste darf je Bereich nur einmal vorkommen)                                                                                                                                                          |
| `model/minimapSeek.ts`; `minimap/`: `TranscriptionMinimap.tsx`                            | Minimap aus `session`; ein Klick führt in die offene Aufnahme, sonst in eine, die zu der Uhrzeit läuft, sonst steht ein Hinweis; Episoden als Striche am unteren Rand (`episodes`)                                                                                                                          |
| `subject/JumpOriginBar.tsx`                                                               | „Zurück zu A-01 bei 10:41:34“ nach einem Sprung aus einer Aufnahme; der Store merkt sich, woher (`jumpOriginSourceId`), bis man zurück ist oder die Zeile ausblendet                                                                                                                                        |
| `subject/RecordingPointTime.tsx`                                                          | der Text einer Stelle in einer Aufnahme: als `<time>`, wenn er eine Uhrzeit ist, sonst nur der Text (Stelle in der Datei)                                                                                                                                                                                   |
| `textFields/focusTargets.ts`; `newTranscriptLineTyping.ts`                                | Marken der Felder, in die Befehle den Fokus setzen; ein Buchstabe ohne Fokus in einem Feld springt in die neue Zeile                                                                                                                                                                                        |
| `list/`                                                                                   | Liste links, siehe unten                                                                                                                                                                                                                                                                                    |
| `model/transcriptionSettings.ts`                                                          | reine Rechnung zu `transcriptionSettings`: angebotene Ausschnitte und Tempi, Reihenfolge der Aufnahmen (`RECORDING_LIST_ORDERS`), Vorgaben, Lesen des Gespeicherten                                                                                                                                         |
| `serialQueue.ts`, `leaving.ts`; `subject/useShowSubjectFunction.ts`                       | Änderungen der Reihe nach ausführen; ob ein Teil des Raums noch da ist; einen Gegenstand öffnen, auch aus einem anderen Raum                                                                                                                                                                                |
| `EnlargeablePicture.tsx`, `MissingOriginalNote.tsx`                                       | für Tagebuch, Foto und Kontext: ein Bild mit „Groß ansehen“ (Klick, Knopf oder Taste F, Befehl `openPictureLightbox`; die Großansicht selbst liegt im Raum, `TranscriptionPictureLightbox` in `Room.tsx`, welches Bild steht im Store, `lightboxPicture`); Original fehlt: Hinweis und „Im Material zeigen“ |
| `recording/`; `notes/`; `diary/`; `photo/`; `context/`; `import/`; `recordingTranscript/` | Wiedergabe, Notizen, Abtippen, Fotos beschreiben, Kontext, Import, Zeilen: siehe unten                                                                                                                                                                                                                      |

### Liste links (`list/`)

| Datei                                                                                 | Was sie tut                                                                                                                                                                                                                                                |
| ------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TranscriptionList.tsx`                                                               | Suchfeld und die vier Abschnitte; ↑ und ↓ wandern durch alle Zeilen; ab zwei Zeichen im Suchfeld stehen dort die Treffer                                                                                                                                   |
| `model/list/transcriptionListItems.ts`, `model/list/contextPositions.ts`              | reine Rechnung: Zeilen je Aufnahme und Scan, Filter „noch ohne Zeilen“, Zeilen der Fotos; Ziel beim Umordnen                                                                                                                                               |
| `RecordingSection.tsx`, `DiarySection.tsx`, `PhotoSection.tsx`                        | Abschnitte „Aufnahmen“ (mit Umschalter „2 noch ohne Zeilen“ und der Wahl „Reihenfolge“: nach Zeit oder nach Kürzel; lange Dateinamen in der Mitte gekürzt), „Tagebuch“, „Fotos“ (eine Zeile „14 Motive, 3 beschrieben“, die je Motiv eine Zeile aufklappt) |
| `ContextSection.tsx`, `useContextOrder.ts`, `useContextDrag.ts`                       | „Kontext“: ordnen durch Ziehen am Griff, Alt + ↑/↓ auf der Zeile und „Nach Seite ordnen“; „Kontext schreiben, ohne Scan“                                                                                                                                   |
| `ListRowLink.tsx`, `ListSectionHeader.tsx`, `SourceKindMark.tsx`                      | eine Zeile als Link (`aria-current` für die offene), Überschrift eines Abschnitts, Symbol der Art                                                                                                                                                          |
| `model/list/transcriptionSearch.ts`; `TranscriptSearchField.tsx`, `SearchHitList.tsx` | „Im Transkript suchen“: Zeilen, Einträge, Kontext und Notizen; ein Treffer öffnet seine Stelle und hebt sie hervor (Zeile, Notiz oder Bildbeschreibung)                                                                                                    |

### Wiedergabe (`recording/`)

| Datei                                                                                       | Was sie tut                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `recordingPlayer.ts`                                                                        | was Zeilen, Notizen und Abtippen vom Spieler wissen dürfen                                                                                                                                                                                                                                                                                                                                                                                                             |
| `recordingMediaPlayer.ts`, `recordingMediaPlayerOptions.ts`                                 | der Spieler außerhalb von React: Stelle, Tempo, Ende der Datei; eine Sekunde zurück beim Weiterspielen; was er dafür braucht                                                                                                                                                                                                                                                                                                                                           |
| `audioSourcePlayer.ts`                                                                      | der fremde Ton („Ton hören von“): startet mit dem Bild gemeinsam und bleibt im Gleichlauf                                                                                                                                                                                                                                                                                                                                                                              |
| `useRecordingPlayer.ts`, `useRecordingPlayerValue.ts`                                       | ein Spieler je offener Aufnahme, merkt Stelle, Tempo und Tonquelle im Store; ein Wert daraus, ohne bei jeder Meldung zu zeichnen                                                                                                                                                                                                                                                                                                                                       |
| `RecordingPane.tsx`                                                                         | die Spalte: Kopf, Bild, „Ausschnitt“, „Leises anheben“, Wellenform, Tasten, „Ton hören von“, Notizen, Import                                                                                                                                                                                                                                                                                                                                                           |
| `RecordingPicture.tsx`, `useVideoClickHandlers.ts`                                          | Bild oder Mikrofon, groß „10:41:34 Stelle 8:22“ (unter dem Video, beim Ton im Feld); ein Klick spielt und hält an (er wartet 200 ms, ob ein Doppelklick daraus wird, damit die Wiedergabe dabei nicht stockt; das Zeichen dazu, `PlaybackActionSign` von `session`, kommt sofort), Doppelklick oder „Groß ansehen“ zeigt das Video groß (`RecordingVideoLightbox.tsx`: `VideoLightbox` von `session` mit Tempo, „Ton hören von“ und den Strichen der Transkriptzeilen) |
| `model/recording/waveformWindow.ts`; `RecordingWaveform.tsx`, `useWaveformSeeking.ts`       | Wellenform als Regler: Marke bei einem Viertel, der Ausschnitt wandert; Zeiger, ← → (1 s, mit Umschalt 5 s), Pos1, Ende                                                                                                                                                                                                                                                                                                                                                |
| `model/recording/waveformMarks.ts`; `WaveformTilePicture.tsx`, `WaveformOverview.tsx`       | Kacheln von je einem Ausschnitt, Leiste über die ganze Aufnahme, Striche der Zeilen und Bänder der Notizen                                                                                                                                                                                                                                                                                                                                                             |
| `NewTranscriptLineMark.tsx`                                                                 | gestrichelte Marke in der Wellenform: wo die nächste Zeile beginnt; steht ab dem ersten Zeichen still                                                                                                                                                                                                                                                                                                                                                                  |
| `PlaybackControls.tsx`, `PlaybackRateMenu.tsx`, `usePlaybackCommands.ts`, `playbackRate.ts` | „Abspielen“, „− 5 s“, „+ 5 s“, „Tempo“ und ihre Tasten (F4, F8 oder F3, F9 oder F5, F7, Umschalt F7)                                                                                                                                                                                                                                                                                                                                                                   |
| `AudioSourceChoice.tsx`                                                                     | „Ton hören von“ im Feld von `session` (`AudioSourceSelect`, dazu `model/playback/audioSources.ts`): Aufnahmen, die sich mit der offenen überschneiden; läuft die gewählte gerade nicht, sagt es eine Zeile                                                                                                                                                                                                                                                             |
| `QuietPartsSwitch.tsx`                                                                      | „Leises anheben“: der gespeicherte Kompressor der gehörten Aufnahme, die einzige Stelle, an der das entschieden ist                                                                                                                                                                                                                                                                                                                                                    |

Die Stelle meldet der Spieler dem gemeinsamen Abspielstand (`playback`), daher folgt die Marke der Minimap. Auf
einer Lücke springen ← und → der Minimap zur nächsten Aufnahme in der Richtung (`findNextRecordingPoint`).

### Notizen zur Datei (`notes/`)

| Datei                                               | Was sie tut                                                                                                                                                                           |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SourceNotes.tsx`                                   | Abschnitt in der Wiedergabespalte: Notizen der offenen Aufnahme, die gerade geänderten als Felder, Link für eine neue, Hinweis                                                        |
| `SourceNoteRow.tsx`                                 | eine Notiz zum Lesen: abhaken, Klick auf die Zeitspanne spult an ihren Anfang, Klick auf den Text öffnet die Felder                                                                   |
| `SourceNoteEditor.tsx`, `useSourceNoteEditing.ts`   | eine Notiz als Felder: Enter speichert, Esc verwirft, Verlassen speichert; offen bleibt sie, solange der Fokus in der Wiedergabespalte ist                                            |
| `sourceNoteEdits.ts`                                | Store der Notizen, die als Felder stehen: Was getippt ist, bleibt, bis das Projekt es hat, auch wenn das Speichern scheitert und inzwischen eine andere Notiz oder Aufnahme offen ist |
| `useSourceNoteChange.ts`                            | Notizen ändern; was danach mit den Feldern geschieht, gehört zur Änderung und läuft auch nach „Erneut versuchen“ des Bands „Nicht gespeichert“                                        |
| `NewSourceNote.tsx`, `newSourceNoteDrafts.ts`       | neue Notiz, auch über den Befehl `addNote` und von der Zeitachse; der Entwurf bleibt je Aufnahme, bis er angelegt oder abgebrochen ist; schließt das Fenster vorher, wird gefragt     |
| `SourceNoteFields.tsx`, `SourceNoteRangeFields.tsx` | die gemeinsamen Felder: Text, „Von: hier“, „Bis: hier“. Esc im Text bricht ab, F4 spielt auch hier ab                                                                                 |
| `model/sourceNoteRange.ts`                          | reine Rechnung: Zeitspanne setzen und tauschen, Uhrzeit oder Stelle, Reihenfolge                                                                                                      |

### Abtippen (`diary/`)

| Datei                                                                                                                                                 | Was sie tut                                                                                                                                          |
| ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DiaryTranscriptionSheet.tsx`, `SheetBar.tsx`, `DiaryTranscriptionBar.tsx`                                                                            | das Blatt eines Eintrags: links der Scan, rechts der Text; darüber, welcher Eintrag offen ist, und „Ganze Scanseite zeigen“                          |
| `scan/`                                                                                                                                               | linke Hälfte: der Ausschnitt des Rahmens (`DiaryEntryFrameCrop.tsx`) oder die ganze Scanseite (`WholeScanPage.tsx`), Bildunterschrift, Großansicht   |
| `model/diary/diaryEntryTiles.ts`; `DiaryEntryTileStrip.tsx`                                                                                           | je Eintrag des Scans eine Kachel, gefüllt nach Volltext, Kurzform, Nur Scan; ein Klick speichert und öffnet; die Legende zählt zugleich              |
| `DiaryEntryTextFields.tsx`, `DiaryEntryModeChoice.tsx`                                                                                                | rechte Hälfte: Titel eines Kontexts, „Wie viel tippst du ab?“, Hinweis auf einen Treffer in der anderen Form (`SearchHitInOtherEntryModeNote`), Text |
| `model/diary/searchHitInOtherEntryMode.ts`; `SearchHitInOtherEntryModeNote.tsx`, `useSearchHitInOtherEntryMode.ts`                                    | Suchtreffer in der Form, die nicht gewählt ist: der Hinweis, wie lange er steht, und die Rechnung, wo der Treffer besser zu sehen ist                |
| `DiaryEntryRefs.tsx`, `useDiaryEntryRefChanges.ts`, `ReferenceLine.tsx`, `SubjectLink.tsx`                                                            | „Verweist auf“ mit Menü, „Erwähnt in“; Links zu anderen Gegenständen                                                                                 |
| `model/diary/diaryTranscriptionTally.ts`; `DiaryTranscriptionFooter.tsx`, `DiaryTranscriptionTally.tsx`                                               | „Danach:“, „Das Tagebuch ist abgetippt.“ mit Zählung, Weg zur Zeitachse                                                                              |
| `DiaryTranscriptionStepButtons.tsx`, `useDiaryTranscriptionSteps.ts`, `model/diaryTranscriptionOrder.ts`                                              | „Voriger“ und „Nächster Eintrag“, „Fertig“; die Reihenfolge als reine Rechnung                                                                       |
| `model/diary/diaryEntryDraft.ts`; `useDiaryEntryDraft.ts`, `useDiaryEntryDraftSaves.ts`, `useSessionSaveQueue.ts`, `DiaryTranscriptionSaveStatus.tsx` | der getippte Text, sein Speichern und „Speichert…“, „✓ Gespeichert“ oder der Fehler                                                                  |

**Kein Text geht verloren.** Das Blatt speichert der Reihe nach (`useSessionSaveQueue.ts`, `useDiaryEntryDraftSaves.ts`). Kommt ein Text beim Verlassen
nicht an, behält ihn `unsavedDiaryEntryDrafts.ts`, eine Meldung nennt den Eintrag und führt mit „Zum Text“ zurück, und
das Blatt öffnet mit dem Text und speichert ihn noch einmal. Ein Kontexttext aus „Neuen Kontext schreiben…“, den
niemand öffnet, verschwindet mit dem Verlassen des Raums (`diary/contextText/unopenedContextTexts.ts`).

### Fotos beschreiben (`photo/`)

Das Motiv-Blatt (`?source=<Foto>`) ist das Abtipp-Blatt mit weniger Teilen: Bild links, Feld „Bildbeschreibung“ rechts.
Beschreiben ist freiwillig, nichts davon steht in „Offen“. Der Text steht im Einsatztranskript beim Bild, ist dort der
Alternativtext und wird in beiden Suchen gefunden.

Ein **Foto** ist eine Datei. Ein **Motiv** (`photoSubject`) ist, was einmal zählt: ein einzelnes Foto oder ein **Stapel**
von Fotos, die dasselbe zeigen. Ein Motiv hat die Uhrzeit des obersten Fotos und eine Beschreibung, die an diesem Foto
steht. Gespeichert ist ein Stapel wie ein weiteres Bild einer Tagebuchseite (`Source.mainImageId`);
was dabei mit Beschreibungen und Uhrzeiten geschieht, steht in `apps/desktop/src/main/diary/page-images.ts`.

Wer ein Foto öffnet, steht gleich im Text. Bekommt das offene Foto nur ein anderes Motiv (gestapelt, gelöst, rückgängig
gemacht), geht der Fokus auf die Hälfte mit dem Text, nicht ins Feld (`useWasPhotoOpenBefore.ts`): Dort gilt `Strg+Z` dem
Stapel, im Feld gälte es dem Getippten.

| Datei                                                                                                                                                                              | Was                                                                                                                                                                                                                                                                                                                  |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PhotoSubjectSheet.tsx`                                                                                                                                                            | das Blatt; darin Leiste (`…Bar`), Bild (`PhotoPicture`), Knöpfe (`…StepButtons`), Zeile darunter (`…Footer`)                                                                                                                                                                                                         |
| `PhotoTileStrip.tsx`, `PhotoStackActions.tsx`                                                                                                                                      | Kacheln eines Stapels, eine je Foto; bei einem Foto unter dem obersten „Nach oben legen“ und „Aus dem Stapel lösen“                                                                                                                                                                                                  |
| `model/photoSubjectOrder.ts`, `usePhotoSubjectSteps.ts`                                                                                                                            | Reihenfolge (nach Uhrzeit, ohne Uhrzeit zuletzt); „Nächstes Motiv“, „Zum nächsten ohne Beschreibung“                                                                                                                                                                                                                 |
| `ImageDescriptionField.tsx`                                                                                                                                                        | das Feld, auch im Blatt eines Bilds, das Kontext ist; nach einem Suchtreffer sind die gesuchten Worte darin markiert                                                                                                                                                                                                 |
| `PreviousPhotoSubjectOffers.tsx`, `PreviousPhotoSubjectPreview.tsx`, `usePhotoStackChanges.ts`                                                                                     | unter dem Feld eine Gruppe: das Motiv davor klein (Bild, Kürzel, gekürzte Beschreibung) und die Angebote: „Mit F-002 stapeln“ (das Motiv davor, gleiches Gerät; auch bei einem unteren Foto, dann der ganze Stapel), solange es leer ist auch „Beschreibung von F-002 übernehmen“; Stapeln speichert zuerst den Text |
| `useImageDescriptionDraft.ts`, `imageDescriptionDraftMemory.ts`, `useSaveImageDescriptionFunction.ts`, `useSavingImageDescriptionOnLeaving.ts`, `unsavedImageDescriptionDrafts.ts` | Entwurf und Speichern wie beim Abtippen; ein Text, der nicht ankam, bleibt erhalten                                                                                                                                                                                                                                  |

### Kontext (`context/`)

| Datei                                                                     | Was sie tut                                                                                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ContextFileSheet.tsx`, `ContextDetailField.tsx`                          | Blatt einer Datei, die Kontext ist (Foto, PDF, Scan), mit „Titel“, „Entstanden“ und bei Bildern „Bildbeschreibung“ |
| `diary/contextText/`: `ContextTextRemoval.tsx`, `unopenedContextTexts.ts` | „Text löschen…“; leere Kontexttexte verschwinden von selbst                                                        |

Kontext mit einem Eintrag (umrahmt auf einem Scan, oder Text ohne Scan) öffnet das Blatt aus `diary/`.

### Import (`import/`)

`openRecordingTranscriptImport` im Store (Befehl `importRecordingTranscript`, Knopf „Transkript importieren…“) zeichnet den Dialog. Er
fragt sofort mit dem Systemdialog nach der Datei und bleibt unsichtbar, bis eine gewählt ist; wird der Systemdialog
abgebrochen, ist er wieder weg. Gelesen wird die Datei zweimal: für die Vorschau und beim Import.

| Datei                                                           | Was sie tut                                                                                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RecordingTranscriptImportDialog.tsx`, `useImportDialog.ts`     | der Dialog; sein Zustand: Datei, Wahl, Rückfrage, Import. Er schließt erst sein Element, damit der Fokus zurückgeht                                                           |
| `useRecordingTranscriptFile.ts`                                 | Datei erfragen und ihre Vorschau lesen, auch „Andere Datei…“                                                                                                                  |
| `RecordingTranscriptImportForm.tsx`, `UnusableFileMessage.tsx`  | Inhalt mit einer brauchbaren Datei; warum eine Datei nichts zu importieren hat                                                                                                |
| `ImportDialogActions.tsx`, `RecordingTranscriptFormatsHelp.tsx` | Fuß mit Hauptknopf; links darin der Link „Welche Formate gehen?“ (`explanationLink` des `Dialog`), der am Link ein Blatt „Unterstützte Formate“ öffnet (`ExplanationPopover`) |
| `ReplaceTranscriptLinesDialog.tsx`                              | Rückfrage vor dem Ersetzen, über dem Dialog                                                                                                                                   |
| `useRecordingTranscriptImportMutation.ts`, `importTexts.ts`     | der Import als ein Schritt; Texte aus Zahlen, auch die Meldung mit „Rückgängig“; hebt die erste neue Zeile hervor, die danach den Fokus bekommt                               |
| `model/unreadImport.ts`; `UnreadImportBar.tsx`                  | Leiste über den Zeilen, solange importierte ungelesen sind: „Zur nächsten“, „Alle als gelesen markieren“                                                                      |

### Zeilen einer Aufnahme (`recordingTranscript/`)

`RecordingTranscriptPane` bekommt vom Raum `sessionView`, `source` und `player` und sonst nichts. Je Aufnahme entsteht es
neu (`key`), damit Entwürfe, Zeilen auf dem Weg ins Projekt und die Rollposition zur Aufnahme gehören.

| Datei                                                                                                                                                | Was sie tut                                                                                                                                                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `RecordingTranscriptPane.tsx`                                                                                                                        | Leiste, Leiste der ungelesenen Importzeilen (`import/`), Liste, Eingabezeile, Tastenleiste; Alt + ↑/↓ durch die eigenen Zeilen                                                                                                                                                                                                                                                                |
| `RecordingTranscriptBar.tsx`                                                                                                                         | Kürzel, „38 Zeilen“, Marke „Ton von A-01“, Schalter „Andere Spuren zeigen“ (aus ohne Platz auf der Zeitachse)                                                                                                                                                                                                                                                                                 |
| `ConcurrentRecordings.tsx`                                                                                                                           | „Läuft gleichzeitig: A-01“ in der Leiste; ein Klick öffnet die Aufnahme im selben Moment                                                                                                                                                                                                                                                                                                      |
| `TranscriptLineList.tsx`, `useActiveTranscriptLineFollowing.ts`                                                                                      | Liste, unten ausgerichtet; läuft der Wiedergabe nach, bis man selbst rollt („Zur Stelle“ schaltet es wieder ein)                                                                                                                                                                                                                                                                              |
| `TranscriptLineRow.tsx`                                                                                                                              | eine eigene Zeile: Zeit (Knopf, spult), „Zeit hierher“ (bei Zeiger oder Fokus in der Zeile), Sprecher, Text (Klick nimmt sie in Arbeit), Streifen einer ungelesenen Importzeile; die Tooltips teilt sich die Liste (`TranscriptLineTooltips.tsx`)                                                                                                                                             |
| `TranscriptLineEditor.tsx`, `useTranscriptLineDraft.ts`, `useEditedTranscriptLineCommands.ts`                                                        | Zeile in Arbeit: Felder, „Zeit hierher“, „Hier teilen“, „Zeile löschen“; gespeichert wird beim Verlassen, nur was sich geändert hat, und sobald das Fenster in den Hintergrund geht (`useSavingEditedTranscriptLineWhenWindowLeaves.ts`) oder sich ein Dialog öffnet, etwa das große Video; in beiden Fällen bleibt die Zeile in Arbeit                                                       |
| `transcriptLineEdit.ts`, `editedTranscriptLineActions.ts`                                                                                            | welche Zeile in Arbeit ist und wie man zur nächsten kommt (außerhalb von React, jeder Weg speichert zuerst); Teilen und Löschen                                                                                                                                                                                                                                                               |
| `useSetClosedTranscriptLineTimeToPosition.ts`, `useSetTranscriptLineTimeToPositionFunction.ts`, `transcriptLineTimeCorrection.ts`                    | „Zeit hierher“ auf geschlossenen Zeilen: danach geht der Fokus zum Knopf der nächsten noch nicht korrigierten Zeile, auch wenn die korrigierte nach unten gerückt ist                                                                                                                                                                                                                         |
| `unsavedTranscriptLineEdits.ts`, `useUnsavedTranscriptLineToast.ts`                                                                                  | getippter Text, den das Projekt (noch) nicht hat: steht schon in der verlassenen Zeile, solange er unterwegs ist, und überlebt das Verlassen der Aufnahme; scheitert das Speichern woanders, führt eine Meldung mit „Zur Zeile“ zurück                                                                                                                                                        |
| `model/recordingTranscript/newTranscriptLineDraft.ts`; `NewTranscriptLineRow.tsx`, `TranscriptLineSpeakerInput.tsx`, `useNewTranscriptLineTyping.ts` | Eingabezeile: Zeit läuft 1,5 s (mal Tempo) vor der gehörten Stelle, nie vor den letzten Sprung oder die vorige Zeile (`model/recordingTranscript/newTranscriptLineTime.ts`), und friert beim ersten Zeichen ein; „B1: “ wandert ins Sprecherfeld, „: “ leert es (Rücktaste holt es zurück), Entwurf liegt im Store und bleibt mit Text über den Neustart (`storedNewTranscriptLineDrafts.ts`) |
| `useNewTranscriptLineCreation.ts`                                                                                                                    | Enter zeigt die Zeile sofort und legt sie der Reihe nach an; schlägt es fehl, steht der Text wieder im Feld und der Grund über der Zeile                                                                                                                                                                                                                                                      |
| `model/recordingTranscript/externalTranscriptItems.ts`; `ExternalTranscriptItemRow.tsx`                                                              | was zur selben Zeit woanders steht (Beginn und Zeilen anderer Aufnahmen, Fotos, Tagebuch), als Link dorthin; ein Foto zeigt seine Bildbeschreibung und öffnet das Motiv-Blatt                                                                                                                                                                                                                 |
| `RecordingTranscriptKeyBar.tsx`, `EmptyRecordingTranscriptMessage.tsx`                                                                               | Tastenleiste (Tasten aus dem Befehlsregister, wechselt bei einer Zeile in Arbeit); Aufnahme ohne Zeilen                                                                                                                                                                                                                                                                                       |
| `model/transcriptLines.ts`, `useTranscriptLineChangeFunction.ts`                                                                                     | reine Rechnung (Sprecher vorweg, Teilen mit geschätzter Zeitmarke, Zeile an einer Stelle); Änderung mit Antwort als Promise                                                                                                                                                                                                                                                                   |

**Viele Zeilen.** Die Liste zeichnet alle Zeilen (kein virtuelles Rollen); Zeilen außer Sicht überspringt der Browser
(`content-visibility: auto`). Was sie schnell hält, darf nicht verloren gehen:

- Eine Zeile zeichnet nur neu, wenn sich ihre Zeile ändert (`memo`). Die aktive Zeile (an der Stelle der Wiedergabe) setzt
  `useActiveTranscriptLineFollowing` als Attribut `data-active` am Element, ohne React.
- Auch die Funktionen, die eine Zeile bekommt (`onSetTranscriptLineTimeToPosition`), müssen von Zeichnung zu Zeichnung dieselben
  bleiben, sonst zeichnet jeder Wechsel des Fokus alle Zeilen neu (gemessen: 170 statt 50 ms). Der React Compiler
  übergeht still manche Funktion, etwa mit Vorgabewerten im zerlegten Parameter; bei Zweifel nachmessen.
- Die Liste ist ein Block und keine Flex-Spalte, und ob sie leer ist, sagt `data-without-rows` statt `:empty`.
  Mit `:empty` gestaltet der Browser bei jeder neuen Zeile alle Zeilen neu.
- Kein `querySelector` über die ganze Seite je gebundener Taste (`commands/binding.ts` fragt die Dialogliste des
  Browsers und sucht nach offenen Popovern einmal je Tastendruck).

Gemessen am 22.12.2026 in Electron (Galerie `transcription-transcript-many-lines`, 3000 Zeilen, Wiedergabe läuft
und meldet jedes Bild, Xvfb ohne Grafikkarte): ein Zeichen in der neuen Zeile 3,7 ms (p95 4,9, höchstens 5,6), in
einer Zeile in Arbeit 5,1 ms (p95 6,2, höchstens 8,3), kein Bild länger als 25 ms; Enter 41 ms; Alt + ↑ unter 1 ms.
Vorher 13 ms, 51 ms und 263 ms. Das Skript der Messung liegt in den Projektdateien (`stufe-6/aufgaben/messung-c.ts`).

Noch einmal gemessen in der gebauten App mit dem echten Spieler (ffmpeg-Video von 20 Minuten läuft, 3000 importierte
Zeilen im Abstand von 0,38 s, die Liste läuft mit; `stufe-6/aufgaben/messung-g.ts`): ein Zeichen in der neuen Zeile
2,9 ms (p95 4,4, höchstens 5,2), in einer Zeile in Arbeit 5,5 ms (p95 6,5), Bildabstand im Median 16,7 ms; Enter
11 ms. Jeder Wechsel der gehörten Zeile kostet einmal 30 bis 70 ms (der Browser legt die Liste neu aus). Das merkt
man erst, wenn Zeilen dichter als etwa zehn je Sekunde liegen: mit 3000 Zeilen in zwei Minuten fällt die Wiedergabe
auf 15 bis 20 Bilder je Sekunde. Echte Mitschriften sind nie so dicht; käme es doch vor, wäre das der Anlass für
virtuelles Rollen.

## Kleine Fenster

Der Entwurf ist für 1440 × 900 gezeichnet. Darunter geben Liste und Wiedergabespalte nach, damit das Textfeld der
Eingabezeile seinen Platz behält: `Room.module.css` macht den Bereich unter der Minimap zum Container, die Liste
(232 bis 262 px) und die Wiedergabespalte (320 bis 380 px) messen sich mit `cqi` an ihm. Bei 1280 × 800 bleiben den
Zeilen so 512 px. Die Spalte der Zeilen ist selbst ein Container (`recording-transcript`): unter 560 px rücken
Eingabezeile und Tastenleiste enger, der Knopf „Zeile anlegen“ nennt seine Taste nicht mehr, und die Tastenleiste
lässt „Zeile … in Arbeit“ weg. Hinweise der Tastenleiste, die nicht passen, fallen ganz weg (nie halb), „Alle
Tasten“ bleibt immer stehen. Galerie: `transcription-transcript-window-1280x800`, `-1280x720`, `-1024x576`,
`transcription-transcript-line-editing-window-…`. Darunter
ordnet sich der Raum um, bis zur kleinsten Fenstergröße mit Zoom (1280 × 720 bei 125 %, also 1024 × 576): Das Textfeld steht dann unter Zeit und Sprecher,
beim Abtippen der Scan über dem Text.

## Große Fenster

Was breiter ist als im Entwurf, kommt vor allem dem Bild zugute. Die Wiedergabespalte bekommt drei Viertel der
zusätzlichen Breite, höchstens so viel, dass alles unter dem Video samt zwei kurzen Notizen ohne Scrollen
zu sehen ist (`RecordingPane.module.css`). Dafür stehen in einer breiten Spalte „Ton hören von“ neben den Knöpfen und
„Fertiges Transkript?“ neben den Notizen; bei einer Tonaufnahme endet sie bei 900 px. Die Wellenform wird in hohen Fenstern etwas
höher (72 bis 112 px). Bei 2560 × 1340 ist das Video so 1170 px breit (im Entwurf 345).

Das Blatt beim Abtippen ist so breit wie sein Platz, höchstens 1560 px, und teilt sich immer 11 : 9 in Scan und Text. Es
hängt nie vom Bild ab, damit es von Eintrag zu Eintrag ruhig steht. Der Ausschnitt passt ganz in seine Hälfte, solange die Tagebuchseite
damit mindestens 480 px breit bliebe (bis 15 % darunter wird noch eingepasst, damit nichts für ein paar Pixel rollt); sonst
rollt er (`DiaryEntryFrameCrop.module.css`). Galerie: `transcription-recording-video-window-2560x1340`,
`transcription-diary-window-2560x1340`.

## Zustände

In der Galerie unter `rooms/transcription`: `transcription-room-loading`, `-error`, `-empty`, `-missing`;
`transcription-list-default` (Entwurf `text-mitschreiben`), `-filtered`, `-search`, `-search-empty`, `-no-context`;
`transcription-notes-default`, `-new`, `-editing`, `-empty`, `-many`, `-off-axis`, `-missing-original`, `-error`.

`transcription-import-default` (Entwurf `text-import`), `-first-lines`, `-with-speakers`, `-dropped`, `-formats`,
`-error`, `-no-line-inside`, `-running`, `-confirm-replace`.

`transcription-transcript-default` (Entwurf `text-mitschreiben`), `-line-editing` (`text-zeile`), `-empty` (`text-leer`),
`-line-time-correction`, `-recording-starts`, `-external-transcript-items-off`, `-unread-import`, `-many-lines` (3000 Zeilen), `-missing-original`, `-error`.
Laden und Fehler des Einsatzes zeigt die Route in `shell`, wie in jedem Raum.
Wiedergabespalte: `transcription-recording-video` (Entwurf `text-mitschreiben`), `-audio`, `-playing`, `-other-sound`,
`-missing-original`, `-unplayable`, `-loading`, `-waveform-error`, `-long-names`.

## Tests

`apps/desktop/test/renderer/rooms/transcription/`: Gegenstand und Vorgabe, Store, Zeilen der Liste, Suche,
Minimap, Notizen, und der Raum im Ganzen (Ankunft, ersetzte Adresse, Filter, Suche, Umordnen mit der Tastatur).
Wiedergabe: `room-transcription-recording-player.test.ts` (Spieler an einem Ersatzmedium),
`-waveform-window`, `-audio-sources`, `-settings`, `-minimap-seek`, `-context-positions` (reine Rechnung), `room-transcription-recording.test.tsx` (Spalte im Raum: Tasten,
Zeiger, Tonquelle, Zustände, Minimap). Jeder Test, der eine Aufnahme im Raum öffnet, ruft vorher
`standInForPlayersAndWebAudio()`: happy-dom hat kein Web Audio, und ohne `readyState` bliebe der Spieler bei „lädt“.

`apps/desktop/test/e2e/transcription.e2e.ts` (läuft mit `vp run e2e`, braucht ffmpeg): die gebaute App mit echten
Aufnahmen, die ffmpeg erzeugt: einsammeln, Rahmen ziehen, abspielen, Zeile anlegen, bei Tempo 1,5 den Abstand des
fremden Tons zum Bild messen (höchstens 0,3 s; gemessen 0,05 bis 0,08 s), SRT importieren, Eintrag abtippen,
Neustart. `transcription-notes-context.e2e.ts`: Notiz, Kontext schreiben und am Griff umordnen, Hinweg zur Zeitachse und
zurück, Neustart am Eintrag.
`transcription-resilience.e2e.ts`: schnelles Tippen, eine veraltete Meldung mit „Rückgängig“, eine gesperrte
Projektdatei und das Schließen des Fensters mitten im Wort (Zeile, neue Zeile, Notiz, Eintrag; auch mit gesperrter
Projektdatei).

`room-transcription-transcript-lines.test.ts` und `room-transcription-external-transcript-items.test.ts`: die reine Rechnung der Zeilen.
`room-transcription-transcript.test.tsx`: die Zeilen im Raum mit Tastatur und Zeiger (anlegen, Reihenfolge, Fehler,
in Arbeit nehmen, Enter, Esc, Alt + Pfeil, „Zeit hierher“, teilen, löschen, gelesen markieren, Original fehlt).

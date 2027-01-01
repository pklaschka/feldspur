# Raum „Zeitachse“

**Wofür:** alles, was ein Einsatz hält, auf einer Achse der Zeit sehen, die Uhren der Geräte abgleichen, das Tagebuch
einordnen und Widersprüche entscheiden, jede dieser drei Aufgaben unter ihrer eigenen Adresse.
Vorlage ist der Entwurf (`docs/redesign/entwurf`, Bildschirme
`zeitachse…`).

**Nach außen** (`index.ts`): die Raum-Komponente `TimelineRoom`, die Befehle `TIMELINE_COMMANDS`, die Adressen der
Aufgaben `TIMELINE_TASK_PATHS` (Typ `TimelineTaskId`) und für die Routen in `shell/router.tsx` je Aufgabe ihre Komponente
(`DeviceClockTask`, `DiaryTask`, `DecisionsTask`) und das Lesen ihrer Werte nach dem `?` (`parseDiaryTaskSearch`,
`parseDecisionsTaskSearch`).

## Aufbau

| Datei                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Was sie tut                                                                                                                                                                                                            |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`; `playback/useTimelinePlayback.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | liest die Ansicht des Einsatzes, legt die Steuerung der Achse an, setzt Minimap, Leiste und Spuren zusammen; die Wiedergabe der Achse und den Befehl „Abspielen“ hängt `useTimelinePlayback` an                        |
| `model/axis/axis.ts`, `model/axis/ruler.ts`; `axis/`: `useDrawnTicks.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | reine Rechnung: Zoom, Rollen, Schritte des Lineals und welche seiner Striche gezeichnet werden (Zeitraum und Anteile der Achse: `axisRange.ts` in `model`)                                                             |
| `model/tracks.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | reine Rechnung: welche Datei auf welcher Spur liegt, wohin die Pfeiltasten führen                                                                                                                                      |
| `axis/`: `timelineViewport.ts`, `useTimelineViewport.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `TimelineViewport`: Zoom und Rollen außerhalb von React; der Hook legt sie je Einsatz an, merkt sie sich und hält die Abspielmarke im Bild                                                                             |
| `axis/`: `TimelineMinimap.tsx`, `MinimapFrame.tsx`, `minimapFrameDrag.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | die Minimap aus `session` (`Minimap`) mit einem Rahmen darauf, der der Rollbalken der Spuren ist                                                                                                                       |
| `axis/tracks/useOccupiedRange.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | von wann bis wann gerade etwas auf der Achse steht; so weit lässt sie sich rollen                                                                                                                                      |
| `TimelineToolbar.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Leiste über der Achse: Abspielen, Uhrzeit, „Episoden zeigen“, Zeichenerklärung, Zoom                                                                                                                                   |
| `axis/tracks/`: `Timeline.tsx`, `TimelineTrack.tsx`, `TimelineItemButton.tsx`, `CollapsedTimelineTrack.tsx`; `axis/Ruler.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | Lineal, Spur je Gerät mit Kopf „Gerät und Uhr“, was auf der Spur liegt                                                                                                                                                 |
| `axis/tracks/itemElement.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | woran man ein Ding der Spuren im Dokument findet (`ITEM_ID_ATTRIBUTE`, `getItemSelector`), für Spuren und Seitenleiste                                                                                                 |
| `axis/tracks/EnvelopeCanvas.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Hüllkurve einer Tonspur, gemalt in den Balken der Aufnahme (die Rechnung liegt in `renderer/model/playback/envelope.ts`)                                                                                               |
| `axis/tracks/TimelineItemHoverCard.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | eine Karte für alle Dinge der Spuren: Name, Datei, Zeiten, Hinweis auf den Doppelklick                                                                                                                                 |
| `model/open.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | wohin ein Doppelklick führt                                                                                                                                                                                            |
| `model/axis/episodes.ts`; `axis/episodes/`: `EpisodeTrack.tsx`, `EpisodeTrackItem.tsx`, `EpisodeMenu.tsx`, `useEdgeMove.ts`, `useEpisodesSwitchMutation.ts`; `useSessionChangeMutation.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Zeile „Episoden“: Balken mit Griffen, Zwischenzeiten, laute Stellen, Menü; die Mutationen dazu; „Episoden zeigen“                                                                                                      |
| `Legend.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Zeichenerklärung: ein Blatt unter seinem Knopf, auch über das Hilfe-Menü                                                                                                                                               |
| `model/timelineProgress.ts`; `tasks/taskPanel/`: `TaskPanel.tsx`, `TaskPanelHeader.tsx`, `TaskTabs.tsx`, `TaskProgressLead.tsx`, `tasks.ts`, `useTaskCommands.ts`; `tasks/taskParts/TaskLead.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Arbeitsbereich unter den Spuren: Aufgaben als Links mit Zahl und Tooltip, Tasten 1 bis 3, Kopf mit Werkzeugen, Hilfe und Einklappen je Aufgabe, darunter ihr Satz; kennt als Einziges alle Aufgaben (`TIMELINE_TASKS`) |
| `model/taskPaths.ts`; `useOpenTask.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Adressen und Kennungen der Aufgaben, welche offen ist, der Weg zu „Uhren“: für alle im Raum und für `shell`                                                                                                            |
| `tasks/taskParts/`: `TaskHelp.tsx`, `TaskPanelFlowHeader.tsx`, `useTaskSessionView.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Bausteine, die eine Aufgabe benutzt, ohne den Arbeitsbereich zu kennen: Blatt „Wie funktioniert das?“; Kopf eines Ablaufs mit Titel und Satz, wahlweise mit Weg zurück zu „Uhren“; Ansicht des Einsatzes               |
| `model/deviceClocks/shownFlow.ts`, `model/deviceClocks/deviceClockProgress.ts`; `tasks/deviceClocks/`: `DeviceClockTask.tsx`, `DeviceClockTaskTools.tsx`, `DeviceClockTaskLead.tsx`, `DeviceClockHelp.tsx`, `AnalysisErrorNote.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Aufgabe „Uhren“ (`…/timeline/clocks`): Tabelle oder Ablauf an ihrer Stelle; Werkzeuge, Satz und Hilfe für den Arbeitsbereich; welcher Ablauf gezeigt wird (`findShownFlow`)                                            |
| `tasks/diary/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Aufgabe „Tagebuch“ (`…/timeline/diary`): Scanseiten, Rahmen, Einträge; Aufbau im Abschnitt „Aufgabe ‚Tagebuch‘“                                                                                                        |
| `tasks/decisions/`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Aufgabe „Zu entscheiden“ (`…/timeline/decisions`): Liste der offenen Entscheidungen, Seitenleiste des Widerspruchs, Tasten; siehe „Zu entscheiden“ unten                                                               |
| `model/deviceClocks/deviceClockOffset.ts`; `tasks/deviceClocks/table/`: `DeviceClockTable.tsx`, `DeviceClockRow.tsx`, `DeviceClockName.tsx`, `DeviceClockBasis.tsx`, `DeviceClockMenu.tsx`, `DeviceClockOffsetRow.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Uhrentabelle: Zeile je Gerät, Abweichung von Hand, „Uhr stimmt“, Referenzuhr                                                                                                                                           |
| `tasks/deviceClocks/`: `AnalysisSearch.tsx`, `useAnalysis.ts`, `anchorSearchIssueMessage.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | „Vorschläge aus den Tonspuren suchen“: Knopf, Fortschritt, „Abbrechen“; die Mutation dazu; warum nichts zu vergleichen war                                                                                             |
| `model/deviceClocks/proposals.ts`; `tasks/deviceClocks/`: `ClearProposalsButton.tsx`; `tasks/deviceClocks/table/`: `useCurrentDeviceId.ts`, `DeviceClockActions.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Vorschläge in der Uhrentabelle: „Übernehmen“, „Vorschlag verwerfen“ (Menü), „Alle eindeutigen übernehmen“                                                                                                              |
| `model/stereoPair.ts`, `model/deviceClocks/stereoPairChecks.ts`; `tasks/deviceClocks/stereoPairCheck/`: `stereoPlayers.ts`, `useStereoPairPlayer.ts`, `StereoPairCheck.tsx`, `useProposalCheck.ts`, `ProposalCheckFlow.tsx`, `useAnchorCheck.ts`, `AnchorCheckFlow.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | „Zur Kontrolle anhören“: die zwei Aufnahmen eines Vorschlags oder eines gesetzten Ankers, links und rechts; Bereich im Arbeitsbereich                                                                                  |
| `model/anchorPoints.ts`; `tasks/deviceClocks/anchorFlow/`: `AnchorFlow.tsx`, `AnchorPointPane.tsx`, `DeviceClockPointPane.tsx`, `ReferencePointPane.tsx`, `ObservedTimeSenseChoice.tsx`, `framePicker/FramePicker.tsx`, `framePicker/MediaScrubber.tsx`, `FilePicker.tsx`, `AnchorFlowResult.tsx`, `useAnchorFlowDevice.ts`, `useAnchorFlowPlayback.ts`, `useAnchorFlowReference.ts`, `usePendingAnchorOnAxis.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | „Anker setzen“: zwei Stellen nebeneinander, was daraus folgt, Genauigkeit und Notiz                                                                                                                                    |
| `model/observedTimePrecision.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Wie genau eine gelesene oder gehörte Uhrzeit getippt wurde: für „Anker setzen“ und die Seitenleiste einer Datei                                                                                                        |
| `model/anchors.ts`; `axis/anchors/`: `AnchorMark.tsx`, `AnchorLink.tsx`, `AnchorCard.tsx`, `anchorNote.ts`, `useAnchorCard.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Gesetzte Anker auf der Achse: Marke an jedem Ende, gestrichelte Linie dazwischen, Karte zum Ansehen und Löschen; ihre Notiz oder was die Analyse fand.                                                                 |
| `model/anchorRefinement/anchorRefinement.ts`, `model/anchorRefinement/anchorPlace.ts`, `model/anchorRefinement/loudSpot.ts`, `model/anchorRefinement/refinementDraft.ts`, `model/anchorRefinement/waveformTiles.ts`, `model/anchorRefinement/waveformShape.ts`, `model/anchorRefinement/anchorRefinementTicks.ts`; `tasks/deviceClocks/anchorRefinement/`: `useAnchorRefinement.ts`, `useLoudSpotChoice.ts`, `useRefinementDraft.ts`, `AnchorRefinementFlow.tsx`, `AnchorPlaceText.tsx`, `mediaPlaceText.ts`, `AnchorRefinementOutcome.tsx`, `AnchorRefinementControls.tsx`, `AnchorRefinementResult.tsx`; `tasks/deviceClocks/anchorRefinement/waveforms/`: `AnchorRefinementTicks.tsx`, `AnchorRefinementWaveforms.tsx`, `WaveformPicture.tsx`, `useWaveformTiles.ts`, `devicePixelSize.ts`; `tasks/deviceClocks/anchorRefinement/anchorPlaceStrip/`: `AnchorPlaceStrip.tsx`, `AnchorPlaceSlider.tsx`, `useStripPointerHandlers.ts`, `AnchorPlaceLane.tsx` | Feinabgleich eines Ankers im Arbeitsbereich: zwei Wellen, die Umrisslinie wird gezogen; automatisch ausrichten, anhören, übernehmen.                                                                                   |
| `EmptyTimelineMessage.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | was der Raum sagt, solange nichts auf der Achse liegt, mit Weg ins Material; darunter der Arbeitsbereich                                                                                                               |
| `store.ts`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | was der Raum sich merkt: Zoom und Rollstand beim Verlassen, offener Ablauf (Typen in `model/rememberedViewport.ts` und `model/taskPanelFlow.ts`), Anker im Entstehen, eben abgeglichene Uhren                          |
| `model/axis/placementPreview.ts`; `axis/placementPreview/`: `useGetPlacementPreview.ts`, `TimelineItemGhost.tsx`, `PendingAnchorMark.tsx`, `PlacementChangeLabel.tsx`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Vorschau auf der Achse, wenn sich eine Uhr ändert: erste Stelle, Umrisse vorher oder nachher, „rückt … Min. später“                                                                                                    |

## Teile des Raums und ihre Namen

Von Zuri gewählt (Review #386, Entwürfe mit Varianten: https://claude.ai/artifact/RHxWbNJRqEdBV5yF3Xy9oY und
https://claude.ai/artifact/RTVksNbC1Roao5s3SpgNfS). Neue Teile
bekommen ihren Namen genauso: erst Vorschlag mit Varianten, dann bauen. Was dazu gehört, teilt ein Wort
(`Timeline…`, `Track…`, `DeviceClock…`); „Uhr“ heißt im Code immer `deviceClock`.

| Teil auf dem Bildschirm                                                     | Name im Code                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Übersicht oben: der ganze Einsatz in einer Zeile                            | `TimelineMinimap`, ihre Zeile `Minimap` (`session`), mit einem Strich je Episode                                                                                                                                             |
| Rahmen in der Minimap: der sichtbare Ausschnitt                             | `viewport…` (`viewportStartAxisFraction`)                                                                                                                                                                                    |
| Zoom und Rollstand der Zeitachse                                            | `class TimelineViewport`, `useTimelineViewport()`, beim Verlassen gemerkt `RememberedViewport`                                                                                                                               |
| Leiste über den Spuren: Abspielen, Uhrzeit, Episoden, Zoom                  | `TimelineToolbar`                                                                                                                                                                                                            |
| Rollender Bereich mit Lineal und allen Spuren                               | `Timeline`                                                                                                                                                                                                                   |
| Lineal mit Uhrzeiten                                                        | `Ruler`, `tick…`                                                                                                                                                                                                             |
| Eine Spur: ein Gerät mit allem, was darauf liegt                            | Komponente `TimelineTrack`, Daten `Track`                                                                                                                                                                                    |
| Kopf einer Spur links: Gerät und Uhr                                        | `TimelineTrackHeader`, `TRACK_HEADER_ATTRIBUTE`                                                                                                                                                                              |
| Bahn rechts vom Kopf, auf der die Dinge liegen                              | `trackLane`                                                                                                                                                                                                                  |
| Ein Ding auf einer Spur: Aufnahme, Foto, Tagebucheintrag                    | `TimelineItem`, `TimelineItemButton`; Arten `recording`, `moment`, `diaryEntry`                                                                                                                                              |
| Karte beim Überfahren eines Dings                                           | `TimelineItemHoverCard`                                                                                                                                                                                                      |
| Uhrstand unter dem Gerätenamen (auch im Material)                           | `DeviceClockStatus` (in `ui`, Typ `DeviceClockState` in `shared/api`)                                                                                                                                                        |
| Zeile „Episoden“ über den Spuren                                            | `EpisodeTrack`, eine Episode darin `EpisodeTrackItem`                                                                                                                                                                        |
| Zeile „Aufnahmen, zum Vergleich“ im Tagebuch-Modus (`focus="diary"`)        | `CollapsedTimelineTrack` (von Zuri gewählt, #413)                                                                                                                                                                            |
| Laute Stelle in einer Lücke                                                 | `LoudSpotMark`                                                                                                                                                                                                               |
| Arbeitsbereich unter den Spuren mit Reitern                                 | `TaskPanel` (in der Oberfläche „Arbeitsbereich“)                                                                                                                                                                             |
| Uhrentabelle im Arbeitsbereich                                              | `DeviceClockTable`, `DeviceClockRow`, `DeviceClockName`, `DeviceClockBasis`, `DeviceClockMenu`, …                                                                                                                            |
| Was für eine Weile an die Stelle der Aufgabe tritt                          | `TaskPanelFlow` im Store (`startFlow`, `endFlow`); Arten `proposalCheck`, `anchorCheck`, `anchor`, `anchorRefinement`                                                                                                        |
| Eine Aufgabe, also ein Reiter                                               | `TIMELINE_TASKS`, `TimelineTaskId`, `TaskTabs`; ihre Adresse `TIMELINE_TASK_PATHS`; je Aufgabe `DeviceClockTask`, `DiaryTask`, `DecisionsTask`, dazu `…TaskTools`, `…TaskLead`, `…Help`                                      |
| Kopfzeile des Arbeitsbereichs, Kopfzeile eines Ablaufs                      | `TaskPanelHeader`, `TaskPanelFlowHeader`                                                                                                                                                                                     |
| Satz einer Aufgabe unter ihrem Kopf, in jedem Zustand                       | `TaskLead`; offen, getan oder „Die Zeitachse steht.“: `TaskProgressLead`                                                                                                                                                     |
| „Zur Kontrolle anhören“                                                     | `StereoPairCheck`; Vorschlag: `ProposalCheckFlow`, `useProposalCheck()`; gesetzter Anker: `AnchorCheckFlow`, `useAnchorCheck()`, `AnchorCheck`                                                                               |
| Zwei Aufnahmen, eine je Ohr                                                 | `StereoPair`, `StereoPairSide`, Seiten `left` und `right`, `useStereoPairPlayer()`; der Moment in beiden Dateien: `StereoPairPoints`                                                                                         |
| Gemeinsame Wiedergabe schweigt, solange ein Ablauf selbst spielt            | `usePlayer(…, isMuted)`                                                                                                                                                                                                      |
| „Anker setzen“                                                              | `AnchorFlow`, rechte Spalte `AnchorFlowResult`                                                                                                                                                                               |
| Eine Stelle: Datei und Punkt darin                                          | `AnchorPoint`; `deviceClockPoint` (Datei des Geräts), `referencePoint` (bekannte Uhrzeit)                                                                                                                                    |
| Die zwei Spalten                                                            | `DeviceClockPointPane`, `ReferencePointPane`                                                                                                                                                                                 |
| Bild oder Video mit Reglerzeile, Reglerzeile, Knopfreihe zur Wahl der Datei | `FramePicker`, `MediaScrubber`, `FilePicker`                                                                                                                                                                                 |
| „Wie genau triffst du den Moment?“                                          | `AnchorPrecision`, `ANCHOR_PRECISION_UNCERTAINTY_MS`                                                                                                                                                                         |
| Abweichung, die aus den zwei Stellen folgt                                  | `anchorOffsetMs`, `getAnchorOffsetMs()`                                                                                                                                                                                      |
| Ein Ende eines gesetzten Ankers auf einer Spur                              | Komponente `AnchorMark`, Daten `AnchorPointPlacement` (`Track.anchorPointPlacements`)                                                                                                                                        |
| Gestrichelte Linie zwischen den zwei Enden                                  | `AnchorLink`, sie führt zu `otherPointTrackIndex`                                                                                                                                                                            |
| Karte eines Ankers, und welcher gerade offen ist                            | `AnchorCard`; in der Adresse `?anchor=`, `useOpenAnchorId()`                                                                                                                                                                 |
| Gerät, dessen Uhr ein Anker stellt                                          | `findAnchoredDevice()` (in `renderer/model`)                                                                                                                                                                                 |
| „Feinabgleich“                                                              | `AnchorRefinementFlow` (Ablauf `anchorRefinement`), Daten `AnchorRefinement`, rechte Spalte `AnchorRefinementResult`, ihre Sätze `AnchorRefinementOutcome`                                                                   |
| Die zwei Wellen: steht still, wird gezogen                                  | `referencePoint` und `deviceClockPoint`; je ein `WaveformPicture` in `AnchorRefinementWaveforms`, beide in derselben Fläche                                                                                                  |
| Abspielstelle beim „Anhören“ im Feinabgleich                                | `ListenPlayhead` (ein `Playhead` mit `onlyWhilePlaying`)                                                                                                                                                                     |
| Wie weit die Umrisslinie verschoben ist                                     | `refinementOffsetMs`                                                                                                                                                                                                         |
| „Ausschnitt“                                                                | `VisibleDuration`, `VISIBLE_DURATIONS_MS`, `visibleDurationMs`                                                                                                                                                               |
| Noch nicht übernommene Änderungen: Stelle, Versatz, worauf er beruht        | `RefinementDraft` (`useRefinementDraft()`), `RefinementOffsetBasis`, zuletzt getan `RefinementStep`                                                                                                                          |
| „Stelle“, an der ein Anker beide Aufnahmen verbindet                        | `anchorPlaceOffsetMs` (um wie viel später als bisher), der Anker dort `getAnchorRefinementAtPlace()`, in Worten `AnchorPlaceText`                                                                                            |
| Streifen über den Wellen                                                    | Zeile mit ‹ › `AnchorPlaceStrip`, der Regler `AnchorPlaceSlider`, je Aufnahme eine `AnchorPlaceLane`; Rechnung `model/anchorRefinement/anchorPlace.ts`, Einrasten `model/anchorRefinement/loudSpot.ts`                       |
| Rahmen auf dem Streifen, Keil zur Fläche                                    | `AnchorPlaceFrame`; `.wedge`                                                                                                                                                                                                 |
| „Automatisch ausrichten“ und sein Ergebnis                                  | `alignAutomatically()`, `getDraftWithMatch()`                                                                                                                                                                                |
| Schraffur, wo eine Aufnahme noch nicht läuft oder schon zu Ende ist         | `OutsideRecordingHatches`, in Worten `OutsideRecordingNote`, Rechnung `getEmptyViewFractions()`                                                                                                                              |
| Zeitmarken unter den Wellen                                                 | `AnchorRefinementTicks`, Rechnung `getRefinementTicks()`                                                                                                                                                                     |
| Strich, wo die Welle vorher lag                                             | `PreviousAlignmentMark`                                                                                                                                                                                                      |
| „Lautstärke im Montagevideo“ in der Seitenleiste einer Aufnahme             | `VolumeControl` (Texte der Arten `VOLUME_MODE_TEXT`), Satz darunter `VolumeEffectSentence`; ändern `useVolumeChange()`, `getVolumeSettingWith()`; „Pegel messen“ `VolumeLevelMeasurement`, `useVolumeLevelMeasureMutation()` |
| Was eingestellt ist, und was daraus folgt                                   | `VolumeSetting` (`volumeMode`, `volumeManualGainDb`, `isVolumeCompressed`); `VolumeView` (`volumeSetting`, `volumeLevelDb`, `isVolumeLevelMeasured`, `appliedGainDb`)                                                        |

## Die Achse ist HTML

Aufnahmen, Fotos und Tagebucheinträge sind Knöpfe mit Namen und Tastatur, keine Zeichnung auf einem Canvas (nur
Wellenformen und Hüllkurven werden gemalt). Jedes Ding liegt an seinem **Anteil** der Achse (`--start-axis-fraction`, `--length-axis-fraction` in
Prozent; ein Punkt in `--axis-fraction`). Der Zoom ist **eine** CSS-Variable (`--laid-out-width`) am rollenden Element; `axis/timelineViewport.ts` schreibt sie, der
Browser rückt alles nach. React zeichnet beim Zoomen nur das Lineal neu, und nur, wenn sich dessen Schritt ändert oder eine andere Strecke ins Bild kommt.
Minimap und Zoom-Regler hören dem `TimelineViewport` zu und schreiben in ihr eigenes Element.

`--laid-out-width` ist als nicht vererbend angemeldet (`@property` in `axis/tracks/Timeline.module.css`) und wird nur dort gelesen, wo
sie gesetzt ist. Gemessen mit 708 Dateien (479 Videos, 200 Fotos, 29 Tonaufnahmen): ein Zoomschritt kostet so rund
6 ms Layout statt 38 ms, weil der Browser sonst den Stil jedes Dings neu ausrechnet. Wer eine weitere Variable
braucht, die sich bei jedem Zoomschritt ändert, meldet sie genauso an.

**Lange Achsen** (Dateien aus Tagen, Monaten oder Jahren in einem Einsatz): Ganz herausgezoomt passt immer die ganze
Achse ins Bild, und der nächste Zoom ist bei jeder Länge derselbe (`MAX_PX_PER_MINUTE`).

- **Ausgelegt wird höchstens ein Teil.** Chromium legt nichts aus, was weiter als 33,5 Millionen Pixel des Bildschirms
  reicht (auf einem hochauflösenden also halb so viele CSS-Pixel); darüber verschwanden Lineal, Striche und Spurköpfe,
  und das Ende war nicht zu erreichen. Über zweieinhalb Jahre wäre die Achse beim nächsten Zoom 315 Millionen Pixel
  breit. Wird sie breiter als `MAX_LAID_OUT_WIDTH_PX`, halten die Spuren nur einen Teil von ihr (`getLaidOutPart`):
  Bevor Rollen oder Zoomen an dessen Ende kommt, legt `TimelineViewport` den nächsten aus und setzt den Rollstand um, ohne
  dass sich auf dem Bildschirm etwas bewegt. Bei bis zu fast sechs Tagen ist immer alles ausgelegt, wohin man rollen kann.
- **Rollen kann man nur wenig über das erste und das letzte Ding hinaus**, in jedem Zoom 3 bis 8 % des sichtbaren
  Ausschnitts (`getScrollablePart`). Die Achse selbst reicht weiter (ab zwei Tagen ein Hundertstel ihrer Länge,
  `getAxisRangeAround`), damit ganz herausgezoomt nichts am Rand klebt; hineingezoomt wären das über Jahre viele leere
  Tage. Die Spuren halten nur, wohin man rollen kann, deshalb hält der Browser selbst dort an, ob Rad, Trackpad oder
  mittlere Maustaste. Die Variablen dafür vererben sich und kosten den Stil jedes Dings; deshalb wird der Rand nicht bei
  jedem Zoomschritt neu gemessen, sondern erst, wenn er zu klein oder zu groß wird. Ist alles auf einmal im Bild
  (`isAllInSight`), steht es beim Zoomen in der Mitte, und rollen lässt sich um höchstens ein Drittel des Ausschnitts.
  Gemessen mit 708 Dateien: ein Zoomschritt 2 ms, einer mit neuem Rand 60 bis 90 ms, davon acht vom ganzen Tag bis zum
  nächsten Zoom.
- **Was als erstes und letztes Ding zählt**, sagt `useOccupiedRange`: der Inhalt des Einsatzes, Episoden, deren Grenze jemand
  darüber hinaus gezogen hat, und Umrisse von Dateien, die mit einem Anker rücken würden. Rollt eine getippte Uhrzeit die
  Abspielmarke dahinter ins Bild (`followPlayhead`), reicht das Rollen bis zu ihr, bis sie zurück ist. Ein Klick in den
  leeren Rand tut das nicht: Beim Hineinzoomen führt die Ansicht zu den Dateien zurück.
- **Alles andere rechnet weiter in Anteilen der ganzen Achse.** Erst das Stylesheet rechnet um: `--axis-place()` und
  `--axis-stretch()` (`styles/functions.css`). Wer etwas auf eine Spur legt, nimmt diese Funktionen statt der Variablen
  selbst, und die Zeile, in der es liegt, trägt `overflow-x: clip`.
- **Tastatur und Anker** erreichen auch, was gerade nicht ausgelegt ist (`revealUnlessLaidOut`); `scrollIntoView()` allein
  fände es nicht.
- **Das Lineal** (`model/axis/ruler.ts`) teilt von halben Minuten bis zu Jahrhunderten; Tage, Wochen, Monate und Jahre folgen dem
  Kalender. Zwischen Uhrzeiten steht an Mitternacht der Tag, am ersten Strich eines Jahres das Jahr, und vor dem Lineal
  bei mehreren Tagen „ab 14.09.2026“, der Tag am linken Rand. Gezeichnet werden nur die Striche im Bild und ein Block von
  20 (`TICKS_PER_BLOCK`) davor und dahinter (`getDrawnTickBlocks`, `useDrawnTicks`), die Minimap zeigt höchstens acht
  Namen. Die Zahl der Elemente wächst so nicht mit der Länge: Über drei Jahre waren es sonst beim Hineinzoomen über 100.000.

**Zustände:** Die Auswahl steht in der Adresse (`?source=…`, `?diaryEntry=…`). Zoom und Rollstand merkt sich `store.ts`
beim Verlassen des Raums, bis der Einsatz wechselt.

**Tastatur:** Tab erreicht ein Ding auf den Spuren; ← → gehen die Spur entlang, ↑ ↓ wechseln zur nächsten Spur (zum
zeitlich nächsten Ding), Pos1 und Ende springen an Anfang und Ende der Spur. Der Rahmen der Minimap nimmt ← →,
Pos1 und Ende und rollt die Spuren.

## Abspielen

Die Abspielmarke gehört keiner Datei: `usePlayer` lässt sie mit der Uhr laufen, um Millisekunden nachgeführt am Ton, den
man hört, und meldet sie dem gemeinsamen Abspielstand (`platform/playback.ts`). `AxisSounds` (`playback/axisSounds.ts`) lässt jede Aufnahme unter der Marke an der
passenden Stelle ihrer Datei klingen, alle im Gleichlauf (`sound`, Regeln und Grenzen in
`sound/README.md`), und hält an, was die Marke verlassen hat; ein angehaltener Ton gibt seine Datei frei. So klingen
mehrere Geräte so zusammen, wie die Achse sie legt.

Nach „Abspielen“ laden erst alle Aufnahmen unter der Marke, dann beginnen sie gemeinsam. Diese Anlaufzeit dauert
höchstens eine halbe Sekunde; der Knopf steht sofort auf „Anhalten“, die Marke wartet (`isWarmingUp` im Abspielstand),
und mit ihr das stumme Bild in der Seitenleiste und im großen Video. Eine einzelne Aufnahme beginnt sofort. Eine Datei, die nicht spielt,
hält nichts auf und bleibt still; eine, die länger lädt, setzt später an ihrer Stelle ein. Aufnahmen, die die Marke
während der Wiedergabe erreicht, werden fünf Sekunden vorher geladen und setzen pünktlich ein.

Ein Klick auf die Achse oder eine getippte Uhrzeit setzt die Marke; läuft die Wiedergabe, beginnen die Töne dort wieder
gemeinsam. Eine neue Ansicht des Einsatzes während der Wiedergabe liest `usePlayer` beim nächsten Bild, ohne die Töne
neu zu starten. Zeichnet das Fenster nichts (minimiert, verdeckt), läuft die Marke in einem Takt von 100 ms weiter.

**Lautstärke beim Anhören:** Jede Aufnahme klingt so laut, wie sie im Montagevideo klänge. Die Zahlen rechnet eine
Stelle aus, `getAppliedVolume` in `@feldspur/core` (Verstärkung in dB, Kompressor ja oder nein); `packages/media` baut
daraus den Filter für ffmpeg, die Oberfläche die Knoten von Web Audio (`sound/volumeRouting.ts`: Verstärkung,
Kompressor, Begrenzer mit denselben Werten). `applyVolume` hängt einen Player einmal an diese Kette und stellt sie
danach nur noch; `releaseVolume` löst sie, wenn der Player verworfen wird. Das gilt für die Töne der Achse
(`usePlayer`, je Bild neu gelesen, damit eine geänderte Einstellung sofort klingt), für die Player in den Abläufen
(`usePlayerVolume` in `FramePicker`) und für das Paar von „Zur Kontrolle anhören“ (`setEarVolumes`, vor dem Knoten,
der die Aufnahme auf ein Ohr legt). Ein Player bekommt seine Lautstärke nur, wenn er mit `crossOrigin="anonymous"`
geladen ist. Ohne Messung und bei „unverändert“ läuft der Ton an der Kette vorbei.

**Leertaste** (`spaceKey.ts`): Welches fokussierte Bedienelement die Leertaste behält, entscheidet die Bindung ans
Fenster. Auf den Dingen der Spuren und auf „Abspielen“ spielt sie trotzdem ab; Enter drückt sie. F4 spielt immer, auch
beim Tippen in einem Feld.

## Tasten des Raums

Die Befehle stehen in `commands.ts`, in vier Bereichen: `rooms/timeline` für den ganzen Raum und je einer für die
drei Aufgaben (`rooms/timeline/clocks`, `…/diary`, `…/decisions`). Das Blatt „Alle Tasten“ gliedert danach
(`keySheet.ts`: gemeinsame Zeilen und die Überschriften der Aufgaben, Entwurf `tasten`).

- **Abspielmarke:** ← und → rücken sie um 1 s, mit Umschalt um 10 s, innerhalb dessen, was der Einsatz enthält
  (`useTimelinePlayback`); F8 und F9 (ebenso F3 und F5) um 5 s, auch aus einem Feld; nicht, solange ein Ablauf im Arbeitsbereich eigene Player hat. Steht der Fokus auf einem
  Kasten der Spuren oder auf dem Rahmen der Minimap, gehören die Pfeile diesem (`OWN_ARROW_KEYS_PROPS`). `G`
  setzt den Fokus ins Feld mit der Uhrzeit und markiert sie (`PlaybackTimeField`); „1432“ und Enter springt dorthin. Im Feld selbst markiert `G` wieder alles, damit G, Ziffern,
  Enter immer führt. Enter lässt den Fokus im Feld; Esc verlässt es, lässt eine nicht bestätigte Uhrzeit fallen und setzt den
  Fokus auf „Abspielen“ daneben, wo alle Tasten des Raums gelten (wie in der Vorschau). Liegen mehrere Tage auf der Achse, meint die Uhrzeit den Tag der Abspielmarke
  (`findPlainTimeInAxisRange`).
- **Groß ansehen:** `F` zeigt die ausgewählte Datei groß (Befehl `openFileLightbox`, angehängt in `fileInspector/FilePreview.tsx`, solange
  die Seitenleiste ein Foto, einen Scan oder ein Video zeigt; nicht in Textfeldern). Ein großes Foto oder Video lässt die Tasten zum Abspielen und Springen durch
  (`COMMANDS_IN_PICTURE_LIGHTBOX` in `fileInspector/FilePreview.tsx`, `ARROW_KEY_COMMANDS` in `fileInspector/TimelineVideoLightbox.tsx`). Die Pfeile gehen nur beim Video durch, bei
  Bildern blättern sie.
- **Zoom:** `+` und `−` rücken den Regler um ein Zehntel (`ZoomSlider` in `TimelineToolbar.tsx`). In der Aufgabe
  „Tagebuch“ fehlt die Leiste, dort zoomen dieselben Tasten die Scanseite.
- **Uhren** (`useDeviceClockCommands`, solange die Tabelle zu sehen ist): Enter übernimmt den Vorschlag der ersten
  Zeile, deren Vorschlag wartet, `H` hört ihn an, `A` öffnet „Anker setzen“ für die erste Uhr ohne Abgleich (eine ohne
  Vorschlag vor einer mit). Nach Enter bleibt der Fokus, wo er war, damit das nächste Enter die nächste Zeile trifft.

## Hüllkurven, Karte, Doppelklick

Die Hüllkurven aller Tonspuren kommen in **einer** Abfrage (`getEnvelopesQuery`, neu geladen nach jeder Auswertung
der Tonspuren, `invalidateEnvelopes`, und wenn Rückgängig die Zahl der ausgewerteten Dateien ändert). Jeder Balken malt seine Kurve einmal auf ein Canvas fester Größe (höchstens 320 Spalten); CSS zieht
es auf die Breite des Balkens, der Zoom malt also nichts neu. Die Farbe kommt aus der Schriftfarbe des Balkens
(`getComputedStyle`); beim Wechsel zwischen hell und dunkel malt jedes Canvas neu. Die Abfrage läuft ohne Suspense:
Die Achse wartet nicht auf die Kurven, und scheitert sie, bleiben die Balken ohne.

Über allen Dingen der Spuren liegt **eine** Karte (`TimelineItemHoverCard`), die auf Zeiger und Fokus an der Liste hört, statt
je Ding ein eigener Tooltip (bei 708 Dateien wären das 708). Ein Doppelklick öffnet das Ding dort, wo man weiterarbeitet
(`getOpenTarget`): eine Ton- oder Videoaufnahme zum Mitschreiben an der Stelle der Abspielmarke, einen
Tagebucheintrag in der Aufgabe „Tagebuch“ (`?diaryEntry=`), jede andere Datei (Foto, GPS-Spur, Notiz) im Material. Das Ziel ist eine Adresse des
Routers; was die Karte zum Doppelklick sagt, folgt derselben Unterscheidung (`getOpenAction`). Die Karte liegt außerhalb
des rollenden Elements, damit ein Klick auf sie nicht spult.

In der Seitenleiste einer Aufnahme (`FileActions`) führt „Mitschreiben“ an dieselbe Stelle, und „Notiz“ öffnet dort
zugleich eine neue Notiz: Die Navigation trägt `opensNewNote` im `state` des Routers, die Adresse bleibt gleich.

## Episoden

„Episoden zeigen“ schaltet die Episoden des Einsatzes ein (`session.episodes`, derselbe Schalter wie bisher „Episoden
bilden“); die Zeile „Episoden“ liegt dann zwischen Lineal und Spuren. Der Hauptprozess rechnet die Episoden aus den
Tonspuren und den Anpassungen von Hand; solange noch eine Aufnahme ungemessen ist, bietet die Zeile „Alle Dateien
messen“ an (`PendingEpisodes`), auch unter schon entstandenen Episoden; der Raum zeigt sie und meldet Änderungen (`moveEpisodeEdge`,
`addEpisodeAround`, `resetEpisodes`), jede ein Schritt im Verlauf. Die Mutation dafür (`useSessionChangeMutation`) gleicht der
in „Material“ (`useSessionChangeMutation`); sie steht hier eigens, weil Räume keinen Code teilen und `platform` keine
Mutationen hält.

Ein Griff an jedem Ende eines Balkens ist ein Regler über die Uhrzeit: Ziehen verschiebt die Grenze, ← → um zehn
Sekunden, mit Umschalt um eine Minute, Esc beim Ziehen legt sie zurück (`useEdgeMove`). Der Balken folgt sofort und
hält die neue Lage, bis die Ansicht des Einsatzes sie hat; schnelle Tastendrücke zählen vom gezeigten Stand weiter,
und beim Loslassen gilt die Stelle des Zeigers. Gemeldet wird die Strecke von der Grenze, wie die Ansicht sie hat, bis
zur neuen; der Hauptprozess nimmt sie hinzu oder heraus, Episoden können dabei verschmelzen. Eine Grenze bleibt auf der
Achse und eine Sekunde vor der anderen (`clampEdgePlainDateTimeMs`); das sind auch die Grenzen des Reglers. Ein Strich an einer lauten Stelle in einer Zwischenzeit
legt auf Klick eine Mini-Episode an; dasselbe an der Abspielmarke bietet das Menü „⋯“ der Zeile, dazu „Anpassungen
zurücksetzen“. Klicks auf Griffe, Striche und in die Köpfe der Zeilen spulen nicht.

Die **Zeichenerklärung** ist ein `popover="auto"` unter ihrem Knopf (CSS-Anker `--legend-button`, benannt in
`TimelineToolbar.module.css`, damit sie auch am Knopf hängt, wenn das Hilfe-Menü sie öffnet). Beim Öffnen geht der Fokus auf
das Blatt selbst, beim Schließen gibt der Browser ihn zurück. Der Befehl
`TIMELINE_COMMANDS.showLegend` öffnet sie auch aus dem Hilfe-Menü; dort steht er nur, solange der Raum offen ist.
Ihr Zeichen für „Widerspruch“ ist `ConflictSign` (rund, „≠“); dasselbe hängt auf der Achse an der oberen linken Ecke
jeder Datei, deren Widerspruch zwischen Zeitbelegen offen ist (`hasOpenConflict` aus `renderer/model`: `open` oder `stale`).
Es steht neben dem Knopf der Datei, nicht darin (der Knopf eines Fotos ist zur Raute gedreht), nimmt keine Klicks an
und ist nur Bild: Der Name des Knopfs sagt „…, Widerspruch zwischen Zeitbelegen“.

Die Achse rollt seitlich **ohne eigenen Rollbalken** (`scrollbar-width: none`, Stufe 8.5, Nr. 159): Der Rahmen auf der
Minimap ist der Rollbalken (`MinimapFrame`, `role="scrollbar"`, ← → Pos1 Ende). Umschalt + Rad, Trackpad, mittlere
Maustaste und die Pfeiltasten auf den Dateien rollen wie zuvor.

## Arbeitsbereich und Uhren

Unter den Spuren liegt der Arbeitsbereich mit den Aufgaben des Raums als Reiter: „Uhren“, „Tagebuch“ und „Zu entscheiden“
(je ein eigener Abschnitt unten). Die Zahl am Reiter zählt, was in der Aufgabe offen ist
(`countOpen` in `tasks/taskPanel/tasks.ts`): die Uhren ohne Abgleich (`model/deviceClocks/deviceClockProgress.ts`), die Scanseiten ohne Einordnung
(`countOpenScanPages`) und die offenen Entscheidungen, die nur die Forschenden treffen (`countOpenDecisionPoints`). Der Tooltip sagt es als Satz mit der Taste („Dann: 3 Scanseiten noch
nicht eingeordnet“). Ob der Bereich eingeklappt ist, merkt sich `store.ts`.

**Der Satz der Aufgabe** steht in jedem Zustand an derselben Stelle, unter der Leiste mit den Reitern (`TaskLead`), und
die Werkzeuge bleiben im Kopf. `TaskProgressLead` wählt, was er sagt: Ist in der Aufgabe etwas offen, was zu tun ist
(„Zuerst die Uhren. …“, aus `…TaskLead` der Aufgabe); ist sie getan, aber eine andere nicht, „Die Uhren sind abgeglichen. Offen sind noch 15 Scanseiten
im Tagebuch und 2 Punkte zu entscheiden.“ mit Links dorthin; ist alles getan (`isTimelineWorkDone`), in allen drei
Aufgaben „Die Zeitachse steht.“ mit der Bilanz (Entwurf `zeitachse-fertig`). Dann wird „Weiter zur Transkription“ im Kopf
des Einsatzes der Hauptknopf: `shell` fragt dafür `RoomEntry.isWorkDone` mit derselben Funktion.

**Leerer Einsatz (Zuri, 20.12.2026):** Liegt nichts auf der Achse (keine Datei, oder keine mit Uhrzeit), steht
`EmptyTimelineMessage` („Noch liegt nichts auf der Zeitachse.“) an der Stelle von Minimap, Leiste und Spuren, und der
Arbeitsbereich darunter arbeitet wie sonst: gleiche Adressen, Tasten 1 bis 3. So erreicht auch, wer nur ein
ungescanntes Papiertagebuch hat, „+ Eintrag ohne Scan“. Ohne Gerät sagt das der Satz der Aufgabe
(`DeviceClockTaskLead`), und die leere Tabelle fehlt (`DeviceClockTask`); „Tagebuch“ und „Zu entscheiden“ haben ihre leeren Zustände schon. „Die Zeitachse steht.“
erscheint nicht, weil `isEveryDeviceClockSynced` ein Gerät verlangt. `TimelineRoomContent` zeichnet beide Fälle mit
denselben Kindern an denselben Plätzen (fehlende Teile als leerer Platz), damit `TaskPanel` nicht neu eingehängt wird,
wenn der erste Eintrag seine Uhrzeit bekommt und die Achse darüber erscheint: Karte und Fokus bleiben.
`useTimelineViewport` liefert dafür `null`, bis die Achse einen Zeitraum hat, `usePlayer` bleibt ohne Inhalt still.
Einträge ohne Scan liegen ohne Tagebuch-Gerät auf der Spur ohne Gerät; im Tagebuch-Modus (`focus="diary"`) bleibt diese
Spur dann stehen (`isDiaryTrack` in `model/tracks.ts`), sonst zeigte die Achse keinen Eintrag.

**Aufgaben in der Adresse (Zuri, Review #391, umgesetzt in Stufe 5):** Jede Aufgabe ist eine Kind-Route der Zeitachse
(`/session/$sessionId/timeline/clocks`, `diary`, `decisions`), die in `shell/router.tsx` neben dem allgemeinen `$room`
steht; ohne Aufgabe leitet sie auf die zuletzt offene Aufgabe um (`getLastOpenTimelineTaskId` aus `store.ts`, im
Einsatz gemerkt von `TaskPanel`, anfangs `clocks`) und behält, was nach dem `?` steht. So öffnet der Reiter
„Zeitachse“ im Kopf wieder die Aufgabe, an der gearbeitet wurde. Die Reiter sind `Link`s in einem
`<nav>` mit `aria-current`, keine ARIA-Reiter (Modern Web Guidance, „tabs“: kein Reitermuster für Navigation), der
Inhalt des Bereichs ist ein `<Outlet />`. Die Tasten 1, 2 und 3 wechseln die Aufgabe (`useTaskCommands`). Jede Aufgabe
gibt nur ihren Inhalt, liest die Ansicht des Einsatzes mit `useTaskSessionView` und ihre Werte nach dem `?` mit `useSearch({ strict: false })`: „Tagebuch“ `?scan=&scanPageIndex=`
(Scanseite, ab 0) und `?returnTo=transcription` (vom Abtippen gekommen), „Zu entscheiden“ `?source=` (gezeigte Entscheidung)
und `?filter=` (`conflict`, `untimed`, `decided`). Welche Aufgabe offen ist, sagt `useOpenTask()`; die Spur des
Geräts ist nur in „Uhren“ abgesetzt. Wer von anderswo einen Ablauf von „Uhren“ startet (Karte eines Ankers), geht mit
`useShowClocksTaskFunction()` erst dorthin.

**Wer wen kennt:** Raum → Arbeitsbereich → Aufgaben → Bausteine, Store und Befehle, nie zurück. `TaskPanel` zeichnet Kopf
und Satz einmal für die offene Aufgabe; was je Aufgabe anders ist, steht in `TIMELINE_TASKS` (`tasks/taskPanel/tasks.ts`): Reiter und Zahl,
Werkzeuge (`Tools`), Hilfe (`Help`), Satz (`Lead`), ob der Bereich sich einklappen lässt (`isFoldable`) und welcher Ablauf
an ihrer Stelle steht (`findShownFlow`). Ein Ablauf mit eigenem Kopf („Anker setzen“, „Feinabgleich“) ersetzt auch den des
Arbeitsbereichs, beim Anhören bleibt er und trägt den Titel an der Stelle der Werkzeuge. Eine Aufgabe bindet
`tasks/taskPanel/tasks.ts`, `model/timelineProgress.ts` und `TaskTabs` nicht ein: Den Weg zu einer anderen Aufgabe geben `model/taskPaths.ts` und
`useOpenTask.ts`, die nur Adressen kennen. Was Werkzeuge im Kopf und Inhalt einer Aufgabe teilen, liegt im Store
(`justSyncedDeviceIds`, `freshDiaryEntryId`) oder im Zwischenspeicher (`useAnalysisError`, `useDiaryEntryCreateError`).
Der `<Outlet />` behält in jedem Zustand denselben Platz: Neu eingehängt, beendete „Uhren“ ihren Ablauf.

Die Uhrentabelle zeigt je Gerät mit Uhr, wie weit sie abweicht und woraus das folgt (`getDeviceClockState` aus
`renderer/model`, dieselbe Aussage wie im Kopf der Spur und im Material). Die Abweichung von Hand wird in der Zeile selbst
getippt (`DeviceClockOffsetRow`): Feld, „geht vor“ oder „geht nach“, Enter hält fest, Esc bricht ab. Ganze Tage („1 T 0:12“)
sind die Datumskorrektur der Geräteuhr (`DeviceView.dateShiftDays`, mit umgekehrtem Vorzeichen), der Rest die
Abweichung; `setDeviceOffset` setzt beides in einem Schritt (`setDeviceOffsetByHand` im Hauptprozess, ein Schritt im
Verlauf). Angezeigt wird überall die ganze Abweichung („geht 1 Tag 0:12 vor“, `formatDurationDigitsWithDays`), auch bei einem
Vorschlag; das Feld öffnet mit ihr und liest sie wieder (Tage als „T“, „Tag(e)“, „d“, „day(s)“). Ein geleertes Feld
nimmt Abweichung und Datumskorrektur zurück. Nach „Festhalten“ oder „Abbrechen“ geht der Fokus auf das Menü „⋯“ der
Zeile. Wo Anker oder eine angesagte Uhrzeit die Abweichung geben, gehen sie einer getippten vor (#213); dort ist
„Abweichung von Hand ändern“ nicht wählbar. Eine Zeile nennt nur die Anker, die ihre Uhr stellen (`findAnchoredDevice`
in `renderer/model`, auch für „1 Anker“ im Kopf der Spur); ein Anker, der ein anderes Gerät an einer Datei dieses Geräts misst,
steht in der Zeile des anderen. Nach „eben gesetzt“ sagt die Zeile bei einem von Hand gesetzten Anker „von Hand“. Ein Anker steht als „A-01 = V-02 bei 10:36:10“ (Uhrzeit des Moments); den
deutschen Satz `AnchorView.description` aus dem Hauptprozess zeigt die Tabelle nicht.

## Aufgabe „Tagebuch“

Ordner `tasks/diary/`. Vorlage: Bildschirme `zeitachse-tagebuch`, `zeitachse-tagebuch-rechts`, `zeitachse-tagebuch-lupe`,
`seitenzaehlung` und `zeitachse-tagebuch-zurueck`. Im ersten Durchgang bekommt jeder
Eintrag seinen Rahmen und seine Uhrzeit; abgetippt wird in der Transkription.

Der Arbeitsbereich füllt in dieser Aufgabe die Höhe, die das Fenster unter den Spuren lässt (`TaskPanel` nennt die
offene Aufgabe in `data-task`), und hat drei Spalten, die jede für sich rollen:

| Teil auf dem Bildschirm                                                                               | Name im Code                                                                                                                                                                                               | Was es tut                                                                                                                                                                                                              |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aufgabe; im Arbeitsbereich ihr Satz („Dann das Tagebuch.“) und ihre Werkzeuge („+ Eintrag ohne Scan“) | `DiaryTask`; `DiaryTaskLead`, `DiaryTaskTools`, Hilfe `DiaryHelp` (über `TaskHelp`)                                                                                                                        | setzt die Spalten zusammen; was eine Handlung in einer Spalte in den anderen bewirkt (neuer Eintrag gewählt, Fortsetzung zeigt nächste Seite): `diaryTaskHandlers.ts`                                                   |
| Links: Scans mit ihren Scanseiten, Gruppe „Ohne Scan“                                                 | `ScanPageList`, `ScanPageListItem`                                                                                                                                                                         | Miniatur, „S. 2–3“, Stand („2 Einträge“, „Forts., 1 Eintrag“, „kein Eintrag“, „noch offen“)                                                                                                                             |
| Mitte: Scanseite oder Hinweis „Ohne Scan“                                                             | `ShownDiaryPlace`, Hinweis `DiaryEntriesWithoutScanNote`                                                                                                                                                   | hält Lupe und Blatt „Seitenzählung“ über die Scanseiten hinweg                                                                                                                                                          |
| Mitte: Leiste und Scanseite                                                                           | `ScanPageWorkspace`, Befehle `useScanPageCommands`                                                                                                                                                         | hält Zoom und gezeigte Hälfte je Scanseite (neuer `key` je Scanseite), hängt die Befehle der Leiste an                                                                                                                  |
| Leiste über dem Scan                                                                                  | `ScanPageToolbar`, Schalter `ScanSpreadSideSwitch`, Knopf `ScanPageMagnifierButton`                                                                                                                        | ‹ ›, „Scanseite 1 von 5 · S. 2–3“, „Seitenzählung…“, „Beide Seiten“, „Links“, „Rechts“, „Lupe“, „Scan um 90° drehen“                                                                                                    |
| Scanseite mit Rahmen                                                                                  | `ScanPageCanvas` (Rollbereich, Zoom, Hälfte), darin `ShownScanPage`, gedrehte Seite `ShownScanPagePicture` (`session`)                                                                                     | Bild oder PDF-Seite (pdf.js über `platform`, `usePDFPagePainter`), Rahmen aufziehen, ziehen (`useScanPagePointerHandlers`, `DrawnDiaryEntryFrame`), per Tastatur ändern, Rücktaste löscht (`useFocusedDiaryEntryFrame`) |
| Ein Rahmen mit Fähnchen und Griffen                                                                   | `DiaryEntryFrameOutline`, alle einer Scanseite `DiaryEntryFrameOutlines` (beide in `session`)                                                                                                              | das Fähnchen ist der Knopf des Rahmens: wählt, verschiebt, nimmt die Tasten; gespeichert über `useSaveMovedDiaryEntryFrameFunction`                                                                                     |
| Rechts: „Auf dieser Scanseite“                                                                        | `ScanPageDiaryEntryList`                                                                                                                                                                                   | Einträge als Zeilen, der gewählte als Karte; Hinweis zum Aufziehen; „Auf dieser Scanseite steht kein Eintrag“                                                                                                           |
| Zeile eines Eintrags                                                                                  | `DiaryEntryRow`                                                                                                                                                                                            | Label und Stand („notiert 10:23 · bezieht sich auf …“, „Uhrzeit fehlt“)                                                                                                                                                 |
| Blatt „Seitenzählung von …“                                                                           | `PageNumberingSheet` (Popover: `usePageNumberingSheetPopover`), Tabelle `PageNumberingTable` mit Kopf `PageNumberingTableHead`, Knöpfe `PageNumberingSheetFooter`, Rechnung `model/diary/pageNumbering.ts` | je Scanseite Feld und „Doppelseite“, weiterzählen, übernehmen                                                                                                                                                           |
| Lupe über der Scanseite                                                                               | `Magnifier` (aus `ui`)                                                                                                                                                                                     | folgt dem Zeiger, sonst dem Rahmen mit Tastaturfokus                                                                                                                                                                    |
| Karte des gewählten Eintrags                                                                          | `DiaryEntryCard`, Kopf `DiaryEntryCardHeader`, Fokus `useFreshDiaryEntryCardRef`                                                                                                                           | „Gespeichert“ (`SavedMark` aus `ui`), ×, Felder je Art, Art, Fortsetzungsfrage; ein neuer Eintrag rollt ins Bild und nimmt den Fokus                                                                                    |
| „Notiert um“, „Bezieht sich auf“                                                                      | `DiaryEntryTimeFields`, Minutenfeld `LookbackInput` mit `useLookbackDraft`                                                                                                                                 | speichern beim Verlassen, Esc verwirft                                                                                                                                                                                  |
| „Titel“ eines Kontext-Eintrags                                                                        | `DiaryEntryTitleField`                                                                                                                                                                                     | speichert beim Verlassen, auch mit Esc (`leaveTextField`)                                                                                                                                                               |
| „Art des Eintrags“, „Hängt an“                                                                        | `DiaryEntryKindChoice`, „Hängt an“ `MarginNoteTargetField`, Namen `DIARY_ENTRY_KIND_LABELS`                                                                                                                | stellt die Art in einem Schritt um (`setDiaryEntryKind`)                                                                                                                                                                |
| „Geht der Eintrag auf S. 4 weiter?“                                                                   | `ContinuationPrompt`                                                                                                                                                                                       | „Ja“ legt einen Rahmen oben auf die nächste Scanseite (`getContinuationDiaryEntryFrameBox`), „Nein“ hält das Ende fest                                                                                                  |
| „Weiteren Rahmen ziehen“ (Karte), Satz über der Scanseite                                             | `useExtraFrame`, `ExtraFrameNote`                                                                                                                                                                          | der nächste aufgezogene Rahmen gehört zum gewählten Eintrag; „Rahmen einsetzen“ (Tastatur, `getExtraDiaryEntryFrameBox`), „Abbrechen“, Esc                                                                              |

Reine Rechnung, einzeln getestet: `model/diary/scanPages.ts` (Gruppen der Liste, der Ort aus der Adresse `DiaryPlace`, Einträge
eines Orts, Ziele einer Randnotiz), `model/diary/diaryEntryFrameEdit.ts` (Rahmen verschieben, ändern, fortsetzen; aus v0.5
übernommen; drehen und welche Rahmen auf einer Seite liegen: `renderer/model/diaryEntryFrames`), `model/diary/diaryProgress.ts` (Zahl am Reiter: `ScanPageView.state === "open"`, entschieden vom Hauptprozess).

**Ort in der Adresse** (`useDiaryPlace`): `?scan=<sourceId>&scanPageIndex=<scanPageIndex>` nennt die Scanseite, `?diaryEntry=` den
gewählten Eintrag (derselbe Wert wie auf der Achse). Ohne `scan` zeigt die Aufgabe die Scanseite des gewählten
Eintrags, sonst die erste offene, sonst die erste; ein Eintrag ohne Rahmen führt zur Gruppe „Ohne Scan“. Blättern
ersetzt die Adresse, statt den Verlauf des Fensters zu füllen.

**Rahmen** sind Anteile 0 … 1 der Scanseite, gespeichert in den Koordinaten der Datei (ungedreht):

| Maß                     | Name                                                    | Bedeutung                                                 |
| ----------------------- | ------------------------------------------------------- | --------------------------------------------------------- |
| Rahmen in der Datei     | `fileDiaryEntryFrameBox`, `getFileDiaryEntryFrameBox`   | wie gespeichert, unabhängig von `rotationDegrees`         |
| Rahmen wie gezeigt      | `shownDiaryEntryFrameBox`, `getShownDiaryEntryFrameBox` | auf der gedrehten Seite; damit rechnen Zeiger und Tasten  |
| Punkt auf der Scanseite | `ScanPagePoint`                                         | Zeiger als Anteil von Breite und Höhe der gezeigten Seite |
| Zoom                    | `zoomFactor`                                            | 1 = die ganze Scanseite passt; bis 6                      |

**Mehrere Rahmen eines Eintrags auf derselben Scanseite** (Zuri, 20.12.2026; etwa linke und rechte Seite einer
Doppelseite): „Weiteren Rahmen ziehen“ auf der Karte schaltet `useExtraFrame` ein. Der nächste aufgezogene Rahmen geht
dann per `addDiaryEntryFrame` an diesen Eintrag statt per `createDiaryEntry` an einen neuen; danach ist der Zustand wieder
aus (ein Rahmen je Klick). Über der Scanseite steht so lange `ExtraFrameNote`, der Rahmen trägt schon beim Aufziehen
das Fähnchen des Eintrags. Ohne Zeiger setzt „Rahmen einsetzen“ einen Rahmen gleicher Größe auf die andere Hälfte der
Doppelseite bzw. darunter (`getExtraDiaryEntryFrameBox`), der mit den Pfeiltasten zurechtgerückt wird. Der Zustand gilt nur für
die Scanseite, auf der er begann; Blättern oder Löschen des Eintrags beendet ihn. Esc ist dafür kein Befehl, weil Esc
im Raum schon `closeFileInspector` gehört (eine Taste je Bereich); wie beim Ziehen an der Achse (`useEdgeMove`) hört
der Zustand Esc selbst und lässt dem den Vortritt, was es zuerst bekommt (`isEscapeBlocked`: ein Dialog, die Lupe). Der Hauptprozess (`addDiaryEntryFrame`) setzt den Rahmen hinter den letzten Rahmen des Eintrags auf
derselben Scanseite, also vor eine Fortsetzung auf der nächsten.

Während ein Rahmen gezogen oder mit Pfeiltasten gerückt wird, zeichnet `useDiaryEntryFrameEditing` ihn dort, wo er hinkommt, und
hält ihn, bis die gespeicherte Lage zurück ist (kein Zurückspringen). Gespeichert wird beim Loslassen (Zeiger oder
Taste), jeder Schritt steht im Verlauf (Rückgängig).

**Tasten:** Bild ↑ / Bild ↓ blättern (`showPreviousScanPage`, `showNextScanPage`, auch in Feldern); `+` `−` `0` zoomen (als
Lage gebunden: `[Equal]`, `[Minus]`, `[Digit0]`), Strg/⌘ + Mausrad zoomt am Zeiger. Auf dem Fähnchen eines Rahmens:
Pfeile verschieben, Umschalt + Pfeile ändern die Größe (rechte und untere Kante), Entf und Rücktaste löschen
(`removeDiaryEntryFrame`; Entf gehört im Raum sonst dem Anker, darum nimmt das Fähnchen die Taste selbst). Der letzte
Rahmen nimmt seinen Eintrag mit (so der Hauptprozess).

**Seitenzählung** (`PageNumberingSheet`, Bildschirm `seitenzaehlung`): ein Blatt (`<dialog popover="auto">`) unter dem
Link „Seitenzählung…“, kein modaler Dialog; `showPopover({ source })` hängt es an den Link und gibt ihm beim Schließen
den Fokus zurück. Je Scanseite ein Feld „Seite im Tagebuch“ (leer zählt von der Scanseite davor weiter, der Platzhalter
zeigt, wohin) und das Kästchen „Doppelseite“ (eine Spanne im Feld setzt es von selbst). Gezählt wird mit derselben
Rechnung wie im Hauptprozess (`getLabelledScanPages` aus `@feldspur/core/diary-page-labels`, über `model/diary/pageNumbering.ts`). „Übernehmen“
schickt alle Scanseiten in einem Schritt (`setScanPageNumbering`); „In den folgenden Scans weiterzählen“ übernimmt erst
und zählt dann weiter (`continueScanPageNumbering`, zwei Schritte im Verlauf), nur wenn Scans desselben Geräts folgen.

**Lupe** (Bildschirm `zeitachse-tagebuch-lupe`): Knopf „Lupe“ und Taste L (`toggleScanPageMagnifier`, als Lage
`[KeyL]`, auch im Menü „Ansicht“) schalten `ui/Magnifier` über der Scanseite ein. Die Linse folgt dem Zeiger, ohne
dass React neu zeichnet, und steht schon beim Einschalten unter ihm. Ist er nicht über der Scanseite, gibt es keine Linse,
außer die Tastatur steht auf dem Fähnchen eines Rahmens (sichtbarer Fokus): Dann steht sie auf diesem Rahmen. Die Lupe
bleibt beim Blättern an, bis sie ausgeschaltet wird. Die Taste steht auf dem Knopf. Esc schaltet sie aus
(`leaveScanPageMagnifier`), bevor es irgendetwas anderes tut: vor den Feldern, einem weiteren Rahmen und der Seitenleiste
(`hasPriority` in `useEscapeCommand`); nur ein offener Dialog, ein Menü oder ein Blatt geht vor.

**Rückweg vom Abtippen** (Bildschirm `zeitachse-tagebuch-zurueck`): Mit `?returnTo=transcription` sagt der Satz der Aufgabe „Du
kommst vom Abtippen. Rück den Rahmen von T-02 · 2 zurecht, dein Text bleibt.“, und „← Zurück zum Abtippen“ öffnet
`/session/<session>/transcription?diaryEntry=<Eintrag>`. Der Weg hin ist die Adresse
`/session/<session>/timeline/diary?diaryEntry=<Eintrag>&returnTo=transcription`, zu der
„Auf der Zeitachse ändern“ unter dem Blatt führt.

**Achse im Tagebuch-Modus** (`Timeline` mit `focus="diary"`, gesetzt von `Room.tsx`, solange die Aufgabe offen ist):
keine Leiste über den Spuren; der Kopf des Lineals nennt den sichtbaren Zeitraum („10:00 – 11:00“, bei mehreren Tagen mit dem Tag); statt der Episoden die
Zeile „Aufnahmen, zum Vergleich“ (`CollapsedTimelineTrack`: dünne Striche je Aufnahme, Ton oben, Video darunter, nicht bedienbar,
für Screenreader ein Satz mit der Zahl); von den Spuren nur die des Tagebuchs, hervorgehoben. Der Kopf einer
Tagebuchspur sagt in jedem Modus „4 Einträge“ mit der Marke „3 Scanseiten offen“, sind alle eingeordnet „6 Scanseiten ·
9 Einträge“ (`getScanPageCounts` je Spur aus den Scans des Geräts). Minimap und Abspielmarke bleiben. So hat der Arbeitsbereich bei 1440 × 900 die Höhe wie im Entwurf. Ein Klick auf einen
Eintrag setzt `?diaryEntry=` und leert `scan`/`scanPageIndex` (sonst bliebe die genannte Scanseite stehen, `findDiaryPlace`), der
Rückweg bleibt.

**Liste links:** Der Stand zählt wie im Entwurf nur Einträge „Mit Uhrzeit“ („2 Einträge“ bei T-02 · 1, K 2, T-02 · 2);
eine Scanseite nur mit Kontext oder Randnotizen sagt „kein Eintrag mit Uhrzeit“.

## Zu entscheiden

Ordner `tasks/decisions/`, Bildschirme `zeitachse-pruefen` und `uhrzeit-eintragen`. Was nur die Forschenden klären können,
eine offene Entscheidung (`DecisionPoint`) nach der anderen.

| Datei                                                                                                                                                                                                                                                                                                                                                                           | Was sie tut                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `model/decisions/decisionPoints.ts`                                                                                                                                                                                                                                                                                                                                             | reine Rechnung, EINE Quelle für Liste, „Nächster Punkt“, Zahl am Reiter und die Liste „Offen“ (was offen ist, sagt `@feldspur/core/open-work`, auch dem Begleitprotokoll): Arten, Reihenfolge, Zählung, Filter, nächste Entscheidung |
| `model/decisions/decisionsTaskSearch.ts`                                                                                                                                                                                                                                                                                                                                        | `?filter=` der Aufgabe; die gezeigte Entscheidung ist `?source=` des Raums                                                                                                                                                           |
| `useDecisionPoints.ts`, `decisionPointFocus.ts`                                                                                                                                                                                                                                                                                                                                 | gezeigte Entscheidung aus der Adresse, „Nächster/Voriger Punkt“, danach weiter zur nächsten offenen; wohin der Fokus dabei geht                                                                                                      |
| `DecisionsTask.tsx` (Handlungen der Zeilen: `useDecisionPointActionsMutation.ts`), `DecisionPointFilters.tsx`                                                                                                                                                                                                                                                                   | Filter mit Zahlen, Liste, leerer Zustand                                                                                                                                                                                             |
| `DecisionsTaskTools.tsx`, `DecisionsTaskLead.tsx`, `DecisionsHelp.tsx`                                                                                                                                                                                                                                                                                                          | für den Arbeitsbereich: „Nächster Punkt“ im Kopf, Satz der Aufgabe, „Wie funktioniert das?“                                                                                                                                          |
| `rows/`: `DecisionPointRow.tsx` mit einer Datei je Art (`ConflictRow`, `UntimedRow`, `UncertainRow`, `WaitingRow`, `DecidedRow`) und den gemeinsamen Teilen `DecisionPointSubject`, `RowActions`, `RowSentence`, `DecisionReason`                                                                                                                                               | Zeile je Entscheidung mit ihren Handlungen                                                                                                                                                                                           |
| `model/decisions/conflictChoices.ts`; `ConflictInspector.tsx`, `EvidenceBand.tsx`, `LikelyCauseNote.tsx`, `ConflictDecisionForm.tsx` (mit `ConflictChoiceRadioGroup.tsx`, `ConflictChoiceLabel.tsx`, `ConflictChoiceConsequence.tsx`, `ConflictDecisionReasonLabel.tsx`, `ConflictDecisionButtons.tsx`, `ConflictDecisionKeysNote.tsx`, `useRecordConflictDecisionMutation.ts`) | Seitenleiste des Widerspruchs: Band mit den Uhrzeiten, Abstand, wahrscheinliche Ursache mit Knopf fürs Gerät, „Welche Uhrzeit gilt?“                                                                                                 |
| `DecisionKeyHint.tsx`                                                                                                                                                                                                                                                                                                                                                           | einmaliger Tastenhinweis nach drei Bestätigungen mit der Maus (`ui/OneTimeHint`, `platform/useOneTimeHint`)                                                                                                                          |
| `decisionPointText.ts`; `files/evidenceList/evidenceKindText.ts`                                                                                                                                                                                                                                                                                                                | Wörter, die Liste und Seitenleiste teilen                                                                                                                                                                                            |

- **Arten offener Entscheidungen** (`DecisionPointKind`): `conflict` (offen oder neu zu prüfen; gleichartige eines Geräts aus
  `conflictGroups` als eine Zeile), `untimed`, `uncertain` zählen als offen; `waitsForClock` (liegt unsicher, bis die
  Uhr abgeglichen ist) zählt nicht und führt zu „Uhren“; `decided` steht nur unter dem Filter „Entschieden“.
- **Seitenleiste:** Solange die Aufgabe offen ist und die gewählte Datei (`?source=`) ein Widerspruch oder eine
  Entscheidung ist, zeigt `Room.tsx` `ConflictInspector` statt `FileInspector` (`findInspectedDecisionPoint`). Drei
  Zustände: offen, entschieden (mit „Entscheidung zurücknehmen“), neu prüfen (sagt, was sich geändert hat, und
  beginnt mit der alten Wahl und Begründung). Datei ohne Uhrzeit und unsichere Lage werden in ihrer Zeile erledigt
  („Uhrzeit eintragen“ ist der Dialog `TimeEntry` aus `files`) und behalten die Seitenleiste der Datei.
- **Tasten:** `showNextDecisionPoint` (N), `showPreviousDecisionPoint` (Umschalt N), `recordDecision` (Strg/⌘ Enter,
  auch aus dem Feld „Begründung“): hält die Entscheidung fest bzw. bestätigt eine unsichere Lage („Lage passt“) und
  geht zur nächsten offenen Entscheidung. N ist als Lage gebunden (`[KeyN]`), weil `defineCommands` einen bloßen Buchstaben
  ablehnt.
- **Für die Liste „Offen“:** `getDecisionPoints(sessionView).filter(isOpenDecisionPoint)` sind die offenen Entscheidungen
  eines Einsatzes, in der Reihenfolge der Liste; eine öffnet sich unter `…/timeline/decisions?source=<decisionPoint.id>`.

## Liste „Offen“ und „Die Zeitachse steht“

`openWork.ts` meldet der Liste „Offen“ (`shell`, über `RoomEntry.getOpenWorkGroups`) drei Gruppen: „Zeitachse · Uhren“
(jede Uhr ohne Abgleich, „Anker setzen“; mit Vorschlag „Vorschlag prüfen“), „Zeitachse · Tagebuch“ (je Scan die nicht
eingeordneten Seiten, „Einordnen“ an der ersten) und „Zeitachse · Zu entscheiden“ (Widersprüche, Dateien ohne Uhrzeit,
unsichere Lagen, je Art eine Zeile mit den ersten drei Kurznamen, „Entscheiden“ / „Uhrzeit eintragen“ / „Lage prüfen“
öffnet die erste). Gezählt wird aus denselben Rechnungen wie an den Reitern.

`model/timelineProgress.ts`: `isTimelineWorkDone` ist wahr, wenn alle drei Aufgaben getan sind (Uhren abgeglichen, keine
Scanseite offen, keine Entscheidung offen); dann ist „Weiter zur Transkription“ der Hauptknopf und der Satz jeder Aufgabe
sagt „Die Zeitachse steht.“ mit den Zahlen aus `getTimelineDoneCounts` (`TaskProgressLead`, Bildschirm
`zeitachse-fertig`). `isTaskDone` sagt dasselbe für eine Aufgabe.

Im Kopf des Arbeitsbereichs nimmt die Gruppe aus „Wie funktioniert das?“ und Einklappen den freien Platz zuerst; wird
der Kopf schmaler als 40rem (1280 px mit Seitenleiste), steht die Taste N nur noch im Tooltip von „Nächster Punkt“.

## Schmales Fenster

Das Fenster ist mindestens 1280 × 720 groß (`main/window/window-size.ts`). Mit „Größer“ (125 %) bleiben davon 1024 × 576
Pixel, auf einem kleinen Bildschirm auch ohne Zoom; mit der Seitenleiste einer Datei hat der Raum dann rund 470 Pixel. Der Raum richtet sich nach dem Platz, den seine Teile haben, nicht nach dem Fenster (Container Queries):

- Die Spalte des Raums rollt selbst, und was in ihr steht, behält seine Höhe (`Room.module.css`): In einem niedrigen
  Fenster werden die Spuren nicht gestaucht.
- Die Seitenleiste nimmt höchstens 42 % der Breite des Raums, zwischen 272 und 360 Pixeln (`fileInspector/FileInspector.module.css`).
- Die Leiste über den Spuren bricht um; Zeichenerklärung und Zoom bleiben zusammen (`TimelineToolbar.module.css`).
- Im Kopf des Arbeitsbereichs brechen die Werkzeuge unter die Reiter um; „Wie funktioniert das?“ und der Knopf zum
  Einklappen bleiben zusammen am rechten Ende (beim Anhören stehen sie wie im Entwurf gleich hinter dem Hinweis).
  Unter 52rem heißt der Knopf „Vorschläge suchen“: Die Worte „aus den Tonspuren“ sind im Text markiert und fallen
  weg, der Name im Quelltext bleibt ganz (`AnalysisSearch`).
- Die Uhrentabelle zeigt unter 56rem (etwa neben der Seitenleiste einer Datei) wie im Entwurf nur die Marken des
  Abgleichs und je Zeile den Hauptknopf. Die Sätze neben den Marken sind nur noch für Screenreader da
  (`tasks/deviceClocks/table/DeviceClockBasis.module.css`), die übrigen Knöpfe (`data-secondary`, `tasks/deviceClocks/table/DeviceClockActions.module.css`) bietet das
  Menü „⋯“ der Zeile an: „Anker setzen…“, „Uhr stimmt“, „Vorschlag übernehmen“ und das Anhören
  (`DeviceClockMenu`). Gerätenamen bleiben in einer Zeile und enden mit „…“, wenn sie nicht passen.
- Unter 44rem wird die Uhrentabelle zu Blöcken: Name und Abweichung in einer Zeile, darunter der Abgleich und die
  Knöpfe. Tabelle, Zeilen und Zellen bleiben für Screenreader, was sie sind (`tasks/deviceClocks/table/DeviceClockTable.module.css`).
- „Anker setzen“, Feinabgleich und „Zur Kontrolle anhören“ stellen ihre Spalten untereinander, zuerst das Ergebnis
  (unter 52rem bzw. 46rem), dann auch die beiden Bereiche (unter 44rem).

- In „Tagebuch“ steht die Seitenliste unter 56rem als Reihe über der Scanseite, damit der Seite die ganze Breite bleibt
  (`ScanPageList.module.css`).

Die Zustandsgalerie zeigt die schmale Form der Aufgabe „Tagebuch“ (`timeline-diary-window-1024x576`); die übrigen
Aufgaben sind bei 1280 × 720 und 1024 × 576 mit Bildern von Hand geprüft. Die Uhrentabelle neben der Seitenleiste ist
schon im festen Format schmal: `timeline-file-inspector` und, mit offenem Menü einer Zeile,
`timeline-file-inspector-clock-menu`.

## Vorschläge aus den Tonspuren

„Vorschläge aus den Tonspuren suchen“ im Kopf des Arbeitsbereichs vergleicht die Tonspuren des Einsatzes. Das dauert
und ist ein laufender Vorgang (`platform/README.md`, „Laufende Vorgänge“): Der Hauptprozess führt den Stand
(`main/analysis-run.ts`), `platform` spiegelt ihn (`getAnalysisRunQuery`), `useAnalysis` fragt an und setzt die
Antwort ein (was schiefging: `useAnalysisError`). Fortschritt und „Abbrechen“ bleiben deshalb stehen, wenn der Raum zwischendurch verlassen wird. Es läuft
immer nur eine Suche; gehört sie einem anderen Einsatz, ruht der Knopf (`aria-disabled`, damit er fokussierbar bleibt
und sein Tooltip sagt, warum). Knopf und laufende Suche lösen einander ab: Die Zeile mit `role="status"` steht immer
(auch leer), und der Fokus geht vom verschwindenden Knopf auf den neuen über („Abbrechen“ und zurück).

Gesucht wird für jede Uhr ohne Anker, auch für eine geschätzte („von Hand“, „Uhr stimmt“, angesagte Uhrzeit), sonst käme
nach dem Löschen eines Ankers nie wieder ein Vorschlag. Eine geschätzte Uhr vergleicht die Suche nur mit Aufnahmen, deren
Lage feststeht, und nur zehn Minuten um die Schätzung; weiter weg gibt es Zufallstreffer. Ein schwacher
Treffer (ein einzelnes kurzes, lautes Geräusch, eine vage Ähnlichkeit) zählt dort nur so weit neben der Schätzung, wie
sie selbst ungenau ist, mindestens eine Minute (`MIN_WEAK_PROPOSAL_DISTANCE_MS`); ab zwei passenden Geräuschen gilt er
auch weiter weg. Ihr Vorschlag steht neben der
Schätzung (`DeviceClockBasis`), und „Uhr stimmt“ oder eine getippte Abweichung erledigt ihn. War nichts zu vergleichen,
nennt die Suche den Grund als Wert (`AnchorSearchIssue`, `packages/media/src/analysis/sync.ts`) und `getAnchorSearchIssueMessage`
macht daraus den Satz: warum nicht, und was hilft.

Am Ende sagt eine Meldung oben über der Achse, wie viele Vorschläge warten. Was nicht verglichen werden konnte, steht als
Hinweis über der Tabelle, bis er ausgeblendet wird oder eine neue Suche beginnt. Ein Gerät, dessen Tonspuren alle
verglichen sind (`SourceView.hasAudioAnalysis`) und zu keiner anderen Aufnahme passen, zeigt „kein Vorschlag“.

Je Gerät zählt der sicherste Vorschlag (`findDeviceProposal` in `renderer/model`). Passt die Tonspur deutlich
(`isClearProposal`), ist „Übernehmen“ der Hauptknopf der Zeile; sonst bittet die Zeile, erst hineinzuhören. Eindeutig
heißt: Zuversicht über 0,5 (die Analyse gibt einem sicheren Treffer 0,5 … 1, jedem anderen 0 … 0,5). „Alle
eindeutigen übernehmen“ steht neben der Suche, sobald zwei eindeutige Vorschläge warten, und ist ein Schritt im
Verlauf. Die Meldung mit „Rückgängig“ kommt vom Rahmen (`NOTIFYING_STEP.proposalConfirmed` mit dem Gerät bzw.
`proposalsConfirmed` mit der Zahl hinter dem Doppelpunkt). Die Zeilen der eben abgeglichenen Uhren sagen „eben
übernommen“, bis der Raum verlassen wird (der Zustand liegt im Store, weil Kopf und Tabelle ihn teilen; `TaskPanel` leert ihn beim Verlassen). Die
Zeile, um die es gerade geht, ist abgesetzt (`aria-current`): die erste eben abgeglichene Uhr, sonst der erste
wartende Vorschlag (`findCurrentDeviceId`). Die Spur desselben Geräts ist auf der Achse genauso hervorgehoben
(`useCurrentDeviceId`, Entwurf `zeitachse-uebernommen`), solange die Tabelle zu sehen ist; ist eine Datei ausgewählt,
gilt die Aufmerksamkeit ihr, und weder Zeile noch Spur sind abgesetzt (Entwurf `zeitachse-datei`). Verschwindet ein Knopf mit dem Fokus, geht er weiter: von „Übernehmen“ zum Menü der Zeile, von
„Alle eindeutigen übernehmen“ zur Suche daneben.

„Anhören“ in der Zeile öffnet im Arbeitsbereich „Zur Kontrolle anhören“ (`ProposalCheckFlow`) an der Stelle der Tabelle;
welcher Vorschlag das ist, hält der Store des Raums (`taskPanelFlow`). Er vergisst ihn beim Verlassen der Aufgabe
und wenn der Vorschlag verschwindet (Rückgängig): beim Zurückkommen steht die Tabelle da, und nichts klingt von selbst.
Beide Aufnahmen beginnen gleich weit vor dem Moment, den der Vorschlag nennt (`getStereoPair`), die Referenz im
linken Ohr, die andere im rechten (`connectToEars`, Web Audio; die Player brauchen dafür `crossOrigin`). Ein Player
lässt sich nur einmal an Web Audio hängen; die Verbindung bleibt deshalb am Element und wird wiederverwendet, wenn
ein Effekt mit denselben Playern erneut läuft (StrictMode). Beide starten gemeinsam, erst wenn beide an ihrer Stelle
spielbereit sind (`startPlayers`); eine kleine Abweichung danach gleicht das Tempo der rechten aus
(`correctRightPlayerTempo`), bei mehr als 40 ms starten beide neu im Gleichschritt (`findPointsInStep`). Endet eine Datei, halten beide an; lässt sich eine nicht abspielen (fehlendes Original), klingt
keine, und der Bereich sagt, welche. Die Abspielmarke der Achse springt auf den Anfang der Referenz und folgt ihr. Solange
der Bereich offen ist, spielt die gemeinsame Wiedergabe das Paar und nicht die Achse (`usePlayer` ruht): „Anhalten“ und
„Abspielen“ über der Achse und die Leertaste halten das Paar an und setzen es fort, „Noch einmal anhören“ beginnt von
vorn. Eingeklappt klingt nichts. „Uhren“ im Kopf führt zurück zur Tabelle.

Auch ein gesetzter Anker lässt sich so anhören (`AnchorCheckFlow`, Ablauf `anchorCheck`): „Mit A-01 anhören“ im Menü
der Uhr und „Anhören“ auf der Karte des Ankers, beides nur, wenn der Anker zwei Aufnahmen verbindet
(`findAnchorRefinement`). Im linken Ohr klingt die Aufnahme, an der die Uhr gemessen wird, im rechten die des
abgeglichenen Geräts, gleich an welchem Ende des Ankers sie steht (`useAnchorCheck`). Entschieden wird dort nichts:
„Fertig“ führt zur Tabelle zurück, „Fein abgleichen“ zum Feinabgleich desselben Ankers; gelöscht wird ein Anker auf
seiner Karte. Geht der Fokus mit dem Bereich (eines Vorschlags oder eines Ankers), nimmt ihn die Zeile des Geräts, das
zuletzt zu hören war. Was beide Abläufe zeigen (Player, Bild, Ohren, Hinweis auf eine nicht abspielbare Datei, „Noch einmal
anhören“), ist ein gemeinsamer Baustein (`StereoPairCheck`); die Abläufe geben ihm Überschrift, Hinweis und Knöpfe. Den
Hinweis auf eine nicht abspielbare Datei (`UnplayableRecordingStatus`, `session`) zeigt auch der Feinabgleich unter „Anhören“.

## Anker setzen

„Anker setzen“ in einer Zeile der Uhrentabelle startet den Ablauf `anchor`: `AnchorFlow` tritt an die Stelle von Kopf
und Aufgabe. Links wählt man eine Stelle in einer Datei des Geräts (`deviceClockPoint`: Foto oder Punkt in einer
Aufnahme), daneben denselben Moment in einer Aufnahme, deren Uhr schon abgeglichen ist (`referencePoint`). Bis man
dort selbst wählt, folgt die zweite Stelle der ersten: die Aufnahme, die zu dieser Uhrzeit lief. Aus beiden folgt
`anchorOffsetMs` (Uhr des Geräts minus wahre Zeit, positiv = geht vor); die rechte Spalte sagt es als Satz und
nimmt Genauigkeit und Notiz. Was die Uhr des Geräts an der ersten Stelle zeigte, sagt der Hauptprozess
(`SourceView.deviceClockStartPlainDateTimeMs`), auch für eine Datei, die nach einer eingetragenen Uhrzeit liegt; zur
Wahl stehen alle Dateien des Geräts auf der Achse mit einer Uhrzeit seiner Uhr. Gesetzt wird mit `platform.addAnchor`
(a = Aufnahme mit bekannter Uhrzeit, b = Datei des Geräts; Positionen als Sekunden mit Dezimalpunkt, weil der Hauptprozess bloße Ziffern als m:ss liest). Der
Schritt meldet sich selbst mit Toast und „Rückgängig“. Solange ein Ablauf offen ist, schweigt die gemeinsame
Wiedergabe der Achse. Stattdessen spielt sie, wie im Feinabgleich, die Aufnahme der Spalte, die zuletzt benutzt wurde
(eigener Knopf, Regler; vorher die des Geräts, sonst die mit bekannter Uhrzeit, `useAnchorFlowPlayback`): „Abspielen“
über der Achse und die Leertaste spielen und halten sie an. Zeigt keine Spalte eine Aufnahme (ein Foto und eine darin
abgelesene Uhrzeit), gibt es nichts zu hören: „Abspielen“ ruht und sagt im Tooltip, warum (`hasNoRecordingToPlay`, wie
`aria-disabled` mit Tooltip bei „Vorschläge aus den Tonspuren suchen“), und die Leertaste spielt nichts. Öffnen und
Schließen des Ablaufs halten die Wiedergabe an. Das Verlassen der Aufgabe „Uhren“ (und damit des Raums) beendet jeden Ablauf (`DeviceClockTask`).

Die Uhrzeit des Moments kann auch an der ersten Stelle selbst zu sehen oder zu hören sein (`ReferenceTimeOrigin`
`observedTime`: eine Uhr im Bild, eine angesagte Uhrzeit). Dann tritt ein Feld an die Stelle der zweiten Aufnahme, und
gesetzt wird mit `platform.addTimeEvidence` (`createObservedTimeEvidenceInput`), je nachdem, wie die Uhrzeit an der
Stelle vorkommt (`ObservedTimeSense`): gehört als angesagte Uhrzeit an dieser Stelle (`spoken`), gesehen als
abgelesene Uhrzeit an dieser Stelle, die die Uhr des Geräts stellt (`manual`, `origin: "read"`, `syncDevice`). Ein
Foto zeigt sie immer, eine Tonaufnahme sagt sie immer (`findObservedTimeSenseOfFile`); nur bei einem Video fragt der
Ablauf unter dem Feld mit der Uhrzeit „Zu sehen oder zu hören?“ mit den Antworten „Zu sehen“ und „Zu hören“
(vorgewählt „Zu sehen“; `FieldGroup`, damit die Frage zu lesen ist und die Wahl benennt). Ohne die Frage geht es
nicht: Die beiden Antworten werden verschieden festgehalten, und nur wer das Video kennt, weiß die richtige. Die getippte Uhrzeit gilt für den
Tag, den auch der Hauptprozess ihr gibt: den, der sie der Stelle am nächsten bringt, wo sie jetzt auf der Achse liegt,
für eine Datei ohne Lage der Spanne der Aufnahmen (`getPlainDateTimeRangeNearPoint` und `getPlainDateTimeMsNear` aus
`@feldspur/core/time`). So ist die gezeigte Abweichung die gespeicherte, auch wenn die
Uhr des Geräts Tage falsch geht oder die Datei nach einer eigenen Uhrzeit liegt; erst eine vollständige Uhrzeit, wie der
Hauptprozess sie liest („10:20“, „10:20:47“), ergibt eine Abweichung, eine halb getippte („10:2“) noch nicht. Die
Genauigkeit sind hier die Stufen jeder von Hand eingetragenen Uhrzeit (`OBSERVED_TIME_PRECISION_UNCERTAINTY_MS` in
`observedTimePrecision.ts`, 1 s, 1 Min., 5 Min.; dieselben bietet die Seitenleiste), gefragt wie beim Eintragen in der Seitenleiste mit „Wie genau?“ statt „Wie genau triffst du den Moment?“. Danach kommt dieselbe Meldung wie nach dem Anker mit zwei Stellen. Der Schritt heißt hier
„Uhrzeit eingetragen“ (`ROOM_ANNOUNCED_STEP.timeEntered` in `shared/steps.ts`) und meldet sich nicht selbst, weil
derselbe Aufruf auch anderswo Uhrzeiten einträgt; der Raum hinterlegt seine Sätze unter diesem Namen
(`setPendingUndoMessageText`), und der Rahmen zeigt sie mit „Rückgängig“.

## Anker auf der Achse

Jeder gesetzte Anker (`SessionView.anchors`) hat zwei Punkte, je einen in einer Datei. `getTracks` legt jeden Punkt
als `AnchorPointPlacement` auf die Spur des Geräts, dem die Datei gehört, an den Moment des Ankers. Stimmen die Uhren, liegen
beide Punkte an derselben Stelle der Achse; der untere Punkt zeichnet die gestrichelte Linie zum oberen (`AnchorLink`),
so lang wie die Spuren dazwischen hoch sind; zwei Punkte auf derselben Spur bekommen keine Linie, und liegen sie
dort im selben Moment (weniger als eine halbe Sekunde auseinander, wie bei einem Anker zwischen zwei Dateien eines
Geräts, der zu seiner Uhr passt), zeichnet die Spur nur eine Marke statt zwei übereinander (`isOnePlace`). Ein Punkt, dessen
Datei keine Lage hat, bekommt keine Marke; hat keine der beiden Dateien eine, nennt die Karte den Moment ohne Uhrzeit.
Den Namen der Marke („Anker: A-01 = V-01 bei 10:08:10“) schreibt die Oberfläche aus Kürzeln und Uhrzeit, nicht aus dem
deutschen `AnchorView.description`.

Eine Marke ist ein Knopf (`AnchorMark`). Er schreibt den Anker in die Adresse (`?anchor=`), und `AnchorCard` zeigt den
Anker, den die Adresse nennt: welche zwei Dateien er verbindet, wann der Moment ist, wie der Anker gefunden wurde, wie
genau („auf 0,1 s genau“, aus `AnchorView.uncertaintyMs`; ab einer Minute „auf 1:00 Min. genau“) und was daraus für die
Uhr folgt. Weil die Adresse führt, öffnet „Anker ansehen oder löschen…“ im Menü der Uhr dieselbe
Karte, bei mehreren Ankern eines Geräts die des ersten (`findDeviceAnchor`); die übrigen erreicht man an ihren Marken. Die Karte hängt als `popover` an der unteren Marke; liegt die Marke außerhalb des
sichtbaren Teils, rollt die Achse sie zuerst ins Bild.

„Anker löschen“ ist der Befehl `removeAnchor` (Entf), der nur gilt, solange eine Karte offen ist. Er ruft
`platform.removeAnchor`, denselben Aufruf wie „Vorschlag verwerfen“; der Schritt „Anker entfernt“ meldet sich mit
„Rückgängig“. Danach nimmt die Achse den Fokus zurück (das Ding, das Tab erreicht), weil die Marken verschwunden sind.
Ein zweiter Druck, solange das Löschen läuft, tut nichts; scheitert es, bleibt die Karte offen, und eine Meldung sagt,
warum. Was aus dem Anker für die Uhr folgt, ist die ganze Abweichung mit Tagen wie in der Uhrentabelle; setzt ein
weiterer Anker dieselbe Uhr, sagt der Hinweis unter „Anker löschen“, dass sie abgeglichen bleibt.

## Vorschau auf der Achse, wenn sich eine Uhr ändert

Was Feldspur nur vermutet, liegt gestrichelt auf der Achse (`isPlacementUncertain`, Fotos hohl). Während ein Anker
gesetzt wird, sagt `AnchorFlow` dem Speicher des Raums, was die Achse davon zeigen soll (`pendingAnchor`,
`usePendingAnchorOnAxis`): die erste Stelle als `PendingAnchorMark` in der Spur des Geräts (die Spur ist dabei hervorgehoben), die zweite in der Spur der Aufnahme, in der sie gezeigt wurde, und, sobald die Abweichung
feststeht, jede Datei, die nach der Uhr des Geräts liegt (`SourceView.placementClock`, auch eine geprüfte Lage, die
einem Beleg der Geräteuhr folgt), als Umriss dort, wohin sie rücken würde (`TimelineItemGhost`, `ghostPlacement` `after`), mit `PlacementChangeLabel`
(„rückt 1:03 Min. später“) hinter dem ersten Umriss oder, wo die Dateien früher rücken und der Umriss links der ersten
Stelle liegt, hinter deren Marke, die ihn sonst verdeckte. Gleich nach einem Abgleich (`justSyncedDeviceIds` im Speicher) zeigt
derselbe Umriss, wo die Dateien vorher lagen (`before`, gedämpft), und jede Datei rückt einmal von dort an ihren Platz
(`data-moving-into-place` an `TimelineItemButton`, Dauer `--motion-slow`); ihre Zeile in der Uhrentabelle setzt sich
(`useSettle`), auch wenn die Tabelle erst nach dem Anhören zurückkommt. Das sagt der Hauptprozess mit der Antwort auf die Änderung
(`SessionView.placementsBeforeChange`, gelesen aus dem Projekt vor dem Schritt); die Oberfläche merkt sich keine
ältere Ansicht. Jede andere Antwort (Lesen, Rückgängig, Wiederholen) nennt keine Datei, mit ihr sind die Umrisse weg.
Ebenso liest die Meldung nach dem Abgleich (`tasks/deviceClocks/syncedClockMessage.ts`), welche Dateien wie weit rückten. Beides rechnet `model/axis/placementPreview.ts`
je Spur aus (`TrackPlacementPreview`), `useGetPlacementPreview` reicht es an die eine betroffene Spur.

## Seitenleiste einer Datei

Die Datei, die die Adresse als ausgewählt nennt (`?source=`, `useInspectedFile`), bekommt rechts neben der Zeitachse
ihre Seitenleiste (`FileInspector`): Kurzname und Dateiname, Gerät und Länge, ihr Bild (`FilePreview`), darunter die Handlungen
(`FileActions`), dann „Lage“ (`FilePlacement` aus `files`: von wann bis wann, wie sicher nach `SourceView.placementStatus`, und in einem Satz, warum sie
dort liegt; eine Kontext-Datei sagt stattdessen, dass sie für den ganzen Tag gilt), „Zeitbelege“ (`EvidenceList` aus `files` mit je einem `EvidenceListItem`: die Marke ist gefüllt, wo die Lage auf dem
Beleg ruht; der Schalter nimmt den Beleg in die Rechnung oder heraus, `platform.setEvidenceEnabled`, der
Papierkorb löscht eine eingetragene Uhrzeit, `platform.removeEvidence`; beides lässt sich rückgängig machen) mit dem Link für eine Uhrzeit (`SpokenTimeEntry`), und eingeklappt (`ui/Disclosure`) „Lautstärke im
Montagevideo“ (`VolumeControl`, nur für Aufnahmen) und „Datei und Prüfsumme“. Die Sätze schreibt der Raum aus den
Werten der Ansicht (`model/placementEvidence.ts`), nicht aus `detail` des Hauptprozesses. Schließen (Knopf oder Esc, Befehl
`closeFileInspector`; Esc nur, wenn nichts darüber liegt, `useEscapeCommand`) nimmt `source` aus der Adresse und gibt
den Fokus an die Datei auf der Achse zurück. Ein ausgewählter Tagebucheintrag öffnet keine Seitenleiste.

`FilePreview`: Fotos und Scanseiten als Bild, ein Video als `<video>` an der Stelle unter dem Abspielkopf
(`useVideoAtPlayhead`): Es läuft stumm mit, solange abgespielt wird und der Abspielkopf auf ihm liegt, sonst steht
es (außerhalb auf dem ersten Bild). „Groß ansehen“ (`EnlargeButton` unten rechts am Bild) zeigt ein Bild im
`FilePictureLightbox` und ein Video im `VideoLightbox` von `session` (`fileInspector/TimelineVideoLightbox.tsx`): Dessen Streifen
ist das Stück der Zeitachse, auf dem die Aufnahme liegt, die Abspielmarke steht am Abspielkopf, und „Abspielen“, F8, F9 und
ein Klick in den Streifen bewegen die Wiedergabe der Achse. Ein Tempo hat die Achse nicht, also ruht „Tempo“ dort.
Das große Bild ist stumm, den Ton macht die Achse: alle Aufnahmen unter dem Abspielkopf zusammen. „Ton hören von“
(`AudioSourceSelect` von `session`) lässt stattdessen eine allein klingen, das Video selbst („dieser Aufnahme“) oder
eine andere, die zur selben Zeit läuft; die Wahl steht im Store (`onlyAudibleSourceId`), `useTimelinePlayback` gibt dem
Player dann nur diese Aufnahme (`getAudibleRecordings`), mit der Lautstärke, die für sie gilt. Sie gilt nur, solange das
Video groß ist und die gewählte Aufnahme zu hören ist: Danach, oder wenn ihr Original fehlt oder nicht lesbar ist,
spielt die Achse wieder alle.
Steht der Abspielkopf hinter der Aufnahme, zeigt das große Video sein letztes Bild, passend zur Abspielmarke am Ende des
Streifens. Ohne Lage auf der Achse ruhen Knöpfe, Tasten und Streifen, ebenso solange ein Ablauf im Arbeitsbereich
eigene Player hat (ein Vorschlag wird angehört, ein Anker gesetzt): Die gemeinsame Wiedergabe gehört dann ihm.
„Originale suchen…“ an einem fehlenden Bild führt zur Seite „Originaldateien“.

`FileActions`: „Mitschreiben“ (nur Aufnahmen) öffnet die Datei in „Transkription“ an der Stelle unter dem Abspielkopf,
wie ein Doppelklick auf der Achse (`getTranscriptionOpenTarget` in `model/open.ts`); liegt der Abspielkopf nicht auf ihr, am
Anfang. „⋯“ führt zur Datei in „Material“, zeigt sie im Dateimanager („Im Finder zeigen“, `ShowSourceInFolderMenuItem` aus `files`) oder nimmt sie aus dem Einsatz (`platform.removeSource`, ohne Rückfrage,
rückgängig zu machen). Danach verschwindet die Seitenleiste; `source` geht aus der Adresse, und der Fokus geht auf ein
anderes Element der Achse (`closeInspectorOfRemovedFile`), nicht an den Anfang der Seite. „Notiz“ aus dem Entwurf
gibt es nicht.

`SpokenTimeEntry`: „Uhrzeit eintragen oder Stelle mit Uhrzeit markieren“ (bei Fotos nur „Uhrzeit eintragen“; nicht bei
Tagebuchseiten und weiteren Bildern einer Seite, `acceptsTimeEvidence`) klappt ein kleines Formular auf: Uhrzeit (ohne
Doppelpunkt getippt), wie genau sie bekannt ist, und bei einer Aufnahme ein Satz, zu welcher Stelle sie gehört. Die
Stelle ist die unter dem Abspielkopf (`findMediaMsAtPlayhead` aus `renderer/model`); gelesen wird sie beim Eintragen, der Satz folgt dem
Abspielkopf nur in ganzen Sekunden. Eine Aufnahme bekommt eine angesagte Uhrzeit (`spoken`), jede andere Datei eine
von Hand abgelesene (`manual`, `syncDevice: false`); beides gilt nur für diese Datei, die Uhr des Geräts stellt ein
Anker (`createTimeEvidenceInput`). Öffnen setzt den Fokus ins Uhrzeitfeld, Schließen (nach „Eintragen“, mit „Abbrechen“ oder mit Esc im Formular, das die Taste dann für sich behält)
zurück auf den Link. „Eintragen“ ruht mit `aria-disabled`, solange die Uhrzeit unvollständig ist oder der Aufruf
läuft.

`VolumeControl`: wie die Lautstärke der Aufnahme angeglichen wird (automatisch, von Hand, unverändert), bei „von Hand“
der Regler für die Verstärkung, und ob leise Stellen angehoben werden (`platform.setVolumeSetting`, `getVolumeSettingWith`
ändert einen der drei Teile). Der Regler hält einen Entwurf und speichert ihn erst, wenn der Zeiger loslässt, eine
Taste losgelassen wird oder der Fokus ihn verlässt. Solange eine Änderung unterwegs ist, geht keine weitere los, weil
sie vom alten Stand ausginge und die erste zurücknähme. Steht die Aufnahme auf „automatisch“ und ihr Pegel ist
noch nicht gemessen, steht darunter „Pegel messen“ (`VolumeLevelMeasurement`, `platform.measureVolumeLevel` für diese eine
Aufnahme über `useVolumeLevelMeasureMutation`): Während der Messung ruht der Knopf mit `aria-disabled` und heißt „Pegel
wird gemessen …“, auch nach Zu- und Aufklappen der Seitenleiste; ein Fehler steht als `ErrorNote` darunter. Danach sagt
die Ansage „Pegel gemessen.“, und der Fokus geht auf den Satz, der die neue Verstärkung nennt, weil der Knopf
verschwindet. Eine andere ausgewählte Datei bekommt eine neue Seitenleiste
(`key` in `Room.tsx`), so bleiben weder Entwurf noch offenes Formular stehen.

## Feinabgleich

„Fein abgleichen“ (Menü der Uhr, Karte eines Ankers, „Zur Kontrolle anhören“) startet den Ablauf `anchorRefinement`
für einen gesetzten Anker oder einen Vorschlag. `findAnchorRefinement` sagt, welches Ende stillsteht (`referencePoint`,
die Aufnahme mit bekannter Zeit) und welches gezogen wird (`deviceClockPoint`, die Aufnahme des Geräts, dessen Uhr der
Anker stellt). Nur zwischen zwei Aufnahmen; sonst gibt es den Eintrag nicht.

Zwei Werte lassen sich ändern (`RefinementDraft`, `useRefinementDraft`): der Versatz und die Stelle (nächster
Abschnitt). Der Versatz ist `refinementOffsetMs`: um wie viel der Punkt in der Aufnahme des Geräts gegenüber dem Anker
verschoben ist. Ein späterer Punkt am selben wahren Moment heißt, die Uhr geht um so viel weiter vor
(`getRefinedAnchorOffsetMs`). Ausgangspunkt („bisher“) ist, was der Anker allein aus der Uhr macht
(`AnchorView.anchorOffsetMs` vom Hauptprozess, bei einem Vorschlag `ProposalView.anchorOffsetMs`), nicht die Abweichung des Geräts:
Hat ein Gerät mehrere Anker, folgt seine Uhr nur einem davon. Ziehen nach rechts holt einen früheren Punkt unter den Strich, die Pfeiltasten schieben die
Welle in ihre Richtung (ein Fünfhundertstel des Ausschnitts, mit Umschalt das Zehnfache). Die Lage rechnet mit Bruchteilen einer
Millisekunde, sonst spränge die Welle bei 0,2 s um mehrere Pixel; gespeichert wird der Anker in ganzen Millisekunden
(`isWaveformMoved`). Der Regler zählt darum, wie
weit die Welle nach rechts gerückt ist (`-refinementOffsetMs`), so dass → ihn erhöht wie jeden Regler. Die Welle bleibt
in ihrer Aufnahme (`clampRefinementOffsetMs`); ein Fund von „Automatisch ausrichten“, der erst nach einem Zug von Hand
oder nach einem Wechsel der Stelle ankommt, gilt nicht mehr. Solange gesucht wird, ruht „Übernehmen“, sonst ginge der Fund
verloren. Ändert „Rückgängig“ den Anker selbst, beginnt der Entwurf von vorn, denn beide Werte zählen vom gespeicherten Anker aus.

### Die Stelle wählen

Wo ein Anker sitzt, ist zum Abgleichen nicht immer günstig, vor allem wenn ihn die Suche an den Anfang einer Aufnahme
gesetzt hat. Über den Wellen liegt darum immer ein Streifen der ganzen Überschneidung (`AnchorPlaceStrip`). Wer dort
eine andere Stelle wählt, verschiebt beide Punkte des Ankers um dasselbe (`getAnchorRefinementAtPlace`): Die Aufnahmen
bleiben zueinander, wie sie liegen, auch mit einem noch nicht übernommenen Versatz. Wellen, „Anhören“ und
„Automatisch ausrichten“ bekommen den Anker an der gewählten Stelle und wissen vom Wechsel nichts.

- **Grenzen** (`findAnchorPlaceLimits`): wo beide Aufnahmen mit dem jetzigen Versatz laufen. Der Streifen zeigt dazu die
  Überschneidung ohne Versatz und auf jeder Seite ein Vierzigstel mehr (`getAnchorPlaceStripRange`), damit er beim Ziehen
  der Welle ruhig bleibt. Kennt die App die Länge beider Aufnahmen nicht, gibt es keinen Streifen.
- **Ein Klick rastet ein** (`model/anchorRefinement/loudSpot.ts`): Ein Pixel kann Sekunden bedeuten, also gilt die lauteste Stelle bis 8 px
  neben dem Zeiger, höchstens 30 s weit (`findLoudSpotNear`). Sie gehört immer zu **einer** Aufnahme, zuerst zur grauen
  Welle, die stehen bleibt, sonst zum Umriss: Solange die Aufnahmen nicht zueinander passen, liegt derselbe Knall an
  zwei Stellen, und eine Summe beider Hüllkurven wäre irgendwo dazwischen am lautesten. Die Hüllkurve kennt nur
  Viertelsekunden. Darum liest `useLoudSpotChoice` danach die Spitzen rund um die Stelle aus der Datei und rückt auf die
  erste, die so laut ist wie die lauteste (`getLoudSpotPeakPlaceOffsetMs`), außer inzwischen wurde etwas anderes gewählt
  oder „Automatisch ausrichten“ sucht schon. Ragt nichts heraus oder ist der Streifen feiner als die Hüllkurve, gilt der
  Zeiger. Ziehen rastet nicht ein.
- **Der Rahmen** ist der sichtbare Ausschnitt, mindestens 16 px breit. Wer ihn anfasst, zieht ihn ohne Sprung mit; ein
  Klick in den Rahmen neben den Strich wählt trotzdem: Eine knapp verfehlte laute Stelle liegt im Rahmen, und sonst
  ließe ein Rahmen über den ganzen Streifen nichts zu wählen.
- **Tasten:** ← und → gehen ein Zehntel des Ausschnitts, mit Umschalt einen ganzen (wie ‹ und ›), Pos1 und Ende an die
  Grenzen. Tasten mit Strg, Cmd oder Alt gehören den Befehlen.
- **Hüllkurve:** aus `getEnvelopes`, wie auf der Achse, aber für einen Teil der Aufnahme und mit dem lautesten Wert je
  Spalte (`getEnvelopePartShape`): Ein Knall bleibt auch auf Stunden sichtbar. Ist eine Tonspur noch nicht ausgewertet,
  liest der Hauptprozess sie beim Öffnen aus der Datei (`readEnvelope`), ohne etwas zu speichern: Sie gilt danach nicht
  als ausgewertet. Bis dahin, und wenn die Datei fehlt, bleibt ihre Hälfte des Streifens leer und bedienbar.
- **Laden:** Kacheln der Wellen kommen erst, wenn die Stelle 200 ms ruht (`isPlaceSettled`), sonst liefe beim Ziehen für
  jede Stelle ffmpeg. Bis dahin zeigt die Fläche, was schon geladen ist, sonst nur Strich und Beschriftung.
- Ein Wechsel hält „Anhören“ an, denn das klingt noch an der alten Stelle.

**Wie genau der Anker danach gilt** (`getDraftUncertaintyMs`), folgt daraus, worauf der Versatz beruht
(`RefinementOffsetBasis`); Text und gespeicherter Wert nehmen dieselbe Zahl. Von Hand oder mit eindeutigem Fund: 20 ms.
Nur die Stelle geändert: wie bisher. Nach einem nicht eindeutigen Fund: höchstens so genau wie bisher, und nicht genauer
als der Versatz selbst, denn dann kann die alte wie die neue Lage stimmen. Ein eindeutiger Fund ohne Versatz bestätigt
den Anker und lässt sich übernehmen, wenn er bisher ungenauer war.

Auf den Streifen weist die rechte Spalte nur hin, wenn eine Aufnahme im Ausschnitt beginnt oder endet oder die Suche
nichts Eindeutiges fand (`REFINEMENT_STEPS`), und nur, wenn es außerhalb des Ausschnitts noch Stellen gibt. Beim Öffnen
rollt der Ablauf ins Bild (`useScrolledIntoView`): Bei 1280 × 720 ist dann alles auf einmal zu sehen.

### Wellen und Übernehmen

Beide Wellen liegen übereinander in einer Fläche (`AnchorRefinementWaveforms`), wie in v0.5.0 und anders als im
Entwurf, der sie in zwei Streifen untereinander zeigt (Zuris Test vom 20.12.2026: übereinander richtet es sich leichter
aus). Beide stehen auf derselben Mittellinie und schlagen gleich nach oben und unten aus: die stehende als gefüllte
Fläche, die gezogene als Umrisslinie. Liegen sie richtig, läuft die Linie auf dem Rand der Fläche; auseinanderzuhalten sind
sie an der Form, nicht nur an der Farbe. Die Farben folgen der Rolle, nicht der Art der Datei (zwei Rekorder hätten sonst
dieselbe Farbe): `--ink-2` für die stehende, `--accent` für die gezogene Welle; die Beschriftung nennt die Aufnahme, oben
die stehende, unten die gezogene. Beginnt oder endet eine Aufnahme im Ausschnitt, ist ihre Hälfte dort schraffiert, und
die Beschriftung sagt „Aufnahme beginnt erst hier“ oder „Aufnahme endet hier“: Ein Anker am Anfang einer Aufnahme ließe
sonst eine halbe Fläche leer, als fehlte der Ton. Die Fläche ist der Regler; die Beschriftungen liegen daneben im DOM,
damit Screenreader sie vorlesen.

Geladen werden Kacheln, so lang wie der Ausschnitt (`getWaveformTileRanges`): die zwei, die ins Bild kommen können, und
auf jeder Seite eine auf Vorrat. Eine Aufnahme von Stunden kostet also nicht mehr als eine von einer Minute, und ein
Zug um einen Ausschnitt holt eine neue Kachel. Der Hauptprozess dekodiert genau diesen Teil der Datei, nicht aus der
gespeicherten Hüllkurve, und mit 48 kHz (`getDrawnPeakSampleRate`): Beim Umrechnen auf eine kleinere Rate gehen die
hohen Töne verloren, und ein Klick von 2 ms besteht aus nichts anderem. Der kleinste Ausschnitt ist 0,2 s
(`VISIBLE_DURATIONS_MS`).

Das Bild (`WaveformPicture`) hat genau die Gerätepixel der Fläche (`observeDevicePixelSize`), der Browser streckt also
nichts. Jede Spalte zeigt den lautesten Ton **ihrer eigenen** Zeitspanne, ohne Überlappung mit der Nachbarspalte und
ohne Glättung: Ein Klick bleibt in jedem Ausschnitt eine Spitze, eine Pause ein Tal. Einbrüche zu füllen (so war es kurz
einmal, bis 7 Pixel breit) macht aus Silben Plateaus mit Stufen. Dafür kommen vier Werte je Spalte vom Hauptprozess
(`getTilePeakCount`). Die Spalten gehören zum Ton und wandern mit ihm (`WaveformColumnGrid`); beim Ziehen wird das Bild
an der Stelle auf den Bruchteil eines Pixels neu gezeichnet, die Form aber nicht neu gerechnet.

Unter der Fläche stehen Zeitmarken (`AnchorRefinementTicks`): die Stelle in der stehenden Aufnahme, im Abstand passend
zum Ausschnitt und zur Breite (`getRefinementTicks`), immer mit Zehnteln, weil „6:10“ wie eine Uhrzeit aussähe.

Die Höhe rechnet `model/anchorRefinement/waveformShape.ts` für **jede Aufnahme einzeln**, gemessen am lautesten Ton dessen, was ins Bild kommen
kann, bevor der nächste Teil geholt wird (zwei Ausschnitte um die Mitte). Nicht an der ganzen Aufnahme: Ein Knall drei
Minuten weiter drückte sonst alles flach. Nicht am Sichtbaren allein: Sonst änderte die Welle beim Ziehen ihre Höhe. Die
dB-Skala reicht bei jeder Aufnahme gleich weit (50 dB) unter diesen Ton, nur so bekommt derselbe Klang aus einem leisen
und einem lauten Gerät dieselbe Form. Was unter −30 dB bleibt, wird nicht auf volle Höhe gehoben, Stille sieht also nicht
wie Rauschen aus.

Während „Anhören“ klingt, läuft die Abspielstelle über beide Wellen (`ListenPlayhead`): derselbe `Playhead` wie auf
der Zeitachse, der dem gemeinsamen Abspielstand ohne Neuzeichnen durch React folgt, hier nur sichtbar, solange etwas
spielt. Er braucht die Lage der stehenden Aufnahme auf der Zeitachse; ohne sie fehlt er.

„Automatisch ausrichten“ fragt den Hauptprozess (`platform.findAutomaticAlignment`) um die jetzige Lage herum, höchstens den
halben Ausschnitt weit; ab `CLEAR_DISTINCTNESS` gilt der Fund als eindeutig. „Anhören“ spielt drei Sekunden um den
Moment, die stehende Aufnahme links, die gezogene rechts (`useStereoPairPlayer` mit `listenDurationMs`); von selbst
erklingt nichts. „Übernehmen“ ändert den Anker an Ort und Stelle (`platform.replaceAnchor`): Er behält seine Id und
seinen Platz unter den Ankern des Geräts, sonst folgte die Uhr danach einem anderen. Der Schritt „Anker
geändert“ meldet sich mit „Rückgängig“.

## Maße auf der Achse und ihre Namen

Die Achse rechnet mit drei Arten von Zahlen: Zeit, Anteil der Achse und Pixel auf dem Bildschirm. Wie bei den
Zeitskalen (`packages/core/README.md`) nennt die **Endung des Namens** die Art (Regel in `AGENTS.md`, „Anteile und
Zeiträume sagen, wovon“):

| Maß                 | Endung               | Bedeutung                                                                                                          | Beispiele                                                      |
| ------------------- | -------------------- | ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Zeitpunkt           | `…PlainDateTimeMs`   | Datum und Uhrzeit am Ort des Einsatzes (siehe `packages/core/README.md`)                                           | `startPlainDateTimeMs`, `getPlainDateTimeMsAtAxisFraction()`   |
| Zeitraum            | `…Range`             | von–bis auf der Zeitachse, als `{ startPlainDateTimeMs, endPlainDateTimeMs }`                                      | `AxisRange`, `getAxisRange()`, `getContentRange()`             |
| Dauer               | `…DurationMs`        | Länge in der Zeit, keine Position                                                                                  | `getAxisDurationMs()`, `TickStep.durationMs`                   |
| Achsenanteil        | `…AxisFraction`      | Position oder Länge als Anteil der ganzen Achse: 0 an ihrem Anfang, 1 an ihrem Ende, außerhalb davor oder dahinter | `getAxisFraction()`, `startAxisFraction`, `lengthAxisFraction` |
| Flächenanteil       | `…AreaFraction`      | Position oder Länge als Anteil der Fläche des Feinabgleichs, die den Ausschnitt zeigt: 0 links, 1 rechts           | `areaFraction` der Striche                                     |
| Leerer Anteil       | `empty…ViewFraction` | Teil der Ansicht (Feinabgleich, Streifen) ohne Aufnahme davor oder danach: 0 keiner, 1 die ganze Ansicht           | `emptyBeforeStartViewFraction`, `getEmptyViewFractions()`      |
| Streifenanteil      | `…StripFraction`     | Position als Anteil des Streifens der Stellen: 0 links, 1 rechts                                                   | `getStripFraction()`, `placeStripFraction`                     |
| Stelle eines Ankers | `…PlaceOffsetMs`     | um wie viel eine Stelle in beiden Aufnahmen nach der bisherigen liegt; von–bis als `AnchorPlaceRange`              | `anchorPlaceOffsetMs`, `findAnchorPlaceLimits()`               |
| Regleranteil        | `sliderFraction`     | Stellung des Zoom-Reglers: 0 „alles passt“, 1 nächster Zoom; jeder Schritt zoomt um denselben Faktor               | `toSliderFraction()`, `getPxPerMinuteAtSliderFraction()`       |
| Bildschirm          | `…Px`                | CSS-Pixel                                                                                                          | `axisWidthPx`, `getScrollLeftPx()`, `visibleWidthPx`           |
| Zoom                | `pxPerMinute`        | wie viele Pixel eine Minute breit ist                                                                              | `getZoomRange()`, `MAX_PX_PER_MINUTE`                          |

Ins Stylesheet kommt ein Achsenanteil als Prozent (`formatPercent()`, „12.5%“) in `--start-axis-fraction` und `--length-axis-fraction`, ein einzelner Punkt (Marke, Abspielkopf, Strich des Lineals) in `--axis-fraction`; erst dort
wird er über `--axis-place()` und `--laid-out-width` zu Pixeln. Text fürs Stylesheet oder für Menschen liefert `format…`, `to…` nur eine
zurücklesbare Umwandlung.

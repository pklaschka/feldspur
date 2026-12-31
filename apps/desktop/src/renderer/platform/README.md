# Modul `platform`

**Wofür:** Die Naht der Oberfläche nach außen. Alles, was von außerhalb kommt (Hauptprozess, Dateidialoge,
Medienwerkzeuge), läuft hier durch, und nur hier steht `window.feldspur`. Dazu der Zustand, den Räume teilen oder
der sie überdauert: die Wiedergabe und die Bauform für den Store eines Raums.

**Nach außen** (`index.ts`):

- `bridge()`: die echte Schnittstelle, für `main.tsx`.
- `PlatformProvider`, `usePlatform()`: stellt sie bereit und holt sie.
- `createMockPlatform(aufrufe)`: Attrappe für Tests und die Zustandsgalerie. Ein nicht vorgesehener Aufruf wirft.
- `createQueryClient()`, `getProjectQuery()`, `setProject()`: der Projektstand im Zwischenspeicher von TanStack Query.
  `setProject()` wirft bei einem anderen Projekt alles weg, was zum alten gehörte.
- `getHistoryQuery()`: die Schritte, die Rückgängig und Wiederholen als Nächstes träfen. Wird als Einziges nach jeder
  Mutation neu gefragt, weil keine Antwort es mitbringt. `getSessionViewQuery()` holt die Ansicht eines Einsatzes,
  `setSessionView()` setzt sie ein. Die Ansicht ist immer die letzte Antwort: was sich an ihr gegenüber früher
  geändert hat (`placementsBeforeChange`), sagt der Hauptprozess selbst; niemand vergleicht dafür mit einer älteren
  Ansicht aus dem Zwischenspeicher. `setSessionView()` mit `onShown` räumt im selben Moment weg, was bis zur Antwort
  an ihrer Stelle stand (ein Entwurf, ein Text auf dem Weg).
- `getSessionPreviewQuery()`: was der Raum „Vorschau“ von einem Einsatz zeigt (Viewer und Montage zum Abspielen aus den
  Originalen), je eine Antwort mit und ohne Zwischenzeiten. Veraltet mit jeder neuen Ansicht des Einsatzes
  (`setSessionView()`) und mit neuen Hüllkurven (`invalidateEnvelopes()`); solange neu gefragt wird, bleibt die alte
  Antwort stehen. Ob sich etwas geändert hat, sagt ihr `contentKey`.
- `invalidateOtherSessionViews()`: nach einem Schritt, der über den offenen Einsatz hinausreicht (Dateien in einen
  anderen Einsatz, Rückgängig), gelten die Ansichten der anderen Einsätze als veraltet.
- `removeSessionQueries()`: nach dem Löschen eines Einsatzes fällt alles unter seinem Schlüssel weg, auch die Hinweise,
  die nur im Zwischenspeicher leben; hier ist das breite Präfix gewollt.
- `getCollectingQuery()`: das laufende Einsammeln (Fortschritt, „bricht ab“), wie der Hauptprozess es ansagt; einmal
  gefragt, danach hält `followCollecting()` es für die ganze App aktuell (`PlatformProvider`). `getCollectedQuery()`,
  `setCollected()`: wie das letzte Einsammeln eines Einsatzes ausging (die Antwort des Hauptprozesses).
  `keepOtherDate()` räumt die Frage nach einem anderen Tag weg.
- `getFileCheckRunQuery()`: was an Originalen läuft (prüfen, suchen) mit Fortschritt, wie der Hauptprozess es ansagt;
  einmal gefragt, danach hält `followFileCheckRun()` es aktuell (`PlatformProvider`). `getFileCheckOutcomeQuery()`,
  `setFileCheckOutcome()`: wie der letzte Lauf eines Einsatzes ausging (die Antwort des Hauptprozesses).
- `useOneTimeHint(kennung, anzahl)`: ein Hinweis, der nach `anzahl` Anlässen einmal erscheint und nach „Verstanden“ nie
  wieder, gemerkt auf diesem Rechner (`storage/stored.ts`); gezeichnet wird er mit `OneTimeHint` aus `ui`. `resetOneTimeHints()`
  für Tests.
- `useSaveBeforeWindowCloses(sichern)`: sichert, was getippt ist, bevor das Fenster schließt oder ein anderes Projekt
  öffnet (auch per Doppelklick auf die Datei, `main/project-lifecycle/project-switch.ts`). Nur nötig für Felder, die nicht (nur) beim
  Verlassen sichern; das Feld mit dem Fokus verlässt `followWindowClosing()` selbst (`PlatformProvider`), sobald der
  Hauptprozess das Schließen ansagt (`main/window/window-closing.ts`). Vorher läuft noch einmal, was das Band „Nicht
  gespeichert“ hält. Schlägt etwas davon fehl, dauert es länger als fünf Sekunden oder steht noch Text nur in der
  Oberfläche (`askBeforeLosingText(prüfen)`), fragt der Hauptprozess: „Zurück“ oder „Trotzdem schließen“ (bzw.
  „Trotzdem öffnen“). Beim Abmelden oder Herunterfahren schließt das Fenster ebenso: unter Windows über
  `query-session-end`, unter Linux über `powerMonitor` („shutdown“) und SIGTERM, unter macOS über das gewöhnliche
  Beenden. Das System wartet dabei nur eine Weile. Verloren gehen kann Getipptes, wenn jemand das Herunterfahren
  trotzdem erzwingt, die Frist des Systems abläuft, bevor gespeichert ist oder jemand auf die Frage geantwortet hat,
  oder der Strom ausfällt. Windows und macOS sind darauf nicht getestet, unter Linux nur SIGTERM.
- `PROJECT_SWITCH_META`: `meta` jeder Mutation, die ein anderes Projekt öffnet; sonst wartete das Sichern auf sie.
- `getProjectOriginalsQuery()`, `setProjectOriginals()`, `invalidateProjectOriginals()`: wie die Originale des ganzen
  Projekts stehen (Seite „Originaldateien“).
- `getEnvelopesQuery()`, `invalidateEnvelopes()`: die Hüllkurven der ausgewerteten Tonspuren eines Einsatzes; nach
  jeder Auswertung gelten sie als veraltet, auch wenn gleich viele Tonspuren ausgewertet sind.
- `getResearchersQuery()`, `setResearchers()`: die Forschenden des Projekts mit ihren Geräten.
- `getExportStatusQuery()`: ob die letzte Ausgabe eines Einsatzes noch zum Stand und zu den Vorgaben passt (für die
  Liste „Offen“). `getSessionExportOverviewQuery()`: alles, was der Raum „Ausgabe“ von einem Einsatz zeigt, solange
  keine Ausgabe läuft. `setSessionView()`, `setProject()`, geänderte Vorgaben und eine fertige Ausgabe lassen beide neu
  fragen. `getProjectExportOverviewQuery()`: dasselbe für „Alle Einsätze ausgeben“.
- `getProjectExportDefaultsQuery()`, `setProjectExportDefaultsInCache()`: die Vorgaben des Projekts für die Ausgabe (Ordner,
  Einstellungen); Rückgängig fragt sie neu. `getMontageVideoBytesPerHourQuery()`: wie groß das Montagevideo damit je
  Stunde wird.
- `getExportRunQuery()`: die laufende Ausgabe, eines Einsatzes oder aller, wie der Hauptprozess sie ansagt;
  `followExportRun()` hält sie aktuell, fragt an ihrem Beginn Vorgaben und Verlauf neu (der erste Lauf merkt sich den
  gewählten Ordner) und an ihrem Ende alles, was sie geändert hat (`PlatformProvider`). Bis Ausgang und Vergleich der Einsätze neu
  beantwortet sind, bleibt der Lauf so stehen, wie er zuletzt angesagt war: Sonst zeigte der Raum „Ausgabe“ kurz den
  Stand von vor der Ausgabe.
  `getSessionExportOutcomeQuery()`, `setSessionExportOutcome()` und `getProjectExportOutcomeQuery()`,
  `setProjectExportOutcome()`: wie die letzte Ausgabe ausging. Anders als bei den Originalen merkt sich das auch der
  Hauptprozess, damit ein neu geladenes Fenster es erfährt.
- `getExportFolderCheckRunQuery()`, `getExportFolderCheckOutcomeQuery()`, `setExportFolderCheckOutcome()`: die Prüfung
  eines Ausgabeordners gegen seine Prüfsummenliste und wie die letzte ausging; sie gehört keinem Einsatz.
- `EXPORT_RUN_MUTATION_KEY`, `EXPORT_FOLDER_CHECK_MUTATION_KEY`: Schlüssel der Mutationen, die so etwas starten; was
  eben angefragt wurde, zählt schon als laufend.
- `getLastViewedInPreviewPlainDateTimeMsQuery()`, `setLastViewedInPreviewPlainDateTimeMs()`: die zuletzt angesehene Stelle eines Einsatzes,
  nur im Zwischenspeicher; der Raum „Ausgabe“ zitiert sie.
- `createExportStandIns()`: fertige Antworten für alle Aufrufe der Ausgabe, für Tests und die Zustandsgalerie; ein Fall
  sagt nur, was abweicht.
- `OpenWorkItem`, `OpenWorkGroup`, `OpenWorkContext`, `countOpenWork()`: die Form, in der jeder Raum seine offenen
  Aufgaben für die Liste „Offen“ meldet (`shell`, `RoomEntry.getOpenWorkGroups`).
- `useSessionOpenWork()`, `SessionOpenWorkProvider`: der Rückweg dazu. Wie viel je Raum im offenen Einsatz noch offen ist
  und die Funktion, die die Liste „Offen“ öffnet; `shell` (`pages/RoomPage.tsx`) setzt beides, weil Räume `shell` nicht
  einbinden. Ohne Provider gilt nichts als offen.
- `getRecentProjectsQuery()`, `getCitationQuery()`: zuletzt geöffnete Projekte und die Version der laufenden App.
- `readStored()`, `writeStored()`: was sich die Oberfläche auf diesem Rechner merkt (`localStorage`); ohne Speicher
  gelten die Vorgaben und Gemerktes hält bis zum Neustart.
- `normalizeForComparing()`, `splitNormalizedWords()`, `getHighlightedParts()`: Texte vergleichen wie die Suche (ohne
  Akzente, Anführungszeichen und Groß- und Kleinschreibung; Satzzeichen um ein gesuchtes Wort zählen nicht) und Treffer
  markieren.
- `findBestSearchedPlace()`, `countSearchedWordsSideBySide()`: die eine Stelle für einen Treffer, wo sich nur eine zeigen
  lässt (Auswahl in einem Feld, Ausschnitt in einem Hinweis): dort, wo die meisten gesuchten Wörter beisammenstehen, nur
  durch Leer- oder Satzzeichen getrennt, in beliebiger Reihenfolge. Stehen sie nirgends beisammen, ist es ein Wort. Bei
  Gleichstand gewinnt die Stelle, an der sie Wörter beginnen („der“ vor „wieder“), dann die erste.
- `playback`, `usePlayback()`, `onPosition()`: die Wiedergabe (Position, läuft oder steht), außerhalb von React.
- `useMediaAddress()`, `MediaAddressProvider`: die Adresse eines Originals für `<img>`, `<audio>`, `<video>`; die
  Zustandsgalerie setzt dort ein Ersatzbild ein. `useUncachedMediaAddress()` gibt je Einhängen eine eigene Adresse
  derselben Datei: Chromium merkt sich minutenlang, was es unter einer Adresse von einem Video gelesen hat, und spielt es
  weiter, auch wenn die Datei weg ist. Unter der neuen Adresse liest es von der Platte.
- `usePDFPagePainter()`, `PDFPagePainterProvider`: zeichnet eine Seite eines PDF-Scans auf ein Canvas
  (`PaintPDFPage`). In der App macht das pdf.js aus dem Original (`images/pdfPages.tsx`, erst beim ersten PDF nachgeladen,
  Worker als `?url`); Zustandsgalerie und Tests setzen dort ein Ersatzbild ein.
- `renderImageRefJPEG()`: ein Bild des Einsatztranskripts (`ImageRef`: Foto, Scan oder umrahmter Ausschnitt, auch aus
  einer PDF-Seite) als JPEG, für die Bilder im eingebetteten Viewer der Vorschau und für die Ausgabe. Adresse und PDF-Zeichner reicht der
  Aufrufer herein (`useMediaAddress()`, `usePDFPagePainter()`), damit die Zustandsgalerie auch hier Ersatz bekommt.
- `MontageVideoImageRenderer`: Komponente ohne Aussehen, genau einmal in `shell/App.tsx`. Sie zeichnet für die Ausgabe, was
  FFmpeg nicht kann, sobald der Hauptprozess danach fragt: die Leisten des Montagevideos (die Funktion dafür reicht `shell`
  aus `montage` herein, weil `platform` dieses Modul nicht kennt) und Bilder aus PDF-Seiten (`renderImageRefJPEG()`).
  Geht ein Bild nicht, antwortet sie `null`, und die Ausgabe schreibt ohne dieses Bild weiter.
- `applyVolume()`, `releaseVolume()`: geben einem Player beim Anhören die Lautstärke, die die Aufnahme im Montagevideo
  hat (Web Audio), und nehmen ihn aus dem Graphen, solange er nicht gebraucht wird (ein späteres `applyVolume()`
  verbindet ihn wieder, denn Web Audio nimmt ein Medienelement nur einmal an); `getAppliedVolumeOfSource()` liest sie
  aus der Ansicht, `createVolumeRouting()` baut die Kette für einen eigenen `AudioContext`. Die Zahlen kommen aus
  `@feldspur/core` (`getAppliedVolume`), nicht von hier.
- `getDeviceClockState()`: wie die Uhr eines Geräts steht (Referenzuhr, abgeglichen, Vorschlag, nicht abgeglichen), aus
  der Ansicht des Einsatzes gelesen; „Material“ und „Zeitachse“ sagen es beide, die Worte stehen dort.
  `findDeviceProposal()`: der Vorschlag, der für ein Gerät zählt (der sicherste, bei Gleichstand der erste, wie der
  Hauptprozess beim Übernehmen mehrerer wählt); steht hier, weil `getDeviceClockState()` seine Abweichung zeigt.
  `findAnchoredDevice()`: das Gerät, dessen Uhr ein Anker stellt; `getDeviceClockState()` zählt nur diese Anker
  („1 Anker“), nicht einen, der ein anderes Gerät an einer Datei dieses Geräts misst.
- `setPendingUndoMessageText()`, `takePendingUndoMessageText()`: was ein Raum zu dem Schritt sagt, den er eben gemacht
  hat („Handy Testperson A geht 0:12 vor. …“). Der Raum legt seine Sätze ab, der Rahmen holt sie für die Meldung mit
  „Rückgängig“ ab (`shell/History.tsx`); ohne Sätze zeigt die Meldung den Namen des Schritts.
- `createRoomStore()`, `resetRoomStores()`: Store eines Raums aus Anfangszustand und reiner Ablauf-Funktion.

Daneben die schmale Tür `volume/index.ts` (`applyVolume`, `setListeningGain`, `closeSharedAudioContext`) für die Seite
des eingebetteten Viewers (`rooms/preview/embeddedViewer/page`): sie läuft in einem eigenen Rahmen und darf weder React noch Stores laden.

**Regeln:**

- Der Hauptprozess hält die Wahrheit. Nach jeder Änderung schickt er eine fertige Ansicht zurück; die wird
  eingesetzt, nicht nachgeladen. Nur dieses Modul schreibt in den Zwischenspeicher.
- Über die Brücke gehen Zahlen und Texte, keine `Temporal`-Objekte (sie überstehen IPC nicht).
- Zustand (die Bibliothek) und Immer stehen nur hier und in den `store.ts` der Räume
  (Lint: `feldspur/library-homes`). Ein Store zeigt nach außen benannte Aktionen oder `send`, nie `setState`.

## Laufende Vorgänge

Was im Hauptprozess länger läuft und unterwegs berichtet (Einsammeln, Originale prüfen, Tonspuren vergleichen,
ausgeben, einen Ausgabeordner prüfen), gehört dem Hauptprozess, auch der Stand „läuft gerade“. Die Oberfläche setzt ihn
nie selbst zusammen.
Jeder solche Vorgang hat dieselben drei Teile:

1. **Der Hauptprozess führt den Stand** (`main/material/collecting.ts`) und sagt ihn bei jeder Änderung vollständig an: läuft
   für welchen Einsatz, Fortschritt, „bricht ab“, am Ende `null`. Auf Nachfrage nennt er ihn (`getCollecting`), damit
   auch ein neu geladenes Fenster ihn kennt.
2. **`platform` spiegelt ihn**: eine Abfrage (`getCollectingQuery`) und ein Hörer für die ganze App (`followCollecting`
   im `PlatformProvider`). Keine Komponente und kein Hook hört selbst auf einen Kanal des Hauptprozesses.
3. **Anfragen ist eine gewöhnliche Mutation** im Hook des Moduls, dem der Vorgang gehört
   (`rooms/material/collecting/collect.ts`): Hauptprozess rufen, Antwort einsetzen. Die Callbacks stehen an der Mutation, nicht
   am Aufruf, damit sie auch laufen, wenn der Raum inzwischen verlassen wurde.

`platform` deutet dabei nichts: keine Bedingungen über den Inhalt einer Antwort (ob sie einen Hinweis verdient), keine
Texte, keine Mutationen. Das gehört dem Modul, das anfragt.

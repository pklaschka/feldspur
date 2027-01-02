# Raum „Vorschau“

**Wofür:** die Montage ansehen, wie sie später im Viewer steht: Bild und Ton aus den Originalen, daneben das
Einsatztranskript und der Kontext. Der Raum zeigt dafür den Viewer selbst (dasselbe Gerüst und Skript wie die
ausgegebene HTML-Datei) in einem Rahmen; er baut ihn nicht nach. Vorlage ist der Entwurf (`docs/redesign/entwurf`,
Bildschirme `vorschau` und `vorschau-kontext`).

**Nach außen** (`index.ts`): die Raum-Komponente `PreviewRoom` und die Befehle `PREVIEW_COMMANDS`.

## Aufbau

| Datei                                                                                                              | Was sie tut                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Room.tsx`                                                                                                         | liest die Ansicht des Einsatzes und die Vorschau (`getSessionPreviewQuery`), setzt Kopfzeile und Rahmen zusammen, zeigt an Stelle des Rahmens Platzhalter oder Meldung                                                                            |
| `PreviewLead.tsx`                                                                                                  | Kopfzeile: „Hier kommt alles zusammen.“, der Satz zum Viewer, Hinweis auf unsichere Dateien, Schalter „Zwischenzeiten überspringen“                                                                                                               |
| `model/uncertainPlacements.ts`; `uncertainPlacementNote/`: `UncertainPlacementNote.tsx`, `UnsyncedClockReason.tsx` | „9 Fotos liegen noch unsicher“ mit „Uhr abgleichen“ oder „Auf der Zeitachse prüfen“; der Satz im Tooltip, welche Uhr der Grund ist; die reine Rechnung, welche Dateien zählen                                                                     |
| `ProvisionalEpisodesNote.tsx`, `OutdatedPreviewNote.tsx`                                                           | die Marke „Episoden vorläufig …“ in der Kopfzeile; der Hinweis über dem Rahmen, wenn ein Neubau gescheitert ist                                                                                                                                   |
| `PreviewSkeleton.tsx`, `PreviewError.tsx`, `PreviewMessage.tsx`                                                    | was an Stelle des Rahmens steht: Platzhalter beim Aufbau, Fehler mit „Erneut versuchen“, „Noch nichts zu sehen.“, „Noch liegt nichts auf der Zeitachse.“                                                                                          |
| `embeddedViewer/EmbeddedViewer.tsx`                                                                                | der Rahmen (`<iframe src="./embedded-viewer.html">`), hängt Verbindung, Befehle und Tooltips an                                                                                                                                                   |
| `embeddedViewer/messages.ts`                                                                                       | die Nachrichten zwischen Raum und Seite im Rahmen, beide Richtungen; die einzige Datei, die Raum und Seite teilen                                                                                                                                 |
| `embeddedViewer/useEmbeddedViewerConnection.ts`                                                                    | die Verbindung: führt die drei folgenden zusammen, springt zur Uhrzeit der Adresse, merkt sich die gemeldete Ansicht, führt aus, worum die Seite bittet                                                                                           |
| `embeddedViewer/useFrameContent.ts`                                                                                | der Inhalt des Rahmens: schickt `load` nach `ready`, lädt den Rahmen bei neuem Inhalt neu und lässt ihm dabei den Fokus, schickt geänderte Tooltips nach                                                                                          |
| `embeddedViewer/useFrameMessages.ts`                                                                               | Senden an den Rahmen und Hören auf ihn                                                                                                                                                                                                            |
| `embeddedViewer/useImageRefJPEGDelivery.ts`                                                                        | zeichnet die Bilder, um die die Seite bittet, und schickt sie als JPEG; versucht es bis zu dreimal und schreibt jeden Fehlschlag ins Arbeitsprotokoll; nicht mehr, wenn die Seite das Bild nicht mehr braucht oder der Rahmen inzwischen neu lädt |
| `embeddedViewer/useFocusReturnToFrame.ts`                                                                          | bringt den Fokus in den Rahmen zurück, wenn sich ein Dialog der App schließt, der von dort geöffnet wurde (F1, Strg K)                                                                                                                            |
| `embeddedViewer/page/`                                                                                             | die Seite im Rahmen (eigener Einstieg `embedded-viewer.html`); kennt vom Raum nur `messages.ts`                                                                                                                                                   |
| `model/embeddedViewerLoad.ts`                                                                                      | reine Rechnung: Adressen der Originale, Lautstärken und fehlende Originale für `load`; wann neu zu laden ist                                                                                                                                      |
| `model/montagePosition.ts`                                                                                         | reine Rechnung: Stelle der Montage in Uhrzeit des Einsatzes und zurück                                                                                                                                                                            |
| `model/rememberedPreviewView.ts`                                                                                   | reine Rechnung: die gemerkte Ansicht in Uhrzeit (`RememberedPreviewView`) und die Ansicht des Viewers in Sekunden (`ViewerViewState`), in beide Richtungen                                                                                        |
| `model/editAddress.ts`                                                                                             | reine Rechnung: wohin der Stift an einer Zeile führt, je nach ihrer Herkunft; die Adressen von „Uhr abgleichen“, „Zu entscheiden“, Material und Zeitachse                                                                                         |
| `useLeaveToEditFunction.ts`                                                                                        | der Weg hinaus: schreibt die gesehene Stelle in die Adresse des Raums (ersetzend) und geht dann zum Ziel, damit „Zurück“ dieselbe Stelle findet                                                                                                   |
| `store.ts`                                                                                                         | Zustand des Raums (`preview`): gemerkte Ansicht je Einsatz, „Zwischenzeiten überspringen“ und „Kontext“ über Einsätze und Neustart hinweg                                                                                                         |
| `commands.ts`; `embeddedViewer/usePreviewViewerCommands.ts`                                                        | die Befehle des Raums mit ihren Tasten und welche Aktion des Viewers jeder auslöst                                                                                                                                                                |
| `embeddedViewer/useViewerTooltips.ts`                                                                              | die Tooltips der Knöpfe im Viewer, die Befehle sind, mit den Tasten aus der Registry                                                                                                                                                              |

## Die Seite im Rahmen

`embedded-viewer.html` (neben `index.html`) ist eine eigene Seite mit eigenem Einstieg im Build (`vite.config.ts`,
`vite.gallery.config.ts`). Sie lädt weder React noch die Stores der App: aus anderen Modulen holt sie nur, was ohne
beides auskommt: `montage` (was an einer Stelle der Montage einzublenden ist), `sound` (Lautstärke und Gleichlauf) und
`model` (Abschnitte der Montage, Lage auf der Achse).

| Datei in `embeddedViewer/page/`                    | Was sie tut                                                                                                                                                                                                                                                                                                                                     |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `embeddedViewerPage.ts`                            | Einstieg: meldet `ready`, nimmt die Nachrichten des Raums an, lädt bei `load` einmal                                                                                                                                                                                                                                                            |
| `loadEmbeddedViewer.ts`                            | setzt Gerüst und Regeln des Viewers ein, startet sein Skript (`runViewer`) mit dem `MontagePreviewPlayer`, hängt Tooltips, Meldungen und Bitten an                                                                                                                                                                                              |
| `viewerStyle.ts`                                   | setzt `VIEWER_CSS` aus dem Medienpaket ein (`packages/media/src/viewer/style.ts`): dieselben Regeln wie in der ausgegebenen HTML-Datei, ein Aussehen an einer Stelle. Schriften und Tokens kommen aus `renderer/embedded-viewer.css`; was nur der Rahmen der App ausblendet, hängt an `data-viewer-variant="embedded"` (`embedded-viewer.html`) |
| `montagePreviewPlayer.ts`                          | gibt sich dem Skript als sein `<video>` aus (`ViewerHost`): eigene Abspielmarke, führt die Originale nach, lässt die Schildchen setzen                                                                                                                                                                                                          |
| `videoStandIn.ts`                                  | was das Skript für sein `<video>` hält: Eigenschaften, Methoden und Ereignisse, hinter denen der Player steht                                                                                                                                                                                                                                   |
| `montagePlayheadController.ts`, `montageMoment.ts` | reine Rechnung: die Stelle der Montage über die Zeit; welche Originale an einer Stelle laufen und wo in ihrer Datei                                                                                                                                                                                                                             |
| `contextColumn.ts`                                 | die Spalte „Kontext“: öffnen, schließen und melden, dass es geschah                                                                                                                                                                                                                                                                             |
| `montageMediaElements.ts`, `montageStage.ts`       | die `<video>`- und `<audio>`-Elemente der Originale (Kachel, Stelle, Lautstärke, Gleichlauf, nächster Abschnitt im Voraus); `assignElements.ts` verteilt die Originale auf sie; darüber die Schildchen (`packages/media/src/viewer/style/stageTags.css`): Uhrzeit, Montage-ID, Aufnahme und Hinweise je Kachel                                  |
| `keyForwarding.ts`                                 | bietet jeden Tastendruck zuerst der App an; die Regeln, welche Tasten im Rahmen bleiben (Tippen, Knöpfe, Regler, offener Dialog)                                                                                                                                                                                                                |
| `viewReporting.ts`                                 | meldet `viewChanged`, sobald sich Stelle, „läuft mit“, oberste Zeile, Suchtext oder Ausschnitt der Zeitleiste ändern                                                                                                                                                                                                                            |
| `lineRequests.ts`                                  | Stift, „Uhr abgleichen“ und „Alle Tasten“: hält an, macht die Zeile zur aktuellen, meldet die Ansicht und bittet dann den Raum                                                                                                                                                                                                                  |
| `imageRefJPEGs.ts`                                 | bittet um Bilder, kurz bevor sie in Sicht kommen, sagt ab, was schon wieder aus der Sicht ist, bittet nach einer Minute ohne Antwort noch zweimal, und setzt die Bilder ein, an der Zeile und im offenen Dialog (oder den Satz, dass sich das Bild nicht zeigen lässt)                                                                          |
| `originalNotes.ts`                                 | der Hinweis unter der Abspielleiste: Originale fehlen („Im Material zeigen“) oder lassen sich nicht abspielen                                                                                                                                                                                                                                   |
| `viewerPage.ts`                                    | was die Dateien hier vom Gerüst wissen: Zeilen finden, ihre Stelle lesen, der Griff des Skripts (`window.feldspur`)                                                                                                                                                                                                                             |

Unter `file://` (gepackte App, Galerie) nennt `MessageEvent.origin` die Herkunft `"null"`; `messages.ts` hat dafür
`getMessageTargetOrigin` und `isMessageFromOwnOrigin`, die Raum und Seite beide benutzen. Geprüft wird zusätzlich das
Fenster des Absenders.

Die Namen der Aktionen des Viewers stehen einmal, in `VIEWER_ACTION_NAMES` (`@feldspur/media/viewer-runtime`).

## Wer was weiß

Der Raum rechnet in Uhrzeit des Einsatzes (`PlainDateTimeMs`), der Viewer in Sekunden der Montage. Übersetzt wird nur
im Raum (`model/montagePosition.ts`, `model/rememberedPreviewView.ts`); die Seite im Rahmen bekommt und meldet nur Sekunden. Eine
Uhrzeit in einer übersprungenen Zwischenzeit führt an den Anfang ihrer Tafel.

Die gemerkte Ansicht steht in Uhrzeit, damit sie den Wechsel von „Zwischenzeiten überspringen“ übersteht: die andere
Montage hat andere Sekunden, aber dieselben Uhrzeiten. Suchtext und Ausschnitt der Zeitleiste gehören dazu; der
Ausschnitt endet mit dem Umschalten, weil dieselben Uhrzeiten dort eine andere Breite ergäben.

## Nachrichten

Alle über `postMessage`, Typen in `embeddedViewer/messages.ts`. Der Raum nimmt nur an, was vom Fenster seines Rahmens
und von der eigenen Herkunft kommt.

| Richtung     | Nachricht                    | Wann, und was daraufhin geschieht                                                                                                                                                             |
| ------------ | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Seite → Raum | `ready`                      | die Seite kann Nachrichten annehmen; der Raum schickt `load` und, ob der Kontext offen ist                                                                                                    |
| Raum → Seite | `load`                       | die Vorschau, die Ansicht zum Öffnen (oder keine: Anfang), Adressen und Lautstärken der Originale, fehlende Originale, Tooltips mit Tasten                                                    |
| Seite → Raum | `viewChanged`                | einmal gleich nach `load`, dann bei jeder Änderung von Stelle, „läuft mit“, oberster Zeile, Suchtext oder Ausschnitt der Zeitleiste; der Raum merkt sie sich und zeigt den Rahmen als geladen |
| Raum → Seite | `runAction`                  | ein Befehl des Raums wurde ausgelöst (Taste, Menü, Suche); `deviceTrackIndex` bei den Ziffern                                                                                                 |
| Raum → Seite | `seek`                       | die Adresse des Raums nennt eine andere Uhrzeit, während der Rahmen schon steht; der Raum rechnet sie in `positionSeconds` um                                                                 |
| Raum → Seite | `setTooltips`                | Sprache der App oder Tastaturlayout haben gewechselt, während der Rahmen steht                                                                                                                |
| Raum → Seite | `showContext`                | Spalte „Kontext“ öffnen oder schließen (nach `load`, bei Esc)                                                                                                                                 |
| Seite → Raum | `playbackSettingsChanged`    | Tempo, Lautstärke, Solo oder Stumm wurden geändert; der Raum merkt es sich bis zum Beenden der App und gibt es beim nächsten `load` mit                                                       |
| Seite → Raum | `contextShown`               | die Spalte „Kontext“ wurde geöffnet oder geschlossen; der Raum merkt es sich                                                                                                                  |
| Seite → Raum | `messageShown`               | eine kurze Meldung des Viewers; die App zeigt sie als ihre eigene Benachrichtigung (im Vollbild zeigt die Seite sie selbst)                                                                   |
| Seite → Raum | `editRequested`              | Stift an einer Zeile; der Raum schlägt ihre Herkunft nach (`sessionTranscriptEntryOrigins`) und geht dorthin                                                                                  |
| Seite → Raum | `deviceClockSyncRequested`   | „Uhr abgleichen“ an einer Zeile; der Raum geht zur Aufgabe „Uhren“ der Zeitachse                                                                                                              |
| Seite → Raum | `missingOriginalsRequested`  | „Im Material zeigen“ am Hinweis auf fehlende Originale; der Raum geht ins Material                                                                                                            |
| Seite → Raum | `keySheetRequested`          | „Alle Tasten“; der Raum öffnet das Tastenblatt des Raums                                                                                                                                      |
| Seite → Raum | `imageRefJPEGNeeded`         | ein Bild kommt in Sicht (oder kam nach einer Minute noch nicht, `isOverdue`); der Raum rendert es (`renderImageRefJPEG`) und antwortet mit `imageRefJPEG`                                     |
| Seite → Raum | `imageRefJPEGNoLongerNeeded` | das Bild ging aus der Sicht, bevor es kam; der Raum lässt es liegen, damit das gerade Sichtbare nicht dahinter wartet                                                                         |
| Raum → Seite | `imageRefJPEG`               | die Bytes eines Bildes als JPEG, oder `null`, wenn es sich auch beim dritten Versuch nicht zeichnen lässt                                                                                     |

Ob der Rahmen neu geladen wird, entscheidet `getLoadKey` (`model/embeddedViewerLoad.ts`): `contentKey` der Vorschau,
Lautstärken und fehlende Originale. Gleicher Schlüssel, nichts geschieht; neuer Schlüssel, der Rahmen lädt neu, meldet
`ready` und bekommt `load` mit der gemerkten Ansicht. Lag der Fokus im Rahmen, liegt er danach wieder dort.

Einen Sprung meldet die Seite sofort (`viewChanged`), alles andere höchstens alle 400 ms: sonst ginge die Stelle
verloren, wenn gleich nach dem Sprung der Raum oder die Montage wechselt.

Wird der Raum verlassen, verschwindet der Rahmen, und die Seite lässt die Originale selbst los (`pagehide` in
`embeddedViewerPage.ts`); eine Nachricht käme dafür zu spät.

## Wiedergabe

Die Abspielmarke läuft nach der Uhr der Seite, die Originale werden ihr nachgeführt. Zwei Takte bewegen sie: die Bilder
des Fensters (damit die Marke gleitet) und alle 100 ms ein Abgleich mit den Originalen. Nur der zweite läuft weiter, wenn
das Fenster minimiert oder verdeckt ist; wer nur zuhört, hört die nächste Aufnahme trotzdem rechtzeitig. Ein Sprung im
Original, der noch läuft, wird nicht wiederholt, und der nächste zielt um seine Dauer voraus: Auf einer langsamen
Festplatte folgte sonst Sprung auf Sprung. Beginnt ein neuer Abschnitt, wird schon mit dem nächsten Bild des Fensters
abgeglichen (`syncStageInNewShot`): Ein Video, das während der Wiedergabe einsetzt, ist von seinem ersten Bild an zu
sehen.

Mehrere Originale laufen im Gleichlauf wie auf der Zeitachse (`sound`, Regeln in `sound/README.md`): Nach
„Abspielen“ und nach einem Sprung beginnen sie gemeinsam, und die Marke wartet so lange, höchstens eine halbe Sekunde
(`hold` und `letGo` in `montagePlayheadController.ts`). Für den Viewer läuft die Wiedergabe da schon. Die Originale des
nächsten Abschnitts laden fünf Sekunden vorher in freien Elementen (`findUpcomingMoment`); läuft ein Original über die
Grenze weiter, behält es sein Element (`assignElements.ts`). Beginnt der nächste Abschnitt innerhalb einer Sekunde nach
„Abspielen“ oder einem Sprung, wartet die Marke auch, bis seine Originale geladen sind, in derselben halben Sekunde.

Solo und Stumm ändern nur die Verstärkung in Web Audio (`setListeningGain`). Die Elemente selbst sind nie stumm, sonst
spränge bei jedem Wechsel der Tonspur das Bild.

## Viele Aufnahmen zugleich

Im Bild stehen höchstens vier Videos (`MAX_TILES`), wie im Montagevideo. Zu hören sind alle Aufnahmen, auch das fünfte
Video; die `<audio>`-Elemente dafür entstehen erst bei Bedarf. Welche Videos keinen Platz im Bild haben, sagt ein
Schildchen in der Bildmitte. Das Montagevideo sagt es nicht.

## Große Einsätze

Gemessen in der gebauten App mit 479 Videos, drei langen Tonaufnahmen und 6000 Zeilen über fast zehn Stunden: vom
Klick auf „Vorschau“ bis zur ersten Zeile 2,9 s (davon 0,4 s im Hauptprozess), ein Sprung 0,1 s, die Suche nach einem
einzelnen Buchstaben 0,75 s, Abspielen mit „läuft mit“ bei 60 Bildern je Sekunde. Das Fenster braucht dabei rund
0,3 GB mehr.

## Datenfluss

```mermaid
flowchart TD
  main["Hauptprozess: getSessionPreview"] -->|SessionPreview| query["getSessionPreviewQuery (platform)"]
  view["Ansicht des Einsatzes (SessionView)"] --> room["Room.tsx"]
  query --> room
  room --> lead["PreviewLead: Hinweis, Schalter"]
  lead -->|switchMontageMode| store["store.ts (preview)"]
  store -->|montageMode| query
  room --> viewer["EmbeddedViewer.tsx"]
  viewer --> connection["useEmbeddedViewerConnection"]
  address["Adresse ?plainDateTimeMs="] --> connection
  store -->|rememberedPreviewView, isShowingContext| connection
  load["embeddedViewerLoad.ts"] --> connection
  tooltips["useViewerTooltips"] --> connection
  connection -->|"load, seek, showContext, imageRefJPEG"| page["Seite im Rahmen (embeddedViewer/page)"]
  commands["usePreviewViewerCommands (Tasten, Menü)"] -->|runAction| page
  page -->|"ready, viewChanged, contextShown"| connection
  connection -->|rememberView, showContext, hideContext| store
  connection -->|tick| playback["playback (platform)"]
  page -->|"editRequested, deviceClockSyncRequested"| leave["useLeaveToEditFunction + editAddress.ts"]
  leave -->|"Stelle in die Adresse, dann Ziel"| router["Router"]
  page -->|imageRefJPEGNeeded| rendering["renderImageRefJPEG (platform)"]
  rendering -->|imageRefJPEG| page
  page -->|keySheetRequested| keySheet["Tastenblatt (commands)"]
```

## Zustände

| Zustand                            | Was der Raum zeigt                                                                                                                                                                                                                             |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vorschau wird aufgebaut            | Kopfzeile, darunter der Platzhalter (`PreviewSkeleton`); der Rahmen ist da, aber versteckt                                                                                                                                                     |
| Vorschau lässt sich nicht aufbauen | Kopfzeile, „Die Vorschau lässt sich nicht aufbauen.“ mit dem Fehler und „Erneut versuchen“                                                                                                                                                     |
| Neubau scheitert                   | die Vorschau davor bleibt stehen, darüber ein Hinweis mit dem Fehler und „Erneut versuchen“                                                                                                                                                    |
| Tonspuren nicht alle ausgewertet   | Marke „Episoden vorläufig …“: Leerlauf in Aufnahmen kürzt oder teilt Episoden erst nach der Tonanalyse; bis dahin schneidet die Vorschau wie die Ausgabe nach den Aufnahmen, die Zeitachse zeigt vor der ersten gemessenen Aufnahme noch keine |
| Einsatz ohne Dateien               | „Noch nichts zu sehen.“ mit Link „Zum Material“                                                                                                                                                                                                |
| keine Datei hat eine Uhrzeit       | „Noch liegt nichts auf der Zeitachse.“ mit Link „Zur Zeitachse“                                                                                                                                                                                |
| Vorschau da                        | der Rahmen über den Rest des Raums; die Vorschau bleibt stehen, während eine neue geholt wird                                                                                                                                                  |
| Dateien liegen unsicher            | Hinweis in der Kopfzeile: Zahl und Art (Foto, Aufnahme, Datei), dazu der Weg, es zu klären                                                                                                                                                     |
| Einsatz ohne Episoden              | Schalter „Zwischenzeiten überspringen“ gesperrt, mit Erklärung                                                                                                                                                                                 |
| Original fehlt                     | der Raum nennt der Seite die fehlenden Originale (`missingOriginalSourceIds`); den Hinweis zeigt die Seite                                                                                                                                     |

Die Vorschau wird nicht über Suspense gelesen: der Rahmen muss stehen bleiben, während sie geholt wird, sonst fingen
Wiedergabe und Ansicht jedes Mal von vorn an.

## Tasten

Die Tasten gehören den Befehlen des Raums (`commands.ts`), nicht der Seite: die Registry bindet sie, der Raum schickt
`runAction`. Hat die Seite im Rahmen den Fokus, bietet sie jeden Tastendruck zuerst der App an
(`page/keyForwarding.ts`): sie löst ihn als Ereignis am `<body>` der App aus, und was ein Befehl dort nimmt, ist im
Rahmen verbraucht. Was beim Tippen im Suchfeld, an Knöpfen und Reglern im Rahmen bleibt, steht dort als Regel. Am Mac
kommen Menükürzel nicht als Taste, sondern als gewählter Menüeintrag an; `getMenuAction` (`shell/nativeMenu/menu.ts`) schaut
dafür in den Rahmen hinein. Die Ziffern `1` bis `9` und `0` sind zehn Befehle
ohne Eintrag im Menü (`isOneOfKeySeries`).

Das Blatt „Alle Tasten“ zeigt die Tasten des Raums in denselben vier Abschnitten und in derselben Reihenfolge wie die
ausgegebene HTML-Datei (`?`): „Abspielen und springen“, „Ton“, „Ansicht“, „Text und Suche“. Gegensätzliche Tasten teilen
sich eine Zeile. Was sich in `keySheet.ts` ändert, gehört auch in `packages/media/src/viewer/dialogs-html.ts`.

F4 (Abspielen, neben der Leertaste) sowie F8, F9, F3 und F5 (5 Sekunden zurück und vor, neben ← und →) gelten auch beim
Tippen im Suchfeld und solange im Rahmen ein Bild groß oder ein Dialog offen ist. F3, F4 und F5 gibt es nur im Raum, nicht
in der ausgegebenen HTML-Datei: Im Browser sucht F3 weiter, und F5 lädt neu.

`G` (zu einer Uhrzeit springen), `J` und `L` (30 Sekunden zurück und vor) und `?` (Tastenliste) tun im Raum dasselbe wie
in der ausgegebenen HTML-Datei (`ACTION_OF_KEY` in `packages/media/src/viewer/runtime.ts`): `?` öffnet hier das Blatt
„Alle Tasten“ der App wie F1, denn die Tastenliste des Viewers gibt es im Raum nicht. `+`, `-` und `?` sind als Zeichen
gebunden, Buchstaben und Ziffern als Lage. Auf AZERTY tippt die Zifferntaste 6 das `-` und verkleinert; „Nur Spur 6 hören“
liegt dort auf Umschalt und der Taste, wie in der HTML-Datei. Eine Ziffer ohne Spur oder ohne Ton tut nichts.

## Näher am Entwurf als der ausgegebene Viewer

- **Schildchen im Bild** (`montageStage.ts`, `packages/media/src/viewer/style/stageTags.css`): Uhrzeit oben links, Montage-ID oben rechts (Tooltip
  erklärt sie), je Kachel unten links die Aufnahme („V-02 · Kamera Stativ“). Es sind Elemente über dem Bild in fester
  Lesegröße, auch im Vollbild. Ohne Bild steht in derselben Bildsprache „Nur Ton“, „Keine Aufnahme an dieser Stelle“
  oder die Tafel einer übersprungenen Zwischenzeit; laufen mehr als vier Videos zugleich, nennt ein Schildchen in der
  Bildmitte die übrigen („Nicht im Bild: V-05“), von denen nur der Ton läuft; ein fehlendes oder nicht abspielbares
  Original nennt ein Schildchen in seiner Kachel.
- **Kurze Zeilen** (`packages/media/src/viewer/short-line.ts`, nur mit `app: true`): Kurzzeichen der Quelle farbig an
  jeder Zeile, „F-010 Foto IMG_0230.jpg“, „T-02 · 2“ mit „notiert 10:56, bezieht sich auf 10:41 – 10:56“, „Ende
  Episode 1 · Zwischenzeit bis 11:40“. Was dadurch wegfällt, steht als Tooltip und, unsichtbar, für Vorleseprogramme
  in der Zeile. Tagebuch und Kontext stehen ohne „Volltext:“ da, „Kurzform:“ und „Randnotiz:“ bleiben. Die Kurzzeichen
  der Tagebucheinträge gibt der Hauptprozess mit (`ViewerOptions.diaryEntryLabelById`). Die ausgegebene HTML-Datei
  behält ihren ausführlichen Wortlaut.
- **Meldungen** (etwa „Der Einsatz läuft von 10:00 bis 12:31.“) zeigt die App als ihre Benachrichtigungen
  (`messageShown`); nur im Vollbild, wo von der App nichts zu sehen ist, zeigt sie die Seite selbst.
- **Zeitpunkt im Bild:** Immer mit Tag und Zeitzone des Einsatzes („14.09.2026, 10:41:07 MESZ“). Auf der Zeitleiste
  trägt Mitternacht den neuen Tag als Schildchen.
- **Sprung an eine Stelle** (`?plainDateTimeMs=`): Beginnt dort eine Zeile, wird genau sie die aktuelle
  (`findSessionTranscriptEntryIndexAt`). Die Position allein reicht nicht: Die Abschnitte der Montage beginnen auf ganzen
  Videobildern, die Zeilen nicht, und die Umrechnung landet bis zu ein halbes Bild davor, also auf der Zeile darüber.
- **Suche:** Treffer färbt das Skript über benannte Bereiche (`CSS.highlights`, `findMatches` in `runtime.ts`), ohne den
  Text der Zeilen anzufassen. Mit `<mark>` in den Zeilen stürzte das Fenster ab, sobald ein Programm über die
  Bedienungshilfen mitlas; die ganze Erklärung steht an `findMatches`.
- **Lautstärkeregler:** wirkt hinter dem Anheben leiser Aufnahmen und nach Gehör (Potenz 4/3), damit er über den ganzen
  Weg gleichmäßig leiser wird (Mitte: 8 dB, ein Achtel: 24 dB).
- **Fenstergrößen** (`packages/media/src/viewer/style/columns.css`): ab 1250 px Fensterbreite die Spalten des Entwurfs; der Kontext nimmt sich seinen
  Platz vom Bild, das dadurch nie größer wird. In kleineren Fenstern stehen Bild und Einsatztranskript nebeneinander,
  Wiedergabeleiste und Zeitleiste darunter über die volle Breite, und der Kontext liegt an der Stelle des Bildes.
- **Speicher:** Verlässt jemand den Raum, gibt die Seite Originale, Ton und Bilder sofort frei (`release` in
  `loadEmbeddedViewer.ts`), statt auf das Aufräumen des Browsers zu warten.
- **Rahmen:** `allow="fullscreen *; autoplay *"`, weil die gebaute App ihre Seiten als Dateien lädt und jede Datei
  eine eigene Herkunft hat.

# @feldspur/media

Alles, was Mediendateien und die Ausgabe betrifft, ohne Oberfläche und ohne Electron: Material lesen und einordnen,
Ton auswerten, Montage planen und rechnen, Ausgabeordner schreiben und prüfen. FFmpeg läuft als eigener Prozess.
Einstieg: `src/index.ts`; was auch die Oberfläche braucht, liegt in Dateien, die überall laufen (`*.shared.ts`, ohne Node), und hat eigene
Einstiege (`@feldspur/media/export-files`, `@feldspur/media/layout`; Liste in `package.json`). Innerhalb des Pakets reicht
ein Ordner solche Dateien über seine zweite Tür weiter, `index.shared.ts`.

## Wie eine Ausgabe entsteht

`exportSession` (`src/export/export.ts`) schreibt den Ordner eines Einsatzes. Welcher Ordner das ist und mit welchen
Vorgaben, entscheidet die App (`apps/desktop/src/main/export/scopes/session-export.ts`).

1. **Plan** (`export-settings.ts`, `export-plan.ts`, `export-folder-plan.ts`, `export-names.ts`): was die Vorgaben
   bedeuten, welche Dateien entstehen und unter welchen Namen. Der Raum „Ausgabe“ zeigt denselben Plan vorher an.
2. **Liegen lassen** (`export-keep.ts`): Montagevideo, Dokumentvariablen und Begleitprotokoll bleiben liegen, wenn ihr
   Schlüssel (alles, was sie bestimmt) noch derselbe ist und niemand die Datei angefasst hat (Stempel aus Größe und
   Änderungszeit). Was sich nicht belegen lässt, wird neu geschrieben.
3. **Prüfen** (`export-check.ts`, `export-space.ts`, `export-protection.ts`, `export-ownership.ts`): Namen, eigene
   Dateien der Person mit einem Namen der Ausgabe, seither geänderte Dateien, Schreibrechte, offene Dateien,
   Pfadlänge, Platz. Scheitert etwas, ist noch nichts geschrieben.
4. **Aufräumen** (`export-clear.ts`): Prüfsummenliste, LIESMICH und RO-Crate der letzten Ausgabe verschwinden
   zuerst, denn sie beschrieben sonst einen gemischten Ordner; dazu übrig gebliebene Teildateien und Dateien, die
   nicht mehr ausgewählt sind.
5. **Schreiben** (`export-writers.ts` in der Reihenfolge von `EXPORT_FILE_KINDS_IN_WRITING_ORDER`, womit sie
   arbeiten: `export-job.ts`): jede Datei als Teildatei (`….feldspur-teil.mp4`) neben ihrem Platz, erst vollständig
   umbenannt (`export-write.ts`). Unter einem endgültigen Namen liegt deshalb nie eine halbe Datei. LIESMICH,
   Metadaten und Prüfsummenliste (`export-checksums.ts`) kommen zuletzt.
6. **Merken** (`export-folder.ts`, `export-folder-inventory.ts`): Was gerade im Ordner liegt, geht nach jeder Datei
   an die App und in die Projektdatei. Auch nach Abbruch oder Absturz weiß die nächste Ausgabe, was da ist.

## Aufnahmen, die nicht im Montagevideo sind

Die Montage nach Episoden reicht von der ersten bis zur letzten Episode oder dem ersten bis letzten Ereignis. Leerlauf
davor und danach macht sie nicht länger. Eine Aufnahme, die ganz dort liegt oder dort beginnt, bleibt trotzdem Teil des
Einsatzes (`recording-in-montage.ts`): Sie steht mit ihrer eigenen Uhrzeit am Anfang oder Ende des Einsatztranskripts,
mit dem Grund, warum sie nicht zu hören ist, ebenso ihre Transkriptzeilen. Das Begleitprotokoll verweist darauf.

## Wie Feldspur Uhrzeit und Gerät einer Datei errät

- **Dateiname** (`filename.ts` in `@feldspur/core`): Datum und Uhrzeit. Fehlt das Jahr („21. Sept. um 11-42“), kommt es
  aus den Metadaten derselben Datei, und nur, wenn beide höchstens einen Tag auseinander liegen. Sonst sagt der Name
  nichts.
- **Anfang oder Ende** (`clip-times.ts`): Das Datum in den Metadaten gilt als Aufnahmebeginn, bis der Dateiname oder
  Überschneidungen zeigen, dass das Gerät es beim Abschließen der Datei schreibt.
- **Gerät** (`guessDevice` in `import.ts`): das Modell aus den Metadaten, sonst die Familie des Dateinamens (Ziffern
  zählen als gleich, die Endung zählt mit). Der Zusatz einer Kopie („C0012 2.MP4“, „C0012 Kopie.MP4“) zählt nicht.

## Was eine Ausgabe anfassen darf

Im Ordner liegen vielleicht auch Dateien der Forschenden. Diese Regeln binden jede Änderung am Schreiben:

- **Schreiben:** nur in den Unterordner des Einsatzes, nur Namen aus dem Plan (`getOutPath` wirft, wenn ein Name
  hinausführt). Oben im Ausgabeordner liegen nur die gemeinsamen Dateien von „Alle Einsätze ausgeben“
  (`project-folder.ts`).
- **Überschreiben und Entfernen:** nur Dateien, die Feldspur selbst geschrieben hat (`getOwnFileNames` in
  `export-ownership.ts`). Das sagt der Stand der letzten Ausgabe in der Projektdatei (`ExportRecord.files`). Kennt das
  Projekt keine Ausgabe in diesem Ordner, sagt es der Ordner: seine Prüfsummenliste oder das, was Feldspur in seine
  Dateien schreibt. Liegt unter einem Namen der Ausgabe eine andere Datei, hält die Ausgabe an
  (`media/export.foreignFileInFolder`). Dazu kommen eigene Teildateien und leere Ordner unter `Originale/`.
- **Seither geändert:** Auch eine eigene Datei wird weder ersetzt noch entfernt, wenn jemand sie seit der letzten
  Ausgabe geändert hat (Notizen im Einsatztranskript, Arbeit in der Kopie der Projektdatei): Die Ausgabe hält an und
  nennt die Datei (`media/export.changedFileInFolder`). Wie das geprüft wird, steht im nächsten Abschnitt.
- **Nie:** Dateien mit fremden Namen, das Original einer Quelle, die offene Projektdatei, Ordner anderer Einsätze und
  der frühere Ordner eines umbenannten oder umdatierten Einsatzes. Er bleibt liegen, und die App nennt ihn.
- **Prüfen:** `verifyFolder` (`originals-copy.ts`) vergleicht einen Ordner mit seiner Prüfsummenliste und liest nur.

## Schutz dessen, was Menschen geändert haben

**Die Regel:** Eine Ausgabe ersetzt oder entfernt nur Dateien, die Feldspur selbst geschrieben hat, und davon keine,
die jemand seither geändert hat. Liegt eine fremde oder geänderte Datei im Weg, hält die Ausgabe an und nennt sie; die
Datei bleibt, wie sie ist. Wer sie umbenennt, woanders hinlegt oder löscht, kann erneut ausgeben. Ein Halt zu viel
kostet einen Handgriff, eine ersetzte Datei die Arbeit eines Menschen. Wo sich eine Änderung nicht erkennen lässt,
steht unten unter „Grenzen“.

**Die zwei Fragen an jede Datei, die im Weg liegt:**

| Frage                               | Beleg                                                                                                                                                             | Wo                                        | Sonst                              |
| ----------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------- |
| Hat Feldspur die Datei geschrieben? | Der Stand der letzten Ausgabe in der Projektdatei nennt sie (`ExportRecord.files`). Ohne Stand: die Prüfsummenliste im Ordner oder ein Kennzeichen in der Datei.  | `getOwnFileNames` (`export-ownership.ts`) | `media/export.foreignFileInFolder` |
| Liegt sie noch so da?               | Ihr Stempel aus Größe und Änderungszeit ist der, den die Ausgabe vermerkt hat (`ExportRecord.fileStamps`); bei der Zeit zählen erst mehr als zwei Sekunden (FAT). | `isFileChangedSince` (`export-keep.ts`)   | `media/export.changedFileInFolder` |

Originale und die offene Projektdatei fasst die Ausgabe gar nicht an, auch wenn sie den Namen einer ihrer Dateien
haben (`export-protection.ts`).

**Wann geprüft wird.** Eine Ausgabe dauert mit Montagevideo Stunden, und in dieser Zeit wird im Ordner gearbeitet.
Geprüft wird deshalb nicht einmal, sondern vor jedem Schritt, der etwas ersetzt oder entfernt:

1. **Vor der ersten Änderung** (`prepareFolder` in `export-check.ts`): alles, was geschrieben oder herausgenommen
   wird. Scheitert das, ist der Ordner unberührt.
2. **Vor dem Herausnehmen** (`getFileNamesToClear` und `clearFolder` in `export-clear.ts`): nach den Standbildern
   alle Dateien noch einmal, dann jede unmittelbar vor dem Löschen. Herausgenommen wird nur, was beim Start als
   eigene Datei dalag.
3. **Vor jedem Umbenennen** (`ExportFolderInventory.claim` in `export-folder-inventory.ts`, gerufen über
   `beforeReplacing` in `export-write.ts`): wenn die neue Datei fertig als Teildatei daliegt, und vor jedem
   weiteren Versuch, falls ein anderes Programm die alte festhält. Liegt auf einem Platz, der beim Start frei war
   oder den die Ausgabe selbst geräumt hat, inzwischen eine Datei, ist sie fremd.
4. **Nach dem Umbenennen** wird nicht nachgesehen, was daliegt: Die neue Datei bekommt den Stempel, den ihre
   Teildatei hatte. Wer im selben Augenblick speichert, dessen Datei gilt bei der nächsten Ausgabe als geändert.

Der Bestand (`ExportFolderInventory`) führt dabei für jede Datei im Ordner ihren Stempel. Nach jeder Datei geht er in
die Projektdatei (`ExportFolder.reportFolderState`), sodass die nächste Ausgabe auch nach Abbruch oder Absturz weiß,
was Feldspurs ist.

**Wenn der Stempel abweicht, die Datei aber unverändert ist** (Ordner ohne Änderungszeiten kopiert oder aus einer
Sicherung zurückgespielt, FAT-Laufwerk nach der Zeitumstellung, Projekt aus einer älteren Sicherung): Dann entscheidet
die Prüfsummenliste im Ordner (`findChangedFile` in `export-check.ts`). Die Datei wird gelesen; steht sie mit genau
dieser Prüfsumme in der Liste, liegt sie da, wie eine Ausgabe sie geschrieben hat, und die Ausgabe hält nicht an.

- Gelesen wird nur vor der ersten Änderung (Schritt „Prüfsummenliste“ im Fortschritt, abbrechbar). Fehlt die Liste
  oder nennt sie eine der Dateien nicht, wird nichts gelesen, und die Ausgabe hält an.
- Die Liste selbst steht nicht in sich; sie zählt, solange sie nichts als Prüfsummen enthält. Einer Liste, die der
  Stand der letzten Ausgabe nicht nennt (jemand hat sie selbst erzeugt), glaubt Feldspur nicht.
- Kennt der Stand für eine Datei gar keinen Stempel, nennt die Liste sie aber mit einer anderen Prüfsumme, gilt sie
  als geändert.
- Für eine verbürgte Datei gilt von da an der Stempel, den sie beim Lesen hatte: Die Liste wird als Erstes
  herausgenommen, und nach einem Abbruch soll die Datei nicht wieder als geändert gelten. Verbürgte Dateien werden
  trotzdem neu geschrieben, denn die Liste sagt nicht, aus welchem Stand des Projekts sie stammen.

**Damit die Liste nie für die Arbeit eines Menschen bürgt,** nennt sie jede Datei so, wie Feldspur sie geschrieben
hat, nicht so, wie sie am Ende daliegt (`export-checksums.ts`, `ExportJob.checksumByFileName`). Wer Notizen ins
Einsatztranskript speichert, während das Montagevideo noch entsteht, dessen Datei meldet „Prüfsummen einer Ausgabe
prüfen…“ als geändert, und die nächste Ausgabe hält an ihr an. Montagevideo und Kopie der Projektdatei sind zu groß,
um ihre Prüfsumme beim Schreiben zu merken: Wurden sie während der Ausgabe geändert, fehlen sie in der Liste.

**Wenn eine Ausgabe vorzeitig endet.** Vor dem Umbenennen nimmt `claim` den Stempel der alten Datei zurück und
vermerkt das in der Projektdatei: Stürzt die App unmittelbar nach dem Umbenennen ab, gälte Feldspurs neue Datei sonst
als geändert. Endet die Ausgabe ohne Absturz dazwischen (abgebrochen; alte Datei in einem anderen Programm geöffnet;
Halt an dieser Datei), bekommt die alte Datei ihren Stempel zurück (`settleClaims`).

**Was nicht anhält:** eine gelöschte Datei (sie wird neu geschrieben) und eine Datei, die ohnehin liegen bleibt (eine
Kopie eines Originals mit neuer Änderungszeit und gleichem Inhalt).

**Grenzen.** Hier lässt sich eine Änderung nicht erkennen, oder die Ausgabe hält an, obwohl niemand etwas geändert
hat:

- _Kein Stempel und keine Prüfsummenliste:_ Stand aus einer älteren Version; Datei, deren Platz eine abgestürzte
  Ausgabe schon belegt, aber noch nicht ersetzt hatte. Eine solche Datei wird wie bisher neu geschrieben oder
  entfernt.
- _Die gemeinsamen Dateien von „Alle Einsätze ausgeben“_ oben im Ausgabeordner (LIESMICH, Metadaten, Kopie der
  Projektdatei) haben keinen Stempel und werden ersetzt (`apps/desktop/src/main/export/scopes/project-export-folder.ts`).
- _Gleiche Größe binnen zwei Sekunden_ nach der Ausgabe geändert: bleibt unerkannt.
- _Zwischen der letzten Prüfung und dem Umbenennen oder Löschen selbst_ liegt kein Warten mehr, aber auch kein
  Schloss: Wer genau dann speichert, verliert seine Fassung.
- _Halt ohne Änderung:_ Eine Datei, die nur eine neue Änderungszeit bekommen hat, hält an, wenn die Ausgabe keine
  Prüfsummenliste hat oder die Liste fehlt (nach einer unvollständigen Ausgabe: Sie wird als Erstes entfernt).
  Ebenso die Kopie der Projektdatei, die jemand nur geöffnet hat: SQLite schreibt dabei die ersten Bytes neu. Nach
  dem Öffnen einer älteren Sicherung halten Dateien an, die deren Stand nicht kennt und für die die Liste nicht
  bürgt.

**Tests:** `test/export/export-changed-files.test.ts` (geändert vor und während der Ausgabe), `test/export/export-stamp-off.test.ts`
(Stempel weicht ab, Liste bürgt), `test/export/folder/export-folder-stamps.test.ts` und `test/export/export-project-copy-race.test.ts` (die
Augenblicke um das Umbenennen), `test/export/folder/export-ownership.test.ts` (wem eine Datei gehört).

## Viewer ansehen, ohne auszugeben

`vpx --import ./scripts/raw-imports.mjs scripts/viewer-example.ts <Ordner>` schreibt den Viewer eines erfundenen
Einsatzes samt gezeichnetem Video in einen Ordner, zum Öffnen in jedem Browser. Für Änderungen am Aussehen der
HTML-Datei (`src/viewer/`).

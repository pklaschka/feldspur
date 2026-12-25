# @feldspur/media

Alles, was Mediendateien und die Ausgabe betrifft, ohne Oberfläche und ohne Electron: Material lesen und einordnen,
Ton auswerten, Montage planen und rechnen, Ausgabeordner schreiben und prüfen. FFmpeg läuft als eigener Prozess.
Einstieg: `src/index.ts`; was auch die Oberfläche braucht, hat eigene Einstiege ohne Node (`@feldspur/media/export-files`,
`@feldspur/media/layout`).

## Wie eine Ausgabe entsteht

`exportSession` (`src/export.ts`) schreibt den Ordner eines Einsatzes. Welcher Ordner das ist und mit welchen
Vorgaben, entscheidet die App (`apps/desktop/src/main/export.ts`).

1. **Plan** (`export-settings.ts`, `export-plan.ts`, `export-folder-plan.ts`, `export-names.ts`): was die Vorgaben
   bedeuten, welche Dateien entstehen und unter welchen Namen. Der Raum „Ausgabe“ zeigt denselben Plan vorher an.
2. **Liegen lassen** (`export-keep.ts`): Montagevideo, Dokumentvariablen und Begleitprotokoll bleiben liegen, wenn ihr
   Schlüssel (alles, was sie bestimmt) noch derselbe ist und niemand die Datei angefasst hat (Stempel aus Größe und
   Änderungszeit). Was sich nicht belegen lässt, wird neu geschrieben.
3. **Prüfen** (`export-check.ts`, `export-space.ts`, `export-protection.ts`, `export-ownership.ts`): Namen, eigene
   Dateien der Person mit einem Namen der Ausgabe, Schreibrechte, offene Dateien, Pfadlänge, Platz. Scheitert etwas, ist noch nichts geschrieben.
4. **Aufräumen**: Prüfsummenliste, LIESMICH und RO-Crate der letzten Ausgabe verschwinden zuerst, denn sie
   beschrieben sonst einen gemischten Ordner; dazu übrig gebliebene Teildateien und Dateien, die nicht mehr
   ausgewählt sind.
5. **Schreiben** (`export-writers.ts` in der Reihenfolge von `EXPORT_FILE_KINDS_IN_WRITING_ORDER`): jede Datei als
   Teildatei (`….feldspur-teil.mp4`) neben ihrem Platz, erst vollständig umbenannt (`export-write.ts`). Unter einem
   endgültigen Namen liegt deshalb nie eine halbe Datei. LIESMICH, Metadaten und Prüfsummenliste kommen zuletzt.
6. **Merken** (`export-folder.ts`): Was gerade im Ordner liegt, geht nach jeder Datei an die App und in die
   Projektdatei. Auch nach Abbruch oder Absturz weiß die nächste Ausgabe, was da ist.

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
- **Seither geändert:** Eine Datei aus dem Stand der letzten Ausgabe, die jemand seither geändert oder durch eine
  eigene gleichen Namens ersetzt hat, wird weder neu geschrieben noch entfernt (Notizen im Einsatztranskript, Arbeit
  in der Kopie der Projektdatei): Die Ausgabe hält an und nennt die Datei (`media/export.changedFileInFolder`), wie
  bei einer fremden Datei. Wer sie umbenennt, woanders hinlegt oder löscht, kann erneut ausgeben. Als geändert gilt
  eine Datei, wenn ihre Größe oder ihre Änderungszeit vom Stempel der letzten Ausgabe abweicht
  (`ExportRecord.fileStamps`, `isFileChangedSince` in `export-keep.ts`); bei der Zeit zählen erst mehr als zwei
  Sekunden, weil FAT-Laufwerke sie gröber melden, als sie gesetzt wurde. Geprüft wird vor der ersten Änderung im
  Ordner (`ensureNothingChangedLost` in `export-check.ts`, und nach den Standbildern noch einmal für das, was
  entfernt wird). Ein abweichender Stempel allein hält nicht an, wenn die Prüfsummenliste im Ordner
  (`manifest-sha256.txt`) für die Datei bürgt (`findChangedFile`): Die Datei wird gelesen, und steht sie mit genau
  dieser Prüfsumme in der Liste, liegt sie da, wie eine Ausgabe sie geschrieben hat. So halten ein ohne
  Änderungszeiten kopierter oder zurückgespielter Ordner, ein FAT-Laufwerk nach der Zeitumstellung und ein Projekt
  aus einer älteren Sicherung (sein Stand kennt die Ausgabe im Ordner nicht) die Ausgabe nicht an. Die Liste darf
  älter sein als die letzte Ausgabe; sie selbst steht nicht in sich und zählt, solange sie nichts als Prüfsummen
  enthält. Fehlt die Liste oder nennt sie eine der Dateien nicht, wird nichts gelesen, und die Ausgabe hält an.
  Gelesen wird vor der ersten Änderung (Schritt „Prüfsummenliste“ im Fortschritt, abbrechbar), später nicht mehr:
  Eine Datei, für die die Liste gebürgt hat und die danach noch gespeichert wird, hält an. Für eine verbürgte Datei
  gilt von da an der Stempel, den sie beim Lesen hatte (`ExportFolder`), damit sie nach einem Abbruch nicht wieder
  als geändert gilt: Die Liste ist dann schon entfernt. Verbürgte Dateien werden trotzdem neu geschrieben und
  verlieren ihren Schlüssel zum Liegenlassen: Die Liste sagt nicht, aus welchem Stand des Projekts sie stammen. Kennt der Stand
  für eine Datei gar keinen Stempel (Projekt aus der Zeit vor der Ausgabe), nennt die Liste sie aber mit einer anderen
  Prüfsumme, gilt sie ebenfalls als geändert. Damit die Liste nie für die Arbeit eines Menschen bürgt, steht darin,
  was Feldspur geschrieben hat, nicht, was am Ende daliegt: Wer Notizen ins Einsatztranskript speichert, während noch
  das Montagevideo entsteht, dessen Datei meldet die Prüfung als geändert (`ExportJob.checksumByFileName`).
  Montagevideo und Kopie der Projektdatei fehlen in diesem Fall in der Liste. Einer Liste, die nicht von der Ausgabe
  stammt, glaubt Feldspur nicht. Eine Kopie eines Originals mit gleicher Größe und eine Datei, die während der Ausgabe geändert
  wird, zeigen sich erst, unmittelbar bevor ihr Platz belegt würde (`ExportFolder.claim`): Dann endet die Ausgabe
  dort unvollständig, die Datei bleibt, wie sie ist. Eine gelöschte Datei hält nicht an, sie wird neu geschrieben;
  ebenso wenig eine Datei, die ohnehin liegen bleibt (eine Kopie eines Originals mit neuer Änderungszeit und gleichem
  Inhalt).
- **Grenze:** Ohne Stempel und ohne Prüfsummenliste lässt sich nichts erkennen (Stand aus einer älteren Version; Datei, deren Platz eine
  abgestürzte Ausgabe schon belegt hatte: `claim` nimmt den alten Stempel zurück, damit Feldspurs neue Datei nach
  einem Absturz nicht als geändert gilt); eine solche Datei wird wie bisher neu geschrieben oder entfernt. Endet die
  Ausgabe ohne Absturz zwischen `claim` und dem Umbenennen (abgebrochen; alte Datei in einem anderen Programm
  geöffnet), bekommt die alte Datei ihren Stempel zurück (`endEarly`). Keinen
  Stempel haben auch die gemeinsamen Dateien von „Alle Einsätze ausgeben“ oben im Ausgabeordner. Eine Änderung, die
  die Größe lässt und in den zwei Sekunden nach der Ausgabe geschieht, bleibt unerkannt. Umgekehrt gilt eine Datei
  als geändert, die nur eine neue Änderungszeit bekommen hat (kopiert ohne Zeiten, aus einer Sicherung
  zurückgespielt), wenn die Ausgabe keine Prüfsummenliste hat oder die Liste fehlt (nach einer unvollständigen
  Ausgabe: sie wird als Erstes entfernt). Ebenso die Kopie der Projektdatei, die jemand nur geöffnet hat: SQLite
  schreibt dabei die ersten Bytes der Datei neu, ihre Prüfsumme stimmt dann nicht mehr.
- **Nie:** Dateien mit fremden Namen, das Original einer Quelle, die offene Projektdatei, Ordner anderer Einsätze und
  der frühere Ordner eines umbenannten oder umdatierten Einsatzes. Er bleibt liegen, und die App nennt ihn.
- **Prüfen:** `verifyFolder` (`originals-copy.ts`) vergleicht einen Ordner mit seiner Prüfsummenliste und liest nur.

## Viewer ansehen, ohne auszugeben

`vpx --import ./scripts/raw-imports.mjs scripts/viewer-example.ts <Ordner>` schreibt den Viewer eines erfundenen
Einsatzes samt gezeichnetem Video in einen Ordner, zum Öffnen in jedem Browser. Für Änderungen am Aussehen der
HTML-Datei (`src/viewer/`).

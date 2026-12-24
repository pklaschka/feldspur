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
- **Entfernen:** nur, was die letzte Ausgabe dieses Einsatzes geschrieben hat oder einen Namen dieser Ausgabe trägt,
  eigene Teildateien und unter `Originale/` nur eigene Kopien.
- **Nie:** Dateien mit fremden Namen, das Original einer Quelle, die offene Projektdatei, Ordner anderer Einsätze und
  der frühere Ordner eines umbenannten oder umdatierten Einsatzes. Er bleibt liegen, und die App nennt ihn.
- **Prüfen:** `verifyFolder` (`originals-copy.ts`) vergleicht einen Ordner mit seiner Prüfsummenliste und liest nur.

## Viewer ansehen, ohne auszugeben

`vpx --import ./scripts/raw-imports.mjs scripts/viewer-example.ts <Ordner>` schreibt den Viewer eines erfundenen
Einsatzes samt gezeichnetem Video in einen Ordner, zum Öffnen in jedem Browser. Für Änderungen am Aussehen der
HTML-Datei (`src/viewer/`).

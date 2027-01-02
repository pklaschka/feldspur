<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->

# Feldspur

- Sprache (03.12.2026): Die Hauptsprache von Feldspur bleibt Deutsch: Oberfläche (Quelle der Lingui-Kataloge),
  Handbuch, Ausgaben (LIESMICH, .docx, Viewer, Metadaten), Changelog, PR-Titel und Commit-Texte sowie diese
  Entwickler*innendoku (`AGENTS.md`, `README.md` der Module). **Der Code ist auf Englisch**, wie es Industriestandard ist:
  alle Bezeichner (Variablen, Funktionen, Typen, Dateien, Spalten in `it.each`, Kennungen in der Galerie, Routen),
  Kommentare und Doku-Kommentare, Testnamen und die Gliederung im Test (`// Given:`, `// When:`, `// Then:`,
  `// And:`), Texte für Entwickler*innen (Log, `createBugError(…)`, Meldungen von Skripten und Lint-Regeln) und Kommentare für
  die Übersetzung. Wo ein Fachbegriff der Oberfläche gemeint ist, darf er zur Klarstellung in Klammern auf Deutsch
  stehen: „session transcript (= „Einsatztranskript“)“. Was in Projektdateien oder bei den
  Forschenden auf der Platte liegt, bleibt, wie es ist, auch wenn es deutsch ist (Spalten und Werte der Datenbank,
  Namen in der Ausgabe; Sicherungen werden auf Deutsch und Englisch erkannt, siehe `packages/core/src/db/backup.ts`);
  eine Umbenennung braucht eine Migration. Was sich von selbst neu aufbaut (Zwischenspeicher, Einstellungen im
  `localStorage`), darf umbenannt werden.
  Namen aus Sprache, Plattform und Bibliotheken (`Promise`, `Map`, `AbortSignal`, `useEffect` …) bleiben, wie sie sind.
  Die Lint-Regel `feldspur/english-code` meldet Namen mit Umlauten und deutsche Testgliederung (`// Wenn:` …);
  alles Weitere sieht das Review.
- **Auf Englisch denken, wo auf Englisch geschrieben wird.** Das gilt für alles Englische: Namen, Kommentare, Testnamen,
  Logtexte, Kommentare für die Übersetzung. Keinen Satz auf Deutsch formulieren und dann übersetzen, auch nicht aus
  dieser Datei oder einem README. Ausgangspunkt ist, was der Code tut, gesagt so, wie es jemand in einem
  englischsprachigen Team sagen würde. Einzelheiten: „Kommentare in einfachem Englisch“ unter „Aus Reviews gelernt“.
- Lage auf der Zeitachse nie speichern, immer aus Belegen berechnen (`packages/core/src/resolve.ts`).
- Migrationen in `packages/core/src/db/migrations.ts` nur anhängen, nie ändern.
- IPC-Aufrufe, die Daten ändern, mit `handleUndoableChange(…, "Beschriftung", …)` anmelden (Rückgängig, `packages/core/src/db/history.ts`);
  liefert die Änderung nur den Einsatz für die neue Ansicht, mit `handleSessionChange`.
  Schreibt etwas außerhalb davon in die Projektdatei, leert das den Verlauf.
  Einzige Ausnahme ist Arbeitsstand: Spalten, die nur sagen, wie weit jemand ist (wie eine Rollposition; bisher
  `transcript_lines.is_unread_import`). Sie stehen in `WORK_STATE_COLUMNS` (`history.ts`) und werden mit
  `History.saveWorkState` gespeichert: kein Schritt, kein Eintrag im Änderungsprotokoll, der Verlauf bleibt, und
  Rückgängig lässt sie, wie sie sind. Was jemand festgehalten hat oder was die Ausgabe ändert, gehört nicht dazu.
  Spalten, deren Wert aus anderen Zeilen folgt (`DERIVED_COLUMNS`, bisher `sessions.is_date_unknown`), gehen mit
  Rückgängig mit, stehen aber nicht im Änderungsprotokoll.
- ffmpeg/ffprobe nur über `runTool` (`packages/media/src/process.ts`) starten und das `abortSignal` immer durchreichen; eine
  Lint-Regel sperrt `node:child_process` in `src`. Keine eigenen Promise-Hüllen um Prozesse und kein Effect
  (bewusst entschieden am 20.11.2026, Issue #134).
- Zeiten: mit `Temporal` rechnen, nicht mit `Date` (`packages/core/src/time.ts` zeigt die Muster; Node 26, Electron 45).
  Gespeichert und über IPC gereicht werden weiter Zahlen (`PlainDateTimeMs`, ms seit 1970 am Ort) und ISO-Texte, weil
  Temporal-Objekte nicht durch IPC gehen. `Date.now()` für Laufzeiten und Drosseln ist in Ordnung. Zwei Ausnahmen
  bleiben bei `Date`: das Skript des Viewers (`packages/media/src/viewer/runtime.ts`, läuft in fremden Browsern) und
  `utimes` in `packages/media/src/montage/montage-video.ts` (Node verlangt dort ein `Date`).
- Keine echten Forschungsdaten in Tests oder Fixtures.
- Arbeitsprotokoll (Issue #168): Schritte mit Dateien (Einsammeln, Prüfen, Originale suchen, Ausgeben, Montage,
  Sicherungen, jeder ffmpeg/ffprobe-Aufruf mit Befehlszeile) mit `log(bereich, text)` aus `packages/media/src/log.ts`
  vermerken. Erscheint auf stderr, in der nicht gepackten App von selbst; `FELDSPUR_LOG=1` schaltet es überall ein
  (auch in Tests und in der installierten App, aus dem Terminal gestartet), `FELDSPUR_LOG=0` ab.
- Vor dem Commit: `vp run check` und die Tests (`check` enthält zusätzlich die Typprüfung der App und knip). Beim
  Arbeiten reichen die betroffenen Tests: `vp test run --changed origin/main` wählt nur die Testdateien, die eine
  geänderte Datei (auch über Importe) einbinden, bei einer Änderung in einem Raum etwa 15 s statt 75 s für alle.
  Ebenso die Galerie nur für die berührten Zustände: `FELDSPUR_GALLERY_ONLY=material- vp run gallery`. Die volle
  Suite und die ganze Galerie laufen in der CI; lokal vor dem Push des obersten PRs eines Stapels oder wenn sich
  Gemeinsames geändert hat (`ui`, `styles`, `platform`, `i18n`, Pakete).
- `export` nur für das, was ein anderes Modul oder ein Test braucht: knip (`knip.ts`) meldet ungenutzte Exporte,
  Dateien und Abhängigkeiten als Fehler.

## Entwickeln mit dem Vite-Server und den DevTools

`vp run desktop` startet den fertigen Bau. Zum Entwickeln gibt es ein Kommando im Wurzelordner:

```sh
vp run dev
```

- `scripts/dev.ts` baut Haupt- und Preload-Prozess, startet den Vite-Server und öffnet Electron dagegen
  (`FELDSPUR_DEV_URL`). Änderungen an der Oberfläche erscheinen sofort, Komponentennamen bleiben lesbar. Nach
  Änderungen am Hauptprozess neu starten. Fenster schließen oder Strg+C beendet auch den Server.
- **React DevTools** sind dabei von selbst da: als Reiter „Components“ und „Profiler“ in den DevTools des Fensters
  (Menü „Development“). `src/main/react-devtools.ts` lädt dafür die Browser-Erweiterung über
  `electron-devtools-installer`: beim ersten Start aus dem Chrome Web Store (braucht einmal Netz), danach aus dem
  Ordner `extensions/` der Benutzerdaten. Im gepackten Programm fehlt beides. Die Abzeichen „Memo ✨“ im
  Komponentenbaum zeigen, was der React Compiler memoisiert hat.
- Die Zustandsgalerie läuft am selben Server im Browser (`http://localhost:5173/gallery.html`), dort mit der
  Erweiterung des Browsers.
- **TanStack DevTools** (Query, Router, Hotkeys) sind in jedem Entwicklungsbau dabei, ohne Schalter: Der Knopf liegt
  unsichtbar in der Ecke unten rechts und erscheint, wenn der Zeiger darüber steht; Strg+~ öffnet sie ebenfalls. Sie
  hängen in `shell/Devtools.tsx`; die Panels werden nur bei `import.meta.env.DEV` nachgeladen und fehlen im Bau und
  in den Tests. Die Versionen der `@tanstack/*-devtools` passen genau zu Query, Router und Hotkeys; beim Anheben der
  Bibliotheken mit anheben.

## Fehler

Fehler tragen Kennung, Modul, Art und Werte, aber keinen Satz für Menschen (`packages/core/src/errors.ts`). Den Satz
schreibt die Oberfläche in ihrer Sprache (`apps/desktop/src/renderer/errors`, README dort).

- Nie `throw new Error("Satz")` (Lint-Regel `feldspur/no-plain-error`). Jedes Modul meldet seine Fehler oben an:
  `const E = defineErrors("main/session", { titleEmpty: defineInputError(), dateFormat: defineInputError<{ given: string }>() })`,
  geworfen wird `E.dateFormat({ given })`. Arten: `defineInputError` (Eingabe), `defineStateError` (passt nicht zum
  Stand), `defineBusyError` (gerade belegt), `defineMissingError` (nicht mehr da), `defineOutsideError` (Datei, Platte,
  Netz, Werkzeug). Was es nicht geben dürfte: `createBugError(modul, text)`.
- Zu jeder Kennung gehört ein Text in `renderer/errors/texts/{core,media,main}.ts`; der Typ erzwingt das, und
  `apps/desktop/test/error-texts.test.tsx` vergleicht beide Listen. Den Typ `…Errors` des Moduls in die Liste seines
  Pakets eintragen (`packages/core/src/error-codes.ts`, `packages/media/src/error-codes.ts`,
  `apps/desktop/src/shared/error-codes.ts`).
- Werte sind sprachneutral (Name, Zahl, Pfad). Einen gefangenen fremden Fehler als `cause` mitgeben, nicht seinen
  Text in den Satz kleben. Die ganze Ursachenkette reist mit (`causeChain`) und steht in den Einzelheiten.
- Scheitern bei einem Vorgang mit vielen Schritten (Dateien, Tonspuren) nur einzelne, wird jeder als eigener Fehler
  gesammelt und am Ende als ein Sammelfehler gemeldet: `E.filesSkipped({ count, total }, { errors })`. Keine Sätze
  sammeln.
- IPC nur über `handle` (`apps/desktop/src/main/ipc/handle.ts`, Regel `feldspur/ipc-through-handle`), nie
  `ipcMain.handle` direkt: so kommt der Fehler mit allem in der Oberfläche an.
- Die Oberfläche zeigt Fehler mit `<ErrorNote error={…} />` oder `getShownError`, nie `error.message`.
- Tests prüfen die Kennung (`toThrow("main/session.dateFormat")` oder `expect.objectContaining({ code, params })`),
  nicht den Satz.

## Oberfläche in Modulen

Die Oberfläche (`apps/desktop/src/renderer`) wird für v0.6.0 neu aufgebaut (Issue #251). Aufbau, Muster und Regeln
stehen in `apps/desktop/src/renderer/README.md`; jedes Modul hat dazu eine eigene `README.md`. Das Wichtigste:

- Module `shell`, `project`, `rooms/*`, `session`, `montage`, `sound`, `files`, `errors`, `ui`, `commands`, `i18n`, `platform`, `model`. Ein Modul zeigt nach außen nur seine
  `index.ts`. Räume kennen einander nicht.
- **Ordner bleiben überschaubar und haben eine Tür** (gilt für allen Code, nicht nur die Oberfläche). Direkt in einem
  Ordner liegen höchstens 30 Dateien (`feldspur/max-folder-files`, Fehler); ab 21 schlägt
  `feldspur/recommended-folder-files` vor, ihn zu teilen. Ist er am Stück wirklich besser, steht der Grund in seiner
  `README.md`: `<!-- many-files: <warum> -->`. Das ist eine bewusste Entscheidung und hebt nur den Hinweis auf, nie die
  Grenze von 30; „gehört zusammen“ reicht als Begründung nicht. Gezählt wird jede Datei, auch Stylesheets, Tests und die
  `index.ts`, Unterordner nicht. Geteilt wird nach Aufgabe, nicht nach Art der Datei (`tasks/diary`, nicht `hooks`), und
  der Ordner heißt nach dem, was darin liegt. Zwischenüberschriften in einer Dateiliste sind das deutlichste Zeichen für
  einen eigenen Ordner. Jeder Ordner mit Code unter `src` zeigt nach außen nur seine `index.ts`, die nur nennt, was außerhalb
  gebraucht wird (`feldspur/module-boundaries`, Ausnahme `// door: <warum>`); Einzelheiten in
  `apps/desktop/src/renderer/README.md`. Tests dürfen jede Datei direkt einbinden.
- **Ordner hängen nicht im Kreis voneinander ab** (gilt für allen Code; #450). Braucht `a/` etwas aus `b/`, braucht `b/`
  nichts aus `a/`, auch nicht über Ecken und auch keinen Typ (`feldspur/no-folder-circles`). Ein Kreis und jede Ausnahme
  von einer Regel für Ordner ist zuerst ein Zeichen, dass etwas am falschen Ort liegt. Bevor du eine Ausnahme schreibst
  oder eine Datei nach oben schiebst, frage der Reihe nach:
  - Liegt das **Modell** bei dem, was damit arbeitet? Typen und reine Funktionen („Controller“ ist, was zeigt, ändert,
    liest oder sendet) gehören in einen Ordner `model` und hängen von nichts darüber ab (`feldspur/model-files`): was
    eine Einheit allein braucht in ihren, was mehrere brauchen in den gemeinsamen (`apps/desktop/src/renderer/model`). Was
    dort liegen kann, liegt dort, auch wenn es erst eine Stelle braucht: so wird es gefunden statt neu geschrieben.
  - Läuft es **überall**, im Hauptprozess wie in der Oberfläche? Dann endet die Datei auf `.shared.ts` und bleibt bei
    ihrem Thema; der Ordner reicht sie über seine zweite Tür `index.shared.ts` weiter. Sie lädt nur ihresgleichen, nichts
    aus Node, Electron oder dem Browser (`feldspur/shared-files`). In `apps/desktop/src/shared` gilt das für jede Datei.
  - Hat eine Datei **zwei Aufgaben**, etwa das offene Projekt halten und Projekte wechseln? Dann teile sie.
    Ein Werkzeug für die Entwicklung (Galerie, Skript) ist nie der Grund für eine Ausnahme im Code der App; es bringt mit,
    was ihm fehlt (`scripts/electron-stand-in.mjs`).
- `window.feldspur` steht nur in `platform/bridge.ts`; alle anderen nutzen `usePlatform()`, Tests `createMockPlatform()`.
- Projektstand im Zwischenspeicher von TanStack Query, der Ort als Adresse im Router, Zustand der Oberfläche in
  einem Store je Raum. Weitere Bibliotheken erst nach Rückfrage.
- Jeder Text der Oberfläche steht in einem Lingui-Makro (`<Trans>`, `t`, `msg`); Deutsch ist die Quelle. Nach einer
  Textänderung `vp run i18n` und die Kataloge mit committen. Begriffe für die Übersetzung:
  `apps/desktop/src/renderer/i18n/GLOSSAR.md`.
- Jede Handlung ist ein Befehl (`defineCommands` in `commands.ts` des Moduls, Handlung per `useCommand`); Knopf und
  Taste rufen denselben. Tasten als Zeichen (`Mod+Z`) oder Lage (`Mod+[Digit1]`), Regeln in
  `apps/desktop/src/renderer/commands/README.md`. Neue Befehlslisten in `shell/commands.ts` eintragen.
- Zustandsgalerie: Wer einen Baustein oder einen Zustand eines Raums baut, trägt ihn im selben PR in
  `apps/desktop/src/renderer/gallery/states.tsx` ein. `vp run gallery` (in `apps/desktop`) prüft jeden Zustand mit
  axe, hell und dunkel, deutsch und englisch; die CI führt das aus.
- Jeder Export der Oberfläche trägt direkt darüber einen Doku-Kommentar (`/** … */`, Regel `feldspur/export-docs`):
  was er ist oder tut. Im übrigen Code gilt dasselbe für alles Neue. Der Kommentar an einer Komponente muss für sich
  stehen, denn der Editor zeigt beim Benutzen nur ihn: was sie zeigt, was sie tut, und was man wissen muss, um sie
  einzusetzen (etwa „genau einmal an der Wurzel“). „Der Dialog.“ reicht nicht, auch wenn der Dateikopf alles erklärt.
- Aussehen steht in CSS Modules (`Name.module.css` neben `Name.tsx`), nicht in Hilfsklassen: die Datei ist der
  Block, die äußerste Klasse heißt wie der Baustein (`.button`, nie `.root`), Teile nach ihrer Rolle, camelCase, eine
  Klasse je Element plus höchstens eine Variante aus der Tabelle der Komponente (`primary: styles.primary`), Zustände als Attribute, Werte nur aus `styles/tokens.css`, modernes CSS ohne
  Rückfalllösungen. Regeln, Ebenen und Beispiel: `apps/desktop/src/renderer/styles/README.md`. Geprüft von Stylelint
  (`vp run lint:css`) und `feldspur/css-module-classes`. Tailwind ist seit Stufe 2.5 nicht mehr eingebunden.
- Richtwerte 300 Zeilen je Datei und 60 je Funktion. Maßstab ist die Lesbarkeit; die begründete Ausnahme ist
  vorgesehen (`// long-file: <warum>`, `// long-function: <warum>`). Die Begründung muss tragen: „gehört zusammen“
  oder „man sieht sie nebeneinander“ reicht nicht, denn Zusammengehöriges kann ein gemeinsamer Ordner bündeln
  (`decisions/rows/` mit einer Datei je Art), und nebeneinander liest man Dateien besser als Abschnitte einer langen.
  (#413)
- Die Regeln prüft `vp lint` mit eigenen Regeln (`scripts/lint/feldspur.mjs`, `feldspur/*`). Jede Meldung nennt ihren
  Grund. Eine neue Regel bekommt dort auch einen Test (`scripts/lint/feldspur.test.ts`).
- Was die alte Oberfläche im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`. Wer einen Raum baut,
  prüft seinen Abschnitt an der laufenden v0.5.0 und hakt ab, was eingelöst ist, und zwar im PR, der es einlöst
  (nicht gesammelt in einem späteren; Zuri fragte in #360). Alter Code zum Nachschlagen:
  `git show v0.5.0:apps/desktop/src/renderer/<Datei>`.

## Entwurf umsetzen

Die neue Oberfläche setzt den abgesegneten Entwurf um, sie ist keine eigene Gestaltung nach einer Funktionsliste.
Anlass: Stufen 1 bis 3 bauten die Funktionen des Entwurfs mit anderem Layout nach, etwa Reiter statt der
Seitennavigation in „Projekt und Datensatz“ (Zuri, 13.12.2026).

- **Maßgeblich für Bedienkonzept und Layout ist die Attrappe** in `docs/redesign/entwurf/` (`mock.html?s=<Bildschirm>`,
  Liste in der `README.md` dort): welche Knöpfe und Bedienelemente es gibt, wo sie sitzen, was über, neben oder in
  was liegt, welche Navigation eine Seite hat, wie ein Ablauf Schritt für Schritt aussieht. Funktionssammlung,
  Bestandsliste und Szenarien sagen, _was_ da sein muss; die Attrappe sagt, _wie_ es aussieht und bedient wird.
- **Ausnahmen stehen in `docs/redesign/entwurf/abweichungen.md`:** Dort hat Zuri in Stufe 8.5 jede bewusste Abweichung
  einzeln entschieden, dort gilt die App. Kommt eine dazu oder fällt eine weg, die Datei im selben PR nachziehen.
- **Nicht pixelgenau.** Größen, Abstände, Farben und Schrift kommen aus `styles/tokens.css`, auch wo die Attrappe
  andere Werte hat. Lieber ein gut passendes Token als Zeilen CSS für einen genauen Wert. Ergebnis soll sichtbar
  der Entwurf sein, keine andere App.
- **Vor dem Bauen** die Bildschirme der Stufe in der Attrappe öffnen (auch die Zustände: Menüs, Dialoge, Fehler) und
  den PR-Schnitt danach richten. Jeder Galerie-Zustand, der einen Bildschirm umsetzt, nennt ihn in `design`
  (`gallery/states.tsx`).
- **Bild nebeneinander in jedem PR**, der Sichtbares ändert: `FELDSPUR_DESIGN_COMPARE=<Ordner>
  FELDSPUR_GALLERY_ONLY=<Präfix> xvfb-run -a vp run gallery` (in `apps/desktop`) legt je Zustand mit `design` ein
  Bild „Entwurf | Galerie“ in 1440 × 900 ab. Die Bilder kommen in die Projektdateien und werden
  im PR genannt (nicht committen).
- **Abweichungen vom Entwurf** stehen im PR in einem eigenen Abschnitt, auch die sichtbaren (andere Anordnung,
  fehlender oder zusätzlicher Knopf, andere Navigation), nicht nur die fachlichen. Eine Abweichung im Bedienkonzept
  oder Layout nur nach Rückfrage bei Zuri (Entscheidungskarte); Ausnahme: reine Größen und Werte aus den Tokens.
- **Review:** Das Selbst-Review vor Zuris Review prüft die Bilder nebeneinander mit: sitzen dieselben Bedienelemente
  an denselben Stellen? Eine Stufe ist erst fertig, wenn ihre Bildschirme so geprüft sind.

## Checklisten

**Neue Tabelle in der Projektdatei:**

1. Neue Stufe am Ende von `packages/core/src/db/migrations.ts` und dieselbe Tabelle in `packages/core/src/db/schema.ts`
   (`schema.test.ts` vergleicht beide).
2. Nur Zwischenergebnis oder Ausgabestand? Dann in `CACHE_TABLES` (`packages/core/src/db/history.ts`): leert den
   Verlauf nicht und fehlt im Änderungsprotokoll.
3. Sonst einen deutschen Namen für die CSV in `TABLE_LABEL` (`apps/desktop/src/shared/changelog.ts`, ein Test prüft
   das) und den Namen der Oberfläche in `TABLE_TEXT` (`apps/desktop/src/renderer/i18n/changeLogTexts.ts`, der Typ
   verlangt ihn) und prüfen, ob `filterSessionSteps` (`apps/desktop/src/main/project/changelog.ts`) die Zeilen dem richtigen
   Einsatz zuordnet (`session_id` oder `source_id`).
4. Gehört die Tabelle zu einem Einsatz: in die Löschliste von `deleteSession` (`packages/core/src/db/store.ts`).
5. Bestimmt sie, was ausgegeben wird: in `getContentHash` (`packages/media/src/export/last-export/export-state.ts`), sonst bleibt eine
   veraltete Ausgabe „aktuell“.
6. Nach dem Release, das die Stufe enthält: ihren Fingerabdruck in `FROZEN` (`packages/core/test/migrations.test.ts`)
   nachtragen.

**Gespeichertes Feld oder gespeicherten Wert umbenennen** (Spalte, JSON-Schlüssel oder Wert einer Aufzählung in der
Projektdatei):

1. Neue Stufe am Ende von `packages/core/src/db/migrations.ts` (`ALTER TABLE … RENAME COLUMN`, JSON-Schlüssel per
   `json_set`/`json_remove`), dazu `schema.ts`. Einträge im Änderungsprotokoll (`change_log.before`/`after`) bekommen
   dieselben neuen Namen, die Werte bleiben (Stufe 19 zeigt das Muster). Ein umbenannter Wert wird mit
   `UPDATE … WHERE` umgestellt, im Änderungsprotokoll mit `json_set` nur in den Einträgen seiner Tabelle, sonst
   schreibt Rückgängig den alten Wert zurück (Stufe 22: Uhr `true` → `reference`).
2. Ein Test in `packages/core/test/migrations.test.ts` öffnet eine Datei der vorigen Stufe und prüft jeden Wert unter
   dem neuen Namen (oder den neuen Wert), auch im Änderungsprotokoll.
3. Namen, die die Oberfläche aus dem Protokoll liest (`FIELD_LABEL`, `getChangeLogValue` in
   `apps/desktop/src/shared/changelog.ts`, `FIELD_TEXT` in `apps/desktop/src/renderer/i18n/changeLogTexts.ts`,
   `findHistoryTarget` in `apps/desktop/src/main/ipc/project.ts`), nachziehen.
4. Geht das Feld in die Montage-ID ein, bleibt die ID gleich: den alten Namen (oder Wert) beim Bilden zurückübersetzen
   (`toFrameAsInMontageId`). Geht es in den Fingerabdruck der Ausgabe ein, `FINGERPRINT_VERSION` erhöhen.
   `packages/media/test/stable-identifiers.test.ts` merkt beides.

**Neuer IPC-Aufruf:** Kanal in `IPC` (`apps/desktop/src/shared/api/ipc.ts`) und Methode in der Teil-Schnittstelle
seines Bereichs (`apps/desktop/src/shared/api/bridge-*.ts`), Brücke in `apps/desktop/src/preload/preload.ts`, Handler in der passenden Datei unter
`apps/desktop/src/main/ipc/` mit `handle` anmelden (ändert er Daten: `handleUndoableChange` oder `handleSessionChange`
aus `ipc/undoable.ts`). Alle drei sind über den Kanal gegen die Methode in `FeldspurApi` typisiert; Argumente und
Antwort prüft also `tsc`. Offenes Projekt, Fenster und laufende Arbeiten nur über
`apps/desktop/src/main/open-project.ts`, `window/main-window.ts` und `running-jobs.ts`. Nach jedem `await` im Handler mit `requireStillOpen(store)` prüfen, ob noch dasselbe Projekt
offen ist; schreibt die erwartete Arbeit selbst nach einem `await` ins Projekt, mit `await runWhileOpen(store, …)` auf sie
warten.

**Neue Ausgabe-Option:** in `ExportSettings` (`packages/core/src/model.ts`) mit Vorgabewert ergänzen;
`ProjectExportDefaults` (die Vorgaben des Projekts) und die Schnittstelle zur Oberfläche leiten sich davon ab. Danach
`getExportSettings` (`apps/desktop/src/main/export/export-settings.ts`), die Attrappe `PROJECT_EXPORT_DEFAULTS`
(`renderer/platform/mocks/mockExport.ts`) und, falls sie das Ergebnis ändert, den Fingerabdruck
(`packages/media/src/export/last-export/export-state.ts`) nachziehen. Ändert sie Montagevideo, Dokumentvariablen oder Begleitprotokoll,
gehört sie außerdem in deren Schlüssel (`packages/media/src/export/last-export/export-keep.ts`, mit einer Zeile in `export-keep.test.ts`):
sonst bleibt eine veraltete Datei im Ordner liegen.

## Aus Reviews gelernt

Was Zuri in einem Review anmerkt, gilt selten nur für die eine Stelle. Wer ein Review einarbeitet, sucht dieselbe
Sache im ganzen Stapel, behebt sie dort mit und trägt die verallgemeinerte Regel im selben PR hier ein. Lässt sie sich
maschinell prüfen, wird sie schon beim ersten Kommentar zusätzlich eine Lint-Regel (`scripts/lint/feldspur.mjs`), im
selben PR: Regeln, die nur hier standen, wurden weiter verletzt, solche mit Lint-Regel nicht mehr. Nach jedem Review von
Zuri wird gezählt, welche Kommentare eine Regel treffen, die es schon gab; für diese wird die Prüfung verstärkt, nicht
der Text. Jedes Review, auch das eigene
vor dem Öffnen eines PRs, geht diese Liste durch:

- **Dateien, die nur zusammensetzen, bleiben dünn.** Ein Router nennt Adressen und Seiten, eine `index.ts` nennt
  Exporte. Was zu einer Seite gehört (Daten lesen, Parameter deuten, Texte), steht bei der Seite; was zum Projekt
  gehört, in `project`. (#308)
- **Nicht Offensichtliches begründen.** Entfernt oder ersetzt ein PR etwas, dessen Zweck man kennen muss (ein
  `<Suspense>`, eine Prüfung, eine Abhängigkeit), steht der Grund im PR unter „Nicht offensichtlich“ und, wenn er
  dauerhaft gilt, als Kommentar am Code. (#308)
- **Keine Zeichenkette an zwei Stellen.** Was zwei Dateien gleich schreiben müssen (Namen von Schritten, Kennungen,
  Schlüssel), ist eine exportierte Konstante an einem Ort, den beide einbinden dürfen (`shared/`, wenn Hauptprozess
  und Oberfläche sie brauchen). (#309)
- **Der Kommentar an einer Komponente steht für sich.** Siehe „Oberfläche in Modulen“. (#309)
- **Jeder Effekt sagt in einem Kommentar, was er womit abgleicht.** Über jedem `useEffect`/`useLayoutEffect` steht,
  welchen Zustand außerhalb von React (Fokus, Scrollposition, ein Listener, ein Element wie `<dialog>`, Wiedergabe) er
  mit welchem Wert oder Ereignis in React in Einklang bringt, und wenn nötig, warum es ein Effekt sein muss
  („Syncs the dialog element with the prop `open`: …“). Ein `useEffectEvent` mit eigenem Rumpf sagt ebenso, was er
  tut, wenn der Effekt ihn ruft. Prüft `feldspur/effect-comment`. (#413, #415)
- **Kommentare erklären Parameter und Rückgaben, die man nicht errät** (`@param`, `@returns`): Einheiten, Sonderwerte
  wie `null`, Grenzen. (#304)
- **Aufzählungen kommen aus einer Werteliste, nicht aus einem von Hand geschriebenen Union-Typ.** Die Liste ist ein
  Objekt mit `as const satisfies Record<string, …>`, jeder Eintrag trägt seinen eigenen Kommentar, der Typ ist
  `keyof typeof LISTE`. Gibt es schon eine Tabelle mit genau diesen Schlüsseln (Raum je Art, Text je Problem), ist sie
  die Liste. Sonst trägt jeder Eintrag als Wert, was der Code zu ihm braucht (das Attribut `closedby`, `aria-live`,
  den Namen einer Sprache); liest nur CSS den Wert, ist es die Klasse der Variante (`primary: styles.primary`). Kein Array nur für
  den Typ (`(typeof LISTE)[number]`): es sagt über seine Werte nichts als ihre Namen (#328). So lässt sich jeder Wert
  einzeln erklären, und ein neuer Wert entsteht an einer Stelle. In der Oberfläche prüft das
  `feldspur/enum-from-list`; spiegelt ein Typ nur Werte von anderswo, steht darüber `// union: <warum>`. (#310)
  Eine Zahl ist kein Unterscheidungswert: `group: 0 | 1 | 2` oder `step: -1 | 1` sagt am Aufruf nichts. Die Werte
  bekommen Namen aus einer Werteliste (`CONTEXT_LOCATION_GROUPS`, `"next"`/`"previous"` in `DECISION_POINT_STEPS`);
  eine Zahl bleibt nur, wo sie selbst die Sache ist (Grad einer Drehung, `rotationDegrees`). Das prüft
  `feldspur/no-number-enum`: es meldet Union-Typen aus zwei oder mehr Zahlen, außer der Name sagt, was die Zahl misst
  oder zählt (`…Degrees`, `…Count`, `count…`, `…Index`, `…Ms` usw.), sie ist der Wert einer Tabelle
  (`Record<…, 1 | -1>`: der Fall hat dort seinen Namen im Schlüssel) oder darüber steht `// number: <warum>`. (#413)
- **Was riecht, wird gelöst oder am Code begründet.** Alles im Speicher durchsuchen, eine lange Funktion mit einer
  Schleife je Fall, Arbeit bei jedem Tastendruck: Entweder anders bauen (je Fall eine kleine Funktion in einer
  vollständigen Tabelle; Abgeleitetes einmal je Eingabe bauen und behalten, nicht je Zeichnen) oder im Kommentar
  sagen, warum es so ist, bis wohin es trägt und wohin es danach gehört. „Reicht für unsere Größen“ ohne Zahl und
  Ausweg genügt nicht. (#310)
- **Namen sagen, was etwas ist.** Auch dort, wo eine Übereinkunft einen Platzhalter anbietet (`root`, `wrapper`,
  `data`, `items`): der Name nennt die Sache. Eine Konstante mit einem Selektor heißt `…_SELECTOR`, nicht wie das
  Element, das er findet. Ein Name muss an der Stelle verständlich sein, wo er benutzt wird, nicht nur
  neben seiner Erklärung: `getContextChoice(source, sessionView)` statt `contextOffer`, `newDeviceName` statt `name`,
  `exportFileKind` oder `outcomeKind` statt `kind` (eine Art wovon?, #421),
  `submitTried` statt `checked`, `DifferenceSentence` statt `Difference` für eine Komponente, die immer einen ganzen
  Satz liefert (dann liest sich auch der Text drumherum). Eine Sammlung von Kennungen nennt, was die Eigenschaft hat,
  sonst klingt es, als hätten sie die Kennungen selbst: `uncertainPlacementSourceIds` statt `uncertainSourceIds`,
  `missingOriginalSourceIds` statt `missingSourceIds`. Probe: Versteht man den Aufruf ohne Doc-Kommentar und ohne
  die Definition? Das gilt auch für CSS-Variablen (`--picture-width` statt `--picture`, `--row-height` statt `--row`,
  `--session-transcript-card-color` statt `--st-card`), Platzhalter in
  übersetzten Texten (`{beforeTime}` statt `{aAt}`), Zustände (`typedTime`/`plainTimeString` statt `clock`/`time`) und
  Einzelbuchstaben (nur in sehr kurzen Rückrufen wie `(a, b) => …` beim Sortieren). Einzelbuchstaben prüft
  `feldspur/no-single-letter-names` im ganzen Code; erlaubt bleiben `(a, b)` in einer Vergleichsfunktion zum Sortieren
  (an `sort`/`toSorted` oder `compare…`), `i`/`j` als Zähler einer `for`-Schleife, `x`/`y` aus Koordinaten
  (`{ x, y }`), `_` für einen nicht genutzten Parameter, `t` aus `useLingui()`, die Fehlertabelle
  `E = defineErrors(…)` und Typparameter (`T`). Eine Summe in `reduce` heißt nach dem, was sie zählt (`byteSum`). (#311,
  Stufe 2.5, #345, #347, #359, #417)
- **Klassen und IDs nennen das Ding, nicht einen Oberbegriff.** Eine Zeile des Einsatztranskripts heißt
  `transcript-line`, nicht `entry`; ihr Zeitknopf `line-time-button`, nicht `entry-time`. „keys“ sind keine
  Tastenkürzel (`keyboard-shortcuts`), „sound“ ist nicht die „Erweiterte Tonspurkontrolle“ (`track-control`), und zwei
  ähnliche Namen zeigen ihren Unterschied (`current-video-position` für „Video 0:12 von 1:30“, `current-video-time` für
  die Zahl). Ausgeschrieben heißt ganz ausgeschrieben: `-header`/`-footer`, nicht `-head`/`-foot`. (#372)
- **Ein neuer Name sagt nicht weniger als der alte.** Wer etwas verschiebt, zusammenlegt oder umbenennt, behält, was
  der alte Name sagte: die Art (`…_KEY`, `…Query`, `is…`), die Sache und das Fachwort. Vor dem Commit
  `git diff` nach geänderten Deklarationen durchsehen und jeden neuen Namen gegen diese Liste halten; ist der alte
  besser, bleibt er. Schlüssel prüft `feldspur/key-names`. (#356)
- **Ein Kommentar lässt keine zweite Lesart.** Bei „A oder B“ mit Verneinung muss klar sein, worauf sich das „nicht“
  bezieht: „nicht gefunden oder geändert“ kann „nicht geändert“ heißen. Dann die Fälle einzeln benennen („fehlt,
  ist unlesbar oder hat sich geändert“). (#356)
- **Fachwort oder allgemeiner Begriff: der Name entscheidet es.** Wo ein Wort in Feldspur eine eigene Bedeutung hat,
  darf ein Name nicht offenlassen, welche gemeint ist. „Uhr“ (`clock`) ist die Uhr eines Geräts (`deviceClock`);
  eine Uhrzeit heißt wie in Temporal „plain time“, das
  Eintragen von Hand `TimeEntry`/`acceptsTimeEvidence`. „time of day“ steht in Namen nicht mehr (#376). Der Name sagt,
  in welcher Form die Uhrzeit vorliegt: `plainTime` ist ein `Temporal.PlainTime`, `plainTimeString` der Text „10:40“;
  Funktionen auf dem Text heißen `…PlainTimeString` (`normalizePlainTimeString`, `parsePlainTimeString` → `PlainTime`),
  wer aus einer anderen Form Text macht, nennt Ziel und Quelle (`toPlainTimeString(plainDateTimeMs)`, nicht
  `formatPlainTime`). Bei Feldern kein `to…`/`from…` vor einem Typnamen (`endPlainTimeString`), sonst liest es sich
  als Funktion. Kebab-Namen folgen: `--session-transcript-plain-time-color`, `#current-plain-time`. (#376) Ein Zeitpunkt ohne
  Zeitzone (Datum und Uhrzeit am Ort des Einsatzes, Typ `PlainDateTimeMs`) heißt wie in Temporal „plain“: `plainDateTimeMs`, `?plainDateTimeMs=`. „local“ sagt das nicht,
  es klingt nach der Zeitzone des Rechners. Solche Zahlen tragen immer `Ms` im Namen (`getPlainDateTimeMsAt()`, nicht
  `plainDateTimeAt()`); ohne `Ms` ist ein `Temporal.PlainDateTime` gemeint. (#363) „Einsatz“ (`session`)
  ist der Feldeinsatz; eine Sitzung der App o. Ä. bekommt ein anderes Wort. Im Zweifel das Fachwort ausschreiben
  (`acceptsTimeEvidence` statt `takesClock`). (#347)
- **Ein Wort je Sache, in Modell und Oberfläche gleich, nie ein Oberbegriff allein.** `page` steht nie allein:
  die Scanseite (Bild oder PDF-Seite eines Scans) ist `scanPage…` (`scanPageIndex`, `ScanPageWorkspace`), die Seite im
  Tagebuch `diaryPage…` (`diaryPageLabel`, `diaryPageNumber`). Ebenso `entry`: ein Tagebucheintrag ist `diaryEntry…`
  (`createDiaryEntry`, `marginNoteOfDiaryEntryId`); Einträge anderer Art nennen ihre Sache (`MenuEntry`,
  `SessionTranscriptEntry`). Eine Doppelseite auf einem Scan ist `scanSpread` (`isScanSpread`, `ScanSpreadSide`).
  Was die Oberfläche „Rahmen“ nennt, heißt im Code überall `DiaryEntryFrame`, nicht daneben `Region` oder `Box`
  für dasselbe; wo es zwei Fassungen gibt, sagt der Name welche (`fileDiaryEntryFrameBox`/`shownDiaryEntryFrameBox`).
  Befehle sind Verben und ohne Punkt im Namen (`showDiaryTask`, `showNextScanPage`, `recordDecision`, nicht
  `task.diary`, `nextScanPage` oder `decisions.confirm`). Auch `point` steht nie allein: ein Entscheidungspunkt ist
  `decisionPoint` (Glossar „offene Entscheidung“), ein Eintrag der Liste „Offen“ `OpenWorkItem`; geometrische Punkte
  sagen, worauf (`ScanPagePoint`, `AnchorPoint`). Das gilt auch für lokale Namen, Props, Testhilfen, Testnamen,
  Kennungen der Galerie und Kommentare. In der Projektdatei heißt ein Feld genauso wie im Code; ändert sich der
  Name, benennt eine Migration es mit um (Stufe 36, #432). Einzige Ausnahme sind Kennungen, die selbst gespeicherte
  Werte sind (Kontextschlüssel `entry:<id>` in `contextKey`); der Code sagt dort, warum. (#413)
- **`left` allein ist zweideutig.** „Links“ und „verlassen“ heißen im Englischen beide `left`: verlassen heißt
  `outdated…` oder `…WhenLeaving`. Die Webseite, die das Fenster zeigt (die Oberfläche selbst), ist `windowPage`, nicht
  `page` (`isCalledByOutdatedWindowPage`). (#415)
- **Ein Transkript sagt, wovon.** Das Ganze einer Aufnahme ist `RecordingTranscript…` (`importRecordingTranscript`,
  `RecordingTranscriptPane`), das eines Einsatzes `SessionTranscript`, das Abtippen `DiaryTranscription…`; das gilt auch
  für Variablen (`sessionTranscript`, nicht `transcript`). Die Teile bleiben kurz, denn Zeilen hat nur das einer
  Aufnahme: `TranscriptLine`, `ExternalTranscriptItem`. (Zuri, #415)
- **Eine Nummer sagt, was sie zählt und worin.** `number` allein sagt nichts: `diaryEntryNumberOnScan`,
  `diaryEntryNumberInSession`, `photoNumber`. Das gilt auch für Parameter und lokale Namen. (#415)
- **Millisekunden sagen, worauf sie sich beziehen.** Übersicht aller Skalen mit Diagramm: `packages/core/README.md`. `…Ms` allein lässt offen, ob ein Zeitpunkt, eine Dauer oder eine
  Position gemeint ist. Zeitpunkt in Einsatzzeit: `…PlainDateTimeMs` (`startPlainDateTimeMs`, nicht
  `startTimeOfDayMs`); Abstand von Mitternacht eines Tages: `…FromDayStartMs`; Position in einer Datei: `…MediaMs` (`atMediaMs`,
  `fromMediaMs`); in der Montage: `…MontageMs` bzw. `montageMs`; Moment (ms seit 1970-01-01 00:00 UTC): `…EpochMs`; Dauer: `…DurationMs` (`getFrameDurationMs`); Differenz zweier Zeitpunkte: beide nennen
  (`creationTimeMinusNameTimeMs`). Was eine Geräteuhr anzeigt, sagt Uhr und Bezug
  (`deviceClockStartPlainDateTimeMs`), im Unterschied zum Abgleich (`referenceStartPlainDateTimeMs`). Ein Wort wie
  „start“, „after“ oder „by“ vor `Ms` reicht nicht: Am Namen muss stehen, welche Skala gemeint ist. Das gilt auch für
  Parameter (`durationMs` statt `ms`) und für Felder in IPC-Typen. Ein Datum als Text („2026-09-14“) heißt
  `plainDateString` (wie `toPlainDateString`), nicht `date`, `iso` oder `calendarDate`; `plainDate` allein wäre ein
  `Temporal.PlainDate`. Nur gespeichertes JSON behält alte Schlüssel (`Interval.startMs`). (#376)
  Auch ein Wort wie `reading`, `estimate` oder `renderError` lässt Wortart oder Bezug offen: `fileMetadata`,
  `lagEstimate`, `errorWhileRendering`. (#368)
- **Abkürzungen aus mehreren Wörtern behalten ihre Großbuchstaben.** `UI` steht für zwei Wörter (user interface) und
  heißt auch mitten im Namen so: `rememberUILocale`, `switchUILocale`, nie `Ui`. Ebenso `PDF` (portable document
  format), `UTC` (coordinated universal time) und `JS` (JavaScript): `isPDF`, `PDFPagePainterProvider`,
  `formatUTCOffset`, `loadPDFJS`, nie `Pdf`/`Utc`/`Js`. Am Anfang eines klein beginnenden Namens bleibt die Abkürzung
  klein (`uiLocale`, `pdfPages`, `utcOffset`); Dateinamen und gespeicherte Namen (Spalten wie `timestamps_are_utc`)
  bleiben, wie sie sind. Marken stehen wie die Marke (`runFFmpeg`). `Id` ist dagegen ein gekürztes Wort (identifier)
  und bleibt `sourceId`. Die Lint-Regel `feldspur/uppercase-abbreviations` meldet `Ui`, `Pdf`, `Utc` und `Js`. (#408,
  #413)
- **Ein Ordner heißt in Namen `folder`.** `exportFolder`, `getBackupFolder`, `EXPORT_FOLDER`, nie `Dir`/`dir`/`DIR`;
  heißt am selben Ort schon etwas anderes `folder`, sagt der Name, was der Ordner dort ist (`path`, `folderName`,
  `rawFolder`). Das gilt auch für Spalten, IPC-Kanäle und Platzhalter in übersetzten Texten (`{folder}`). Namen aus
  fremden Schnittstellen bleiben (`mkdirSync`, `outDir` von Vite). Die Lint-Regel `feldspur/folder-not-dir` meldet, was
  der Code selbst so benennt. (#421)
- **Kürzel, die ein anderes Wort sind, werden ausgeschrieben.** `thumbnail`, nicht `thumb` (ein `thumb` ist der Griff
  eines Schiebereglers); `normalize…` für das Angleichen von Text vor dem Vergleichen, nicht `fold…`. (#408)
- **Wahrheitswerte sind kein Befehl.** Ein Schalter heißt nach dem Zustand (`isVolumeCompressed`), nicht nach dem Verb
  (`compress`); die Spalte in der Datenbank heißt wie das Feld (`is_volume_compressed`). (#408)
- **Was über die Brücke geht, beginnt mit einem Verb**, auch wenn es nur liefert: `getResearchers()`, `getBackups()`,
  `getWaveformPeaks()`, nicht `researchers()`. Der IPC-Schlüssel heißt wie die Funktion. (#408)
- **Wortart passt zur Sache.** Funktionen und Befehle sind Verben (`enterTime()`, `moveFiles()`); Werte, Zustände
  und Schlüssel sind Nomen oder Partizipien (`enteredTime`, Dialog `timeEntry`, `chosenPrecision`). Ein Wort, das
  Verb oder Nomen/Adjektiv sein kann (`move`, `close`, `open`, `set`, `follows`, `check`), steht nicht allein als
  Wert oder Schlüssel: `moveDialog`, `isOpen`, `checkResult`. Der Schlüssel eines Dialogs endet auf `Dialog` (`deviceDateDialog`,
  `deleteSessionDialog`), damit am Aufruf klar ist, dass ein Dialog gemeint ist; die Tabelle dieser Schlüssel heißt
  `…_DIALOG_KEYS`, nicht wie die Dialoge selbst. (#347, #364)
  Das gilt auch für Funktionen, die nur einen Wert liefern: der Name beginnt mit einem Verb. `get…` für alles,
  was etwas liefert, ohne etwas zu ändern (`getProjectInfo()`, `getMontageFormat()`, `getResearchers()`), auch
  wenn es dafür liest, rechnet oder zusammensetzt; `find…` für eine Suche, die leer ausgehen kann
  (`findUnreachableSourcesForAnalysis()`); `format…` für Text für Menschen oder für das Stylesheet; `to…` nur für
  Umwandlungen in eine Form, die sich zurücklesen lässt oder einer Norm folgt (`toValidMontageFormat()`,
  `toPlainDateString()`), also `formatPercent()` statt `toPercent()` (#385); `is…`/`has…` für Prüfungen (`isSamePath()`). Kein `describe…`, `build…`, `read…` oder
  `list…` für bloßes Liefern. Hinter dem Verb steht, WAS geliefert wird, ohne Rätselwort: nicht
  `findLastProjectParent()`, sondern `findFolderContainingLastProjectFolder()`. Ein Nomen allein (`projectInfo()`)
  liest sich wie ein Wert. (#365) Eine Prüfung darf auch ein Verb in der dritten Person sein, das schon wie eine
  Ja/Nein-Frage liest (`acceptsDrag()`, `matches()`, `showsUndoMessage()`); ein `is…` davor macht es schlechter
  (`isAcceptedDrag`). `isNotifying` hieße „meldet gerade“, nicht „meldet sich überhaupt“. (#370)
  Umgekehrt beginnt ein Wert nicht mit einem Verb, auch wenn das Wort auch ein Nomen ist: `exportRecord` liest sich
  wie „exportiere den Eintrag“, darum `lastExport`; ebenso `expectedCheckDigit` statt `checkDigit`. `add…` heißt „ändert das Übergebene“; eine Funktion, die eine neue Liste liefert, heißt `get…With…`
  (`getChosenWithPageImages()`). Eine Mutation (React Query) endet immer auf `Mutation`, auch als Rückgabewert eines
  Hooks und als Prop (`createMutation`, `sessionChangeMutation`, `lookupMutation`). (#373) Ebenso der Hook, der sie
  liefert: `useSessionChangeMutation()`, `useEpisodeChangeMutation()`. (#390) Ein Hook, der eine Funktion liefert,
  sagt es (`useShowClocksTaskFunction()`), einer, der eine Mutation samt Handlung liefert, endet auf `Mutation`
  (`useTakeBackDecisionMutation()`); ein Handler nennt Wirkung und Ereignis (`togglePlaybackOnSpaceKeyDown`, nicht
  `playOnSpace`). Am Aufruf muss klar sein, ob man eine Funktion, eine Mutation oder einen Handler bekommt. (#413)
  Ein Partizip allein ist ein Zustand, kein Ding: `resolved` sagt nicht, was aufgelöst wurde (`timeline`),
  `reopened` nicht, was wieder geöffnet wurde (`reopenedBackup`). In Tests sagen Hilfen, was sie genau liefern:
  `getOpenDialog()`, `getRadioButtons()`, `getFileRow()`, `getChoiceLabels()` statt `getDialog`/`getRadios`/`getLine`/
  `getChoices`; Testdaten heißen nach dem, was entsteht (`createRecentProject()`, nicht `createRecent()`). (#374)
  Ein Partizip auf „-ing“ ist ebenso wenig ein Ding: Ein laufender Aufruf, auf den der Test wartet, heißt nach dem, was
  er ist (`cancelledRun`, `cancelledScan`, nicht `running`/`scanning`); das Ergebnis heißt nicht wie eines seiner Felder
  (`idleAnalysis.idle`, nicht `idle.idle`). Ein Name aus Verb und Nomen lässt keine zweite Lesart: `recordExport` kann
  „exportiere den Eintrag“ oder „halte die Ausgabe fest“ heißen, darum `saveLastExport()`. Auch eine Hilfe im Test, die
  eine geänderte Kopie liefert, heißt `get…With…` (`getEnvelopeWithClap()`), nicht `add…`; Wörter, die der Code abgelöst hat
  („Stück“ für den Montageabschnitt), kommen auch in Tests nicht zurück (`createMontageShot()`). (#375)
- **Anteile und Zeiträume sagen, wovon.** Ein Wert von 0 bis 1 heißt nach dem Ganzen, auf das er sich bezieht
  (`axisFraction` für die Zeitachse, `sliderFraction` für den Zoom-Regler), nicht `share`, `ratio` oder `fraction`
  allein. Ein Zeitraum von–bis heißt `…Range` (`AxisRange`, `getContentRange()`), nicht `span`. Jede Familie solcher
  Maße steht als Tabelle im README des Moduls, das sie einführt (Zeitskalen: `packages/core/README.md`, Maße der
  Achse: `rooms/timeline/README.md`); wer ein neues Maß einführt, trägt es dort ein. (#385)
- **Namen der Teile vor dem Bauen abstimmen.** Bekommt ein Raum oder eine größere Komponente neue Teile, steht
  ihre Taxonomie fest, bevor Code entsteht: ein Entwurf mit einer Zeile je Teil, heutigem Namen, zwei
  bis drei Varianten, Empfehlung und einer Spalte „Wahl“, dazu eine Skizze. Gebaut wird erst nach Zuris Wahl; das gilt
  auch beim Nachbessern. Was zusammengehört, teilt ein Wort (`Timeline`, `TimelineTrack`, `TimelineItem`), der Name
  sagt, was ein Teil ist, nicht wie er aussieht (`Minimap` statt `DayStrip`). Die gewählten Namen stehen als Tabelle
  im README des Moduls. Zwei fast gleiche Komponenten in zwei Räumen werden eine in `ui` (`DeviceClockStatus`).
  (#386)
- **Allgemeine Wörter immer näher bestimmen.** Wörter wie `offset`, `position`, `range` oder `result` sind für
  keine einzelne Sache reserviert, stehen aber nie allein: Der Name sagt, was für ein Offset es ist
  (`anchorOffsetMs` aus den zwei Stellen eines Ankers, `refinementOffsetMs` aus dem Feinabgleich). Ein zweites Wort
  zu erfinden (`shift`, `nudge`), nur um `offset` nicht doppelt zu vergeben, ist der falsche Ausweg. (#394)
  `feldspur/generic-names` meldet solche Wörter, wenn sie allein als Feld, Typ oder Name auf oberster Ebene stehen, auch
  `signal` (`abortSignal`). Wörter wie `name`, `state`, `entries` oder `rows` meldet sie als Feld nur in Props,
  Optionen und Parametern: Neben ihrem Besitzer (`device.name`, `sessionTranscript.entries`) sind sie klar, herausgelöst
  nicht, und `sessionTranscript.sessionTranscriptEntries` stottert nur. `kind` und `type` bleiben als Feld, das die Fälle
  eines Typs unterscheidet. Schreibt ein Format oder eine Bibliothek den Namen vor, steht `// generic: <Grund>` darüber.
- **Entschiedene Wörter kommen nicht zurück.** Lehnt Zuri ein Wort ab, in einem Review oder in der Namens-App, kommt es im
  selben PR mit seinem Ersatz in `RETIRED_WORDS` (`scripts/lint/feldspur.mjs`). `feldspur/retired-words` meldet es dann
  in Namen und Dateinamen. Meint das Wort an einer Stelle etwas anderes, steht `// retired: <Grund>` darüber.
- **Kommentare in einfachem Englisch.** Ein Kommentar nimmt den üblichen Fachbegriff aus Oberfläche und
  Programmierung und ein schlichtes Verb. Wörtlich übersetztes Deutsch liest sich rätselhaft:

  | Nicht                         | Sondern                                               | Woher        |
  | ----------------------------- | ----------------------------------------------------- | ------------ |
  | “at the foot of the dialog”   | “in the dialog's footer”, “at the bottom of the list” | „am Fuß“     |
  | “the file lies in the folder” | “the file is stored in the folder”                    | „liegt“      |
  | “the playhead stands at 5 s”  | “the playhead is at 5 s”                              | „steht“      |
  | “draws the picture anew”      | “redraws the picture”                                 | „neu“        |
  | “hears every change”          | “listens to every change”, “is told of every change”  | „hört“       |
  | “the medium is ready”         | “the media element is ready”                          | „das Medium“ |
  | “the place rests on a guess”  | “the place is based on a guess”                       | „beruht auf“ |

  Die ersten sechs meldet `feldspur/comment-words` in jedem Kommentar, auch in Stylesheets; Redewendungen wie “stands
  for” und Wörter in Anführungszeichen oder Backticks bleiben erlaubt. Code hört auch nichts und bemerkt nichts
  („notice“): Er “listens to”, “receives” oder “checks”. Lehnt Zuri ein weiteres Wort in einem Kommentar ab, kommt es im
  selben PR mit seinem Ersatz in `scripts/lint/comment-words.mjs`. (#438)

- **Beispiele statt Beschreibung, wo eine Funktion Text oder Werte umformt.** Drei oder vier Paare aus Eingabe und
  Ausgabe im Doku-Kommentar (`@example`) zeigen schneller, was sie tut, als ein Satz darüber. (#450)
- **Parameter so eng wie die Werte, die eine Funktion versteht.** Nimmt eine Funktion nur bestimmte Werte (Tasten,
  Arten), ist der Parameter ein Typ aus der Werteliste (`ItemMoveKey`), und der Aufrufer prüft vorher mit einem Type
  Guard (`isItemMoveKey(event.key)`), statt dass die Funktion beliebige Strings annimmt und `null` für Fremdes
  liefert. (#385)
- **`FFmpeg` und `CSS` stehen in Namen wie geschrieben** (`runFFmpeg()`, `toCSSVars()`), nicht `Ffmpeg` oder `Css`;
  ebenso `UI`, `PDF`, `UTC` und `JS` (siehe „Abkürzungen aus mehreren Wörtern“). Andere Abkürzungen bleiben im
  üblichen camelCase (`getDoiUrl()`, `formatSessionTranscriptHtml()`). Ausnahme bei
  Kurznamen: `cx()` für Klassennamen ist branchenüblich und bleibt kurz. (#368, #370)
- **Ein Wort, eine Bedeutung.** Hat ein Wort im Code schon eine Bedeutung (`manual` = von Hand), bekommt eine
  zweite Sache ein anderes Wort (`handbook` für das Handbuch). Neue Fachwörter stehen im Glossar
  (`apps/desktop/src/renderer/i18n/GLOSSAR.md`), Oberfläche und Code benutzen dasselbe. (#311)
- **Feste Tabellen sind `as const`**, wenn nötig mit `satisfies` an ihre Schlüssel gebunden
  (`as const satisfies Record<RoomId, string>`), statt von Hand auf `Record<string, string>` geweitet. So kennt der
  Typ die Einträge, und ein fehlender fällt beim Bauen auf. (#311)
- **Ein Feld hat eine Bedeutung.** Hängt, was in einem Feld steht, von einem anderen Feld ab (`target` ist mal eine
  Quelle, mal ein Eintrag, mal eine Episodennummer als Text), wird daraus ein nach diesem Feld unterschiedener Typ
  (`{ kind: "diary"; entry } | { kind: "episode"; episode: number } | …`). Dann braucht niemand eine Umwandlung, und
  der Typ prüft, was zusammengehört. (#310)
- **Wer zusammenlegt, vergleicht die Werte.** Werden zwei Listen, Tabellen oder Funktionen zu einer (zwei `ROOM_OF`
  zu einem), erst Eintrag für Eintrag vergleichen. Jede Abweichung ist eine Verhaltensänderung und steht unter „Nicht
  offensichtlich“, sonst ändert sie sich still (das Tagebuch wechselte so von der Zeitachse in die Transkription).
  (#310)
- **Eine Live-Region bleibt stehen.** Ein Element mit `role="status"` oder `aria-live` wird immer gezeichnet, auch
  leer; nur sein Text und sein Aussehen wechseln. Eine Region, die mitsamt Text neu eingesetzt wird, sagen
  Screenreader oft nicht an. Ein Test kann prüfen, dass es nach dem Wechsel dasselbe Element ist. (#310)
- **Aus dem Hauptprozess kommen Werte, keine Sätze.** Was die Oberfläche zeigt oder durchsucht, schickt der
  Hauptprozess als Art, Zahl, Name oder Pfad, wie bei Fehlern; den Satz schreibt die Oberfläche in ihrer Sprache.
  Ältere deutsche Sätze (`basis` in der Ansicht einer Quelle) nicht weiterverwenden, sondern beim Umbau ersetzen.
  (#310)
- **Ein Vorschlag im Review hält sich selbst an diese Datei.** Bevor ein Review etwas empfiehlt (etwa `useMemo` gegen
  doppelte Arbeit), prüft es, ob hier etwas dazu steht (der React Compiler übernimmt das). (#310)
- **Eigene Inhalte haben einen Pfad, Suchparameter tragen den Zustand einer Ansicht.** Ein Reiter, ein Teil einer
  Seite oder ein Raum ist eine verschachtelte Route (`/project/log` unter `/project` mit `<Outlet>`), keine
  `?part=log`. Hinter das `?` gehört, was dieselbe Ansicht einstellt: eine markierte Stelle, ein Filter, eine
  Sortierung (`?source=…&at=…` im Raum). (#317)
- **Keine magischen Zahlen im CSS, keine Krücken im JSX.** Ein Maß hat einen Namen: als Token in `tokens.css` oder,
  wenn nur ein Baustein es kennt, als Variable oben in seiner Hauptklasse (`feldspur/named-lengths`). Ein Zustand an
  einem Element ist `data-x={on || undefined}` oder, wenn er immer gilt, ein nacktes `data-x`, nie `=""` oder
  `? "" : undefined` (`feldspur/data-flags`). Gefundenes wird im ganzen Code behoben, nicht nur im PR. Einzelheiten:
  `apps/desktop/src/renderer/styles/README.md`. (#324)
- **Inline-Stile setzen nur CSS-Variablen** (`toCSSVars()` aus `ui`), das CSS hält Vorgabe und Benutzung; in
  `calc()` und Verwandten stehen nur Namen, keine Längen (`feldspur/named-lengths`). Gruppen von Feldern sind
  `<fieldset>` mit `<legend>`: erst das passende Element suchen, dann `role`. (#325, #326)
- **Das Wichtigste steht oben.** Jedes Modul hat dieselbe Reihenfolge, im ganzen Code (`feldspur/module-order`):
  1. Importe und Weiterexporte (`export … from`, `export { … }`).
  2. Typen und Interfaces, exportierte zuerst; auch `declare …`.
  3. Konstanten, alle, auch die nur ein Helfer braucht. Ein Typ, der aus einer Konstante entsteht
     (`keyof typeof TABELLE`), steht direkt unter ihr. Darunter `let`.
  4. Code, der beim Laden läuft: App-Start, Skripte, Testfälle, `export default <Wert>`. Was dabei von einem früheren
     Schritt abhängt (`const project = await openProject()`), bleibt zwischen den Schritten.
  5. Exportiertes. Zuerst das, worum es in der Datei geht: was wie die Datei heißt (`runSessionExport` in
     `session-export.ts` zählt auch), sonst der einzige Export, der auf allen anderen aufbaut. Danach Komponenten, Hooks,
     Klassen, übrige Funktionen.
  6. Nicht Exportiertes in derselben Folge. Ein Helfer steht unter dem ersten seiner Gruppe, der ihn benutzt.

  Was schon beim Laden gebraucht wird (eine Klasse, ein `let`, ein `memo(…)`), bleibt über dem, was es braucht. Stehen
  die Exporte nebeneinander, entscheidet das Review, ob die Datei einen wichtigsten braucht oder zu teilen ist. Überschriften
  über Abschnitten einer Datei (`// ── Helfer ──`) entfallen: Nach dem Sortieren stehen sie über etwas anderem.
  Auf oberster Ebene steht eine Funktion als `function`, nicht als Pfeilfunktion in einer Konstante
  (`feldspur/module-functions`), denn sie ist ab dem Laden da und darf unter dem stehen, was sie benutzt. In Funktionen und als
  Rückruf bleiben Pfeilfunktionen, ebenso `memo(function Row() …)`.
  Beides behebt `vp lint --fix`, in zwei Läufen (erst die Funktionen, dann die Reihenfolge), danach `vp fmt`; Kommentare
  ziehen mit um. Von Hand bleibt eine Konstante mit Typ (`const onKey: Handler = …`): Parameter und Rückgabe ausschreiben. (#421,
  #429, #433)

- **Eine Komponente je Datei**, außer Teilen eines Ganzen, Spielarten eines Aussehens und den Komponenten einer
  Route; Einzelheiten in `apps/desktop/src/renderer/README.md`. Wer eine zweite eigenständige Komponente in eine Datei
  schreibt, zieht sie heraus. (#327)
- **Elemente nach ihrer Bedeutung.** Der Teil einer Seite (eine Route unter `/project`) ist ein `<section>`, kein
  `<div>`; trägt ein `Sheet` darin schon den Namen, bekommt der Abschnitt keinen zweiten. `<div>` nur für reine
  Anordnung. (#343) Jedes `<div>` und `<span>` im Diff wird vor dem Commit einzeln geprüft: Gibt es ein Element mit
  Bedeutung? Etwa `<p>` für einen Satz, `<aside>` für Nebeninhalt, `<ul>`/`<li>` für Aufzählungen, `<strong>` für das
  Hervorgehobene, `<time dateTime>` für Datum und Uhrzeit. `<div>`/`<span>` bleiben nur für Anordnung oder Aussehen,
  und mit `role` nur, wo kein Element passt (dann mit Grund am Code). (#359) `feldspur/semantic-elements` meldet `<div>`
  und `<span>`, in denen direkt Text oder ein Wert steht; passt wirklich kein Element, steht `{/* plain: <Grund> */}`
  davor, und hat er Stile, nennt seine Klasse, welcher `<span>` es ist. Text nur für Screenreader oder nur fürs Auge ist ausgenommen,
  ebenso die Worte eines Bedienelements: ein `<span>` mit Klasse direkt in `<button>`, `<label>`, `<a>` oder
  `<summary>`. Ein zweiter Text darin (Anzahl, Bemerkung) sagt wieder selbst, was er ist, meist `<small>`.
- **Ein Strich ist kein Text.** Wo ein Wert fehlt, steht `NoValue` aus `ui`, nicht ein nacktes „–“: Screenreader
  überspringen den Strich oder lesen seinen Namen vor, deshalb steht daneben in Worten, was fehlt. (#432)
- **Leerzeichen stehen neben dem Element, nicht darin.** `<small>aus den Tonspuren</small> suchen`, nicht
  `<small>aus den Tonspuren </small>suchen`, auch in den Übersetzungen. (#432)
- **Eine Spalte wächst nicht mit fremdem Text.** Spalten für beliebigen Inhalt sind `minmax(0, 1fr)`, Text mit
  Pfaden oder Adressen bricht mit `overflow-wrap: anywhere`. Sonst schiebt eine lange Fehlermeldung ihr Formular
  unter die Spalte daneben (Galerie „Übersicht ohne Einsätze“, Regel in `styles/README.md`).
- **Wer die Arbeit macht, führt auch den Stand.** Läuft etwas länger im Hauptprozess (Einsammeln, Prüfen, Ausgabe),
  hält er selbst fest, dass und wie weit es läuft, sagt den Stand vollständig an und nennt ihn auf Nachfrage. Die
  Oberfläche setzt „läuft gerade“ nie aus eigenen Annahmen und einzelnen Meldungen zusammen; `platform` spiegelt die
  Ansage, das anfragende Modul hat eine gewöhnliche Mutation. Muster: `renderer/platform/README.md`, „Laufende
  Vorgänge“. (#342)
- **Ein Diagramm zeigt jeden Beteiligten einzeln.** Komponente, Hook, `platform`, Zwischenspeicher und Hauptprozess
  sind eigene Teilnehmer; sieht der Fluss im Diagramm verdreht aus, ist meist der Code verdreht. (#342)
- **Invalidieren trifft nur, was veraltet ist.** Unter einem Schlüssel liegt im Zwischenspeicher mehr als Antworten
  des Hauptprozesses: Hinweise, die nur dort leben (wie das letzte Einsammeln endete, unter `[SESSION_KEY, id, …]`),
  fragt `invalidateQueries` neu ab und verliert sie. Ein breites Präfix daher nur mit Prädikat auf die gemeinte Art
  (`queryKey[2] === "view"`); ein Test prüft, dass der Hinweis den Schritt übersteht. (Selbst-Review Stufe 3, #343)
- **Mit der Zeit rechnet Temporal, nicht die Hand.** Kalendertage, Tagesabstände und Uhrzeiten an einem Tag gehen über
  `Temporal.PlainDate`/`PlainDateTime` (`add`, `until`) und die Helfer in `packages/core/src/time.ts` (`addDays`,
  `countDaysBetween`, `toPlainDateString`, `toPlainDateTimeMs`), nicht über `86_400_000`, `* 60_000` oder `formatPlainDateTimeMs(…).slice(0, 10)`.
  Grenzen, Schritte, Wartezeiten und Toleranzen sind benannte Konstanten aus `toMilliseconds({ minutes: 5 })`, auch die
  kurzen; prüft `feldspur/duration-with-unit`. `SECOND_DURATION_MS` ist zum Umrechnen da, nicht als Schrittweite. Gespeichert und über IPC
  gereicht wird weiter `PlainDateTimeMs`. Ausnahmen (Viewer, `utimes`) stehen oben unter den Arbeitsregeln. (#351)
- **Die Großansicht ist im Code die `lightbox`.** Was „Groß ansehen“ zeigt, heißt nach der Ansicht, nicht nach der
  Größe: `VideoLightbox`, `lightboxPicture`, `isInLightbox`. Man öffnet und schließt sie (`openFileLightbox`,
  `closePictureLightbox`, `onOpenLightbox`). `large` bleibt für wirkliche Größe (`LARGE_KEY_STEP_DURATION_MS`);
  `EnlargeButton` und `EnlargeablePicture` nennen die Handlung und bleiben. (#440)
- **Hörbar, nicht gehört.** Der Code weiß nicht, ob jemand eine Aufnahme hört, nur ob sie zu hören ist: `audible` statt
  `heard` (`onlyAudibleSourceId`, `getAudibleRecordings`). `heard` steht in `RETIRED_WORDS`; es bleibt, wo eine Person
  etwas gehört hat (die Uhrzeit „seen“ oder „heard“ beim Anker). (#440) Auch `listened` ist kein
  Eigenschaftswort: Ein Vorschlag, der zur Kontrolle angehört wird, heißt nach dem Vorgang (`ProposalCheck`,
  `anchorCheck`), nicht `listenedProposal`. (#449)
- **Ein Teil nennt seine Aufgabe und das Ganze, zu dem er gehört.** Gibt es für die Aufgabe ein übliches Wort, steht es
  im Namen statt der Form: `RecordingSeekBar` statt `RecordingStrip` (man springt darin), `PictureThumbnailPager` statt
  `PictureStrip` (man blättert damit). Und `FilePictureLightboxFooter` statt `PictureFooter`: Der Fuß gehört zur
  Lightbox, nicht zum Bild. (#440)
- **Schalter, von denen nicht jede Kombination etwas bedeutet, sind ein Prop mit benannten Werten.**
  `onFailureShow` mit `"message-and-retry"`, `"message"` und `"nothing"` statt `saysFailure` und `offersRetry` (ohne
  Meldung gab es auch nichts zum Wiederholen). Ebenso ist ein `boolean | null` mit drei Bedeutungen eine benannte Art
  (`"original-missing"`, `"unplayable"`) oder `null`. (#440)
- **Ein Wahrheitswert sagt, was man sieht, statt es mit „without“ zu umschreiben.** `hasTransparentBackground` statt
  `isWithoutPageGround`. (#440)
- **Ein Rückruf, den nicht jeder Aufrufer braucht, ist optional.** Kein leerer `onMeasuredNoOp` beim Aufrufer; der
  Kommentar am Prop sagt, wann man ihn weglässt. (#440)
- **Entscheidungen lesen sich von oben nach unten.** Muss man eine Verschachtelung von `?:` erst entwirren, wird sie
  eine Hilfsfunktion mit sprechendem Namen und frühen `return`, ein `if` je Fall; eine kurze Kette, die sich geradlinig
  liest, bleibt. Hängt ein ganzer Effekt an einer Bedingung, steht zuerst `if (!…) return;`, dann die Handlung. Zustand,
  der beim Zeichnen gesetzt wird, sagt im Kommentar, warum. (#421, #438, #440)
- **Die Klasse mit dem Namen der Datei sitzt an der Wurzel, nicht an einem Teil.** `Lightbox` nimmt dafür wie `Dialog`
  ein `className`; das Zeichen in der Kopfzeile heißt nach dem, was es ist (`sourceKindIcon`). Einzelheiten:
  `apps/desktop/src/renderer/styles/README.md`. (#440)
- **Ein Umweg im CSS, den mehrere Stellen brauchen, steht einmal und erklärt sich.** Das Kürzen nach Zeilen
  (`-webkit-line-clamp`) ist ein Baustein in `ui` (`LineClampedText`), dessen Kommentar sagt, warum und wie es geht, wie
  weit es unterstützt ist und wann es wodurch ersetzt wird. Eigenschaften, die das Chromium der App nicht kennt
  (`line-clamp` ohne Präfix), stehen nicht „für später“ daneben. (#440)

## Namens-Durchgang

Über die Hälfte von Zuris Kommentaren betrifft Namen. Wer einen Namen vergibt, kennt seine Bedeutung schon und bemerkt
nicht, dass er sie nicht sagt. Darum liest vor Zuris Review jemand nur die Namen: ein eigener Durchgang nach der letzten
Änderung am Code, von einem Hilfsagenten, der keinen dieser Namen vergeben hat.

1. `vpx scripts/review/names-for-review.ts <Ordner>` schreibt `names.md` (jeder neue Name an einer Stelle, die ihn
   benutzt, ohne Definition und Kommentar) und `definitions.md` (wo er definiert ist).
2. Der Reviewer liest nur `names.md` und schreibt zu jedem Namen auf, was er darunter versteht: Was liefert die Funktion,
   was steht in dem Feld, wovon?
3. Erst danach öffnet er die Definitionen und vergleicht. Trifft die Vermutung nicht zu oder ließ der Name mehrere zu,
   wird er umbenannt. Beispiel: `getAudioMix()` lieferte die gewählte Einstellung, nicht den Mix.
4. Begriffe, die mehrere Dateien teilen, gehen in die Namens-App.

Kein Name ist ausgenommen, weil er neu, gerade umbenannt oder schon einmal geprüft ist; nur Namen, die Zuri selbst
gewählt hat, bleiben. Ein zweiter, kleiner Durchgang prüft Typen (erlauben sie Kombinationen, die es nicht gibt?).

## Funktions-Durchgang

Eine reine Funktion am falschen Ort findet niemand, der dieselbe Antwort braucht, und sie entsteht ein zweites Mal. Die
klaren Fälle meldet Lint: `feldspur/model-functions` (eine Funktion der Oberfläche, die nur aus Daten des Einsatzes
rechnet, oder eine Ja-Nein-Frage in `i18n`) und `feldspur/format-values` (eine `format…`-Funktion, die das ganze Projekt
statt ihrer Werte nimmt). Den Rest entscheidet vor Zuris Review ein Hilfsagent, der den Code nicht geschrieben hat:

1. `vpx scripts/review/functions-for-review.ts <Ordner>` schreibt `functions.md`: jede neue oder geänderte Funktion, die
   in einem Modell liegen könnte und es nicht tut, mit den ähnlichsten Funktionen im übrigen Code. Aus dem Modell eines
   Raums nennt es die, die nichts von ihrem Raum brauchen.
2. Zu jeder beantwortet er vier Fragen:
   - Gibt es sie schon? Die ähnlichen Funktionen öffnen und vergleichen; zwei, die dasselbe tun, werden eine.
   - Nimmt sie mehr, als sie braucht? Wer Namen auflistet, bekommt Namen, nicht den Store. (#453, `formatFileLabels`)
   - Sagt sie etwas über die Sache oder darüber, wie sie gezeigt wird? Was gilt, gehört ins Modell. Sätze, Kennungen
     von Elementen und der Umgang eines Stores mit seinem Zustand bleiben, wo sie sind. (#453, `isClockRight`)
   - Wer könnte dieselbe Frage stellen? Steckt nichts vom Raum darin, liegt sie in `renderer/model`; braucht sie auch
     der Hauptprozess, in `apps/desktop/src/shared`. (#453, `getSourcesByIds`)
3. Was umziehen soll, zieht im selben PR um. Eine Ausnahme von `feldspur/model-functions` steht über der Funktion:
   `// not-model: <warum>`.

## Kommentar-Durchgang

Die Lint-Regel kennt nur einzelne Wörter. Ob ein Kommentar verständlich ist, merkt nur, wer ihn nicht geschrieben hat.
Darum liest vor Zuris Review jemand nur die Kommentare: ein Hilfsagent, der weder den Code noch die deutsche Doku
kennt. Sein Auftrag ist auf Englisch.

1. `vpx scripts/review/comments-for-review.ts <Ordner>` schreibt `comments.md`: jeden neuen oder geänderten
   Kommentar mit Datei und Zeile, ohne den Code darunter.
2. Der Hilfsagent liest nur `comments.md` und nennt jeden Kommentar, über den jemand aus einem englischsprachigen Team
   stolpert: ein Wort, das dort niemand so sagt, ein Bezug ins Leere, ein Satz mit zwei Lesarten.
3. Wer den Code kennt, formuliert diese Kommentare neu, mit Blick auf den Code, damit der Sinn stimmt. Ein Wort, das
   dabei mehrmals auffällt, kommt in `scripts/lint/comment-words.mjs`.

## Tests lesbar schreiben

Tests werden im Review gelesen wie das Handbuch. Kein Gherkin, kein Cucumber und keine weitere Testbibliothek
(entschieden am 21.11.2026): dieselbe Lesbarkeit entsteht in einer Datei mit Vitest und Playwright.

- **Testname = Satz über das Verhalten**, auf Englisch, aus Sicht der App oder der Forschenden: „file names without
  a time of day yield nothing“, nicht „timeFromFilename null“. Erwartete Texte der Oberfläche bleiben im Test deutsch.
- **Mehrere Fälle derselben Prüfung = Tabelle mit Spaltennamen** (`it.each` mit Tagged Template), der Testname
  setzt die Spalten ein:
  ```ts
  it.each`
    file                         | plainDateTime
    ${"IMG_20260914_104050.jpg"} | ${"2026-09-14T10:40:50.500"}
  `("$file yields $plainDateTime", ({ file, plainDateTime }) => { … });
  ```
- **Gliederung mit Kommentaren**, sobald ein Test mehr als eine Handlung hat: `// Given:` (Ausgangslage),
  `// When:` (Handlung), `// Then:` (Erwartung), ergänzend `// And:`, jeweils mit einem kurzen englischen Satz.
  Mehrere Runden im selben Test dürfen sich wiederholen (`// When: … // Then: … // When: …`), kurze Runden auch in
  einer Zeile (`// When: undone, then everything is as before`). Ein Test aus einer einzigen Prüfung braucht keine Kommentare.
- **Oberflächentests** (`apps/desktop/test/e2e/*.e2e.ts`): in kleine Abläufe mit Namen teilen,
  `await step("Create a session", async () => { … })` aus `test/step.ts`, darin dieselben Kommentare.
  `step` druckt den Namen und nennt ihn im Fehler; was spätere Abläufe brauchen, gibt er zurück
  (`const id = await step(…, async () => { …; return id; })`).
- Kommentare beschreiben, was passiert, nicht wie der Code es macht. Ändert sich der Test, ändern sich die
  Kommentare mit.
- **`vp run test` bleibt still**: keine Warnungen von React (`act(...)`, unbekannte Tags) und keine Fehler in der
  Ausgabe. `scripts/quiet-console.ts` lässt jeden Test scheitern, der unerwartet auf `console.error`/`console.warn`
  schreibt; so fällt auch ein Raum auf, den eine Fehlergrenze still auffängt. Was React neu zeichnet, läuft in `act`: in UI-Tests über die Hilfen aus `test/renderer/shell/shell-app.tsx` (`click`,
  `press`, `type`, für alles andere `fire`/`settleAfter`) bzw. `interact` aus `test/renderer/ui/ui-render.tsx`; jede gemountete
  Wurzel wird nach dem Test wieder abgebaut. Stand-ins des Hauptprozesses liefern vollständige Antworten
  (`createSessionView()`). Erwartete Logzeilen fängt der Test mit `vi.spyOn(console, …)` und prüft sie. Lokal sieht
  man die Ausgabe nur ohne Agent-Erkennung von Vitest: `AI_AGENT= CLAUDECODE= vp test run`. (#378)

## Pull Requests, Labels und Versionen

- Pull Requests: Titel auf Deutsch und für Nutzer*innen verständlich, denn daraus entsteht das Changelog. Genau ein
  Changelog-Label setzen (prüft `.github/workflows/changelog-label.yml`, Rubriken in `.github/release.yml`).
- PR-Beschreibungen zeigen, was sich in Worten schwer fassen lässt, als Diagramm: Abläufe, Datenfluss, Zustände,
  Aufbau von Modulen oder ein Stapel von PRs als Mermaid-Block (` ```mermaid `, GitHub zeichnet ihn). Ein Diagramm
  ersetzt keine Begründung, es ergänzt sie; wo es nichts zeigt, was der Text nicht schon sagt, fehlt es.
- Labels (Namen mit Emoji, genau so schreiben). Art (Feature/Bug/Task), Priorität und Aufwand stehen in den
  Issue-Feldern von GitHub, Duplikate über den Schließgrund, nicht in Labels.
  - Changelog (an PRs, an Issues als Vorschau der Rubrik): `✨ neu`, `📈 verbessert`, `🐛 behoben`, `📖 doku`,
    `🔧 intern`, `🙈 kein-changelog`.
  - CI: `💻 alle-plattformen` prüft und baut den PR zusätzlich unter Windows und macOS (bei Pfaden, Paketierung,
    FFmpeg).
  - Bereich (Schritt der App): `📥 einsammeln`, `🔗 abgleichen`, `👀 durchsehen`, `📝 mitschreiben`, `📤 ausgeben`,
    `🧭 übersicht`.
  - Plattform (nur dort auftretend): `🪟 windows`, `🍎 macos`, `🐧 linux`.
  - Sonst: `💡 idee` (braucht erst ein Konzept), `⏳ wartet` (hängt an etwas von außen, z. B. einem Test in MAXQDA),
    `♿ barrierefreiheit`.
  - Ein Label umbenennen heißt: `.github/release.yml`, `.github/dependabot.yml` und die Workflows nachziehen.
- Versionen nie von Hand ändern: das macht der Release-Workflow (`.github/workflows/release.yml`, `scripts/release.ts`).
- README.md wird aus `README.qmd` und Bausteinen in `handbook/` erzeugt (`vp run readme`); nie direkt bearbeiten. Neue Funktionen auch im Handbuch (`handbook/includes/_handbuch-*.qmd`) nachtragen.
  Während des Neubaus der Oberfläche (#251) aber erst gesammelt, wenn alle Stufen gebaut sind, nicht je Stufen-PR
  (Zuri, 21.12.2026, #413); bis dahin ändert ein PR in `handbook/` höchstens das Glossar (`_begriffe.qmd`).

## Modern Web Guidance

- Die Oberfläche läuft nur in Electron, also nur im mitgelieferten Chromium. **Browser-Unterstützung:** alles, was die
  Chromium-Fassung der verwendeten Electron-Version kann, auch „Newly available“ oder nur in Chromium; keine Polyfills
  und keine Rückfalllösungen für andere Browser.
- Für Oberfläche, CSS und Browser-JS den Skill `.agents/skills/modern-web-guidance` nutzen (eingebunden über
  `skills-lock.json`, für Claude Code verlinkt in `.claude/skills/`). Aktualisieren: `npx -y skills update modern-web-guidance`.
- **Pflicht bei jedem Baustein der Oberfläche:** Bevor ein Dialog, Menü, Popover, Tooltip, Formularfeld, eine Tabelle,
  ein Übergang oder ein Tastaturverhalten gebaut oder umgebaut wird, erst den Skill befragen
  (`npx -y modern-web-guidance@latest search "<Fähigkeit>"`, dann `retrieve "<id>"`) und im PR nennen, welche Anleitung
  galt. Zuerst die Plattform (`<dialog>`, Popover, Anker-Positionierung, View Transitions, Container Queries), eine
  Bibliothek nur dort, wo die Plattform nachweislich nicht reicht.
- Vor jeder größeren Runde an der Oberfläche den Skill aktualisieren (Befehl oben) und die Änderung mit einchecken.
- Altlasten suchen: `DISABLE_TELEMETRY=1 npx -y modern-web-guidance@latest legacy-scan apps --json` (ebenso für
  `packages`). Ohne `DISABLE_TELEMETRY=1` schickt das Werkzeug anonyme Nutzungsdaten an Google.
- **Ausnahme Viewer** (`packages/media/src/viewer/`, Issue #122): Die HTML-Datei neben dem Montagevideo öffnen
  Forschende in irgendeinem Browser. Dort nur, was alle heutigen Browser können (Chrome, Edge, Firefox, Safari);
  Dateizugriff und WebCodecs vorher prüfen und ohne sie bei der Mischung bleiben. Das Skript (`runtime.ts`,
  `mp4-audio.ts`) wird per `Function#toString` eingebettet: keine Importe zur Laufzeit, keine Bezüge außerhalb der
  Funktion, nichts nachladen, nichts speichern außer der Freigabe in IndexedDB. HTML-Datei und Vorschau teilen ein
  Aussehen: `skeleton.css` (Schicht `skeleton`) ordnet an, `style/` (Schicht `design`) kleidet ein; die Tokens in
  `viewer/tokens.css` sind aus `renderer/styles/tokens.css` übernommen und werden dort zuerst geändert. Die Datei
  braucht mindestens Chrome und Edge 125, Firefox 128 oder Safari 18 (CSS-Verschachtelung, relative Farben, `round()`).
- Farben nicht auf `light-dark()` umstellen: die Canvas-Zeichnungen lesen die Farbvariablen per `getComputedStyle`
  und bekämen dann den unaufgelösten Ausdruck statt einer Farbe.

## Lingui und Übersetzung

- Für alles am Katalog die Skills aus <https://github.com/lingui/skills> nutzen (`.agents/skills/`, festgehalten in
  `skills-lock.json`, für Claude Code verlinkt in `.claude/skills/`; aktualisieren mit `npx -y skills update`):
  `lingui-best-practices` vor dem Schreiben oder Ändern von Texten in Makros, `enhanced-message-context` für
  Kommentare an die Übersetzung, `find-unwrapped-strings` für die Suche nach Text ohne Makro,
  `lingui-framework-setup` (Abschnitt Vite) bei Änderungen an Einbindung und Bau.
- **Kommentar für die Übersetzung** (`comment`) ist Pflicht bei kurzen oder mehrdeutigen Texten (Knopf, Name einer
  Taste, Überschrift), bei Sätzen, die sich auf den Satz davor beziehen („ihn“, „sie“), und bei Platzhaltern, deren
  Name nicht sagt, was darin steht (`{label}`, `{given}`, `{name}`). Ganze, selbsterklärende Sätze bleiben ohne.
  Dafür die Objektform nehmen (`t({ comment, message })`, `msg({ comment, message })`, `<Trans comment="…">`), für einen
  Block gleichartiger Texte `// lingui-set comment="…"` und danach immer `// lingui-reset`.
- Mengen mit `plural`/`<Plural>`, nie mit `count === 1 ? … : …`. `t` nie auf Modulebene, dort `msg`.
- **Platzhalter haben Namen.** Steht in einem Makro ein Ausdruck (`value={group.total}`, `{props.name}`,
  `${create.data}`), macht Lingui daraus `{0}`, und die Übersetzung sieht nicht, was hineinkommt. Den Wert vorher in
  eine Variable mit sprechendem Namen legen (`const count = group.total`). Prüft `apps/desktop/test/i18n-catalog.test.ts`
  am Katalog. (#310)
- Werte in einem Text sind sprachneutral (Name, Zahl, Pfad, `hh:mm[:ss]`); ein fertiger deutscher Satz als Wert ist
  nur die begründete Ausnahme und steht dann im Kommentar.
- **Jeder neue Text bekommt im selben PR seine englische Übersetzung** (`locales/en.po`, Begriffe aus `GLOSSAR.md`).
  Sonst steht in der englischen Oberfläche Deutsch mitten im Englischen.
- `vp run i18n:check` (Teil von `vp run check`) läuft als `lingui check sync --clean` (Katalog passt zum Code) und
  `lingui check missing --mode catalog` (keine englische Übersetzung fehlt) und schreibt nichts.

## Modernes React

Die Oberfläche läuft mit React 19 allein im Renderer von Electron: kein Server, kein Next.js, keine Server Components.
Für die neue Oberfläche (#251) gelten drei Leitplanken.

- **Skills** (`.agents/skills/vercel-*`, festgehalten in `skills-lock.json`; aktualisieren mit
  `npx -y skills update`): `vercel-react-best-practices` vor dem Schreiben oder Umbauen von Komponenten,
  `vercel-composition-patterns` beim Entwurf von Bausteinen in `ui/`, `vercel-react-view-transitions` für Übergänge.
  Die Regeln `server-*` und alles zu Next.js (Server Actions, RSC, `next/dynamic`, `after()`) gelten hier nicht.
  Widerspricht eine Regel dieser Datei oder der Modern Web Guidance, gilt diese Datei.
- **Offizielle Doku statt Erinnerung:** Vor dem Einsatz von `use()`, `<Suspense>`, `useTransition`,
  `useDeferredValue`, `useOptimistic`, `useActionState`, `useEffectEvent` oder `<ViewTransition>` die Seite aus
  <https://react.dev/llms.txt> lesen (jede Seite gibt es als Markdown, z. B.
  `https://react.dev/reference/react/use.md`).
- **Harte Prüfung:** Die Regeln des React Compilers aus `eslint-plugin-react-hooks` laufen in `vp lint` als
  `react-compiler/*` (JS-Plugin von Oxlint, `vite.config.ts`) für die ganze Oberfläche
  (`apps/desktop/src/renderer`). Eine Regel abzuschalten braucht eine Begründung in der Zeile.
- **Barrierefreiheit im Markup:** Ebenso laufen dort die Regeln von `jsx-a11y` (Plugin von Oxlint, alle bis auf drei,
  die Gründe stehen in `vite.config.ts`). Sie melden schon beim Schreiben, was axe sonst erst in der Galerie findet.
  Ist ein Treffer gewollt (Fokus bleibt bei `aria-activedescendant` im Feld, ein scrollender Bereich braucht
  `tabIndex`), steht darüber `// eslint-disable-next-line jsx-a11y/<regel> -- <warum>` (unter JSX-Kindern in
  `{/* … */}`).
- **Der React Compiler ist eingeschaltet** (`scripts/renderer-plugins.ts`): kein `useMemo`/`useCallback` von Hand.
  Kann er eine Komponente oder einen Hook nicht übersetzen, bricht der Bau (und jeder Test, der die Datei einbindet) mit
  seiner Meldung ab, statt sie still auszulassen (`panicThreshold`). Bekannter Fall: ein Vorgabewert im zerlegten Objekt.
  Statt `const { data: run = null } = useQuery(…)` also `const run = useQuery(…).data ?? null`, statt `{ size = "md" }`
  im Parameter `props.size ?? "md"` an der Stelle, die ihn braucht. (#421)
  Die Zeile einer langen Liste liest selbst aus dem Store und steht in `memo`; das ersetzt der Compiler nicht
  (Messung in `apps/desktop/src/renderer/README.md`).

Daraus folgt für den Code:

- Daten aus dem Hauptprozess kommen über Suspense in die Komponente, nicht über `useEffect` + `useState`. Ein
  Promise, das `use()` liest, entsteht außerhalb des Renderns und ist zwischengespeichert, nie im Rendern selbst.
- Jeder Raum hat eine eigene Fehlergrenze und eine eigene Suspense-Grenze mit Platzhalter in der Form des Inhalts.
- Wechsel, die warten dürfen (Raum, Reiter, Filter), laufen als Transition; die alte Ansicht bleibt stehen, bis die
  neue bereit ist.
- `useEffect` nur zum Abgleich mit etwas außerhalb von React (DOM, Medienelement, Abonnement). Abgeleitetes wird im
  Rendern berechnet, Reaktionen auf Handlungen gehören in den Handler.
- Was das Aufräumen eines Effekts endgültig beendet (ein `AbortController`, eine Verbindung), legt der Effekt selbst neu
  an. `vp run dev` führt jeden Effekt beim Einhängen zweimal aus (StrictMode), der fertige Bau nicht: Sonst geht etwas
  nur beim Entwickeln nicht, wie die leeren Bilder der „Vorschau“ am 24.12.2026.
- Refs werden nicht im Rendern gelesen oder geschrieben. `ref` ist eine gewöhnliche Eigenschaft, `forwardRef`
  entfällt; Kontext wird mit `use()` gelesen.
- `useMemo`, `useCallback` und `memo` nicht vorsorglich, sondern nur mit gemessenem Grund.

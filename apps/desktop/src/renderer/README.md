# Oberfläche (Renderer)

Die Oberfläche von Feldspur, neu aufgebaut für v0.6.0 (#251). Dieser Ordner ist in Module geteilt; jedes zeigt
nach außen nur seine `index.ts` und hat eine eigene `README.md`.

| Modul      | Aufgabe                                                                                                         | Darf einbinden                                                                                  |
| ---------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `shell`    | Rahmen: Router, Leiste, Kopf; setzt Räume und Projekt zusammen                                                  | alles außer `sound` und `gallery`                                                               |
| `project`  | Start, Übersicht, Projekt und Datensatz                                                                         | `errors`, `ui`, `commands`, `i18n`, `platform`, `model`                                         |
| `rooms/*`  | Die fünf Räume eines Einsatzes: `material`, `timeline`, `transcription`, `preview`, `export`                    | `session`, `montage`, `sound`, `files`, `errors`, `ui`, `commands`, `i18n`, `platform`, `model` |
| `session`  | Was mehr als ein Raum vom ganzen Einsatz zeigt (Minimap, Scanseite mit Rahmen, Tonabgleich)                     | `sound`, `files`, `errors`, `ui`, `commands`, `i18n`, `platform`, `model`                       |
| `montage`  | Was die Montage an einer Stelle zeigt, ohne React und Stylesheets (auch für die Seite im Rahmen der Vorschau)   | nichts                                                                                          |
| `sound`    | Lautstärke und Gleichlauf mehrerer Aufnahmen, ohne React und Stores (auch für die Seite im Rahmen der Vorschau) | nichts                                                                                          |
| `files`    | Was mehr als ein Raum mit einer Datei des Einsatzes tut („Uhrzeit eintragen“, Lage und Zeitbelege)              | `errors`, `ui`, `commands`, `i18n`, `platform`, `model`                                         |
| `errors`   | Fehler zeigen: Text für Menschen je Kennung, Meldung mit Einzelheiten                                           | `ui`, `i18n`, `platform`                                                                        |
| `ui`       | Bausteine ohne Wissen über Einsätze oder den Hauptprozess                                                       | `commands`, `i18n`                                                                              |
| `commands` | Befehlsregister, Tastenbindung, Layouts                                                                         | `i18n`                                                                                          |
| `i18n`     | Katalog, Zahlen, Datum, Dauer                                                                                   | nichts                                                                                          |
| `platform` | Die Naht nach außen: Brücke zum Hauptprozess und Abbild des Projektstands                                       | `i18n`, `model`                                                                                 |
| `model`    | Typen und reine Funktionen, die mehr als ein Modul braucht; was gilt, unabhängig davon, wer es zeigt            | `i18n`                                                                                          |
| `gallery`  | Zustandsgalerie: Entwicklerseite mit jedem Baustein und Raum in seinen Zuständen                                | alles; niemand bindet sie ein                                                                   |

## Regeln, die Lint prüft

Die Regeln stehen in `scripts/lint/feldspur.mjs` und laufen mit `vp lint`. Jede Meldung nennt ihren Grund.

- **Modulgrenzen** (`feldspur/module-boundaries`): Räume kennen einander nicht. Ein fremdes Modul wird nur über
  seine `index.ts` eingebunden und nur in der Richtung der Tabelle oben.
- **Jeder Ordner hat eine Tür** (dieselbe Regel, gilt im ganzen Code der App und der Pakete): Auch ein Unterordner zeigt
  nach außen nur seine `index.ts`, und sie nennt nur, was außerhalb gebraucht wird. Wer von weiter weg kommt, nimmt die
  Tür des äußersten Ordners, den er betritt: Was in `ui/overlays` liegt, reicht `ui/index.ts` weiter.
  Direkt, ohne Tür, binden einander ein: die Dateien eines Ordners, und Dateien eines Unterordners die losen Dateien der
  Ordner darüber (`tasks/diary/DiaryTask.tsx` nimmt `../../store.ts`). Die eigene Tür und die eines Ordners darüber
  nimmt niemand von innen, das führt im Kreis. `rooms` selbst hat keine Tür, denn es fasst die Räume nur zusammen.
  Was überall läuft (`*.shared.ts`), hat eine eigene Tür, `index.shared.ts`. Eine Ausnahme (`// door: <warum>` über dem
  Import) ist das letzte Mittel: Meist gehört, was gebraucht wird, in ein Modell oder in eine Datei, die überall läuft.
- **Keine Kreise zwischen Ordnern** (`feldspur/no-folder-circles`, gilt überall wie die Türen): Braucht ein Ordner den
  anderen, braucht der ihn nicht auch, weder direkt noch über Ecken, auch nicht für einen Typ. Dateien neben einem
  Ordner zählen mit. Ein Kreis zeigt, dass etwas am falschen Ort liegt; die Meldung nennt ihn.
- **Modell** (`feldspur/model-files`): Was in einem Ordner `model` liegt, sind Typen und reine Funktionen. Es bindet nur
  andere Modelle, `i18n`, `apps/desktop/src/shared` und den Kern ein (`model/README.md`).
- **Reine Funktionen im Modell** (`feldspur/model-functions`): Eine Funktion, die nur aus Daten des Einsatzes rechnet
  (Typen aus `shared/api` oder dem Kern) und nichts braucht, was ein Modell nicht einbinden darf, liegt in einem Modell,
  ebenso jede Ja-Nein-Frage in `i18n`. Was Texte der Oberfläche liefert, darf beim Bauteil bleiben. Ausnahme:
  `// not-model: <warum>` über der Funktion.
- **Formatieren mit Werten** (`feldspur/format-values`, gilt für den ganzen Code der App): Eine `format…`-Funktion nimmt,
  was sie schreibt, nicht `ProjectStore` oder `SessionView`.
- **Dateien, die überall laufen** (`feldspur/shared-files`): Eine `*.shared.ts` und jede Datei in `apps/desktop/src/shared` lädt nur ihresgleichen und nennt nichts,
  das es nur in Node oder nur im Browser gibt. Typen darf sie von überall nehmen.
- **Größe eines Ordners** (`feldspur/max-folder-files`, `feldspur/recommended-folder-files`, gilt im ganzen Code):
  höchstens 30 Dateien direkt in einem Ordner, ab 21 ein Hinweis, den nur eine Begründung in der `README.md` des
  Ordners aufhebt (`<!-- many-files: <warum> -->`). Geteilt wird nach Aufgabe (`AGENTS.md`, „Ordner
  bleiben überschaubar“).
- **Brücke** (`feldspur/no-bridge`): `window.feldspur` steht nur in `platform/bridge.ts`. Alle anderen holen die
  Schnittstelle mit `usePlatform()`, Tests und Galerie setzen `createMockPlatform()` ein.
- **Zeiten** (`feldspur/no-date`): `Temporal` statt `Date`; `Date.now()` für Laufzeiten ist erlaubt.
- **Dauern** (`feldspur/duration-with-unit`, gilt für den ganzen Code der App): `toMilliseconds({ seconds: 2 })` statt
  `2000`.
- **Effekte** (`feldspur/effect-comment`): über jedem `useEffect` steht, was er womit abgleicht.
- **Länge** (`feldspur/max-lines`, `feldspur/max-function-lines`): Richtwerte von 300 Zeilen je Datei und 60 je
  Funktion, gezählt ohne Leerzeilen und Kommentare. Maßstab ist die Lesbarkeit, nicht die Zahl. Ist etwas am Stück
  besser lesbar, sagt ein Kommentar das mit Begründung:
  - für die Datei, irgendwo in ihr: `// long-file: <warum sie am Stück lesbarer ist>`
  - für eine Funktion, direkt über ihr: `// long-function: <warum>`
- **Farben** (`feldspur/no-raw-color`): keine Farbwerte im Code, nur die Variablen aus `styles/tokens.css`
  (`DESIGN.md`).
- **Bewegung** (`feldspur/no-raw-motion`): keine Dauern und Kurven als Einzelwert (`150ms ease`), nur die
  Variablen `--motion-*` und `--ease-*` aus `styles/tokens.css`. So bewegt sich jeder Baustein gleich, und „weniger
  Bewegung“ gilt an einer Stelle (`ui/README.md`).
- **CSS Modules** (`feldspur/css-module-classes`, dazu Stylelint mit `vp run lint:css`): Aussehen steht in
  `Name.module.css` neben `Name.tsx`, mit Werten aus `styles/tokens.css`. Jede im Code genannte Klasse gibt es, jede
  Klasse im Module wird benutzt. Schreibweise, Benennung und Ebenen: `styles/README.md`.
- **Aufzählungen** (`feldspur/enum-from-list`): kein Typ, der seine Werte von Hand aufzählt (`"a" | "b"`). Er kommt
  aus einer Tabelle (`{ … } as const satisfies Record<string, …>`, Typ `keyof typeof TABELLE`), in der jeder Wert
  seinen Kommentar hat und als Wert trägt, was der Code zu ihm braucht (die Klasse der Variante, wenn nur CSS ihn
  liest). Auch `(typeof LISTE)[number]` aus einem Array meldet die Regel, ebenso eine Liste an Ort und Stelle (an
  einer Eigenschaft, einem Parameter, in `useState<…>` oder `Record<…>`) und Texte neben den Schlüsseln einer Tabelle
  (`keyof typeof TABELLE | "Home"`). Nicht gemeldet werden Namen von Eigenschaften in `Pick<…>` und `Omit<…>`.
  Ausnahme mit Begründung: `// union: <warum>` über der Deklaration, der Eigenschaft oder der Anweisung.
- **Eine Komponente je Datei** (vom Review geprüft): Eine exportierte Komponente, die man für sich einsetzt, hat ihre
  eigene `Name.tsx` mit `Name.module.css`. Zusammen bleiben nur Teile, die es allein nicht gibt (`Menu` mit
  `MenuItem`, `Frame` mit `AppPage`, `PageHead` mit `HeaderTools`, `Split` mit `Pane` in der Galerie), Spielarten eines
  Aussehens, die ein Stylesheet teilen (`Button`, `IconButton`, `CommandButton`; `TextInput`, `TextArea`, `Select`;
  `Checkbox` und `RadioGroup`; `Field` und `FieldGroup`), und die Komponenten einer Route (Seite, Fehler, Warten).
  Der Kopf einer solchen Datei sagt, warum sie zusammen stehen. Teilen sich zwei eigenständige Komponenten Logik, wird
  sie eine dritte Datei (`NewSessionForm.tsx` für `NewSession` und `FirstSession`).
- **Reihenfolge** (`feldspur/module-order`, gilt im ganzen Code): Importe, Typen, Konstanten (ein Typ aus einer
  Konstante direkt unter ihr), `let`, Code beim Laden, Exportiertes mit der Komponente oder dem Hook, um den es in der Datei
  geht, zuerst, dann Teile und Helfer. In beiden Gruppen: Komponenten, Hooks, Klassen, übrige Funktionen. Einzelheiten in
  `AGENTS.md`, „Das Wichtigste steht oben“.
- **Funktionen als `function`** (`feldspur/module-functions`, gilt im ganzen Code): auf oberster Ebene keine
  Pfeilfunktion in einer Konstante; als Rückruf und in Funktionen bleiben sie. `vp lint --fix` behebt beide Regeln.
- **Text** (`feldspur/no-fixed-text`): jeder Text in einem Lingui-Makro, siehe `i18n/README.md`.
- **Bibliotheken an ihrem Ort** (`feldspur/library-homes`): TanStack Hotkeys nur in `commands/binding.ts`, Zustand und
  Immer nur in `platform` und in den `store.ts` der Räume. So gehört jede Taste zu einem angemeldeten Befehl, und
  kein Store bekommt Setter von außen.
- **Doku-Kommentar an jedem Export** (`feldspur/export-docs`): direkt über `export …` steht ein Satz in
  `/** … */`, was der Export ist oder tut. Der Kopf der Datei ersetzt ihn nicht, denn der Editor zeigt beim Benutzen
  nur den Kommentar am Export. Bei einer Komponente muss er deshalb für sich verständlich sein: was sie zeigt, was sie
  tut, und was man wissen muss, um sie einzusetzen. Der Kopf der Datei darf mehr Zusammenhang tragen.
- **Schlüssel heißen Schlüssel** (`feldspur/key-names`): was als `queryKey` oder `mutationKey` dasteht, heißt
  `…_KEY` (Konstante) oder `…Key` (Funktion, Eigenschaft). `FILE_CHECK_MUTATION_KEY` liest sich am Aufruf wie die
  Mutation selbst, `FILE_CHECK_MUTATION_KEY` wie das, was es ist.
- **Fehler** (`feldspur/no-plain-error`, gilt für den ganzen Code der App): kein `throw new Error("Satz")`. Fehler
  tragen Kennung und Modul, den Text für Menschen hält `errors` (`errors/README.md`).
- **React Compiler** (`react-compiler/*`): die Regeln aus `eslint-plugin-react-hooks`, siehe `AGENTS.md`.

## Muster

- **Raum, Abschnitt, Baustein.** Die Raum-Komponente holt Daten und verteilt sie. Abschnitte ordnen an. Bausteine
  aus `ui` stellen dar und wissen nichts vom Fach.
- **Logik ohne React.** Rechnen, Sortieren, Entscheiden steht in reinen Funktionen mit eigenem Test. Hooks
  verbinden sie mit der Oberfläche.
- **Abläufe als reine Funktion** im Store des Raums: aus Zustand und Ereignis wird der nächste Zustand.
- **Befehle statt Handler.** Knöpfe, Tasten und Menüs rufen denselben Befehl.

## React Compiler

Der React Compiler ist eingeschaltet (`scripts/renderer-plugins.ts`), beim Bauen wie in den Tests. Er merkt sich
Werte, Funktionen und JSX innerhalb einer Komponente von selbst. Daraus folgt:

- Kein `useMemo` und kein `useCallback` von Hand. Die Lint-Regeln `react-compiler/*` melden Code, den der Compiler
  nicht übersetzen kann (etwa Schreiben auf Äußeres während des Zeichnens).
- **Was der Compiler nicht übersetzen kann, bricht Bau und Tests ab** (`panicThreshold` in `scripts/renderer-plugins.ts`),
  auch wenn der Code richtig ist und die Lint-Regeln nichts finden. Meist hilft eine kleine Umstellung: kein
  Vorgabewert im zerlegten Objekt (`useQuery(…).data ?? null`, `props.size ?? "md"`), eine Zwischenbedingung mit
  eigenem Namen statt `&&` oder `?.` in der Bedingung. Muss eine Funktion unübersetzt bleiben (eine Testhilfe, die ihre
  Zeichnungen zählt), steht darin `"use no memo"` mit dem Grund.
- **Die Zeile einer langen Liste liest selbst aus dem Store, was nur sie betrifft** (gewählt, aufgeklappt), und
  steht in `memo`. Beides bleibt Handarbeit, der Compiler ersetzt es nicht: Er merkt sich nichts je Durchlauf
  einer Schleife.

Gemessen an 479 Zeilen (Probe in den Projektdateien, `feldspur-design/redesign/stufe-0-proben/react-compiler`),
neu gezeichnete Zeilen je Handlung:

| Aufbau der Zeile                                                | Zeile wählen | Zeile ändern (neue Ansicht) |
| --------------------------------------------------------------- | ------------ | --------------------------- |
| Elternteil reicht „gewählt“ herein                              | 479          | 479                         |
| Zeile liest selbst aus dem Store, ohne Compiler                 | 479          | 479                         |
| Zeile liest selbst aus dem Store, mit Compiler                  | 2            | 479                         |
| Zeile liest selbst und steht in `memo` (mit Compiler oder ohne) | 2            | 1                           |

## Zustand

- Was dem Hauptprozess gehört (Projektstand, laufende Vorgänge), liegt im Zwischenspeicher von TanStack Query
  (`platform/queries.ts`). Nichts veraltet von selbst; die Antwort einer Änderung wird direkt eingesetzt.
- Der Ort (Einsatz, Raum, später Reiter und Auswahl) ist die Adresse im Router (`shell/router.tsx`).
- Zustand der Oberfläche liegt in einem Store je Raum (`createRoomStore` aus `platform`, Datei `store.ts` im Raum),
  die Wiedergabe in `playback`. Entwürfe bleiben `useState` in der Komponente.

Was die alte Oberfläche im Kleinen gut machte, steht in `docs/redesign/bestandsliste.md`. Nachschlagen im alten
Code: `git show v0.5.0:apps/desktop/src/renderer/<Datei>`.

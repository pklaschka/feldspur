# Modul `ui`

**Wofür:** Bausteine, die darstellen und nichts vom Fach wissen: kein Einsatz, keine Zeitbelege, kein
Hauptprozess. So lässt sich das Modul später als eigenes Paket herauslösen, etwa für den Viewer. Bindet nur
`commands` und `i18n` ein, dazu Typen aus `shared/api` (so `DeviceClockState` für `DeviceClockStatus`, den beide Räume
zeigen, und `FileCheckRun` für `FileCheckRunHeadline`).

Räume setzen Bausteine zusammen und erfinden keine eigenen Bedienelemente. Fehlt einer, entsteht er hier.

## Bausteine

| Baustein (im Entwurf)       | Export                                                             | Wofür                                                                                                                                                                                                                                                                                                                             |
| --------------------------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Knopf                       | `Button`, `IconButton`, `CommandButton`, `CommandIconButton`       | Handlung auslösen. Je Ansicht höchstens ein `variant="primary"`                                                                                                                                                                                                                                                                   |
| Taste                       | `Kbd`                                                              | Tastenkürzel zeigen; den Text liefert `useCommandInfo().keys`                                                                                                                                                                                                                                                                     |
| Tooltip                     | `Tooltip`, `getTooltipProps`                                       | Kurze Klarstellung beim Überfahren oder Fokussieren                                                                                                                                                                                                                                                                               |
| Tooltip an Feld oder Text   | `useFieldTooltipHandlers`                                          | Derselbe Tooltip an einem Element, das `interestfor` nicht kennt (Feld, Text)                                                                                                                                                                                                                                                     |
| Gemeinsamer Tooltip         | `SharedTooltip`, `getSharedTooltipProps`, `getCutTextTooltipProps` | Derselbe Tooltip für viele Texte und Marken: gekürzte Namen, Zeilen langer Listen                                                                                                                                                                                                                                                 |
| Erklärung am Link           | `ExplanationPopover`                                               | Kleines Blatt am Link, der es öffnet („Welche Formate gehen?“)                                                                                                                                                                                                                                                                    |
| Dateiname                   | `FileNameText`                                                     | Dateiname, der nur hinter „_“, „-“, „.“ und Leerzeichen umbricht und nie vor seiner Endung                                                                                                                                                                                                                                        |
| Pfad                        | `PathText`                                                         | Pfad, der nur hinter „/“ und „\\“ umbricht, nie mitten im Ordnernamen                                                                                                                                                                                                                                                             |
| Nach Zeilen gekürzter Text  | `LineClampedText`                                                  | Text über mehrere Zeilen, der nach `maxLineCount` Zeilen mit „…“ endet; die eine Stelle für das Kürzen nach Zeilen (warum und wie: Kopf der Datei)                                                                                                                                                                                |
| Aufklappbarer Text          | `UnfoldableText`                                                   | Text eines Menschen, der nach `maxLineCount` Zeilen gekürzt ist; „Ganz zeigen“ steht darunter, sobald wirklich etwas fehlt, und klappt ihn auf                                                                                                                                                                                    |
| In der Mitte gekürzter Text | `MiddleTruncatedText`                                              | Name auf einer Zeile, der in der Mitte gekürzt wird: Anfang und Ende (mit Dateiendung) bleiben lesbar                                                                                                                                                                                                                             |
| Popover-Knopf               | `getInvokerProps`                                                  | Attribute für einen Knopf, der ein Popover oder einen Dialog ohne Skript öffnet                                                                                                                                                                                                                                                   |
| Marke                       | `Badge`                                                            | Zählung oder Zustand als Wort („3 zu prüfen“)                                                                                                                                                                                                                                                                                     |
| Strich statt Wert           | `NoValue`                                                          | „–“, wo es keinen Wert gibt; was das hier heißt, hören Screenreader in Worten                                                                                                                                                                                                                                                     |
| Knopf im Fließtext          | `LinkButton`                                                       | Handlung mitten im Satz, sieht aus wie ein Link („Handbuch“)                                                                                                                                                                                                                                                                      |
| Rubrik                      | `Caption`                                                          | Kleine Zeile in Großbuchstaben über einer Gruppe („Einsätze“)                                                                                                                                                                                                                                                                     |
| Meldung statt Ansicht       | `MessagePage`                                                      | Steht allein im Hauptbereich: Fehler, Adresse ohne Ziel                                                                                                                                                                                                                                                                           |
| Blatt                       | `Sheet`                                                            | Papierfläche auf dem Grund, auf Wunsch mit Überschrift                                                                                                                                                                                                                                                                            |
| Hinweis (an der Stelle)     | `Note`                                                             | Sagt, was hier der Fall ist, und bietet den nächsten Schritt                                                                                                                                                                                                                                                                      |
| Einmaliger Hinweis          | `OneTimeHint`                                                      | Tipp, der einmal erscheint und nach „Verstanden“ nie wieder; gemerkt mit `useOneTimeHint` aus `platform`                                                                                                                                                                                                                          |
| Umschalter                  | `Switch`, `Segmented`                                              | An oder aus, sofort wirksam; eine Wahl aus wenigen in einer zusammenhängenden Reihe                                                                                                                                                                                                                                               |
| Navigation als Reihe        | `SegmentedNav`, `SegmentedLink`                                    | Wie `Segmented`, aber Links zu Adressen (Aufgaben der Zeitachse), markiert per `aria-current`                                                                                                                                                                                                                                     |
| Zeichen                     | `Icon`                                                             | Linienzeichen neben einem Wort, nie allein                                                                                                                                                                                                                                                                                        |
| Dialog                      | `Dialog`                                                           | Frage oder Formular, das unterbricht und eine Antwort will                                                                                                                                                                                                                                                                        |
| Groß ansehen                | `Lightbox`                                                         | Ein Bild oder Video fensterfüllend auf dunklem Grund, mit Kopfzeile, Kreuz und Fuß                                                                                                                                                                                                                                                |
| Knopf „Groß ansehen“        | `EnlargeButton`                                                    | Öffnet die `Lightbox`: in der oberen rechten Ecke eines Bilds, sichtbar mit dem Zeiger über dem Bild oder mit dem Fokus. Mit `command` (Taste F) ruft er den Befehl des Raums und nennt die Taste im Tooltip, sonst `onClick`                                                                                                     |
| Menü                        | `MenuButton`, `MenuItem`, `CommandMenuItem`, `MenuSeparator`       | Knopf mit einer kurzen Liste von Handlungen                                                                                                                                                                                                                                                                                       |
| Hinweis mit Rückgängig      | `showToast`, `ToastRegion`                                         | Kurze Meldung nach einer Handlung, oben über der Seite                                                                                                                                                                                                                                                                            |
| Tabelle                     | `Table`                                                            | Gleichartige Zeilen zum Vergleichen; der Inhalt ist schlichtes `<thead>`/`<tbody>`                                                                                                                                                                                                                                                |
| Rollende Liste              | `ScrollList`                                                       | Lange Liste in fester Höhe; die Unterkante blendet aus, solange noch etwas folgt                                                                                                                                                                                                                                                  |
| Griff zum Ziehen            | `Resizer`                                                          | Kante einer Seitenleiste: ziehen, ← →, Pos1 und Ende, Doppelklick setzt zurück                                                                                                                                                                                                                                                    |
| Tag eines Einsatzes         | `SessionDate`, `SessionDateAndTitle`, `formatSessionDate`          | „14.09.2026“, oder „Datum aus dem Material“, solange noch keine Aufnahme sagt, welcher Tag es war. Nie `session.date` selbst zeigen                                                                                                                                                                                               |
| „Setzt sich“                | `useSettle`                                                        | Die Stelle liegt kurz salbeigrün, wenn etwas seinen Platz gefunden hat                                                                                                                                                                                                                                                            |
| „Gespeichert“               | `SavedMark`, `SAVED`                                               | Wort mit Haken neben einem Formular, das von selbst speichert; leuchtet bei jedem Speichern auf                                                                                                                                                                                                                                   |
| Feld                        | `Field`, `FieldGroup`, `TextInput`, `TextArea`, `Select`           | Beschriftung, Hilfe und Fehlerzeile um ein Eingabeelement                                                                                                                                                                                                                                                                         |
| Auswahl                     | `Checkbox`, `RadioGroup`                                           | Mehrere aus einigen (`locked`: fest an oder aus, mit Schloss); eine aus wenigen, die untereinander stehen (`appearance="cards"`: jede Wahl als Karte)                                                                                                                                                                             |
| Filter (Chips)              | `FilterChips`                                                      | Eine Wahl, die eine Liste eingrenzt, aus beliebig vielen; die Reihe bricht um. `tone` (`warn`, `bad`) tönt einen Chip, der einen Zustand filtert; `icon` mit `sourceKind` gibt einem Filter nach Art deren Zeichen und einen sanften Grund in ihrer Farbe; der Rand im selben Ton hebt jeden Chip mit mindestens 3:1 vom Grund ab |
| Uhrzeitfeld                 | `PlainTimeInput`                                                   | Uhrzeit als Maske: Ziffern tippen, die Doppelpunkte kommen von selbst                                                                                                                                                                                                                                                             |
| Schlagwortfeld              | `TagInput`                                                         | Schlagworte als Marken; Komma oder Eingabetaste schließt eines ab                                                                                                                                                                                                                                                                 |
| Regler                      | `Slider`                                                           | Ein Wert auf einer Strecke, mit Zeiger oder Pfeiltasten: Zoom, Stelle, Lautstärke                                                                                                                                                                                                                                                 |
| Uhrstand eines Geräts       | `DeviceClockStatus`                                                | „Referenzuhr“, „geht 2:47 vor · 1 Anker“; im Material und im Kopf jeder Spur                                                                                                                                                                                                                                                      |
| Fortschritt                 | `Progress`                                                         | Schmaler Balken: wie weit etwas ist, das dauert; ohne Wert „läuft“                                                                                                                                                                                                                                                                |
| Prüfen der Originale        | `FileCheckRunHeadline`                                             | Satz, was Feldspur beim Prüfen oder Suchen gerade tut; Seite „Originaldateien“, Material                                                                                                                                                                                                                                          |
| Aufklappen                  | `Disclosure`                                                       | Zeile, die Seltenes aufklappt; am Ende in wenigen Worten, wie es drinnen steht                                                                                                                                                                                                                                                    |
| Lupe                        | `Magnifier`                                                        | Runde Linse über einem Bild, Canvas oder Video: zeigt die Stelle unter dem Zeiger doppelt so groß                                                                                                                                                                                                                                 |
| Bild auf einem Canvas       | `usePaintedCanvas`                                                 | Zeichnet ein `<canvas>` und zeichnet es neu, wenn das Fenster hell oder dunkel wird (Wellenformen)                                                                                                                                                                                                                                |
| Ansagestelle                | `announce`                                                         | Sagt Screenreadern, was sich geändert hat, ohne den Fokus zu bewegen                                                                                                                                                                                                                                                              |

`Magnifier` liegt als letztes Kind in dem Element, das das gezeigte Bild genau bedeckt (positioniert), und folgt dem
Zeiger darüber selbst, ohne React neu zu zeichnen. Sie erscheint sofort dort, wo der Zeiger beim Einschalten schon
steht (`lightbox/lastPointerClientPoint.ts` führt seine Lage ab dem Laden mit), verschwindet, wenn er das Bild verlässt, und kommt
beim Wiedereintritt an der neuen Stelle zurück. Ohne Zeiger über dem Bild gibt es keine Linse, außer die Tastatur steht
an einer Stelle des Bildes (`keyboardPoint`, etwa ein Rahmen, dessen Fähnchen den Tastaturfokus zeigt): Dann steht sie
dort, bis der Zeiger über das Bild fährt. Wer zuletzt bewegt wurde, Zeiger oder Tastatur, hat die Linse. Sie kopiert aus dem Element, das `getMagnifiedElement` liefert (`<img>`,
`<canvas>`, `<video>`), auch gedreht (`rotationDegrees`). Genutzt in der Aufgabe „Tagebuch“ und in der `Lightbox`
(Fotos und Bild-Scans, „Groß ansehen“ in der Seitenleiste einer Datei).

`Placeholder` steht für einen Bereich, der nicht gebaut ist: Titel und ein Satz, wofür er da ist.

## Regeln

- **Rolle, Name, Fokus und Tastatur trägt der Baustein selbst.** Grundlage ist HTML: `<button>`, `<input>`,
  `<dialog>`, `popover`. Wer einen Baustein benutzt, muss für die Barrierefreiheit nichts dazutun außer dem Namen.
- **Zuerst die Plattform.** Vor jedem Baustein Modern Web Guidance befragen (`AGENTS.md`). Electron 45 bringt
  Chromium 156 mit: `popover` (auch `hint`), `interestfor`, Anker-Positionierung, `<dialog closedby>`,
  `command`/`commandfor`, `ariaNotify`, `@starting-style` und Übergänge in die oberste Ebene sind da. Es fehlen
  `focusgroup` und das Attribut `switch`; dort steht die Tastatur bzw. das Aussehen im Baustein. Radix ist nicht
  eingebunden.
- **Farbe nie allein.** Ein Zustand hat neben der Farbe ein Wort, ein Zeichen oder eine Form.
- **Farben nur aus Variablen** (`styles/tokens.css`, `DESIGN.md`; Regel `feldspur/no-raw-color`).
- **Bewegung nur aus Variablen** (Regel `feldspur/no-raw-motion`): `--motion-fast` (Überfahren, Drücken),
  `--motion` (Menü, Tooltip, Hinweis), `--motion-slow` (Dialog), `--motion-settle` („setzt sich“), dazu die Kurven
  `--ease-out` und `--ease-in-out`. Wünscht das System weniger
  Bewegung, stehen alle Dauern in `styles/tokens.css` auf null: an dieser einen Stelle für alle Bausteine.
- **Aussehen als CSS Module.** Neben `Name.tsx` liegt `Name.module.css` in `@layer ui`, mit semantisch benannten
  Klassen und Werten aus `styles/tokens.css`; Regeln und Beispiel in `styles/README.md`. Was ein Aufrufer als `className` mitgibt, landet am äußersten Element.
- **Varianten als benannte Werte, nicht als Schalter:** `variant="primary"`, `tone="warn"`, nicht `isPrimary`. Für
  einen anderen Aufbau gibt es einen eigenen Baustein (`IconButton` neben `Button`).
- **Jeder Baustein steht in der Zustandsgalerie** (`gallery/ui/ui-*.tsx`), in allen Zuständen, die er kennt.

## Knopf und Befehl

Knöpfe für eine Handlung, die auch eine Taste hat, nehmen den Befehl: `<CommandButton command={…} />`. Name, Taste
und „gilt gerade“ kommen dann aus `commands`, Knopf und Taste rufen dasselbe. Die Taste steht im Tooltip,
mit `showsKeys` auf dem Knopf selbst. `Button` mit `onClick` ist für
Handlungen ohne Befehl (Dialog schließen, Datei wählen).

## Tooltip

Nur für das, was man verpassen darf. Der Tooltip hängt mit `interestfor` am Bedienelement und ist ein
`popover="hint"`; Verzögerung, Esc, Überfahren des Tooltips und die Lage am Bedienelement übernimmt der Browser.
Wiederholt er nur den Namen (Knopf mit Zeichen allein), bleibt er für Screenreader verborgen. Sagt er mehr
(`describes`), ist er die Beschreibung des Bedienelements.

`interestfor` kennt die Plattform nur an Knöpfen und Links. An einem Feld oder einem Stück Text zeigt
`useFieldTooltipHandlers(tooltipId)` denselben `Tooltip`: beim Überfahren nach derselben Wartezeit und wenn die Tastatur
den Fokus bringt; er geht mit dem Zeiger, dem Fokus und dem ersten getippten Zeichen.

Verdeckte ein Tooltip unter seinem Element, was man gerade braucht, steht er mit `side="above"` darüber (die Marke am
Streifen des großen Videos). Öffnet ihn ein Skript in einem Dialog, bekommt er dazu `leavesEscapeToDialog`: Sonst nähme
er dem Dialog das erste Esc.

Ein natives `title` nimmt die App nicht: Es zeigt sich der Tastatur nie und sieht auf jedem System anders aus. Für
gekürzte Namen, Marken und die Zeilen langer Listen gibt es einen einzigen Tooltip im Fenster (`SharedTooltip`, einmal an
der Wurzel). Das Element trägt nur seine Worte (`{...getSharedTooltipProps(text)}`), auch bei tausend Zeilen kostet das
kein eigenes Element. `getCutTextTooltipProps(text)` zeigt ihn nur, solange der Text wirklich gekürzt ist;
`MiddleTruncatedText` bringt das schon mit. Steht ein solcher Text in einem Element mit eigenem Tooltip (der Name ohne
Endung in der Zeile einer Aufnahme), gilt der des Elements darum. Erreicht die Tastatur einen Knopf oder Link, zeigt sich der Tooltip des Texts
darin. Steht der Name für sich, ohne Bedienelement darum, macht `isReachableByKeyboard` ihn erreichbar, solange er
gekürzt ist. Der gemeinsame Tooltip ist nur fürs Auge: Was ein Screenreader hören soll, steht im Namen des Elements oder
in `aria-description`.

## Dialog, Menü, Meldung

Alle drei liegen in der obersten Ebene des Browsers und brauchen keinen `z-index`.

- **`Dialog`** ist ein `<dialog>`, geöffnet mit `showModal()`: Seite dahinter gesperrt, Fokus bleibt drin, Esc
  schließt, der Fokus kehrt zurück. Das alles macht der Browser. Wer ihn benutzt, hält `open` und setzt es in
  `onClose` auf falsch. Wohin der Fokus beim Öffnen geht, sagt der Inhalt mit `data-autofocus`: im Formular das erste
  Feld, bei einer Rückfrage, die etwas löscht, die sichere Antwort. Ohne Markierung beginnt der Fokus an der
  Überschrift, nicht am Kreuz: Dessen Tooltip „Schließen“ stünde sonst gleich offen da. `dismiss="none"` für einen Schritt, der
  beantwortet werden muss. `className` landet am `<dialog>`: die Klasse, die nach der Datei des Aufrufers heißt
  (`styles/README.md`). Die Knöpfe (`actions`) stehen in einem Fuß mit eigener Fläche und Linie, bei jedem Dialog
  gleich; `explanationLink` setzt dort etwas an den Anfang, das kein Knopf des Schritts ist (ein Link zu einer Erklärung).
- **`Dialog` mit `isTextOnly`** für Inhalt ohne Bedienelement (Blatt „Alle Tasten“): der rollende Teil nimmt den
  Fokus, damit die Tastatur ihn rollen kann (axe `scrollable-region-focusable`).
- **`Dialog` mit `bare`** ist für einen Dialog, der ein einziges Bedienelement ist (die Suche): keine sichtbare
  Überschrift, kein Kreuz, kein Innenabstand, oben im Fenster. `title` benennt ihn weiterhin.
- **`Lightbox`** ist ein modaler `<dialog>` (`closedby="any"`), der das Fenster füllt, für ein Bild oder
  Video in groß („Groß ansehen“, Zeichen `enlarge`). `className` setzt wie beim `Dialog` die Klasse des Aufrufers an den
  `<dialog>` selbst (`fileLightbox` in `session`). Der Grund ist in beiden Farbschemata dunkel: `data-picture-stage`
  setzt die Farbtoken für alles darin um (`styles/tokens.css`), sodass Knöpfe, Tasten und Menüs ohne eigenes CSS
  passen. `useIsPictureStageShown()` sagt der übrigen App, ob gerade eine offen ist (`shell` gibt dem Fenster dann den Grund der Bühne). Oben steht die Kopfzeile (`sourceKindIcon`, `title`, `facts`, rechts „Lupe“, `headerAction` des Aufrufers und das Kreuz), darunter nur bei Bedarf `message` (Meldungen der App warten, solange ein Dialog offen ist), unten der `footer` des
  Aufrufers; `LightboxKeyHints` ist die Zeile der Tasten darin, `LightboxTrouble` der Satz an der Stelle eines Bilds,
  das sich nicht zeigen lässt. Mit `isRetrying` bleibt er beim erneuten Laden stehen, bis es gelungen ist; das Bild
  lädt so lange unsichtbar dahinter (als nächstes Element auf der Bühne). Solange die Lupe an ist, beendet Esc zuerst die Lupe und schließt erst beim zweiten Mal. Wer ihn benutzt, hält `open` und `onClose` wie beim `Dialog`; der
  Inhalt (`children`) wird nur gezeichnet, solange er offen ist. Mit `isMagnifiable` (ein einzelnes `<img>`
  oder `<canvas role="img">` als Inhalt) steht im Kopf „Lupe“ (Taste L, nach Lage; der Knopf nennt, was die Tastatur der Person dort druckt): Die Lightbox zieht das Bild dann auf die größte Fläche in seinen
  Proportionen und legt den `Magnifier` darüber; die Linse steht am Zeiger, und ist er nicht über dem Bild, gibt es keine. Die Taste hört die
  Lightbox selbst, denn solange ein Dialog offen ist, warten die Tasten der Befehle (`commands/binding.ts`). Die Befehle,
  die abspielen und springen, gibt der Raum als `commandsInLightbox` mit; ihre Tasten gelten dann auch hier. Lässt sich
  das Bild nicht zeigen (`isMagnifierResting`), verschwindet die Linse, und „Lupe“ ruht an ihrem Platz. Geht das Element, das den Fokus hat („Erneut laden“), bekommt ihn die
  Überschrift.
- **`ExplanationPopover`** ist ein `popover="auto"` gleich neben dem Link, den es erklärt: Überschrift, Kreuz, Text.
  Der Link öffnet es mit `getInvokerProps(id, "toggle-popover")`; auf der Seite verschiebt sich nichts. Esc, ein Klick
  daneben und der Link selbst schließen es. Es geht auch in einem Dialog.
- **`MenuButton`** öffnet ein `popover="auto"` über `commandfor`; Lage am Knopf und Ausweichen am Fensterrand macht
  die Anker-Positionierung. Die Pfeiltasten stehen im Baustein, bis `focusgroup` in Electron ankommt. Einträge für
  Befehle nehmen `CommandMenuItem`. Keine Untermenüs. `detail` zeigt am rechten Rand, was gerade gilt („TB“).
  `isDestructive` färbt einen Eintrag, der etwas entfernt. `note` am `MenuButton` ist ein Satz unter den Einträgen, der
  vor der Wahl sagt, was einer davon bedeutet („Löschen nimmt den Einsatz aus dem Projekt. …“).
- **`showToast({ text, action })`** zeigt eine Meldung, `ToastRegion` (einmal, am Ende der App) zeichnet sie. Nur
  für das, was man verpassen darf: Die Meldung geht nach acht Sekunden, außer Zeiger oder Fokus ruhen auf ihr. Was
  jemand zum Weitermachen braucht, ist ein `Note` in der Seite. Die Handlung in der Meldung muss es auch anderswo
  geben („Rückgängig“ hat Taste und Menüeintrag). Solange ein Dialog offen ist, warten Meldungen.
  Mit `secondary` bekommt eine Meldung einen zweiten, nachrangigen Knopf („Zeigen“).
  Vor dem Satz steht ein Zeichen, das sagt, was die Meldung ist (`tone`): `good` (Vorgabe, Haken) für Getanes, `bad`
  (Warnzeichen) für Fehlgeschlagenes, `info` für einen Hinweis. Die Meldungen stehen oben mittig über dem Element, das
  `anchor-name: --toast-place` trägt (der Hauptbereich des Rahmens, unter dem Kopf), ohne ein solches oben im Fenster.
  Mit `lead` beginnt sie mit einem fett gesetzten Satz, was geschah; `text` sagt dann, was daraus folgte.
  `focusToasts()` setzt den Fokus auf den Knopf der neuesten Meldung und sagt, ob es eine gab; `shell` hängt daran
  die Taste, die in die Meldungen springt.

## Tabelle, Liste, Griff

- **`Table`**: Zahlen und Zeiten stehen mit `data-align="end"` rechts. Die gewählte Zeile trägt
  `aria-current="true"`; was sie wählt, ist ein Knopf oder Link in der Zeile, nicht die Zeile selbst. Mit `maxHeight`
  rollt die Tabelle in sich, der Kopf bleibt stehen, und sie ist ein benannter Bereich, den die Tastatur erreicht.
  Mit `stacksWhereNarrow` wird unter 40rem Platz jede Zeile ein Block, statt dass die Tabelle seitlich rollt.
  `data-stacked="line"` gibt einer Zelle dort eine eigene Zeile, `data-stacked="rest"` den Rest der Zeile, und
  `data-column-label` sagt, was sonst der Tabellenkopf sagt, ohne Doppelpunkt. `hasCenteredRows` stellt die Zellen in die
  Mitte ihrer Zeile, für Inhalte ungleicher Höhe. Tabelle, Zeilen und Zellen bleiben für Screenreader, was
  sie sind.
- **`ScrollList`** blendet die Unterkante mit einer Maske aus, die der Rollstand der Liste selbst steuert (reines
  CSS). Passt alles hinein, gibt es keine Blende.
- **`Resizer`** ist ein `separator` mit Wert. Die Breite hält und merkt sich, wer die Leisten anordnet (`shell`).
- **`useSettle(ref, wert)`** lässt das Element hinter `ref` sich setzen, sobald sich `wert` ändert, nicht beim ersten
  Erscheinen und nicht, wenn `wert` zu `null` wird. Den `ref` macht der Aufrufer mit `useRef`, so kann er ihn auch
  sonst nutzen (die Zeile der Uhrentabelle gibt darüber den Fokus weiter). `useSettle(ref, wert, true)` setzt sie auch
  beim Erscheinen (die Zeile einer eben abgeglichenen Uhr, wenn die Uhrentabelle nach dem Anhören zurückkommt). Wer
  weniger Bewegung wünscht, sieht davon nichts; das Wort daneben („Gespeichert“) sagt dasselbe.

## Felder

`Field` verbindet Beschriftung, Hilfe und Fehler mit dem Eingabeelement darin (`for`, `aria-describedby`,
`aria-invalid`); die Eingabeelemente holen sich das selbst, niemand reicht Kennungen durch. Der Fehler steht als
Satz unter dem Feld und erscheint erst, wenn die Eingabe abgeschlossen ist, nicht bei jedem Tastendruck. Ohne
`Field` braucht ein Eingabeelement ein `aria-label`.

`FieldGroup` ist dasselbe für mehrere Eingabeelemente unter einer Beschriftung (die Personen eines Datensatzes):
gleiche Spalten wie `Field`, für Screenreader eine Gruppe mit Namen. Jedes Eingabeelement darin bekommt ein eigenes
`aria-label`.

`Select` ist das Auswahlfeld des Browsers mit `appearance: base-select`: Tastatur, Suche durch Tippen und Lage der
Liste bleiben beim Browser, nur das Aussehen kommt von hier.

`PlainTimeInput` springt nach der letzten Ziffer bewusst nicht ins nächste Feld (WCAG 3.2.2). ↑ und ↓ zählen eine
Minute, mit Umschalt zehn. Die Maske selbst steht in `apps/desktop/src/shared/plain-time-string.ts` und ist ohne Oberfläche geprüft. Dort steht auch,
ob das Getippte schon eine vollständige Uhrzeit ist, wie der Hauptprozess sie liest (`isCompletePlainTimeString`,
`parseCompletePlainTimeString`).

## Ansagen

Was sich ändert, ohne dass der Fokus dort ist („gespeichert“, „Schlagwort entfernt“), sagt `announce(text)` an.
Dringendes mit `announce(text, "high")`. Es gibt nur diese eine Stelle; eigene Live-Regionen in Räumen sind nicht
vorgesehen. Dahinter steht `document.ariaNotify`, wo es fehlt, eine verborgene Live-Region.

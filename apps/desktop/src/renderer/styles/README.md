# styles

Wie die Oberfläche aussieht: die Werte des Designs als Variablen, der Grund, auf dem alles steht, und die Regeln, nach
denen Bausteine und Seiten ihr eigenes CSS schreiben.

Die ganze Oberfläche schreibt ihr Aussehen in CSS Modules; Tailwind ist seit Stufe 2.5 des Redesigns nicht mehr
eingebunden.

| Datei           | Inhalt                                                                                                                                                                                                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `../styles.css` | Einstieg: Reihenfolge der Ebenen, Importe. Wird in `main.tsx` als Erstes eingebunden.                                                                                                                                                                                                            |
| `tokens.css`    | Alle Variablen: Farben (hell und dunkel), Schrift, Rundung, Abstände, Maße, Tiefe, Bewegung. Die ausgegebene HTML-Datei trägt eine Kopie (`packages/media/src/viewer/tokens.css`); nach jeder Änderung hier dorthin kopieren, ein Test (`packages/media/test/viewer.test.ts`) hält beide gleich. |
| `functions.css` | `--axis-place()` und `--axis-stretch()`: wo ein Anteil der Zeitachse liegt, auch wenn nur ein Teil von ihr ausgelegt ist.                                                                                                                                                                        |
| `reset.css`     | Nimmt weg, was der Browser von sich aus zeichnet.                                                                                                                                                                                                                                                |
| `base.css`      | Grundschrift, Überschriften, Markierung, Fokusring.                                                                                                                                                                                                                                              |

## Ebenen

`@layer reset, base, ui, app;`

Wer gewinnt, entscheidet die Ebene, nicht die Spezifität und nicht die Reihenfolge der Dateien: Eine Seite (`app`)
ändert einen Baustein (`ui`), ohne ihren Selektor aufzublasen. Die Reihenfolge gilt nur, wenn `styles.css` vor jedem CSS Module
geladen ist; deshalb steht sein Import in `main.tsx` und `gallery/main.tsx` ganz oben (ein Test prüft das).

## Ein CSS Module schreiben

Neben `Name.tsx` liegt `Name.module.css`. Nur `Name.tsx` bindet es ein: `import styles from "./Name.module.css"`.

```css
/* HitList.module.css */
@layer app {
  .hitList {
    /* Measures only this block knows, named at the top of its rule. */
    --mark-size: 18px;

    display: grid;
    gap: var(--space-2);

    & .row {
      border-radius: var(--radius-row);
      min-block-size: var(--mark-size);

      &[aria-selected="true"] {
        background-color: var(--accent-soft);
      }
    }

    @container (inline-size < 30rem) {
      gap: var(--space-1);
    }
  }
}
```

- **Die Datei ist der Block.** Die äußerste Klasse heißt wie der Baustein, klein geschrieben (`.hitList`), nicht
  `.root`. Teile heißen nach ihrer Rolle (`.row`, `.label`) und tragen kein Präfix.
- **camelCase**, damit im Code `styles.hitList` steht.
- **Eine Klasse je Element, dazu höchstens ihre Variante.** Eine Variante ist ein Wert aus einer Tabelle der
  Komponente (`variant`, `tone`, `size`, `layout`, `align`), und die Tabelle führt als Wert die Klasse:
  `primary: styles.primary`, `sm: styles.small`, für die gewöhnliche Variante `undefined`. Die Komponente setzt sie
  mit `cx(styles.button, VARIANTS[variant])`, das Module schreibt sie in die Hauptklasse geschachtelt (`&.primary`).
  Zustände bleiben Attribute: `aria-current`, `aria-pressed`, `:disabled`, `[data-open]`. So hat das, was
  Hilfstechnik hört, und das, was das Auge sieht, eine Quelle. (Zuri, #328)
- **Zustände im JSX ohne `=""`.** Ein Zustand, der an oder aus ist, steht als `data-dense={props.dense || undefined}`
  am Element: Das Attribut ist da oder fehlt, CSS fragt `[data-dense]`. (Ohne `|| undefined` schriebe React bei
  `false` den Text `"false"`, und `[data-dense]` träfe trotzdem.) Ein Zustand, der immer gilt, steht nackt
  (`data-visually-hidden`). Hat ein Zustand mehr als zwei Werte, trägt das Attribut den Wert (`data-copy="failed"`).
- **Alles in seiner Ebene:** `@layer ui` für Bausteine in `ui`, `@layer app` für alles andere.
- **Werte kommen aus `tokens.css`.** Farben, Schriftgrößen, Rundungen, Dauern und Kurven stehen nirgends sonst
  ausgeschrieben. Abstände nehmen das Raster (`--space-*`). Fehlt ein Wert, den das Design festlegt, kommt er als
  neue Variable nach `tokens.css`.
- **Jedes Maß hat einen Namen.** Ein Maß, das nur dieser Baustein kennt (die Größe eines Häkchens, die Breite einer
  Spalte), wird keine globale Variable, aber auch keine nackte Zahl: Es steht als Variable oben in der Hauptklasse
  (`--mark-size: 18px;`) und wird darunter mit `var(--mark-size)` benutzt. So sieht man, wofür die Zahl steht und welche Maße
  zusammengehören. Ausgeschrieben bleiben nur `0`, das ganze Fenster (`100vw`) und `em`, die mit der Schrift
  wachsen. Auch ein Pixel hat einen Namen: eine Linie ist `var(--hairline)`, jeder andere sagt, wofür er da ist
  (`--press-shift: 1px` für den gedrückten Knopf).
  Der Name nennt Sache und Maß (`--mark-size`, `--row-height`, `--kind-color`, `--start-axis-fraction`), nie ein
  Wort allein (`--at`, `--mark`, `--kind`): ein einzelnes Wort sagt weder, wovon es spricht, noch ob es eine Länge,
  eine Farbe oder ein Anteil ist, und es verdeckt leicht ein Token gleichen Namens (`--line`, `--measure`). Nennt
  die Variable nur die Eigenschaft, die sie in derselben Regel setzt (`--width` für `inline-size`, `--max-height`),
  sagt die Regel den Rest.
- **Gerechnet wird nur mit Namen.** In `calc()`, `clamp()`, `min()` und `max()` steht keine nackte Länge, auch
  nicht in einer Variablen, die rechnet. So sieht man an jeder Rechnung, woraus sie besteht.
- **Inline-Stile setzen nur Variablen.** Was erst zur Laufzeit feststeht (eine Lage in Prozent, eine Breite aus den
  Einstellungen), gibt der Code mit `style={toCSSVars({ width: props.width })}` (`ui/cssVars.ts`) als `--width` weiter.
  Das Module legt einen Vorgabewert fest und benutzt die Variable (`--width: auto; inline-size: var(--width);`); fehlt
  der Wert, bleibt die Vorgabe. Eigenschaften wie `left` oder `maxHeight` stehen nie im `style`.
- **Das Element sagt, was es ist.** Eine Gruppe von Feldern ist ein `<fieldset>` mit `<legend>`, nicht
  `div[role=group]`; ein `div` bleibt für reines Layout.
- **Modernes CSS zuerst.** Die Umgebung ist Electron, es gibt keine Rückfalllösungen: Nesting, `@layer`, Container
  Queries, `light-dark()`, `color-mix()`, relative Farben, `:has()`, `@scope`, Anker-Positionierung, `popover`,
  `@starting-style`. Logische Eigenschaften (`inline-size`, `padding-inline`) statt `width` und `padding-left`.
- **Fremder Text sprengt keine Spalte.** Eine Grid-Spalte, in die beliebiger Inhalt kommt (ein Formular, eine
  Fehlermeldung), ist `minmax(0, 1fr)`, nicht die stillschweigende `auto`-Spalte, die so breit wird wie ihr längstes
  Wort. Text, der Pfade oder Adressen enthalten kann, bricht mit `overflow-wrap: anywhere`; `break-word` bricht zwar
  auch, zählt das Wort aber für die kleinste Breite ganz mit.
- **Keine Hilfsklassen.** Kein `.flex`, kein `.mt2`. Wiederkehrendes Layout wird ein Baustein in `ui`.
- **Nur für Screenreader:** `data-visually-hidden` an einem beliebigen Element (Regel in `base.css`). Das ist die
  eine Regel, die keinem Baustein gehört.
- **Ein Aussehen, zwei Bausteine:** Teilen sich Bausteine in `ui` einen Rahmen, exportiert der eine die Klasse als
  benannte Konstante (`FIELD_FRAME` aus `Input.tsx`), statt die Regeln zu kopieren. Der zweite setzt in seinem Module
  nur, was der Rahmen offen lässt, damit die Reihenfolge der Dateien nichts entscheidet.
- **Kommentare wie im übrigen Code:** englisch, und sie sagen, warum eine Regel so ist, wenn man es nicht sieht.
- **Ein Kommentar im Block gilt nur der einen Eigenschaft direkt darunter.** Beim Sortieren wandert er mit ihr, andere
  Eigenschaften rücken nach. Was zwei Eigenschaften erklärt, bekommt zwei Kommentare. Könnte man ihn auch auf die
  nächste Zeile beziehen, nennt er seine Eigenschaft zuerst (``/* `content-visibility`: … */``).

Gibt ein Aufrufer einem Baustein eine Klasse mit (`className={styles.way}`), landet sie am äußersten Element. Sie
steht in `@layer app` und gewinnt damit gegen den Baustein.

**Ist das äußerste Element ein Baustein** (`Sheet`, `FieldGroup`), trägt das äußerste Element, das die Datei
selbst gestaltet, die Klasse mit ihrem Namen.

**Ein `Dialog` trägt die Klasse selbst** (`<Dialog className={styles.deviceDate}>`), kein Element in ihm. Seinen Inhalt
ordnet der Dialog schon untereinander an; `--content-gap` in der Klasse der Datei stellt den Abstand ein. Ein Formular
darin braucht keine eigene Klasse (`.deviceDate { & form { … } }`). Nur wenn der Inhalt ein eigenes Element braucht,
etwa für einen Handler, heißt es `dialogContent`. Prüft `feldspur/css-module-classes`.

## Was geprüft wird

- **Stylelint** (`vp run lint:css`, Teil von `vp run check`; `stylelint.config.mjs`): keine ausgeschriebenen Farben,
  Schriftgrößen, Rundungen und Dauern außerhalb von `tokens.css`; Klassen in camelCase; dazu vier eigene Regeln
  (`scripts/lint/stylelint-feldspur.mjs`): `feldspur/known-tokens` (jede `var(--name)` gibt es in `tokens.css` oder
  in der Datei selbst), `feldspur/module-shape` (Ebene, Hauptklasse, kein Präfix, zwei Klassen nur als
  geschachtelte Variante `&.primary`), `feldspur/named-lengths` (keine nackten Längen außer `0`, `100vw`/`100vh` und `em`; in Rechnungen gar keine)
  und `feldspur/empty-lines` (eine Leerzeile zwischen Variablen und Eigenschaften, keine unter den Eigenschaften).
  Die Reihenfolge im Block ist fest: Variablen, Eigenschaften, geschachtelte Selektoren. Die Eigenschaften sortiert
  `stylelint-order` nach Recess (erst `display` und Lage, dann Maße, Schrift und Farben, `user-select` weit hinten).
  Niemand sortiert von Hand, das macht `vp run fix`.
- **Oxlint** (`feldspur/css-module-classes`): Jede Klasse, die der Code nennt, gibt es im Module, und jede Klasse im
  Module wird benutzt. Ein Tippfehler in `styles.hitList` fällt damit beim Prüfen auf, nicht erst am Bildschirm.
  Eine ausgeschriebene Klasse (`className="flex"`) meldet die Regel ebenfalls.
  `feldspur/data-flags` meldet `data-x=""` und `data-x={… ? "" : undefined}`.
- **Zustandsgalerie:** `FELDSPUR_GALLERY_SHOTS=<Ordner> vp run gallery` legt von jedem Zustand ein Bild ab. Wer
  einen Baustein umzieht, vergleicht vorher und nachher. Dialoge unterscheiden sich von Lauf zu Lauf (Übergang),
  alles andere muss gleich sein oder im PR als gewollte Änderung gezeigt werden.

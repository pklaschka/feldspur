# commands

Befehlsregister: Jede Handlung der Oberfläche wird einmal als Befehl angemeldet, mit Name, Taste und dem Bereich,
in dem sie gilt. Daraus speisen sich Knopf und Tooltip, die Tastatur, das Blatt „Alle Tasten“, das
Anwendungsmenü und später das gedruckte Spickblatt. Bindet nur `i18n` ein.

## Anmelden und anhängen

Anmeldung und Handlung sind getrennt. Die Anmeldung ist eine feste Liste je Modul (`commands.ts` im Modul) und
braucht kein React:

```ts
export const TIMELINE_COMMANDS = defineCommands("rooms/timeline", {
  zoomIn: { label: msg`Vergrößern`, keys: ["+"] },
});
```

Was der Befehl tut, legt die Komponente fest, solange sie offen ist, weil nur sie Daten und Mutationen kennt:
`useCommand(TIMELINE_COMMANDS.zoomIn, zoomIn)` hinterlegt die Funktion `zoomIn` beim Befehl, führt sie aber nicht
aus. Ausgeführt wird sie erst beim Auslösen: Die Taste (gebunden mit `bindKeys`) und der Knopf (`info.run` aus
`useCommandInfo`) rufen beide `runCommand`, und das ruft die zuletzt hinterlegte Funktion. Ist keine hinterlegt,
gilt der Befehl gerade nicht; seine Taste bleibt dann beim Browser, und der Knopf ist ausgegraut. Knöpfe rufen
deshalb immer `info.run`, nie die Funktion selbst. Ein vollständiges Beispiel steht an `useCommand`.

`shell/commands.ts` sammelt die Listen aller Module und bindet ihre Tasten einmal ans Fenster (`bindKeys`).

Die Befehle der Hilfe (`HELP_COMMANDS` in `help.ts`: Handbuch, Alle Tasten, Feldspur zitieren) stehen hier statt in
`shell`, weil jedes Modul sie auslösen darf: Ein Raum führt so ins Handbuch (Fuß der Zeichenerklärung), ohne den
Rahmen zu kennen. Was sie tun, hängt der Rahmen an (`shell/Help.tsx`).

## Tasten und Tastaturlayouts

Kürzel müssen auf jedem Layout gehen (Umsetzungsplan, Abschnitt „Befehle“). Deshalb sagt jede Taste, wie sie
gemeint ist:

- **als Zeichen** (`Mod+Z`): der Buchstabe, wo immer er liegt. Auf Layouts ohne lateinische Buchstaben gilt die
  Lage der US-Belegung. „Rückgängig“ liegt so auf Deutsch wie auf US auf dem Z.
- **als Zeichen `+`, `-`, `=`, `?`**, nur ohne weitere Taste: das getippte Zeichen, ob mit Umschalt, an anderer Stelle
  (auf Deutsch liegt `+` neben dem Ü, `?` auf Umschalt ß) oder auf dem Ziffernblock. Tippt eine Belegung das Zeichen
  auf einer Zifferntaste, gewinnt das Zeichen (`isDigitKeyOverriddenByTypedCharacter`): Auf AZERTY liegt `-` auf der
  Taste 6 und verkleinert in der „Vorschau“, Umschalt und die Taste tippen `6` und lassen nur Spur 6 hören. So halten
  es auch Firefox und TanStack Hotkeys mit Strg.
- **als Lage** (`Mod+[Digit1]`, benannt nach `KeyboardEvent.code`): die Taste an dieser Stelle. Pflicht für
  Ziffern und alle anderen Satzzeichen, weil sie je nach Layout hinter Umschalt oder AltGr liegen.

`unshownKeys` sind weitere Tasten eines Befehls, die gelten, aber nirgends genannt werden: `=` vergrößert wie `+`, weil
auf US-Tastaturen beide auf derselben Taste liegen.

`defineCommands` lehnt beim Laden ab, was dagegen verstößt oder im selben Bereich doppelt belegt ist. Zwei Räume
gelten nie zugleich und dürfen dieselbe Taste belegen (Esc in „Material“ und „Zeitachse“); die Bindung lässt das zu
(`conflictBehavior: "allow"` in `binding.ts`), und es läuft nur der Befehl, dessen Handlung gerade hinterlegt ist. Der Test
`apps/desktop/test/commands-layouts.test.ts` spielt alle angemeldeten Befehle gegen acht Layouts auf drei Systemen
durch und schlägt fehl, wenn einer unerreichbar ist oder zwei auf derselben Taste liegen.

Ein Teil eines Raums, der nicht immer gilt, meldet seine Befehle in einem eigenen Bereich an (`rooms/timeline/diary`
für die Aufgabe „Tagebuch“, `rooms/transcription/lineEdit`). So darf er eine Taste des Raums anders belegen (`+` und
`−` zoomen in „Tagebuch“ die Scanseite, sonst die Zeitachse); wer die Handlungen anhängt, sorgt dafür, dass nur eine
von beiden gilt. `findConflicts` meldet jede solche Doppelbelegung zwischen einem Raum und seinen Teilen; die gewollten
Paare stehen mit Grund in `INTENDED_KEY_SHARINGS` (`shell/commands.ts`).

## Blatt „Alle Tasten“

Das Blatt (`shell/KeySheet.tsx`) liest die angemeldeten Befehle. Was ein Modul darüber hinaus sagt, hat seine Form in
`sheet.ts`: Zeilen, die mehrere Befehle zusammenfassen (`KeySheetRow`, etwa „← → 1 s zurück, vor“), und Teile mit
eigenem Bereich und eigener Überschrift (`KeySheetSectionInput`, die Aufgaben der Zeitachse). Ein Raum gibt beides in
`RoomEntry.keySheet` an (`RoomKeySheetInput`), dazu einen Hinweis (`hint`) auf das, was keine Zeile von Befehlen ist;
ohne Angabe bekommt jeder Befehl seines Bereichs eine eigene Zeile.

Angezeigt wird, was auf der Tastatur der Person steht (`formatKeyLabel`): Namen wie „Strg“ in der Sprache der
Oberfläche, das Zeichen aus dem Layout des Systems.

## Wo Tasten nicht gelten

Eine Taste gehört zuerst dem Bedienelement, in dem der Fokus steht: Getipptes und Enter dem Textfeld (außer bei
Befehlen mit `inInputs`), Leertaste und Enter dem Knopf, die Pfeiltasten dem Menü, der Liste oder den Reitern (das
erledigt TanStack Hotkeys mit `ignoreInputs`). Solange ein Dialog offen ist oder ein Menü den Fokus hat, warten die
Tasten aller Befehle ganz (`binding.ts`): die Seite dahinter ist nicht erreichbar. Knöpfe und das Anwendungsmenü
rufen den Befehl weiter direkt.

Hinter einem offenen Popover (Zeichenerklärung, Liste „Offen“) warten die Befehle der Räume, nicht die für überall. Ein
Befehl, der gerade zu einem Popover gehört (Entf an der Karte eines Ankers), setzt `appliesOverPopover`. Ein
`popover="hint"` hält nichts auf.

Ein bloßes Enter löst einen Befehl nur aus, solange der Fokus auf der Seite selbst liegt: Wer einen Schalter oder Regler
im Fokus hat, meint nicht den Befehl, der gerade gilt.

Was sich selbst mit den Pfeiltasten bewegt, aber keine ARIA-Rolle hat, an der die Bibliothek das erkennt (die Kästen
auf den Spuren der Zeitachse, der Rahmen auf der Tagesleiste, der Griff einer Leiste, die rollende Scanseite), trägt `OWN_ARROW_KEYS_PROPS`. Solange der Fokus darin
steht, warten Befehle auf einer bloßen Pfeiltaste (auch mit Umschalt), so wie bei einem Regler.

Eine gehaltene Taste wiederholt einen Befehl, wie der Browser es tut. Ein Befehl, der etwas festhält und weitergeht
(„Festhalten und weiter“, Strg Enter in „Zu entscheiden“), setzt `ignoresKeyRepeat`: Er läuft je Druck einmal, bis alle
seine Tasten losgelassen sind.

## Esc

Esc gehört zuerst dem, was oben liegt (Dialog, Menü, Popover): Ein Druck schließt eine Sache. Ein Befehl
auf Esc („Auswahl aufheben“ im Material, „Seitenleiste schließen“ in der Zeitachse) hängt seine Handlung deshalb
mit `useEscapeCommand` statt `useCommand` an: Er läuft nur, wenn beim Herunterdrücken der Taste nichts offen war.
Bedeutet Esc zeitweise etwas anderes, während der Knopf des Befehls weiter gilt (Zeile in Arbeit: Esc ist „fertig“,
„Abspielen“ spielt), sagt das der letzte Parameter `isKeyTaken`.
Ein `popover="hint"`, das mehr ist als ein Tooltip (die größere Vorschau eines Fotos), trägt `OWN_ESCAPE_PROPS`: Esc
schließt erst die Vorschau.
Ein `popover="manual"` zählt nicht, denn Esc schließt ihn nicht (der Platz der Meldungen, `ToastRegion`). Auch ein
Tooltip zählt nicht: Ihn hat niemand geöffnet, er steht nach jedem Klick auf „Abspielen“ da. Derselbe Druck schließt
ihn und löst den Befehl aus.
Ein Feld, das Esc selbst als „Abbrechen“ versteht (Abweichung in der Uhrentabelle, „Uhrzeit eintragen“), fängt die
Taste vorher ab (`stopPropagation`), so dass kein Befehl sie hört.

## Dateien

- `define.ts`: Anmeldung, Regeln für Tasten, Überschneidungen
- `help.ts`: die Befehle der Hilfe, die jedes Modul auslösen darf
- `sheet.ts`: was ein Modul für das Blatt „Alle Tasten“ angibt (gemeinsame Zeilen, Teile mit Überschrift)
- `overlays.ts`: was offen liegt und Esc für sich nimmt; der Tooltip weicht
- `active.ts`: welche Befehle gerade gelten, ausführen
- `binding.ts`: Bindung ans Fenster und Beschriftung; die einzige Datei mit TanStack Hotkeys (feste Fassung,
  Vorabversion, hier austauschbar)
- `label.ts`: Tastennamen in der Sprache der Oberfläche
- `accelerator.ts`: dieselbe Taste in der Schreibweise des Anwendungsmenüs (`CmdOrCtrl+Shift+Z`)
- `useCommand.ts`: die Hooks für Komponenten (`useKeyLabels` nennt alle Tasten eines Befehls, `useKeyLabelParts` eine Taste ohne
  Befehl wie Tab; beide für „Alle Tasten“)
- `useEscapeCommand.ts`: Befehle auf Esc, die dem den Vortritt lassen, was oben liegt

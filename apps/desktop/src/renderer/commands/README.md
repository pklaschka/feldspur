# commands

Befehlsregister: Jede Handlung der Oberfläche wird einmal als Befehl angemeldet, mit Name, Taste und dem Bereich,
in dem sie gilt. Daraus speisen sich Knopf und Tooltip, die Tastatur, das Blatt „Alle Tasten“ und später das
Menü und das gedruckte Spickblatt. Bindet nur `i18n` ein.

## Anmelden und anhängen

Anmeldung und Handlung sind getrennt. Die Anmeldung ist eine feste Liste je Modul (`commands.ts` im Modul) und
braucht kein React:

```ts
export const TIMELINE_COMMANDS = defineCommands("rooms/timeline", {
  zoomIn: { label: msg`Vergrößern`, keys: ["Mod+[Equal]"] },
});
```

Die Handlung hängt die Komponente an, solange sie offen ist, weil nur sie Daten und Mutationen kennt:
`useCommand(TIMELINE_COMMANDS.zoomIn, () => …)`. Ein Befehl ohne angehängte Handlung gilt gerade nicht; seine
Taste bleibt dann beim Browser. Knöpfe lesen Name, Taste und Zustand mit `useCommandInfo(command)` und rufen
`run`, nie eine eigene Funktion.

`shell/commands.ts` sammelt die Listen aller Module und bindet ihre Tasten einmal ans Fenster (`bindKeys`).

## Tasten und Tastaturlayouts

Kürzel müssen auf jedem Layout gehen (Umsetzungsplan, Abschnitt „Befehle“). Deshalb sagt jede Taste, wie sie
gemeint ist:

- **als Zeichen** (`Mod+Z`): der Buchstabe, wo immer er liegt. Auf Layouts ohne lateinische Buchstaben gilt die
  Lage der US-Belegung. „Rückgängig“ liegt so auf Deutsch wie auf US auf dem Z.
- **als Lage** (`Mod+[Digit1]`, benannt nach `KeyboardEvent.code`): die Taste an dieser Stelle. Pflicht für
  Ziffern und Satzzeichen, weil sie je nach Layout hinter Umschalt oder AltGr liegen.

`defineCommands` lehnt beim Laden ab, was dagegen verstößt oder im selben Bereich doppelt belegt ist. Der Test
`apps/desktop/test/commands-layouts.test.ts` spielt alle angemeldeten Befehle gegen acht Layouts auf drei Systemen
durch und schlägt fehl, wenn einer unerreichbar ist oder zwei auf derselben Taste liegen.

Angezeigt wird, was auf der Tastatur der Person steht (`keyLabel`): Namen wie „Strg“ in der Sprache der
Oberfläche, das Zeichen aus dem Layout des Systems.

## Dateien

- `define.ts`: Anmeldung, Regeln für Tasten, Überschneidungen
- `active.ts`: welche Befehle gerade gelten, ausführen
- `binding.ts`: Bindung ans Fenster und Beschriftung; die einzige Datei mit TanStack Hotkeys (feste Fassung,
  Vorabversion, hier austauschbar)
- `label.ts`: Tastennamen in der Sprache der Oberfläche
- `useCommand.ts`: die Hooks für Komponenten

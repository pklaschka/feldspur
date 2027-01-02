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
Rahmen zu kennen. Was sie tun, hängt der Rahmen an (`shell/help/Help.tsx`).

## „Im Finder zeigen“ und „Ordner zeigen“

Was eine Datei im Dateimanager des Systems markiert, heißt überall gleich, je nach System „Im Finder zeigen“, „Im Explorer
zeigen“ oder „Im Dateimanager zeigen“ (`getShowInFolderLabel` in `showInFolderLabel.ts`). Nur der Befehl für die offene
Projektdatei heißt „Projektdatei im Finder zeigen“ (`getShowProjectInFolderLabel`), weil im Menü sonst nicht steht, welche
Datei gemeint ist. Zeigt ein Knopf mit Text dagegen einen ganzen Ordner (Sicherungen, Ausgabe), heißt er „Ordner zeigen“.
In einer Liste steht am Zeilenende derselbe Ordnerknopf, ob die Zeile eine Datei oder einen Ordner nennt
(`project/ShowPathInFolderButton.tsx`).

## Tasten und Tastaturlayouts

Kürzel müssen auf jedem Layout gehen (Umsetzungsplan, Abschnitt „Befehle“). Deshalb sagt jede Taste, wie sie
gemeint ist:

- **als Zeichen** (`Mod+Z`): der Buchstabe, wo immer er liegt. Auf Layouts ohne lateinische Buchstaben gilt die
  Lage der US-Belegung. „Rückgängig“ liegt so auf Deutsch wie auf US auf dem Z.
- **als Zeichen `+`, `-`, `=`, `?`**, nur ohne weitere Taste: das getippte Zeichen, ob mit Umschalt, an anderer Stelle
  (auf Deutsch liegt `+` neben dem Ü, `?` auf Umschalt ß) oder auf dem Ziffernblock. Tippt eine Belegung das Zeichen
  auf einer Zifferntaste, gewinnt das Zeichen (`isKeyBlockedByTypedCharacter`): Auf AZERTY liegt `-` auf der
  Taste 6 und verkleinert in der „Vorschau“, Umschalt und die Taste tippen `6` und lassen nur Spur 6 hören. So halten
  es auch Firefox und TanStack Hotkeys mit Strg.
- **als Lage** (`Mod+[Digit1]`, benannt nach `KeyboardEvent.code`): die Taste an dieser Stelle. Pflicht für
  Ziffern und alle anderen Satzzeichen, weil sie je nach Layout hinter Umschalt oder AltGr liegen.

`unshownKeys` sind weitere Tasten eines Befehls, die gelten, aber nirgends genannt werden: `=` vergrößert wie `+`, weil
auf US-Tastaturen beide auf derselben Taste liegen.

**Abspielen und Springen** liegt in jedem Raum auf denselben Funktionstasten (`PLAYBACK_KEYS` in
`src/shared/playback-keys.ts`): F4 spielt ab und hält an, F8 und F9 springen 5 s zurück und vor. F3 und F5 tun dasselbe
wie F8 und F9, für alle, die das Programm f4 gewohnt sind; sie stehen nur im Blatt „Alle Tasten“. Wer in einem Raum etwas
abspielt, nimmt diese Listen in `keys` und dahinter nichts Eigenes für dieselben Tasten. Esc spielt nirgends ab. Wo gerade
nichts abzuspielen ist, tun die Tasten nichts, auch nicht im Browser (`blockBrowserDefaultForPlaybackKey`): F4 klappte sonst eine
Auswahlliste oder den Kalender eines Datumsfelds auf. Mit Umschalt, Strg oder Alt gehören sie nicht dazu (Alt F4 schließt
das Fenster). Die ausgegebene HTML-Datei belegt F3, F4 und F5 nicht, weil F3 und F5 dort dem Browser gehören.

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

Das Blatt (`shell/help/KeySheet.tsx`) liest die angemeldeten Befehle. Was ein Modul darüber hinaus sagt, hat seine Form in
`sheet.ts`: Zeilen, die mehrere Befehle zusammenfassen (`KeySheetRow`, etwa „← → 1 s zurück, vor“), und Abschnitte mit
eigener Überschrift (`KeySheetSectionInput`): ein Teil des Raums mit eigenem Bereich (die Aufgaben der Zeitachse) oder
ausgewählte Zeilen des Raums selbst (`keySheetRows`, „Ton“ in der Vorschau). Ein Raum gibt beides in
`RoomEntry.keySheet` an (`RoomKeySheetInput`), dazu einen Hinweis (`hint`) auf das, was keine Zeile von Befehlen ist;
ohne Angabe bekommt jeder Befehl seines Bereichs eine eigene Zeile.

Angezeigt wird, was auf der Tastatur der Person steht (`formatKeyLabel`): Namen wie „Strg“ in der Sprache der
Oberfläche, das Zeichen aus dem Layout des Systems. Zwischen Tasten, die dasselbe tun, steht „oder“ („F8 oder F3“),
zwischen den Tasten verschiedener Befehle einer Zeile ein Komma, damit sie nicht wie eine Kombination aussehen.

## Wo Tasten nicht gelten

Eine Taste gehört zuerst dem Bedienelement, in dem der Fokus steht: Getipptes und Enter dem Textfeld (außer bei
Befehlen mit `inInputs`; als Liste gilt es nur für die genannten Tasten, etwa F4, aber nicht die Leertaste), Leertaste
und Enter dem Knopf, die Pfeiltasten dem Menü, der Liste oder den Reitern (das erledigt TanStack Hotkeys mit
`ignoreInputs`). Solange ein Dialog offen ist oder ein Menü den Fokus hat, warten die Tasten aller Befehle ganz
(`binding.ts`): die Seite dahinter ist nicht erreichbar. Knöpfe und das Anwendungsmenü rufen den Befehl weiter direkt. Die Ausnahme sind die Befehle, die ein Dialog selbst nennt (nächster Abschnitt).

Hinter einem offenen Popover (Zeichenerklärung, Liste „Offen“) warten die Befehle der Räume, nicht die für überall. Ein
Befehl, der gerade zu einem Popover gehört (Entf an der Karte eines Ankers), setzt `appliesOverPopover`. Ein
`popover="hint"` hält nichts auf.

Ein bloßes Enter löst einen Befehl nur aus, solange der Fokus auf der Seite selbst liegt: Wer einen Schalter oder Regler
im Fokus hat, meint nicht den Befehl, der gerade gilt.

Was sich selbst mit den Pfeiltasten bewegt, aber keine ARIA-Rolle hat, an der die Bibliothek das erkennt (die Kästen
auf den Spuren der Zeitachse, der Rahmen auf der Minimap, der Griff einer Leiste, die rollende Scanseite), trägt `OWN_ARROW_KEYS_PROPS`. Solange der Fokus darin
steht, warten Befehle auf einer bloßen Pfeiltaste (auch mit Umschalt), so wie bei einem Regler.

Eine gehaltene Taste wiederholt einen Befehl, wie der Browser es tut. Ein Befehl, der etwas festhält und weitergeht
(„Festhalten und weiter“, Strg Enter in „Zu entscheiden“), setzt `ignoresKeyRepeat`: Er läuft je Druck einmal, bis alle
seine Tasten losgelassen sind.

## Tasten in einem Dialog (Großansicht)

Ein Dialog, der zeigt, was der Raum abspielt, nennt die Befehle, deren Tasten in ihm weiter gelten. Mehr ist nicht nötig:
kein eigener `onKeyDown`, keine zweite Handlung. Was der Befehl tut, bleibt dort angehängt, wo es ist (`useCommand` im
Raum); ist nichts angehängt, tut die Taste nichts.

```tsx
const COMMANDS_IN_VIDEO_LIGHTBOX = [
  TRANSCRIPTION_COMMANDS.togglePlayback,
  TRANSCRIPTION_COMMANDS.skipBack,
  TRANSCRIPTION_COMMANDS.skipForward,
];

<Lightbox commandsInLightbox={COMMANDS_IN_VIDEO_LIGHTBOX} …>          // der Baustein aus `ui`
<dialog {...getDialogCommandsProps(COMMANDS_IN_VIDEO_LIGHTBOX)} …>    // jeder andere <dialog>
```

- Es gelten alle Tasten der genannten Befehle, dazu ihre `keysInDialog`: Tasten, die es nur im Dialog gibt. So spielt die
  Leertaste im großen Video der Transkription, obwohl der Raum mit ihr tippt. In der Zeitachse ist sie ohnehin eine Taste
  von `togglePlayback`.
- Ein Knopf mit dem Fokus behält Leertaste und Enter, ein Textfeld das Getippte, wie auf der Seite.
- Blättert der Dialog selbst mit ← und →, nennt er die Befehle nicht, die auf den Pfeilen liegen (in der Zeitachse
  `skipBack`, `skipForward` und `skipFar…`; die 5 s der F-Tasten sind dort `skipFiveSecondsBack` und
  `skipFiveSecondsForward`).
- Liegt ein weiterer Dialog darüber, gilt nur, was alle offenen Dialoge nennen. Hinter einem offenen Menü oder Popover im
  Dialog warten die Tasten wie auf der Seite.
- Knöpfe im Dialog, die einen dieser Befehle auslösen, sind `CommandButton`: Taste im Tooltip und `aria-keyshortcuts`
  kommen dann von selbst.
- Das große Video (`VideoLightbox` in `session`) bekommt vom Raum die Befehle für „Abspielen“, „− 5 s“ und „+ 5 s“ und
  zeigt F4, F8 und F9 auf den Knöpfen. Eine offene Auswahl (`<select>`) ist für die Bindung kein Popover; dort hält der
  Dialog die Tasten selbst zurück.
- Geöffnet wird die Großansicht mit F, wo der Raum dafür einen Befehl hat: in der Zeitachse `openFileLightbox` (die
  ausgewählte Datei), im Material `openFileLightbox` (die gewählte Datei, wenn genau eine mit Bild oder Video gewählt
  ist, auch bei fehlendem Original; sonst sagt eine Meldung, warum nichts aufgeht, und ohne Auswahl ruht der Befehl), in der Transkription `openPictureLightbox` (Foto, Tagebuch-Scan, Kontextbild). Die Taste
  ist eine Position (`[KeyF]`) und gilt nicht in Textfeldern. Neben einer Aufnahme der Transkription gibt es sie nicht: dort wird
  getippt („Einfach lostippen“). In der Vorschau ist F das Vollbild.

## Esc

Esc gehört zuerst dem, was oben liegt (Dialog, Menü, Popover): Ein Druck schließt eine Sache. Ein Befehl
auf Esc („Auswahl aufheben“ im Material, „Seitenleiste schließen“ in der Zeitachse) hängt seine Handlung deshalb
mit `useEscapeCommand` statt `useCommand` an: Er läuft nur, wenn beim Herunterdrücken der Taste nichts offen war.
Ein `popover="hint"`, das mehr ist als ein Tooltip (die größere Vorschau eines Fotos), trägt `OWN_ESCAPE_PROPS`: Esc
schließt erst die Vorschau.
Ein `popover="manual"` zählt nicht, denn Esc schließt ihn nicht (der Platz der Meldungen, `ToastRegion`). Auch ein
Tooltip zählt nicht: Ihn hat niemand geöffnet, er steht nach jedem Klick auf „Abspielen“ da. Derselbe Druck schließt
ihn und löst den Befehl aus.
Ein Feld, das Esc selbst als „Abbrechen“ versteht (Abweichung in der Uhrentabelle, „Uhrzeit eintragen“), fängt die
Taste vorher ab (`stopPropagation`), so dass kein Befehl sie hört.
Ein Textfeld, in dem Esc den Text behält und nur das Feld verlässt (Bildbeschreibung, Tagebucheintrag, „Titel“ eines
Kontexts, „Begründung“), braucht nichts Eigenes: Das benannte Element um die Felder bekommt, was
`useLeaveTextFieldCommand(befehl)` liefert. Der Fokus geht auf dieses Element statt ins Leere, und der Befehl gilt nur,
solange eines seiner Textfelder den Fokus hat; der nächste Druck auf Esc gehört wieder dem Raum.
Ein Zustand, der über der Seite liegt und den man von überall verlassen will (die Lupe über dem Scan), hängt seinen
Befehl mit `hasPriority` an: Er bekommt Esc vor allen anderen Befehlen und vor den Feldern, aber nach dem, was oben liegt.
Wer Esc ohne Befehl hört („Weiteren Rahmen ziehen“), fragt vorher `isEscapeBlocked()`.

## Dateien

- `define.ts`: Anmeldung, Regeln für Tasten, Überschneidungen
- `help.ts`: die Befehle der Hilfe, die jedes Modul auslösen darf
- `showInFolderLabel.ts`: der Name von „Im Finder zeigen“ je Betriebssystem
- `session-details.ts`: der Befehl „Einsatzdaten…“, den auch ein Raum auslösen darf (Ausgabe, wenn das Datum fehlt)
- `sheet.ts`: was ein Modul für das Blatt „Alle Tasten“ angibt (gemeinsame Zeilen, Teile mit Überschrift)
- `overlays.ts`: was offen liegt und Esc für sich nimmt; der Tooltip weicht
- `dialogCommands.ts`: Befehle, deren Tasten in einem offenen Dialog gelten, und welche Dialoge offen sind
- `active.ts`: welche Befehle gerade gelten, ausführen
- `binding.ts`: Bindung ans Fenster und Beschriftung; die einzige Datei mit TanStack Hotkeys
- `label.ts`: Tastennamen in der Sprache der Oberfläche
- `accelerator.ts`: dieselbe Taste in der Schreibweise des Anwendungsmenüs (`CmdOrCtrl+Shift+Z`)
- `useCommand.ts`: die Hooks für Komponenten (`useKeyLabels` nennt alle Tasten eines Befehls, `useKeyLabelParts` eine Taste ohne
  Befehl wie Tab; beide für „Alle Tasten“)
- `useEscapeCommand.ts`: Befehle auf Esc, die dem den Vortritt lassen, was oben liegt
- `useLeaveTextFieldCommand.ts`: Esc verlässt ein Textfeld und behält den Text

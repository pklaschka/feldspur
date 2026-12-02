/**
 * Befehle, die überall gelten, und die Liste aller angemeldeten Befehle der App. Jedes Modul meldet seine Befehle
 * selbst an (`commands.ts` im Modul); hier kommen die Listen zusammen, damit ihre Tasten einmal ans Fenster
 * gebunden werden (`App.tsx`) und der Layout-Test (`apps/desktop/test/commands-layouts.test.ts`) alle sieht.
 */
import { msg } from "@lingui/core/macro";
import { defineCommands, type Command } from "../commands/index.ts";
import { ROOMS } from "./rooms.ts";

/**
 * „Rückgängig“ liegt als Zeichen auf dem Z, „Wiederholen“ auf Umschalt Z (Zuri, 02.12.2026: Muskelgedächtnis auf
 * deutscher wie auf US-Tastatur). Die Handlung hängt an, wer etwas rückgängig machen kann; bis dahin bleibt die
 * Taste beim Textfeld.
 */
export const EDIT_COMMANDS = defineCommands("app", {
  undo: { label: msg({ comment: "Befehl: nimmt die letzte Änderung zurück", message: "Rückgängig" }), keys: ["Mod+Z"] },
  redo: {
    label: msg({ comment: "Befehl: stellt die zurückgenommene Änderung wieder her (Redo)", message: "Wiederholen" }),
    keys: ["Mod+Shift+Z"],
    extraKeys: { windows: ["Mod+Y"], linux: ["Mod+Y"] },
  },
});

/** Je Raum ein Befehl, der ihn öffnet: Mod und die Zifferntaste an seiner Stelle in der Leiste (als Lage). */
export const ROOM_COMMANDS: Readonly<Record<string, Command>> = defineCommands(
  "app",
  Object.fromEntries(
    ROOMS.map((room, index) => [
      `room.${room.id}`,
      { label: room.label, keys: [`Mod+[Digit${index + 1}]`], inInputs: true },
    ]),
  ),
);

/** Alle angemeldeten Befehle der App. Meldet ein Modul Befehle an, kommt seine Liste hier dazu. */
export const ALL_COMMANDS: readonly Command[] = [...Object.values(EDIT_COMMANDS), ...Object.values(ROOM_COMMANDS)];

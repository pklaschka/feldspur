/**
 * What a module says about its commands for the sheet “Alle Tasten” (all keys), beyond name and key: which commands
 * share a row, and under which heading the commands of one of its parts are listed. Only the shapes live here, so that
 * a room can declare them without knowing `shell`, which draws the sheet (`shell/help/KeySheet.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import type { Command, CommandScope } from "./define.ts";

/**
 * A row of the sheet that tells of several commands at once (“← → 1 s zurück, vor”), or of one in other words than
 * its name. A command that is in no such row gets a row of its own, with its name.
 */
export interface KeySheetRow {
  /** The commands whose keys the row shows, in this order. */
  commands: readonly Command[];
  /**
   * Commands the row's words tell of without showing their keys (“Mit Umschalt 10 s”); they get no row of their own.
   */
  coveredCommands?: readonly Command[];
  /**
   * What the row says the keys do; without it the names of the commands, with commas between. The sheet fills in
   * `{shiftKey}`: the Shift key as it is printed on this keyboard (“Umschalt”, on the Mac “⇧”).
   */
  label?: MessageDescriptor;
  /**
   * The commands are a series of like keys (Mod 1 to Mod 5): the row shows the first and the last with “…” between.
   */
  isKeySeries?: boolean;
}

/**
 * A section of the sheet as a room declares it: a part of the room with a scope of its own (a task, a sheet), or some
 * of the room's own commands, and the heading they are listed under. The sheet makes a `KeySheetSection` of it
 * (`shell/help/help.ts`).
 */
export interface KeySheetSectionInput {
  scope: CommandScope;
  heading: MessageDescriptor;
  /**
   * The rows of the section, in this order, when several sections share the scope (“Ton” and “Ansicht” in the room
   * “Vorschau”). Without them the section lists every command of the scope, in the order they are registered in.
   */
  keySheetRows?: readonly KeySheetRow[];
}

/** What a room says about its keys for the sheet; what it leaves out follows from its registered commands. */
export interface RoomKeySheetInput {
  /** The rows that tell of several commands of the room at once, or of one in other words than its name. */
  sharedKeySheetRows?: readonly KeySheetRow[];
  /**
   * The sections of the room in their order on the sheet. Commands of the room's own scope that are in none of them are
   * listed before, under “In diesem Raum”; those of a part whose scope is not named here are not listed.
   */
  sectionInputs?: readonly KeySheetSectionInput[];
  /**
   * What the keyboard does in the room without a command of the registry behind it (typing anywhere lands in the row
   * for new lines). It closes the section “In diesem Raum”; `keys` is shown where the keys would be.
   */
  hint?: { keys: MessageDescriptor; label: MessageDescriptor };
}

/**
 * What a module says about its commands for the sheet “Alle Tasten” (all keys), beyond name and key: which commands
 * share a row, and under which heading the commands of one of its parts stand. Only the shapes live here, so that a
 * room can declare them without knowing `shell`, which draws the sheet (`shell/KeySheet.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import type { Command, CommandScope } from "./define.ts";

/**
 * A row of the sheet that tells of several commands at once (“← → 1 s zurück, vor”), or of one in other words than
 * its name. A command that stands in no such row gets a row of its own, with its name.
 */
export interface KeySheetRow {
  /** The commands whose keys the row shows, in this order. */
  commands: readonly Command[];
  /**
   * Commands the row's words tell of without showing their keys (“Mit Umschalt 10 s”); they get no row of their own.
   */
  coveredCommands?: readonly Command[];
  /** What the row says the keys do; without it the names of the commands, with commas between. */
  label?: MessageDescriptor;
  /**
   * The commands are a run of like keys (Mod 1 to Mod 5): the row shows the first and the last with “…” between.
   */
  isRange?: boolean;
}

/** A part of a module with a scope of its own (a task of a room), and the heading its commands stand under. */
export interface KeySheetPart {
  scope: CommandScope;
  heading: MessageDescriptor;
}

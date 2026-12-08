/**
 * What the help menu needs to know without React: where the manual opens for the place at hand, and how the commands
 * are sorted on the “Alle Tasten” (all keys) sheet.
 */
import type { Command } from "../commands/index.ts";

/** Permanent address of the manual. */
const MANUAL = "https://purl.archive.org/feldspur";

/** Section of the manual that describes the work in a room; the manual still names the steps as v0.5.0 did. */
const SECTION: Readonly<Record<string, string>> = {
  material: "sec-einsammeln",
  timeline: "sec-abgleichen",
  transcription: "sec-mitschreiben",
  preview: "sec-ansehen",
  output: "sec-ausgeben",
};

/**
 * Address at which the manual opens: at the section for the open room, otherwise at its beginning.
 *
 * @param room Id of the open room from the address (`rooms.ts`); `undefined` outside a session.
 */
export function manualUrl(room: string | undefined): string {
  return `${MANUAL}#${(room && SECTION[room]) ?? "sec-handbuch"}`;
}

/** A group on the “Alle Tasten” sheet: the commands of the open room, or those that apply everywhere. */
export interface KeySection {
  id: "room" | "app";
  commands: readonly Command[];
}

/**
 * Sorts the registered commands for the “Alle Tasten” sheet: first those of the open room, then those that apply
 * everywhere. Commands without a key and those of other rooms are left out, and so is a group that would be empty.
 *
 * @param commands All registered commands (`ALL_COMMANDS`).
 * @param room Id of the open room; its commands are registered under the scope `rooms/<id>`.
 */
export function keySections(commands: readonly Command[], room: string | undefined): KeySection[] {
  const withKey = commands.filter((command) => command.keys.length > 0);
  const sections: KeySection[] = [
    { id: "room", commands: room ? withKey.filter((command) => command.scope === `rooms/${room}`) : [] },
    { id: "app", commands: withKey.filter((command) => command.scope === "app") },
  ];
  return sections.filter((section) => section.commands.length > 0);
}

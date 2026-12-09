/**
 * What the help menu needs to know without React: where the handbook (= „Handbuch“, the guide for people who use
 * Feldspur) opens for the place at hand, and how the commands are sorted on the “Alle Tasten” (all keys) sheet.
 */
import type { Command } from "../commands/index.ts";
import type { RoomId } from "./rooms.ts";

/** Permanent address of the handbook. */
const HANDBOOK = "https://purl.archive.org/feldspur";

/** Anchor of the handbook's beginning; where it opens outside a room. */
const START = "sec-handbuch";

/**
 * Per room, the anchor of the handbook's section that describes the work there. The handbook still names the steps
 * as v0.5.0 did.
 */
const SECTION = {
  material: "sec-einsammeln",
  timeline: "sec-abgleichen",
  transcription: "sec-mitschreiben",
  preview: "sec-ansehen",
  output: "sec-ausgeben",
} as const satisfies Record<RoomId, string>;

/**
 * Address at which the handbook opens: at the section for the open room, otherwise at its beginning.
 *
 * @param room Id of the open room from the address (`rooms.ts`); `undefined` outside a session. An id no room has
 *   leads to the beginning as well.
 */
export function handbookUrl(room: string | undefined): string {
  const known = room !== undefined && Object.hasOwn(SECTION, room);
  return `${HANDBOOK}#${known ? SECTION[room as RoomId] : START}`;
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

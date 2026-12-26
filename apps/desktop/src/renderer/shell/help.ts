/**
 * What the help menu needs to know without React: where the handbook (= „Handbuch“, the guide for people who use
 * Feldspur) opens for the place at hand, and how the commands are sorted on the “Alle Tasten” (all keys) sheet.
 */
import { getHandbookSectionUrl } from "../../shared/handbook.ts";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { Command, KeySheetRow } from "../commands/index.ts";
import type { RoomEntry, RoomId } from "./rooms.ts";

/**
 * A group on the “Alle Tasten” sheet under its heading: the commands of the open room, those of one of its parts (a
 * task of “Zeitachse”), or those that apply everywhere.
 */
export interface KeySection {
  /** `room`, `app`, or the scope of the room's part. */
  id: string;
  heading: MessageDescriptor;
  /** The rows in the order the commands are registered in; a row of several commands stands where its first one does. */
  rows: readonly KeySheetRow[];
}

/** What the sheet needs to know of the open room. */
type KeySheetRoom = Pick<RoomEntry, "id" | "keySheet">;

/** Anchor of the handbook's beginning; where it opens outside a room. */
const HANDBOOK_START_ANCHOR = "sec-handbuch";

/**
 * Per room, the anchor of the handbook's section that describes the work there. The handbook still names the steps
 * as v0.5.0 did.
 */
const ROOM_HANDBOOK_ANCHOR = {
  material: "sec-einsammeln",
  timeline: "sec-abgleichen",
  transcription: "sec-mitschreiben",
  preview: "sec-ansehen",
  export: "sec-ausgeben",
} as const satisfies Record<RoomId, string>;

const ROOM_HEADING = msg({
  comment: "Heading on the sheet with all keys: keys of the open room",
  message: "In diesem Raum",
});
const APP_HEADING = msg({
  comment: "Heading on the sheet with all keys: keys that work everywhere in the app",
  message: "Überall",
});

/**
 * Address at which the handbook opens: at the section for the open room, otherwise at its beginning.
 *
 * @param roomId Id of the open room from the address (`rooms.ts`); `undefined` outside a session. An id no room has
 *   leads to the beginning as well.
 */
export function getHandbookUrl(roomId: string | undefined): string {
  const isKnownRoom = roomId !== undefined && Object.hasOwn(ROOM_HANDBOOK_ANCHOR, roomId);
  return getHandbookSectionUrl(isKnownRoom ? ROOM_HANDBOOK_ANCHOR[roomId as RoomId] : HANDBOOK_START_ANCHOR);
}

/**
 * Sorts the registered commands for the “Alle Tasten” sheet: first those of the open room, then those of its parts
 * under their headings, then those that apply everywhere. Commands that share a row (`KeySheetRow`) stand in it once.
 * Commands without a key, those of other rooms, those of a scope the room names no heading for, and those their room
 * tells of in a row of its own (`isOneOfKeySeries`) are left out, and so is a group that would be empty.
 *
 * @param commands All registered commands (`ALL_COMMANDS`).
 * @param room The open room, whose commands are registered under the scope `rooms/<id>`; `undefined` outside a
 *   session.
 * @param appRows The rows shared by commands that apply everywhere (`APP_KEY_SHEET_ROWS`).
 */
export function getKeySections(
  commands: readonly Command[],
  room: KeySheetRoom | undefined,
  appRows: readonly KeySheetRow[] = [],
): KeySection[] {
  const commandsWithKey = commands.filter((command) => command.keys.length > 0 && !command.isOneOfKeySeries);
  const sharedRows = [...(room?.keySheet?.sharedKeyRows ?? []), ...appRows];
  const groups = [
    ...(room ? [{ id: "room", scope: `rooms/${room.id}`, heading: ROOM_HEADING }] : []),
    ...(room?.keySheet?.keySheetParts ?? []).map((part) => ({
      id: part.scope,
      scope: part.scope,
      heading: part.heading,
    })),
    { id: "app", scope: "app", heading: APP_HEADING },
  ];
  return groups
    .map(({ id, scope, heading }) => ({
      id,
      heading,
      rows: toKeySheetRows(
        commandsWithKey.filter((command) => command.scope === scope),
        sharedRows,
      ),
    }))
    .filter((keySection) => keySection.rows.length > 0);
}

/** Every command a row tells of: those whose keys it shows and those its words cover. */
export function getRowCommands(row: KeySheetRow): readonly Command[] {
  return [...row.commands, ...(row.coveredCommands ?? [])];
}

/** The rows for the commands of one group: a shared row where one tells of the command, else a row of its own. */
function toKeySheetRows(commands: readonly Command[], sharedRows: readonly KeySheetRow[]): KeySheetRow[] {
  const rows: KeySheetRow[] = [];
  const toldCommands = new Set<Command>();
  for (const command of commands) {
    if (toldCommands.has(command)) continue;
    const row = sharedRows.find((sharedRow) => getRowCommands(sharedRow).includes(command)) ?? { commands: [command] };
    for (const toldCommand of getRowCommands(row)) toldCommands.add(toldCommand);
    rows.push(row);
  }
  return rows;
}

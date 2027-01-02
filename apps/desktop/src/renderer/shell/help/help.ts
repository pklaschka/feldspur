/**
 * What the help menu needs to know without React: where the handbook (= „Handbuch“, the guide for people who use
 * Feldspur) opens for the place at hand, and how the commands are sorted on the “Alle Tasten” (all keys) sheet.
 */
import { getHandbookSectionUrl } from "../../../shared/handbook.ts";
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { Command, CommandScope, KeySheetRow, RoomKeySheetInput } from "../../commands/index.ts";
import type { RoomEntry, RoomId } from "../rooms.ts";

/** A section of the “Alle Tasten” sheet: the keys of one scope under their heading. */
export interface KeySheetSection {
  /** The open room, a part of it (a task of “Zeitachse”), or `app`. Several sections can share it. */
  scope: CommandScope;
  heading: MessageDescriptor;
  /**
   * The rows in the order the room gives them; where it gives none, in the order the commands are registered in, a row
   * of several commands where its first one is.
   */
  rows: readonly KeySheetRow[];
  /** What closes the section without being a row of commands; only the open room's own section has it. */
  hint?: RoomKeySheetInput["hint"];
}

/** The sections of the sheet, as its two columns show them. */
export interface KeySheetSections {
  /** The open room and its parts; empty outside a room and in a room without keys. */
  roomSections: readonly KeySheetSection[];
  /** What applies everywhere. */
  appSection: KeySheetSection;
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
 * Sorts the registered commands for the “Alle Tasten” sheet: those of the open room and of its parts under their
 * headings, and those that apply everywhere. Commands that share a row (`KeySheetRow`) are listed in it once. Commands
 * without a key, those of other rooms and those of a scope the room names no heading for are left out, and so is a
 * section of the room that would be empty.
 *
 * @param commands All registered commands (`ALL_COMMANDS`).
 * @param room The open room, whose commands are registered under the scope `rooms/<id>`; `undefined` outside a
 *   session.
 * @param sharedAppKeySheetRows The rows shared by commands that apply everywhere (`SHARED_APP_KEY_SHEET_ROWS`).
 */
export function getKeySheetSections(
  commands: readonly Command[],
  room: KeySheetRoom | undefined,
  sharedAppKeySheetRows: readonly KeySheetRow[] = [],
): KeySheetSections {
  const commandsWithKey = commands.filter((command) => command.keys.length > 0);
  const getRowsOfScope = (scope: CommandScope, sharedKeySheetRows: readonly KeySheetRow[] = []) =>
    getKeySheetRows(
      commandsWithKey.filter((command) => command.scope === scope),
      sharedKeySheetRows,
    );
  const appSection = {
    scope: "app",
    heading: APP_HEADING,
    rows: getRowsOfScope("app", sharedAppKeySheetRows),
  } as const;
  if (!room) return { roomSections: [], appSection };
  const { sharedKeySheetRows, sectionInputs = [], hint } = room.keySheet ?? {};
  const partSections = sectionInputs.map((sectionInput) => ({
    ...sectionInput,
    rows: sectionInput.keySheetRows ?? getRowsOfScope(sectionInput.scope, sharedKeySheetRows),
  }));
  const commandsToldByParts = new Set(partSections.flatMap(({ rows }) => rows.flatMap(getCommandsToldByKeySheetRow)));
  const roomScope: CommandScope = `rooms/${room.id}`;
  const remainingRows = getRowsOfScope(roomScope, sharedKeySheetRows).filter(
    (row) => !row.commands.some((command) => commandsToldByParts.has(command)),
  );
  const roomSections = [{ scope: roomScope, heading: ROOM_HEADING, rows: remainingRows, hint }, ...partSections].filter(
    (keySheetSection) => keySheetSection.rows.length > 0,
  );
  return { roomSections, appSection };
}

/** Every command a row tells of: those whose keys it shows and those its words cover. */
export function getCommandsToldByKeySheetRow(row: KeySheetRow): readonly Command[] {
  return [...row.commands, ...(row.coveredCommands ?? [])];
}

/** The rows for the commands of one section: a shared row where one tells of the command, else a row of its own. */
function getKeySheetRows(
  commands: readonly Command[],
  sharedKeySheetRows: readonly KeySheetRow[],
): readonly KeySheetRow[] {
  const rows: KeySheetRow[] = [];
  const toldCommands = new Set<Command>();
  for (const command of commands) {
    if (toldCommands.has(command)) continue;
    const row = sharedKeySheetRows.find((sharedRow) => getCommandsToldByKeySheetRow(sharedRow).includes(command)) ?? {
      commands: [command],
    };
    for (const toldCommand of getCommandsToldByKeySheetRow(row)) toldCommands.add(toldCommand);
    rows.push(row);
  }
  return rows;
}

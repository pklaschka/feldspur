/**
 * What the help menu needs to know without React: where the handbook (= „Handbuch“, the guide for people who use
 * Feldspur) opens for the place at hand, and how the commands are sorted on the “Alle Tasten” (all keys) sheet.
 */
import { getHandbookSectionUrl } from "../../shared/handbook.ts";
import type { Command } from "../commands/index.ts";
import type { RoomId } from "./rooms.ts";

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
  output: "sec-ausgeben",
} as const satisfies Record<RoomId, string>;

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
 * The groups on the “Alle Tasten” sheet in their order, each with the scope its commands are registered under.
 *
 * @param roomId Id of the open room; `undefined` outside a session.
 * @returns The scope, or `null` when the group has no commands here.
 */
const KEY_SECTION_SCOPES = {
  /** The commands of the open room; outside a session there are none. */
  room: (roomId) => (roomId ? `rooms/${roomId}` : null),
  /** The commands that apply everywhere. */
  app: () => "app",
} as const satisfies Record<string, (roomId: string | undefined) => string | null>;

/** Which group on the “Alle Tasten” sheet a section is. */
type KeySectionId = keyof typeof KEY_SECTION_SCOPES;

/** A group on the “Alle Tasten” sheet: the commands of the open room, or those that apply everywhere. */
export interface KeySection {
  id: KeySectionId;
  commands: readonly Command[];
}

/**
 * Sorts the registered commands for the “Alle Tasten” sheet: first those of the open room, then those that apply
 * everywhere. Commands without a key, those of other rooms and those their room tells of in a row of its own
 * (`isLeftOffKeySheet`) are left out, and so is a group that would be empty.
 *
 * @param commands All registered commands (`ALL_COMMANDS`).
 * @param roomId Id of the open room; its commands are registered under the scope `rooms/<id>`.
 */
export function getKeySections(commands: readonly Command[], roomId: string | undefined): KeySection[] {
  const commandsWithKey = commands.filter((command) => command.keys.length > 0 && !command.isLeftOffKeySheet);
  const keySections = (Object.keys(KEY_SECTION_SCOPES) as KeySectionId[]).map((sectionId): KeySection => {
    const scope = KEY_SECTION_SCOPES[sectionId](roomId);
    return {
      id: sectionId,
      commands: scope === null ? [] : commandsWithKey.filter((command) => command.scope === scope),
    };
  });
  return keySections.filter((keySection) => keySection.commands.length > 0);
}

/**
 * The five rooms of a session in the order of the header. The rooms do not know each other; only here and in the
 * header (`SessionHead.tsx`) do they stand side by side. The id (`id`) is part of the address (`router.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ComponentType } from "react";
import { MaterialRoom } from "../rooms/material/index.ts";
import { OutputRoom } from "../rooms/output/index.ts";
import { PreviewRoom } from "../rooms/preview/index.ts";
import { TimelineRoom } from "../rooms/timeline/index.ts";
import { TranscriptionRoom } from "../rooms/transcription/index.ts";

/** A room of a session: id in the address, name in the header and its component. */
export interface RoomEntry {
  id: string;
  /** Name on the room's tab; translated when displayed (`t(room.label)`). */
  label: MessageDescriptor;
  /** Text of the button in the room before, which leads on to this one; the first room has none. */
  onward?: MessageDescriptor;
  /** Half a sentence on what happens in the room; the outlook of an empty project lists the five. */
  what: MessageDescriptor;
  Component: ComponentType<{ sessionId: string }>;
}

/** The five rooms in the order of the header; the position also determines the digit key. */
export const ROOMS = [
  // lingui-set comment="Name of one of the five rooms (work steps) of a session, on its tab in the header"
  {
    id: "material",
    label: msg`Material`,
    what: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Dateien des Tages einsammeln",
    }),
    Component: MaterialRoom,
  },
  {
    id: "timeline",
    label: msg`Zeitachse`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Zeitachse" }),
    what: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Geräte auf eine gemeinsame Zeit bringen",
    }),
    Component: TimelineRoom,
  },
  {
    id: "transcription",
    label: msg`Transkription`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Transkription" }),
    what: msg({ comment: "Half a sentence after a room's name on what happens there", message: "Aufnahmen abtippen" }),
    Component: TranscriptionRoom,
  },
  {
    id: "preview",
    label: msg`Vorschau`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Vorschau" }),
    what: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "das Ergebnis abspielen, bevor es ausgegeben wird",
    }),
    Component: PreviewRoom,
  },
  {
    id: "output",
    label: msg`Ausgabe`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Ausgabe" }),
    what: msg({
      comment: "Half a sentence after a room's name on what happens there",
      message: "Einsatztranskript und Montagevideo erstellen",
    }),
    Component: OutputRoom,
  },
  // lingui-reset
] as const satisfies readonly RoomEntry[];

/** Id of one of the five rooms, as it stands in the address. */
export type RoomId = (typeof ROOMS)[number]["id"];

/** The room a session opens in when nothing names another: the first one. */
export const FIRST_ROOM: RoomId = ROOMS[0].id;

/** The room for an id from the address; unknown ids give `undefined`. */
export function findRoom(id: string): RoomEntry | undefined {
  return ROOMS.find((room) => room.id === id);
}

/** The name of a room on its tab, such as “Zeitachse”, untranslated; `undefined` for an id that names no room. */
export function findRoomLabel(roomId: string): MessageDescriptor | undefined {
  return findRoom(roomId)?.label;
}

/** The room that follows `id` in the order of work; `undefined` after the last one and for unknown ids. */
export function findRoomAfter(id: string): RoomEntry | undefined {
  const index = ROOMS.findIndex((room) => room.id === id);
  return index < 0 ? undefined : ROOMS[index + 1];
}

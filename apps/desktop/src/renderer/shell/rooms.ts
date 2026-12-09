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
  Component: ComponentType<{ sessionId: string }>;
}

/** The five rooms in the order of the header; the position also determines the digit key. */
export const ROOMS = [
  // lingui-set comment="Name of one of the five rooms (work steps) of a session, on its tab in the header"
  { id: "material", label: msg`Material`, Component: MaterialRoom },
  {
    id: "timeline",
    label: msg`Zeitachse`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Zeitachse" }),
    Component: TimelineRoom,
  },
  {
    id: "transcription",
    label: msg`Transkription`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Transkription" }),
    Component: TranscriptionRoom,
  },
  {
    id: "preview",
    label: msg`Vorschau`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Vorschau" }),
    Component: PreviewRoom,
  },
  {
    id: "output",
    label: msg`Ausgabe`,
    onward: msg({ comment: "Button in the header: leads on to the next room", message: "Weiter zur Ausgabe" }),
    Component: OutputRoom,
  },
  // lingui-reset
] as const satisfies readonly RoomEntry[];

/** Id of one of the five rooms, as it stands in the address. */
export type RoomId = (typeof ROOMS)[number]["id"];

/** The room for an id from the address; unknown ids give `undefined`. */
export function roomById(id: string): RoomEntry | undefined {
  return ROOMS.find((r) => r.id === id);
}

/** The room that follows `id` in the order of work; `undefined` after the last one and for unknown ids. */
export function roomAfter(id: string): RoomEntry | undefined {
  const index = ROOMS.findIndex((r) => r.id === id);
  return index < 0 ? undefined : ROOMS[index + 1];
}

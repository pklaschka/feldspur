/**
 * The five rooms of a session in the order of the bar. The rooms do not know each other; only here and in `Frame.tsx`
 * do they stand side by side. The id (`id`) is part of the address (`router.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ComponentType } from "react";
import { MaterialRoom } from "../rooms/material/index.ts";
import { OutputRoom } from "../rooms/output/index.ts";
import { PreviewRoom } from "../rooms/preview/index.ts";
import { TimelineRoom } from "../rooms/timeline/index.ts";
import { TranscriptionRoom } from "../rooms/transcription/index.ts";

/** A room of a session: id in the address, name in the bar and its component. */
export interface RoomEntry {
  id: string;
  /** Name in the bar; translated when displayed (`t(room.label)`). */
  label: MessageDescriptor;
  Component: ComponentType<{ sessionId: string }>;
}

/** The five rooms in the order of the bar; the position also determines the digit key. */
export const ROOMS = [
  // lingui-set comment="Name of one of the five rooms (work steps) of a session, in the bar on the left"
  { id: "material", label: msg`Material`, Component: MaterialRoom },
  { id: "timeline", label: msg`Zeitachse`, Component: TimelineRoom },
  { id: "transcription", label: msg`Transkription`, Component: TranscriptionRoom },
  { id: "preview", label: msg`Vorschau`, Component: PreviewRoom },
  { id: "output", label: msg`Ausgabe`, Component: OutputRoom },
  // lingui-reset
] as const satisfies readonly RoomEntry[];

/** The room for an id from the address; unknown ids give `undefined`. */
export function roomById(id: string): RoomEntry | undefined {
  return ROOMS.find((r) => r.id === id);
}

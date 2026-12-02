/**
 * Die fünf Räume eines Einsatzes in der Reihenfolge der Leiste. Die Räume kennen einander nicht; nur hier und in
 * `Frame.tsx` stehen sie nebeneinander. Die Kennung (`id`) ist Teil der Adresse (`router.tsx`).
 */
import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import type { ComponentType } from "react";
import { MaterialRoom } from "../rooms/material/index.ts";
import { OutputRoom } from "../rooms/output/index.ts";
import { PreviewRoom } from "../rooms/preview/index.ts";
import { TimelineRoom } from "../rooms/timeline/index.ts";
import { TranscriptionRoom } from "../rooms/transcription/index.ts";

/** Ein Raum eines Einsatzes: Kennung in der Adresse, Name in der Leiste und seine Komponente. */
export interface RoomEntry {
  id: string;
  /** Name in der Leiste; übersetzt wird beim Anzeigen (`t(room.label)`). */
  label: MessageDescriptor;
  Component: ComponentType<{ sessionId: string }>;
}

/** Die fünf Räume in der Reihenfolge der Leiste; die Stelle bestimmt auch die Zifferntaste. */
export const ROOMS = [
  // lingui-set comment="Name eines der fünf Räume (Arbeitsschritte) eines Einsatzes, in der Leiste links"
  { id: "material", label: msg`Material`, Component: MaterialRoom },
  { id: "timeline", label: msg`Zeitachse`, Component: TimelineRoom },
  { id: "transcription", label: msg`Transkription`, Component: TranscriptionRoom },
  { id: "preview", label: msg`Vorschau`, Component: PreviewRoom },
  { id: "output", label: msg`Ausgabe`, Component: OutputRoom },
  // lingui-reset
] as const satisfies readonly RoomEntry[];

/** Der Raum zu einer Kennung aus der Adresse; unbekannte Kennungen ergeben `undefined`. */
export function roomById(id: string): RoomEntry | undefined {
  return ROOMS.find((r) => r.id === id);
}

/**
 * Die fünf Räume eines Einsatzes in der Reihenfolge der Leiste. Die Räume kennen einander nicht; nur hier und in
 * `Frame.tsx` stehen sie nebeneinander. Die Kennung (`id`) ist Teil der Adresse (`router.tsx`).
 */
import type { ComponentType } from "react";
import { MaterialRoom } from "../rooms/material/index.ts";
import { OutputRoom } from "../rooms/output/index.ts";
import { PreviewRoom } from "../rooms/preview/index.ts";
import { TimelineRoom } from "../rooms/timeline/index.ts";
import { TranscriptionRoom } from "../rooms/transcription/index.ts";

export interface RoomEntry {
  id: string;
  label: string;
  Component: ComponentType<{ sessionId: string }>;
}

export const ROOMS = [
  { id: "material", label: "Material", Component: MaterialRoom },
  { id: "timeline", label: "Zeitachse", Component: TimelineRoom },
  { id: "transcription", label: "Transkription", Component: TranscriptionRoom },
  { id: "preview", label: "Vorschau", Component: PreviewRoom },
  { id: "output", label: "Ausgabe", Component: OutputRoom },
] as const satisfies readonly RoomEntry[];

/** Der Raum zu einer Kennung aus der Adresse; unbekannte Kennungen ergeben `undefined`. */
export function roomById(id: string): RoomEntry | undefined {
  return ROOMS.find((r) => r.id === id);
}

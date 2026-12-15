/**
 * States of the gallery for the sidebar of a file in the room “Zeitachse” (`FileInspector`). Listed by `timeline.tsx`
 * among the room's states.
 */
import type { EvidenceRow, SessionView, SourceRow } from "../../shared/api.ts";
import { showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";
import { withPicturesAndPlayableRecordings } from "./timeline-media.tsx";

const ROOM = `/session/${SESSION_ID}/timeline`;

/** A piece of evidence of the tripod camera's second video as the view lists it. */
function createEvidence(
  source: SourceRow,
  given: Pick<EvidenceRow, "id" | "kind" | "chosen" | "enabled">,
): EvidenceRow {
  const startPlainDateTimeMs = source.startPlainDateTimeMs!;
  const uncertaintyMs = given.kind === "metadata" ? 1000 : 60_000;
  return {
    ...given,
    detail: "",
    raw: "",
    own: given.kind === "spoken",
    derived: false,
    uncertaintyMs,
    compare: {
      evidenceId: given.id,
      kind: given.kind as never,
      startPlainDateTimeMs,
      uncertaintyMs,
      // The camera's clock runs ahead, so it showed a later time than it was; an announced time is true already.
      evidencePlainDateTimeMs:
        given.kind === "metadata" ? startPlainDateTimeMs - source.correctionMs : startPlainDateTimeMs,
      convertedFromUtc: false,
      correctionMs: given.kind === "metadata" ? source.correctionMs : 0,
      differenceMs: 0,
      allowedMs: uncertaintyMs,
      verdict: "ok" as never,
      enabled: given.enabled,
    },
  };
}

/** The session with a video whose place rests on its metadata, with an announced time switched off beside it. */
export const VIEW_WITH_EVIDENCE: SessionView = {
  ...VIEW,
  rows: VIEW.rows.map((source) =>
    source.id === "v2"
      ? {
          ...source,
          basisKind: "metadata",
          uncertaintyMs: 1000,
          evidence: [
            createEvidence(source, { id: "ev-v2-metadata", kind: "metadata", chosen: true, enabled: true }),
            createEvidence(source, { id: "ev-v2-spoken", kind: "spoken", chosen: false, enabled: false }),
          ],
        }
      : source,
  ),
};

/** The states of the sidebar. */
export const TIMELINE_INSPECTOR_STATES: GalleryState[] = [
  {
    id: "timeline-file-inspector",
    design: "zeitachse-datei",
    group: "rooms/timeline",
    title: "Time axis with the sidebar of the selected video: where it lies, why, and its time evidence",
    render: withPicturesAndPlayableRecordings(
      showApp(`${ROOM}?source=v2`, { getSession: async () => VIEW_WITH_EVIDENCE }),
    ),
  },
];

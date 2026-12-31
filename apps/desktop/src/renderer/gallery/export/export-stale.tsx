/**
 * States of the gallery for an outdated export of a session that the design has no screen of: files gone from the
 * folder and files that the next export deletes, and the sentences under “Seitdem geändert” for the changes that are
 * not lines of a transcript or a clock set by hand.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { createPlannedExportFiles, LAST_EXPORT, showExportRoom } from "./export-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

/** What an outdated export can say beyond the screen of the design. */
export const STALE_EXPORT_STATES: readonly GalleryState[] = [
  {
    id: "export-stale-deletes",
    group: "rooms/export",
    title: "Ausgabe: outdated, files are gone from the folder and others will be deleted",
    render: showExportRoom({
      projectExportDefaults: { video: false, viewer: false },
      sessionExportOverview: {
        montageId: LAST_EXPORT.montageId,
        plannedExportFiles: createPlannedExportFiles(["documentVariables"]).map((plannedExportFile) =>
          plannedExportFile.exportFileKind === "montageVideo" || plannedExportFile.exportFileKind === "viewer"
            ? { ...plannedExportFile, isChosen: false, nextAction: "remove" }
            : plannedExportFile,
        ),
        lastExport: {
          ...LAST_EXPORT,
          staleReasons: [],
          missingFileNames: ["2026-09-14_Wochenmarkt.docx", "LIESMICH.html"],
          montageIdChange: { videoBlocks: false, textBlock: false },
        },
      },
    }),
  },
  {
    id: "export-stale-session-changes",
    group: "rooms/export",
    title: "Ausgabe: outdated, a clock set by anchors, the volume of files and other parts of the session changed",
    render: showExportRoom({
      sessionExportOverview: {
        montageId: "FS-53SQ-NM6H-MSXX",
        plannedExportFiles: createPlannedExportFiles([]),
        lastExport: {
          ...LAST_EXPORT,
          staleReasons: [
            {
              staleReasonKind: "deviceClockAnchorsChanged",
              deviceLabel: "Kamera Stativ",
              addedAnchorCount: 2,
              changedAnchorCount: 0,
              removedAnchorCount: 1,
            },
            {
              staleReasonKind: "deviceClockChanged",
              deviceLabel: "Handy",
              beforeOffsetMs: toMilliseconds({ seconds: 4 }),
              nowOffsetMs: null,
            },
            { staleReasonKind: "fileDetailChanged", fileDetail: "volume", sourceLabels: ["A-01", "V-02"] },
            {
              staleReasonKind: "sessionPartChanged",
              sessionPart: "timeEvidence",
              addedItemCount: 2,
              changedItemCount: 1,
              removedItemCount: 0,
            },
            {
              staleReasonKind: "sessionPartChanged",
              sessionPart: "sessionDetails",
              addedItemCount: 0,
              changedItemCount: 1,
              removedItemCount: 0,
            },
            { staleReasonKind: "moreChangeLogSteps", stepCount: 3 },
          ],
        },
      },
    }),
  },
];

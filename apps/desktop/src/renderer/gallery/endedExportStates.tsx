/**
 * States of the gallery for the ways an export of a session can end that the design has no screen of: held by the
 * check of the originals, cancelled, failed for another reason, and finished beside the folder of an earlier export.
 */
import { createExportStandIns, type ExportStandInOptions } from "../platform/index.ts";
import { showApp } from "./acting.tsx";
import {
  createExportFiles,
  createWireError,
  CURRENT_OVERVIEW,
  EXPORT_DIR,
  HELD,
  SESSION_EXPORT_DIR,
  WRITTEN,
} from "./export-fixture.ts";
import { SESSION_ID } from "./fixtures.ts";
import type { GalleryState } from "./states.tsx";

/** The room with what the main process would answer in this case. */
const showRoom = (options: ExportStandInOptions) =>
  showApp(`/session/${SESSION_ID}/export`, createExportStandIns(options));

/** The ways an export can end, each with its card. */
export const ENDED_EXPORT_STATES: readonly GalleryState[] = [
  {
    id: "export-held",
    group: "rooms/export",
    title: "Ausgabe: the originals check found something, nothing written",
    render: showRoom({ sessionExportOutcome: HELD }),
  },
  {
    id: "export-cancelled",
    group: "rooms/export",
    title: "Ausgabe: cancelled, three files stay in the folder",
    render: showRoom({
      sessionExportOutcome: {
        kind: "cancelled",
        exportFiles: createExportFiles(3, "failed"),
        targetExportDir: EXPORT_DIR,
      },
    }),
  },
  {
    id: "export-failed-system-drive",
    group: "rooms/export",
    title: "Ausgabe: failed in 540p, space is missing on the system drive",
    render: showRoom({
      sessionExportOutcome: {
        kind: "failed",
        error: createWireError("media/export.notEnoughSpace", { missingBytes: 1.2e9, forWhat: "workDir" }),
        exportFiles: [],
        targetExportDir: EXPORT_DIR,
        overrides: { videoHeight: 540 },
        missingBytes: 1.2e9,
      },
    }),
  },
  {
    id: "export-former-folder",
    group: "rooms/export",
    title: "Ausgabe: just finished, the folder of an earlier export lies beside it",
    render: showRoom({
      sessionExportOverview: CURRENT_OVERVIEW,
      sessionExportOutcome: { ...WRITTEN, formerSessionExportDir: `${EXPORT_DIR}/Feldtag_2026-09-14_Wochenmarkt` },
    }),
  },
  {
    id: "export-failed-other",
    group: "rooms/export",
    title: "Ausgabe: failed for a reason other than space",
    render: showRoom({
      sessionExportOutcome: {
        kind: "failed",
        error: createWireError("media/write-check.noWriteAccess", { dir: SESSION_EXPORT_DIR }),
        exportFiles: [],
        targetExportDir: EXPORT_DIR,
        missingBytes: null,
      },
    }),
  },
];

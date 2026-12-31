/**
 * States of the gallery for the ways an export of a session can end that the design has no screen of: held by the
 * check of the originals, cancelled, failed for another reason, and finished after hours, in a narrow
 * window or beside the folder of an earlier export.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { showInNarrowWindow } from "../acting.tsx";
import {
  createExportFiles,
  createWireError,
  createPlannedExportFiles,
  CURRENT_EXPORT,
  CURRENT_OVERVIEW,
  EXPORT_FOLDER,
  EXPORT_ELSEWHERE,
  HELD,
  SESSION_EXPORT_FOLDER,
  showExportRoom,
  WRITTEN,
} from "./export-fixture.ts";
import type { GalleryState } from "../galleryState.ts";

/** The ways an export can end, each with its card. */
export const ENDED_EXPORT_STATES: readonly GalleryState[] = [
  {
    id: "export-finished-after-hours",
    group: "rooms/export",
    title: "Ausgabe: just finished after more than an hour, “Der Ordner steht.” with the time it took",
    render: showExportRoom({
      sessionExportOverview: {
        ...CURRENT_OVERVIEW,
        lastExport: { ...CURRENT_EXPORT, tookDurationMs: toMilliseconds({ hours: 2, minutes: 7 }) },
      },
      sessionExportOutcome: { ...WRITTEN, tookDurationMs: toMilliseconds({ hours: 2, minutes: 7 }) },
    }),
  },
  {
    id: "export-finished-window-1024x576",
    group: "rooms/export",
    title: "Ausgabe in a narrow window: the finished card is higher than the room and scrolls along with it",
    render: showInNarrowWindow(
      showExportRoom({ sessionExportOverview: CURRENT_OVERVIEW, sessionExportOutcome: WRITTEN }),
    ),
  },
  {
    id: "export-held",
    group: "rooms/export",
    title: "Ausgabe: the originals check found something, nothing written",
    render: showExportRoom({ sessionExportOutcome: HELD }),
  },
  {
    id: "export-cancelled",
    group: "rooms/export",
    title: "Ausgabe: cancelled, three files stay in the folder",
    render: showExportRoom({
      sessionExportOutcome: {
        outcomeKind: "cancelled",
        exportFiles: createExportFiles(3, "failed"),
        targetExportFolder: EXPORT_FOLDER,
      },
    }),
  },
  {
    id: "export-cancelled-choice-changed",
    group: "rooms/export",
    title: "Ausgabe: cancelled, a file written before is no longer chosen",
    render: showExportRoom({
      projectExportDefaults: { readme: false },
      sessionExportOverview: {
        plannedExportFiles: createPlannedExportFiles([]).map((plannedExportFile) =>
          plannedExportFile.exportFileKind === "readme"
            ? { ...plannedExportFile, isChosen: false, nextAction: "remove" }
            : plannedExportFile,
        ),
      },
      sessionExportOutcome: {
        outcomeKind: "cancelled",
        exportFiles: createExportFiles(6, "failed"),
        targetExportFolder: EXPORT_FOLDER,
      },
    }),
  },
  {
    id: "export-into-other-folder",
    group: "rooms/export",
    title: "Ausgabe: just finished into another folder this one time",
    render: showExportRoom({
      sessionExportOverview: { ...CURRENT_OVERVIEW, lastExport: null, lastExportElsewhere: EXPORT_ELSEWHERE },
      sessionExportOutcome: { ...WRITTEN, folder: EXPORT_ELSEWHERE.folder },
    }),
  },
  {
    id: "export-failed-system-drive",
    group: "rooms/export",
    title: "Ausgabe: failed in 540p, space is missing on the system drive",
    render: showExportRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: createWireError("media/export.notEnoughSpace", { missingBytes: 1.2e9, forWhat: "workFolder" }),
        exportFiles: [],
        targetExportFolder: EXPORT_FOLDER,
        overrides: { videoHeight: 540 },
        missingBytes: 1.2e9,
        pathToFix: null,
      },
    }),
  },
  {
    id: "export-former-folder",
    group: "rooms/export",
    title: "Ausgabe: just finished, the folder of an earlier export lies beside it",
    render: showExportRoom({
      sessionExportOverview: CURRENT_OVERVIEW,
      sessionExportOutcome: {
        ...WRITTEN,
        formerSessionExportFolder: `${EXPORT_FOLDER}/Feldtag_2026-09-14_Wochenmarkt`,
      },
    }),
  },
  {
    id: "export-failed-other",
    group: "rooms/export",
    title: "Ausgabe: failed for a reason other than space",
    render: showExportRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: createWireError("media/write-check.noWriteAccess", { folder: SESSION_EXPORT_FOLDER }),
        exportFiles: [],
        targetExportFolder: EXPORT_FOLDER,
        missingBytes: null,
        pathToFix: SESSION_EXPORT_FOLDER,
      },
    }),
  },
  {
    id: "export-failed-foreign-file",
    group: "rooms/export",
    title: "Ausgabe: stopped before writing, because a file of the person's own has the name of one it would write",
    render: showExportRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: createWireError("media/export.foreignFileInFolder", {
          folderName: "2026-09-14_Wochenmarkt",
          fileName: "LIESMICH.html",
        }),
        exportFiles: [],
        targetExportFolder: EXPORT_FOLDER,
        missingBytes: null,
        pathToFix: `${SESSION_EXPORT_FOLDER}/LIESMICH.html`,
      },
    }),
  },
  {
    id: "export-failed-changed-file",
    group: "rooms/export",
    title:
      "Ausgabe: stopped before writing, because the person changed a file of the last export that it would replace",
    render: showExportRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: createWireError("media/export.changedFileInFolder", {
          folderName: "2026-09-14_Wochenmarkt",
          fileName: "2026-09-14_Wochenmarkt.docx",
        }),
        exportFiles: [],
        targetExportFolder: EXPORT_FOLDER,
        missingBytes: null,
        pathToFix: `${SESSION_EXPORT_FOLDER}/2026-09-14_Wochenmarkt.docx`,
      },
    }),
  },
  {
    id: "export-one-time-folder",
    group: "rooms/export",
    title: "Ausgabe: another folder chosen for the next export only, nothing started yet",
    render: showExportRoom({
      sessionExportOverview: { ...CURRENT_OVERVIEW, oneTimeExportFolder: "/Volumes/USB-Stick/Für das Archiv" },
    }),
  },
  {
    id: "export-one-time-folder-failed",
    group: "rooms/export",
    title: "Ausgabe: failed in the folder chosen for this one time",
    render: showExportRoom({
      sessionExportOverview: { oneTimeExportFolder: "/Volumes/USB-Stick/Für das Archiv" },
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: createWireError("media/write-check.fileOpenElsewhere", { file: "2026-09-14_Wochenmarkt.docx" }),
        exportFiles: [],
        targetExportFolder: "/Volumes/USB-Stick/Für das Archiv",
        missingBytes: null,
        pathToFix: "/Volumes/USB-Stick/Für das Archiv/2026-09-14_Wochenmarkt/2026-09-14_Wochenmarkt.docx",
      },
    }),
  },
];

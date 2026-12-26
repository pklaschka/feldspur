/**
 * States of the gallery for the room “Ausgabe”: the seven screens of the design (`ordner*`), a session with nothing to
 * export, the export folder not chosen or gone, the check of the folder, and the card of a running export in the rail.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { createExportStandIns, type ExportStandInOptions } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import {
  createPlannedExportFiles,
  CURRENT_OVERVIEW,
  LAST_EXPORT,
  LAST_EXPORT_ONLY_TEXT,
  NO_SPACE,
  EXPORT_ELSEWHERE,
  EXPORT_RUN,
  SESSION_EXPORT_FOLDER,
  WRITTEN,
} from "./export-fixture.ts";
import { ENDED_EXPORT_STATES } from "./export-ended.tsx";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/export`;

/** The seven screens of the design. */
const DESIGN_STATES: readonly GalleryState[] = [
  {
    id: "export-first",
    design: "ordner-erste",
    group: "rooms/export",
    title: "Ausgabe: never exported, video settings open",
    render: showRoom({ sessionExportOverview: { montageId: "FS-53SQ-NM6H-MSXX" } }),
  },
  {
    id: "export-stale",
    design: "ordner",
    group: "rooms/export",
    title: "Ausgabe: last export outdated, everything is rewritten",
    render: showRoom({
      sessionExportOverview: {
        montageId: "FS-53SQ-NM6H-MSXX",
        plannedExportFiles: createPlannedExportFiles([]),
        montageVideoEstimate: { sizeBytes: 2.1e9, renderDurationMs: toMilliseconds({ minutes: 19 }) },
        nextExportDurationMs: toMilliseconds({ minutes: 20 }),
        lastExport: LAST_EXPORT,
      },
    }),
  },
  {
    id: "export-running",
    design: "ordner-laeuft",
    group: "rooms/export",
    title: "Ausgabe: an export runs, the montage video is being written",
    render: showRoom({
      exportRun: EXPORT_RUN,
      sessionExportOverview: { plannedExportFiles: createPlannedExportFiles([]) },
    }),
  },
  {
    id: "export-running-last-seconds",
    group: "rooms/export",
    title: "Ausgabe: an export runs, less than a minute remains",
    render: showRoom({
      exportRun: { ...EXPORT_RUN, doneFraction: 0.93, remainingDurationMs: toMilliseconds({ seconds: 40 }) },
    }),
  },
  {
    id: "export-finished",
    design: "ordner-fertig",
    group: "rooms/export",
    title: "Ausgabe: just finished, “Der Ordner steht.”",
    render: showRoom({ sessionExportOverview: CURRENT_OVERVIEW, sessionExportOutcome: WRITTEN }),
  },
  {
    id: "export-no-space",
    design: "ordner-fehler",
    group: "rooms/export",
    title: "Ausgabe: failed, space is missing for the montage video",
    render: showRoom({ sessionExportOutcome: NO_SPACE }),
  },
  {
    id: "export-only-text",
    design: "ordner-nur-text",
    group: "rooms/export",
    title: "Ausgabe: only text changed, the montage video stays",
    render: showRoom({
      sessionExportOverview: {
        montageId: "FS-53SQ-KK2P-MSXX",
        plannedExportFiles: createPlannedExportFiles(["documentVariables", "companionLog", "montageVideo"]),
        montageVideoEstimate: { sizeBytes: 2.1e9, renderDurationMs: toMilliseconds({ minutes: 19 }) },
        nextExportDurationMs: toMilliseconds({ minutes: 1 }),
        lastExport: LAST_EXPORT_ONLY_TEXT,
      },
    }),
  },
  {
    id: "export-without-video",
    design: "ordner-ohne-video",
    group: "rooms/export",
    title: "Ausgabe: never exported, montage video not chosen",
    render: showRoom({
      projectExportDefaults: { video: false, viewer: false },
      sessionExportOverview: { montageId: "FS-53SQ-NM6H-MSXX", nextExportDurationMs: toMilliseconds({ minutes: 1 }) },
    }),
  },
];

/** What the design has no screen of, besides the ways an export can end (`export-ended.tsx`). */
const FURTHER_STATES: readonly GalleryState[] = [
  {
    id: "export-current",
    group: "rooms/export",
    title: "Ausgabe: exported and still current, opened later",
    render: showRoom({ sessionExportOverview: CURRENT_OVERVIEW }),
  },
  {
    id: "export-stale-deletes",
    group: "rooms/export",
    title: "Ausgabe: outdated, files are gone from the folder and others will be deleted",
    render: showRoom({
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
    id: "export-new-folder",
    group: "rooms/export",
    title: "Ausgabe: another export folder was chosen, nothing lies there yet",
    render: showRoom({
      projectExportDefaults: { exportFolder: "/Volumes/Feld/Abgabe" },
      sessionExportOverview: { montageId: "FS-53SQ-NM6H-MSXX", lastExportElsewhere: EXPORT_ELSEWHERE },
    }),
  },
  {
    id: "export-current-settings-open",
    group: "rooms/export",
    title: "Ausgabe: current, video settings opened with “Ändern”",
    render: showAfterSteps(
      [{ click: "main button[aria-expanded][aria-controls]" }],
      showRoom({ sessionExportOverview: CURRENT_OVERVIEW }),
    ),
  },
  {
    id: "export-current-without-checksums",
    group: "rooms/export",
    title: "Ausgabe: current, exported without a checksum list",
    render: showRoom({
      projectExportDefaults: { manifest: false },
      sessionExportOverview: {
        ...CURRENT_OVERVIEW,
        plannedExportFiles: CURRENT_OVERVIEW?.plannedExportFiles?.map((plannedExportFile) =>
          plannedExportFile.exportFileKind === "checksumList"
            ? { ...plannedExportFile, isChosen: false }
            : plannedExportFile,
        ),
        lastExport: {
          ...LAST_EXPORT,
          ...CURRENT_OVERVIEW?.lastExport,
          fileCount: 7,
          exportFileKindsInFolder: LAST_EXPORT.exportFileKindsInFolder.filter(
            (exportFileKind) => exportFileKind !== "checksumList",
          ),
        },
      },
    }),
  },
  {
    id: "export-cancelling",
    group: "rooms/export",
    title: "Ausgabe: an export is being cancelled",
    render: showRoom({ exportRun: { ...EXPORT_RUN, isCancelling: true } }),
  },
  {
    id: "export-checking-originals",
    group: "rooms/export",
    title: "Ausgabe: an export starts, the originals are being checked",
    render: showRoom({
      exportRun: {
        ...EXPORT_RUN,
        exportProgress: {
          exportStep: "originalsCheck",
          done: 12.4e9,
          total: 38.2e9,
          exportFiles: null,
          montagePosition: null,
        },
        originalsCheckCounts: null,
        doneFraction: 0.02,
        remainingDurationMs: null,
      },
    }),
  },
  {
    id: "export-other-session-running",
    group: "rooms/export",
    title: "Ausgabe: another session is being exported",
    render: showRoom({ exportRun: { ...EXPORT_RUN, sessionId: "another-session" } }),
  },
  {
    id: "export-nothing-timed",
    group: "rooms/export",
    title: "Ausgabe: nothing to export, no file has a time of day",
    render: showRoom({ sessionExportOverview: { exportability: "nothingTimed" } }),
  },
  {
    id: "export-only-context",
    group: "rooms/export",
    title: "Ausgabe: nothing to export, only context material",
    render: showRoom({ sessionExportOverview: { exportability: "onlyContext" } }),
  },
  {
    id: "export-only-pauses",
    group: "rooms/export",
    title: "Ausgabe: nothing to export, every episode was taken out by hand",
    render: showRoom({ sessionExportOverview: { exportability: "onlyPauses" } }),
  },
  {
    id: "export-folder-not-chosen",
    group: "rooms/export",
    title: "Ausgabe: no export folder chosen yet",
    render: showRoom({ projectExportDefaults: { exportFolder: null } }),
  },
  {
    id: "export-folder-missing",
    group: "rooms/export",
    title: "Ausgabe: the export folder is not reachable",
    render: showRoom({ sessionExportOverview: { exportFolderReadiness: "missing" } }),
  },
  {
    id: "export-loading",
    group: "rooms/export",
    title: "Ausgabe: while the overview loads",
    render: showApp(ROOM, { ...createExportStandIns(), getSessionExportOverview: () => new Promise(() => {}) }),
  },
  {
    id: "export-load-failed",
    group: "rooms/export",
    title: "Ausgabe: the overview cannot be loaded",
    render: showApp(ROOM, {
      ...createExportStandIns(),
      getSessionExportOverview: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
    }),
  },
  {
    id: "export-video-settings-open",
    group: "rooms/export",
    title: "Ausgabe: outdated, video settings opened with “Ändern”",
    render: showAfterSteps(
      [{ click: "main button[aria-expanded][aria-controls]" }],
      showRoom({
        sessionExportOverview: { plannedExportFiles: createPlannedExportFiles([]), lastExport: LAST_EXPORT },
      }),
    ),
  },
  {
    id: "export-folder-check-running",
    group: "rooms/export",
    title: "Ausgabe: the checksums of the export folder are being checked",
    render: showRoom({
      sessionExportOverview: CURRENT_OVERVIEW,
      exportFolderCheckRun: { folder: SESSION_EXPORT_FOLDER, doneCount: 3, totalCount: 8, isCancelling: false },
    }),
  },
  {
    id: "export-folder-check-deviations",
    group: "rooms/export",
    title: "Ausgabe: the check of the export folder found deviations",
    render: showAfterSteps(
      [{ click: "main button[data-export-folder-check]" }],
      showRoom({
        sessionExportOverview: CURRENT_OVERVIEW,
        folderCheck: {
          folder: SESSION_EXPORT_FOLDER,
          listedFileCount: 8,
          unchangedFileCount: 6,
          missingFileNames: ["Viewer.html"],
          changedFileNames: ["Einsatztranskript.docx"],
          unlistedFileNames: ["Notizen.txt"],
        },
      }),
    ),
  },
  {
    id: "export-rail-card",
    group: "rooms/export",
    title: "Rail: card of a running export, seen from another room",
    render: showRoom({ exportRun: EXPORT_RUN }, `/session/${SESSION_ID}/timeline`),
  },
];

/** All states of the room “Ausgabe”. */
export const EXPORT_GALLERY_STATES: readonly GalleryState[] = [
  ...DESIGN_STATES,
  ...ENDED_EXPORT_STATES,
  ...FURTHER_STATES,
];

/** The room with what the main process would answer in this case. */
function showRoom(options: ExportStandInOptions = {}, at = ROOM) {
  return showApp(at, createExportStandIns(options));
}

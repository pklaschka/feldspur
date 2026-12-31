/**
 * Sample data of the gallery for the room “Ausgabe”: the last export, a running one, and the ways one can end, with
 * the folder, the sizes and the montage IDs of the design.
 */
import { toMilliseconds } from "@feldspur/core/time";
import type { WireError } from "@feldspur/core/errors";
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ExportFileKind,
  ExportFileProgress,
  ExportFileState,
  LastSessionExport,
  ExportRun,
  PlannedExportFile,
  SessionExportOutcomeWithoutStartDefaults,
} from "../../../shared/api.ts";
import { createExportStandIns, type ExportStandInOptions } from "../../platform/index.ts";
import { showApp } from "../acting.tsx";
import { SESSION_ID, SESSION_VIEW } from "../fixtures.ts";
import { getSessionPlainDateTimeMs } from "../material/material-fixture.ts";

/** The export folder of the project. */
export const EXPORT_FOLDER = "/Volumes/Feld/Ausgabe";
/** The folder of the session inside the export folder. */
export const SESSION_EXPORT_FOLDER = `${EXPORT_FOLDER}/2026-09-14_Wochenmarkt`;

/** The sizes of the files as the design shows them. */
const FILE_SIZE_BYTES: Record<ExportFileKind, number> = {
  sessionTranscript: 1.8e6,
  documentVariables: 9e3,
  companionLog: 14e3,
  montageVideo: 2.1e9,
  viewer: 2.4e6,
  readme: 40e3,
  changeLog: 88e3,
  checksumList: 2e3,
  roCrate: 9e3,
  originals: 38.2e9,
  editList: 30e3,
};

/** The eight files a project exports as it is created. */
const CHOSEN_EXPORT_FILE_KINDS: readonly ExportFileKind[] = [
  "sessionTranscript",
  "documentVariables",
  "companionLog",
  "montageVideo",
  "viewer",
  "readme",
  "changeLog",
  "checksumList",
];

const ALL_EXPORT_FILE_KINDS = Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[];

/** An export of two days after the session; a transcript was imported and a clock set since. */
export const LAST_EXPORT: LastSessionExport = {
  exportedAt: "2026-09-16T16:20:00Z",
  folder: SESSION_EXPORT_FOLDER,
  montageId: "FS-53SQ-KK2P-9RTA",
  fileCount: 8,
  totalSizeBytes: 2.1e9,
  sizeBytesByExportFileKind: Object.fromEntries(
    CHOSEN_EXPORT_FILE_KINDS.map((exportFileKind) => [exportFileKind, FILE_SIZE_BYTES[exportFileKind]]),
  ),
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  exportFileKindsInFolder: [...CHOSEN_EXPORT_FILE_KINDS],
  missingFileNames: [],
  staleReasons: [
    {
      staleReasonKind: "transcriptLinesChanged",
      sourceLabel: "V-02",
      addedLineCount: 12,
      changedLineCount: 0,
      removedLineCount: 0,
    },
    {
      staleReasonKind: "deviceClockChanged",
      deviceLabel: "Kamera Stativ",
      beforeOffsetMs: toMilliseconds({ minutes: 2, seconds: 45 }),
      nowOffsetMs: toMilliseconds({ minutes: 2, seconds: 47 }),
    },
  ],
  montageIdChange: { videoBlocks: true, textBlock: true },
};

/** The last export when only text changed since: the montage video still matches. */
export const LAST_EXPORT_ONLY_TEXT: LastSessionExport = {
  ...LAST_EXPORT,
  staleReasons: LAST_EXPORT.staleReasons.slice(0, 1),
  montageIdChange: { videoBlocks: false, textBlock: true },
};

const ORIGINALS_CHECK_COUNTS = { unchangedCount: 21, missingCount: 2, changedCount: 0 };

/** An export of this session at the montage video, with three files in the folder. */
export const EXPORT_RUN: ExportRun = {
  exportRunKind: "session",
  sessionId: SESSION_ID,
  isCancelling: false,
  exportProgress: {
    exportStep: "montageVideo",
    done: 14,
    total: 46,
    exportFiles: createExportFiles(3, "active"),
    montagePosition: {
      renderSegmentNumber: 14,
      renderSegmentCount: 46,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(13, 45),
    },
  },
  originalsCheckCounts: ORIGINALS_CHECK_COUNTS,
  doneFraction: 0.38,
  remainingDurationMs: toMilliseconds({ minutes: 12 }),
  projectSessions: null,
};

/** An export that just finished, with two originals missing. */
export const WRITTEN: Extract<SessionExportOutcomeWithoutStartDefaults, { outcomeKind: "written" }> = {
  outcomeKind: "written",
  folder: SESSION_EXPORT_FOLDER,
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  originalsCheckCounts: ORIGINALS_CHECK_COUNTS,
  formerSessionExportFolder: null,
};

/** An export that matches the session as it is. */
export const CURRENT_EXPORT: LastSessionExport = {
  ...LAST_EXPORT,
  exportedAt: "2026-11-30T13:32:00Z",
  montageId: "FS-53SQ-NM6H-MSXX",
  staleReasons: [],
  montageIdChange: { videoBlocks: false, textBlock: false },
};

/** The session as it is right after an export: everything lies in the folder and matches. */
export const CURRENT_OVERVIEW: ExportStandInOptions["sessionExportOverview"] = {
  montageId: "FS-53SQ-NM6H-MSXX",
  plannedExportFiles: createPlannedExportFiles(CHOSEN_EXPORT_FILE_KINDS),
  lastExport: CURRENT_EXPORT,
};

/** The export right now, in a folder that is not the project's export folder. */
export const EXPORT_ELSEWHERE: LastSessionExport = {
  ...CURRENT_EXPORT,
  folder: "/Volumes/Archiv/Weitergabe/2026-09-14_Wochenmarkt",
};

/** An export that stopped at the montage video for lack of space; three files are written. */
export const NO_SPACE: Extract<SessionExportOutcomeWithoutStartDefaults, { outcomeKind: "failed" }> = {
  outcomeKind: "failed",
  error: createWireError("media/export.notEnoughSpace", { missingBytes: 1.2e9, forWhat: "montageVideo" }),
  exportFiles: createExportFiles(3, "failed"),
  targetExportFolder: EXPORT_FOLDER,
  missingBytes: 1.2e9,
  pathToFix: null,
};

const [FIRST_SOURCE, SECOND_SOURCE] = SESSION_VIEW.sources;

/** An export the originals check holds: one file is gone, one has changed. */
export const HELD: SessionExportOutcomeWithoutStartDefaults = {
  outcomeKind: "held",
  targetExportFolder: EXPORT_FOLDER,
  originalsCheck: {
    checks: [
      { sourceId: FIRST_SOURCE!.id, state: "missing", mismatch: { kind: "notFound" } },
      { sourceId: SECOND_SOURCE!.id, state: "changed", mismatch: { kind: "checksum" } },
    ],
    blocking: [],
    warnings: [FIRST_SOURCE!.id, SECOND_SOURCE!.id],
  },
};

/** The list of files of a session that was exported: `keptKinds` still match, every other chosen file is rewritten. */
export function createPlannedExportFiles(keptExportFileKinds: readonly ExportFileKind[]): PlannedExportFile[] {
  return ALL_EXPORT_FILE_KINDS.map((exportFileKind) => {
    const isChosen = CHOSEN_EXPORT_FILE_KINDS.includes(exportFileKind);
    return {
      exportFileKind,
      isChosen,
      nextAction: !isChosen ? "none" : keptExportFileKinds.includes(exportFileKind) ? "keep" : "write",
      sizeBytes: FILE_SIZE_BYTES[exportFileKind],
      isSizeEstimated: !isChosen,
    };
  });
}

/** The files of a running or ended export: the first `doneCount` lie in the folder, the next has `nextState`. */
export function createExportFiles(doneCount: number, nextState: ExportFileState): ExportFileProgress[] {
  return CHOSEN_EXPORT_FILE_KINDS.map((exportFileKind, index) => ({
    exportFileKind,
    name: exportFileKind,
    state: index < doneCount ? "done" : index === doneCount ? nextState : "pending",
    sizeBytes: index < doneCount ? FILE_SIZE_BYTES[exportFileKind] : null,
  }));
}

/** An error as the main process reports it in an outcome. */
export function createWireError(code: string, params: WireError["params"]): WireError {
  return {
    code,
    origin: code.split(".")[0]!,
    kind: "outside",
    params,
    message: `${code} ${JSON.stringify(params)}`,
  };
}

/** Shows the room with what the main process would answer in this case. */
export function showExportRoom(options: ExportStandInOptions = {}, at = `/session/${SESSION_ID}/export`) {
  return showApp(at, createExportStandIns(options));
}

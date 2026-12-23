/**
 * States of the gallery for the room “Ausgabe”: the seven screens of the design (`ordner*`), the ways an export can
 * stop (held by the originals check, cancelled, failed for another reason), a session with nothing to export, the
 * output folder not chosen or gone, the check of the folder, and the card of a running export in the rail.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ExportFileKind,
  ExportFileProgress,
  ExportFileState,
  LastSessionExport,
  OutputRun,
  PlannedExportFile,
  SessionOutputOutcome,
} from "../../shared/api.ts";
import type { WireError } from "@feldspur/core/errors";
import { createOutputStandIns, type OutputStandInOptions } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { SESSION_ID, VIEW } from "./fixtures.ts";
import { getSessionPlainDateTimeMs } from "./material-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/output`;
const OUTPUT_DIR = "/Volumes/Feld/Ausgabe";
const SESSION_OUTPUT_DIR = `${OUTPUT_DIR}/2026-09-14_Wochenmarkt`;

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
const CHOSEN_FILE_KINDS: readonly ExportFileKind[] = [
  "sessionTranscript",
  "documentVariables",
  "companionLog",
  "montageVideo",
  "viewer",
  "readme",
  "changeLog",
  "checksumList",
];

const ALL_FILE_KINDS = Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[];

/** The list of files of a session that was exported: `keptKinds` still match, every other chosen file is rewritten. */
const createPlannedExportFiles = (keptKinds: readonly ExportFileKind[]): PlannedExportFile[] =>
  ALL_FILE_KINDS.map((kind) => {
    const isChosen = CHOSEN_FILE_KINDS.includes(kind);
    return {
      kind,
      isChosen,
      nextAction: !isChosen ? "none" : keptKinds.includes(kind) ? "keep" : "write",
      sizeBytes: FILE_SIZE_BYTES[kind],
      isSizeEstimated: !isChosen,
    };
  });

/** The files of a running or ended export: the first `doneCount` lie in the folder, the next has `nextState`. */
const createExportFiles = (doneCount: number, nextState: ExportFileState): ExportFileProgress[] =>
  CHOSEN_FILE_KINDS.map((kind, index) => ({
    kind,
    name: kind,
    state: index < doneCount ? "done" : index === doneCount ? nextState : "pending",
  }));

const LAST_EXPORT: LastSessionExport = {
  exportedAt: "2026-09-16T16:20:00Z",
  dir: SESSION_OUTPUT_DIR,
  montageId: "FS-53SQ-KK2P-9RTA",
  fileCount: 8,
  totalSizeBytes: 2.1e9,
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  fileKindsInFolder: [...CHOSEN_FILE_KINDS],
  missingFileNames: [],
  changeReasons: [
    {
      kind: "changeLogSteps",
      newestStep: { step: 41, at: "2026-09-17T09:12:00Z", label: "Transkript von V-02 importiert", changes: [] },
      stepCount: 1,
    },
    {
      kind: "changeLogSteps",
      newestStep: { step: 44, at: "2026-09-17T09:40:00Z", label: "Uhr von Kamera Stativ gestellt", changes: [] },
      stepCount: 1,
    },
  ],
  montageIdChange: { videoBlocks: true, textBlock: true },
};

/** The last export when only text changed since: the montage video still matches. */
const LAST_EXPORT_ONLY_TEXT: LastSessionExport = {
  ...LAST_EXPORT,
  changeReasons: LAST_EXPORT.changeReasons.slice(0, 1),
  montageIdChange: { videoBlocks: false, textBlock: true },
};

const ORIGINALS_CHECK_COUNTS = { unchangedCount: 21, missingCount: 2, changedCount: 0 };

/** An export of this session at the montage video, with three files in the folder. */
const OUTPUT_RUN: OutputRun = {
  kind: "session",
  sessionId: SESSION_ID,
  isCancelling: false,
  exportProgress: {
    step: "montageVideo",
    done: 14,
    total: 46,
    exportFiles: createExportFiles(3, "active"),
    montagePosition: {
      part: 14,
      parts: 46,
      plainDateTimeMs: getSessionPlainDateTimeMs(10, 41),
      endPlainDateTimeMs: getSessionPlainDateTimeMs(13, 45),
    },
  },
  originalsCheckCounts: ORIGINALS_CHECK_COUNTS,
  doneFraction: 0.38,
  remainingDurationMs: toMilliseconds({ minutes: 12 }),
  projectSessions: null,
};

const createWireError = (code: string, params: WireError["params"]): WireError => ({
  code,
  origin: code.split(".")[0]!,
  kind: "outside",
  params,
  message: `${code} ${JSON.stringify(params)}`,
});

const WRITTEN: SessionOutputOutcome = {
  kind: "written",
  dir: SESSION_OUTPUT_DIR,
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  originalsCheckCounts: ORIGINALS_CHECK_COUNTS,
};

/** The session as it is right after an export: everything lies in the folder and matches. */
const CURRENT_OVERVIEW: OutputStandInOptions["sessionOutputOverview"] = {
  montageId: "FS-53SQ-NM6H-MSXX",
  plannedExportFiles: createPlannedExportFiles(CHOSEN_FILE_KINDS),
  lastExport: {
    ...LAST_EXPORT,
    exportedAt: "2026-11-30T13:32:00Z",
    montageId: "FS-53SQ-NM6H-MSXX",
    changeReasons: [],
    montageIdChange: { videoBlocks: false, textBlock: false },
  },
};

const NO_SPACE: SessionOutputOutcome = {
  kind: "failed",
  error: createWireError("media/export.notEnoughSpace", { missingBytes: 1.2e9, forWhat: "montageVideo" }),
  exportFiles: createExportFiles(3, "failed"),
  parentDir: OUTPUT_DIR,
  missingBytes: 1.2e9,
};

const [FIRST_SOURCE, SECOND_SOURCE] = VIEW.sources;

const HELD: SessionOutputOutcome = {
  kind: "held",
  parentDir: OUTPUT_DIR,
  originalsCheck: {
    checks: [
      { sourceId: FIRST_SOURCE!.id, state: "missing", mismatch: { kind: "notFound" } },
      { sourceId: SECOND_SOURCE!.id, state: "changed", mismatch: { kind: "checksum" } },
    ],
    blocking: [],
    warnings: [FIRST_SOURCE!.id, SECOND_SOURCE!.id],
  },
};

/** The room with what the main process would answer in this case. */
const showRoom = (options: OutputStandInOptions = {}, at = ROOM) => showApp(at, createOutputStandIns(options));

/** The seven screens of the design. */
const DESIGN_STATES: readonly GalleryState[] = [
  {
    id: "output-first",
    design: "ordner-erste",
    group: "rooms/output",
    title: "Ausgabe: never exported, video settings open",
    render: showRoom({ sessionOutputOverview: { montageId: "FS-53SQ-NM6H-MSXX" } }),
  },
  {
    id: "output-stale",
    design: "ordner",
    group: "rooms/output",
    title: "Ausgabe: last export outdated, everything is rewritten",
    render: showRoom({
      sessionOutputOverview: {
        montageId: "FS-53SQ-NM6H-MSXX",
        plannedExportFiles: createPlannedExportFiles([]),
        montageVideoEstimate: { sizeBytes: 2.1e9, renderDurationMs: toMilliseconds({ minutes: 19 }) },
        nextExportDurationMs: toMilliseconds({ minutes: 20 }),
        lastExport: LAST_EXPORT,
      },
    }),
  },
  {
    id: "output-running",
    design: "ordner-laeuft",
    group: "rooms/output",
    title: "Ausgabe: an export runs, the montage video is being written",
    render: showRoom({ outputRun: OUTPUT_RUN }),
  },
  {
    id: "output-finished",
    design: "ordner-fertig",
    group: "rooms/output",
    title: "Ausgabe: just finished, “Der Ordner steht.”",
    render: showRoom({ sessionOutputOverview: CURRENT_OVERVIEW, sessionOutputOutcome: WRITTEN }),
  },
  {
    id: "output-no-space",
    design: "ordner-fehler",
    group: "rooms/output",
    title: "Ausgabe: failed, space is missing for the montage video",
    render: showRoom({ sessionOutputOutcome: NO_SPACE }),
  },
  {
    id: "output-only-text",
    design: "ordner-nur-text",
    group: "rooms/output",
    title: "Ausgabe: only text changed, the montage video stays",
    render: showRoom({
      sessionOutputOverview: {
        montageId: "FS-53SQ-KK2P-MSXX",
        plannedExportFiles: createPlannedExportFiles(["documentVariables", "companionLog", "montageVideo"]),
        montageVideoEstimate: { sizeBytes: 2.1e9, renderDurationMs: toMilliseconds({ minutes: 19 }) },
        nextExportDurationMs: toMilliseconds({ minutes: 1 }),
        lastExport: LAST_EXPORT_ONLY_TEXT,
      },
    }),
  },
  {
    id: "output-without-video",
    design: "ordner-ohne-video",
    group: "rooms/output",
    title: "Ausgabe: never exported, montage video not chosen",
    render: showRoom({
      exportDefaults: { video: false, viewer: false },
      sessionOutputOverview: { montageId: "FS-53SQ-NM6H-MSXX", nextExportDurationMs: toMilliseconds({ minutes: 1 }) },
    }),
  },
];

/** What the design has no screen of. */
const FURTHER_STATES: readonly GalleryState[] = [
  {
    id: "output-current",
    group: "rooms/output",
    title: "Ausgabe: exported and still current, opened later",
    render: showRoom({ sessionOutputOverview: CURRENT_OVERVIEW }),
  },
  {
    id: "output-held",
    group: "rooms/output",
    title: "Ausgabe: the originals check found something, nothing written",
    render: showRoom({ sessionOutputOutcome: HELD }),
  },
  {
    id: "output-cancelled",
    group: "rooms/output",
    title: "Ausgabe: cancelled, three files stay in the folder",
    render: showRoom({ sessionOutputOutcome: { kind: "cancelled", exportFiles: createExportFiles(3, "failed") } }),
  },
  {
    id: "output-failed-other",
    group: "rooms/output",
    title: "Ausgabe: failed for a reason other than space",
    render: showRoom({
      sessionOutputOutcome: {
        kind: "failed",
        error: createWireError("media/write-check.noWriteAccess", { dir: SESSION_OUTPUT_DIR }),
        exportFiles: [],
        parentDir: OUTPUT_DIR,
        missingBytes: null,
      },
    }),
  },
  {
    id: "output-cancelling",
    group: "rooms/output",
    title: "Ausgabe: an export is being cancelled",
    render: showRoom({ outputRun: { ...OUTPUT_RUN, isCancelling: true } }),
  },
  {
    id: "output-checking-originals",
    group: "rooms/output",
    title: "Ausgabe: an export starts, the originals are being checked",
    render: showRoom({
      outputRun: {
        ...OUTPUT_RUN,
        exportProgress: {
          step: "originalsCheck",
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
    id: "output-other-session-running",
    group: "rooms/output",
    title: "Ausgabe: another session is being exported",
    render: showRoom({ outputRun: { ...OUTPUT_RUN, sessionId: "another-session" } }),
  },
  {
    id: "output-nothing-timed",
    group: "rooms/output",
    title: "Ausgabe: nothing to export, no file has a time of day",
    render: showRoom({ sessionOutputOverview: { exportability: "nothingTimed" } }),
  },
  {
    id: "output-only-context",
    group: "rooms/output",
    title: "Ausgabe: nothing to export, only context material",
    render: showRoom({ sessionOutputOverview: { exportability: "onlyContext" } }),
  },
  {
    id: "output-dir-not-chosen",
    group: "rooms/output",
    title: "Ausgabe: no output folder chosen yet",
    render: showRoom({ exportDefaults: { outputDir: null } }),
  },
  {
    id: "output-dir-missing",
    group: "rooms/output",
    title: "Ausgabe: the output folder is not reachable",
    render: showRoom({ sessionOutputOverview: { outputDirState: "missing" } }),
  },
  {
    id: "output-loading",
    group: "rooms/output",
    title: "Ausgabe: while the overview loads",
    render: showApp(ROOM, { ...createOutputStandIns(), getSessionOutputOverview: () => new Promise(() => {}) }),
  },
  {
    id: "output-load-failed",
    group: "rooms/output",
    title: "Ausgabe: the overview cannot be loaded",
    render: showApp(ROOM, {
      ...createOutputStandIns(),
      getSessionOutputOverview: () => Promise.reject(new Error("Beispiel")),
    }),
  },
  {
    id: "output-video-settings-open",
    group: "rooms/output",
    title: "Ausgabe: outdated, video settings opened with “Ändern”",
    render: showAfterSteps(
      [{ click: "main button[aria-expanded][aria-controls]" }],
      showRoom({
        sessionOutputOverview: { plannedExportFiles: createPlannedExportFiles([]), lastExport: LAST_EXPORT },
      }),
    ),
  },
  {
    id: "output-folder-check-running",
    group: "rooms/output",
    title: "Ausgabe: the checksums of the output folder are being checked",
    render: showRoom({
      sessionOutputOverview: CURRENT_OVERVIEW,
      outputFolderCheckRun: { dir: SESSION_OUTPUT_DIR, doneCount: 3, totalCount: 8, isCancelling: false },
    }),
  },
  {
    id: "output-folder-check-deviations",
    group: "rooms/output",
    title: "Ausgabe: the check of the output folder found deviations",
    render: showAfterSteps(
      [{ click: "main button[data-output-folder-check]" }],
      showRoom({
        sessionOutputOverview: CURRENT_OVERVIEW,
        folderCheck: {
          dir: SESSION_OUTPUT_DIR,
          listed: 8,
          ok: 6,
          missing: ["Viewer.html"],
          changed: ["Einsatztranskript.docx"],
          extra: ["Notizen.txt"],
        },
      }),
    ),
  },
  {
    id: "output-rail-card",
    group: "rooms/output",
    title: "Rail: card of a running export, seen from another room",
    render: showRoom({ outputRun: OUTPUT_RUN }, `/session/${SESSION_ID}/timeline`),
  },
];

/** All states of the room “Ausgabe”. */
export const OUTPUT_STATES: readonly GalleryState[] = [...DESIGN_STATES, ...FURTHER_STATES];

/**
 * Stand-ins for the calls of the room “Ausgabe”, the page “Vorgaben für die Ausgabe” and “Alle Einsätze ausgeben”, for
 * tests and the state gallery. They answer with a session that was never exported, and defaults that can be changed;
 * a case says only what differs. The rules of the main process are not repeated here, except the one the list of
 * files is drawn from: the viewer needs the montage video.
 */
import { createPlainDateTimeMs, toMilliseconds } from "@feldspur/core/time";
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ExportDefaults,
  ExportFileKind,
  FolderCheck,
  OutputFolderCheckRun,
  OutputRun,
  PlannedExportFile,
  ProjectExportResult,
  ProjectOutputOverview,
  SessionOutputOutcome,
  SessionOutputOverview,
} from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** The calls `createOutputStandIns` answers. */
type OutputStandIns = Pick<
  Platform,
  | "getExportDefaults"
  | "setExportDefaults"
  | "chooseOutputDir"
  | "getMontageVideoBytesPerHour"
  | "getSessionOutputOverview"
  | "openExportFile"
  | "showSessionOutputDir"
  | "exportSession"
  | "getSessionOutputOutcome"
  | "dismissSessionOutputOutcome"
  | "getOutputRun"
  | "cancelOutputRun"
  | "getProjectOutputOverview"
  | "exportProject"
  | "getProjectOutputOutcome"
  | "dismissProjectOutputOutcome"
  | "openProjectReadme"
  | "showProjectOutputDir"
  | "checkOutputFolder"
  | "getOutputFolderCheckRun"
  | "cancelOutputFolderCheck"
>;

/** What a case says about the export; everything missing is as before the first export. */
export interface OutputStandInOptions {
  exportDefaults?: Partial<ExportDefaults>;
  sessionOutputOverview?: Partial<SessionOutputOverview>;
  projectOutputOverview?: Partial<ProjectOutputOverview>;
  /** The export that runs. */
  outputRun?: OutputRun;
  /** How the last export of every session ended; also what `exportSession` answers. */
  sessionOutputOutcome?: SessionOutputOutcome;
  /** How the last export of all sessions ended; also what `exportProject` answers. */
  projectExportResult?: ProjectExportResult;
  /** The check of an output folder that runs. */
  outputFolderCheckRun?: OutputFolderCheckRun;
  /** What `checkOutputFolder` answers. */
  folderCheck?: FolderCheck;
}

/** The folder of the designs. */
const OUTPUT_DIR = "/Volumes/Feld/Ausgabe";
const MONTAGE_VIDEO_BYTES = 2.1e9;

/** A project's defaults as it is created, with the output folder of the designs. */
const EXPORT_DEFAULTS: ExportDefaults = {
  video: true,
  resolve: false,
  mixAudio: true,
  realtime: true,
  deviceTracks: true,
  viewer: true,
  readme: true,
  changeLog: true,
  manifest: true,
  roCrate: false,
  originals: false,
  videoHeight: 720,
  videoFps: 25,
  videoQuality: "balanced",
  outputDir: OUTPUT_DIR,
  outputLanguage: "de",
};

/** Whether the defaults include a kind of file. */
const IS_FILE_CHOSEN = {
  sessionTranscript: () => true,
  documentVariables: () => true,
  companionLog: () => true,
  montageVideo: ({ video }) => video,
  viewer: ({ video, viewer }) => video && viewer,
  readme: ({ readme }) => readme,
  changeLog: ({ changeLog }) => changeLog,
  checksumList: ({ manifest }) => manifest,
  roCrate: ({ roCrate }) => roCrate,
  originals: ({ originals }) => originals,
  editList: ({ resolve }) => resolve,
} as const satisfies Record<ExportFileKind, (exportDefaults: ExportDefaults) => boolean>;

/** The list of files before the first export: everything chosen is written, only the video's size is estimated. */
const createPlannedExportFiles = (exportDefaults: ExportDefaults): PlannedExportFile[] =>
  (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((kind) => {
    const isChosen = IS_FILE_CHOSEN[kind](exportDefaults);
    const isSizeEstimated = kind === "montageVideo";
    return {
      kind,
      isChosen,
      nextAction: isChosen ? "write" : "none",
      sizeBytes: isSizeEstimated ? MONTAGE_VIDEO_BYTES : null,
      isSizeEstimated,
    };
  });

/** A session with a montage of 3:45 hours that was never exported. */
const createSessionOutputOverview = (exportDefaults: ExportDefaults): SessionOutputOverview => ({
  exportability: "exportable",
  sessionOutputDir: exportDefaults.outputDir
    ? { parentDir: exportDefaults.outputDir, folderName: "2026-09-14_Wochenmarkt" }
    : null,
  outputDirState: exportDefaults.outputDir ? "ready" : "notChosen",
  montageId: "FS-53SQ-NM6H-V2K8",
  plannedExportFiles: createPlannedExportFiles(exportDefaults),
  montageDurationMs: toMilliseconds({ hours: 3, minutes: 45 }),
  formsEpisodes: true,
  sessionTranscriptLineCount: 240,
  firstLinePlainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 9, 57, 12),
  montageVideoEstimate: { sizeBytes: MONTAGE_VIDEO_BYTES, renderDurationMs: null },
  nextExportDurationMs: null,
  lastExport: null,
});

/** The calls of the check of an output folder; without anything said, all eight files are unchanged. */
const createOutputFolderCheckStandIns = (
  options: OutputStandInOptions,
): Pick<OutputStandIns, "checkOutputFolder" | "getOutputFolderCheckRun" | "cancelOutputFolderCheck"> => ({
  checkOutputFolder: async () =>
    options.folderCheck ?? { dir: OUTPUT_DIR, listed: 8, ok: 8, missing: [], changed: [], extra: [] },
  getOutputFolderCheckRun: async () => options.outputFolderCheckRun ?? null,
  cancelOutputFolderCheck: async () => {},
});

/** Every file and folder that is opened is where the last export left it. */
const FOUND_ON_OPENING = {
  openExportFile: async () => true,
  showSessionOutputDir: async () => true,
  openProjectReadme: async () => true,
  showProjectOutputDir: async () => true,
} satisfies Partial<OutputStandIns>;

/**
 * Builds the stand-ins, to be spread into `createFakePlatform`: `createFakePlatform({ ...createOutputStandIns(), … })`.
 * Changed defaults show in the next overview; starting an export answers at once with how the case says it ends.
 */
export function createOutputStandIns(options: OutputStandInOptions = {}): OutputStandIns {
  let exportDefaults: ExportDefaults = { ...EXPORT_DEFAULTS, ...options.exportDefaults };
  let sessionOutputOutcome = options.sessionOutputOutcome ?? null;
  let projectExportResult = options.projectExportResult ?? null;
  const changeExportDefaults = async (patch: Partial<ExportDefaults>): Promise<ExportDefaults> => {
    exportDefaults = { ...exportDefaults, ...patch };
    if (patch.viewer) exportDefaults.video = true;
    else if (patch.video === false) exportDefaults.viewer = false;
    return exportDefaults;
  };
  return {
    getExportDefaults: async () => exportDefaults,
    setExportDefaults: changeExportDefaults,
    chooseOutputDir: () => changeExportDefaults({ outputDir: OUTPUT_DIR }),
    getMontageVideoBytesPerHour: async () => 0.6e9,
    getSessionOutputOverview: async () => ({
      ...createSessionOutputOverview(exportDefaults),
      ...options.sessionOutputOverview,
    }),
    exportSession: async () => {
      sessionOutputOutcome = options.sessionOutputOutcome ?? {
        kind: "written",
        dir: `${OUTPUT_DIR}/2026-09-14_Wochenmarkt`,
        tookDurationMs: toMilliseconds({ minutes: 19 }),
        originalsCheckCounts: null,
      };
      return sessionOutputOutcome;
    },
    getSessionOutputOutcome: async () => sessionOutputOutcome,
    dismissSessionOutputOutcome: async () => {
      sessionOutputOutcome = null;
    },
    getOutputRun: async () => options.outputRun ?? null,
    cancelOutputRun: async () => {},
    getProjectOutputOverview: async () => ({
      outputDir: exportDefaults.outputDir,
      outputDirState: exportDefaults.outputDir ? "ready" : "notChosen",
      sessions: [],
      ...options.projectOutputOverview,
    }),
    exportProject: async () => {
      projectExportResult = options.projectExportResult ?? {
        dir: OUTPUT_DIR,
        sessions: [],
        complete: true,
        files: [],
        cancelled: false,
      };
      return projectExportResult;
    },
    getProjectOutputOutcome: async () => projectExportResult,
    dismissProjectOutputOutcome: async () => {
      projectExportResult = null;
    },
    ...FOUND_ON_OPENING,
    ...createOutputFolderCheckStandIns(options),
  };
}

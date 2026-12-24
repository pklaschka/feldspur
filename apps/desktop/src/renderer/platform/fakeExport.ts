/**
 * Stand-ins for the calls of the room “Ausgabe”, the page “Vorgaben für die Ausgabe” and “Alle Einsätze ausgeben”, for
 * tests and the state gallery. They answer with a session that was never exported, and defaults that can be changed;
 * a case says only what differs. The rules of the main process are not repeated here, except the one the list of
 * files is drawn from: the viewer needs the montage video.
 */
import { createPlainDateTimeMs, toMilliseconds } from "@feldspur/core/time";
import { EXPORT_FILE_KINDS } from "@feldspur/media/export-files";
import type {
  ProjectExportDefaults,
  ExportFileKind,
  FolderCheck,
  ExportFolderCheckRun,
  ExportRun,
  PlannedExportFile,
  ProjectExportOutcome,
  ProjectExportOverview,
  SessionExportEnd,
  SessionExportOutcome,
  SessionExportOverview,
} from "../../shared/api.ts";
import type { Platform } from "./platform.ts";

/** The calls `createExportStandIns` answers. */
type ExportStandIns = Pick<
  Platform,
  | "getProjectExportDefaults"
  | "setProjectExportDefaults"
  | "chooseExportDir"
  | "getMontageVideoBytesPerHour"
  | "getSessionExportOverview"
  | "openExportFile"
  | "showSessionExportDir"
  | "exportSession"
  | "getSessionExportOutcome"
  | "dismissSessionExportOutcome"
  | "getExportRun"
  | "cancelExportRun"
  | "getProjectExportOverview"
  | "exportProject"
  | "getProjectExportOutcome"
  | "dismissProjectExportOutcome"
  | "openProjectReadme"
  | "showProjectExportDir"
  | "checkExportFolder"
  | "getExportFolderCheckRun"
  | "cancelExportFolderCheck"
>;

/** What a case says about the export; everything missing is as before the first export. */
export interface ExportStandInOptions {
  projectExportDefaults?: Partial<ProjectExportDefaults>;
  sessionExportOverview?: Partial<SessionExportOverview>;
  projectExportOverview?: Partial<ProjectExportOverview>;
  /** The export that runs. */
  exportRun?: ExportRun;
  /** How the last export of every session ended, started with the first defaults; also what `exportSession` answers. */
  sessionExportOutcome?: SessionExportEnd;
  /** How the last export of all sessions ended; also what `exportProject` answers. */
  projectExportOutcome?: ProjectExportOutcome;
  /** The check of an export folder that runs. */
  exportFolderCheckRun?: ExportFolderCheckRun;
  /** What `checkExportFolder` answers. */
  folderCheck?: FolderCheck;
}

/** The folder of the designs. */
const EXPORT_DIR = "/Volumes/Feld/Ausgabe";
const MONTAGE_VIDEO_BYTES = 2.1e9;

/** A project's defaults as it is created, with the export folder of the designs. */
const PROJECT_EXPORT_DEFAULTS: ProjectExportDefaults = {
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
  exportDir: EXPORT_DIR,
  exportLanguage: "de",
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
} as const satisfies Record<ExportFileKind, (projectExportDefaults: ProjectExportDefaults) => boolean>;

/** The list of files before the first export: everything chosen is written, only the video's size is estimated. */
const createPlannedExportFiles = (projectExportDefaults: ProjectExportDefaults): PlannedExportFile[] =>
  (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((kind) => {
    const isChosen = IS_FILE_CHOSEN[kind](projectExportDefaults);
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
const createSessionExportOverview = (projectExportDefaults: ProjectExportDefaults): SessionExportOverview => ({
  exportability: "exportable",
  sessionExportDir: projectExportDefaults.exportDir
    ? { parentDir: projectExportDefaults.exportDir, folderName: "2026-09-14_Wochenmarkt" }
    : null,
  exportDirState: projectExportDefaults.exportDir ? "ready" : "notChosen",
  montageId: "FS-53SQ-NM6H-V2K8",
  plannedExportFiles: createPlannedExportFiles(projectExportDefaults),
  montageDurationMs: toMilliseconds({ hours: 3, minutes: 45 }),
  formsEpisodes: true,
  sessionTranscriptLineCount: 240,
  firstSessionTranscriptLinePlainDateTimeMs: createPlainDateTimeMs(2026, 9, 14, 9, 57, 12),
  montageVideoEstimate: { sizeBytes: MONTAGE_VIDEO_BYTES, renderDurationMs: null },
  nextExportDurationMs: null,
  lastExport: null,
  lastExportElsewhere: null,
});

/** The calls of the check of an export folder; without anything said, all eight files are unchanged. */
const createExportFolderCheckStandIns = (
  options: ExportStandInOptions,
): Pick<ExportStandIns, "checkExportFolder" | "getExportFolderCheckRun" | "cancelExportFolderCheck"> => ({
  checkExportFolder: async () =>
    options.folderCheck ?? {
      dir: EXPORT_DIR,
      listedFileCount: 8,
      unchangedFileCount: 8,
      missingFileNames: [],
      changedFileNames: [],
      unlistedFileNames: [],
    },
  getExportFolderCheckRun: async () => options.exportFolderCheckRun ?? null,
  cancelExportFolderCheck: async () => {},
});

/** An export without anything said about how it ends. */
const WRITTEN: SessionExportEnd = {
  kind: "written",
  dir: `${EXPORT_DIR}/2026-09-14_Wochenmarkt`,
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  originalsCheckCounts: null,
  formerSessionExportDir: null,
};

/** How an export ended that started with these defaults. */
const endExport = (
  sessionExportEnd: SessionExportEnd,
  { exportDir, videoHeight }: ProjectExportDefaults,
): SessionExportOutcome => ({ ...sessionExportEnd, startDefaults: { exportDir, videoHeight } });

/** Every file and folder that is opened is where the last export left it. */
const FOUND_ON_OPENING = {
  openExportFile: async () => true,
  showSessionExportDir: async () => true,
  openProjectReadme: async () => true,
  showProjectExportDir: async () => true,
} satisfies Partial<ExportStandIns>;

/**
 * Builds the stand-ins, to be spread into `createFakePlatform`: `createFakePlatform({ ...createExportStandIns(), … })`.
 * Changed defaults show in the next overview; starting an export answers at once with how the case says it ends.
 */
export function createExportStandIns(options: ExportStandInOptions = {}): ExportStandIns {
  let projectExportDefaults: ProjectExportDefaults = { ...PROJECT_EXPORT_DEFAULTS, ...options.projectExportDefaults };
  let sessionExportOutcome = options.sessionExportOutcome
    ? endExport(options.sessionExportOutcome, projectExportDefaults)
    : null;
  let projectExportOutcome = options.projectExportOutcome ?? null;
  const changeProjectExportDefaults = async (patch: Partial<ProjectExportDefaults>): Promise<ProjectExportDefaults> => {
    projectExportDefaults = { ...projectExportDefaults, ...patch };
    if (patch.viewer) projectExportDefaults.video = true;
    else if (patch.video === false) projectExportDefaults.viewer = false;
    return projectExportDefaults;
  };
  return {
    getProjectExportDefaults: async () => projectExportDefaults,
    setProjectExportDefaults: changeProjectExportDefaults,
    chooseExportDir: () => changeProjectExportDefaults({ exportDir: EXPORT_DIR }),
    getMontageVideoBytesPerHour: async () => 0.6e9,
    getSessionExportOverview: async () => ({
      ...createSessionExportOverview(projectExportDefaults),
      ...options.sessionExportOverview,
    }),
    exportSession: async () => {
      sessionExportOutcome = endExport(options.sessionExportOutcome ?? WRITTEN, projectExportDefaults);
      return sessionExportOutcome;
    },
    getSessionExportOutcome: async () => sessionExportOutcome,
    dismissSessionExportOutcome: async () => {
      sessionExportOutcome = null;
    },
    getExportRun: async () => options.exportRun ?? null,
    cancelExportRun: async () => {},
    getProjectExportOverview: async () => ({
      exportDir: projectExportDefaults.exportDir,
      exportDirState: projectExportDefaults.exportDir ? "ready" : "notChosen",
      sessions: [],
      ...options.projectExportOverview,
    }),
    exportProject: async () => {
      projectExportOutcome = options.projectExportOutcome ?? {
        dir: EXPORT_DIR,
        sessions: [],
        isComplete: true,
        files: [],
        exportDirError: null,
      };
      return projectExportOutcome;
    },
    getProjectExportOutcome: async () => projectExportOutcome,
    dismissProjectExportOutcome: async () => {
      projectExportOutcome = null;
    },
    ...FOUND_ON_OPENING,
    ...createExportFolderCheckStandIns(options),
  };
}

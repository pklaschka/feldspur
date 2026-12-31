/**
 * MOCK FUNCTIONS ONLY, FOR TESTS AND THE STATE GALLERY. NOTHING HERE RUNS IN THE REAL APP, SO IT NEED NOT BE REVIEWED.
 *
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
  SessionExportOutcomeWithoutStartDefaults,
  SessionExportOutcome,
  SessionExportOverview,
} from "../../../shared/api/index.ts";
import type { Platform } from "../platform.ts";

/** What a case says about the export; everything missing is as before the first export. */
export interface ExportStandInOptions {
  projectExportDefaults?: Partial<ProjectExportDefaults>;
  sessionExportOverview?: Partial<SessionExportOverview>;
  projectExportOverview?: Partial<ProjectExportOverview>;
  /** The export that runs. */
  exportRun?: ExportRun;
  /** How the last export of every session ended, started with the first defaults; also what `exportSession` answers. */
  sessionExportOutcome?: SessionExportOutcomeWithoutStartDefaults;
  /** How the last export of all sessions ended; also what `exportProject` answers. */
  projectExportOutcome?: ProjectExportOutcome;
  /** The folder the person picks for one export; missing: the dialog is cancelled. */
  chosenOneTimeExportFolder?: string;
  /** The check of an export folder that runs. */
  exportFolderCheckRun?: ExportFolderCheckRun;
  /** What `checkExportFolder` answers. */
  folderCheck?: FolderCheck;
}

/** The calls `createExportStandIns` answers. */
type ExportStandIns = Pick<
  Platform,
  | "getProjectExportDefaults"
  | "setProjectExportDefaults"
  | "chooseExportFolder"
  | "getMontageVideoBytesPerHour"
  | "getSessionExportOverview"
  | "openExportFile"
  | "showSessionExportFolder"
  | "chooseOneTimeExportFolder"
  | "forgetOneTimeExportFolder"
  | "showPathToFix"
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
  | "showProjectExportFolder"
  | "checkExportFolder"
  | "getExportFolderCheckRun"
  | "cancelExportFolderCheck"
>;

/** The folder of the designs. */
const EXPORT_FOLDER = "/Volumes/Feld/Ausgabe";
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
  exportFolder: EXPORT_FOLDER,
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

/** An export without anything said about how it ends. */
const WRITTEN: SessionExportOutcomeWithoutStartDefaults = {
  outcomeKind: "written",
  folder: `${EXPORT_FOLDER}/2026-09-14_Wochenmarkt`,
  tookDurationMs: toMilliseconds({ minutes: 19 }),
  originalsCheckCounts: null,
  formerSessionExportFolder: null,
};

/** Every file and folder that is opened is where the last export left it. */
const FOUND_ON_OPENING = {
  openExportFile: async () => true,
  showSessionExportFolder: async () => true,
  showPathToFix: async () => true,
  openProjectReadme: async () => true,
  showProjectExportFolder: async () => true,
} satisfies Partial<ExportStandIns>;

/**
 * Builds the stand-ins, to be spread into `createMockPlatform`: `createMockPlatform({ ...createExportStandIns(), … })`.
 * Changed defaults show in the next overview; starting an export answers at once with how the case says it ends.
 */
export function createExportStandIns(options: ExportStandInOptions = {}): ExportStandIns {
  let projectExportDefaults: ProjectExportDefaults = { ...PROJECT_EXPORT_DEFAULTS, ...options.projectExportDefaults };
  let sessionExportOutcome = options.sessionExportOutcome
    ? endExport(options.sessionExportOutcome, projectExportDefaults)
    : null;
  const getDefaults = () => projectExportDefaults;
  const { oneTimeExportFolderStandIns, getOneTimeOverview } = createOneTimeExportFolderStandIns(
    options,
    getDefaults,
    // As the main process does: how an export into the same folder stopped is forgotten.
    (oneTimeExportFolder) => {
      if (!sessionExportOutcome || sessionExportOutcome.outcomeKind === "written") return;
      if (sessionExportOutcome.targetExportFolder === oneTimeExportFolder) sessionExportOutcome = null;
    },
  );
  const changeProjectExportDefaults = async (patch: Partial<ProjectExportDefaults>): Promise<ProjectExportDefaults> => {
    projectExportDefaults = { ...projectExportDefaults, ...patch };
    if (patch.viewer) projectExportDefaults.video = true;
    else if (patch.video === false) projectExportDefaults.viewer = false;
    return projectExportDefaults;
  };
  return {
    getProjectExportDefaults: async () => projectExportDefaults,
    setProjectExportDefaults: changeProjectExportDefaults,
    chooseExportFolder: () => changeProjectExportDefaults({ exportFolder: EXPORT_FOLDER }),
    getMontageVideoBytesPerHour: async () => 0.6e9,
    getSessionExportOverview: async () => {
      const sessionExportOverview = {
        ...createSessionExportOverview(projectExportDefaults),
        ...options.sessionExportOverview,
        ...getOneTimeOverview(),
      };
      return {
        ...sessionExportOverview,
        outcomeMatch: findOutcomeMatch(sessionExportOutcome, sessionExportOverview, projectExportDefaults),
      };
    },
    ...oneTimeExportFolderStandIns,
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
    ...createProjectExportStandIns(options, getDefaults),
    ...FOUND_ON_OPENING,
    ...createExportFolderCheckStandIns(options),
  };
}

/** A session with a montage of 3:45 hours that was never exported. */
function createSessionExportOverview(projectExportDefaults: ProjectExportDefaults): SessionExportOverview {
  return {
    exportability: "exportable",
    oneTimeExportFolder: null,
    sessionExportFolder: projectExportDefaults.exportFolder
      ? { parentFolder: projectExportDefaults.exportFolder, folderName: "2026-09-14_Wochenmarkt" }
      : null,
    exportFolderReadiness: projectExportDefaults.exportFolder ? "ready" : "notChosen",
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
    outcomeMatch: null,
  };
}

/** The list of files before the first export: everything chosen is written, only the video's size is estimated. */
function createPlannedExportFiles(projectExportDefaults: ProjectExportDefaults): PlannedExportFile[] {
  return (Object.keys(EXPORT_FILE_KINDS) as ExportFileKind[]).map((exportFileKind) => {
    const isChosen = IS_FILE_CHOSEN[exportFileKind](projectExportDefaults);
    const isSizeEstimated = exportFileKind === "montageVideo";
    return {
      exportFileKind,
      isChosen,
      nextAction: isChosen ? "write" : "none",
      sizeBytes: isSizeEstimated ? MONTAGE_VIDEO_BYTES : null,
      isSizeEstimated,
    };
  });
}

/** The calls of the check of an export folder; without anything said, all eight files are unchanged. */
function createExportFolderCheckStandIns(
  options: ExportStandInOptions,
): Pick<ExportStandIns, "checkExportFolder" | "getExportFolderCheckRun" | "cancelExportFolderCheck"> {
  return {
    checkExportFolder: async () =>
      options.folderCheck ?? {
        folder: EXPORT_FOLDER,
        listedFileCount: 8,
        unchangedFileCount: 8,
        missingFileNames: [],
        changedFileNames: [],
        unlistedFileNames: [],
      },
    getExportFolderCheckRun: async () => options.exportFolderCheckRun ?? null,
    cancelExportFolderCheck: async () => {},
  };
}

/**
 * The calls about the folder for one export, and what the overview says differently while there is one: another folder
 * holds nothing of the session yet.
 */
function createOneTimeExportFolderStandIns(
  options: ExportStandInOptions,
  getProjectExportDefaults: () => ProjectExportDefaults,
  onChosen: (oneTimeExportFolder: string) => void,
) {
  let oneTimeExportFolder = options.sessionExportOverview?.oneTimeExportFolder ?? null;
  const oneTimeExportFolderStandIns: Pick<ExportStandIns, "chooseOneTimeExportFolder" | "forgetOneTimeExportFolder"> = {
    chooseOneTimeExportFolder: async () => {
      const { chosenOneTimeExportFolder } = options;
      if (!chosenOneTimeExportFolder) return "cancelled";
      const isExportFolder = chosenOneTimeExportFolder === getProjectExportDefaults().exportFolder;
      oneTimeExportFolder = isExportFolder ? null : chosenOneTimeExportFolder;
      if (isExportFolder) return "isExportFolder";
      onChosen(chosenOneTimeExportFolder);
      return "chosen";
    },
    forgetOneTimeExportFolder: async () => {
      oneTimeExportFolder = null;
    },
  };
  const getOneTimeOverview = (): Partial<SessionExportOverview> =>
    oneTimeExportFolder === null
      ? { oneTimeExportFolder }
      : {
          oneTimeExportFolder,
          sessionExportFolder: { parentFolder: oneTimeExportFolder, folderName: "2026-09-14_Wochenmarkt" },
          lastExport: null,
          plannedExportFiles: createPlannedExportFiles(getProjectExportDefaults()),
        };
  return { oneTimeExportFolderStandIns, getOneTimeOverview };
}

/** How an export ended that started with these defaults. */
function endExport(
  outcomeWithoutStartDefaults: SessionExportOutcomeWithoutStartDefaults,
  { exportFolder, videoHeight }: ProjectExportDefaults,
): SessionExportOutcome {
  return {
    ...outcomeWithoutStartDefaults,
    outcomeId: crypto.randomUUID(),
    startDefaults: { exportFolder, videoHeight },
  };
}

/** Which export of the overview an outcome is about, as the main process says it; here every folder has one spelling. */
function findOutcomeMatch(
  sessionExportOutcome: SessionExportOutcome | null,
  { oneTimeExportFolder, lastExport, lastExportElsewhere }: SessionExportOverview,
  { exportFolder }: ProjectExportDefaults,
): SessionExportOverview["outcomeMatch"] {
  if (!sessionExportOutcome) return null;
  const { outcomeId: matchedOutcomeId, startDefaults } = sessionExportOutcome;
  if (sessionExportOutcome.outcomeKind !== "written")
    return sessionExportOutcome.targetExportFolder === (oneTimeExportFolder ?? exportFolder)
      ? { matchedOutcomeId, matchedExport: "nextExport" }
      : null;
  if (startDefaults.exportFolder !== exportFolder) return null;
  if (sessionExportOutcome.folder === lastExport?.folder) return { matchedOutcomeId, matchedExport: "lastExport" };
  if (sessionExportOutcome.folder === lastExportElsewhere?.folder)
    return { matchedOutcomeId, matchedExport: "lastExportElsewhere" };
  return null;
}

/** The calls of “Alle Einsätze ausgeben”; without anything said, it ends well at once and with no sessions. */
function createProjectExportStandIns(
  options: ExportStandInOptions,
  getProjectExportDefaults: () => ProjectExportDefaults,
): Pick<
  ExportStandIns,
  "getProjectExportOverview" | "exportProject" | "getProjectExportOutcome" | "dismissProjectExportOutcome"
> {
  let projectExportOutcome = options.projectExportOutcome ?? null;
  return {
    getProjectExportOverview: async () => ({
      exportFolder: getProjectExportDefaults().exportFolder,
      exportFolderReadiness: getProjectExportDefaults().exportFolder ? "ready" : "notChosen",
      sessions: [],
      ...options.projectExportOverview,
    }),
    exportProject: async () => {
      projectExportOutcome = options.projectExportOutcome ?? {
        folder: EXPORT_FOLDER,
        sessions: [],
        isComplete: true,
        files: [],
        exportFolderError: null,
        pathToFix: null,
      };
      return projectExportOutcome;
    },
    getProjectExportOutcome: async () => projectExportOutcome,
    dismissProjectExportOutcome: async () => {
      projectExportOutcome = null;
    },
  };
}

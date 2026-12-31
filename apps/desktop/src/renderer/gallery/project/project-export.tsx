/**
 * States of the gallery for what the project as a whole says about its exports: the page “Vorgaben für die Ausgabe”,
 * the dialog “Alle Einsätze ausgeben” and the dialog on how that ended.
 */
import { toWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import type {
  SessionInProjectExportOutcome,
  ProjectExportSessionOutcome,
  ProjectExportOverview,
} from "../../../shared/api/index.ts";
import { createExportStandIns } from "../../platform/index.ts";
import { showAfterSteps, showApp, type GalleryStep } from "../acting.tsx";
import { createFailure } from "../errors.tsx";
import { createWireError } from "../export/index.ts";
import type { GalleryState } from "../galleryState.ts";

const DEFAULTS_PAGE = "/project/export";

/** The export folder of the design, in the home folder of a made-up person. */
const EXPORT_FOLDER = "/Users/testperson/Forschung/Stadtteilmärkte-Ausgabe";

/** The sessions of the design, one in each state an export can find them in. */
const EXPORT_OVERVIEW: ProjectExportOverview = {
  exportFolder: EXPORT_FOLDER,
  exportFolderReadiness: "ready",
  sessions: [
    {
      sessionId: "session-1",
      title: "Wochenmarkt Südstadt",
      plainDateString: "2026-09-07",
      exportState: "current",
      nothingToExportReason: null,
      sizeBytes: 0.7e9,
      deletedSizeBytes: null,
      exportDurationMs: 0,
    },
    {
      sessionId: "session-2",
      title: "Vorstandssitzung im Vereinsheim",
      plainDateString: "2026-09-10",
      exportState: "never",
      nothingToExportReason: null,
      sizeBytes: 0.9e9,
      deletedSizeBytes: null,
      exportDurationMs: toMilliseconds({ minutes: 7 }),
    },
    {
      sessionId: "session-3",
      title: "Wochenmarkt, zweiter Besuch",
      plainDateString: "2026-09-14",
      exportState: "stale",
      nothingToExportReason: null,
      sizeBytes: 2.5e9,
      deletedSizeBytes: null,
      exportDurationMs: toMilliseconds({ minutes: 18 }),
    },
    {
      sessionId: "session-4",
      title: "Sommerfest am Alten Hafen",
      plainDateString: "2026-09-19",
      exportState: "empty",
      nothingToExportReason: "noMaterial",
      sizeBytes: null,
      deletedSizeBytes: null,
      exportDurationMs: null,
    },
  ],
};

const OPEN_DIALOG: readonly GalleryStep[] = [{ click: 'header button[data-action="exportAllSessions"]' }];

/** The states of the page “Vorgaben für die Ausgabe” and of the dialogs on exporting all sessions. */
export const PROJECT_EXPORT_GALLERY_STATES: readonly GalleryState[] = [
  {
    id: "project-export-defaults",
    design: "projekt-vorgaben",
    group: "project",
    title: "Defaults for the export: as a project is created, with an export folder",
    render: showApp(DEFAULTS_PAGE, createExportStandIns({ projectExportDefaults: { exportFolder: EXPORT_FOLDER } })),
  },
  {
    id: "project-export-defaults-no-folder",
    group: "project",
    title: "Defaults for the export: no export folder yet, no montage video",
    render: showApp(
      DEFAULTS_PAGE,
      createExportStandIns({
        projectExportDefaults: { exportFolder: null, video: false, viewer: false, realtime: false },
      }),
    ),
  },
  {
    id: "project-export-defaults-failed",
    group: "project",
    title: "Defaults for the export: they cannot be read",
    render: showApp(DEFAULTS_PAGE, {
      ...createExportStandIns(),
      getProjectExportDefaults: () => Promise.reject(createFailure("main/project-lifecycle.cannotOpen", "outside")),
    }),
  },
  {
    id: "project-export",
    design: "alle-ausgeben",
    group: "project",
    title: "Export all sessions: one current, one never exported, one out of date, one without material",
    render: showExportDialog(),
  },
  {
    id: "project-export-first",
    group: "project",
    title: "Export all sessions: no folder yet, no duration learned, a long title",
    render: showExportDialog({
      exportFolder: null,
      exportFolderReadiness: "notChosen",
      sessions: [
        { ...EXPORT_OVERVIEW.sessions[1]!, exportDurationMs: null },
        {
          ...EXPORT_OVERVIEW.sessions[2]!,
          title: "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang",
          exportDurationMs: null,
        },
      ],
    }),
  },
  {
    id: "project-export-folder-missing",
    group: "project",
    title: "Export all sessions: the folder is not there, nothing to write",
    render: showExportDialog({
      exportFolderReadiness: "missing",
      sessions: [EXPORT_OVERVIEW.sessions[0]!, EXPORT_OVERVIEW.sessions[3]!],
    }),
  },
  {
    id: "project-export-deletes",
    group: "project",
    title: "Export all sessions: files that are no longer chosen will be deleted",
    render: showExportDialog({
      sessions: EXPORT_OVERVIEW.sessions.map((session) =>
        session.exportState === "stale" ? { ...session, deletedSizeBytes: 2.1e9 } : session,
      ),
    }),
  },
  {
    id: "project-export-done",
    group: "project",
    title: "All sessions exported: the folder with its readme",
    render: showApp(
      "/overview",
      createExportStandIns({
        projectExportOutcome: {
          folder: EXPORT_FOLDER,
          isComplete: true,
          exportFolderError: null,
          pathToFix: null,
          files: ["LIESMICH.html"],
          sessions: [createExportSession(1), createExportSession(2)],
        },
      }),
    ),
  },
  {
    id: "project-export-incomplete",
    group: "project",
    title: "All sessions exported: one held, one failed, one cancelled, one not begun",
    render: showApp(
      "/overview",
      createExportStandIns({
        projectExportOutcome: {
          folder: EXPORT_FOLDER,
          isComplete: false,
          exportFolderError: null,
          pathToFix: null,
          files: [],
          sessions: [
            createExportSession(0, { outcomeKind: "held", blockingOriginalCount: 0, warningOriginalCount: 3 }),
            createExportSession(1, {
              outcomeKind: "failed",
              error: toWire(createFailure("main/project-lifecycle.cannotOpen", "outside")),
            }),
            createExportSession(2, { outcomeKind: "cancelled" }),
            createExportSession(3, { outcomeKind: "pending" }),
          ],
        },
      }),
    ),
  },
  {
    id: "project-export-not-begun",
    group: "project",
    title: "All sessions exported: not begun, the export folder is gone",
    render: showApp(
      "/overview",
      createExportStandIns({
        projectExportOutcome: {
          folder: EXPORT_FOLDER,
          isComplete: false,
          exportFolderError: createWireError("media/export.exportFolderMissing", { folder: EXPORT_FOLDER }),
          pathToFix: null,
          files: [],
          sessions: [
            createExportSession(1, { outcomeKind: "pending" }),
            createExportSession(2, { outcomeKind: "pending" }),
          ],
        },
      }),
    ),
  },
  {
    id: "project-export-readme-missing",
    group: "project",
    title: "All sessions exported, but the readme they share could not be written",
    render: showApp(
      "/overview",
      createExportStandIns({
        projectExportOutcome: {
          folder: EXPORT_FOLDER,
          isComplete: false,
          exportFolderError: createWireError("media/write-check.noWriteAccess", { folder: EXPORT_FOLDER }),
          pathToFix: EXPORT_FOLDER,
          files: [],
          sessions: [createExportSession(1), createExportSession(2)],
        },
      }),
    ),
  },
  {
    id: "project-export-foreign-readme",
    group: "project",
    title: "All sessions exported: not begun, a readme of the person's own lies in the export folder",
    render: showApp(
      "/overview",
      createExportStandIns({
        projectExportOutcome: {
          folder: EXPORT_FOLDER,
          isComplete: false,
          exportFolderError: createWireError("main/project-export.foreignReadme", {
            folder: EXPORT_FOLDER,
            name: "LIESMICH.html",
          }),
          pathToFix: `${EXPORT_FOLDER}/LIESMICH.html`,
          files: [],
          sessions: [
            createExportSession(1, { outcomeKind: "pending" }),
            createExportSession(2, { outcomeKind: "pending" }),
          ],
        },
      }),
    ),
  },
];

/** The dialog “Alle Einsätze ausgeben” over the overview; `part` holds what differs from the design. */
function showExportDialog(part: Partial<ProjectExportOverview> = {}) {
  return showAfterSteps(
    OPEN_DIALOG,
    showApp("/overview", createExportStandIns({ projectExportOverview: { ...EXPORT_OVERVIEW, ...part } })),
  );
}

/** A session in the result, with its place among those of the design (0 for the first). */
function createExportSession(
  index: number,
  outcome: ProjectExportSessionOutcome = { outcomeKind: "written" },
): SessionInProjectExportOutcome {
  const { sessionId, title, plainDateString } = EXPORT_OVERVIEW.sessions[index]!;
  return { sessionId, title, plainDateString, outcome };
}

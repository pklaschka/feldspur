/**
 * States of the gallery for what the project as a whole says about its exports: the page “Vorgaben für die Ausgabe”, the
 * dialog “Alle Einsätze ausgeben” and the dialog on how that ended.
 */
import { toWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import type { ProjectExportSession, ProjectOutputOverview } from "../../shared/api.ts";
import { createOutputStandIns } from "../platform/index.ts";
import { showAfterSteps, showApp, type Step } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import type { GalleryState } from "./states.tsx";

const DEFAULTS_PAGE = "/project/output";

/** The output folder of the design, in the home folder of a made-up person. */
const OUTPUT_DIR = "/Users/testperson/Forschung/Stadtteilmärkte-Ausgabe";

/** The sessions of the design, one in each state an export can find them in. */
const OUTPUT_OVERVIEW: ProjectOutputOverview = {
  outputDir: OUTPUT_DIR,
  outputDirState: "ready",
  sessions: [
    {
      sessionId: "session-1",
      title: "Wochenmarkt Südstadt",
      plainDateString: "2026-09-07",
      exportState: "current",
      sizeBytes: 0.7e9,
      exportDurationMs: 0,
    },
    {
      sessionId: "session-2",
      title: "Vorstandssitzung im Vereinsheim",
      plainDateString: "2026-09-10",
      exportState: "never",
      sizeBytes: 0.9e9,
      exportDurationMs: toMilliseconds({ minutes: 7 }),
    },
    {
      sessionId: "session-3",
      title: "Wochenmarkt, zweiter Besuch",
      plainDateString: "2026-09-14",
      exportState: "stale",
      sizeBytes: 2.5e9,
      exportDurationMs: toMilliseconds({ minutes: 18 }),
    },
    {
      sessionId: "session-4",
      title: "Sommerfest am Alten Hafen",
      plainDateString: "2026-09-19",
      exportState: "empty",
      sizeBytes: null,
      exportDurationMs: null,
    },
  ],
};

const OPEN_DIALOG: readonly Step[] = [{ click: 'header button[data-action="exportAllSessions"]' }];

/** The dialog “Alle Einsätze ausgeben” over the overview; `part` holds what differs from the design. */
const showOutputDialog = (part: Partial<ProjectOutputOverview> = {}) =>
  showAfterSteps(
    OPEN_DIALOG,
    showApp("/overview", createOutputStandIns({ projectOutputOverview: { ...OUTPUT_OVERVIEW, ...part } })),
  );

/** A session in the result, with its place among those of the design (0 for the first). */
const createExportSession = (index: number, part: Partial<ProjectExportSession>): ProjectExportSession => {
  const { sessionId, title, plainDateString } = OUTPUT_OVERVIEW.sessions[index]!;
  return { sessionId, title, plainDateString, outcome: "written", ...part };
};

/** The states of the page “Vorgaben für die Ausgabe” and of the dialogs on exporting all sessions. */
export const PROJECT_OUTPUT_STATES: readonly GalleryState[] = [
  {
    id: "output-defaults",
    design: "projekt-vorgaben",
    group: "project",
    title: "Defaults for the export: as a project is created, with an output folder",
    render: showApp(DEFAULTS_PAGE, createOutputStandIns({ exportDefaults: { outputDir: OUTPUT_DIR } })),
  },
  {
    id: "output-defaults-no-folder",
    group: "project",
    title: "Defaults for the export: no output folder yet, no montage video",
    render: showApp(
      DEFAULTS_PAGE,
      createOutputStandIns({ exportDefaults: { outputDir: null, video: false, viewer: false, realtime: false } }),
    ),
  },
  {
    id: "output-defaults-failed",
    group: "project",
    title: "Defaults for the export: they cannot be read",
    render: showApp(DEFAULTS_PAGE, {
      ...createOutputStandIns(),
      getExportDefaults: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
    }),
  },
  {
    id: "project-output",
    design: "alle-ausgeben",
    group: "project",
    title: "Export all sessions: one current, one never exported, one out of date, one without material",
    render: showOutputDialog(),
  },
  {
    id: "project-output-first",
    group: "project",
    title: "Export all sessions: no folder yet, no duration learned, a long title",
    render: showOutputDialog({
      outputDir: null,
      outputDirState: "notChosen",
      sessions: [
        { ...OUTPUT_OVERVIEW.sessions[1]!, exportDurationMs: null },
        {
          ...OUTPUT_OVERVIEW.sessions[2]!,
          title: "Nachgespräch mit der Tierpflege im Elefantenhaus und anschließender Rundgang",
          exportDurationMs: null,
        },
      ],
    }),
  },
  {
    id: "project-output-folder-missing",
    group: "project",
    title: "Export all sessions: the folder is not there, nothing to write",
    render: showOutputDialog({
      outputDirState: "missing",
      sessions: [OUTPUT_OVERVIEW.sessions[0]!, OUTPUT_OVERVIEW.sessions[3]!],
    }),
  },
  {
    id: "project-output-done",
    group: "project",
    title: "All sessions exported: the folder with its readme",
    render: showApp(
      "/overview",
      createOutputStandIns({
        projectExportResult: {
          dir: OUTPUT_DIR,
          complete: true,
          cancelled: false,
          files: ["LIESMICH.html"],
          sessions: [createExportSession(1, {}), createExportSession(2, {})],
        },
      }),
    ),
  },
  {
    id: "project-output-incomplete",
    group: "project",
    title: "All sessions exported: one held, one failed, one cancelled, one not begun",
    render: showApp(
      "/overview",
      createOutputStandIns({
        projectExportResult: {
          dir: OUTPUT_DIR,
          complete: false,
          cancelled: true,
          files: [],
          sessions: [
            createExportSession(0, { outcome: "held", originalsCheckCounts: { blockingCount: 2, warningCount: 1 } }),
            createExportSession(1, {
              outcome: "failed",
              error: toWire(createFailure("main/state.cannotOpen", "outside")),
            }),
            createExportSession(2, { outcome: "cancelled" }),
            createExportSession(3, { outcome: "pending" }),
          ],
        },
      }),
    ),
  },
];

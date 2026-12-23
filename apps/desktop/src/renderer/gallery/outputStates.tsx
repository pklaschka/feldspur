/**
 * States of the gallery for the room “Ausgabe”: the seven screens of the design (`ordner*`), the ways an export can
 * stop (held by the originals check, cancelled, failed for another reason), a session with nothing to export, the
 * output folder not chosen or gone, the check of the folder, and the card of a running export in the rail.
 */
import { toMilliseconds } from "@feldspur/core/time";
import { createOutputStandIns, type OutputStandInOptions } from "../platform/index.ts";
import { showAfterSteps, showApp } from "./acting.tsx";
import { createFailure } from "./errors.tsx";
import { SESSION_ID } from "./fixtures.ts";
import {
  createExportFiles,
  createPlannedExportFiles,
  createWireError,
  CURRENT_OVERVIEW,
  HELD,
  LAST_EXPORT,
  LAST_EXPORT_ONLY_TEXT,
  NO_SPACE,
  OUTPUT_DIR,
  OUTPUT_RUN,
  SESSION_OUTPUT_DIR,
  WRITTEN,
} from "./output-fixture.ts";
import type { GalleryState } from "./states.tsx";

const ROOM = `/session/${SESSION_ID}/output`;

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
      getSessionOutputOverview: () => Promise.reject(createFailure("main/state.cannotOpen", "outside")),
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

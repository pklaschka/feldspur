// @vitest-environment happy-dom
/**
 * The room “Ausgabe” (`apps/desktop/src/renderer/rooms/export`): which state it is in, what the list of files shows
 * in each, what a failed export offers, the citation, and the room itself against the stand-ins of the main process.
 */
import { i18n } from "@lingui/core";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, SESSION_VIEW } from "../../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../../src/renderer/i18n/locale.ts";
import { createExportStandIns, type ExportStandInOptions } from "../../../../src/renderer/platform/mocks/mockExport.ts";
import { resetRoomStores } from "../../../../src/renderer/platform/roomStore.ts";
import { formatStaleReason } from "../../../../src/renderer/rooms/export/status/staleReasons/staleReasonText.ts";
import { formatMomentCitation } from "../../../../src/renderer/rooms/export/citationText.ts";
import { getExportFileListRows } from "../../../../src/renderer/rooms/export/model/exportFileListRows.ts";
import { getExportRoomState, isOnlyTextChanged } from "../../../../src/renderer/rooms/export/model/exportRoomState.ts";
import { diagnoseExportFailure } from "../../../../src/renderer/rooms/export/model/exportFailureDiagnosis.ts";
import type {
  ExportRun,
  LastSessionExport,
  OutcomeMatchedExport,
  SessionExportOutcome,
  SessionExportOutcomeWithoutStartDefaults,
  SessionExportOverview,
  StaleExportReason,
} from "../../../../src/shared/api/index.ts";
import { click, closeApps, getToasts, openApp, settle } from "../../shell/shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/export`;

const LAST_EXPORT: LastSessionExport = {
  exportedAt: "2026-09-16T16:20:00Z",
  folder: "/Volumes/Feld/Ausgabe/2026-09-14_Wochenmarkt",
  montageId: "FS-53SQ-KK2P-9RTA",
  fileCount: 8,
  totalSizeBytes: 2.1e9,
  sizeBytesByExportFileKind: { sessionTranscript: 18_000 },
  tookDurationMs: 19 * 60_000,
  exportFileKindsInFolder: ["sessionTranscript", "documentVariables", "companionLog"],
  missingFileNames: [],
  staleReasons: [],
  montageIdChange: { videoBlocks: false, textBlock: false },
};

const EXPORT_RUN: ExportRun = {
  exportRunKind: "session",
  sessionId: SESSION_ID,
  isCancelling: false,
  exportProgress: {
    exportStep: "montageVideo",
    done: 1,
    total: 4,
    exportFiles: [
      { exportFileKind: "sessionTranscript", name: "a.docx", state: "done", sizeBytes: 18_000 },
      { exportFileKind: "montageVideo", name: "a.mp4", state: "active", sizeBytes: null },
      { exportFileKind: "viewer", name: "a.html", state: "pending", sizeBytes: null },
    ],
    montagePosition: null,
  },
  originalsCheckCounts: null,
  doneFraction: 0.25,
  remainingDurationMs: null,
  projectSessions: null,
};

const EXPORT_FOLDER = "/Volumes/Feld/Ausgabe";
const START_DEFAULTS = { exportFolder: EXPORT_FOLDER, videoHeight: 720 };
const CANCELLED: SessionExportOutcome = {
  outcomeKind: "cancelled",
  exportFiles: [],
  targetExportFolder: EXPORT_FOLDER,
  outcomeId: "cancelled-outcome",
  startDefaults: START_DEFAULTS,
};

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

describe("the state of the room", () => {
  it("puts the running export first, then nothing to export, then one that stopped", async () => {
    const overview = await getOverview({
      outcomeMatch: { matchedOutcomeId: CANCELLED.outcomeId, matchedExport: "nextExport" },
    });
    const nothingTimed = { ...overview, exportability: "nothingTimed" as const };
    expect(getExportRoomState(SESSION_ID, nothingTimed, EXPORT_RUN, CANCELLED).roomStateKind).toBe("running");
    expect(getExportRoomState(SESSION_ID, nothingTimed, null, CANCELLED).roomStateKind).toBe("nothingToExport");
    expect(getExportRoomState(SESSION_ID, overview, EXPORT_RUN, CANCELLED).roomStateKind).toBe("running");
    expect(getExportRoomState(SESSION_ID, overview, null, CANCELLED).roomStateKind).toBe("stopped");
    expect(getExportRoomState(SESSION_ID, overview, null, null).roomStateKind).toBe("neverExported");
  });

  it("stays in its usual state while another session is exported", async () => {
    const otherRun = { ...EXPORT_RUN, sessionId: "another" };
    expect(getExportRoomState(SESSION_ID, await getOverview(), otherRun, null).roomStateKind).toBe("neverExported");
  });

  it("calls the last export stale once something changed or a file is gone, otherwise current", async () => {
    const getRoomStateKind = async (lastExport: LastSessionExport) =>
      getExportRoomState(SESSION_ID, await getOverview({ lastExport }), null, null).roomStateKind;
    expect(await getRoomStateKind(LAST_EXPORT)).toBe("current");
    expect(await getRoomStateKind({ ...LAST_EXPORT, staleReasons: [{ staleReasonKind: "contentChanged" }] })).toBe(
      "stale",
    );
    expect(await getRoomStateKind({ ...LAST_EXPORT, missingFileNames: ["Viewer.html"] })).toBe("stale");
  });

  it("shows that an export stopped only while the overview says that it is about the next export", async () => {
    // Given: a folder for one time, so that the folders in the overview are not those of the outcome
    const oneTimeExportFolder = "/Volumes/USB-Stick";
    const getRoomStateKind = async (outcomeMatch: SessionExportOverview["outcomeMatch"]) =>
      getExportRoomState(SESSION_ID, await getOverview({ oneTimeExportFolder, outcomeMatch }), null, CANCELLED)
        .roomStateKind;
    // Then: the overview decides, no comparison of paths in the UI
    expect(await getRoomStateKind({ matchedOutcomeId: CANCELLED.outcomeId, matchedExport: "nextExport" })).toBe(
      "stopped",
    );
    expect(await getRoomStateKind(null)).toBe("oneTime");
    // And: an overview that still speaks of an earlier outcome says nothing about this one
    expect(await getRoomStateKind({ matchedOutcomeId: "earlier-outcome", matchedExport: "nextExport" })).toBe(
      "oneTime",
    );
  });

  it("shows how an export was written with the export the overview says it is about", async () => {
    // Given: an export in the export folder and one elsewhere, both current
    const lastExportElsewhere = { ...LAST_EXPORT, folder: "/Volumes/Archiv/2026-09-14_Wochenmarkt" };
    const written: SessionExportOutcome = {
      outcomeKind: "written",
      folder: "/volumes/feld/ausgabe/2026-09-14_wochenmarkt",
      tookDurationMs: 1000,
      originalsCheckCounts: null,
      formerSessionExportFolder: null,
      outcomeId: "written-outcome",
      startDefaults: START_DEFAULTS,
    };
    const getState = async (matchedExport: OutcomeMatchedExport | null) =>
      getExportRoomState(
        SESSION_ID,
        await getOverview({
          lastExport: LAST_EXPORT,
          lastExportElsewhere,
          outcomeMatch: matchedExport && { matchedOutcomeId: written.outcomeId, matchedExport },
        }),
        null,
        written,
      );
    // Then
    expect(await getState("lastExport")).toEqual({
      roomStateKind: "current",
      lastExport: LAST_EXPORT,
      writtenOutcome: written,
      isElsewhere: false,
    });
    expect(await getState("lastExportElsewhere")).toEqual({
      roomStateKind: "current",
      lastExport: lastExportElsewhere,
      writtenOutcome: written,
      isElsewhere: true,
    });
    expect(await getState(null)).toMatchObject({ lastExport: LAST_EXPORT, writtenOutcome: null, isElsewhere: false });
  });

  it("knows a change of text alone by the third block of the montage ID", () => {
    expect(isOnlyTextChanged({ ...LAST_EXPORT, montageIdChange: { videoBlocks: false, textBlock: true } })).toBe(true);
    expect(isOnlyTextChanged({ ...LAST_EXPORT, montageIdChange: { videoBlocks: true, textBlock: true } })).toBe(false);
    expect(isOnlyTextChanged(LAST_EXPORT)).toBe(false);
  });
});

describe("the rows of the list of files", () => {
  it("lists every kind before the first export, with the choice and without an estimated video size", async () => {
    const { plannedExportFiles } = await getOverview();
    const rows = getExportFileListRows({ roomStateKind: "neverExported" }, plannedExportFiles);
    expect(rows).toHaveLength(plannedExportFiles.length);
    expect(rows.every((row) => row.exportFileProgressMark === null && row.announcedNextAction === null)).toBe(true);
    expect(rows.find((row) => row.exportFileKind === "montageVideo")?.sizeBytes).toBeNull();
    expect(rows.find((row) => row.exportFileKind === "roCrate")?.isChosen).toBe(false);
  });

  it("says what the next export does with each chosen file while the last one is stale", async () => {
    const { plannedExportFiles } = await getOverview();
    const planned = plannedExportFiles.map((file) =>
      file.exportFileKind === "montageVideo" ? { ...file, nextAction: "keep" as const } : file,
    );
    const rows = getExportFileListRows({ roomStateKind: "stale", lastExport: LAST_EXPORT }, planned);
    expect(rows.find((row) => row.exportFileKind === "montageVideo")?.announcedNextAction).toBe("keep");
    expect(rows.find((row) => row.exportFileKind === "viewer")?.announcedNextAction).toBe("write");
    expect(rows.find((row) => row.exportFileKind === "roCrate")?.announcedNextAction).toBeNull();
  });

  it("shows only the files of a running export, each with its mark", async () => {
    const { plannedExportFiles } = await getOverview();
    const rows = getExportFileListRows({ roomStateKind: "running", exportRun: EXPORT_RUN }, plannedExportFiles);
    expect(rows.map((row) => [row.exportFileKind, row.exportFileProgressMark])).toEqual([
      ["sessionTranscript", "inFolder"],
      ["montageVideo", "beingWritten"],
      ["viewer", "notYetWritten"],
    ]);
  });

  it("shows the size of what the running export has written, not of the file before it", async () => {
    // Given: the plan still knows the size of the last export's file
    const { plannedExportFiles } = await getOverview();
    const planned = plannedExportFiles.map((file) => ({ ...file, sizeBytes: 5, isSizeEstimated: false }));
    // When
    const rows = getExportFileListRows({ roomStateKind: "running", exportRun: EXPORT_RUN }, planned);
    // Then: the file being written has none
    expect(rows.map((row) => row.sizeBytes)).toEqual([18_000, null, 5]);
  });

  it("marks the file a failed export stopped at as not written", async () => {
    const { plannedExportFiles } = await getOverview();
    const sessionExportOutcome: SessionExportOutcome = {
      outcomeKind: "cancelled",
      exportFiles: [
        { exportFileKind: "sessionTranscript", name: "a.docx", state: "done", sizeBytes: 18_000 },
        { exportFileKind: "montageVideo", name: "a.mp4", state: "failed", sizeBytes: null },
      ],
      targetExportFolder: EXPORT_FOLDER,
      outcomeId: "cancelled-outcome",
      startDefaults: START_DEFAULTS,
    };
    const rows = getExportFileListRows({ roomStateKind: "stopped", sessionExportOutcome }, plannedExportFiles);
    // Then: every kind can still be chosen, and the two the export handled say what became of them
    expect(rows).toHaveLength(plannedExportFiles.length);
    expect(rows.every((row) => row.isChoosable)).toBe(true);
    expect(
      rows.filter((row) => row.describesOutcome).map((row) => [row.exportFileKind, row.exportFileProgressMark]),
    ).toEqual([
      ["sessionTranscript", "inFolder"],
      ["montageVideo", "failedToWrite"],
    ]);
  });
});

describe("what a failed export offers", () => {
  const createError = (code: string, params: Record<string, string | number> = {}) => ({
    code,
    origin: code.split(".")[0]!,
    kind: "outside" as const,
    params,
    message: code,
  });

  it("offers another folder first when space is missing, and the next smaller video", () => {
    const failure = diagnoseExportFailure(
      createError("media/export.notEnoughSpace", { forWhat: "montageVideo" }),
      720,
      true,
    );
    expect(failure.isAboutSpace).toBe(true);
    expect(failure.remedies).toEqual(["otherFolder", "retryAfterFreeingSpace", "smallerVideo"]);
    expect(failure.smallerVideoHeight).toBe(540);
  });

  it("does not offer a smaller video without a video, at the smallest size, or when the originals lack the space", () => {
    const spaceError = createError("media/export.notEnoughSpace", { forWhat: "montageVideo" });
    expect(diagnoseExportFailure(spaceError, 720, false).remedies).not.toContain("smallerVideo");
    expect(diagnoseExportFailure(spaceError, 360, true).smallerVideoHeight).toBeNull();
    const originalsError = createError("media/export.notEnoughSpace", { forWhat: "originals" });
    expect(diagnoseExportFailure(originalsError, 720, true).remedies).not.toContain("smallerVideo");
  });

  it("offers to try again for an error it does not know", () => {
    expect(diagnoseExportFailure(createError("media/somewhere.unknown"), 720, true).remedies).toEqual(["retry"]);
  });
});

describe("the citation of a moment", () => {
  const PARTS = {
    creators: "Beispiel, A., 0000-0002-1825-0097\nMuster, B.",
    sessionPlainDateString: "2026-09-14",
    sessionTitle: "Wochenmarkt, zweiter Besuch",
    montageId: "FS-53SQ-NM6H-MSXX",
    plainDateTimeMs: Date.UTC(2026, 8, 14, 10, 41, 3),
  };

  it("names the creators without their ORCIDs, the year, the session, the montage ID and the time", () => {
    expect(formatMomentCitation(PARTS)).toBe(
      "Beispiel, A.; Muster, B. (2026): Wochenmarkt, zweiter Besuch. Einsatztranskript, FS-53SQ-NM6H-MSXX, 10:41:03.",
    );
  });

  it("names no place while no line has a time of day", () => {
    expect(formatMomentCitation({ ...PARTS, plainDateTimeMs: null })).toMatch(
      /Einsatztranskript, FS-53SQ-NM6H-MSXX\.$/,
    );
  });

  it("begins with the title when nobody is entered", () => {
    expect(formatMomentCitation({ ...PARTS, creators: undefined })).toBe(
      "Wochenmarkt, zweiter Besuch (2026). Einsatztranskript, FS-53SQ-NM6H-MSXX, 10:41:03.",
    );
  });
});

describe("“Seitdem geändert”", () => {
  const getText = (staleReason: StaleExportReason) => formatStaleReason(staleReason, i18n).replace(/\s/g, " ");
  const LINES = { staleReasonKind: "transcriptLinesChanged", sourceLabel: "V-02" } as const;
  const CLOCK = { staleReasonKind: "deviceClockChanged", deviceLabel: "Kamera Stativ" } as const;

  it("counts what became of the lines of a transcript", () => {
    expect(getText({ ...LINES, addedLineCount: 12, changedLineCount: 0, removedLineCount: 0 })).toBe(
      "Transkript von V-02 (12 Zeilen neu)",
    );
    expect(getText({ ...LINES, addedLineCount: 1, changedLineCount: 2, removedLineCount: 3 })).toBe(
      "Transkript von V-02 (1 Zeile neu, 2 Zeilen geändert, 3 Zeilen gelöscht)",
    );
  });

  it("says how far a clock is off now and was, the direction twice only where it changed", () => {
    expect(getText({ ...CLOCK, beforeOffsetMs: 165_000, nowOffsetMs: 167_000 })).toBe(
      "Uhr von Kamera Stativ (2:47 vor statt 2:45)",
    );
    expect(getText({ ...CLOCK, beforeOffsetMs: 10_000, nowOffsetMs: -10_000 })).toBe(
      "Uhr von Kamera Stativ (0:10 nach statt 0:10 vor)",
    );
    expect(getText({ ...CLOCK, beforeOffsetMs: 0, nowOffsetMs: 10_000 })).toBe(
      "Uhr von Kamera Stativ (0:10 vor statt richtig)",
    );
  });

  it("says where a clock is set by hand only now, or not any more", () => {
    expect(getText({ ...CLOCK, beforeOffsetMs: null, nowOffsetMs: 167_000 })).toBe(
      "Uhr von Kamera Stativ (jetzt von Hand gestellt: 2:47 vor)",
    );
    expect(getText({ ...CLOCK, beforeOffsetMs: 165_000, nowOffsetMs: null })).toBe(
      "Uhr von Kamera Stativ (nicht mehr von Hand gestellt)",
    );
  });

  it("counts what became of the anchors that set a clock", () => {
    const anchors = { staleReasonKind: "deviceClockAnchorsChanged", deviceLabel: "Kamera Stativ" } as const;
    expect(getText({ ...anchors, addedAnchorCount: 2, changedAnchorCount: 0, removedAnchorCount: 1 })).toBe(
      "Uhr von Kamera Stativ (2 Anker neu, 1 Anker gelöscht)",
    );
  });

  it.each`
    fileDetail            | sourceLabels        | text
    ${"volume"}           | ${["A-01"]}         | ${"Lautstärke von A-01"}
    ${"imageDescription"} | ${["F-01", "F-02"]} | ${"Bildbeschreibung von F-01 und F-02"}
    ${"sourceKind"}       | ${["F-01"]}         | ${"Art von F-01"}
    ${"device"}           | ${["A-01"]}         | ${"Gerät von A-01"}
    ${"context"}          | ${["F-01"]}         | ${"Kontext bei F-01"}
  `("names the $fileDetail of files that changed: $text", ({ fileDetail, sourceLabels, text }) => {
    expect(getText({ staleReasonKind: "fileDetailChanged", fileDetail, sourceLabels })).toBe(text);
  });

  it.each`
    sessionPart             | addedItemCount | changedItemCount | removedItemCount | text
    ${"timeEvidence"}       | ${2}           | ${1}             | ${0}             | ${"Zeitbelege (2 neu, 1 geändert)"}
    ${"timeEvidence"}       | ${0}           | ${0}             | ${1}             | ${"Zeitbelege (1 gelöscht)"}
    ${"diaryEntries"}       | ${0}           | ${3}             | ${1}             | ${"Tagebucheinträge (3 geändert, 1 gelöscht)"}
    ${"researchersInField"} | ${1}           | ${0}             | ${0}             | ${"Forschende im Feld (1 neu)"}
    ${"files"}              | ${0}           | ${2}             | ${1}             | ${"Dateien (2 geändert, 1 entfernt)"}
    ${"sessionDetails"}     | ${0}           | ${1}             | ${0}             | ${"Einsatzdaten (geändert)"}
    ${"episodes"}           | ${3}           | ${0}             | ${0}             | ${"Episoden (von Hand angepasst)"}
  `("says of $sessionPart what came of the changes, never the name of a step: $text", ({ text, ...partChange }) => {
    expect(getText({ staleReasonKind: "sessionPartChanged", ...partChange })).toBe(text);
  });
});

describe("the room against the main process", () => {
  const openRoom = (options: ExportStandInOptions = {}, calls: Parameters<typeof openApp>[2] = {}) =>
    openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...createExportStandIns(options), ...calls });
  const getButton = (text: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);

  it("opens a session that was never exported with every file to choose and “Ausgeben”", async () => {
    await openRoom();
    expect(document.querySelector("main")?.textContent).toContain("Noch nicht ausgegeben.");
    expect(document.querySelectorAll('main li input[type="checkbox"]').length).toBe(11);
    expect(getButton("Ausgeben")?.disabled).toBe(false);
  });

  it("says while it loads that it does", async () => {
    await openApp(ROOM, PROJECT, { ...createExportStandIns(), getSessionExportOverview: () => new Promise(() => {}) });
    expect(document.querySelector("main output")!.textContent).toBe("Die Ausgabe wird geladen.");
  });

  it("saves a choice into the defaults at once, and takes the viewer along with the montage video", async () => {
    const stand = createExportStandIns();
    const setProjectExportDefaults = vi.fn(stand.setProjectExportDefaults);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...stand, setProjectExportDefaults });
    const videoBox = [...document.querySelectorAll<HTMLInputElement>('main li input[type="checkbox"]')].find(
      (box) => box.closest("li")?.querySelector("strong")?.textContent === "Montagevideo",
    );
    await click(videoBox);
    await act(settle);
    expect(setProjectExportDefaults).toHaveBeenCalledWith({ video: false, viewer: false });
    expect(document.querySelector("main")?.textContent).toContain("Der Viewer braucht das Montagevideo.");
  });

  it("starts the export with “Ausgeben”", async () => {
    const stand = createExportStandIns();
    const exportSession = vi.fn(stand.exportSession);
    await openApp(ROOM, PROJECT, { getSession: async () => SESSION_VIEW, ...stand, exportSession });
    await click(getButton("Ausgeben"));
    await act(settle);
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, {});
  });

  it("offers to choose an export folder while none is chosen, and leaves “Ausgeben” on", async () => {
    await openRoom({ projectExportDefaults: { exportFolder: null } });
    expect(document.querySelector("main")?.textContent).toContain("Noch kein Ausgabeordner gewählt.");
    expect(getButton("Ausgabeordner wählen…")).toBeDefined();
    expect(getButton("Ausgeben")?.disabled).toBe(false);
  });

  it("shows only the files of a running export and cancels it with “Abbrechen”", async () => {
    const cancelExportRun = vi.fn(async () => {});
    await openRoom({ exportRun: EXPORT_RUN }, { cancelExportRun });
    expect(document.querySelector("main")?.textContent).toContain("Ausgabe läuft");
    expect(document.querySelectorAll('main li input[type="checkbox"]').length).toBe(0);
    await click(getButton("Abbrechen"));
    expect(cancelExportRun).toHaveBeenCalled();
  });

  it.each`
    remainingDurationMs | text
    ${440_000}          | ${"noch etwa 7 Minuten"}
    ${42_000}           | ${"noch etwa 40 Sekunden"}
    ${null}             | ${"Restzeit noch unbekannt"}
  `("says “$text” in the line of the files in the folder", async ({ remainingDurationMs, text }) => {
    await openRoom({ exportRun: { ...EXPORT_RUN, remainingDurationMs } });
    const line = [...document.querySelectorAll("main p")].find((note) =>
      note.textContent?.includes("1 von 3 Dateien liegen im Ordner"),
    );
    expect(line?.parentElement?.textContent).toContain(text);
  });

  it("says that the time at the montage video is a place in the field day", async () => {
    // Given: the video is rendered up to 11:09 of the session
    const montagePosition = {
      renderSegmentNumber: 230,
      renderSegmentCount: 631,
      plainDateTimeMs: Date.UTC(2026, 8, 14, 11, 9),
      endPlainDateTimeMs: Date.UTC(2026, 8, 14, 13, 45),
    };
    const exportProgress = { ...EXPORT_RUN.exportProgress!, montagePosition };
    // When
    await openRoom({ exportRun: { ...EXPORT_RUN, exportProgress } });
    // Then
    expect(document.querySelector("main")?.textContent).toContain(
      "Abschnitt 230 von 631 · Stelle im Einsatztag: 11:09 Uhr",
    );
  });

  it("names the session being exported at the disabled “Ausgeben”", async () => {
    // Given: another session of the project is exported
    const otherSession = PROJECT.sessions.find((session) => session.id !== SESSION_ID)!;

    // When
    await openRoom({ exportRun: { ...EXPORT_RUN, sessionId: otherSession.id } });
    await act(settle);

    // Then
    expect(getButton("Ausgeben")?.disabled).toBe(true);
    expect(document.querySelector("main")?.textContent).toContain(`Es läuft schon eine Ausgabe: ${otherSession.title}`);
  });

  it("is one alert for any failure, with the remedies inside it", async () => {
    await openRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: { code: "media/somewhere.unknown", origin: "media", kind: "bug", params: {}, message: "" },
        exportFiles: [],
        targetExportFolder: "/Volumes/Feld/Ausgabe",
        missingBytes: null,
        pathToFix: null,
      },
    });
    await act(settle);
    const alerts = document.querySelectorAll('main [role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toContain("Erneut versuchen");
  });

  it("says what went wrong in the words of the error, not that it was unexpected", async () => {
    await openRoom({
      sessionExportOutcome: {
        outcomeKind: "failed",
        error: {
          code: "media/export.exportFolderMissing",
          origin: "media/export",
          kind: "missing",
          params: { folder: "/Volumes/Feld/Ausgabe" },
          message: "",
        },
        exportFiles: [],
        targetExportFolder: "/Volumes/Feld/Ausgabe",
        missingBytes: null,
        pathToFix: null,
      },
    });
    await act(settle);
    expect(document.querySelector('main [role="alert"]')?.textContent).toContain(
      "Feldspur findet den Ausgabeordner /Volumes/Feld/Ausgabe nicht.",
    );
    expect(getButton("Einmalig in anderen Ordner ausgeben…")).toBeDefined();
  });

  it("says so when “Ordner zeigen” finds no folder", async () => {
    // Given
    const overview = await getOverview({ lastExport: LAST_EXPORT });
    await openRoom({}, { getSessionExportOverview: async () => overview, showSessionExportFolder: async () => false });
    await act(settle);

    // When
    await click(getButton("Ordner zeigen"));
    await act(settle);

    // Then
    expect(getToasts()).toEqual([expect.stringContaining("Feldspur kann den Ordner nicht öffnen.")]);
  });

  it("offers the remedies for an export that lacked space, the first as the main button", async () => {
    const exportSession = vi.fn(async () => null);
    await openRoom(
      {
        sessionExportOutcome: {
          outcomeKind: "failed",
          error: {
            code: "media/export.notEnoughSpace",
            origin: "media/export",
            kind: "outside",
            params: { missingBytes: 1.2e9, forWhat: "montageVideo" },
            message: "",
          },
          exportFiles: [],
          targetExportFolder: "/Volumes/Feld/Ausgabe",
          missingBytes: 1.2e9,
          pathToFix: null,
        },
      },
      { exportSession },
    );
    await act(settle);
    expect(document.querySelector('main [role="alert"]')?.textContent).toMatch(
      /fehlen 1,2\sGB Platz für das Montagevideo/,
    );
    await click(getButton("Dieses Mal in 540p ausgeben"));
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, {
      overrides: { videoHeight: 540 },
      targetExportFolder: "/Volumes/Feld/Ausgabe",
    });
  });

  /** An export that failed for lack of space, with what the case says differently. */
  const createSpaceFailure = (
    more: Partial<Extract<SessionExportOutcomeWithoutStartDefaults, { outcomeKind: "failed" }>> = {},
  ) =>
    ({
      outcomeKind: "failed",
      error: {
        code: "media/export.notEnoughSpace",
        origin: "media/export",
        kind: "outside",
        params: { missingBytes: 1.2e9, forWhat: "workFolder" },
        message: "",
      },
      exportFiles: [],
      targetExportFolder: "/Volumes/Feld/Ausgabe",
      missingBytes: 1.2e9,
      pathToFix: null,
      ...more,
    }) as const satisfies SessionExportOutcomeWithoutStartDefaults;
  const getMainText = () => document.querySelector("main")!.textContent.replace(/\s/g, " ");

  it("names the system drive when space is missing there, and offers no other folder", async () => {
    await openRoom({ sessionExportOutcome: createSpaceFailure() });
    await act(settle);
    expect(getMainText()).toContain("Systemlaufwerk");
    expect(getMainText()).not.toContain("in den Ausgabeordner");
    expect(getButton("Einmalig in anderen Ordner ausgeben…")).toBeUndefined();
    expect(getButton("Platz geschaffen, erneut versuchen")).toBeDefined();
  });

  it("offers 360p after an export in 540p failed, and repeats 540p with “erneut versuchen”", async () => {
    // Given
    const exportSession = vi.fn(async () => null);
    const sessionExportOutcome = createSpaceFailure({ overrides: { videoHeight: 540 } });
    await openRoom({ sessionExportOutcome }, { exportSession });
    await act(settle);
    // When, Then
    await click(getButton("Dieses Mal in 360p ausgeben"));
    expect(exportSession).toHaveBeenLastCalledWith(SESSION_ID, {
      targetExportFolder: "/Volumes/Feld/Ausgabe",
      overrides: { videoHeight: 360 },
    });
    await act(settle);
    await click(getButton("Platz geschaffen, erneut versuchen"));
    expect(exportSession).toHaveBeenLastCalledWith(SESSION_ID, {
      targetExportFolder: "/Volumes/Feld/Ausgabe",
      overrides: { videoHeight: 540 },
    });
  });

  it("exports again into the folder of the cancelled export, and says that nothing was written", async () => {
    // Given: cancelled before the first file was finished, in a folder chosen for this one time
    const exportSession = vi.fn(async () => null);
    const exportFiles = [
      { exportFileKind: "sessionTranscript", name: "a.docx", state: "pending", sizeBytes: null } as const,
    ];
    const sessionExportOutcome = { outcomeKind: "cancelled", exportFiles, targetExportFolder: "/Volumes/USB" } as const;
    const sessionExportOverview = { oneTimeExportFolder: "/Volumes/USB" };
    await openRoom({ sessionExportOutcome, sessionExportOverview }, { exportSession });
    await act(settle);
    expect(getMainText()).toContain("Es wurde noch nichts in den Ordner geschrieben.");
    // When
    await click(getButton("Erneut ausgeben"));
    // Then
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, { targetExportFolder: "/Volumes/USB" });
  });

  it("says what the next export deletes from the folder, and which files are gone from it", async () => {
    // Given: the montage video is no longer chosen, and the session transcript is gone
    const { plannedExportFiles, ...overview } = await getOverview({
      lastExport: { ...LAST_EXPORT, missingFileNames: ["2026-09-14_Wochenmarkt.docx"] },
    });
    await openRoom({
      sessionExportOverview: {
        ...overview,
        plannedExportFiles: plannedExportFiles.map((plannedExportFile) =>
          plannedExportFile.exportFileKind === "montageVideo"
            ? { ...plannedExportFile, isChosen: false, nextAction: "remove", sizeBytes: 2.1e9, isSizeEstimated: false }
            : plannedExportFile,
        ),
      },
    });
    await act(settle);
    // Then
    expect(getMainText()).toContain(
      "Die nächste Ausgabe löscht die Dateien aus dem Ordner, die kein Häkchen mehr haben: Montagevideo (2,1 GB).",
    );
    expect(getMainText()).toContain("wird aus dem Ordner gelöscht");
    expect(getMainText()).toContain("Im Ordner fehlt eine Datei der letzten Ausgabe: 2026-09-14_Wochenmarkt.docx");
  });

  it("names every file the next export deletes, however many: the copies of the originals are among the last", async () => {
    // Given: five kinds of files of the last export are no longer chosen
    const deletedExportFileKinds = ["montageVideo", "viewer", "readme", "changeLog", "originals"];
    const { plannedExportFiles, ...overview } = await getOverview({
      lastExport: { ...LAST_EXPORT, staleReasons: [{ staleReasonKind: "contentChanged" }] },
    });
    await openRoom({
      sessionExportOverview: {
        ...overview,
        plannedExportFiles: plannedExportFiles.map((plannedExportFile) =>
          deletedExportFileKinds.includes(plannedExportFile.exportFileKind)
            ? { ...plannedExportFile, isChosen: false, nextAction: "remove", sizeBytes: 1e9, isSizeEstimated: false }
            : plannedExportFile,
        ),
      },
    });
    await act(settle);
    // Then
    expect(getMainText()).toContain(
      "die kein Häkchen mehr haben: Montagevideo, Viewer, LIESMICH, Änderungsprotokoll und Kopien der Originale und der Projektdatei (5 GB).",
    );
  });

  it("says at “Ändern” which settings it changes, also when read out alone", async () => {
    await openRoom({
      sessionExportOverview: await getOverview({ lastExport: { ...LAST_EXPORT, missingFileNames: ["a.docx"] } }),
    });
    await act(settle);
    const changeButton = document.querySelector("main li button[aria-expanded][aria-controls]");
    const description = document.getElementById(changeButton?.getAttribute("aria-describedby") ?? "");
    expect(description?.textContent).toContain("720p");
  });

  it("suspects that the folder was moved once none of its files is left", async () => {
    const missingFileNames = Array.from({ length: LAST_EXPORT.fileCount }, (_, index) => `Datei ${index}`);
    await openRoom({ sessionExportOverview: await getOverview({ lastExport: { ...LAST_EXPORT, missingFileNames } }) });
    await act(settle);
    expect(getMainText()).toContain("Vielleicht wurde der Ordner verschoben oder umbenannt.");
  });

  it("shows the folder of an earlier export that still lies beside the new one", async () => {
    // Given
    const formerSessionExportFolder = "/Volumes/Feld/Ausgabe/Feldtag_2026-09-14_Wochenmarkt";
    const sessionExportOverview = await getOverview({ lastExport: LAST_EXPORT });
    const written = {
      outcomeKind: "written",
      folder: LAST_EXPORT.folder,
      tookDurationMs: 1,
      originalsCheckCounts: null,
      formerSessionExportFolder,
    } as const;
    const showInFolder = vi.fn(async () => {});
    await openRoom({ sessionExportOverview, sessionExportOutcome: written }, { showInFolder });
    await act(settle);
    expect(getMainText()).toContain("Daneben liegt noch der frühere Ordner");
    expect(getMainText()).toContain("Feldtag_2026-09-14_Wochenmarkt enthält einen älteren Stand.");
    expect(getMainText()).toContain("Feldspur löscht ihn nicht.");
    // When
    await click(getButton("Früheren Ordner zeigen"));
    // Then
    expect(showInFolder).toHaveBeenCalledExactlyOnceWith(formerSessionExportFolder);
  });

  /** A stale export: how the montage ID changed, and what the next export does with the files of these kinds. */
  const openStaleRoom = async (
    lastExport: Partial<LastSessionExport>,
    keptExportFileKinds: readonly string[],
    hasVideo = true,
  ) => {
    const { plannedExportFiles } = await getOverview();
    await openRoom({
      sessionExportOverview: {
        plannedExportFiles: plannedExportFiles.map((plannedFile) => {
          if (!plannedFile.isChosen) return plannedFile;
          if (plannedFile.exportFileKind === "montageVideo" && !hasVideo)
            return { ...plannedFile, isChosen: false, nextAction: "none" };
          return {
            ...plannedFile,
            nextAction: keptExportFileKinds.includes(plannedFile.exportFileKind) ? "keep" : "write",
          };
        }),
        lastExport: { ...LAST_EXPORT, staleReasons: [{ staleReasonKind: "contentChanged" }], ...lastExport },
      },
    });
    await act(settle);
  };
  const EVERYTHING_CHANGED = { videoBlocks: true, textBlock: true };
  const ONLY_TEXT_CHANGED = { videoBlocks: false, textBlock: true };

  it.each`
    situation                                    | lastExport                                                | keptExportFileKinds | hasVideo | says
    ${"recordings moved"}                        | ${{ montageIdChange: EVERYTHING_CHANGED }}                | ${[]}               | ${true}  | ${"Bisher FS-53SQ-KK2P-9RTA. Aufnahmen liegen jetzt anders. Deshalb werden alle 8 Dateien neu geschrieben, auch das Montagevideo."}
    ${"recordings moved, but there is no video"} | ${{ montageIdChange: EVERYTHING_CHANGED }}                | ${[]}               | ${false} | ${"Aufnahmen liegen jetzt anders. 7 von 7 Dateien werden neu geschrieben."}
    ${"only text changed"}                       | ${{ montageIdChange: ONLY_TEXT_CHANGED }}                 | ${["montageVideo"]} | ${true}  | ${"nur der dritte Block. 7 von 8 Dateien werden neu geschrieben, das Montagevideo bleibt liegen."}
    ${"the title changed, so every name does"}   | ${{ montageIdChange: ONLY_TEXT_CHANGED }}                 | ${[]}               | ${true}  | ${"nur der dritte Block. 8 von 8 Dateien werden neu geschrieben."}
    ${"the last export is from v0.5.0, no ID"}   | ${{ montageId: "", montageIdChange: EVERYTHING_CHANGED }} | ${[]}               | ${true}  | ${"8 von 8 Dateien werden neu geschrieben."}
  `("says what the next export writes: $situation", async ({ lastExport, keptExportFileKinds, hasVideo, says }) => {
    await openStaleRoom(lastExport, keptExportFileKinds, hasVideo);
    expect(getMainText()).toContain(says);
    // Then: nothing is said about recordings when there is no ID to tell from, and there is no option to force a video
    // that is rewritten anyway
    expect(getMainText().includes("Aufnahmen liegen jetzt anders")).toBe(
      says.includes("Aufnahmen liegen jetzt anders"),
    );
    expect(getMainText().includes("Trotzdem alles neu schreiben")).toBe(says.includes("bleibt liegen."));
  });

  it("says that every episode was taken out by hand, and leads to the timeline", async () => {
    await openRoom({ sessionExportOverview: { exportability: "onlyPauses" } });
    await act(settle);
    expect(getMainText()).toContain(
      "Nach deinen Anpassungen auf der Zeitachse gehört in diesem Einsatz nichts mehr zu einer Episode.",
    );
    expect(document.querySelector('main a[href$="/timeline"]')?.textContent).toBe("Zur Zeitachse");
  });

  it("reads an ending out as one, a fixed name as a file, and a format as it is", async () => {
    await openRoom();
    const getRowText = (name: string) =>
      [...document.querySelectorAll("main li")]
        .find((row) => row.querySelector("strong")?.textContent === name)
        ?.textContent.replace(/\s+/g, " ");
    expect(getRowText("Einsatztranskript")).toContain("Endung .docx");
    expect(getRowText("Prüfsummenliste")).toContain("Datei manifest-sha256.txt");
    expect(getRowText("Metadaten für Archive")).not.toMatch(/Endung|Datei RO-Crate/);
  });
});

/** The overview the stand-ins answer with, changed by `more`. */
async function getOverview(more: Partial<SessionExportOverview> = {}): Promise<SessionExportOverview> {
  return {
    ...(await createExportStandIns().getSessionExportOverview(SESSION_ID)),
    ...more,
  };
}

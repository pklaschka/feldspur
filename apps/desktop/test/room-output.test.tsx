// @vitest-environment happy-dom
/**
 * The room “Ausgabe” (`apps/desktop/src/renderer/rooms/output`): which state it is in, what the list of files shows
 * in each, what a failed export offers, the citation, and the room itself against the stand-ins of the main process.
 */
import { i18n } from "@lingui/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { createOutputStandIns, resetRoomStores, type OutputStandInOptions } from "../src/renderer/platform/index.ts";
import { formatChangeReason } from "../src/renderer/rooms/output/changeReasonText.ts";
import { formatPlaceCitation } from "../src/renderer/rooms/output/citationText.ts";
import { getExportFileListRows } from "../src/renderer/rooms/output/exportFileListRows.ts";
import { getOutputRoomState, isOnlyTextChanged } from "../src/renderer/rooms/output/outputState.ts";
import { getExportFailure } from "../src/renderer/rooms/output/status/failure.ts";
import type {
  ExportChangeReason,
  LastSessionExport,
  OutputRun,
  SessionOutputOutcome,
  SessionOutputOverview,
} from "../src/shared/api.ts";
import { click, closeApps, getToasts, openApp, settle } from "./shell-app.tsx";

const ROOM = `/session/${SESSION_ID}/output`;

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

/** The overview the stand-ins answer with, changed by `more`. */
const getOverview = async (more: Partial<SessionOutputOverview> = {}): Promise<SessionOutputOverview> => ({
  ...(await createOutputStandIns().getSessionOutputOverview(SESSION_ID)),
  ...more,
});

const LAST_EXPORT: LastSessionExport = {
  exportedAt: "2026-09-16T16:20:00Z",
  dir: "/Volumes/Feld/Ausgabe/2026-09-14_Wochenmarkt",
  montageId: "FS-53SQ-KK2P-9RTA",
  fileCount: 8,
  totalSizeBytes: 2.1e9,
  tookDurationMs: 19 * 60_000,
  fileKindsInFolder: ["sessionTranscript", "documentVariables", "companionLog"],
  missingFileNames: [],
  changeReasons: [],
  montageIdChange: { videoBlocks: false, textBlock: false },
};

const OUTPUT_RUN: OutputRun = {
  kind: "session",
  sessionId: SESSION_ID,
  isCancelling: false,
  exportProgress: {
    step: "montageVideo",
    done: 1,
    total: 4,
    exportFiles: [
      { kind: "sessionTranscript", name: "a.docx", state: "done" },
      { kind: "montageVideo", name: "a.mp4", state: "active" },
      { kind: "viewer", name: "a.html", state: "pending" },
    ],
    montagePosition: null,
  },
  originalsCheckCounts: null,
  doneFraction: 0.25,
  remainingDurationMs: null,
  projectSessions: null,
};

const CANCELLED: SessionOutputOutcome = { kind: "cancelled", exportFiles: [] };

describe("the state of the room", () => {
  it("puts the running export first, then nothing to export, then one that stopped", async () => {
    const overview = await getOverview();
    const nothingTimed = { ...overview, exportability: "nothingTimed" as const };
    expect(getOutputRoomState(SESSION_ID, nothingTimed, OUTPUT_RUN, CANCELLED).kind).toBe("running");
    expect(getOutputRoomState(SESSION_ID, nothingTimed, null, CANCELLED).kind).toBe("nothingToExport");
    expect(getOutputRoomState(SESSION_ID, overview, OUTPUT_RUN, CANCELLED).kind).toBe("running");
    expect(getOutputRoomState(SESSION_ID, overview, null, CANCELLED).kind).toBe("stopped");
    expect(getOutputRoomState(SESSION_ID, overview, null, null).kind).toBe("neverExported");
  });

  it("stays in its usual state while another session is exported", async () => {
    const otherRun = { ...OUTPUT_RUN, sessionId: "another" };
    expect(getOutputRoomState(SESSION_ID, await getOverview(), otherRun, null).kind).toBe("neverExported");
  });

  it("calls the last export stale once something changed or a file is gone, otherwise current", async () => {
    const getKind = async (lastExport: LastSessionExport) =>
      getOutputRoomState(SESSION_ID, await getOverview({ lastExport }), null, null).kind;
    expect(await getKind(LAST_EXPORT)).toBe("current");
    expect(await getKind({ ...LAST_EXPORT, changeReasons: [{ kind: "contentChanged" }] })).toBe("stale");
    expect(await getKind({ ...LAST_EXPORT, missingFileNames: ["Viewer.html"] })).toBe("stale");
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
    const rows = getExportFileListRows({ kind: "neverExported" }, plannedExportFiles);
    expect(rows).toHaveLength(plannedExportFiles.length);
    expect(rows.every((row) => row.exportFileMark === null && row.announcedNextAction === null)).toBe(true);
    expect(rows.find((row) => row.kind === "montageVideo")?.sizeBytes).toBeNull();
    expect(rows.find((row) => row.kind === "roCrate")?.isChosen).toBe(false);
  });

  it("says what the next export does with each chosen file while the last one is stale", async () => {
    const { plannedExportFiles } = await getOverview();
    const planned = plannedExportFiles.map((file) =>
      file.kind === "montageVideo" ? { ...file, nextAction: "keep" as const } : file,
    );
    const rows = getExportFileListRows({ kind: "stale", lastExport: LAST_EXPORT }, planned);
    expect(rows.find((row) => row.kind === "montageVideo")?.announcedNextAction).toBe("keep");
    expect(rows.find((row) => row.kind === "viewer")?.announcedNextAction).toBe("write");
    expect(rows.find((row) => row.kind === "roCrate")?.announcedNextAction).toBeNull();
  });

  it("shows only the files of a running export, each with its mark", async () => {
    const { plannedExportFiles } = await getOverview();
    const rows = getExportFileListRows({ kind: "running", outputRun: OUTPUT_RUN }, plannedExportFiles);
    expect(rows.map((row) => [row.kind, row.exportFileMark])).toEqual([
      ["sessionTranscript", "inFolder"],
      ["montageVideo", "beingWritten"],
      ["viewer", "notYetWritten"],
    ]);
  });

  it("marks the file a failed export stopped at as not written", async () => {
    const { plannedExportFiles } = await getOverview();
    const sessionOutputOutcome: SessionOutputOutcome = {
      kind: "cancelled",
      exportFiles: [
        { kind: "sessionTranscript", name: "a.docx", state: "done" },
        { kind: "montageVideo", name: "a.mp4", state: "failed" },
      ],
    };
    const rows = getExportFileListRows({ kind: "stopped", sessionOutputOutcome }, plannedExportFiles);
    expect(rows.map((row) => row.exportFileMark)).toEqual(["inFolder", "notWritten"]);
    expect(rows.every((row) => row.describesOutcome)).toBe(true);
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
    const failure = getExportFailure(
      createError("media/export.notEnoughSpace", { forWhat: "montageVideo" }),
      720,
      true,
    );
    expect(failure.isAboutSpace).toBe(true);
    expect(failure.waysOut).toEqual(["otherDir", "retryAfterFreeingSpace", "smallerVideo"]);
    expect(failure.smallerVideoHeight).toBe(540);
  });

  it("does not offer a smaller video without a video, at the smallest size, or when the originals lack the space", () => {
    const spaceError = createError("media/export.notEnoughSpace", { forWhat: "montageVideo" });
    expect(getExportFailure(spaceError, 720, false).waysOut).not.toContain("smallerVideo");
    expect(getExportFailure(spaceError, 360, true).smallerVideoHeight).toBeNull();
    const originalsError = createError("media/export.notEnoughSpace", { forWhat: "originals" });
    expect(getExportFailure(originalsError, 720, true).waysOut).not.toContain("smallerVideo");
  });

  it("offers to try again for an error it does not know", () => {
    expect(getExportFailure(createError("media/somewhere.unknown"), 720, true).waysOut).toEqual(["retry"]);
  });
});

describe("the citation of a place", () => {
  const PARTS = {
    creators: "Beispiel, A., 0000-0002-1825-0097\nMuster, B.",
    sessionPlainDateString: "2026-09-14",
    sessionTitle: "Wochenmarkt, zweiter Besuch",
    montageId: "FS-53SQ-NM6H-MSXX",
    plainDateTimeMs: Date.UTC(2026, 8, 14, 10, 41, 3),
  };

  it("names the creators without their ORCIDs, the year, the session, the montage ID and the time", () => {
    expect(formatPlaceCitation(PARTS)).toBe(
      "Beispiel, A.; Muster, B. (2026): Wochenmarkt, zweiter Besuch. Einsatztranskript, FS-53SQ-NM6H-MSXX, 10:41:03.",
    );
  });

  it("names no place while no line has a time of day", () => {
    expect(formatPlaceCitation({ ...PARTS, plainDateTimeMs: null })).toMatch(/Einsatztranskript, FS-53SQ-NM6H-MSXX\.$/);
  });

  it("begins with the title when nobody is entered", () => {
    expect(formatPlaceCitation({ ...PARTS, creators: undefined })).toBe(
      "Wochenmarkt, zweiter Besuch (2026). Einsatztranskript, FS-53SQ-NM6H-MSXX, 10:41:03.",
    );
  });
});

describe("“Seitdem geändert”", () => {
  const getText = (changeReason: ExportChangeReason) => formatChangeReason(changeReason, i18n).replace(/\s/g, " ");
  const LINES = { kind: "transcriptLinesChanged", sourceLabel: "V-02" } as const;
  const CLOCK = { kind: "deviceClockChanged", deviceLabel: "Kamera Stativ" } as const;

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
});

describe("the room against the main process", () => {
  const openRoom = (options: OutputStandInOptions = {}, calls: Parameters<typeof openApp>[2] = {}) =>
    openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...createOutputStandIns(options), ...calls });
  const getButton = (text: string) =>
    [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);

  it("opens a session that was never exported with every file to choose and “Ausgeben”", async () => {
    await openRoom();
    expect(document.querySelector("main")?.textContent).toContain("Noch nicht ausgegeben.");
    expect(document.querySelectorAll('main li input[type="checkbox"]').length).toBe(11);
    expect(getButton("Ausgeben")?.disabled).toBe(false);
  });

  it("saves a choice into the defaults at once, and takes the viewer along with the montage video", async () => {
    const stand = createOutputStandIns();
    const setExportDefaults = vi.fn(stand.setExportDefaults);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...stand, setExportDefaults });
    const videoBox = [...document.querySelectorAll<HTMLInputElement>('main li input[type="checkbox"]')].find(
      (box) => box.closest("li")?.querySelector("strong")?.textContent === "Montagevideo",
    );
    await click(videoBox);
    await settle();
    expect(setExportDefaults).toHaveBeenCalledWith({ video: false, viewer: false });
    expect(document.querySelector("main")?.textContent).toContain("Der Viewer braucht das Montagevideo.");
  });

  it("starts the export with “Ausgeben”", async () => {
    const stand = createOutputStandIns();
    const exportSession = vi.fn(stand.exportSession);
    await openApp(ROOM, PROJECT, { getSession: async () => VIEW, ...stand, exportSession });
    await click(getButton("Ausgeben"));
    await settle();
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, {});
  });

  it("offers to choose an output folder while none is chosen, and leaves “Ausgeben” on", async () => {
    await openRoom({ exportDefaults: { outputDir: null } });
    expect(document.querySelector("main")?.textContent).toContain("Noch kein Ausgabeordner gewählt.");
    expect(getButton("Ausgabeordner wählen…")).toBeDefined();
    expect(getButton("Ausgeben")?.disabled).toBe(false);
  });

  it("shows only the files of a running export and cancels it with “Abbrechen”", async () => {
    const cancelOutputRun = vi.fn(async () => {});
    await openRoom({ outputRun: OUTPUT_RUN }, { cancelOutputRun });
    expect(document.querySelector("main")?.textContent).toContain("Ausgabe läuft");
    expect(document.querySelectorAll('main li input[type="checkbox"]').length).toBe(0);
    await click(getButton("Abbrechen"));
    expect(cancelOutputRun).toHaveBeenCalled();
  });

  it("names the session being exported at the disabled “Ausgeben”", async () => {
    // Given: another session of the project is exported
    const otherSession = PROJECT.sessions.find((session) => session.id !== SESSION_ID)!;

    // When
    await openRoom({ outputRun: { ...OUTPUT_RUN, sessionId: otherSession.id } });
    await settle();

    // Then
    expect(getButton("Ausgeben")?.disabled).toBe(true);
    expect(document.querySelector("main")?.textContent).toContain(`Es läuft schon eine Ausgabe: ${otherSession.title}`);
  });

  it("is one alert for any failure, with the ways out inside it", async () => {
    await openRoom({
      sessionOutputOutcome: {
        kind: "failed",
        error: { code: "media/somewhere.unknown", origin: "media", kind: "bug", params: {}, message: "" },
        exportFiles: [],
        parentDir: "/Volumes/Feld/Ausgabe",
        missingBytes: null,
      },
    });
    await settle();
    const alerts = document.querySelectorAll('main [role="alert"]');
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.textContent).toContain("Erneut versuchen");
  });

  it("says what went wrong in the words of the error, not that it was unexpected", async () => {
    await openRoom({
      sessionOutputOutcome: {
        kind: "failed",
        error: {
          code: "media/export.outputDirMissing",
          origin: "media/export",
          kind: "missing",
          params: { dir: "/Volumes/Feld/Ausgabe" },
          message: "",
        },
        exportFiles: [],
        parentDir: "/Volumes/Feld/Ausgabe",
        missingBytes: null,
      },
    });
    await settle();
    expect(document.querySelector('main [role="alert"]')?.textContent).toContain(
      "Feldspur findet den Ausgabeordner /Volumes/Feld/Ausgabe nicht.",
    );
    expect(getButton("In anderen Ordner ausgeben…")).toBeDefined();
  });

  it("says so when “Ordner zeigen” finds no folder", async () => {
    // Given
    const overview = await getOverview({ lastExport: LAST_EXPORT });
    await openRoom({}, { getSessionOutputOverview: async () => overview, showSessionOutputDir: async () => false });
    await settle();

    // When
    await click(getButton("Ordner zeigen"));
    await settle();

    // Then
    expect(getToasts()).toEqual([expect.stringContaining("Feldspur kann den Ordner nicht öffnen.")]);
  });

  it("offers the ways out of an export that lacked space, the first as the main button", async () => {
    const exportSession = vi.fn(async () => null);
    await openRoom(
      {
        sessionOutputOutcome: {
          kind: "failed",
          error: {
            code: "media/export.notEnoughSpace",
            origin: "media/export",
            kind: "outside",
            params: { missingBytes: 1.2e9, forWhat: "montageVideo" },
            message: "",
          },
          exportFiles: [],
          parentDir: "/Volumes/Feld/Ausgabe",
          missingBytes: 1.2e9,
        },
      },
      { exportSession },
    );
    await settle();
    expect(document.querySelector('main [role="alert"]')?.textContent).toMatch(
      /fehlen 1,2\sGB Platz für das Montagevideo/,
    );
    await click(getButton("Dieses Mal in 540p ausgeben"));
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, {
      overrides: { videoHeight: 540 },
      parentDir: "/Volumes/Feld/Ausgabe",
    });
  });
});

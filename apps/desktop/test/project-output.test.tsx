// @vitest-environment happy-dom
/**
 * “Alle Einsätze ausgeben” (`apps/desktop/src/renderer/project/ProjectOutputDialog.tsx`): the main button of the
 * overview, the choice of sessions, and how the export ended (`ProjectOutputOutcomeDialog.tsx`); also the command
 * “Ordner prüfen…”.
 */
import { FeldspurError, toWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { runCommand } from "../src/renderer/commands/index.ts";
import { PROJECT } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { createOutputStandIns } from "../src/renderer/platform/index.ts";
import { PROJECT_COMMANDS } from "../src/renderer/project/index.ts";
import type {
  FolderCheck,
  OutputRun,
  ProjectExportResult,
  ProjectExportSession,
  ProjectOutputOverview,
  ProjectOutputSession,
} from "../src/shared/api.ts";
import { click, closeApps, getToasts, openApp, settle } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const OUTPUT_DIR = "/Volumes/Feld/Ausgabe";

const createOutputSession = (part: Partial<ProjectOutputSession> & { sessionId: string }): ProjectOutputSession => ({
  title: `Einsatz ${part.sessionId}`,
  plainDateString: "2026-09-14",
  exportState: "never",
  sizeBytes: 1e9,
  exportDurationMs: toMilliseconds({ minutes: 10 }),
  ...part,
});

const OVERVIEW: ProjectOutputOverview = {
  outputDir: OUTPUT_DIR,
  outputDirState: "ready",
  sessions: [
    createOutputSession({ sessionId: "session-1", exportState: "current" }),
    createOutputSession({ sessionId: "session-2", exportState: "never", sizeBytes: 0.9e9 }),
    createOutputSession({ sessionId: "session-3", exportState: "stale", sizeBytes: 2.5e9 }),
    createOutputSession({ sessionId: "session-4", exportState: "empty", sizeBytes: null, exportDurationMs: null }),
  ],
};

const createResult = (part: Partial<ProjectExportResult> = {}): ProjectExportResult => ({
  dir: OUTPUT_DIR,
  sessions: [{ sessionId: "session-2", title: "Zoo, zweiter Tag", plainDateString: "2026-09-15", outcome: "written" }],
  complete: true,
  files: ["LIESMICH.html"],
  cancelled: false,
  ...part,
});

const RUN: OutputRun = {
  kind: "project",
  sessionId: "session-2",
  isCancelling: false,
  exportProgress: null,
  originalsCheckCounts: null,
  doneFraction: 0.1,
  remainingDurationMs: null,
  projectSessions: [],
};

/** Text with plain blanks, whatever blank `Intl` sets between number and unit. */
const normalizeSpaces = (text: string) => text.replace(/\s/g, " ");
const getMainButton = () =>
  [...document.querySelectorAll("header button")].find((button) => button.textContent === "Alle Einsätze ausgeben…");
const getDialog = () => document.querySelector("dialog[open]");
const getDialogButton = (name: string | RegExp) =>
  [...(getDialog()?.querySelectorAll("button") ?? [])].find((button) =>
    typeof name === "string" ? button.textContent.trim() === name : name.test(button.textContent),
  );
const getRows = () => [...(getDialog()?.querySelectorAll("li") ?? [])];
const getBox = (rowIndex: number) => getRows()[rowIndex]!.querySelector("input")!;
const getSummary = () => normalizeSpaces(getDialog()!.querySelector('[role="status"]')!.textContent);

/** Opens the overview with the stand-ins and, on it, the dialog. */
async function openDialog(calls: Parameters<typeof openApp>[2] = {}, overview = OVERVIEW) {
  const app = await openApp("/overview", PROJECT, {
    ...createOutputStandIns({ projectOutputOverview: overview }),
    getExportStatus: async () => null,
    ...calls,
  });
  await click(getMainButton());
  return app;
}

describe("the dialog “Alle Einsätze ausgeben”", () => {
  it("lists every session with its state and size, and ticks what has to be written", async () => {
    // When
    await openDialog();

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Alle Einsätze ausgeben");
    expect(getRows().map((row) => normalizeSpaces(row.textContent))).toEqual([
      "14.09. Einsatz session-1 Ausgabe aktuell, bleibt liegen–",
      "14.09. Einsatz session-2 noch nicht ausgegeben0,9 GB",
      "14.09. Einsatz session-3 Ausgabe veraltet2,5 GB",
      "14.09. Einsatz session-4 noch kein Material–",
    ]);
    expect(getRows().map((_, index) => [getBox(index).checked, getBox(index).disabled])).toEqual([
      [false, true],
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(getSummary()).toBe("2 Einsätze, etwa 3,4 GB, etwa 20 Min.");
    expect(getDialog()?.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe(OUTPUT_DIR);
  });

  it("follows the choice down to nothing, and forgets it when closed", async () => {
    // Given
    await openDialog();

    // When: one is taken out
    await click(getBox(2));
    // Then
    expect(getSummary()).toBe("1 Einsatz, etwa 0,9 GB, etwa 10 Min.");
    expect(getDialogButton("1 Einsatz ausgeben")).toBeDefined();

    // When: the other too
    await click(getBox(1));
    // Then
    expect(getDialogButton("0 Einsätze ausgeben")?.disabled).toBe(true);

    // When: closed and opened again
    await click(getDialogButton("Abbrechen"));
    await click(getMainButton());
    // Then
    expect(getDialogButton("2 Einsätze ausgeben")).toBeDefined();
  });

  it("leaves the duration out until this computer has learned it", async () => {
    await openDialog(
      {},
      { ...OVERVIEW, sessions: [createOutputSession({ sessionId: "session-2", exportDurationMs: null })] },
    );
    expect(getSummary()).toBe("1 Einsatz, etwa 1 GB");
  });

  it("leaves the size out when only small files are written", async () => {
    // Given: no montage video and no originals, so nobody estimates it
    await openDialog(
      {},
      {
        ...OVERVIEW,
        sessions: [createOutputSession({ sessionId: "session-2", sizeBytes: null, exportDurationMs: 30_000 })],
      },
    );
    // Then
    expect(getSummary()).toBe("1 Einsatz, etwa 30 Sek.");
    expect(getRows()[0]?.textContent).toMatch(/–$/);
  });

  it("says when the folder is not there, and shows another one after it was chosen", async () => {
    // Given
    let overview: ProjectOutputOverview = { ...OVERVIEW, outputDirState: "missing" };
    const chooseOutputDir = async () => {
      overview = { ...OVERVIEW, outputDir: "/Volumes/Neu" };
      return { ...(await createOutputStandIns().getExportDefaults()), outputDir: "/Volumes/Neu" };
    };
    await openDialog({ getProjectOutputOverview: async () => overview, chooseOutputDir });
    expect(getDialog()?.textContent).toContain("Feldspur findet diesen Ordner nicht.");

    // When
    await click(getDialogButton("Ändern…"));

    // Then
    expect(getDialog()?.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe("/Volumes/Neu");
    expect(getDialog()?.textContent).not.toContain("Feldspur findet diesen Ordner nicht.");
  });

  it("exports the chosen sessions, closes, and shows how it ended", async () => {
    // Given
    const exportProject = vi.fn(async () => createResult());
    await openDialog({ exportProject });
    await click(getBox(2));

    // When
    await click(getDialogButton("1 Einsatz ausgeben"));

    // Then
    expect(exportProject).toHaveBeenCalledExactlyOnceWith({ sessionIds: ["session-2"] });
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Alle Einsätze ausgegeben");
    expect(getRows().map((row) => row.textContent)).toEqual(["15.09. Zoo, zweiter Tag neu geschrieben"]);
  });

  it("shows nothing after the folder dialog was cancelled, and a message when the start failed", async () => {
    // Given
    const exportProject = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockRejectedValueOnce(
        new FeldspurError({ code: "main/state.noProjectOpen", origin: "main/state", kind: "state" }),
      );
    await openDialog({ exportProject });

    // When: the folder dialog is cancelled
    await click(getDialogButton("2 Einsätze ausgeben"));
    // Then
    expect(getDialog()).toBeNull();
    expect(getToasts()).toEqual([]);

    // When: the start is rejected
    await click(getMainButton());
    await click(getDialogButton("2 Einsätze ausgeben"));
    // Then
    expect(getDialog()).toBeNull();
    expect(getToasts()).toHaveLength(1);
  });

  it("does not open while an export runs, and says so", async () => {
    await openDialog({ getOutputRun: async () => RUN });
    expect(getMainButton()?.getAttribute("aria-disabled")).toBe("true");
    expect(document.querySelector("header")?.textContent).toContain("Es läuft schon eine Ausgabe.");
    expect(getDialog()).toBeNull();
  });

  it("is not offered in a project without sessions", async () => {
    await openApp("/overview", { ...PROJECT, sessions: [] });
    expect(getMainButton()).toBeUndefined();
  });
});

describe("how “Alle Einsätze ausgeben” ended", () => {
  const failure = new FeldspurError({ code: "main/state.noProjectOpen", origin: "main/state", kind: "state" });

  it.each`
    session                                                                             | says
    ${{ outcome: "unchanged" }}                                                         | ${"bleibt liegen"}
    ${{ outcome: "empty" }}                                                             | ${"noch kein Material"}
    ${{ outcome: "held", originalsCheckCounts: { blockingCount: 2, warningCount: 1 } }} | ${"hält an: 3 Originale fehlen oder sind geändert Zum Einsatz"}
    ${{ outcome: "failed", error: toWire(failure) }}                                    | ${"nicht fertig geworden: "}
    ${{ outcome: "cancelled" }}                                                         | ${"abgebrochen"}
    ${{ outcome: "pending" }}                                                           | ${"nicht mehr begonnen"}
  `("says “$says” for a session with $session.outcome", async ({ session, says }) => {
    // Given
    const listedSession = { ...createResult().sessions[0]!, ...(session as Partial<ProjectExportSession>) };
    const projectExportResult = createResult({ sessions: [listedSession], complete: false, files: [] });

    // When
    await openApp("/overview", PROJECT, createOutputStandIns({ projectExportResult }));

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Nicht alle Einsätze sind fertig geworden");
    expect(getRows()[0]?.textContent).toContain(`15.09. Zoo, zweiter Tag ${says}`);
    expect(getDialog()?.textContent).toContain("Die gemeinsame LIESMICH fehlt");
    expect(getDialogButton("LIESMICH öffnen")).toBeUndefined();
  });

  it("shows the folder and the readme, and forgets the result when closed", async () => {
    // Given
    const showProjectOutputDir = vi.fn(async () => true);
    const openProjectReadme = vi.fn(async () => false);
    const dismissProjectOutputOutcome = vi.fn(async () => {});
    await openApp("/overview", PROJECT, {
      ...createOutputStandIns({ projectExportResult: createResult() }),
      showProjectOutputDir,
      openProjectReadme,
      dismissProjectOutputOutcome,
    });

    // When
    await click(getDialogButton("Ordner zeigen"));
    await click(getDialogButton("LIESMICH öffnen"));
    // Then
    expect(showProjectOutputDir).toHaveBeenCalledOnce();
    expect(getDialog()?.textContent).toContain("Die LIESMICH liegt nicht mehr im Ausgabeordner.");

    // When
    await click(getDialogButton(/^Schließen$/));
    // Then
    expect(dismissProjectOutputOutcome).toHaveBeenCalledOnce();
    expect(getDialog()).toBeNull();
  });

  it("is said by a message on every other page, which leads to the overview and its dialog", async () => {
    // Given
    const calls = createOutputStandIns({ projectExportResult: createResult() });
    const { history } = await openApp("/project/output", PROJECT, calls);
    expect(getDialog()).toBeNull();
    expect(getToasts()).toEqual([expect.stringContaining("Alle Einsätze ausgegeben.")]);

    // When
    await click(
      [...document.querySelectorAll("[data-toast] button")].find((button) => button.textContent === "Ansehen"),
    );

    // Then
    expect(history.location.pathname).toBe("/overview");
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Alle Einsätze ausgegeben");
  });
});

it("“Ordner prüfen…” asks for a folder from anywhere, also without a project", async () => {
  // Given
  const checkOutputFolder = vi.fn(async () => null);
  await openApp("/", null, { checkOutputFolder });

  // When
  await act(async () => {
    runCommand(PROJECT_COMMANDS.checkOutputFolder);
    await settle();
  });

  // Then
  expect(checkOutputFolder).toHaveBeenCalledExactlyOnceWith();
});

describe("the result of “Ordner prüfen…”", () => {
  const FOLDER_CHECK: FolderCheck = {
    dir: "/Volumes/Feld/Ausgabe/2026-09-14_Wochenmarkt",
    listed: 8,
    ok: 7,
    changed: ["Begleitprotokoll.csv"],
    missing: [],
    extra: [],
  };

  /** Starts the check on the start page; `finish` ends it with `FOLDER_CHECK`. */
  const startCheck = async () => {
    let resolve: (folderCheck: FolderCheck) => void = () => {};
    const promise = new Promise<FolderCheck>((resolvePromise) => {
      resolve = resolvePromise;
    });
    const app = await openApp("/overview", PROJECT, { ...createOutputStandIns(), checkOutputFolder: () => promise });
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkOutputFolder);
      await settle();
    });
    const finish = () =>
      act(async () => {
        resolve(FOLDER_CHECK);
        await settle();
      });
    return { ...app, finish };
  };

  it("opens as a dialog on the page the check was started from", async () => {
    // Given
    const { finish } = await startCheck();

    // When
    await finish();

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Ordner geprüft");
    expect(getDialog()?.textContent).toContain("1 geändert, 0 fehlen, 7 unverändert.");
  });

  it("is a message elsewhere, whose “Ansehen” opens the dialog without leaving the page", async () => {
    // Given: gone on to another page while the check ran
    const { history, finish } = await startCheck();
    await act(async () => {
      history.push("/project/output");
      await settle();
    });

    // When
    await finish();

    // Then
    expect(getDialog()).toBeNull();
    expect(getToasts()).toHaveLength(1);
    await click(
      [...document.querySelectorAll("[data-toast] button")].find((button) => button.textContent === "Ansehen"),
    );
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Ordner geprüft");
    expect(history.location.pathname).toBe("/project/output");
  });
});

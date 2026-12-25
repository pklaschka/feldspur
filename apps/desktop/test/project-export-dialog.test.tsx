// @vitest-environment happy-dom
/**
 * “Alle Einsätze ausgeben” (`apps/desktop/src/renderer/project/ProjectExportDialog.tsx`): the main button of the
 * overview, the choice of sessions, and how the export ended (`ProjectExportOutcomeDialog.tsx`); also the command
 * “Prüfsummen einer Ausgabe prüfen…”.
 */
import { FeldspurError, toWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { runCommand } from "../src/renderer/commands/index.ts";
import { PROJECT } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { createExportStandIns } from "../src/renderer/platform/index.ts";
import { PROJECT_COMMANDS } from "../src/renderer/project/index.ts";
import type {
  FolderCheck,
  ExportRun,
  ProjectExportOutcome,
  ProjectExportSessionResult,
  ProjectExportOverview,
  ProjectExportOverviewSession,
} from "../src/shared/api.ts";
import { click, closeApps, getToasts, openApp, settle } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const EXPORT_DIR = "/Volumes/Feld/Ausgabe";

const createOverviewSession = (
  part: Partial<ProjectExportOverviewSession> & { sessionId: string },
): ProjectExportOverviewSession => ({
  title: `Einsatz ${part.sessionId}`,
  plainDateString: "2026-09-14",
  exportState: "never",
  nothingToExportReason: null,
  sizeBytes: 1e9,
  deletedSizeBytes: null,
  exportDurationMs: toMilliseconds({ minutes: 10 }),
  ...part,
});

const OVERVIEW: ProjectExportOverview = {
  exportDir: EXPORT_DIR,
  exportDirState: "ready",
  sessions: [
    createOverviewSession({ sessionId: "session-1", exportState: "current" }),
    createOverviewSession({ sessionId: "session-2", exportState: "never", sizeBytes: 0.9e9 }),
    createOverviewSession({ sessionId: "session-3", exportState: "stale", sizeBytes: 2.5e9 }),
    createOverviewSession({
      sessionId: "session-4",
      exportState: "empty",
      nothingToExportReason: "noMaterial",
      sizeBytes: null,
      exportDurationMs: null,
    }),
  ],
};

const createResult = (part: Partial<ProjectExportOutcome> = {}): ProjectExportOutcome => ({
  dir: EXPORT_DIR,
  sessions: [{ sessionId: "session-2", title: "Zoo, zweiter Tag", plainDateString: "2026-09-15", outcome: "written" }],
  isComplete: true,
  files: ["LIESMICH.html"],
  exportDirError: null,
  pathToFix: null,
  ...part,
});

const RUN: ExportRun = {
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
    ...createExportStandIns({ projectExportOverview: overview }),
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
    expect(getDialog()?.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe(EXPORT_DIR);
  });

  it("follows the choice down to nothing, and forgets it when closed", async () => {
    // Given
    await openDialog();

    // When: one is taken out
    await click(getBox(2));
    // Then
    expect(getSummary()).toBe("1 Einsatz, etwa 0,9 GB, etwa 10 Min.");
    expect(getDialogButton("Einen Einsatz ausgeben")).toBeDefined();

    // When: the other too
    await click(getBox(1));
    // Then
    expect(getDialogButton("Einsätze ausgeben")?.disabled).toBe(true);

    // When: closed and opened again
    await click(getDialogButton("Abbrechen"));
    await click(getMainButton());
    // Then
    expect(getDialogButton("2 Einsätze ausgeben")).toBeDefined();
  });

  it("leaves the duration out until this computer has learned it", async () => {
    await openDialog(
      {},
      { ...OVERVIEW, sessions: [createOverviewSession({ sessionId: "session-2", exportDurationMs: null })] },
    );
    expect(getSummary()).toBe("1 Einsatz, etwa 1 GB");
  });

  it("leaves the size out when only small files are written", async () => {
    // Given: no montage video and no originals, so nobody estimates it
    await openDialog(
      {},
      {
        ...OVERVIEW,
        sessions: [createOverviewSession({ sessionId: "session-2", sizeBytes: null, exportDurationMs: 30_000 })],
      },
    );
    // Then
    expect(getSummary()).toBe("1 Einsatz, etwa 30 Sek.");
    expect(getRows()[0]?.textContent).toMatch(/–$/);
  });

  it("says what is deleted from the folders of the chosen sessions, and how much", async () => {
    // Given
    const sessions = [1e9, 1.1e9, null].map((deletedSizeBytes, index) =>
      createOverviewSession({ sessionId: `session-${index}`, exportState: "stale", deletedSizeBytes }),
    );
    await openDialog({}, { ...OVERVIEW, sessions });
    const getText = () => normalizeSpaces(getDialog()!.textContent);
    // Then
    expect(getText()).toContain(
      "Aus den Ordnern der Einsätze löscht Feldspur die Dateien, die in den Vorgaben kein Häkchen mehr haben (2,1 GB).",
    );
    // And: each session says its own part
    const getStates = () => getRows().map((row) => normalizeSpaces(row.querySelector("strong + span")!.textContent));
    expect(getStates()).toEqual([
      "Ausgabe veraltet · löscht 1 GB an Dateien ohne Häkchen",
      "Ausgabe veraltet · löscht 1,1 GB an Dateien ohne Häkchen",
      "Ausgabe veraltet",
    ]);
    // When, Then
    await click(getBox(0));
    expect(getText()).toContain(
      "Aus den Ordnern der Einsätze löscht Feldspur die Dateien, die in den Vorgaben kein Häkchen mehr haben (1,1 GB).",
    );
    expect(getStates()[0]).toBe("Ausgabe veraltet");
    await click(getBox(1));
    expect(getText()).not.toContain("gelöscht");
  });

  it("says when the folder is not there, and shows another one after it was chosen", async () => {
    // Given
    let overview: ProjectExportOverview = { ...OVERVIEW, exportDirState: "missing" };
    const chooseExportDir = async () => {
      overview = { ...OVERVIEW, exportDir: "/Volumes/Neu" };
      return { ...(await createExportStandIns().getProjectExportDefaults()), exportDir: "/Volumes/Neu" };
    };
    await openDialog({ getProjectExportOverview: async () => overview, chooseExportDir });
    expect(getDialog()?.textContent).toContain("Feldspur findet diesen Ordner nicht.");
    // And: nothing can start into it
    expect(getDialogButton("2 Einsätze ausgeben")?.disabled).toBe(true);

    // When
    await click(getDialogButton("Ändern…"));

    // Then
    expect(getDialog()?.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe("/Volumes/Neu");
    expect(getDialog()?.textContent).not.toContain("Feldspur findet diesen Ordner nicht.");
    expect(getDialogButton("2 Einsätze ausgeben")?.disabled).toBe(false);
  });

  it.each`
    exportDirState   | isDisabled
    ${"notWritable"} | ${true}
    ${"notChosen"}   | ${false}
  `("with the folder $exportDirState the main button is off: $isDisabled", async ({ exportDirState, isDisabled }) => {
    // “notChosen” does not hold it up: the main process asks for a folder first.
    await openDialog({}, { ...OVERVIEW, exportDirState });
    expect(getDialogButton("2 Einsätze ausgeben")?.disabled).toBe(isDisabled);
  });

  it("exports the chosen sessions, closes, and shows how it ended", async () => {
    // Given
    const exportProject = vi.fn(async () => createResult());
    await openDialog({ exportProject });
    await click(getBox(2));

    // When
    await click(getDialogButton("Einen Einsatz ausgeben"));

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
    await openDialog({ getExportRun: async () => RUN });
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
    session                                                                   | says
    ${{ outcome: "unchanged" }}                                               | ${"bleibt liegen"}
    ${{ outcome: "empty", nothingToExportReason: "noMaterial" }}              | ${"noch kein Material"}
    ${{ outcome: "empty", nothingToExportReason: "nothingTimed" }}            | ${"nichts hat eine Uhrzeit"}
    ${{ outcome: "empty", nothingToExportReason: "onlyContext" }}             | ${"nur Kontext, nichts auf der Zeitachse"}
    ${{ outcome: "empty", nothingToExportReason: "onlyPauses" }}              | ${"nichts gehört mehr zu einer Episode"}
    ${{ outcome: "held", blockingOriginalCount: 2, warningOriginalCount: 1 }} | ${"hält an: 3 Originale fehlen oder sind geändert Zum Einsatz"}
    ${{ outcome: "held", blockingOriginalCount: 0, warningOriginalCount: 3 }} | ${"hält an: 3 Originale fehlen oder sind geändert Zum Einsatz\u00a0· Trotzdem ausgeben"}
    ${{ outcome: "failed", error: toWire(failure) }}                          | ${"nicht fertig geworden: "}
    ${{ outcome: "cancelled" }}                                               | ${"abgebrochen"}
    ${{ outcome: "pending" }}                                                 | ${"nicht mehr begonnen"}
  `("says “$says” for a session with $session.outcome", async ({ session, says }) => {
    // Given
    const listedSession = { ...createResult().sessions[0]!, ...(session as ProjectExportSessionResult) };
    const projectExportOutcome = createResult({ sessions: [listedSession], isComplete: false, files: [] });

    // When
    await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Nicht alle Einsätze sind fertig geworden");
    expect(getRows()[0]?.textContent).toContain(`15.09. Zoo, zweiter Tag ${says}`);
    expect(getDialog()?.textContent).toContain("Die gemeinsame LIESMICH fehlt");
    expect(getDialogButton("LIESMICH öffnen")).toBeUndefined();
  });

  /** Two sessions, the first with this outcome. */
  const createStoppedResult = (sessionResult: ProjectExportSessionResult, more: Partial<ProjectExportOutcome> = {}) => {
    const [writtenSession] = createResult().sessions;
    const sessions = [{ ...writtenSession!, sessionId: "session-1", ...sessionResult }, writtenSession!];
    return createResult({ isComplete: false, files: [], sessions, ...more });
  };

  it("exports a held session anyway, and everything unfinished again", async () => {
    // Given
    const held = { outcome: "held", blockingOriginalCount: 0, warningOriginalCount: 1 } as const;
    const exportProject = vi.fn(async () => null);
    const projectExportOutcome = createStoppedResult(held);
    const calls = { ...createExportStandIns({ projectExportOutcome }), exportProject };
    await openApp("/overview", PROJECT, calls);
    const sessionIds = ["session-1", "session-2"];

    // When, Then: the outcome stands again, since the start was cancelled
    await click(getDialogButton("Trotzdem ausgeben"));
    expect(exportProject).toHaveBeenLastCalledWith({ sessionIds, acceptOriginalsSessionIds: ["session-1"] });
    await click(getDialogButton("Erneut ausgeben"));
    expect(exportProject).toHaveBeenLastCalledWith({ sessionIds });
  });

  it("does not offer “Trotzdem ausgeben” while required originals are missing", async () => {
    const projectExportOutcome = createStoppedResult({
      outcome: "held",
      blockingOriginalCount: 1,
      warningOriginalCount: 0,
    });
    await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
    expect(getDialogButton("Trotzdem ausgeben")).toBeUndefined();
    expect(getDialogButton("Erneut ausgeben")).toBeDefined();
  });

  const exportDirError = toWire(
    new FeldspurError({
      code: "media/export.exportDirMissing",
      origin: "media/export",
      kind: "missing",
      params: { dir: EXPORT_DIR },
    }),
  );

  it("says why nothing began when the export folder is gone, and lets choose another one", async () => {
    // Given
    const sessions = createResult().sessions.map((session) => ({ ...session, outcome: "pending" as const }));
    const projectExportOutcome = createResult({ isComplete: false, files: [], sessions, exportDirError });
    const standIns = createExportStandIns({ projectExportOutcome });
    const chooseExportDir = async () => ({
      ...(await standIns.getProjectExportDefaults()),
      exportDir: "/Volumes/Neu",
    });
    await openApp("/overview", PROJECT, { ...standIns, chooseExportDir });
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Die Ausgabe hat nicht begonnen");
    expect(getDialog()?.textContent).toContain(`Feldspur findet den Ausgabeordner ${EXPORT_DIR} nicht.`);
    expect(getRows()).toHaveLength(0);
    expect(getDialogButton("Ordner zeigen")).toBeUndefined();

    // When
    await click(getDialogButton("Ausgabeordner ändern…"));

    // Then
    expect(getDialog()?.textContent).toContain("Der Ausgabeordner ist jetzt /Volumes/Neu.");
    expect(getDialog()?.textContent).not.toContain("Feldspur findet den Ausgabeordner");
  });

  it.each(["main/project-export.foreignReadme", "main/project-export.otherProjectInFolder"])(
    "names in the advice the button that stands below it: %s",
    async (code) => {
      const folderError = toWire(
        new FeldspurError({
          code,
          origin: "main/project-export",
          kind: "state",
          params: { dir: EXPORT_DIR, name: "LIESMICH.html" },
        }),
      );
      const projectExportOutcome = createResult({ isComplete: false, files: [], exportDirError: folderError });
      await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
      const namedButton = /„([^“]+…)“/.exec(getDialog()!.textContent)?.[1];
      expect(namedButton).toBe("Ausgabeordner ändern…");
      expect(getDialogButton(namedButton!)).toBeDefined();
    },
  );

  it("says that only the shared readme is missing when the folder failed after the sessions", async () => {
    const projectExportOutcome = createResult({ isComplete: false, files: [], exportDirError });
    await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Die gemeinsame LIESMICH fehlt");
    expect(getRows().map((row) => row.textContent)).toEqual(["15.09. Zoo, zweiter Tag neu geschrieben"]);
  });

  it("shows the folder and the readme, and forgets the result when closed", async () => {
    // Given
    const showProjectExportDir = vi.fn(async () => true);
    const openProjectReadme = vi.fn(async () => false);
    const dismissProjectExportOutcome = vi.fn(async () => {});
    await openApp("/overview", PROJECT, {
      ...createExportStandIns({ projectExportOutcome: createResult() }),
      showProjectExportDir,
      openProjectReadme,
      dismissProjectExportOutcome,
    });

    // When
    await click(getDialogButton("Ordner zeigen"));
    await click(getDialogButton("LIESMICH öffnen"));
    // Then
    expect(showProjectExportDir).toHaveBeenCalledOnce();
    expect(getDialog()?.textContent).toContain("Die LIESMICH liegt nicht mehr im Ausgabeordner.");

    // When
    await click(getDialogButton(/^Schließen$/));
    // Then
    expect(dismissProjectExportOutcome).toHaveBeenCalledOnce();
    expect(getDialog()).toBeNull();
  });

  it("is said by a message on every other page, which leads to the overview and its dialog", async () => {
    // Given
    const calls = createExportStandIns({ projectExportOutcome: createResult() });
    const { history } = await openApp("/project/export", PROJECT, calls);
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

  it("takes the message away once the overview shows the dialog, however the person got there", async () => {
    // Given: the export ended while the defaults were open
    await openApp("/project/export", PROJECT, createExportStandIns({ projectExportOutcome: createResult() }));
    expect(getToasts()).toEqual([expect.stringContaining("Alle Einsätze ausgegeben.")]);

    // When: the person goes to the overview without the message
    await click([...document.querySelectorAll("button")].find((button) => button.textContent === "Zur Übersicht"));

    // Then: the dialog says it, and no “Ansehen” is left that would lead nowhere
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Alle Einsätze ausgegeben");
    expect(getToasts()).toEqual([]);
  });
});

it("“Prüfsummen einer Ausgabe prüfen…” asks for a folder from anywhere, also without a project", async () => {
  // Given
  const checkExportFolder = vi.fn(async () => null);
  await openApp("/", null, { checkExportFolder });

  // When
  await act(async () => {
    runCommand(PROJECT_COMMANDS.checkExportFolder);
    await settle();
  });

  // Then
  expect(checkExportFolder).toHaveBeenCalledExactlyOnceWith();
});

describe("the result of “Prüfsummen einer Ausgabe prüfen…”", () => {
  const FOLDER_CHECK: FolderCheck = {
    dir: "/Volumes/Feld/Ausgabe/2026-09-14_Wochenmarkt",
    listedFileCount: 8,
    unchangedFileCount: 7,
    changedFileNames: ["Begleitprotokoll.csv"],
    missingFileNames: [],
    unlistedFileNames: [],
  };

  /** Starts the check on the start page; `finish` ends it with `FOLDER_CHECK`. */
  const startCheck = async () => {
    let resolve: (folderCheck: FolderCheck) => void = () => {};
    const promise = new Promise<FolderCheck>((resolvePromise) => {
      resolve = resolvePromise;
    });
    const app = await openApp("/overview", PROJECT, { ...createExportStandIns(), checkExportFolder: () => promise });
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkExportFolder);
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
      history.push("/project/export");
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
    expect(history.location.pathname).toBe("/project/export");
    expect(getToasts()).toEqual([]);
  });

  it("replaces the message about an earlier check of the same folder, which would say what no longer holds", async () => {
    // Given: a check ended while another page was open, and nobody touched its message
    const { history, finish } = await startCheck();
    await act(async () => {
      history.push("/project/export");
      await settle();
    });
    await finish();
    expect(getToasts()).toHaveLength(1);

    // When: checked again, this time staying on the page
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkExportFolder);
      await settle();
    });

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Ordner geprüft");
    expect(getToasts()).toEqual([]);
  });

  it("keeps the message about another folder, which nothing else tells", async () => {
    // Given: a check ended while another page was open
    let checkedDir = FOLDER_CHECK.dir;
    const { history } = await openApp("/overview", PROJECT, {
      ...createExportStandIns(),
      checkExportFolder: async () => {
        await settle();
        return { ...FOLDER_CHECK, dir: checkedDir };
      },
    });
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkExportFolder);
      history.push("/project/export");
      await settle();
      await settle();
    });
    expect(getToasts()).toHaveLength(1);

    // When: another folder is checked, staying on the page
    checkedDir = "/Volumes/Feld/Ausgabe/2026-09-15_Hafen";
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkExportFolder);
      await settle();
      await settle();
    });

    // Then
    expect(getDialog()?.textContent).toContain(checkedDir);
    expect(getToasts()).toHaveLength(1);
  });
});

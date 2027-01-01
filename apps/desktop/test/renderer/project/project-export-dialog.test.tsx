// @vitest-environment happy-dom
/**
 * “Alle Einsätze ausgeben” (`apps/desktop/src/renderer/project/projectExport/ProjectExportDialog.tsx`): the main button of the
 * overview, the choice of sessions, and how the export ended (`ProjectExportOutcomeDialog.tsx`); also the command
 * “Prüfsummen einer Ausgabe prüfen…”.
 */
import { FeldspurError, toWire } from "@feldspur/core/errors";
import { toMilliseconds } from "@feldspur/core/time";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { runCommand } from "../../../src/renderer/commands/index.ts";
import { PROJECT } from "../../../src/renderer/gallery/fixtures/session-fixture.ts";
import { setLocale } from "../../../src/renderer/i18n/index.ts";
import { createExportStandIns } from "../../../src/renderer/platform/index.ts";
import { PROJECT_COMMANDS } from "../../../src/renderer/project/index.ts";
import type {
  FolderCheck,
  ExportRun,
  ProjectExportOutcome,
  ProjectExportSessionOutcome,
  ProjectExportOverview,
  SessionInProjectExportOverview,
} from "../../../src/shared/api/index.ts";
import { click, closeApps, getToasts, openApp, settle } from "../shell/shell-app.tsx";

const EXPORT_FOLDER = "/Volumes/Feld/Ausgabe";

const RUN: ExportRun = {
  exportRunKind: "project",
  sessionId: "session-2",
  isCancelling: false,
  exportProgress: null,
  originalsCheckCounts: null,
  doneFraction: 0.1,
  remainingDurationMs: null,
  projectSessions: [],
};

beforeEach(() => setLocale("de"));
afterEach(closeApps);

const OVERVIEW: ProjectExportOverview = {
  exportFolder: EXPORT_FOLDER,
  exportFolderReadiness: "ready",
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

describe("the dialog “Alle Einsätze ausgeben”", () => {
  it("lists every session with its state and size, and ticks what has to be written", async () => {
    // When
    await openDialog();

    // Then
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Alle Einsätze ausgeben");
    expect(getRows().map((row) => normalizeSpaces(row.textContent))).toEqual([
      "14.09. Einsatz session-1 Ausgabe aktuell, bleibt liegen–nichts zu schreiben",
      "14.09. Einsatz session-2 noch nicht ausgegeben0,9 GB",
      "14.09. Einsatz session-3 Ausgabe veraltet2,5 GB",
      "14.09. Einsatz session-4 noch kein Material–nichts zu schreiben",
    ]);
    expect(getRows().map((_, index) => [getBox(index).checked, getBox(index).disabled])).toEqual([
      [false, true],
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(getSummary()).toBe("2 Einsätze, etwa 3,4 GB, etwa 20 Min.");
    expect(getDialog()?.querySelector<HTMLInputElement>("input[readonly]")?.value).toBe(EXPORT_FOLDER);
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

  it("names a session without a day by its title, and says that the date is missing", async () => {
    await openDialog(
      {},
      {
        ...OVERVIEW,
        sessions: [
          createOverviewSession({
            sessionId: "session-1",
            plainDateString: null,
            exportState: "empty",
            nothingToExportReason: "dateMissing",
            sizeBytes: null,
            exportDurationMs: null,
          }),
        ],
      },
    );
    expect(getRows().map((row) => normalizeSpaces(row.textContent))).toEqual([
      "Einsatz session-1 noch kein Datum–nichts zu schreiben",
    ]);
    expect(getBox(0).disabled).toBe(true);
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
    expect(getRows()[0]?.textContent).toMatch(/–Größe unbekannt$/);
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
    const getStates = () => getRows().map((row) => normalizeSpaces(row.querySelector("strong + small")!.textContent));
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
    let overview: ProjectExportOverview = { ...OVERVIEW, exportFolderReadiness: "missing" };
    const chooseExportFolder = async () => {
      overview = { ...OVERVIEW, exportFolder: "/Volumes/Neu" };
      return { ...(await createExportStandIns().getProjectExportDefaults()), exportFolder: "/Volumes/Neu" };
    };
    await openDialog({ getProjectExportOverview: async () => overview, chooseExportFolder });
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
    exportFolderReadiness | isDisabled
    ${"notWritable"}      | ${true}
    ${"notChosen"}        | ${false}
  `(
    "with the folder $exportFolderReadiness the main button is off: $isDisabled",
    async ({ exportFolderReadiness, isDisabled }) => {
      // “notChosen” does not hold it up: the main process asks for a folder first.
      await openDialog({}, { ...OVERVIEW, exportFolderReadiness });
      expect(getDialogButton("2 Einsätze ausgeben")?.disabled).toBe(isDisabled);
    },
  );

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
        new FeldspurError({ code: "main/open-project.noProjectOpen", origin: "main/open-project", kind: "state" }),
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
  const failure = new FeldspurError({
    code: "main/open-project.noProjectOpen",
    origin: "main/open-project",
    kind: "state",
  });

  it.each`
    outcome                                                                       | says
    ${{ outcomeKind: "unchanged" }}                                               | ${"bleibt liegen"}
    ${{ outcomeKind: "empty", nothingToExportReason: "noMaterial" }}              | ${"noch kein Material"}
    ${{ outcomeKind: "empty", nothingToExportReason: "nothingTimed" }}            | ${"nichts hat eine Uhrzeit"}
    ${{ outcomeKind: "empty", nothingToExportReason: "onlyContext" }}             | ${"nur Kontext, nichts auf der Zeitachse"}
    ${{ outcomeKind: "empty", nothingToExportReason: "onlyPauses" }}              | ${"nichts gehört mehr zu einer Episode"}
    ${{ outcomeKind: "held", blockingOriginalCount: 2, warningOriginalCount: 1 }} | ${"hält an: 3 Originale fehlen oder sind geändert Zum Einsatz"}
    ${{ outcomeKind: "held", blockingOriginalCount: 0, warningOriginalCount: 3 }} | ${"hält an: 3 Originale fehlen oder sind geändert Zum Einsatz\u00a0· Trotzdem ausgeben"}
    ${{ outcomeKind: "failed", error: toWire(failure) }}                          | ${"nicht fertig geworden: "}
    ${{ outcomeKind: "cancelled" }}                                               | ${"abgebrochen"}
    ${{ outcomeKind: "pending" }}                                                 | ${"nicht mehr begonnen"}
  `("says “$says” for a session with $outcome.outcomeKind", async ({ outcome, says }) => {
    // Given
    const listedSession = { ...createResult().sessions[0]!, outcome };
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
  const createStoppedResult = (outcome: ProjectExportSessionOutcome, more: Partial<ProjectExportOutcome> = {}) => {
    const [writtenSession] = createResult().sessions;
    const sessions = [{ ...writtenSession!, sessionId: "session-1", outcome }, writtenSession!];
    return createResult({ isComplete: false, files: [], sessions, ...more });
  };

  it("exports a held session anyway, and everything unfinished again", async () => {
    // Given
    const held = { outcomeKind: "held", blockingOriginalCount: 0, warningOriginalCount: 1 } as const;
    const exportProject = vi.fn(async () => null);
    const projectExportOutcome = createStoppedResult(held);
    const calls = { ...createExportStandIns({ projectExportOutcome }), exportProject };
    await openApp("/overview", PROJECT, calls);
    const sessionIds = ["session-1", "session-2"];

    // When, Then: the outcome is shown again, since the start was cancelled
    await click(getDialogButton("Trotzdem ausgeben"));
    expect(exportProject).toHaveBeenLastCalledWith({ sessionIds, acceptOriginalsSessionIds: ["session-1"] });
    await click(getDialogButton("Erneut ausgeben"));
    expect(exportProject).toHaveBeenLastCalledWith({ sessionIds });
  });

  it("does not offer “Trotzdem ausgeben” while required originals are missing", async () => {
    const projectExportOutcome = createStoppedResult({
      outcomeKind: "held",
      blockingOriginalCount: 1,
      warningOriginalCount: 0,
    });
    await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
    expect(getDialogButton("Trotzdem ausgeben")).toBeUndefined();
    expect(getDialogButton("Erneut ausgeben")).toBeDefined();
  });

  const exportFolderError = toWire(
    new FeldspurError({
      code: "media/export.exportFolderMissing",
      origin: "media/export",
      kind: "missing",
      params: { folder: EXPORT_FOLDER },
    }),
  );

  it("says why nothing began when the export folder is gone, and lets choose another one", async () => {
    // Given
    const sessions = createResult().sessions.map((session) => ({
      ...session,
      outcome: { outcomeKind: "pending" as const },
    }));
    const projectExportOutcome = createResult({ isComplete: false, files: [], sessions, exportFolderError });
    const standIns = createExportStandIns({ projectExportOutcome });
    const chooseExportFolder = async () => ({
      ...(await standIns.getProjectExportDefaults()),
      exportFolder: "/Volumes/Neu",
    });
    await openApp("/overview", PROJECT, { ...standIns, chooseExportFolder });
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Die Ausgabe hat nicht begonnen");
    expect(getDialog()?.textContent).toContain(`Feldspur findet den Ausgabeordner ${EXPORT_FOLDER} nicht.`);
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
          params: { folder: EXPORT_FOLDER, name: "LIESMICH.html" },
        }),
      );
      const projectExportOutcome = createResult({ isComplete: false, files: [], exportFolderError: folderError });
      await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
      const namedButton = /„([^“]+…)“/.exec(getDialog()!.textContent)?.[1];
      expect(namedButton).toBe("Ausgabeordner ändern…");
      expect(getDialogButton(namedButton!)).toBeDefined();
    },
  );

  it("says that only the shared readme is missing when the folder failed after the sessions", async () => {
    const projectExportOutcome = createResult({ isComplete: false, files: [], exportFolderError });
    await openApp("/overview", PROJECT, createExportStandIns({ projectExportOutcome }));
    expect(getDialog()?.querySelector("h1")?.textContent).toBe("Die gemeinsame LIESMICH fehlt");
    expect(getRows().map((row) => row.textContent)).toEqual(["15.09. Zoo, zweiter Tag neu geschrieben"]);
  });

  it("shows the folder and the readme, and forgets the result when closed", async () => {
    // Given
    const showProjectExportFolder = vi.fn(async () => true);
    const openProjectReadme = vi.fn(async () => false);
    const dismissProjectExportOutcome = vi.fn(async () => {});
    await openApp("/overview", PROJECT, {
      ...createExportStandIns({ projectExportOutcome: createResult() }),
      showProjectExportFolder,
      openProjectReadme,
      dismissProjectExportOutcome,
    });

    // When
    await click(getDialogButton("Ordner zeigen"));
    await click(getDialogButton("LIESMICH öffnen"));
    // Then
    expect(showProjectExportFolder).toHaveBeenCalledOnce();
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
    folder: "/Volumes/Feld/Ausgabe/2026-09-14_Wochenmarkt",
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
    expect(getDialog()?.textContent).toContain("1 geändert, 0 fehlen, 7 unverändert");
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
    let checkedFolder = FOLDER_CHECK.folder;
    const { history } = await openApp("/overview", PROJECT, {
      ...createExportStandIns(),
      checkExportFolder: async () => {
        await settle();
        return { ...FOLDER_CHECK, folder: checkedFolder };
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
    checkedFolder = "/Volumes/Feld/Ausgabe/2026-09-15_Hafen";
    await act(async () => {
      runCommand(PROJECT_COMMANDS.checkExportFolder);
      await settle();
      await settle();
    });

    // Then
    expect(getDialog()?.textContent).toContain(checkedFolder);
    expect(getToasts()).toHaveLength(1);
  });
});

function createOverviewSession(
  part: Partial<SessionInProjectExportOverview> & { sessionId: string },
): SessionInProjectExportOverview {
  return {
    title: `Einsatz ${part.sessionId}`,
    plainDateString: "2026-09-14",
    exportState: "never",
    nothingToExportReason: null,
    sizeBytes: 1e9,
    deletedSizeBytes: null,
    exportDurationMs: toMilliseconds({ minutes: 10 }),
    ...part,
  };
}

function createResult(part: Partial<ProjectExportOutcome> = {}): ProjectExportOutcome {
  return {
    folder: EXPORT_FOLDER,
    sessions: [
      {
        sessionId: "session-2",
        title: "Zoo, zweiter Tag",
        plainDateString: "2026-09-15",
        outcome: { outcomeKind: "written" },
      },
    ],
    isComplete: true,
    files: ["LIESMICH.html"],
    exportFolderError: null,
    pathToFix: null,
    ...part,
  };
}

function getDialogButton(name: string | RegExp) {
  return [...(getDialog()?.querySelectorAll("button") ?? [])].find((button) =>
    typeof name === "string" ? button.textContent.trim() === name : name.test(button.textContent),
  );
}

function getDialog() {
  return document.querySelector("dialog[open]");
}

function getBox(rowIndex: number) {
  return getRows()[rowIndex]!.querySelector("input")!;
}

function getRows() {
  return [...(getDialog()?.querySelectorAll("li") ?? [])];
}

function getSummary() {
  return normalizeSpaces(getDialog()!.querySelector("output")!.textContent);
}

/** Text with plain blanks, whatever blank `Intl` sets between number and unit. */
function normalizeSpaces(text: string) {
  return text.replace(/\s/g, " ");
}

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

function getMainButton() {
  return [...document.querySelectorAll("header button")].find(
    (button) => button.textContent === "Alle Einsätze ausgeben…",
  );
}

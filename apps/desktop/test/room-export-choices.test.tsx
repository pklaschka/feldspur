// @vitest-environment happy-dom
/**
 * What can be chosen in the room “Ausgabe” in each state (`apps/desktop/src/renderer/rooms/export`): files, video
 * settings and export folder stay open to change after an export too; only a running export locks them.
 */
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  createExportFiles,
  createWireError,
  CURRENT_OVERVIEW,
  EXPORT_DIR,
  EXPORT_ELSEWHERE,
  EXPORT_RUN,
  HELD,
  NO_SPACE,
  SESSION_EXPORT_DIR,
  WRITTEN,
} from "../src/renderer/gallery/export-fixture.ts";
import { PROJECT, SESSION_ID, VIEW } from "../src/renderer/gallery/fixtures.ts";
import { setLocale } from "../src/renderer/i18n/index.ts";
import { createExportStandIns, resetRoomStores, type ExportStandInOptions } from "../src/renderer/platform/index.ts";
import type { LastSessionExport, SessionExportEnd } from "../src/shared/api.ts";
import { click, closeApps, openApp, settle } from "./shell-app.tsx";

beforeEach(() => setLocale("de"));
afterEach(() => {
  closeApps();
  resetRoomStores();
});

const CURRENT_EXPORT = CURRENT_OVERVIEW!.lastExport!;
const CANCELLED: SessionExportEnd = {
  kind: "cancelled",
  exportFiles: createExportFiles(3, "failed"),
  targetExportDir: EXPORT_DIR,
};

/** Opens the room; `more` replaces calls of the stand-ins and gets them, for calls that build on another. */
async function openRoom(
  options: ExportStandInOptions,
  more: (stand: ReturnType<typeof createExportStandIns>) => Parameters<typeof openApp>[2] = () => ({}),
) {
  const stand = createExportStandIns(options);
  await openApp(`/session/${SESSION_ID}/export`, PROJECT, { getSession: async () => VIEW, ...stand, ...more(stand) });
  await act(settle);
}
const getMainText = () => document.querySelector("main")!.textContent.replace(/\s/g, " ");
const getButton = (text: string) =>
  [...document.querySelectorAll<HTMLButtonElement>("main button")].find((button) => button.textContent === text);
const getBoxes = () => [...document.querySelectorAll<HTMLInputElement>('main li input[type="checkbox"]')];
const getRow = (name: string) =>
  [...document.querySelectorAll("main li")].find((row) => row.querySelector("strong")?.textContent === name);

describe("what stays open to change", () => {
  it.each<{ state: string; options: ExportStandInOptions }>([
    { state: "current", options: { sessionExportOverview: CURRENT_OVERVIEW } },
    { state: "just written", options: { sessionExportOverview: CURRENT_OVERVIEW, sessionExportOutcome: WRITTEN } },
    { state: "failed", options: { sessionExportOutcome: NO_SPACE } },
    { state: "held", options: { sessionExportOutcome: HELD } },
    { state: "cancelled", options: { sessionExportOutcome: CANCELLED } },
  ])("offers every file, the video settings and the folder after an export: $state", async ({ options }) => {
    await openRoom(options);
    expect(getBoxes()).toHaveLength(11);
    // The three files that are always there are locked; the others can be changed.
    expect(getBoxes().filter((box) => !box.disabled && box.getAttribute("aria-disabled") !== "true")).toHaveLength(8);
    expect(getRow("Montagevideo")?.querySelector('[role="radiogroup"], button[aria-expanded]')).toBeTruthy();
    expect(getButton("Ausgabeordner ändern…")?.disabled).toBe(false);
  });

  it("locks everything while the export runs", async () => {
    await openRoom({ exportRun: EXPORT_RUN });
    expect(getBoxes()).toHaveLength(0);
    expect(getRow("Montagevideo")?.querySelector("button[aria-expanded]")).toBeNull();
    expect(getButton("Ausgabeordner ändern…")?.disabled).toBe(true);
  });

  it("offers “Erneut ausgeben” once a choice after an export differs from what lies in the folder", async () => {
    // Given: a current export; the main process compares it with the defaults
    const getLastExport = (isReadmeChosen: boolean): LastSessionExport => ({
      ...CURRENT_EXPORT,
      staleReasons: isReadmeChosen ? [] : [{ kind: "settingChanged", setting: "readme", before: true, now: false }],
    });
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, sessionExportOutcome: WRITTEN }, (stand) => ({
      getSessionExportOverview: async () => {
        const { readme } = await stand.getProjectExportDefaults();
        const overview = await stand.getSessionExportOverview(SESSION_ID);
        return {
          ...overview,
          lastExport: getLastExport(readme),
          plannedExportFiles: overview.plannedExportFiles.map((file) =>
            file.kind === "readme" && !readme ? { ...file, isChosen: false, nextAction: "remove" as const } : file,
          ),
        };
      },
    }));
    expect(getMainText()).toContain("Der Ordner steht.");
    // When
    await click(getRow("LIESMICH")?.querySelector("input"));
    await act(settle);
    // Then: the export is outdated, and what goes from the folder is announced
    expect(getButton("Erneut ausgeben")?.disabled).toBe(false);
    expect(getRow("LIESMICH")?.textContent).toContain("wird aus dem Ordner gelöscht");
    // When: the choice is taken back
    await click(getRow("LIESMICH")?.querySelector("input"));
    await act(settle);
    // Then
    expect(getMainText()).toContain("Der Ordner steht.");
  });

  it("says after a failure what became of each file, and what a choice changed since deletes", async () => {
    // Given: three files are written, the video is not; the companion viewer was taken out since
    const { plannedExportFiles } = CURRENT_OVERVIEW as { plannedExportFiles: { kind: string }[] };
    await openRoom({
      sessionExportOutcome: { ...CANCELLED, exportFiles: createExportFiles(6, "failed") },
      projectExportDefaults: { readme: false },
      sessionExportOverview: {
        plannedExportFiles: plannedExportFiles.map((file) =>
          file.kind === "readme" ? { ...file, isChosen: false, nextAction: "remove" } : file,
        ) as never,
      },
    });
    expect(getRow("Einsatztranskript")?.textContent).toContain("liegt im Ordner");
    expect(getRow("LIESMICH")?.textContent).toContain("wird aus dem Ordner gelöscht");
    expect(getRow("Metadaten für Archive")?.textContent).not.toContain("geschrieben");
  });
});

describe("another export folder", () => {
  it("starts anew: nothing lies there yet, the export before is named and can be shown", async () => {
    const showSessionExportDir = vi.fn(async () => true);
    await openRoom({ sessionExportOverview: { lastExport: null, lastExportElsewhere: EXPORT_ELSEWHERE } }, () => ({
      showSessionExportDir,
    }));
    expect(getMainText()).toContain("In diesen Ordner noch nicht ausgegeben.");
    expect(getMainText()).toContain(EXPORT_ELSEWHERE.dir);
    expect(getButton("Ausgeben")?.disabled).toBe(false);
    expect(getBoxes()).toHaveLength(11);
    await click(getButton("Diesen Ordner zeigen"));
    expect(showSessionExportDir).toHaveBeenCalledWith(SESSION_ID, EXPORT_ELSEWHERE.dir);
  });

  it("says what it deletes in a folder that holds an export the project does not remember", async () => {
    // Given: Feldspur's files lie in the folder without a record, for example from before it kept one per folder
    const { plannedExportFiles } = CURRENT_OVERVIEW as { plannedExportFiles: { kind: string }[] };
    await openRoom({
      projectExportDefaults: { readme: false },
      sessionExportOverview: {
        lastExport: null,
        lastExportElsewhere: EXPORT_ELSEWHERE,
        plannedExportFiles: plannedExportFiles.map((file) =>
          file.kind === "readme"
            ? { ...file, isChosen: false, nextAction: "remove" }
            : { ...file, nextAction: "write" },
        ) as never,
      },
    });
    expect(getMainText()).toMatch(/löscht die Dateien aus dem Ordner, die kein Häkchen mehr haben: LIESMICH/);
    expect(getRow("LIESMICH")?.textContent).toContain("wird aus dem Ordner gelöscht");
    expect(getRow("Einsatztranskript")?.textContent).not.toContain("wird neu geschrieben");
  });

  it.each([{ sessionExportOutcome: NO_SPACE }, { sessionExportOutcome: CANCELLED }, { sessionExportOutcome: HELD }])(
    "leaves an export that stopped behind ($sessionExportOutcome.kind)",
    async ({ sessionExportOutcome }) => {
      // Given: an export into the first folder stopped
      await openRoom({ sessionExportOutcome }, (stand) => ({
        chooseExportDir: () => stand.setProjectExportDefaults({ exportDir: "/Volumes/Neu" }),
      }));
      expect(getMainText()).not.toContain("Noch nicht ausgegeben.");
      // When
      await click(getButton("Ausgabeordner ändern…"));
      await act(settle);
      // Then
      expect(getMainText()).toContain("Noch nicht ausgegeben.");
    },
  );

  it("does not repeat “dieses Mal in 540p” once the resolution was chosen anew", async () => {
    const exportSession = vi.fn(async () => null);
    await openRoom({ sessionExportOutcome: { ...NO_SPACE, overrides: { videoHeight: 540 } } }, () => ({
      exportSession,
    }));
    await click(
      [...document.querySelectorAll<HTMLElement>('main [role="radio"], main input[type="radio"]')].find((choice) =>
        (choice.closest("label") ?? choice).textContent.includes("1080p"),
      ),
    );
    await act(settle);
    await click(getButton("Platz geschaffen, erneut versuchen"));
    expect(exportSession).toHaveBeenCalledWith(SESSION_ID, { targetExportDir: EXPORT_DIR, overrides: undefined });
  });

  it("shows an export into another folder this one time until the card is closed", async () => {
    // Given: the export folder holds nothing, the export went elsewhere
    await openRoom({
      sessionExportOverview: { ...CURRENT_OVERVIEW, lastExport: null, lastExportElsewhere: EXPORT_ELSEWHERE },
      sessionExportOutcome: { ...WRITTEN, dir: EXPORT_ELSEWHERE.dir },
    });
    expect(getMainText()).toContain("Der Ordner steht.");
    expect(getMainText()).toContain("in einem anderen Ordner");
    // When
    await click(document.querySelector<HTMLElement>('main aside button[aria-label="Schließen"]'));
    await act(settle);
    // Then
    expect(getMainText()).toContain("In diesen Ordner noch nicht ausgegeben.");
  });

  it("opens the folder of the export it shows", async () => {
    const showSessionExportDir = vi.fn(async () => true);
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW }, () => ({ showSessionExportDir }));
    await click(getButton("Ordner zeigen"));
    expect(showSessionExportDir).toHaveBeenCalledWith(SESSION_ID, SESSION_EXPORT_DIR);
  });
});

describe("“Einmalig in anderen Ordner ausgeben…”", () => {
  const OTHER_DIR = "/Volumes/USB";

  it("starts nothing, shows the folder, leaves the choice open and exports there with “Ausgeben”", async () => {
    // Given
    const exportSession = vi.fn(async () => null);
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportDir: OTHER_DIR }, () => ({
      exportSession,
    }));
    // When
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // Then: nothing has started, the room is about the other folder
    expect(exportSession).not.toHaveBeenCalled();
    expect(getMainText()).toContain("Einmalig in einen anderen Ordner");
    expect(getMainText()).toContain(OTHER_DIR);
    expect(document.activeElement?.textContent).toBe("Einmalig in einen anderen Ordner");
    // And: files can still be chosen
    await click(getRow("LIESMICH")?.querySelector("input"));
    await act(settle);
    expect(getRow("LIESMICH")?.querySelector("input")?.checked).toBe(false);
    // When, Then
    await click(getButton("Ausgeben"));
    expect(exportSession).toHaveBeenCalledExactlyOnceWith(SESSION_ID, { targetExportDir: OTHER_DIR });
  });

  it("goes back to the export folder without having written anything", async () => {
    // Given
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportDir: OTHER_DIR });
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // When
    await click(getButton("Doch in den Ausgabeordner"));
    await act(settle);
    // Then
    expect(getMainText()).toContain("Der Ordner steht.");
    expect(getMainText()).not.toContain(OTHER_DIR);
    expect(getButton("Ausgabeordner ändern…")?.disabled).toBe(false);
  });

  it("says so when the chosen folder is the export folder already", async () => {
    await openRoom({ sessionExportOverview: CURRENT_OVERVIEW, chosenOneTimeExportDir: EXPORT_DIR });
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    expect(getMainText()).toContain("Der Ordner steht.");
    expect(document.body.textContent).toContain("Das ist schon dein Ausgabeordner.");
  });

  it("takes the same way out of a failed export", async () => {
    // Given: no space in the export folder
    const exportSession = vi.fn(async () => null);
    await openRoom({ sessionExportOutcome: NO_SPACE, chosenOneTimeExportDir: OTHER_DIR }, () => ({ exportSession }));
    // When
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // Then: the failure is about the folder before
    expect(exportSession).not.toHaveBeenCalled();
    expect(getMainText()).not.toContain("Die Ausgabe ist nicht fertig geworden.");
    expect(getMainText()).toContain("Einmalig in einen anderen Ordner");
  });

  it("shows the prepared export when the folder of a failed one is chosen again", async () => {
    // Given
    await openRoom({
      sessionExportOverview: { oneTimeExportDir: OTHER_DIR },
      sessionExportOutcome: { ...NO_SPACE, targetExportDir: OTHER_DIR } as SessionExportEnd,
      chosenOneTimeExportDir: OTHER_DIR,
    });
    expect(getMainText()).toContain("Die Ausgabe ist nicht fertig geworden.");
    // When
    await click(getButton("Einmalig in anderen Ordner ausgeben…"));
    await act(settle);
    // Then
    expect(getMainText()).not.toContain("Die Ausgabe ist nicht fertig geworden.");
    expect(document.activeElement?.textContent).toBe("Einmalig in einen anderen Ordner");
  });

  it("asks for the overview again once a failure is closed: the folder for one time may count again", async () => {
    // Given: “Alle Einsätze ausgeben” failed while the main process has the folder for one time set aside
    let isDismissed = false;
    await openRoom({ sessionExportOutcome: NO_SPACE }, (stand) => ({
      getSessionExportOverview: async (sessionId) => ({
        ...(await stand.getSessionExportOverview(sessionId)),
        oneTimeExportDir: isDismissed ? OTHER_DIR : null,
      }),
      dismissSessionExportOutcome: async () => void (isDismissed = true),
    }));
    expect(getMainText()).toContain("Die Ausgabe ist nicht fertig geworden.");
    // When
    await click(document.querySelector<HTMLElement>('main aside button[aria-label="Schließen"]'));
    await act(settle);
    // Then
    expect(getMainText()).toContain("Einmalig in einen anderen Ordner");
  });

  it("says after a failure there which folder it is about, and offers the way back", async () => {
    await openRoom({
      sessionExportOverview: { oneTimeExportDir: OTHER_DIR },
      sessionExportOutcome: { ...CANCELLED, targetExportDir: OTHER_DIR },
    });
    expect(getMainText()).toContain("Ausgabe abgebrochen.");
    expect(getMainText()).toContain("Einmaliger Ordner");
    expect(getButton("Doch in den Ausgabeordner")?.disabled).toBe(false);
  });
});

describe("“Prüfsummen einer Ausgabe prüfen…”", () => {
  const WITHOUT_CHECKSUM_LIST: LastSessionExport = {
    ...CURRENT_EXPORT,
    fileKindsInFolder: CURRENT_EXPORT.fileKindsInFolder.filter((kind) => kind !== "checksumList"),
  };
  it.each<{ state: string; options: ExportStandInOptions }>([
    { state: "never exported", options: {} },
    { state: "current", options: { sessionExportOverview: CURRENT_OVERVIEW } },
    {
      state: "current without a checksum list",
      options: { sessionExportOverview: { ...CURRENT_OVERVIEW, lastExport: WITHOUT_CHECKSUM_LIST } },
    },
    { state: "running", options: { exportRun: EXPORT_RUN } },
    { state: "failed", options: { sessionExportOutcome: NO_SPACE } },
    { state: "held", options: { sessionExportOutcome: HELD } },
    { state: "nothing to export", options: { sessionExportOverview: { exportability: "nothingTimed" } } },
    { state: "into another folder", options: { sessionExportOverview: { oneTimeExportDir: "/Volumes/USB" } } },
  ])("can always be clicked: $state", async ({ options }) => {
    const checkExportFolder = vi.fn(async () => null);
    await openRoom(options, () => ({ checkExportFolder }));
    await click(getButton("Prüfsummen einer Ausgabe prüfen…"));
    expect(checkExportFolder).toHaveBeenCalledOnce();
  });
});

describe("a file in the folder that stops the export", () => {
  const createFailure = (pathToFix: string | null): SessionExportEnd => ({
    kind: "failed",
    error: createWireError("media/export.foreignFileInFolder", {
      folderName: "2026-09-14_Wochenmarkt",
      fileName: "LIESMICH.html",
    }),
    exportFiles: [],
    targetExportDir: EXPORT_DIR,
    missingBytes: null,
    pathToFix,
  });

  it("can be shown in the file manager before trying again", async () => {
    const showPathToFix = vi.fn(async () => true);
    await openRoom({ sessionExportOutcome: createFailure(`${SESSION_EXPORT_DIR}/LIESMICH.html`) }, () => ({
      showPathToFix,
    }));
    await click(getButton("Im Ordner zeigen"));
    // Only the session is named: which path that is, the main process knows itself.
    expect(showPathToFix).toHaveBeenCalledExactlyOnceWith(SESSION_ID);
    expect(getButton("Erneut versuchen")?.disabled).toBe(false);
  });

  it("offers nothing to show where the main process knows no path", async () => {
    await openRoom({ sessionExportOutcome: createFailure(null) });
    expect(getButton("Im Ordner zeigen")).toBeUndefined();
  });
});
